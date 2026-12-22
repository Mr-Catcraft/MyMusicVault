import { normalize } from './utils.js';

const STORAGE = {
  sidebar: 'mmv-sidebar-preferences',
  filter: 'mmv-library-prefs',
  view: 'mmv-view',
};

export const SIDEBAR_DEFAULTS = Object.freeze({
  home: true,
  library: true,
  albums: true,
  artists: true,
  favorites: true,
  queue: true,
  history: true,
  playlists: true,
  playlistShortcuts: true,
  createPlaylist: true,
  openFolder: true,
});

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function loadSidebar() {
  const saved = readJson(STORAGE.sidebar, {});
  return { ...SIDEBAR_DEFAULTS, ...(saved && typeof saved === 'object' ? saved : {}) };
}

function loadFilter() {
  const saved = readJson(STORAGE.filter, {});
  const sort = ['title', 'artist', 'album', 'duration'].includes(saved?.sort) ? saved.sort : 'title';
  const direction = saved?.direction === 'desc' ? 'desc' : 'asc';
  const format = typeof saved?.format === 'string' && saved.format ? saved.format : 'all';
  return { format, sort, direction };
}

function loadView() {
  const saved = readJson(STORAGE.view, null);
  if (!saved || typeof saved !== 'object' || typeof saved.page !== 'string') {
    return { page: 'home', detail: null };
  }
  return { page: saved.page, detail: saved.detail ?? null };
}

export const state = {
  tracks: [],
  trackMap: new Map(),
  collection: {
    favorites: [],
    playlists: [],
    history: [],
    recently_added: [],
  },
  player: null,
  queue: {
    tracks: [],
    current_index: null,
  },
  view: loadView(),
  search: '',
  filter: loadFilter(),
  sidebar: loadSidebar(),
};

export function saveView() {
  writeJson(STORAGE.view, { page: state.view?.page || 'home', detail: state.view?.detail ?? null });
}

export function saveFilter() {
  writeJson(STORAGE.filter, state.filter);
}

export function saveSidebar() {
  writeJson(STORAGE.sidebar, state.sidebar);
}

export function setTracks(tracks) {
  state.tracks = Array.isArray(tracks) ? tracks.slice() : [];
  state.trackMap = new Map();
  for (const track of state.tracks) {
    if (track && track.id != null) {
      state.trackMap.set(Number(track.id), track);
    }
  }
}

export function setCollection(collection) {
  const c = collection && typeof collection === 'object' ? collection : {};
  state.collection = {
    favorites: Array.isArray(c.favorites) ? c.favorites.slice() : [],
    playlists: Array.isArray(c.playlists) ? c.playlists.slice() : [],
    history: Array.isArray(c.history) ? c.history.slice() : [],
    recently_added: Array.isArray(c.recently_added) ? c.recently_added.slice() : [],
  };
}

export function setPlayerState(playerState) {
  state.player = playerState ?? null;
}

export function setQueue(queue) {
  const q = queue && typeof queue === 'object' ? queue : {};
  state.queue = {
    tracks: Array.isArray(q.tracks) ? q.tracks.slice() : [],
    current_index: q.current_index ?? null,
  };
}

export function trackById(id) {
  if (id == null) return null;
  const numeric = Number(id);
  if (!Number.isFinite(numeric)) return null;
  return state.trackMap.get(numeric) || null;
}

export function resolveTracks(ids) {
  if (!Array.isArray(ids)) return [];
  const result = [];
  for (const id of ids) {
    const track = trackById(id);
    if (track) result.push(track);
  }
  return result;
}

export function playlistById(id) {
  if (id == null) return null;
  return state.collection.playlists.find((playlist) => String(playlist.id) === String(id)) || null;
}

export function albumsList() {
  const map = new Map();

  for (const track of state.tracks) {
    const album = String(track.album || '').trim();
    const artist = String(track.artist || '').trim();
    const key = `${album}\u0000${artist}`;

    let entry = map.get(key);
    if (!entry) {
      entry = {
        key,
        album,
        artist,
        tracks: [],
        duration: 0,
      };
      map.set(key, entry);
    }

    entry.tracks.push(track);
    entry.duration += Number(track.duration) || 0;
  }

  return Array.from(map.values()).sort((a, b) => {
    const albumCompare = a.album.localeCompare(b.album, undefined, { sensitivity: 'base' });
    if (albumCompare !== 0) return albumCompare;
    return a.artist.localeCompare(b.artist, undefined, { sensitivity: 'base' });
  });
}

export function artistsList() {
  const map = new Map();

  for (const track of state.tracks) {
    const artist = String(track.artist || '').trim();
    const key = artist;

    let entry = map.get(key);
    if (!entry) {
      entry = {
        key,
        artist,
        tracks: [],
        albums: new Set(),
        duration: 0,
      };
      map.set(key, entry);
    }

    entry.tracks.push(track);
    entry.duration += Number(track.duration) || 0;

    const album = String(track.album || '').trim();
    if (album) entry.albums.add(album);
  }

  return Array.from(map.values())
    .map((entry) => ({
      key: entry.key,
      artist: entry.artist,
      tracks: entry.tracks,
      albumCount: entry.albums.size,
      duration: entry.duration,
    }))
    .sort((a, b) => a.artist.localeCompare(b.artist, undefined, { sensitivity: 'base' }));
}

export function libraryView() {
  let tracks = state.tracks;

  const format = state.filter?.format && state.filter.format !== 'all'
    ? String(state.filter.format).toLowerCase()
    : null;

  if (format) {
    tracks = tracks.filter((track) => String(track.format || '').toLowerCase() === format);
  }

  const query = normalize(state.search || '').trim();
  if (query) {
    tracks = tracks.filter((track) => {
      const haystack = [
        track.title,
        track.artist,
        track.album,
        track.filename,
      ]
        .map((value) => normalize(String(value || '')))
        .join(' ');
      return haystack.includes(query);
    });
  }

  const sort = state.filter?.sort || 'title';
  const direction = state.filter?.direction === 'desc' ? -1 : 1;

  return tracks.slice().sort((a, b) => {
    if (sort === 'duration') {
      const av = Number(a.duration) || 0;
      const bv = Number(b.duration) || 0;
      return (av - bv) * direction;
    }

    const av = normalize(String(a[sort] || ''));
    const bv = normalize(String(b[sort] || ''));
    return av.localeCompare(bv) * direction;
  });
}
