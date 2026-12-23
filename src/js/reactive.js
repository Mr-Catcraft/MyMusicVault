import { state } from './state.js';

const root = document.documentElement;
const ZERO = Object.freeze({
  bass: 0,
  low: 0,
  mid: 0,
  high: 0,
  energy: 0,
  flux: 0
});

let analysis = null;
let analysisTrackId = null;
let analysisLoading = false;
let analysisRetryAt = 0;
let analysisRequest = 0;
let rafId = 0;
let lastTick = 0;
let lastBasePosition = NaN;
let lastBaseTime = 0;
let lastPlaying = false;
let previousFlux = 0;
let smoothed = {
  bass: 0,
  low: 0,
  mid: 0,
  high: 0,
  energy: 0,
  flux: 0,
  drop: 0
};

const motionQuery = window.matchMedia
  ? window.matchMedia('(prefers-reduced-motion: reduce)')
  : null;
let motionScale = motionQuery && motionQuery.matches ? 0.18 : 1;

if (motionQuery) {
  const updateMotion = () => {
    motionScale = motionQuery.matches ? 0.18 : 1;
  };
  if (typeof motionQuery.addEventListener === 'function') {
    motionQuery.addEventListener('change', updateMotion);
  } else if (typeof motionQuery.addListener === 'function') {
    motionQuery.addListener(updateMotion);
  }
}

function clamp(value) {
  return Math.min(1, Math.max(0, value));
}

function player() {
  if (state.player && typeof state.player === 'object') {
    return state.player;
  }
  if (state.playerState && typeof state.playerState === 'object') {
    return state.playerState;
  }
  return {};
}

function currentTrack() {
  const current = player();
  return current.current_track || current.currentTrack || null;
}

function trackId(track) {
  if (!track || track.id == null) {
    return null;
  }
  const id = Number(track.id);
  return Number.isFinite(id) ? id : track.id;
}

function resetSmoothing() {
  smoothed = {
    bass: 0,
    low: 0,
    mid: 0,
    high: 0,
    energy: 0,
    flux: 0,
    drop: 0
  };
  previousFlux = 0;
  lastBasePosition = NaN;
  lastBaseTime = 0;
  lastPlaying = false;
}

function syncAnalysis() {
  const id = trackId(currentTrack());
  if (id == null) {
    if (analysisTrackId !== null) {
      analysisTrackId = null;
      analysis = null;
      analysisLoading = false;
      analysisRequest += 1;
      resetSmoothing();
    }
    return;
  }
  if (analysisTrackId !== id) {
    analysisTrackId = id;
    analysis = null;
    analysisLoading = false;
    analysisRequest += 1;
    analysisRetryAt = 0;
    resetSmoothing();
    loadAnalysis(id);
    return;
  }
  if (!analysis && !analysisLoading && performance.now() >= analysisRetryAt) {
    loadAnalysis(id);
  }
}

function loadAnalysis(id) {
  const tauri = window.__TAURI__;
  const invoke = tauri && tauri.core && tauri.core.invoke;
  if (typeof invoke !== 'function') {
    analysisLoading = false;
    analysisRetryAt = performance.now() + 5000;
    return;
  }
  const request = ++analysisRequest;
  analysisLoading = true;
  invoke('get_track_analysis', { id })
    .then((result) => {
      if (request !== analysisRequest || analysisTrackId !== id) {
        return;
      }
      analysisLoading = false;
      if (result && Array.isArray(result.frames) && result.frames.length > 0) {
        analysis = result;
        analysisRetryAt = 0;
      } else {
        analysis = null;
        analysisRetryAt = performance.now() + 4000;
      }
      wakeReactive();
    })
    .catch(() => {
      if (request !== analysisRequest || analysisTrackId !== id) {
        return;
      }
      analysisLoading = false;
      analysis = null;
      analysisRetryAt = performance.now() + 5000;
      wakeReactive();
    });
}

function sampleAt(position) {
  if (!analysis || !Array.isArray(analysis.frames) || analysis.frames.length === 0) {
    return ZERO;
  }
  const hopMs = Number(analysis.hopMs || analysis.hop_ms || 40);
  if (!Number.isFinite(hopMs) || hopMs <= 0) {
    return ZERO;
  }
  const cursor = (position * 1000) / hopMs;
  if (!Number.isFinite(cursor) || cursor < 0) {
    return ZERO;
  }
  const index = Math.floor(cursor);
  const frames = analysis.frames;
  if (index >= frames.length) {
    return ZERO;
  }
  const fraction = cursor - index;
  const first = frames[index];
  const second = frames[Math.min(index + 1, frames.length - 1)];
  const read = (key) => {
    const left = Number(first[key] || 0);
    const right = Number(second[key] || 0);
    return clamp((left + (right - left) * fraction) / 255);
  };
  return {
    bass: read('bass'),
    low: read('low'),
    mid: read('mid'),
    high: read('high'),
    energy: read('energy'),
    flux: read('flux')
  };
}

function positionAt(now) {
  const raw = Number(player().position);
  const base = Number.isFinite(raw) ? raw : 0;
  if (!Number.isFinite(lastBasePosition) || Math.abs(base - lastBasePosition) > 0.001) {
    lastBasePosition = base;
    lastBaseTime = now;
  }
  return base + (now - lastBaseTime) / 1000;
}

function updateSmoothed(targets, dt, playing) {
  const follow = (current, target, attack, release) => {
    const rate = target > current ? attack : release;
    const factor = 1 - Math.exp(-rate * dt);
    return current + (target - current) * factor;
  };
  const targetBass = playing ? targets.bass : 0;
  const targetLow = playing ? targets.low : 0;
  const targetMid = playing ? targets.mid : 0;
  const targetHigh = playing ? targets.high : 0;
  const targetEnergy = playing ? targets.energy : 0;
  const targetFlux = playing ? targets.flux : 0;
  smoothed.bass = follow(smoothed.bass, targetBass, 30, 7);
  smoothed.low = follow(smoothed.low, targetLow, 24, 6);
  smoothed.mid = follow(smoothed.mid, targetMid, 22, 6);
  smoothed.high = follow(smoothed.high, targetHigh, 26, 7);
  smoothed.energy = follow(smoothed.energy, targetEnergy, 24, 6);
  smoothed.flux = follow(smoothed.flux, targetFlux, 40, 10);
  const fluxRise = Math.max(0, targetFlux - previousFlux);
  previousFlux += (targetFlux - previousFlux) * (1 - Math.exp(-dt * 18));
  const dropTarget = playing
    ? clamp(
        (targetFlux - 0.28) * 1.45 +
          fluxRise * 1.8 +
          Math.max(0, targetBass - 0.42) * 0.8
      )
    : 0;
  smoothed.drop = follow(smoothed.drop, dropTarget, 38, 4);
}

function applyVariables() {
  const bass = clamp(smoothed.bass * motionScale);
  const drop = clamp(smoothed.drop * motionScale);
  const energy = clamp(smoothed.energy * motionScale);
  const reactive = clamp(energy * 0.55 + bass * 0.45);
  const glow = energy * 18 + drop * 34;
  root.style.setProperty('--reactive', reactive.toFixed(3));
  root.style.setProperty('--reactive-bass', bass.toFixed(3));
  root.style.setProperty('--reactive-drop', drop.toFixed(3));
  root.style.setProperty('--reactive-low', clamp(smoothed.low * motionScale).toFixed(3));
  root.style.setProperty('--reactive-mid', clamp(smoothed.mid * motionScale).toFixed(3));
  root.style.setProperty('--reactive-high', clamp(smoothed.high * motionScale).toFixed(3));
  root.style.setProperty('--reactive-glow', `${glow.toFixed(1)}px`);
  root.style.setProperty(
    '--home-vinyl-scale',
    (1 + bass * 0.035 + drop * 0.025).toFixed(4)
  );
  root.style.setProperty(
    '--reactive-player-scale',
    (1 + bass * 0.12 + drop * 0.06).toFixed(4)
  );
  root.style.setProperty(
    '--reactive-control-scale',
    (1 + bass * 0.06 + drop * 0.04).toFixed(4)
  );
}

function schedule() {
  if (!rafId) {
    rafId = requestAnimationFrame(tick);
  }
}

function tick(now) {
  rafId = 0;
  if (!lastTick) {
    lastTick = now;
  }
  const dt = Math.min(0.1, Math.max(0.001, (now - lastTick) / 1000));
  lastTick = now;
  const current = player();
  const playing = Boolean(current.playing || current.is_playing);
  if (playing !== lastPlaying) {
    lastPlaying = playing;
    lastBasePosition = NaN;
  }
  root.classList.toggle('is-playing', playing);
  syncAnalysis();
  const targets = playing ? sampleAt(positionAt(now)) : ZERO;
  updateSmoothed(targets, dt, playing);
  applyVariables();
  const active =
    playing || Object.keys(smoothed).some((key) => smoothed[key] > 0.0005);
  if (active) {
    schedule();
  } else {
    lastTick = 0;
    lastBasePosition = NaN;
  }
}

export function callReactiveWake() {
  return wakeReactive();
}

export function wakeReactive() {
  syncAnalysis();
  schedule();
}

export function initReactive() {
  root.classList.remove('is-playing');
  resetSmoothing();
  applyVariables();
  syncAnalysis();
  schedule();
}
