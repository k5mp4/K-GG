use serde::Serialize;
use std::collections::HashMap;
use std::ffi::OsStr;
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{Mutex, OnceLock};
use std::thread;
use std::time::{Duration, Instant};
use tauri::Manager;
use tauri_plugin_opener::OpenerExt;

#[doc(hidden)]
pub mod ae_effects;
mod after_effects;
mod design_app_bridge;
mod font_names;
mod osc_input;
mod tool_windows;
mod spout_output;
mod spout_shared_frames;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

const FFMPEG_CHECK_TIMEOUT: Duration = Duration::from_secs(5);
const FFMPEG_BUILDS_URL: &str = "https://www.gyan.dev/ffmpeg/builds/#release-builds";
const VIDEO_EXPORT_TEMP_DIR: &str = "kagaribi-grad";

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            app.manage(design_app_bridge::DesignAppConnectorBridge::start());
            app.manage(osc_input::OscInputState::default());
            app.manage(ae_effects::AeEffectsState::new());
            app.manage(spout_output::SpoutOutputState::new());
            app.manage(spout_shared_frames::SpoutSharedFrames::new());
            if native_ffmpeg_supported_target() && cfg!(target_os = "windows") {
                if let Err(err) = ensure_ffmpeg_dir(app.handle()) {
                    eprintln!("K-GG専用FFmpegフォルダを作成できませんでした: {err}");
                }
            }
            Ok(())
        })
        .on_window_event(tool_windows::handle_window_event)
        .invoke_handler(tauri::generate_handler![
            encode_native_video,
            get_native_ffmpeg_status,
            open_native_ffmpeg_folder,
            open_figma_connector_folder,
            open_ffmpeg_builds_page,
            load_presets_file,
            save_presets_file,
            list_system_fonts,
            ae_effects::get_ae_effects_catalog,
            ae_effects::add_ae_plugin_folder,
            ae_effects::remove_ae_plugin_folder,
            ae_effects::describe_ae_plugin,
            ae_effects::create_ae_frame_buffer,
            ae_effects::release_ae_frame_buffer,
            ae_effects::render_ae_shared_frame,
            ae_effects::render_ae_effects,
            ae_effects::retry_ae_effects,
            after_effects::get_after_effects_status,
            after_effects::ping_after_effects,
            after_effects::save_native_video_artifact,
            after_effects::send_after_effects_asset,
            tool_windows::open_tool_window,
            design_app_bridge::get_design_app_connector_state,
            design_app_bridge::disconnect_design_app_connector,
            design_app_bridge::approve_design_app_connection,
            design_app_bridge::dismiss_design_app_connection_request,
            spout_output::get_spout_output_status,
            spout_output::start_spout_output,
            spout_output::send_spout_output_frame,
            spout_output::stop_spout_output,
            osc_input::configure_osc_input,
            spout_shared_frames::create_spout_frame_buffers,
            spout_shared_frames::send_spout_shared_frame,
            spout_shared_frames::release_spout_frame_buffers
        ])
        .build(tauri::generate_context!())
        .expect("error while building KAGARIBI Grad")
        .run(|app, event| {
            if let tauri::RunEvent::Exit = event {
                // Unregister the Spout sender so receivers do not keep a dead source.
                if let Some(osc) = app.try_state::<osc_input::OscInputState>() {
                    osc.shutdown();
                }
                if let Some(ae_effects) = app.try_state::<ae_effects::AeEffectsState>() {
                    ae_effects.shutdown();
                }
                if let Some(spout) = app.try_state::<spout_output::SpoutOutputState>() {
                    spout.shutdown();
                }
            }
        });
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct NativeFfmpegStatus {
    platform: &'static str,
    supported: bool,
    available: bool,
    source: Option<String>,
    path: Option<String>,
    version: Option<String>,
    error: Option<String>,
    warning: Option<String>,
    folder_path: Option<String>,
    ffprobe_path: Option<String>,
    ffprobe_version: Option<String>,
    /// 検出したFFmpegで書き出せる動画形式ID（`NativeVideoFormat::id`）。
    video_formats: Vec<&'static str>,
    mov_codecs: Vec<&'static str>,
    /// MP4（H.264）の書き出しに使えるGPUエンコーダー。テストエンコードに成功したものだけを返す。
    gpu_encoder: Option<&'static str>,
}

#[derive(Debug)]
struct CommandResult {
    success: bool,
    stdout: String,
    stderr: String,
}

#[derive(Debug)]
struct ValidatedFfmpeg {
    path: PathBuf,
    version: String,
    video_formats: Vec<&'static str>,
    mov_codecs: Vec<&'static str>,
    /// FFmpegのビルドに含まれるH.264 GPUエンコーダー（優先順）。実際に動作するかは未確認。
    hardware_h264_encoders: Vec<&'static str>,
}

struct CandidateSelection<T> {
    selected: Option<(T, &'static str)>,
    warning: Option<String>,
    errors: Vec<String>,
}

fn choose_candidate<T, F>(
    local: Option<Result<T, String>>,
    system_candidates: F,
) -> CandidateSelection<T>
where
    F: FnOnce() -> Vec<(String, Result<T, String>)>,
{
    match local {
        Some(Ok(candidate)) => CandidateSelection {
            selected: Some((candidate, "app-data-folder")),
            warning: None,
            errors: Vec::new(),
        },
        local => {
            let warning = local.and_then(Result::err);
            let mut errors = Vec::new();
            for (label, result) in system_candidates() {
                match result {
                    Ok(candidate) => {
                        return CandidateSelection {
                            selected: Some((candidate, "system-path")),
                            warning,
                            errors,
                        };
                    }
                    Err(err) => errors.push(format!("{label}: {err}")),
                }
            }
            CandidateSelection {
                selected: None,
                warning,
                errors,
            }
        }
    }
}

fn ffmpeg_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_local_data_dir()
        .map(|dir| dir.join("ffmpeg"))
        .map_err(|err| format!("アプリデータの場所を取得できませんでした: {err}"))
}

fn native_ffmpeg_supported_target() -> bool {
    cfg!(all(target_os = "windows", target_arch = "x86_64")) || cfg!(target_os = "macos")
}

fn native_platform() -> &'static str {
    if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "macos"
    } else {
        "unknown"
    }
}

fn ffmpeg_executable_name() -> &'static str {
    if cfg!(windows) {
        "ffmpeg.exe"
    } else {
        "ffmpeg"
    }
}

fn ensure_ffmpeg_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = ffmpeg_dir(app)?;
    std::fs::create_dir_all(&dir)
        .map_err(|err| format!("K-GG専用FFmpegフォルダを作成できませんでした: {err}"))?;
    Ok(dir)
}

fn configure_hidden_command(command: &mut Command) {
    #[cfg(windows)]
    command.creation_flags(CREATE_NO_WINDOW);
}

fn run_command_with_timeout(
    executable: &Path,
    args: &[&str],
    timeout: Duration,
) -> Result<CommandResult, String> {
    let mut command = Command::new(executable);
    command
        .args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    configure_hidden_command(&mut command);
    let mut child = command
        .spawn()
        .map_err(|err| format!("起動できませんでした: {err}"))?;

    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| "標準出力を取得できませんでした。".to_string())?;
    let stderr = child
        .stderr
        .take()
        .ok_or_else(|| "標準エラー出力を取得できませんでした。".to_string())?;
    let stdout_reader = thread::spawn(move || {
        let mut bytes = Vec::new();
        let mut reader = stdout;
        let _ = reader.read_to_end(&mut bytes);
        bytes
    });
    let stderr_reader = thread::spawn(move || {
        let mut bytes = Vec::new();
        let mut reader = stderr;
        let _ = reader.read_to_end(&mut bytes);
        bytes
    });

    let started = Instant::now();
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) if started.elapsed() < timeout => {
                thread::sleep(Duration::from_millis(40));
            }
            Ok(None) => {
                let _ = child.kill();
                let _ = child.wait();
                let _ = stdout_reader.join();
                let _ = stderr_reader.join();
                return Err(format!("{}秒以内に応答しませんでした。", timeout.as_secs()));
            }
            Err(err) => {
                let _ = child.kill();
                let _ = child.wait();
                let _ = stdout_reader.join();
                let _ = stderr_reader.join();
                return Err(format!("実行状態を確認できませんでした: {err}"));
            }
        }
    };

    let stdout = stdout_reader
        .join()
        .map_err(|_| "標準出力の読み取りに失敗しました。".to_string())?;
    let stderr = stderr_reader
        .join()
        .map_err(|_| "標準エラー出力の読み取りに失敗しました。".to_string())?;

    Ok(CommandResult {
        success: status.success(),
        stdout: String::from_utf8_lossy(&stdout).into_owned(),
        stderr: String::from_utf8_lossy(&stderr).into_owned(),
    })
}

#[cfg(all(target_os = "windows", target_arch = "x86_64"))]
fn is_supported_ffmpeg_executable(path: &Path) -> Result<bool, String> {
    let mut file = std::fs::File::open(path)
        .map_err(|err| format!("実行ファイルを読み込めませんでした: {err}"))?;
    let mut dos_header = [0_u8; 64];
    file.read_exact(&mut dos_header)
        .map_err(|err| format!("実行ファイルの形式を確認できませんでした: {err}"))?;
    if &dos_header[0..2] != b"MZ" {
        return Ok(false);
    }
    let pe_offset = u32::from_le_bytes(
        dos_header[60..64]
            .try_into()
            .map_err(|_| "PEヘッダーを読み取れませんでした。".to_string())?,
    ) as u64;
    file.seek(SeekFrom::Start(pe_offset))
        .map_err(|err| format!("PEヘッダーへ移動できませんでした: {err}"))?;
    let mut pe_header = [0_u8; 6];
    file.read_exact(&mut pe_header)
        .map_err(|err| format!("PEヘッダーを読み取れませんでした: {err}"))?;
    Ok(&pe_header[0..4] == b"PE\0\0" && u16::from_le_bytes([pe_header[4], pe_header[5]]) == 0x8664)
}

#[cfg(windows)]
fn is_windows_x64_executable(path: &Path) -> Result<bool, String> {
    is_supported_ffmpeg_executable(path)
}

#[cfg(not(all(target_os = "windows", target_arch = "x86_64")))]
fn is_supported_ffmpeg_executable(_path: &Path) -> Result<bool, String> {
    Ok(true)
}

fn encoder_list_has(output: &str, encoder: &str) -> bool {
    output
        .lines()
        .any(|line| line.split_whitespace().nth(1) == Some(encoder))
}

fn mp4_crf_for_quality(quality: &str) -> Result<u8, String> {
    match quality {
        "high" => Ok(18),
        "balanced" => Ok(22),
        "small" => Ok(27),
        _ => Err(format!("MP4品質設定が不正です: {quality}")),
    }
}

fn webm_crf_for_quality(quality: &str) -> Result<u8, String> {
    match quality {
        "high" => Ok(24),
        "balanced" => Ok(31),
        "small" => Ok(38),
        _ => Err(format!("WebM品質設定が不正です: {quality}")),
    }
}

/// FFmpegで書き出す動画形式の登録表。
///
/// 形式を追加する場合は、列挙子・ID・エンコーダー・出力ファイル名・FFmpeg引数を
/// ここへ追加し、フロントエンドの`src/lib/videoExportFormats.ts`へ同じIDを登録する。
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum NativeVideoFormat {
    Mov,
    Mp4,
    Gif,
    Webm,
}

impl NativeVideoFormat {
    const ALL: [NativeVideoFormat; 4] = [
        NativeVideoFormat::Mov,
        NativeVideoFormat::Mp4,
        NativeVideoFormat::Gif,
        NativeVideoFormat::Webm,
    ];

    fn parse(value: &str) -> Result<Self, String> {
        Self::ALL
            .into_iter()
            .find(|format| format.id() == value)
            .ok_or_else(|| format!("動画書き出し形式が不正です: {value}"))
    }

    fn id(self) -> &'static str {
        match self {
            NativeVideoFormat::Mov => "mov",
            NativeVideoFormat::Mp4 => "mp4",
            NativeVideoFormat::Gif => "gif",
            NativeVideoFormat::Webm => "webm",
        }
    }

    fn encoder(self) -> &'static str {
        match self {
            NativeVideoFormat::Mov => "qtrle",
            NativeVideoFormat::Mp4 => "libx264",
            NativeVideoFormat::Gif => "gif",
            NativeVideoFormat::Webm => "libvpx-vp9",
        }
    }

    /// FFmpegを利用可能と判定するために必須のエンコーダーか。
    /// 任意形式はエンコーダーがあるビルドだけで選択肢に出す。
    fn required(self) -> bool {
        matches!(self, NativeVideoFormat::Mov | NativeVideoFormat::Mp4)
    }

    fn output_filename(self) -> &'static str {
        match self {
            NativeVideoFormat::Mov => "output.mov",
            NativeVideoFormat::Mp4 => "output.mp4",
            NativeVideoFormat::Gif => "output.gif",
            NativeVideoFormat::Webm => "output.webm",
        }
    }

    fn ffmpeg_args(
        self,
        input_pattern: &Path,
        output_path: &Path,
        fps: u32,
        quality: &str,
        gif_scale: f64,
    ) -> Result<Vec<String>, String> {
        match self {
            NativeVideoFormat::Mov | NativeVideoFormat::Mp4 => {
                h264_rgb_ffmpeg_args(input_pattern, output_path, fps, quality)
            }
            NativeVideoFormat::Gif => {
                Ok(gif_ffmpeg_args(input_pattern, output_path, fps, gif_scale))
            }
            NativeVideoFormat::Webm => {
                vp9_webm_ffmpeg_args(input_pattern, output_path, fps, quality)
            }
        }
    }
}

fn available_video_formats(encoders: &str) -> Vec<&'static str> {
    NativeVideoFormat::ALL
        .into_iter()
        .filter(|format| encoder_list_has(encoders, format.encoder()))
        .map(NativeVideoFormat::id)
        .collect()
}

#[derive(Clone, Copy, Debug, PartialEq)]
enum MovCodec {
    H264,
    Prores,
    Qtrle,
}

impl MovCodec {
    const ALL: [Self; 3] = [Self::H264, Self::Prores, Self::Qtrle];

    fn parse(value: &str) -> Result<Self, String> {
        Self::ALL
            .into_iter()
            .find(|codec| codec.id() == value)
            .ok_or_else(|| format!("MOVコーデックが不正です: {value}"))
    }

    fn id(self) -> &'static str {
        match self {
            Self::H264 => "h264",
            Self::Prores => "prores",
            Self::Qtrle => "qtrle",
        }
    }

    fn encoder(self) -> &'static str {
        match self {
            Self::H264 => "libx264",
            Self::Prores => "prores_ks",
            Self::Qtrle => "qtrle",
        }
    }

    fn ffmpeg_args(
        self,
        input: &Path,
        output: &Path,
        fps: u32,
        quality: &str,
    ) -> Result<Vec<String>, String> {
        match self {
            Self::H264 => h264_rgb_ffmpeg_args(input, output, fps, quality),
            Self::Qtrle => Ok(qtrle_ffmpeg_args(input, output, fps)),
            Self::Prores => {
                let profile = match quality {
                    "high" => "3",
                    "balanced" => "2",
                    "small" => "1",
                    _ => return Err(format!("動画品質が不正です: {quality}")),
                };
                let mut args = image_sequence_input_args(input, fps);
                args.extend([
                    "-c:v", "prores_ks", "-profile:v", profile,
                    "-vf", "pad=ceil(iw/2)*2:ih:0:0,format=yuv422p10le,setsar=1",
                    "-pix_fmt", "yuv422p10le", "-color_range", "tv",
                    "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
                    "-movflags", "+faststart",
                ].into_iter().map(str::to_string));
                args.push(output.to_string_lossy().into_owned());
                Ok(args)
            }
        }
    }
}

fn available_mov_codecs(encoders: &str) -> Vec<&'static str> {
    MovCodec::ALL
        .into_iter()
        .filter(|codec| encoder_list_has(encoders, codec.encoder()))
        .map(MovCodec::id)
        .collect()
}

fn validate_ffmpeg(path: &Path) -> Result<ValidatedFfmpeg, String> {
    if !path.is_file() {
        return Err("ファイルが見つかりません。".to_string());
    }
    if !is_supported_ffmpeg_executable(path)? {
        return Err("このプラットフォームで実行できるFFmpegではありません。".to_string());
    }

    let version_output = run_command_with_timeout(path, &["-version"], FFMPEG_CHECK_TIMEOUT)?;
    if !version_output.success {
        let detail = version_output.stderr.trim();
        return Err(if detail.is_empty() {
            "`ffmpeg -version`が失敗しました。".to_string()
        } else {
            format!("`ffmpeg -version`が失敗しました: {detail}")
        });
    }
    let version = version_output
        .stdout
        .lines()
        .find(|line| line.trim_start().starts_with("ffmpeg version "))
        .map(str::trim)
        .ok_or_else(|| "FFmpegのバージョン情報を確認できませんでした。".to_string())?
        .to_string();

    let encoders_output =
        run_command_with_timeout(path, &["-hide_banner", "-encoders"], FFMPEG_CHECK_TIMEOUT)?;
    if !encoders_output.success {
        return Err("FFmpegのエンコーダー一覧を取得できませんでした。".to_string());
    }
    let encoders = format!("{}\n{}", encoders_output.stdout, encoders_output.stderr);
    let missing = NativeVideoFormat::ALL
        .into_iter()
        .filter(|format| format.required() && !encoder_list_has(&encoders, format.encoder()))
        .map(NativeVideoFormat::encoder)
        .collect::<Vec<_>>();
    if !missing.is_empty() {
        return Err(format!(
            "必要なエンコーダーがありません: {}",
            missing.join(", ")
        ));
    }

    Ok(ValidatedFfmpeg {
        path: path.to_path_buf(),
        version,
        video_formats: available_video_formats(&encoders),
        mov_codecs: available_mov_codecs(&encoders),
        hardware_h264_encoders: hardware_h264_encoders(&encoders),
    })
}

/// H.264のGPUエンコーダー（優先順）。NVIDIA→Intel→AMD→Apple。
const HARDWARE_H264_ENCODERS: [&str; 4] =
    ["h264_nvenc", "h264_qsv", "h264_amf", "h264_videotoolbox"];

fn hardware_h264_encoders(encoders: &str) -> Vec<&'static str> {
    HARDWARE_H264_ENCODERS
        .into_iter()
        .filter(|encoder| encoder_list_has(encoders, encoder))
        .collect()
}

/// GPUエンコーダーへ渡すピクセル形式。Intel QSVはNV12を要求する。
fn hardware_pixel_format(encoder: &str) -> &'static str {
    if encoder == "h264_qsv" {
        "nv12"
    } else {
        "yuv420p"
    }
}

/// FFmpegに含まれていても、GPU・ドライバーがなければ初期化に失敗する。
/// 数フレームのテストエンコードが成功したエンコーダーだけを使用可能とみなす。
fn probe_hardware_h264_encoder(ffmpeg: &Path, encoder: &str) -> bool {
    let pixel_format = hardware_pixel_format(encoder);
    let args = [
        "-hide_banner",
        "-loglevel",
        "error",
        "-f",
        "lavfi",
        "-i",
        "color=c=black:s=320x240:r=30:d=0.2",
        "-frames:v",
        "3",
        "-pix_fmt",
        pixel_format,
        "-c:v",
        encoder,
        "-f",
        "null",
        "-",
    ];
    run_command_with_timeout(ffmpeg, &args, FFMPEG_CHECK_TIMEOUT)
        .map(|result| result.success)
        .unwrap_or(false)
}

/// 同じFFmpegでの再テストを避けるため、実行ファイルとバージョンごとに結果を保持する。
fn detect_gpu_encoder(validated: &ValidatedFfmpeg) -> Option<&'static str> {
    static CACHE: OnceLock<Mutex<HashMap<String, Option<&'static str>>>> = OnceLock::new();
    if validated.hardware_h264_encoders.is_empty() {
        return None;
    }
    let key = format!("{}|{}", validated.path.display(), validated.version);
    let cache = CACHE.get_or_init(|| Mutex::new(HashMap::new()));
    if let Some(cached) = cache.lock().ok().and_then(|map| map.get(&key).copied()) {
        return cached;
    }
    let detected = validated
        .hardware_h264_encoders
        .iter()
        .copied()
        .find(|encoder| probe_hardware_h264_encoder(&validated.path, encoder));
    if let Ok(mut map) = cache.lock() {
        map.insert(key, detected);
    }
    detected
}

fn push_unique_candidate(candidates: &mut Vec<PathBuf>, candidate: PathBuf) {
    if !candidate.is_file() {
        return;
    }
    let candidate_key = candidate.to_string_lossy().to_ascii_lowercase();
    let already_seen = candidates
        .iter()
        .any(|existing| existing.to_string_lossy().to_ascii_lowercase() == candidate_key);
    if !already_seen {
        candidates.push(candidate);
    }
}

fn append_executable_candidates_from_path_value(
    candidates: &mut Vec<PathBuf>,
    path_value: &OsStr,
    executable_name: &str,
) {
    for directory in std::env::split_paths(path_value) {
        push_unique_candidate(candidates, directory.join(executable_name));
    }
}

#[cfg(test)]
fn append_ffmpeg_candidates_from_path_value(candidates: &mut Vec<PathBuf>, path_value: &OsStr) {
    append_executable_candidates_from_path_value(candidates, path_value, ffmpeg_executable_name());
}

#[cfg(windows)]
fn windows_system_executable(name: &str) -> Option<PathBuf> {
    std::env::var_os("SystemRoot")
        .map(PathBuf::from)
        .map(|root| root.join("System32").join(name))
        .filter(|path| path.is_file())
        .or_else(|| {
            let fallback = PathBuf::from(r"C:\Windows\System32").join(name);
            fallback.is_file().then_some(fallback)
        })
}

#[cfg(windows)]
fn parse_windows_registry_path_value(output: &str) -> Option<String> {
    output.lines().find_map(|line| {
        for value_type in ["REG_EXPAND_SZ", "REG_SZ"] {
            if let Some(index) = line.find(value_type) {
                let value = line[index + value_type.len()..].trim();
                if !value.is_empty() {
                    return Some(value.to_string());
                }
            }
        }
        None
    })
}

#[cfg(windows)]
fn expand_windows_env_vars(value: &str) -> String {
    let mut expanded = String::new();
    let mut remaining = value;

    while let Some(start) = remaining.find('%') {
        expanded.push_str(&remaining[..start]);
        let after_start = &remaining[start + 1..];
        if let Some(end) = after_start.find('%') {
            let name = &after_start[..end];
            if name.is_empty() {
                expanded.push('%');
            } else if let Some(replacement) = std::env::var_os(name) {
                expanded.push_str(&replacement.to_string_lossy());
            } else {
                expanded.push('%');
                expanded.push_str(name);
                expanded.push('%');
            }
            remaining = &after_start[end + 1..];
        } else {
            expanded.push('%');
            expanded.push_str(after_start);
            remaining = "";
        }
    }

    expanded.push_str(remaining);
    expanded
}

#[cfg(windows)]
fn windows_registry_path_values() -> Vec<String> {
    let Some(reg) = windows_system_executable("reg.exe") else {
        return Vec::new();
    };
    [
        (r"HKCU\Environment", "Path"),
        (
            r"HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Environment",
            "Path",
        ),
    ]
    .into_iter()
    .filter_map(|(key, value_name)| {
        let mut command = Command::new(&reg);
        command
            .args(["query", key, "/v", value_name])
            .stdin(Stdio::null());
        configure_hidden_command(&mut command);
        let output = command.output().ok()?;
        if !output.status.success() {
            return None;
        }
        let text = String::from_utf8_lossy(&output.stdout);
        parse_windows_registry_path_value(&text).map(|value| expand_windows_env_vars(&value))
    })
    .collect()
}

fn path_executable_candidates(executable_name: &str) -> Vec<PathBuf> {
    let mut candidates = Vec::new();
    if let Some(path) = std::env::var_os("PATH") {
        append_executable_candidates_from_path_value(&mut candidates, &path, executable_name);
    }
    #[cfg(windows)]
    {
        for path in windows_registry_path_values() {
            append_executable_candidates_from_path_value(
                &mut candidates,
                OsStr::new(&path),
                executable_name,
            );
        }
    }
    candidates
}

fn path_ffmpeg_candidates() -> Vec<PathBuf> {
    path_executable_candidates(ffmpeg_executable_name())
}

fn path_ffprobe_candidates() -> Vec<PathBuf> {
    path_executable_candidates(if cfg!(windows) {
        "ffprobe.exe"
    } else {
        "ffprobe"
    })
}

fn ffprobe_version(path: &Path) -> Result<String, String> {
    let output = run_command_with_timeout(path, &["-version"], FFMPEG_CHECK_TIMEOUT)?;
    if !output.success {
        let detail = output.stderr.trim();
        return Err(if detail.is_empty() {
            "`ffprobe -version`が失敗しました。".to_string()
        } else {
            format!("`ffprobe -version`が失敗しました: {detail}")
        });
    }
    output
        .stdout
        .lines()
        .find(|line| line.trim_start().starts_with("ffprobe version "))
        .map(str::trim)
        .map(str::to_string)
        .ok_or_else(|| "ffprobeのバージョン情報を確認できませんでした。".to_string())
}

fn find_ffprobe() -> Result<(PathBuf, String), String> {
    let candidates = path_ffprobe_candidates();
    let mut errors = Vec::new();
    for candidate in candidates {
        let label = candidate.display().to_string();
        match ffprobe_version(&candidate) {
            Ok(version) => return Ok((candidate, version)),
            Err(err) => errors.push(format!("{label}: {err}")),
        }
    }
    if errors.is_empty() {
        Err("PATH上にffprobeが見つかりません。".to_string())
    } else {
        Err(format!(
            "PATH上のffprobeを利用できません: {}",
            errors.join(" / ")
        ))
    }
}

fn combine_warnings(warnings: impl IntoIterator<Item = Option<String>>) -> Option<String> {
    let warnings = warnings.into_iter().flatten().collect::<Vec<_>>();
    (!warnings.is_empty()).then(|| warnings.join(" / "))
}

fn status_from_validated(
    validated: ValidatedFfmpeg,
    source: &str,
    folder_path: Option<String>,
    warning: Option<String>,
    ffprobe: Option<(PathBuf, String)>,
) -> NativeFfmpegStatus {
    let gpu_encoder = detect_gpu_encoder(&validated);
    NativeFfmpegStatus {
        platform: native_platform(),
        supported: true,
        available: true,
        source: Some(source.to_string()),
        path: Some(validated.path.to_string_lossy().into_owned()),
        version: Some(validated.version),
        error: None,
        warning,
        folder_path,
        ffprobe_path: ffprobe
            .as_ref()
            .map(|(path, _)| path.to_string_lossy().into_owned()),
        ffprobe_version: ffprobe.map(|(_, version)| version),
        video_formats: validated.video_formats,
        mov_codecs: validated.mov_codecs,
        gpu_encoder,
    }
}

fn native_ffmpeg_status(app: &tauri::AppHandle) -> NativeFfmpegStatus {
    if !native_ffmpeg_supported_target() {
        return NativeFfmpegStatus {
            platform: native_platform(),
            supported: false,
            available: false,
            source: None,
            path: None,
            version: None,
            error: Some(
                "FFmpeg動画出力はWindows x64またはmacOSデスクトップ版で利用できます。".to_string(),
            ),
            warning: None,
            folder_path: None,
            ffprobe_path: None,
            ffprobe_version: None,
            video_formats: Vec::new(),
            mov_codecs: Vec::new(),
            gpu_encoder: None,
        };
    }

    let (folder, folder_error) = if cfg!(target_os = "windows") {
        match ensure_ffmpeg_dir(app) {
            Ok(dir) => (Some(dir), None),
            Err(err) => (ffmpeg_dir(app).ok(), Some(err)),
        }
    } else {
        (None, None)
    };
    let folder_path = folder
        .as_ref()
        .map(|path| path.to_string_lossy().into_owned());
    let (ffprobe, ffprobe_error) = if cfg!(target_os = "macos") {
        match find_ffprobe() {
            Ok(probe) => (Some(probe), None),
            Err(err) => (None, Some(err)),
        }
    } else {
        (None, None)
    };
    let local_path = folder
        .as_ref()
        .map(|dir| dir.join(ffmpeg_executable_name()));
    let local_result = local_path.as_ref().and_then(|path| {
        if !path.exists() {
            None
        } else {
            match validate_ffmpeg(path) {
                Ok(validated) => {
                    return Some(Ok(validated));
                }
                Err(err) => Some(Err(format!(
                    "K-GG専用フォルダの{}を利用できません: {err}",
                    ffmpeg_executable_name()
                ))),
            }
        }
    });

    let selection = choose_candidate(local_result, || {
        path_ffmpeg_candidates()
            .into_iter()
            .map(|candidate| {
                let label = candidate.display().to_string();
                let result = validate_ffmpeg(&candidate);
                (label, result)
            })
            .collect()
    });
    let warning = combine_warnings([selection.warning, folder_error, ffprobe_error]);
    if let Some((validated, source)) = selection.selected {
        return status_from_validated(validated, source, folder_path, warning, ffprobe);
    }

    let error = if !selection.errors.is_empty() {
        format!(
            "PATH上のFFmpegを利用できません: {}",
            selection.errors.join(" / ")
        )
    } else {
        "利用可能なFFmpegが見つかりません。FFmpegをPATHに追加してから再確認してください。"
            .to_string()
    };
    NativeFfmpegStatus {
        platform: native_platform(),
        supported: true,
        available: false,
        source: None,
        path: None,
        version: None,
        error: Some(error),
        warning,
        folder_path,
        ffprobe_path: ffprobe
            .as_ref()
            .map(|(path, _)| path.to_string_lossy().into_owned()),
        ffprobe_version: ffprobe.map(|(_, version)| version),
        video_formats: Vec::new(),
        mov_codecs: Vec::new(),
        gpu_encoder: None,
    }
}

// 起動時にも呼ばれ、FFmpegの起動とGPUのテストエンコードで時間がかかるため、
// UIスレッドを止めないよう非同期スレッドで実行する。
#[tauri::command(async)]
fn get_native_ffmpeg_status(app: tauri::AppHandle) -> NativeFfmpegStatus {
    native_ffmpeg_status(&app)
}

// 数百のフォントファイルを読むため、UIスレッドを止めないよう非同期スレッドで実行する。
#[tauri::command(async)]
fn list_system_fonts() -> Vec<String> {
    let mut fonts: Vec<String> = Vec::new();
    let mut seen = std::collections::HashSet::new();

    for directory in font_directories() {
        scan_font_directory(&directory, &mut fonts, &mut seen);
    }
    for family in registry_font_families() {
        if seen.insert(family.clone()) {
            fonts.push(family);
        }
    }

    fonts.sort();
    fonts
}

fn font_directories() -> Vec<PathBuf> {
    let mut dirs = Vec::new();
    #[cfg(windows)]
    {
        if let Some(root) = std::env::var_os("SystemRoot") {
            dirs.push(PathBuf::from(root).join("Fonts"));
        }
        // User-installed fonts (including per-user installs, Adobe, Morisawa, etc.).
        if let Some(local) = std::env::var_os("LOCALAPPDATA") {
            dirs.push(
                PathBuf::from(local)
                    .join("Microsoft")
                    .join("Windows")
                    .join("Fonts"),
            );
        }
        if let Some(program_files) = std::env::var_os("ProgramFiles") {
            dirs.push(PathBuf::from(&program_files).join("Fonts"));
            dirs.push(
                PathBuf::from(&program_files)
                    .join("Common Files")
                    .join("Adobe")
                    .join("Fonts"),
            );
            dirs.push(PathBuf::from(&program_files).join("Morisawa"));
        }
        if let Some(program_files_x86) = std::env::var_os("ProgramFiles(x86)") {
            dirs.push(
                PathBuf::from(program_files_x86)
                    .join("Common Files")
                    .join("Adobe")
                    .join("Fonts"),
            );
        }
    }
    #[cfg(target_os = "macos")]
    {
        dirs.push(PathBuf::from("/System/Library/Fonts"));
        dirs.push(PathBuf::from("/Library/Fonts"));
        dirs.push(PathBuf::from("/Library/Application Support/Adobe/Fonts"));
        if let Some(home) = std::env::var_os("HOME") {
            dirs.push(PathBuf::from(home).join("Library").join("Fonts"));
        }
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        dirs.push(PathBuf::from("/usr/share/fonts"));
        dirs.push(PathBuf::from("/usr/local/share/fonts"));
        if let Some(home) = std::env::var_os("HOME") {
            dirs.push(PathBuf::from(home).join(".fonts"));
            dirs.push(
                PathBuf::from(home)
                    .join(".local")
                    .join("share")
                    .join("fonts"),
            );
        }
    }
    dirs
}

#[cfg(windows)]
fn parse_registry_font_output(output: &str) -> Vec<String> {
    output
        .lines()
        .filter_map(|line| {
            // Registry value lines look like:
            //   "    Arial (TrueType)    REG_SZ    arial.ttf"
            // The family name is the value name before "REG_SZ", with the
            // "(TrueType)" / "(OpenType)" suffix stripped.
            let type_start = line.find("REG_SZ")?;
            let raw = line[..type_start].trim();
            let family = raw.split(" (").next().unwrap_or(raw).trim();
            // A TrueType collection is registered as "A & B & C (TrueType)".
            Some(
                family
                    .split(" & ")
                    .map(str::trim)
                    .filter(|name| !name.is_empty())
                    .map(str::to_string)
                    .collect::<Vec<_>>(),
            )
        })
        .flatten()
        .collect()
}

#[cfg(windows)]
fn registry_font_families() -> Vec<String> {
    let Some(reg) = windows_system_executable("reg.exe") else {
        return Vec::new();
    };
    let mut command = Command::new(&reg);
    command
        .args([
            "query",
            r"HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Fonts",
            "/s",
        ])
        .stdin(Stdio::null());
    configure_hidden_command(&mut command);
    let Ok(output) = command.output() else {
        return Vec::new();
    };
    if !output.status.success() {
        return Vec::new();
    }
    let text = String::from_utf8_lossy(&output.stdout);
    parse_registry_font_output(&text)
}

#[cfg(not(windows))]
fn registry_font_families() -> Vec<String> {
    Vec::new()
}

fn scan_font_directory(
    directory: &Path,
    fonts: &mut Vec<String>,
    seen: &mut std::collections::HashSet<String>,
) {
    let Ok(entries) = std::fs::read_dir(directory) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            scan_font_directory(&path, fonts, seen);
            continue;
        }
        let Some(extension) = path.extension().and_then(OsStr::to_str) else {
            continue;
        };
        let extension = extension.to_ascii_lowercase();
        if !matches!(extension.as_str(), "ttf" | "otf" | "ttc") {
            continue;
        }
        // Prefer the names stored in the font itself. They are what a WebView
        // can resolve, unlike names guessed from the file name.
        let mut names = font_names::read_font_names(&path);
        if names.is_empty() {
            if let Some(file_name) = path.file_stem().and_then(OsStr::to_str) {
                names.push(font_name_from_file_name(file_name));
            }
        }
        for name in names {
            if !name.is_empty() && seen.insert(name.clone()) {
                fonts.push(name);
            }
        }
    }
}

/// Derive a CSS font-family candidate from a font file name. The browser then
/// falls back to the closest installed family if the exact name differs.
fn font_name_from_file_name(file_name: &str) -> String {
    file_name
        .split(|ch: char| !(ch.is_alphanumeric() || ch == ' '))
        .filter(|part| !part.is_empty() && part.len() > 1)
        .map(|part| {
            let mut chars = part.chars();
            match chars.next() {
                Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
                None => String::new(),
            }
        })
        .collect::<Vec<_>>()
        .join(" ")
}

#[tauri::command]
fn open_native_ffmpeg_folder(app: tauri::AppHandle) -> Result<(), String> {
    if !cfg!(all(target_os = "windows", target_arch = "x86_64")) {
        return Err(
            "macOSではFFmpegをPATHから利用します。K-GG専用フォルダはありません。".to_string(),
        );
    }
    let directory = ensure_ffmpeg_dir(&app)?;
    app.opener()
        .reveal_item_in_dir(&directory)
        .map_err(|err| format!("FFmpegフォルダを開けませんでした: {err}"))
}

#[tauri::command]
fn open_figma_connector_folder(app: tauri::AppHandle) -> Result<(), String> {
    let directory = figma_connector_directory(&app)?;
    app.opener()
        .reveal_item_in_dir(&directory)
        .map_err(|err| format!("Figma Connectorフォルダーを開けませんでした: {err}"))
}

fn figma_connector_directory(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    #[cfg(debug_assertions)]
    {
        let source_directory =
            PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../connectors/figma");
        if has_figma_connector_files(&source_directory) {
            return Ok(source_directory);
        }
    }

    let resource_directory = app
        .path()
        .resolve("connectors/figma", tauri::path::BaseDirectory::Resource)
        .map_err(|error| format!("Figma Connectorの場所を取得できませんでした: {error}"))?;
    if has_figma_connector_files(&resource_directory) {
        return Ok(resource_directory);
    }

    Err("Figma Connectorの配布ファイルを見つけられません。K-GG Desktopを再インストールしてください。".to_string())
}

fn has_figma_connector_files(directory: &Path) -> bool {
    ["manifest.json", "dist/main.js", "src/ui.html"]
        .iter()
        .all(|relative_path| directory.join(relative_path).is_file())
}

#[tauri::command]
fn open_ffmpeg_builds_page(app: tauri::AppHandle) -> Result<(), String> {
    let url = if cfg!(target_os = "macos") {
        "https://formulae.brew.sh/formula/ffmpeg"
    } else {
        FFMPEG_BUILDS_URL
    };
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|err| format!("FFmpegの案内ページを開けませんでした: {err}"))
}

fn presets_file_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_data_dir()
        .map(|dir| dir.join("presets").join("presets.json"))
        .map_err(|err| format!("アプリデータの場所を取得できませんでした: {err}"))
}

fn legacy_presets_file_path() -> Result<PathBuf, String> {
    let exe_path = std::env::current_exe()
        .map_err(|err| format!("実行ファイルの場所を取得できませんでした: {err}"))?;
    let exe_dir = exe_path
        .parent()
        .ok_or_else(|| "実行ファイルの親ディレクトリを取得できませんでした。".to_string())?;
    Ok(exe_dir.join("presets").join("presets.json"))
}

fn temporary_path(path: &Path) -> PathBuf {
    path.with_extension("json.tmp")
}

fn backup_path(path: &Path) -> PathBuf {
    path.with_extension("json.bak")
}

fn recover_interrupted_write(path: &Path) -> Result<(), String> {
    if path.exists() {
        let _ = std::fs::remove_file(temporary_path(path));
        let _ = std::fs::remove_file(backup_path(path));
        return Ok(());
    }

    let backup = backup_path(path);
    if backup.exists() {
        std::fs::rename(&backup, path)
            .map_err(|err| format!("プリセットのバックアップ復旧に失敗しました: {err}"))?;
        let _ = std::fs::remove_file(temporary_path(path));
        return Ok(());
    }

    let temporary = temporary_path(path);
    if temporary.exists() {
        let text = std::fs::read_to_string(&temporary)
            .map_err(|err| format!("一時プリセットファイルの読み込みに失敗しました: {err}"))?;
        let parsed: serde_json::Value = serde_json::from_str(&text)
            .map_err(|err| format!("一時プリセットファイルが破損しています: {err}"))?;
        if !parsed.is_array() {
            return Err("一時プリセットファイルの形式が不正です。".to_string());
        }
        std::fs::rename(&temporary, path)
            .map_err(|err| format!("一時プリセットファイルの復旧に失敗しました: {err}"))?;
    }

    Ok(())
}

fn replace_presets_file(path: &Path, text: &str) -> Result<(), String> {
    let dir = path
        .parent()
        .ok_or_else(|| "プリセットディレクトリの場所を取得できませんでした。".to_string())?;
    std::fs::create_dir_all(dir)
        .map_err(|err| format!("プリセットディレクトリの作成に失敗しました: {err}"))?;
    recover_interrupted_write(path)?;

    let temporary = temporary_path(path);
    let backup = backup_path(path);
    let mut file = std::fs::File::create(&temporary)
        .map_err(|err| format!("一時プリセットファイルの作成に失敗しました: {err}"))?;
    file.write_all(text.as_bytes())
        .and_then(|_| file.sync_all())
        .map_err(|err| format!("一時プリセットファイルの保存に失敗しました: {err}"))?;

    let had_current = path.exists();
    if had_current {
        let _ = std::fs::remove_file(&backup);
        std::fs::rename(path, &backup)
            .map_err(|err| format!("既存プリセットの退避に失敗しました: {err}"))?;
    }

    if let Err(err) = std::fs::rename(&temporary, path) {
        if had_current {
            let _ = std::fs::rename(&backup, path);
        }
        return Err(format!("プリセットファイルの置き換えに失敗しました: {err}"));
    }

    if had_current {
        let _ = std::fs::remove_file(backup);
    }
    Ok(())
}

fn is_supported_preset_document(value: &serde_json::Value) -> bool {
    if value.is_array() {
        return true;
    }
    value.get("format").and_then(serde_json::Value::as_str) == Some("kgg-preset-library")
        && value.get("version").and_then(serde_json::Value::as_u64) == Some(2)
        && value
            .get("folders")
            .is_some_and(serde_json::Value::is_array)
        && value
            .get("presets")
            .is_some_and(serde_json::Value::is_array)
}

fn migrate_legacy_presets(path: &Path, legacy_path: &Path) -> Result<(), String> {
    if path.exists() || !legacy_path.exists() {
        return Ok(());
    }

    let text = std::fs::read_to_string(legacy_path)
        .map_err(|err| format!("旧プリセットファイルの読み込みに失敗しました: {err}"))?;
    let parsed: serde_json::Value = serde_json::from_str(&text)
        .map_err(|err| format!("旧プリセットファイルが破損しています: {err}"))?;
    if !parsed.is_array() {
        return Err("旧プリセットファイルの形式が不正です。".to_string());
    }
    replace_presets_file(path, &text)
}

#[tauri::command]
fn load_presets_file(app: tauri::AppHandle) -> Result<serde_json::Value, String> {
    let path = presets_file_path(&app)?;
    recover_interrupted_write(&path)?;
    migrate_legacy_presets(&path, &legacy_presets_file_path()?)?;

    match std::fs::read_to_string(&path) {
        Ok(text) => {
            let parsed: serde_json::Value = serde_json::from_str(&text)
                .map_err(|err| format!("プリセットファイルの読み込みに失敗しました: {err}"))?;
            if is_supported_preset_document(&parsed) {
                Ok(parsed)
            } else {
                Err("プリセットファイルの形式またはバージョンが不正です。".to_string())
            }
        }
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => {
            Ok(serde_json::Value::Array(vec![]))
        }
        Err(err) => Err(format!("プリセットファイルの読み込みに失敗しました: {err}")),
    }
}

#[tauri::command]
fn save_presets_file(app: tauri::AppHandle, presets: serde_json::Value) -> Result<(), String> {
    if !is_supported_preset_document(&presets) {
        return Err("プリセットデータの形式またはバージョンが不正です。".to_string());
    }

    let path = presets_file_path(&app)?;
    let text = serde_json::to_string_pretty(&presets)
        .map_err(|err| format!("プリセットデータの変換に失敗しました: {err}"))?;
    replace_presets_file(&path, &text)
}

fn canonical_video_export_root() -> Result<PathBuf, String> {
    let root = std::env::temp_dir().join(VIDEO_EXPORT_TEMP_DIR);
    std::fs::canonicalize(&root)
        .map_err(|err| format!("動画書き出し用一時フォルダを確認できませんでした: {err}"))
}

fn validate_video_export_path(
    value: &str,
    expected_filename: &str,
    label: &str,
) -> Result<PathBuf, String> {
    let path = PathBuf::from(value);
    if !path.is_absolute() {
        return Err(format!("{label}は絶対パスである必要があります。"));
    }
    if path.file_name() != Some(OsStr::new(expected_filename)) {
        return Err(format!("{label}のファイル名が不正です。"));
    }
    let parent = path
        .parent()
        .ok_or_else(|| format!("{label}の親フォルダを確認できませんでした。"))?;
    let parent = std::fs::canonicalize(parent)
        .map_err(|err| format!("{label}の親フォルダを確認できませんでした: {err}"))?;
    let root = canonical_video_export_root()?;
    if !parent.starts_with(&root) {
        return Err(format!(
            "{label}はK-GGの動画書き出し用一時フォルダ内にある必要があります。"
        ));
    }
    Ok(path)
}

fn qtrle_ffmpeg_args(input_pattern: &Path, output_path: &Path, fps: u32) -> Vec<String> {
    let mut args = image_sequence_input_args(input_pattern, fps);
    args.extend([
        "-c:v".to_string(),
        "qtrle".to_string(),
        "-pix_fmt".to_string(),
        "rgb24".to_string(),
        output_path.to_string_lossy().into_owned(),
    ]);
    args
}

fn h264_rgb_ffmpeg_args(
    input_pattern: &Path,
    output_path: &Path,
    fps: u32,
    quality: &str,
) -> Result<Vec<String>, String> {
    let mut args = image_sequence_input_args(input_pattern, fps);
    args.extend([
        "-c:v".to_string(),
        "libx264".to_string(),
        "-crf".to_string(),
        mp4_crf_for_quality(quality)?.to_string(),
        "-preset".to_string(),
        "slow".to_string(),
        "-vf".to_string(),
        "pad=ceil(iw/2)*2:ceil(ih/2)*2:0:0,format=yuv420p,setsar=1".to_string(),
        "-pix_fmt".to_string(),
        "yuv420p".to_string(),
        "-color_range".to_string(),
        "tv".to_string(),
        "-colorspace".to_string(),
        "bt709".to_string(),
        "-x264-params".to_string(),
        "colorprim=bt709:transfer=bt709:colormatrix=bt709".to_string(),
        "-color_primaries".to_string(),
        "bt709".to_string(),
        "-color_trc".to_string(),
        "bt709".to_string(),
        "-movflags".to_string(),
        "+faststart".to_string(),
        output_path.to_string_lossy().into_owned(),
    ]);
    Ok(args)
}

/// GPUエンコーダーの品質指定。CPU版のCRFと同じ3段階を各エンコーダーの固定品質モードへ対応させる。
fn hardware_h264_quality_args(encoder: &str, quality: &str) -> Result<Vec<String>, String> {
    let level_value = mp4_crf_for_quality(quality)?.to_string();
    let level = level_value.as_str();
    let args: Vec<&str> = match encoder {
        "h264_nvenc" => vec![
            "-preset", "p5", "-rc", "vbr", "-cq", level, "-b:v", "0",
        ],
        "h264_qsv" => vec!["-preset", "slower", "-global_quality", level],
        "h264_amf" => vec![
            "-quality", "quality", "-rc", "cqp", "-qp_i", level, "-qp_p", level, "-qp_b",
            level,
        ],
        // VideoToolboxは1〜100（大きいほど高品質）で指定する。
        "h264_videotoolbox" => {
            let vt_quality = match quality {
                "high" => "80",
                "balanced" => "65",
                _ => "50",
            };
            return Ok(vec!["-q:v".to_string(), vt_quality.to_string()]);
        }
        _ => return Err(format!("未対応のGPUエンコーダーです: {encoder}")),
    };
    Ok(args.into_iter().map(str::to_string).collect())
}

/// MP4（H.264）をGPUでエンコードする引数。色メタデータ・寸法padding・faststartはCPU版と揃える。
fn h264_hardware_ffmpeg_args(
    input_pattern: &Path,
    output_path: &Path,
    fps: u32,
    quality: &str,
    encoder: &str,
) -> Result<Vec<String>, String> {
    let pixel_format = hardware_pixel_format(encoder);
    let mut args = image_sequence_input_args(input_pattern, fps);
    args.extend(["-c:v".to_string(), encoder.to_string()]);
    args.extend(hardware_h264_quality_args(encoder, quality)?);
    args.extend([
        "-vf".to_string(),
        format!("pad=ceil(iw/2)*2:ceil(ih/2)*2:0:0,format={pixel_format},setsar=1"),
        "-pix_fmt".to_string(),
        pixel_format.to_string(),
        "-color_range".to_string(),
        "tv".to_string(),
        "-colorspace".to_string(),
        "bt709".to_string(),
        "-color_primaries".to_string(),
        "bt709".to_string(),
        "-color_trc".to_string(),
        "bt709".to_string(),
        "-movflags".to_string(),
        "+faststart".to_string(),
        output_path.to_string_lossy().into_owned(),
    ]);
    Ok(args)
}

fn image_sequence_input_args(input_pattern: &Path, fps: u32) -> Vec<String> {
    vec![
        "-y".to_string(),
        "-hide_banner".to_string(),
        "-loglevel".to_string(),
        "error".to_string(),
        "-framerate".to_string(),
        fps.to_string(),
        "-start_number".to_string(),
        "0".to_string(),
        "-i".to_string(),
        input_pattern.to_string_lossy().into_owned(),
    ]
}

/// GIFの最大ファイルサイズとして受け付ける範囲（MB、1MB = 1,000,000 bytes）。
const GIF_MAX_FILE_MB_RANGE: std::ops::RangeInclusive<u32> = 1..=1000;
/// 上限を超えた場合に縮小して再エンコードする最大回数（初回を含む）。
const GIF_SIZE_FIT_MAX_ATTEMPTS: usize = 6;
/// これ以上は縮小しない下限倍率。
const GIF_MIN_SCALE: f64 = 0.05;

fn gif_max_file_bytes(max_file_mb: Option<u32>) -> Result<Option<u64>, String> {
    match max_file_mb {
        None => Ok(None),
        Some(mb) if GIF_MAX_FILE_MB_RANGE.contains(&mb) => Ok(Some(u64::from(mb) * 1_000_000)),
        Some(mb) => Err(format!("GIFの最大ファイルサイズが不正です: {mb}MB")),
    }
}

/// GIFのサイズは画素数にほぼ比例するため、面積比の平方根に余裕を掛けて次の倍率を決める。
/// 下限倍率まで縮小済みならNoneを返す。
fn next_gif_scale(scale: f64, actual_bytes: u64, limit_bytes: u64) -> Option<f64> {
    if scale <= GIF_MIN_SCALE {
        return None;
    }
    let ratio = (limit_bytes as f64 / actual_bytes as f64).sqrt() * 0.92;
    Some((scale * ratio).clamp(GIF_MIN_SCALE, scale * 0.95))
}

fn gif_ffmpeg_args(input_pattern: &Path, output_path: &Path, fps: u32, scale: f64) -> Vec<String> {
    let mut args = image_sequence_input_args(input_pattern, fps);
    // 最大ファイルサイズに収めるための縮小は、パレット生成より前に行う。
    let scale_filter = if scale < 1.0 {
        format!("scale=iw*{scale:.4}:-1:flags=lanczos,")
    } else {
        String::new()
    };
    args.extend([
        // 全フレームから256色パレットを生成し、同じ入力へ適用する2段フィルター。
        "-filter_complex".to_string(),
        format!("[0:v]{scale_filter}split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=sierra2_4a:diff_mode=rectangle"),
        "-c:v".to_string(),
        "gif".to_string(),
        "-loop".to_string(),
        "0".to_string(),
        output_path.to_string_lossy().into_owned(),
    ]);
    args
}

fn vp9_webm_ffmpeg_args(
    input_pattern: &Path,
    output_path: &Path,
    fps: u32,
    quality: &str,
) -> Result<Vec<String>, String> {
    let mut args = image_sequence_input_args(input_pattern, fps);
    args.extend([
        "-c:v".to_string(),
        "libvpx-vp9".to_string(),
        "-crf".to_string(),
        webm_crf_for_quality(quality)?.to_string(),
        "-b:v".to_string(),
        "0".to_string(),
        "-deadline".to_string(),
        "good".to_string(),
        "-cpu-used".to_string(),
        "2".to_string(),
        "-row-mt".to_string(),
        "1".to_string(),
        "-vf".to_string(),
        "pad=ceil(iw/2)*2:ceil(ih/2)*2:0:0,format=yuv420p,setsar=1".to_string(),
        "-pix_fmt".to_string(),
        "yuv420p".to_string(),
        "-color_range".to_string(),
        "tv".to_string(),
        "-colorspace".to_string(),
        "bt709".to_string(),
        "-color_primaries".to_string(),
        "bt709".to_string(),
        "-color_trc".to_string(),
        "bt709".to_string(),
        output_path.to_string_lossy().into_owned(),
    ]);
    Ok(args)
}

fn encode_native_video_blocking(
    app: tauri::AppHandle,
    format: String,
    input_pattern: String,
    output_path: String,
    fps: u32,
    quality: String,
    gif_max_file_mb: Option<u32>,
    use_gpu: bool,
    mov_codec: Option<String>,
) -> Result<String, String> {
    let format = NativeVideoFormat::parse(&format)?;
    let mov_codec = if format == NativeVideoFormat::Mov {
        Some(MovCodec::parse(mov_codec.as_deref().unwrap_or("h264"))?)
    } else {
        None
    };
    let gif_limit_bytes = if format == NativeVideoFormat::Gif {
        gif_max_file_bytes(gif_max_file_mb)?
    } else {
        None
    };
    let status = native_ffmpeg_status(&app);
    let ffmpeg_path = status
        .path
        .ok_or_else(|| "利用可能なFFmpegが見つかりません。".to_string())?;
    if let Some(codec) = mov_codec {
        if !status.mov_codecs.contains(&codec.id()) {
            return Err(format!(
                "検出したFFmpegは{}エンコーダーに対応していません。",
                codec.encoder()
            ));
        }
    }
    if !status.video_formats.contains(&format.id()) {
        return Err(format!(
            "検出したFFmpegは{}エンコーダーに対応していません。",
            format.encoder()
        ));
    }
    let input_pattern =
        validate_video_export_path(&input_pattern, "frame_%04d.png", "入力パターン")?;
    let output_path =
        validate_video_export_path(&output_path, format.output_filename(), "出力ファイル")?;

    // GPUエンコードはMP4（H.264）だけが対象。GPUで失敗した場合は出力を破棄してCPU（libx264）へ戻す。
    if let (NativeVideoFormat::Mp4, true, Some(gpu_encoder)) = (format, use_gpu, status.gpu_encoder)
    {
        let args = h264_hardware_ffmpeg_args(
            &input_pattern,
            &output_path,
            fps,
            &quality,
            gpu_encoder,
        )?;
        match run_ffmpeg(&ffmpeg_path, args, format) {
            Ok(()) => return Ok(gpu_encoder.to_string()),
            Err(err) => {
                eprintln!("GPUエンコード({gpu_encoder})に失敗したためCPUで再試行します: {err}");
                let _ = std::fs::remove_file(&output_path);
            }
        }
    }

    let mut scale = 1.0;
    for attempt in 1..=GIF_SIZE_FIT_MAX_ATTEMPTS {
        let args = match mov_codec {
            Some(codec) => codec.ffmpeg_args(&input_pattern, &output_path, fps, &quality)?,
            None => format.ffmpeg_args(&input_pattern, &output_path, fps, &quality, scale)?,
        };
        run_ffmpeg(&ffmpeg_path, args, format)?;
        let Some(limit_bytes) = gif_limit_bytes else {
            return Ok(mov_codec
                .map(MovCodec::encoder)
                .unwrap_or_else(|| format.encoder())
                .to_string());
        };
        let actual_bytes = std::fs::metadata(&output_path)
            .map_err(|err| format!("書き出したGIFのサイズを確認できません: {err}"))?
            .len();
        if actual_bytes < limit_bytes {
            return Ok(format.encoder().to_string());
        }
        match next_gif_scale(scale, actual_bytes, limit_bytes) {
            Some(next) if attempt < GIF_SIZE_FIT_MAX_ATTEMPTS => scale = next,
            _ => {
                return Err(format!(
                    "GIFを{}MB未満に収められませんでした（{:.0}%に縮小して{:.1}MB）。長さやFPSを減らすか、最大ファイルサイズを上げてください。",
                    limit_bytes / 1_000_000,
                    scale * 100.0,
                    actual_bytes as f64 / 1_000_000.0,
                ));
            }
        }
    }
    unreachable!("GIF size fitting loop always returns");
}

fn run_ffmpeg(
    ffmpeg_path: &str,
    args: Vec<String>,
    format: NativeVideoFormat,
) -> Result<(), String> {
    let mut command = Command::new(ffmpeg_path);
    command.args(args);
    configure_hidden_command(&mut command);
    let output = command
        .output()
        .map_err(|err| format!("FFmpeg の起動に失敗しました: {err}"))?;

    if output.status.success() {
        return Ok(());
    }

    let stderr = String::from_utf8_lossy(&output.stderr);
    Err(if stderr.trim().is_empty() {
        format!(
            "FFmpeg {} エンコードに失敗しました。",
            format.id().to_ascii_uppercase()
        )
    } else {
        stderr.trim().to_string()
    })
}

#[tauri::command]
async fn encode_native_video(
    app: tauri::AppHandle,
    format: String,
    input_pattern: String,
    output_path: String,
    fps: u32,
    quality: Option<String>,
    gif_max_file_mb: Option<u32>,
    use_gpu: Option<bool>,
    mov_codec: Option<String>,
) -> Result<String, String> {
    let quality = quality.unwrap_or_else(|| {
        if format == "mov" { "balanced" } else { "high" }.to_string()
    });
    let use_gpu = use_gpu.unwrap_or(false);
    tauri::async_runtime::spawn_blocking(move || {
        encode_native_video_blocking(
            app,
            format,
            input_pattern,
            output_path,
            fps,
            quality,
            gif_max_file_mb,
            use_gpu,
            mov_codec,
        )
    })
    .await
    .map_err(|err| format!("FFmpeg処理スレッドが終了しました: {err}"))?
}

#[cfg(test)]
mod tests {
    use super::{available_mov_codecs, MovCodec};
    use super::{
        append_ffmpeg_candidates_from_path_value, available_video_formats, backup_path,
        choose_candidate, encoder_list_has, gif_ffmpeg_args, gif_max_file_bytes,
        h264_hardware_ffmpeg_args, h264_rgb_ffmpeg_args, hardware_h264_encoders,
        migrate_legacy_presets, mp4_crf_for_quality, next_gif_scale,
        qtrle_ffmpeg_args, recover_interrupted_write, replace_presets_file,
        validate_video_export_path, vp9_webm_ffmpeg_args, webm_crf_for_quality, NativeVideoFormat,
        GIF_MIN_SCALE, VIDEO_EXPORT_TEMP_DIR,
    };
    use std::path::{Path, PathBuf};
    use std::time::{SystemTime, UNIX_EPOCH};

    fn test_dir(name: &str) -> PathBuf {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("system clock should be after the Unix epoch")
            .as_nanos();
        std::env::temp_dir().join(format!("kgg-{name}-{}-{nonce}", std::process::id()))
    }

    fn has_pair(args: &[String], first: &str, second: &str) -> bool {
        args.windows(2)
            .any(|pair| pair[0] == first && pair[1] == second)
    }

    #[test]
    fn mov_codecs_select_compression_and_reject_unknown_options() {
        let input = Path::new("frame_%04d.png");
        let output = Path::new("output.mov");
        for (quality, crf, profile) in [("high", "18", "3"), ("balanced", "22", "2"), ("small", "27", "1")] {
            let h264 = MovCodec::H264.ffmpeg_args(input, output, 30, quality).unwrap();
            assert!(has_pair(&h264, "-c:v", "libx264"));
            assert!(has_pair(&h264, "-crf", crf));
            assert!(has_pair(&h264, "-pix_fmt", "yuv420p"));
            assert!(has_pair(&h264, "-movflags", "+faststart"));
            assert!(has_pair(&h264, "-colorspace", "bt709"));
            let prores = MovCodec::Prores.ffmpeg_args(input, output, 30, quality).unwrap();
            assert!(has_pair(&prores, "-c:v", "prores_ks"));
            assert!(has_pair(&prores, "-profile:v", profile));
            assert!(has_pair(&prores, "-pix_fmt", "yuv422p10le"));
        }
        assert!(has_pair(&MovCodec::Qtrle.ffmpeg_args(input, output, 30, "balanced").unwrap(), "-c:v", "qtrle"));
        assert!(MovCodec::parse("injected-codec").is_err());
        assert!(MovCodec::H264.ffmpeg_args(input, output, 30, "invalid").is_err());
        assert!(MovCodec::Prores.ffmpeg_args(input, output, 30, "invalid").is_err());
        assert_eq!(available_mov_codecs(" V..... qtrle\n V..... libx264\n"), vec!["h264", "qtrle"]);
        assert_eq!(available_mov_codecs(" V..... prores_ks\n V..... qtrle\n V..... libx264\n"), vec!["h264", "prores", "qtrle"]);
    }

    #[test]
    fn prefers_the_app_data_ffmpeg_without_checking_path() {
        let selection = choose_candidate(Some(Ok("local")), || {
            panic!("PATH candidates must not be checked when the local candidate is valid")
        });

        assert_eq!(selection.selected, Some(("local", "app-data-folder")));
        assert!(selection.warning.is_none());
    }

    #[test]
    fn falls_back_to_path_when_the_app_data_ffmpeg_is_invalid() {
        let selection = choose_candidate(Some(Err("local is invalid".to_string())), || {
            vec![("C:\\tools\\ffmpeg.exe".to_string(), Ok("path"))]
        });

        assert_eq!(selection.selected, Some(("path", "system-path")));
        assert_eq!(selection.warning.as_deref(), Some("local is invalid"));
    }

    #[test]
    fn matches_required_encoder_names_as_tokens() {
        let output = " V....D qtrle               QuickTime Animation\n V....D libx264              libx264 H.264";
        assert!(encoder_list_has(output, "qtrle"));
        assert!(encoder_list_has(output, "libx264"));
        assert!(!encoder_list_has(output, "libx264rgb"));
    }

    #[test]
    fn lists_hardware_h264_encoders_in_priority_order() {
        let output = " V....D libx264   H.264\n V....D h264_amf   AMD\n V....D h264_nvenc   NVIDIA\n V....D hevc_nvenc   HEVC";
        assert_eq!(hardware_h264_encoders(output), vec!["h264_nvenc", "h264_amf"]);
        assert!(hardware_h264_encoders(" V....D libx264   H.264").is_empty());
    }

    #[test]
    fn builds_hardware_h264_arguments_with_shared_color_metadata() {
        let input = Path::new("C:\\kgg\\frame_%04d.png");
        let output = Path::new("C:\\kgg\\output.mp4");

        let nvenc = h264_hardware_ffmpeg_args(input, output, 30, "balanced", "h264_nvenc").unwrap();
        assert!(has_pair(&nvenc, "-c:v", "h264_nvenc"));
        assert!(has_pair(&nvenc, "-cq", "22"));
        assert!(has_pair(&nvenc, "-pix_fmt", "yuv420p"));
        assert!(has_pair(&nvenc, "-colorspace", "bt709"));
        assert!(has_pair(&nvenc, "-movflags", "+faststart"));
        assert_eq!(nvenc.last().map(String::as_str), Some("C:\\kgg\\output.mp4"));

        let qsv = h264_hardware_ffmpeg_args(input, output, 30, "high", "h264_qsv").unwrap();
        assert!(has_pair(&qsv, "-global_quality", "18"));
        assert!(has_pair(&qsv, "-pix_fmt", "nv12"));

        let amf = h264_hardware_ffmpeg_args(input, output, 30, "small", "h264_amf").unwrap();
        assert!(has_pair(&amf, "-rc", "cqp"));
        assert!(has_pair(&amf, "-qp_i", "27"));

        let vt = h264_hardware_ffmpeg_args(input, output, 30, "high", "h264_videotoolbox").unwrap();
        assert!(has_pair(&vt, "-q:v", "80"));

        assert!(h264_hardware_ffmpeg_args(input, output, 30, "high", "libx264").is_err());
        assert!(h264_hardware_ffmpeg_args(input, output, 30, "unknown", "h264_nvenc").is_err());
    }

    #[test]
    fn maps_mp4_quality_presets_to_crf_values() {
        assert_eq!(mp4_crf_for_quality("high").unwrap(), 18);
        assert_eq!(mp4_crf_for_quality("balanced").unwrap(), 22);
        assert_eq!(mp4_crf_for_quality("small").unwrap(), 27);
        assert!(mp4_crf_for_quality("unknown").is_err());
    }

    #[test]
    fn builds_qtrle_arguments_with_rgb24_and_sequence_numbering() {
        let args = qtrle_ffmpeg_args(
            Path::new("C:\\kgg\\frame_%04d.png"),
            Path::new("C:\\kgg\\output.mov"),
            24,
        );

        assert_eq!(args[0], "-y");
        assert!(has_pair(&args, "-framerate", "24"));
        assert!(has_pair(&args, "-start_number", "0"));
        assert!(has_pair(&args, "-c:v", "qtrle"));
        assert!(has_pair(&args, "-pix_fmt", "rgb24"));
        assert_eq!(args.last().map(String::as_str), Some("C:\\kgg\\output.mov"));
    }

    #[test]
    fn builds_h264_compatible_arguments_with_quality_and_color_metadata() {
        let args = h264_rgb_ffmpeg_args(
            Path::new("C:\\kgg\\frame_%04d.png"),
            Path::new("C:\\kgg\\output.mp4"),
            30,
            "balanced",
        )
        .expect("balanced quality should be accepted");

        assert!(has_pair(&args, "-c:v", "libx264"));
        assert!(has_pair(&args, "-crf", "22"));
        assert!(has_pair(&args, "-preset", "slow"));
        assert!(has_pair(
            &args,
            "-vf",
            "pad=ceil(iw/2)*2:ceil(ih/2)*2:0:0,format=yuv420p,setsar=1"
        ));
        assert!(has_pair(&args, "-pix_fmt", "yuv420p"));
        assert!(has_pair(&args, "-color_range", "tv"));
        assert!(has_pair(&args, "-colorspace", "bt709"));
        assert!(has_pair(
            &args,
            "-x264-params",
            "colorprim=bt709:transfer=bt709:colormatrix=bt709"
        ));
        assert!(has_pair(&args, "-color_primaries", "bt709"));
        assert!(has_pair(&args, "-color_trc", "bt709"));
        assert!(has_pair(&args, "-movflags", "+faststart"));
        assert_eq!(args.last().map(String::as_str), Some("C:\\kgg\\output.mp4"));
        assert!(h264_rgb_ffmpeg_args(Path::new("in"), Path::new("out"), 24, "invalid").is_err());
    }

    #[test]
    fn registers_native_video_formats_with_unique_ids_and_output_names() {
        for format in NativeVideoFormat::ALL {
            assert_eq!(NativeVideoFormat::parse(format.id()).unwrap(), format);
            assert_eq!(
                format.output_filename(),
                format!("output.{}", format.id()),
                "output filename must use the format id as extension"
            );
        }
        assert!(NativeVideoFormat::parse("avi").is_err());
        assert!(NativeVideoFormat::Mov.required());
        assert!(NativeVideoFormat::Mp4.required());
        assert!(!NativeVideoFormat::Gif.required());
        assert!(!NativeVideoFormat::Webm.required());
    }

    #[test]
    fn lists_only_video_formats_whose_encoder_is_available() {
        let output =
            " V....D qtrle   QuickTime Animation\n V....D libx264   H.264\n V....D gif   GIF";
        assert_eq!(available_video_formats(output), vec!["mov", "mp4", "gif"]);
        let with_vp9 = format!("{output}\n V....D libvpx-vp9   libvpx VP9");
        assert_eq!(
            available_video_formats(&with_vp9),
            vec!["mov", "mp4", "gif", "webm"]
        );
    }

    #[test]
    fn builds_gif_arguments_with_generated_palette_and_infinite_loop() {
        let args = gif_ffmpeg_args(
            Path::new("C:\\kgg\\frame_%04d.png"),
            Path::new("C:\\kgg\\output.gif"),
            30,
            1.0,
        );

        assert!(has_pair(&args, "-framerate", "30"));
        assert!(has_pair(&args, "-start_number", "0"));
        assert!(has_pair(&args, "-c:v", "gif"));
        assert!(has_pair(&args, "-loop", "0"));
        let filter = args
            .windows(2)
            .find(|pair| pair[0] == "-filter_complex")
            .map(|pair| pair[1].as_str())
            .expect("GIF export must use a palette filter graph");
        assert!(filter.contains("palettegen"));
        assert!(filter.contains("paletteuse"));
        assert!(!filter.contains("scale="));
        assert_eq!(args.last().map(String::as_str), Some("C:\\kgg\\output.gif"));
    }

    #[test]
    fn scales_gif_before_palette_generation_when_downsizing() {
        let args = gif_ffmpeg_args(
            Path::new("C:\\kgg\\frame_%04d.png"),
            Path::new("C:\\kgg\\output.gif"),
            30,
            0.5,
        );
        let filter = args
            .windows(2)
            .find(|pair| pair[0] == "-filter_complex")
            .map(|pair| pair[1].as_str())
            .expect("GIF export must use a palette filter graph");
        assert!(filter.starts_with("[0:v]scale=iw*0.5000:-1:flags=lanczos,split"));
    }

    #[test]
    fn validates_gif_max_file_size() {
        assert_eq!(gif_max_file_bytes(None).unwrap(), None);
        assert_eq!(gif_max_file_bytes(Some(15)).unwrap(), Some(15_000_000));
        assert!(gif_max_file_bytes(Some(0)).is_err());
        assert!(gif_max_file_bytes(Some(1001)).is_err());
    }

    #[test]
    fn shrinks_gif_scale_towards_size_limit() {
        // 4倍のサイズなら面積を1/4にするため、倍率は約半分（余裕込みで0.46）になる。
        let next = next_gif_scale(1.0, 60_000_000, 15_000_000).unwrap();
        assert!((next - 0.46).abs() < 1e-9);
        // わずかな超過でも少なくとも5%は縮小する。
        assert!(next_gif_scale(1.0, 15_000_001, 15_000_000).unwrap() <= 0.95);
        assert_eq!(
            next_gif_scale(0.3, 1_000_000_000, 1_000_000),
            Some(GIF_MIN_SCALE)
        );
        assert_eq!(next_gif_scale(GIF_MIN_SCALE, 2_000_000, 1_000_000), None);
    }

    #[test]
    fn builds_vp9_webm_arguments_with_quality_and_color_metadata() {
        assert_eq!(webm_crf_for_quality("high").unwrap(), 24);
        assert_eq!(webm_crf_for_quality("balanced").unwrap(), 31);
        assert_eq!(webm_crf_for_quality("small").unwrap(), 38);
        let args = vp9_webm_ffmpeg_args(
            Path::new("C:\\kgg\\frame_%04d.png"),
            Path::new("C:\\kgg\\output.webm"),
            24,
            "small",
        )
        .expect("small quality should be accepted");

        assert!(has_pair(&args, "-c:v", "libvpx-vp9"));
        assert!(has_pair(&args, "-crf", "38"));
        assert!(has_pair(&args, "-b:v", "0"));
        assert!(has_pair(&args, "-pix_fmt", "yuv420p"));
        assert!(has_pair(&args, "-colorspace", "bt709"));
        assert_eq!(
            args.last().map(String::as_str),
            Some("C:\\kgg\\output.webm")
        );
        assert!(vp9_webm_ffmpeg_args(Path::new("in"), Path::new("out"), 24, "invalid").is_err());
    }

    #[test]
    fn extracts_ffmpeg_candidates_from_path_values_without_duplicates() {
        let root = test_dir("path-candidates");
        let bin = root.join("bin");
        std::fs::create_dir_all(&bin).expect("create bin dir");
        let ffmpeg = bin.join(super::ffmpeg_executable_name());
        std::fs::write(&ffmpeg, b"fixture").expect("write ffmpeg fixture");

        let path_value =
            std::env::join_paths([bin.as_os_str(), bin.as_os_str()]).expect("join test PATH");
        let mut candidates = Vec::new();
        append_ffmpeg_candidates_from_path_value(&mut candidates, path_value.as_os_str());

        assert_eq!(candidates, vec![ffmpeg]);
        let _ = std::fs::remove_dir_all(root);
    }

    #[cfg(windows)]
    #[test]
    fn parses_windows_registry_path_value_with_spaces() {
        use super::parse_windows_registry_path_value;

        let output = r#"
HKEY_CURRENT_USER\Environment
    Path    REG_EXPAND_SZ    C:\tools\ffmpeg bin;C:\other
"#;

        assert_eq!(
            parse_windows_registry_path_value(output).as_deref(),
            Some(r"C:\tools\ffmpeg bin;C:\other")
        );
    }

    #[cfg(windows)]
    #[test]
    fn parses_registry_font_families_from_reg_query_output() {
        use super::parse_registry_font_output;

        let output = r#"
HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Fonts
    Arial (TrueType)    REG_SZ    arial.ttf
    Arial Black (TrueType)    REG_SZ    ariblk.ttf
    森澤UDゴシック (OpenType)    REG_SZ    morisawa.ttf
    Adobe 明朝 Std (OpenType)    REG_SZ    adobe.ttf
    Segoe UI Emoji (TrueType)    REG_SZ    seguiemj.ttf
"#;

        assert_eq!(
            parse_registry_font_output(output),
            vec![
                "Arial".to_string(),
                "Arial Black".to_string(),
                "森澤UDゴシック".to_string(),
                "Adobe 明朝 Std".to_string(),
                "Segoe UI Emoji".to_string(),
            ]
        );
    }

    #[cfg(windows)]
    #[test]
    fn expands_windows_environment_variables_in_path_values() {
        use super::expand_windows_env_vars;

        let root = std::env::var("SystemRoot").expect("SystemRoot should exist on Windows");
        assert_eq!(
            expand_windows_env_vars(r"%SystemRoot%\System32;C:\ffmpeg\bin"),
            format!(r"{root}\System32;C:\ffmpeg\bin")
        );
        assert_eq!(
            expand_windows_env_vars(r"%KGG_UNKNOWN_VAR%\ffmpeg"),
            r"%KGG_UNKNOWN_VAR%\ffmpeg"
        );
    }

    #[test]
    fn accepts_video_export_paths_under_the_kgg_temp_root() {
        let export_dir = std::env::temp_dir()
            .join(VIDEO_EXPORT_TEMP_DIR)
            .join(format!("mov-test-{}-ok", std::process::id()));
        std::fs::create_dir_all(&export_dir).expect("create export temp dir");

        let input = export_dir.join("frame_%04d.png");
        let output = export_dir.join("output.mov");

        assert_eq!(
            validate_video_export_path(
                input.to_str().expect("input path should be utf-8"),
                "frame_%04d.png",
                "入力パターン",
            )
            .expect("input pattern should be accepted"),
            input
        );
        assert_eq!(
            validate_video_export_path(
                output.to_str().expect("output path should be utf-8"),
                "output.mov",
                "出力ファイル",
            )
            .expect("output file should be accepted"),
            output
        );

        let _ = std::fs::remove_dir_all(export_dir);
    }

    #[test]
    fn rejects_video_export_paths_outside_the_kgg_temp_root() {
        use super::canonical_video_export_root;

        // validate_video_export_path canonicalizes the K-GG temp root first.
        std::fs::create_dir_all(canonical_video_export_root().expect("create temp root"))
            .expect("create K-GG temp root");
        let outside = test_dir("video-export-outside");
        std::fs::create_dir_all(&outside).expect("create outside dir");
        let output = outside.join("output.mov");

        let error = validate_video_export_path(
            output.to_str().expect("outside path should be utf-8"),
            "output.mov",
            "出力ファイル",
        )
        .expect_err("outside output must be rejected");

        assert!(
            error.contains("K-GGの動画書き出し用一時フォルダ内"),
            "unexpected error: {error}"
        );
        let _ = std::fs::remove_dir_all(outside);
    }

    #[cfg(windows)]
    #[test]
    fn recognizes_a_windows_x64_pe_header() {
        use super::is_supported_ffmpeg_executable;

        let root = test_dir("ffmpeg-pe");
        let path = root.join("ffmpeg.exe");
        std::fs::create_dir_all(&root).expect("create PE test dir");
        let mut bytes = vec![0_u8; 70];
        bytes[0..2].copy_from_slice(b"MZ");
        bytes[60..64].copy_from_slice(&64_u32.to_le_bytes());
        bytes[64..68].copy_from_slice(b"PE\0\0");
        bytes[68..70].copy_from_slice(&0x8664_u16.to_le_bytes());
        std::fs::write(&path, bytes).expect("write PE fixture");

        assert!(is_supported_ffmpeg_executable(&path).expect("inspect PE fixture"));
        let _ = std::fs::remove_dir_all(root);
    }

    #[test]
    fn migrates_legacy_presets_without_removing_the_source() {
        let root = test_dir("preset-migration");
        let current = root.join("app-data").join("presets.json");
        let legacy = root.join("legacy").join("presets.json");
        std::fs::create_dir_all(legacy.parent().expect("legacy parent"))
            .expect("create legacy dir");
        std::fs::write(&legacy, r#"[{"id":"legacy"}]"#).expect("write legacy preset");

        migrate_legacy_presets(&current, &legacy).expect("migrate legacy preset");

        assert_eq!(
            std::fs::read_to_string(&current).expect("read migrated preset"),
            r#"[{"id":"legacy"}]"#
        );
        assert!(
            legacy.exists(),
            "legacy preset must remain available for rollback"
        );
        let _ = std::fs::remove_dir_all(root);
    }

    #[test]
    fn derives_font_family_candidates_from_file_names() {
        use super::font_name_from_file_name;

        assert_eq!(font_name_from_file_name("arial"), "Arial");
        assert_eq!(
            font_name_from_file_name("times_new_roman"),
            "Times New Roman"
        );
        assert_eq!(
            font_name_from_file_name("courier-new-bold"),
            "Courier New Bold"
        );
        assert_eq!(font_name_from_file_name("NotoSansJP"), "NotoSansJP");
        assert_eq!(font_name_from_file_name("a"), "");
    }

    #[test]
    fn scans_font_directories_and_deduplicates_families() {
        use super::{font_name_from_file_name, scan_font_directory};

        let root = test_dir("font-scan");
        let fonts_dir = root.join("fonts");
        std::fs::create_dir_all(fonts_dir.join("sub")).expect("create fonts dirs");
        std::fs::write(fonts_dir.join("arial.ttf"), b"fixture").expect("write arial");
        std::fs::write(fonts_dir.join("ARIAL.ttf"), b"fixture").expect("write arial dup");
        std::fs::write(fonts_dir.join("sub").join("georgia.otf"), b"fixture")
            .expect("write georgia");
        std::fs::write(fonts_dir.join("readme.txt"), b"not a font").expect("write txt");

        let mut fonts = Vec::new();
        let mut seen = std::collections::HashSet::new();
        scan_font_directory(&root, &mut fonts, &mut seen);

        let derived: Vec<String> = fonts
            .iter()
            .map(|name| font_name_from_file_name(name))
            .collect();
        assert!(derived.contains(&"Arial".to_string()));
        assert!(derived.contains(&"Georgia".to_string()));
        assert!(!derived.contains(&"".to_string()));
        let _ = std::fs::remove_dir_all(root);
    }

    #[test]
    fn replaces_an_existing_preset_file_and_cleans_the_backup() {
        let root = test_dir("preset-replace");
        let path = root.join("presets.json");

        replace_presets_file(&path, "[]").expect("write initial presets");
        replace_presets_file(&path, r#"[{"id":"new"}]"#).expect("replace presets");

        assert_eq!(
            std::fs::read_to_string(&path).expect("read replaced preset"),
            r#"[{"id":"new"}]"#
        );
        assert!(!backup_path(&path).exists());
        let _ = std::fs::remove_dir_all(root);
    }

    #[test]
    fn restores_a_backup_after_an_interrupted_replace() {
        let root = test_dir("preset-recovery");
        let path = root.join("presets.json");
        std::fs::create_dir_all(&root).expect("create test dir");
        std::fs::write(backup_path(&path), r#"[{"id":"safe"}]"#).expect("write backup");

        recover_interrupted_write(&path).expect("recover backup");

        assert_eq!(
            std::fs::read_to_string(&path).expect("read recovered preset"),
            r#"[{"id":"safe"}]"#
        );
        let _ = std::fs::remove_dir_all(root);
    }
}
