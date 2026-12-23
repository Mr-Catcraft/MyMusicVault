use std::cmp::Ordering;
use std::collections::{HashMap, VecDeque};
use std::f32::consts::PI;
use std::fs::{self, File};
use std::io::ErrorKind;
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering as AtomicOrdering};
use std::sync::{Arc, Mutex};
use std::time::UNIX_EPOCH;

use rustfft::num_complex::Complex32;
use rustfft::{Fft, FftPlanner};
use serde::{Deserialize, Serialize};
use symphonia::core::audio::SampleBuffer;
use symphonia::core::codecs::{DecoderOptions, CODEC_TYPE_NULL};
use symphonia::core::errors::Error as SymphoniaError;
use symphonia::core::formats::FormatOptions;
use symphonia::core::io::MediaSourceStream;
use symphonia::core::meta::MetadataOptions;
use symphonia::core::probe::Hint;

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalysisFrame {
    pub bass: u8,
    pub low: u8,
    pub mid: u8,
    pub high: u8,
    pub energy: u8,
    pub flux: u8,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrackAnalysis {
    pub sample_rate: u32,
    pub hop_ms: u32,
    pub frames: Vec<AnalysisFrame>,
}

struct RawFrame {
    bass: f32,
    low: f32,
    mid: f32,
    high: f32,
    energy: f32,
    flux: f32,
}

struct SpectrumAnalyzer {
    sample_rate: usize,
    hop: usize,
    fft_size: usize,
    window: Vec<f32>,
    buffer: VecDeque<f32>,
    since_hop: usize,
    fft: Arc<dyn Fft<f32>>,
    input: Vec<Complex32>,
    magnitudes: Vec<f32>,
    previous: Vec<f32>,
    frames: Vec<RawFrame>,
}

impl SpectrumAnalyzer {
    fn new(sample_rate: usize) -> Self {
        let sample_rate = sample_rate.max(1);
        let fft_size = if sample_rate <= 16000 {
            1024
        } else if sample_rate <= 48000 {
            2048
        } else {
            4096
        };
        let hop = (sample_rate / 25).max(1);
        let window = (0..fft_size)
            .map(|index| {
                let phase = 2.0 * PI * index as f32 / fft_size as f32;
                0.5 - 0.5 * phase.cos()
            })
            .collect();
        let mut planner = FftPlanner::<f32>::new();
        let fft = planner.plan_fft_forward(fft_size);
        Self {
            sample_rate,
            hop,
            fft_size,
            window,
            buffer: VecDeque::with_capacity(fft_size + hop),
            since_hop: 0,
            fft: fft.clone(),
            input: vec![Complex32::new(0.0, 0.0); fft_size],
            magnitudes: vec![0.0; fft_size / 2 + 1],
            previous: vec![0.0; fft_size / 2 + 1],
            frames: Vec::new(),
        }
    }

    fn push(&mut self, sample: f32) {
        self.buffer.push_back(sample);
        self.since_hop += 1;
        if self.buffer.len() > self.fft_size + self.hop {
            self.buffer.pop_front();
        }
        if self.since_hop >= self.hop {
            self.since_hop = 0;
            self.process();
        }
    }

    fn process(&mut self) {
        self.input.fill(Complex32::new(0.0, 0.0));
        let start = self.buffer.len().saturating_sub(self.fft_size);
        let available = self.buffer.len() - start;
        let offset = self.fft_size - available;
        for (index, sample) in self.buffer.iter().skip(start).enumerate() {
            let position = offset + index;
            self.input[position] = Complex32::new(sample * self.window[position], 0.0);
        }
        let fft = self.fft.clone();
        fft.process(&mut self.input);
        self.magnitudes.fill(0.0);
        let mut bass = 0.0;
        let mut low = 0.0;
        let mut mid = 0.0;
        let mut high = 0.0;
        let mut energy = 0.0;
        let mut flux = 0.0;
        let bin_width = self.sample_rate as f32 / self.fft_size as f32;
        let scale = 1.0 / self.fft_size as f32;
        for bin in 1..self.magnitudes.len() {
            let value = self.input[bin];
            let magnitude = (value.re * value.re + value.im * value.im).sqrt() * scale;
            self.magnitudes[bin] = magnitude;
            let frequency = bin as f32 * bin_width;
            if frequency >= 20.0 && frequency < 160.0 {
                bass += magnitude;
            } else if frequency >= 160.0 && frequency < 400.0 {
                low += magnitude;
            } else if frequency >= 400.0 && frequency < 2000.0 {
                mid += magnitude;
            } else if frequency >= 2000.0 && frequency < 12000.0 {
                high += magnitude;
            }
            if frequency >= 20.0 && frequency <= 16000.0 {
                energy += magnitude;
            }
            if frequency >= 20.0 && frequency <= 12000.0 {
                let delta = magnitude - self.previous[bin];
                if delta > 0.0 {
                    flux += delta;
                }
            }
        }
        self.frames.push(RawFrame {
            bass,
            low,
            mid,
            high,
            energy,
            flux,
        });
        std::mem::swap(&mut self.previous, &mut self.magnitudes);
        if self.buffer.len() > self.fft_size {
            let excess = self.buffer.len() - self.fft_size;
            self.buffer.drain(..excess);
        }
    }
}

pub fn analyze_track(
    path: &Path,
    cache_directory: &Path,
    memory: &Arc<Mutex<HashMap<String, Arc<TrackAnalysis>>>>,
    generation: &AtomicU64,
    token: u64,
) -> Result<Option<TrackAnalysis>, String> {
    if generation.load(AtomicOrdering::Relaxed) != token {
        return Ok(None);
    }
    let key = cache_key(path)?;
    if let Ok(cache) = memory.lock() {
        if let Some(analysis) = cache.get(&key) {
            return Ok(Some((**analysis).clone()));
        }
    }
    let cache_path = cache_directory.join(format!("{}.json", key));
    if let Ok(contents) = fs::read_to_string(&cache_path) {
        if let Ok(analysis) = serde_json::from_str::<TrackAnalysis>(&contents) {
            if !analysis.frames.is_empty() {
                if let Ok(mut cache) = memory.lock() {
                    cache.insert(key.clone(), Arc::new(analysis.clone()));
                }
                return Ok(Some(analysis));
            }
        }
    }
    let analysis = match decode_analysis(path, generation, token)? {
        Some(analysis) => analysis,
        None => return Ok(None),
    };
    if generation.load(AtomicOrdering::Relaxed) != token {
        return Ok(None);
    }
    let _ = fs::create_dir_all(cache_directory);
    if let Ok(serialized) = serde_json::to_string(&analysis) {
        let _ = fs::write(&cache_path, serialized);
    }
    if let Ok(mut cache) = memory.lock() {
        cache.insert(key, Arc::new(analysis.clone()));
    }
    Ok(Some(analysis))
}

fn cache_key(path: &Path) -> Result<String, String> {
    let metadata = fs::metadata(path).map_err(|error| error.to_string())?;
    let modified = metadata
        .modified()
        .ok()
        .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
        .map(|duration| duration.as_nanos())
        .unwrap_or(0);
    let mut hasher = blake3::Hasher::new();
    hasher.update(path.to_string_lossy().as_bytes());
    hasher.update(&metadata.len().to_le_bytes());
    hasher.update(&modified.to_le_bytes());
    Ok(hasher.finalize().to_hex().to_string())
}

fn decode_analysis(
    path: &Path,
    generation: &AtomicU64,
    token: u64,
) -> Result<Option<TrackAnalysis>, String> {
    let file = File::open(path).map_err(|error| error.to_string())?;
    let stream = MediaSourceStream::new(Box::new(file), Default::default());
    let mut hint = Hint::new();
    if let Some(extension) = path.extension().and_then(|value| value.to_str()) {
        hint.with_extension(extension);
    }
    let probed = symphonia::default::get_probe()
        .format(
            &hint,
            stream,
            &FormatOptions::default(),
            &MetadataOptions::default(),
        )
        .map_err(|error| error.to_string())?;
    let mut format = probed.format;
    let track = format
        .tracks()
        .iter()
        .find(|track| track.codec_params.codec != CODEC_TYPE_NULL)
        .ok_or_else(|| "No supported audio track found".to_string())?;
    let track_id = track.id;
    let initial_rate = track.codec_params.sample_rate.unwrap_or(44100) as usize;
    let mut decoder = symphonia::default::get_codecs()
        .make(&track.codec_params, &DecoderOptions::default())
        .map_err(|error| error.to_string())?;
    let mut analyzer = SpectrumAnalyzer::new(initial_rate);
    let mut decoded_frames: u64 = 0;
    loop {
        if generation.load(AtomicOrdering::Relaxed) != token {
            return Ok(None);
        }
        let packet = match format.next_packet() {
            Ok(packet) => packet,
            Err(SymphoniaError::IoError(error)) if error.kind() == ErrorKind::UnexpectedEof => {
                break;
            }
            Err(SymphoniaError::ResetRequired) => break,
            Err(error) => return Err(error.to_string()),
        };
        if packet.track_id() != track_id {
            continue;
        }
        let decoded = match decoder.decode(&packet) {
            Ok(decoded) => decoded,
            Err(SymphoniaError::DecodeError(_)) => continue,
            Err(SymphoniaError::IoError(error)) if error.kind() == ErrorKind::UnexpectedEof => {
                break;
            }
            Err(error) => return Err(error.to_string()),
        };
        let spec = *decoded.spec();
        if analyzer.frames.is_empty() && spec.rate > 0 && spec.rate as usize != analyzer.sample_rate
        {
            analyzer = SpectrumAnalyzer::new(spec.rate as usize);
        }
        let channels = spec.channels.count();
        if channels == 0 {
            continue;
        }
        let mut sample_buffer = SampleBuffer::<f32>::new(decoded.capacity() as u64, spec);
        sample_buffer.copy_interleaved_ref(decoded);
        let samples = sample_buffer.samples();
        for frame in samples.chunks(channels) {
            let mut sum = 0.0;
            for sample in frame {
                sum += *sample;
            }
            analyzer.push(sum / channels as f32);
        }
        decoded_frames += samples.len() as u64 / channels as u64;
    }
    if decoded_frames == 0 || analyzer.frames.is_empty() {
        return Err("The track contains no decodable audio".to_string());
    }
    let hop_ms = ((analyzer.hop as f64 / analyzer.sample_rate as f64) * 1000.0).round() as u32;
    let frames = normalize_frames(analyzer.frames);
    Ok(Some(TrackAnalysis {
        sample_rate: analyzer.sample_rate as u32,
        hop_ms,
        frames,
    }))
}

fn normalize_frames(raw: Vec<RawFrame>) -> Vec<AnalysisFrame> {
    let bass_ceiling = percentile(raw.iter().map(|frame| frame.bass).collect(), 0.98);
    let low_ceiling = percentile(raw.iter().map(|frame| frame.low).collect(), 0.98);
    let mid_ceiling = percentile(raw.iter().map(|frame| frame.mid).collect(), 0.98);
    let high_ceiling = percentile(raw.iter().map(|frame| frame.high).collect(), 0.98);
    let energy_ceiling = percentile(raw.iter().map(|frame| frame.energy).collect(), 0.98);
    let flux_ceiling = percentile(raw.iter().map(|frame| frame.flux).collect(), 0.98);
    raw.into_iter()
        .map(|frame| AnalysisFrame {
            bass: quantize(frame.bass, bass_ceiling),
            low: quantize(frame.low, low_ceiling),
            mid: quantize(frame.mid, mid_ceiling),
            high: quantize(frame.high, high_ceiling),
            energy: quantize(frame.energy, energy_ceiling),
            flux: quantize(frame.flux, flux_ceiling),
        })
        .collect()
}

fn percentile(mut values: Vec<f32>, ratio: f32) -> f32 {
    if values.is_empty() {
        return 1.0e-6;
    }
    values.sort_by(|left, right| left.partial_cmp(right).unwrap_or(Ordering::Equal));
    let index = ((values.len().saturating_sub(1)) as f32 * ratio).round() as usize;
    let value = values[index.min(values.len() - 1)];
    if value.is_finite() && value > 0.0 {
        value
    } else {
        1.0e-6
    }
}

fn quantize(value: f32, ceiling: f32) -> u8 {
    if !value.is_finite() || ceiling <= 0.0 {
        return 0;
    }
    let normalized = (value / ceiling).clamp(0.0, 1.0);
    let shaped = normalized.powf(0.65);
    (shaped * 255.0).round().clamp(0.0, 255.0) as u8
}
