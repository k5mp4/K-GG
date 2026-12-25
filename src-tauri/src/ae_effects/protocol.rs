//! Messages between K-GG and its After Effects plugin worker process.
//!
//! One message is a little-endian `u32` JSON length, the JSON, a `u64` payload
//! length and the payload (tightly packed RGBA pixels, or nothing). K-GG sends
//! one [`WorkerRequest`] and waits for its [`WorkerResponse`].

use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::io::{self, Read, Write};

/// Same limit as the other native frame paths (Direct3D 11 texture size).
pub const MAX_FRAME_DIMENSION: u32 = 16_384;
const MAX_JSON_BYTES: u32 = 4 << 20;

/// A parameter value as Presets store it. Points are fractions of the frame, so
/// they keep their place when the output resolution changes; colours are
/// `#rrggbb`. The plugin's own parameter type decides how a value is read.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum AeParamValue {
    Bool(bool),
    Number(f64),
    Color(String),
    Vector(Vec<f64>),
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AeParamDescription {
    pub index: usize,
    pub name: String,
    pub kind: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub min: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub max: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub choices: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub default: Option<AeParamValue>,
    pub hidden: bool,
}

/// Externally tagged: an internal tag would stop serde from reading the integer
/// parameter indices back from JSON object keys.
#[derive(Debug, Serialize, Deserialize)]
pub enum WorkerRequest {
    Describe {
        path: String,
    },
    /// Starts a frame with the pixels in the payload. Instances not in `keep`
    /// are released.
    Begin {
        width: u32,
        height: u32,
        frame: i32,
        fps: u32,
        keep: Vec<String>,
    },
    /// Runs one effect on the current frame. When it fails, the frame stays as
    /// it was before the effect.
    Apply {
        instance: String,
        path: String,
        params: BTreeMap<usize, AeParamValue>,
    },
    /// Answers with the current frame as the payload.
    Finish,
}

#[derive(Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct WorkerResponse {
    pub error: Option<String>,
    pub params: Option<Vec<AeParamDescription>>,
}

pub fn frame_len(width: u32, height: u32) -> Result<usize, String> {
    if width == 0 || height == 0 || width > MAX_FRAME_DIMENSION || height > MAX_FRAME_DIMENSION {
        return Err(format!("Invalid frame size {width}x{height}."));
    }
    Ok(width as usize * height as usize * 4)
}

pub fn write_message<T: Serialize>(out: &mut impl Write, message: &T, payload: &[u8]) -> io::Result<()> {
    let json = serde_json::to_vec(message)?;
    let len = u32::try_from(json.len())
        .ok()
        .filter(|len| *len <= MAX_JSON_BYTES)
        .ok_or_else(|| invalid("message is too large"))?;
    out.write_all(&len.to_le_bytes())?;
    out.write_all(&json)?;
    out.write_all(&(payload.len() as u64).to_le_bytes())?;
    out.write_all(payload)?;
    out.flush()
}

/// Reads one message; `Ok(None)` when the other side closed the stream.
pub fn read_message<T: DeserializeOwned>(input: &mut impl Read) -> io::Result<Option<(T, Vec<u8>)>> {
    let mut len = [0u8; 4];
    match input.read_exact(&mut len) {
        Ok(()) => {}
        Err(error) if error.kind() == io::ErrorKind::UnexpectedEof => return Ok(None),
        Err(error) => return Err(error),
    }
    let len = u32::from_le_bytes(len);
    if len > MAX_JSON_BYTES {
        return Err(invalid("message is too large"));
    }
    let mut json = vec![0u8; len as usize];
    input.read_exact(&mut json)?;
    let mut payload_len = [0u8; 8];
    input.read_exact(&mut payload_len)?;
    let payload_len = u64::from_le_bytes(payload_len);
    if payload_len > u64::from(MAX_FRAME_DIMENSION).pow(2) * 4 {
        return Err(invalid("frame is too large"));
    }
    let mut payload = vec![0u8; payload_len as usize];
    input.read_exact(&mut payload)?;
    Ok(Some((serde_json::from_slice(&json)?, payload)))
}

fn invalid(message: &str) -> io::Error {
    io::Error::new(io::ErrorKind::InvalidData, message)
}

/// Turns WebGL `readPixels` order (bottom row first) into the top-down order
/// After Effects uses, or back.
pub fn flip_rows(rgba: &mut [u8], width: u32) {
    let stride = width as usize * 4;
    if stride == 0 {
        return;
    }
    let rows = rgba.len() / stride;
    let (top, bottom) = rgba.split_at_mut(rows / 2 * stride);
    let skip = (rows % 2) * stride;
    for (a, b) in top.chunks_exact_mut(stride).zip(bottom[skip..].chunks_exact_mut(stride).rev()) {
        a.swap_with_slice(b);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn messages_survive_the_round_trip() {
        let mut bytes = Vec::new();
        let params = BTreeMap::from([
            (1, AeParamValue::Number(0.5)),
            (2, AeParamValue::Bool(true)),
            (3, AeParamValue::Color("#ff0080".into())),
            (4, AeParamValue::Vector(vec![0.5, 0.25])),
        ]);
        let request = WorkerRequest::Apply { instance: "a".into(), path: "C:\\日本語.aex".into(), params: params.clone() };
        write_message(&mut bytes, &request, &[1, 2, 3, 4]).unwrap();
        let mut input = bytes.as_slice();
        let (message, payload) = read_message::<WorkerRequest>(&mut input).unwrap().unwrap();
        let WorkerRequest::Apply { path, params: read, .. } = message else { panic!("wrong message") };
        assert_eq!((path.as_str(), read, payload), ("C:\\日本語.aex", params, vec![1, 2, 3, 4]));
        assert!(read_message::<WorkerRequest>(&mut input).unwrap().is_none());
    }

    #[test]
    fn oversized_and_truncated_messages_are_errors() {
        assert!(read_message::<WorkerRequest>(&mut u32::MAX.to_le_bytes().as_slice()).is_err());
        assert!(read_message::<WorkerRequest>(&mut [5u8, 0, 0, 0, b'{'].as_slice()).is_err());
        assert!(frame_len(0, 10).is_err());
        assert!(frame_len(MAX_FRAME_DIMENSION + 1, 10).is_err());
        assert_eq!(frame_len(2, 3), Ok(24));
    }

    #[test]
    fn flipping_rows_keeps_the_middle_row() {
        let mut rows: Vec<u8> = [1u8, 2, 3].iter().flat_map(|v| [*v; 4]).collect();
        flip_rows(&mut rows, 1);
        assert_eq!(rows, [3u8, 2, 1].iter().flat_map(|v| [*v; 4]).collect::<Vec<_>>());
    }
}
