//! After Effects effect plugins (`.aex`) as K-GG's last render stage.
//!
//! aexlo (<https://github.com/potistudio/aexlo>) hosts the plugins, in a
//! separate worker process. Windows only: other targets compile commands that
//! report the feature as unsupported.

#[cfg(windows)]
mod catalog;
#[cfg(windows)]
mod client;
#[cfg(windows)]
mod commands;
#[cfg(windows)]
mod protocol;
#[cfg(not(windows))]
#[path = "unsupported.rs"]
mod commands;
#[cfg(windows)]
mod worker;

pub use commands::*;

/// Starts K-GG's executable as a plugin worker instead of the app.
pub const WORKER_ARG: &str = "--kgg-ae-plugin-worker";

/// Runs the worker when this process was started as one, and returns its exit code.
pub fn run_worker_if_requested() -> Option<i32> {
    if std::env::args_os().nth(1).is_none_or(|arg| arg != WORKER_ARG) {
        return None;
    }
    #[cfg(windows)]
    return Some(worker::run());
    #[cfg(not(windows))]
    Some(1)
}
