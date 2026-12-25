//! K-GG's side of the plugin worker: starts it, times it out, and keeps an
//! effect that crashed it from being run again until the user asks.

use super::protocol::{read_message, write_message, AeParamDescription, AeParamValue, WorkerRequest, WorkerResponse};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap};
use std::io::{self, BufRead, BufReader, BufWriter};
use std::os::windows::process::CommandExt;
use std::path::PathBuf;
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::mpsc::{Receiver, RecvTimeoutError};
use std::sync::{Arc, Mutex};
use std::time::Duration;

/// The first frame of some plugins compiles GPU kernels, which takes seconds.
const CALL_TIMEOUT: Duration = Duration::from_secs(60);
pub const MAX_EFFECTS: usize = 8;

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AeEffectRequest {
    pub id: String,
    pub plugin: String,
    #[serde(default)]
    pub params: BTreeMap<usize, AeParamValue>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum AeEffectState {
    Ok,
    /// Not installed on this machine.
    Missing,
    /// The plugin or aexlo reported an error for this frame.
    Failed,
    /// It ended or hung the worker, and is skipped until a retry.
    Crashed,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AeEffectStatus {
    pub id: String,
    pub state: AeEffectState,
    pub message: Option<String>,
}

enum CallError {
    /// The worker answered with an error and is still usable.
    Rejected(String),
    /// The worker is gone.
    Dead(String),
}

type Answer = (WorkerResponse, Vec<u8>);

struct Connection {
    stdin: BufWriter<ChildStdin>,
    answers: Receiver<io::Result<Option<Answer>>>,
}

/// The running worker, shared so it can be killed while a render waits on it.
#[derive(Clone, Default)]
pub struct WorkerProcess(Arc<Mutex<Option<Child>>>);

impl WorkerProcess {
    fn replace(&self, child: Option<Child>) {
        let previous = std::mem::replace(&mut *self.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner()), child);
        if let Some(mut previous) = previous {
            let _ = previous.kill();
            let _ = previous.wait();
        }
    }

    pub fn kill(&self) {
        self.replace(None);
    }
}

pub struct AeWorkerClient {
    program: PathBuf,
    args: Vec<String>,
    timeout: Duration,
    process: WorkerProcess,
    connection: Option<Connection>,
    /// Plugin key → why it is skipped.
    crashed: HashMap<String, String>,
    descriptions: HashMap<String, Vec<AeParamDescription>>,
}

impl AeWorkerClient {
    pub fn new(program: PathBuf, args: Vec<String>) -> Self {
        Self {
            program,
            args,
            timeout: CALL_TIMEOUT,
            process: WorkerProcess::default(),
            connection: None,
            crashed: HashMap::new(),
            descriptions: HashMap::new(),
        }
    }

    pub fn process(&self) -> WorkerProcess {
        self.process.clone()
    }

    /// Lets effects that crashed run again, in a new worker.
    pub fn retry(&mut self) {
        self.crashed.clear();
        self.descriptions.clear();
        self.stop();
    }

    fn stop(&mut self) {
        self.connection = None;
        self.process.kill();
    }

    pub fn describe(&mut self, key: &str, path: &str) -> Result<Vec<AeParamDescription>, String> {
        if let Some(params) = self.descriptions.get(key) {
            return Ok(params.clone());
        }
        if let Some(reason) = self.crashed.get(key) {
            return Err(reason.clone());
        }
        match self.call(&WorkerRequest::Describe { path: path.to_owned() }, &[]) {
            Ok((response, _)) => {
                let params = response.params.unwrap_or_default();
                self.descriptions.insert(key.to_owned(), params.clone());
                Ok(params)
            }
            Err(CallError::Rejected(reason)) => Err(reason),
            Err(CallError::Dead(reason)) => {
                self.crashed.insert(key.to_owned(), reason.clone());
                Err(reason)
            }
        }
    }

    /// Runs `effects` in order on `rgba` (bottom row first). An effect that
    /// cannot run is skipped and reported; the others still apply.
    pub fn render(
        &mut self,
        (width, height): (u32, u32),
        (frame, fps): (i32, u32),
        effects: &[AeEffectRequest],
        resolve: impl Fn(&str) -> Option<String>,
        rgba: &[u8],
    ) -> Result<(Vec<u8>, Vec<AeEffectStatus>), String> {
        // Each restart takes one more plugin out, so this ends.
        'restart: for _ in 0..=effects.len() {
            let keep = effects.iter().map(|effect| effect.id.clone()).collect();
            let begin = WorkerRequest::Begin { width, height, frame, fps, keep };
            if let Err(CallError::Rejected(reason) | CallError::Dead(reason)) = self.call(&begin, rgba) {
                return Err(reason);
            }
            let mut statuses = Vec::with_capacity(effects.len());
            for effect in effects {
                let (state, message) = if let Some(reason) = self.crashed.get(&effect.plugin) {
                    (AeEffectState::Crashed, Some(reason.clone()))
                } else if let Some(path) = resolve(&effect.plugin) {
                    let request =
                        WorkerRequest::Apply { instance: effect.id.clone(), path, params: effect.params.clone() };
                    match self.call(&request, &[]) {
                        Ok(_) => (AeEffectState::Ok, None),
                        Err(CallError::Rejected(reason)) => (AeEffectState::Failed, Some(reason)),
                        Err(CallError::Dead(reason)) => {
                            self.crashed.insert(effect.plugin.clone(), reason);
                            continue 'restart;
                        }
                    }
                } else {
                    (AeEffectState::Missing, None)
                };
                statuses.push(AeEffectStatus { id: effect.id.clone(), state, message });
            }
            return match self.call(&WorkerRequest::Finish, &[]) {
                Ok((_, pixels)) if pixels.len() == rgba.len() => Ok((pixels, statuses)),
                Ok(_) => Err("The plugin worker returned a frame of another size.".to_owned()),
                Err(CallError::Rejected(reason) | CallError::Dead(reason)) => Err(reason),
            };
        }
        Err("The plugin worker keeps stopping.".to_owned())
    }

    fn call(&mut self, request: &WorkerRequest, payload: &[u8]) -> Result<Answer, CallError> {
        let connection = match &mut self.connection {
            Some(connection) => connection,
            empty => {
                let connection = spawn(&self.program, &self.args, &self.process)
                    .map_err(|error| CallError::Dead(format!("The plugin worker could not be started: {error}")))?;
                empty.insert(connection)
            }
        };
        let answer = match write_message(&mut connection.stdin, request, payload) {
            Ok(()) => connection.answers.recv_timeout(self.timeout),
            Err(_) => Err(RecvTimeoutError::Disconnected),
        };
        match answer {
            Ok(Ok(Some((WorkerResponse { error: Some(error), .. }, _)))) => Err(CallError::Rejected(error)),
            Ok(Ok(Some(answer))) => Ok(answer),
            Err(RecvTimeoutError::Timeout) => {
                self.stop();
                Err(CallError::Dead(format!("The plugin did not answer within {:?}.", self.timeout)))
            }
            Ok(Ok(None) | Err(_)) | Err(RecvTimeoutError::Disconnected) => {
                self.stop();
                Err(CallError::Dead("The plugin crashed.".to_owned()))
            }
        }
    }
}

impl Drop for AeWorkerClient {
    fn drop(&mut self) {
        self.stop();
    }
}

fn spawn(program: &PathBuf, args: &[String], process: &WorkerProcess) -> io::Result<Connection> {
    let mut child = Command::new(program)
        .args(args)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .creation_flags(crate::CREATE_NO_WINDOW)
        .spawn()?;
    let missing = || io::Error::other("a standard stream is missing");
    let stdin = child.stdin.take().ok_or_else(missing)?;
    let stdout = child.stdout.take().ok_or_else(missing)?;
    let stderr = child.stderr.take().ok_or_else(missing)?;
    process.replace(Some(child));
    let (sender, answers) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        let mut stdout = BufReader::new(stdout);
        loop {
            let message = read_message(&mut stdout);
            let more = matches!(message, Ok(Some(_)));
            if sender.send(message).is_err() || !more {
                break;
            }
        }
    });
    // Plugins write freely to stderr; an unread pipe would block them.
    std::thread::spawn(move || {
        let mut stderr = BufReader::new(stderr);
        let mut line = Vec::new();
        while stderr.read_until(b'\n', &mut line).is_ok_and(|read| read > 0) {
            if cfg!(debug_assertions) {
                eprintln!("[AE plugin] {}", String::from_utf8_lossy(&line).trim_end());
            }
            line.clear();
        }
    });
    Ok(Connection { stdin: BufWriter::new(stdin), answers })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn client(command: &str) -> AeWorkerClient {
        AeWorkerClient::new("cmd.exe".into(), vec!["/C".into(), command.into()])
    }

    #[test]
    fn a_worker_that_ends_is_an_error_and_not_a_hang() {
        let error = client("exit 3").render((1, 1), (0, 30), &[], |_| None, &[0; 4]).unwrap_err();
        assert_eq!(error, "The plugin crashed.");
    }

    #[test]
    fn a_plugin_that_ended_the_worker_stays_off_until_a_retry() {
        let mut client = client("exit 3");
        assert!(client.describe("bad", "bad.aex").is_err());
        assert!(client.crashed.contains_key("bad"));
        client.retry();
        assert!(client.crashed.is_empty());
    }

    #[test]
    fn a_worker_that_hangs_is_killed() {
        let mut client = client("ping -n 30 127.0.0.1 >NUL");
        client.timeout = Duration::from_millis(300);
        let error = client.describe("slow", "slow.aex").unwrap_err();
        assert!(error.contains("did not answer"), "{error}");
        assert!(client.process.0.lock().unwrap().is_none());
    }
}
