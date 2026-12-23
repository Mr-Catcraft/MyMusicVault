import { state } from './state.js';

const root = document.documentElement;
const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
let rafId = 0;
let intervalId = 0;
let lastTs = 0;
let clock = 0;
let lastPosition = 0;
let currentId = null;
let seed = 1;
let energy = 0;
let bass = 0;
let drop = 0;
let reduced = !!motionQuery?.matches;
let started = false;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function hashString(value) {
  let hash = 2166136261;

  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  return Math.abs(hash);
}

function currentTrackId() {
  const current = state.player?.current_track;
  if (current && typeof current === 'object' && current.id != null) return current.id;
  return state.player?.current_track_id ?? null;
}

function zeroReactive() {
  root.classList.remove('is-playing');
  root.style.setProperty('--reactive', '0');
  root.style.setProperty('--reactive-bass', '0');
  root.style.setProperty('--reactive-drop', '0');
  root.style.setProperty('--reactive-glow', '0px');
  root.style.setProperty('--home-vinyl-scale', '1');
  root.style.setProperty('--reactive-player-scale', '1');
  root.style.setProperty('--reactive-control-scale', '1');
}

function frame(timestamp) {
  rafId = 0;

  if (!lastTs) lastTs = timestamp;
  const dt = Math.min(0.05, (timestamp - lastTs) / 1000);
  lastTs = timestamp;

  const player = state.player || {};
  const playing = !!player.playing;
  const track = player.current_track && typeof player.current_track === 'object'
    ? player.current_track
    : null;
  const id = currentTrackId();
  const position = Number(player.position) || 0;

  if (String(id) !== String(currentId)) {
    currentId = id;
    clock = position;
    lastPosition = position;
    seed = hashString(`${id ?? 'mmv'}:${track?.title || ''}`);
    if (playing) drop = 1;
  }

  if (playing) {
    clock += dt;

    const expected = lastPosition + dt;
    const drift = position - expected;

    if (Math.abs(drift) > 0.45) {
      clock += drift;
    }

    lastPosition = position;
  }

  const beatLength = 60 / 140;
  const beatPosition = clock / beatLength;
  const beatIndex = Math.floor(beatPosition);
  const phase = beatPosition - beatIndex;

  const pattern = [1, 0.55, 0.72, 0.5, 1, 0.4, 0.85, 0.6];
  const beatMask = pattern[(beatIndex + seed) % pattern.length] || 1;

  const kick = Math.exp(-phase * 6.5) * beatMask;
  const wobble = 0.22
    + 0.18 * Math.sin(clock * 6.5 + seed)
    + 0.12 * Math.sin(clock * 11.3 + seed * 0.5);

  const dropPulse = beatIndex % 16 === 0 ? Math.exp(-phase * 3.4) : 0;

  const targetEnergy = playing
    ? clamp(kick * 0.62 + Math.max(0, wobble) * 0.25 + dropPulse * 0.55, 0, 1)
    : 0;

  const targetBass = playing
    ? clamp(kick * 0.8 + dropPulse * 0.5 + Math.max(0, wobble) * 0.2, 0, 1)
    : 0;

  energy += (targetEnergy - energy) * (playing ? 0.28 : 0.08);
  bass += (targetBass - bass) * (playing ? 0.42 : 0.1);
  drop += ((playing ? dropPulse : 0) - drop) * 0.25;

  if (reduced) {
    energy *= 0.18;
    bass *= 0.18;
    drop *= 0.18;
  }

  root.classList.toggle('is-playing', playing);

  root.style.setProperty('--reactive', energy.toFixed(3));
  root.style.setProperty('--reactive-bass', bass.toFixed(3));
  root.style.setProperty('--reactive-drop', drop.toFixed(3));
  root.style.setProperty('--reactive-glow', `${(energy * 24 + drop * 34).toFixed(1)}px`);
  root.style.setProperty('--home-vinyl-scale', (1 + bass * 0.035 + drop * 0.025).toFixed(4));
  root.style.setProperty('--reactive-player-scale', (1 + bass * 0.12 + drop * 0.06).toFixed(4));
  root.style.setProperty('--reactive-control-scale', (1 + bass * 0.06 + drop * 0.04).toFixed(4));

  const active = playing || energy > 0.008 || bass > 0.008 || drop > 0.008;

  if (active) {
    rafId = requestAnimationFrame(frame);
    return;
  }

  lastTs = 0;
  energy = 0;
  bass = 0;
  drop = 0;
  zeroReactive();
}

export function wakeReactive() {
  if (rafId) return;
  lastTs = 0;
  rafId = requestAnimationFrame(frame);
}

export function initReactive() {
  if (started) return;
  started = true;

  zeroReactive();
  wakeReactive();

  motionQuery?.addEventListener?.('change', (event) => {
    reduced = !!event.matches;
  });

  intervalId = window.setInterval(() => {
    if (!rafId && state.player?.playing) wakeReactive();
  }, 600);
}
