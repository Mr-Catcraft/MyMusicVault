import { api } from './api.js';
import {
  state,
  setTracks,
  setCollection,
  setPlayerState,
  setQueue,
  trackById,
  albumsList,
  artistsList,
  saveFilter,
} from './state.js';
import { t, getLanguage, applyI18n } from './i18n.js';
import { icon, applyIcons } from './icons.js';
import { el, formatTime } from './utils.js';
import {
  toast,
  showContextMenu,
  initMenus,
  promptModal,
  confirmModal,
  messageModal,
} from './menus.js';
import { initPlayerBar, renderPlayer } from './player.js';
import {
  initViews,
  renderView,
  updateNowPlaying,
  updateFavoriteButtons,
} from './views.js';
import { openStudio, initStudio } from './studio.js';

const VIEW_KEY = 'mmv-view';
const THEME_KEY = 'mmv-theme';

const KNOWN_PAGES = new Set([
  'home',
  'library',
  'albums',
  'artists',
  'favorites',
  'queue',
  'history',
  'playlists',
  'playlist',
  'album',
  'artist',
  'settings',
]);

const SIDEBAR_DEFAULTS = {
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
};

const NAV_DEFS = [
  {
    page: 'home',
    icon: 'home',
    label: ['nav.home', 'Home', 'Главная'],
  },
  {
    page: 'library',
    icon: 'library',
    label: ['nav.library', 'Library', 'Медиатека'],
    count: () => (Array.isArray(state.tracks) ? state.tracks : []),
  },
  {
    page: 'albums',
    icon: 'albums',
    label: ['nav.albums', 'Albums', 'Альбомы'],
    count: () => albumsList(),
  },
  {
    page: 'artists',
    icon: 'artists',
    label: ['nav.artists', 'Artists', 'Исполнители'],
    count: () => artistsList(),
  },
  {
    page: 'favorites',
    icon: 'heart',
    label: ['nav.favorites', 'Favorites', 'Избранное'],
    count: () => state.collection?.favorites || [],
  },
  {
    page: 'queue',
    icon: 'queue',
    label: ['nav.queue', 'Queue', 'Очередь'],
    count: () => state.queue?.tracks || [],
  },
  {
    page: 'history',
    icon: 'history',
    label: ['nav.history', 'History', 'История'],
    count: () => state.collection?.history || [],
  },
  {
    page: 'playlists',
    icon: 'playlist',
    label: ['nav.playlists', 'Playlists', 'Плейлисты'],
    count: () => state.collection?.playlists || [],
  },
];

let lastRenderedTrackId = null;

function tr(key, en, ru) {
  const value = t(key);
  if (value && value !== key) return value;
  return getLanguage() === 'ru' ? ru : en;
}

function errorMessage(error) {
  if (!error) return 'Unknown error';
  if (typeof error === 'string') return error;
  return error.message || String(error);
}

function safely(label, fn) {
  try {
    const result = fn();
    if (result && typeof result.catch === 'function') {
      result.catch((error) => console.error(label, error));
    }
    return result;
  } catch (error) {
    console.error(label, error);
    return undefined;
  }
}

function iconEl(name, extraClass = '') {
  return el('span', {
    class: `icon ${extraClass}`.replace(/\s+/g, ' ').trim(),
    html: icon(name),
    attrs: { 'aria-hidden': 'true' },
  });
}

function bindClick(target, handler) {
  const element = typeof target === 'string' ? document.getElementById(target) : target;
  if (!element) return;

  element.addEventListener('click', (event) => {
    event.preventDefault();

    try {
      const result = handler(event);
      if (result && typeof result.catch === 'function') {
        result.catch((error) => toast(errorMessage(error), 'error'));
      }
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  });
}

function countOf(fn) {
  try {
    const value = fn();
    if (Array.isArray(value)) return value.length;
    return Number(value) || 0;
  } catch {
    return 0;
  }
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

function currentTrackId() {
  const current = state.player?.current_track;
  if (current && typeof current === 'object' && current.id != null) return current.id;
  return null;
}

function currentTrack() {
  const current = state.player?.current_track;
  if (current && typeof current === 'object') return current;

  const id = currentTrackId();
  return id != null ? trackById(id) : null;
}

function modalText(result) {
  if (result == null) return '';
  if (typeof result === 'string') return result;
  return String(result.value ?? result.text ?? result.name ?? '');
}

function modalAccepted(result) {
  if (typeof result === 'boolean') return result;
  if (!result) return false;
  return Boolean(result.confirmed ?? result.ok ?? result.accept ?? result.value);
}

function updateQueueActive() {
  const button = document.getElementById('player-queue');
  if (!button) return;
  button.classList.toggle('is-active', (state.view?.page || 'home') === 'queue');
}

function navigate(page, detail = null) {
  const safePage = KNOWN_PAGES.has(page) ? page : 'home';
  state.view = { page: safePage, detail: detail ?? null };

  try {
    localStorage.setItem(VIEW_KEY, JSON.stringify(state.view));
  } catch {}

  safely('sidebar', renderSidebar);
  safely('view', () => renderView());
  updateQueueActive();

  if (safePage === 'home') {
    lastRenderedTrackId = currentTrackId();
  }
}

function initialView() {
  const view = state.view || {};
  return {
    page: KNOWN_PAGES.has(view.page) ? view.page : 'home',
    detail: view.detail ?? null,
  };
}

function refreshAll() {
  safely('i18n', () => applyI18n(document));
  safely('icons', () => applyIcons(document));
  safely('sidebar', renderSidebar);
  safely('view', () => renderView());
  safely('player', () => renderPlayer());
  updateQueueActive();

  if ((state.view?.page || 'home') === 'home') {
    lastRenderedTrackId = currentTrackId();
  }
}

function openPlaylistMenuAt(position, playlist) {
  showContextMenu([
    {
      label: tr('menu.open', 'Open', 'Открыть'),
      icon: 'playlist',
      action: () => navigate('playlist', playlist.id),
    },
    {
      label: tr('common.rename', 'Rename', 'Переименовать'),
      icon: 'edit',
      action: () => renamePlaylist(playlist),
    },
    {
      label: tr('common.delete', 'Delete', 'Удалить'),
      icon: 'trash',
      danger: true,
      action: () => deletePlaylist(playlist),
    },
  ], position);
}

function renderSidebar() {
  const prefs = { ...SIDEBAR_DEFAULTS, ...(state.sidebar || {}) };
  const page = state.view?.page || 'home';
  const detail = state.view?.detail ?? null;

  const navRoot = document.getElementById('main-navigation');
  if (navRoot) {
    navRoot.replaceChildren();

    for (const def of NAV_DEFS) {
      if (prefs[def.page] === false) continue;

      const active = page === def.page
        || (def.page === 'albums' && page === 'album')
        || (def.page === 'artists' && page === 'artist')
        || (def.page === 'playlists' && page === 'playlist');

      const count = typeof def.count === 'function' ? countOf(def.count) : 0;

      const button = el('button', {
        class: ['nav-item', active ? 'is-active' : ''].filter(Boolean).join(' '),
        attrs: { type: 'button' },
        on: { click: () => navigate(def.page) },
      }, [
        iconEl(def.icon, 'nav-icon'),
        el('span', {
          class: 'nav-label',
          text: tr(def.label[0], def.label[1], def.label[2]),
        }),
        count > 0 ? el('span', { class: 'nav-count', text: String(count) }) : null,
      ].filter(Boolean));

      navRoot.appendChild(button);
    }
  }

  const secondary = document.getElementById('secondary-navigation');
  if (secondary) {
    secondary.replaceChildren();

    const settingsButton = el('button', {
      class: ['nav-item', page === 'settings' ? 'is-active' : ''].filter(Boolean).join(' '),
      attrs: { type: 'button' },
      on: { click: () => navigate('settings') },
    }, [
      iconEl('sliders', 'nav-icon'),
      el('span', {
        class: 'nav-label',
        text: tr('settings.title', 'Settings', 'Настройки'),
      }),
    ]);

    secondary.appendChild(settingsButton);
  }

  const section = document.getElementById('sidebar-playlists-section');
  const createButton = document.getElementById('create-playlist');
  const list = document.getElementById('sidebar-playlists');
  const empty = document.getElementById('sidebar-playlists-empty');
  const openFolderButton = document.getElementById('open-folder');

  const showShortcuts = prefs.playlistShortcuts !== false;
  const showCreate = prefs.createPlaylist !== false;
  const showOpenFolder = prefs.openFolder !== false;

  if (section) section.hidden = !(showShortcuts || showCreate);
  if (createButton) createButton.hidden = !showCreate;
  if (openFolderButton) openFolderButton.hidden = !showOpenFolder;

  const playlists = Array.isArray(state.collection?.playlists)
    ? state.collection.playlists
    : [];

  if (list) {
    list.hidden = !showShortcuts;
    list.replaceChildren();

    if (showShortcuts) {
      for (const playlist of playlists) {
        const active = page === 'playlist' && String(playlist.id) === String(detail);

        const item = el('button', {
          class: ['sidebar-playlist', active ? 'is-active' : ''].filter(Boolean).join(' '),
          attrs: {
            type: 'button',
            title: playlist.name || '',
          },
          dataset: { playlistId: String(playlist.id) },
          on: {
            click: () => navigate('playlist', playlist.id),
            contextmenu: (event) => {
              event.preventDefault();
              openPlaylistMenuAt({ x: event.clientX, y: event.clientY }, playlist);
            },
          },
        }, [
          iconEl('playlist'),
          el('span', {
            class: 'sidebar-playlist-label',
            text: playlist.name || tr('playlists.untitled', 'Untitled playlist', 'Без названия'),
          }),
        ]);

        list.appendChild(item);
      }
    }
  }

  if (empty) {
    empty.hidden = !showShortcuts || playlists.length > 0;
  }
}

function playTracks(ids, startId, fullLibrary = false) {
  const list = (Array.isArray(ids) ? ids : [ids])
    .map((id) => Number(id))
    .filter((id) => Number.isFinite(id));

  if (!list.length) return Promise.resolve();

  const start = startId != null && list.some((id) => id === Number(startId))
    ? Number(startId)
    : list[0];

  return api.player.playQueue(list, start, !!fullLibrary)
    .catch((error) => toast(errorMessage(error), 'error'));
}

function shuffleTracks(ids) {
  const list = (Array.isArray(ids) ? ids : [ids])
    .map((id) => Number(id))
    .filter((id) => Number.isFinite(id));

  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }

  if (!list.length) return;
  playTracks(list, list[0], false);
}

function toggleFavorite(id) {
  if (id == null) return Promise.resolve();

  return api.favorites.toggle(id)
    .catch((error) => toast(errorMessage(error), 'error'));
}

function toggleCurrentFavorite() {
  const track = currentTrack();
  if (track?.id != null) toggleFavorite(track.id);
}

async function refreshLibrary() {
  try {
    const tracks = await api.library.refresh();

    if (Array.isArray(tracks)) {
      setTracks(tracks);
      safely('sidebar', renderSidebar);
      safely('view', () => renderView());
    }
  } catch (error) {
    toast(errorMessage(error), 'error');
  }
}

function openFolder() {
  return api.library.openFolder()
    .catch((error) => toast(errorMessage(error), 'error'));
}

async function createPlaylist() {
  const description = tr(
    'playlists.createPrompt',
    'Enter a name for the new playlist.',
    'Введи название нового плейлиста.',
  );

  let result;

  try {
    result = await promptModal({
      title: tr('playlists.create', 'New playlist', 'Новый плейлист'),
      description,
      message: description,
      value: '',
      initialValue: '',
      placeholder: tr('playlists.name', 'Playlist name', 'Название плейлиста'),
      confirmLabel: tr('common.create', 'Create', 'Создать'),
      confirmText: tr('common.create', 'Create', 'Создать'),
      cancelLabel: tr('common.cancel', 'Cancel', 'Отмена'),
      cancelText: tr('common.cancel', 'Cancel', 'Отмена'),
    });
  } catch (error) {
    console.error(error);
    return;
  }

  const name = modalText(result).trim();
  if (!name) return;

  try {
    await api.playlists.create(name);
  } catch (error) {
    toast(errorMessage(error), 'error');
  }
}

async function renamePlaylist(entry) {
  const id = entry && typeof entry === 'object' ? entry.id : entry;

  const playlist = (state.collection?.playlists || [])
    .find((item) => String(item.id) === String(id))
    || (entry && typeof entry === 'object' ? entry : null);

  if (id == null || !playlist) return;

  const description = tr(
    'playlists.renamePrompt',
    'Enter a new name for the playlist.',
    'Введи новое название плейлиста.',
  );

  let result;

  try {
    result = await promptModal({
      title: tr('playlists.rename', 'Rename playlist', 'Переименовать плейлист'),
      description,
      message: description,
      value: playlist.name || '',
      initialValue: playlist.name || '',
      placeholder: tr('playlists.name', 'Playlist name', 'Название плейлиста'),
      confirmLabel: tr('common.save', 'Save', 'Сохранить'),
      confirmText: tr('common.save', 'Save', 'Сохранить'),
      cancelLabel: tr('common.cancel', 'Cancel', 'Отмена'),
      cancelText: tr('common.cancel', 'Cancel', 'Отмена'),
    });
  } catch (error) {
    console.error(error);
    return;
  }

  const name = modalText(result).trim();
  if (!name) return;

  try {
    await api.playlists.rename(id, name);
  } catch (error) {
    toast(errorMessage(error), 'error');
  }
}

async function deletePlaylist(entry) {
  const id = entry && typeof entry === 'object' ? entry.id : entry;

  const playlist = (state.collection?.playlists || [])
    .find((item) => String(item.id) === String(id))
    || (entry && typeof entry === 'object' ? entry : null);

  if (id == null) return;

  const name = playlist?.name || tr('playlists.untitled', 'Untitled playlist', 'Без названия');
  const description = tr(
    'playlists.deleteConfirm',
    `Delete the playlist "${name}"? Your music files will not be touched.`,
    `Удалить плейлист «${name}»? Музыкальные файлы затронуты не будут.`,
  );

  let answer;

  try {
    answer = await confirmModal({
      title: tr('playlists.delete', 'Delete playlist', 'Удалить плейлист'),
      description,
      message: description,
      confirmLabel: tr('common.delete', 'Delete', 'Удалить'),
      confirmText: tr('common.delete', 'Delete', 'Удалить'),
      cancelLabel: tr('common.cancel', 'Cancel', 'Отмена'),
      cancelText: tr('common.cancel', 'Cancel', 'Отмена'),
      danger: true,
    });
  } catch (error) {
    console.error(error);
    return;
  }

  if (!modalAccepted(answer)) return;

  try {
    await api.playlists.delete(id);

    if (state.view?.page === 'playlist' && String(state.view?.detail) === String(id)) {
      navigate('playlists');
    }
  } catch (error) {
    toast(errorMessage(error), 'error');
  }
}

function addToPlaylist(playlistId, trackId) {
  return api.playlists.add(playlistId, trackId)
    .catch((error) => toast(errorMessage(error), 'error'));
}

function removeFromPlaylist(playlistId, trackId) {
  return api.playlists.remove(playlistId, trackId)
    .catch((error) => toast(errorMessage(error), 'error'));
}

function showAddToPlaylistMenu(position, track) {
  const playlists = Array.isArray(state.collection?.playlists)
    ? state.collection.playlists
    : [];

  const items = playlists.map((playlist) => ({
    label: playlist.name || tr('playlists.untitled', 'Untitled playlist', 'Без названия'),
    icon: 'playlist',
    action: () => {
      addToPlaylist(playlist.id, track.id);
    },
  }));

  items.push({
    label: tr('playlists.create', 'New playlist', 'Новый плейлист'),
    icon: 'plus',
    action: () => {
      createPlaylist();
    },
  });

  showContextMenu(items, position);
}

async function showTrackInfo(track) {
  const lines = [
    `${tr('info.title', 'Title', 'Название')}: ${track.title || '—'}`,
    `${tr('info.artist', 'Artist', 'Исполнитель')}: ${track.artist || '—'}`,
    `${tr('info.album', 'Album', 'Альбом')}: ${track.album || '—'}`,
    `${tr('info.format', 'Format', 'Формат')}: ${(track.format || '').toUpperCase() || '—'}`,
    `${tr('info.bitrate', 'Bitrate', 'Битрейт')}: ${track.bitrate ? `${track.bitrate} kbps` : '—'}`,
    `${tr('info.duration', 'Duration', 'Длительность')}: ${formatTime(Number(track.duration) || 0)}`,
    `${tr('info.filename', 'File', 'Файл')}: ${track.filename || '—'}`,
  ];

  const text = lines.join('\n');
  const closeLabel = tr('common.close', 'Close', 'Закрыть');

  try {
    await messageModal({
      title: track.title || tr('common.untitled', 'Untitled', 'Без названия'),
      description: text,
      message: text,
      confirmLabel: closeLabel,
      confirmText: closeLabel,
    });
  } catch (error) {
    console.error(error);
    toast(text);
  }
}

function openTrackMenu(position, track, options = {}) {
  if (!track) return;

  const favorite = favoriteIdSet().has(String(track.id));

  const items = [
    {
      label: tr('menu.play', 'Play', 'Слушать'),
      icon: 'play',
      action: () => {
        const ids = options.playIds?.length ? options.playIds : [track.id];
        playTracks(ids, track.id, !!options.fullLibrary);
      },
    },
    {
      label: favorite
        ? tr('menu.unfavorite', 'Remove from favorites', 'Убрать из избранного')
        : tr('menu.favorite', 'Add to favorites', 'В избранное'),
      icon: 'heart',
      action: () => toggleFavorite(track.id),
    },
    {
      label: tr('menu.addToPlaylist', 'Add to playlist', 'Добавить в плейлист'),
      icon: 'plus',
      action: () => {
        window.setTimeout(() => showAddToPlaylistMenu(position, track), 0);
      },
    },
  ];

  if (options.playlistId != null) {
    items.push({
      label: tr('menu.removeFromPlaylist', 'Remove from playlist', 'Убрать из плейлиста'),
      icon: 'trash',
      danger: true,
      action: () => {
        removeFromPlaylist(options.playlistId, track.id);
      },
    });
  }

  items.push({
    label: tr('menu.editTags', 'Edit tags', 'Изменить теги'),
    icon: 'tag',
    action: () => {
      window.setTimeout(() => openStudio(track.id), 0);
    },
  });

  if (track.album) {
    items.push({
      label: tr('menu.goToAlbum', 'Go to album', 'Перейти к альбому'),
      icon: 'albums',
      action: () => {
        navigate('album', `${track.album || ''}\u0000${track.artist || ''}`);
      },
    });
  }

  if (track.artist) {
    items.push({
      label: tr('menu.goToArtist', 'Go to artist', 'Перейти к исполнителю'),
      icon: 'artists',
      action: () => {
        navigate('artist', track.artist);
      },
    });
  }

  items.push({
    label: tr('menu.trackInfo', 'Track info', 'Информация о треке'),
    icon: 'info',
    action: () => {
      window.setTimeout(() => showTrackInfo(track), 0);
    },
  });

  showContextMenu(items, position);
}

function commitSearch(value) {
  const previous = state.filters || state.library || {};

  const next = {
    ...previous,
    search: value,
    sort: previous.sort || previous.sortBy || 'title',
    format: previous.format || previous.formatFilter || 'all',
  };

  next.sortBy = next.sort;
  next.formatFilter = next.format;

  saveFilter(next);

  const page = state.view?.page || 'home';

  if (value && page !== 'library') {
    navigate('library');
  } else if (page === 'library') {
    safely('view', () => renderView());
  }
}

function wireChrome() {
  bindClick('window-minimize', () => api.window.minimize());
  bindClick('window-maximize', () => api.window.toggleMaximize());
  bindClick('window-close', () => api.window.close());

  bindClick('refresh-library', refreshLibrary);
  bindClick('open-folder', openFolder);
  bindClick('create-playlist', createPlaylist);
  bindClick('open-studio', () => openStudio(currentTrackId()));

  const searchInput = document.getElementById('search-input');
  const searchClear = document.getElementById('search-clear');

  if (searchInput) {
    const filters = state.filters || state.library || {};
    searchInput.value = filters.search || '';

    if (searchClear) searchClear.hidden = !searchInput.value;

    let searchTimer = 0;

    searchInput.addEventListener('input', () => {
      const value = searchInput.value;

      if (searchClear) searchClear.hidden = !value;

      window.clearTimeout(searchTimer);
      searchTimer = window.setTimeout(() => commitSearch(value), 110);
    });

    searchInput.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;

      searchInput.value = '';
      if (searchClear) searchClear.hidden = true;
      window.clearTimeout(searchTimer);
      commitSearch('');
      searchInput.blur();
    });
  }

  if (searchClear) {
    bindClick(searchClear, () => {
      if (searchInput) {
        searchInput.value = '';
        searchInput.focus();
      }

      searchClear.hidden = true;
      commitSearch('');
    });
  }
}

function runPlayer(promise) {
  if (promise && typeof promise.catch === 'function') {
    promise.catch((error) => toast(errorMessage(error), 'error'));
  }
}

function seekBy(delta) {
  const duration = Number(state.player?.duration) || 0;
  const position = Number(state.player?.position) || 0;

  if (duration <= 0) return;

  const next = Math.max(0, Math.min(duration, position + delta));
  runPlayer(api.player.seek(next));
}

function volumeBy(delta) {
  const current = Number.isFinite(Number(state.player?.volume))
    ? Number(state.player.volume)
    : 70;

  const next = Math.max(0, Math.min(100, current + delta));
  runPlayer(api.player.volume(next));
}

function wireKeyboard() {
  document.addEventListener('keydown', (event) => {
    if (document.querySelector('dialog[open]')) return;

    const ctrl = event.ctrlKey || event.metaKey;
    const key = String(event.key || '').toLowerCase();

    if (ctrl) {
      if (key === 'f') {
        event.preventDefault();
        const input = document.getElementById('search-input');
        if (input) {
          input.focus();
          input.select();
        }
        return;
      }

      if (key === 'r') {
        event.preventDefault();
        refreshLibrary();
        return;
      }

      if (key === 'l') {
        event.preventDefault();
        navigate('library');
        return;
      }

      if (key === 'n') {
        event.preventDefault();
        createPlaylist();
        return;
      }

      if (key === 'e') {
        event.preventDefault();
        openStudio(currentTrackId());
        return;
      }

      if (event.key === ',') {
        event.preventDefault();
        navigate('settings');
        return;
      }

      return;
    }

    const target = event.target;

    if (
      target instanceof Element
      && target.closest('input, textarea, select, [contenteditable="true"]')
    ) {
      return;
    }

    if (event.code === 'Space') {
      event.preventDefault();
      runPlayer(api.player.toggle());
      return;
    }

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      seekBy(-5);
      return;
    }

    if (event.key === 'ArrowRight') {
      event.preventDefault();
      seekBy(5);
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      volumeBy(5);
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      volumeBy(-5);
      return;
    }

    if (key === 'm') {
      event.preventDefault();
      runPlayer(api.player.mute());
      return;
    }

    if (key === 's') {
      event.preventDefault();
      runPlayer(api.player.shuffle());
      return;
    }

    if (key === 'r') {
      event.preventDefault();
      runPlayer(api.player.repeat());
      return;
    }

    if (key === 'l') {
      event.preventDefault();
      toggleCurrentFavorite();
      return;
    }

    if (key === 'q') {
      event.preventDefault();
      navigate('queue');
    }
  });
}

function handlePlayerEvent(payload) {
  const nextState = payload
    && typeof payload === 'object'
    && payload.state
    && typeof payload.state === 'object'
    ? payload.state
    : payload;

  setPlayerState(nextState && typeof nextState === 'object' ? nextState : {});

  safely('player', () => renderPlayer());
  safely('now-playing', () => updateNowPlaying());
  safely('favorites', () => updateFavoriteButtons());

  const page = state.view?.page || 'home';
  const id = currentTrackId();

  if (page === 'home') {
    if (String(id) !== String(lastRenderedTrackId)) {
      lastRenderedTrackId = id;
      safely('view', () => renderView());
    } else {
      const vinyl = document.querySelector('.home-vinyl');
      if (vinyl) vinyl.classList.toggle('is-paused', !state.player?.playing);
    }
  }
}

async function wireEvents() {
  const tasks = [];

  const register = (name, handler) => {
    try {
      if (!api.events || typeof api.events[name] !== 'function') return;

      const result = api.events[name](handler);

      if (result && typeof result.then === 'function') {
        tasks.push(result.catch((error) => {
          console.error(`event ${name}`, error);
        }));
      }
    } catch (error) {
      console.error(`event ${name}`, error);
    }
  };

  register('library', (payload) => {
    setTracks(Array.isArray(payload) ? payload : []);
    safely('sidebar', renderSidebar);
    safely('view', () => renderView());
  });

  register('collection', (payload) => {
    setCollection(payload && typeof payload === 'object' ? payload : {});
    safely('sidebar', renderSidebar);
    safely('favorites', () => updateFavoriteButtons());
    safely('player', () => renderPlayer());

    const page = state.view?.page || 'home';

    if (['favorites', 'playlists', 'playlist', 'history'].includes(page)) {
      safely('view', () => renderView());
    }
  });

  register('queue', (payload) => {
    setQueue(payload && typeof payload === 'object' ? payload : {});
    safely('sidebar', renderSidebar);
    updateQueueActive();

    if ((state.view?.page || '') === 'queue') {
      safely('view', () => renderView());
    }
  });

  register('player', handlePlayerEvent);

  register('error', (payload) => {
    const message = typeof payload === 'string'
      ? payload
      : payload?.message || String(payload || '');

    if (message) toast(message, 'error');
  });

  await Promise.allSettled(tasks);
}

async function refreshInitialState() {
  try {
    const tracks = await api.library.refresh();

    if (Array.isArray(tracks)) {
      setTracks(tracks);
      safely('sidebar', renderSidebar);
      safely('view', () => renderView());
    }
  } catch (error) {
    toast(errorMessage(error), 'error');
  }

  try {
    if (typeof api.player?.sync === 'function') {
      await api.player.sync();
    }
  } catch (error) {
    console.error('player sync', error);
  }
}

const ctx = {
  navigate,
  refreshAll,
  refreshLibrary,
  openFolder,
  playTracks,
  shuffleTracks,
  toggleFavorite,
  createPlaylist,
  renamePlaylist,
  deletePlaylist,
  openTrackMenu,
};

async function boot() {
  try {
    const savedTheme = localStorage.getItem(THEME_KEY);
    if (savedTheme) document.documentElement.dataset.theme = savedTheme;
  } catch {}

  safely('i18n', () => applyI18n(document));
  safely('icons', () => applyIcons(document));
  safely('menus', () => initMenus());

  safely('chrome', wireChrome);
  safely('keyboard', wireKeyboard);

  const eventsReady = wireEvents();

  safely('views', () => initViews(ctx));
  safely('player', () => initPlayerBar({
    openQueue: () => navigate('queue'),
    onError: (message) => toast(message, 'error'),
  }));
  safely('studio', () => initStudio());
  safely('sidebar', renderSidebar);

  const initial = initialView();
  navigate(initial.page, initial.detail);

  await eventsReady;
  await refreshInitialState();
}

boot().catch((error) => {
  console.error('boot failed', error);
});
