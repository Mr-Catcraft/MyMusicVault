import { api } from './api.js';
import { state, trackById } from './state.js';
import { applySeedGradient, prepareArtwork, loadArtwork } from './artwork.js';
import { icon } from './icons.js';
import { t, getLanguage } from './i18n.js';
import { formatTime, updateRange } from './utils.js';

let handlers = {};
let dom = {};
let bound = false;
let artTrackId = null;
let seekDragging = false;
let seekHoldUntil = 0;
let volumeDragging = false;
let volumeHoldUntil = 0;
let volumeTimer = 0;
let pendingVolume = null;

function $(id) {
  return document.getElementById(id);
}

function tr(key, en, ru) {
  const value = t(key);
  if (value && value !== key) return value;
  return getLanguage() === 'ru' ? ru : en;
}

function collectDom() {
  dom = {
    art: $('player-artwork'),
    title: $('player-title'),
    artist: $('player-artist'),
    favorite: $('player-favorite'),
    shuffle: $('player-shuffle'),
    prev: $('player-prev'),
    play: $('player-play') || $('player-toggle'),
    next: $('player-next'),
    repeat: $('player-repeat'),
    time: $('player-time') || $('player-current'),
    seek: $('player-seek'),
    duration: $('player-duration'),
    queue: $('player-queue'),
    mute: $('player-mute'),
    volume: $('player-volume'),
  };
}

function currentTrack() {
  const current = state.player?.current_track;
  if (current && typeof current === 'object') return current;

  const id = state.player?.current_track_id;
  if (id != null) return trackById(id) || null;

  return null;
}

function favoriteIdSet() {
  const set = new Set();

  for (const item of state.collection?.favorites || []) {
    if (item == null) continue;

    if (typeof item === 'object') {
      const id = item.track_id ?? item.trackId ?? item.id;
      if (id != null) set.add(String(id));
    } else {
      set.add(String(item));
    }
  }

  return set;
}

function setText(node, text) {
  if (!node) return;
  if (node.textContent !== text) node.textContent = text;
}

function setButtonIcon(button, name) {
  if (!button) return;
  const holder = button.querySelector('[data-icon], .icon');
  if (!holder) return;

  holder.dataset.icon = name;
  holder.innerHTML = icon(name);
}

function reportError(error) {
  const message = error?.message || (typeof error === 'string' ? error : '') || 'Playback error';

  if (typeof handlers.onError === 'function') {
    try {
      handlers.onError(message);
      return;
    } catch {}
  }

  console.error(error);
}

function renderArtwork(track) {
  if (!dom.art) return;

  dom.art.style.backgroundImage = '';
  dom.art.classList.remove('has-art');
  delete dom.art.dataset.artworkId;
  delete dom.art.dataset.artPending;

  if (!track) {
    applySeedGradient(dom.art, 'mymusicvault');
    return;
  }

  prepareArtwork(dom.art, track, true);
  Promise.resolve(loadArtwork(dom.art, track, true)).catch(() => {});
}

function renderTrackInfo(track) {
  const title = track?.title || '—';
  const artist = track?.artist || '—';

  setText(dom.title, title);
  setText(dom.artist, artist);

  if (!track) {
    if (artTrackId !== null) {
      artTrackId = null;
      renderArtwork(null);
    }
  } else {
    const id = String(track.id);
    if (artTrackId !== id) {
      artTrackId = id;
      renderArtwork(track);
    }
  }

  if (dom.favorite) {
    if (!track?.id) {
      delete dom.favorite.dataset.favoriteId;
      dom.favorite.classList.remove('is-active');
      dom.favorite.setAttribute('aria-pressed', 'false');
    } else {
      const active = favoriteIdSet().has(String(track.id));
      dom.favorite.dataset.favoriteId = String(track.id);
      dom.favorite.classList.toggle('is-active', active);
      dom.favorite.setAttribute('aria-pressed', String(active));
    }
  }
}

function renderTransport() {
  const playing = !!state.player?.playing;

  setButtonIcon(dom.play, playing ? 'pause' : 'play');

  if (dom.play) {
    const label = playing
      ? tr('player.pause', 'Pause', 'Пауза')
      : tr('player.play', 'Play', 'Слушать');

    dom.play.setAttribute('title', label);
    dom.play.setAttribute('aria-label', label);
  }

  if (dom.shuffle) {
    const active = !!state.player?.shuffle;
    dom.shuffle.classList.toggle('is-active', active);
    dom.shuffle.setAttribute('aria-pressed', String(active));
  }

  if (dom.repeat) {
    const raw = state.player?.repeat;
    const mode = raw === 'one' ? 'one' : raw === 'all' || raw === true ? 'all' : 'off';
    const active = mode !== 'off';

    dom.repeat.classList.toggle('is-active', active);
    dom.repeat.setAttribute('aria-pressed', String(active));
    dom.repeat.dataset.repeat = mode;
    setButtonIcon(dom.repeat, mode === 'one' ? 'repeatOne' : 'repeat');
  }

  if (dom.mute) {
    const muted = !!state.player?.muted;
    dom.mute.classList.toggle('is-active', muted);
    dom.mute.setAttribute('aria-pressed', String(muted));
    setButtonIcon(dom.mute, muted ? 'mute' : 'volume');
  }
}

function renderSeek() {
  const duration = Number(state.player?.duration)
    || Number(currentTrack()?.duration)
    || 0;

  const positionRaw = Number(state.player?.position) || 0;
  const position = Math.max(0, Math.min(positionRaw, duration > 0 ? duration : positionRaw));

  if (dom.duration) {
    dom.duration.textContent = formatTime(duration);
  }

  if (seekDragging || Date.now() < seekHoldUntil) return;

  if (dom.seek) {
    const max = duration > 0 ? duration : 1;
    dom.seek.max = String(max);
    updateRange(dom.seek, duration > 0 ? position : 0, max);
  }

  if (dom.time) {
    dom.time.textContent = formatTime(position);
  }
}

function renderVolume() {
  if (dom.mute) {
    const muted = !!state.player?.muted;
    dom.mute.classList.toggle('is-active', muted);
    dom.mute.setAttribute('aria-pressed', String(muted));
    setButtonIcon(dom.mute, muted ? 'mute' : 'volume');
  }

  if (!dom.volume || volumeDragging || Date.now() < volumeHoldUntil) return;

  const raw = Number(state.player?.volume);
  const volume = Number.isFinite(raw) ? Math.max(0, Math.min(100, raw)) : 70;

  updateRange(dom.volume, volume, 100);
}

export function renderPlayer() {
  if (!dom.art) collectDom();

  const track = currentTrack();

  renderTrackInfo(track);
  renderTransport();
  renderSeek();
  renderVolume();
}

function bindClick(element, fn) {
  if (!element) return;

  element.addEventListener('click', (event) => {
    event.preventDefault();

    try {
      const result = fn(event);
      if (result && typeof result.catch === 'function') {
        result.catch(reportError);
      }
    } catch (error) {
      reportError(error);
    }
  });
}

function commitSeek() {
  if (!dom.seek) return;

  const duration = Number(state.player?.duration)
    || Number(currentTrack()?.duration)
    || 0;

  if (duration <= 0) return;

  const value = Math.max(0, Math.min(Number(dom.seek.value) || 0, duration));

  seekDragging = false;
  seekHoldUntil = Date.now() + 600;

  api.player.seek(value).catch(reportError);
}

function previewSeek() {
  if (!dom.seek) return;

  const value = Number(dom.seek.value) || 0;
  const max = Number(dom.seek.max) || 1;

  seekDragging = true;
  updateRange(dom.seek, value, max);

  if (dom.time) {
    dom.time.textContent = formatTime(value);
  }
}

function sendVolume(value) {
  if (value == null) return;
  api.player.volume(value).catch(reportError);
}

function scheduleVolume(value) {
  pendingVolume = value;

  if (volumeTimer) return;

  volumeTimer = window.setTimeout(() => {
    const next = pendingVolume;
    pendingVolume = null;
    volumeTimer = 0;
    if (next != null) sendVolume(next);
  }, 60);
}

function flushVolume(value) {
  if (volumeTimer) {
    window.clearTimeout(volumeTimer);
    volumeTimer = 0;
  }

  pendingVolume = null;
  volumeHoldUntil = Date.now() + 400;
  sendVolume(value);
}

export function initPlayerBar(nextHandlers = {}) {
  handlers = nextHandlers || {};
  collectDom();

  if (!bound) {
    bound = true;

    bindClick(dom.play, () => api.player.toggle());
    bindClick(dom.prev, () => api.player.previous());
    bindClick(dom.next, () => api.player.next());
    bindClick(dom.shuffle, () => api.player.shuffle());
    bindClick(dom.repeat, () => api.player.repeat());
    bindClick(dom.mute, () => api.player.mute());

    bindClick(dom.favorite, () => {
      const track = currentTrack();
      if (!track?.id) return Promise.resolve();
      return api.favorites.toggle(track.id);
    });

    bindClick(dom.queue, () => {
      if (typeof handlers.openQueue === 'function') handlers.openQueue();
    });

    if (dom.seek) {
      dom.seek.addEventListener('pointerdown', () => {
        seekDragging = true;
      });

      dom.seek.addEventListener('input', previewSeek);

      dom.seek.addEventListener('change', commitSeek);

      dom.seek.addEventListener('pointerup', () => {
        seekDragging = false;
      });

      dom.seek.addEventListener('blur', () => {
        seekDragging = false;
      });
    }

    if (dom.volume) {
      dom.volume.addEventListener('pointerdown', () => {
        volumeDragging = true;
      });

      dom.volume.addEventListener('input', () => {
        const value = Number(dom.volume.value) || 0;
        volumeDragging = true;
        updateRange(dom.volume, value, 100);
        scheduleVolume(value);
      });

      dom.volume.addEventListener('change', () => {
        volumeDragging = false;
        flushVolume(Number(dom.volume.value) || 0);
      });

      dom.volume.addEventListener('pointerup', () => {
        volumeDragging = false;
      });

      dom.volume.addEventListener('blur', () => {
        volumeDragging = false;
      });
    }
  }

  renderPlayer();
}
