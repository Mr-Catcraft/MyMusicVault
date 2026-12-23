import { api } from './api.js';
import {
  state,
  trackById,
  playlistById,
  albumsList,
  artistsList,
  libraryView,
  saveFilter,
} from './state.js';
import { t, getLanguage, setLanguage } from './i18n.js';
import { el, formatTime, formatLongDuration } from './utils.js';
import { icon } from './icons.js';
import {
  applySeedGradient,
  prepareArtwork,
  bindArtwork,
  loadArtwork,
} from './artwork.js';

let ctx = {};

const THEMES = [
  { id: 'vault-carbon', name: 'Vault Carbon' },
  { id: 'vault-paper', name: 'Vault Paper' },
  { id: 'vault-dark', name: 'Vault Dark' },
  { id: 'vault-light', name: 'Vault Light' },
  { id: 'catppuccin-latte', name: 'Catppuccin Latte' },
  { id: 'catppuccin-frappe', name: 'Catppuccin Frappé' },
  { id: 'catppuccin-macchiato', name: 'Catppuccin Macchiato' },
  { id: 'catppuccin-mocha', name: 'Catppuccin Mocha' },
  { id: 'tokyo-night', name: 'Tokyo Night' },
  { id: 'nord', name: 'Nord' },
  { id: 'dracula', name: 'Dracula' },
  { id: 'gruvbox-dark', name: 'Gruvbox Dark' },
  { id: 'rose-pine', name: 'Rosé Pine' },
  { id: 'amoled', name: 'AMOLED' },
];

const SIDEBAR_KEYS = [
  'home',
  'library',
  'albums',
  'artists',
  'favorites',
  'queue',
  'history',
  'playlists',
  'playlistShortcuts',
  'createPlaylist',
  'openFolder',
];

const SIDEBAR_LABELS = {
  home: ['nav.home', 'Home', 'Главная'],
  library: ['nav.library', 'Library', 'Медиатека'],
  albums: ['nav.albums', 'Albums', 'Альбомы'],
  artists: ['nav.artists', 'Artists', 'Исполнители'],
  favorites: ['nav.favorites', 'Favorites', 'Избранное'],
  queue: ['nav.queue', 'Queue', 'Очередь'],
  history: ['nav.history', 'History', 'История'],
  playlists: ['nav.playlists', 'Playlists', 'Плейлисты'],
  playlistShortcuts: ['sidebar.playlistShortcuts', 'Playlist shortcuts', 'Список плейлистов'],
  createPlaylist: ['sidebar.createPlaylist', 'Create playlist button', 'Кнопка создания плейлиста'],
  openFolder: ['sidebar.openFolder', 'Open folder button', 'Кнопка открытия папки'],
};

const SORT_OPTIONS = [
  { value: 'title', en: 'Title', ru: 'Название' },
  { value: 'artist', en: 'Artist', ru: 'Исполнитель' },
  { value: 'album', en: 'Album', ru: 'Альбом' },
  { value: 'duration', en: 'Duration', ru: 'Длительность' },
];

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

function tr(key, en, ru) {
  const value = t(key);
  if (value && value !== key) return value;
  return getLanguage() === 'ru' ? ru : en;
}

function currentPage() {
  return state.view?.page || 'home';
}

function currentDetail() {
  return state.view?.detail ?? null;
}

function invoke(name, ...args) {
  const fn = ctx[name];
  return typeof fn === 'function' ? fn(...args) : undefined;
}

function iconEl(name, extraClass = '') {
  return el('span', {
    class: `icon ${extraClass}`.replace(/\s+/g, ' ').trim(),
    html: icon(name),
    attrs: { 'aria-hidden': 'true' },
  });
}

function iconButton(name, title, onClick, extraClass = '') {
  return el('button', {
    class: `icon-button ${extraClass}`.replace(/\s+/g, ' ').trim(),
    attrs: {
      type: 'button',
      title,
      'aria-label': title,
    },
    on: { click: onClick },
  }, [iconEl(name)]);
}

function actionButton(label, iconName, onClick, variant = 'secondary', disabled = false) {
  const node = el('button', {
    class: `${variant}-button`,
    attrs: { type: 'button' },
    on: { click: onClick },
  }, [
    iconName ? iconEl(iconName) : null,
    label ? el('span', { class: 'button-label', text: label }) : null,
  ].filter(Boolean));

  if (disabled) node.disabled = true;
  return node;
}

function pageHeader(title, subtitle, actions = [], leading = null) {
  const actionList = Array.isArray(actions) ? actions : [actions];

  return el('header', { class: 'page-head' }, [
    el('div', { class: 'page-heading' }, [
      leading,
      el('div', { class: 'page-heading-text' }, [
        el('h1', { class: 'page-title', text: title }),
        subtitle ? el('p', { class: 'page-subtitle', text: subtitle }) : null,
      ].filter(Boolean)),
    ].filter(Boolean)),
    actionList.filter(Boolean).length
      ? el('div', { class: 'page-actions' }, actionList.filter(Boolean))
      : null,
  ].filter(Boolean));
}

function backButton(page, detail = null) {
  return iconButton(
    'prev',
    tr('common.back', 'Back', 'Назад'),
    () => invoke('navigate', page, detail),
    'page-back',
  );
}

function emptyState(iconName, title, text, actions = null) {
  const actionList = Array.isArray(actions) ? actions : (actions ? [actions] : []);

  return el('div', { class: 'empty-state' }, [
    el('span', { class: 'empty-icon', html: icon(iconName), attrs: { 'aria-hidden': 'true' } }),
    el('h2', { class: 'empty-title', text: title }),
    text ? el('p', { class: 'empty-text', text }) : null,
    actionList.filter(Boolean).length
      ? el('div', { class: 'empty-actions' }, actionList.filter(Boolean))
      : null,
  ].filter(Boolean));
}

function cover(track, { className = '', round = false, large = false } = {}) {
  const node = el('div', {
    class: ['artwork', round ? 'round' : '', className].filter(Boolean).join(' '),
    attrs: { 'aria-hidden': 'true' },
  });

  if (track) {
    prepareArtwork(node, track, large);
  } else {
    applySeedGradient(node, 'mymusicvault');
  }

  return node;
}

function idOf(item) {
  if (item && typeof item === 'object') {
    return item.track_id ?? item.trackId ?? item.id ?? null;
  }
  return item;
}

function normalizeTracks(list) {
  return (list || [])
    .map((item) => {
      if (item && typeof item === 'object' && item.id != null) {
        return trackById(item.id) || item;
      }

      const id = idOf(item);
      return id != null ? trackById(id) : null;
    })
    .filter(Boolean);
}

function favoriteIdSet() {
  return new Set((state.collection?.favorites || []).map((item) => String(idOf(item))));
}

function isFavorite(track, set = favoriteIdSet()) {
  return set.has(String(track.id));
}

function unknownArtist() {
  return tr('common.unknownArtist', 'Unknown artist', 'Неизвестный исполнитель');
}

function unknownAlbum() {
  return tr('common.unknownAlbum', 'Unknown album', 'Неизвестный альбом');
}

function trackArtist(track) {
  return track?.artist || unknownArtist();
}

function trackAlbum(track) {
  return track?.album || unknownAlbum();
}

function featuredTrack() {
  const currentId = state.player?.current_track?.id;
  if (currentId != null) {
    return trackById(currentId) || state.player.current_track;
  }

  for (const item of state.collection?.history || []) {
    const track = trackById(idOf(item));
    if (track) return track;
  }

  for (const item of state.collection?.recently_added || []) {
    const track = trackById(idOf(item));
    if (track) return track;
  }

  return state.tracks?.[0] || null;
}

let viewPopover = null;
let viewPopoverCleanup = null;

function closeViewPopover() {
  if (viewPopoverCleanup) viewPopoverCleanup();
  if (viewPopover) viewPopover.remove();
  viewPopover = null;
  viewPopoverCleanup = null;
}

function openViewPopover(anchorOrPoint, items) {
  closeViewPopover();
  if (!items?.length) return;

  const menu = el('div', { class: 'view-popover', attrs: { role: 'menu' } });

  for (const item of items) {
    if (!item) continue;

    const button = el('button', {
      class: [
        'view-popover-item',
        item.selected ? 'is-selected' : '',
        item.danger ? 'is-danger' : '',
        item.disabled ? 'is-disabled' : '',
      ].filter(Boolean).join(' '),
      attrs: {
        type: 'button',
        role: 'menuitem',
      },
      on: {
        click: (event) => {
          event.stopPropagation();
          if (item.disabled) return;
          closeViewPopover();
          item.action?.();
        },
      },
    }, [
      item.icon ? iconEl(item.icon, 'view-popover-icon') : null,
      el('span', { class: 'view-popover-label', text: item.label }),
      item.selected ? el('span', { class: 'view-popover-check', text: '✓' }) : null,
    ].filter(Boolean));

    if (item.disabled) button.disabled = true;
    menu.appendChild(button);
  }

  const anchor = anchorOrPoint instanceof Element ? anchorOrPoint : null;
  let x = anchor ? anchor.getBoundingClientRect().left : Number(anchorOrPoint?.x) || 0;
  let y = anchor
    ? anchor.getBoundingClientRect().bottom + 6
    : Number(anchorOrPoint?.y) || 0;

  menu.style.left = `${x}px`;
  menu.style.top = `${y}px`;
  document.body.appendChild(menu);

  const rect = menu.getBoundingClientRect();
  const left = Math.max(8, Math.min(x, window.innerWidth - rect.width - 8));
  const top = y + rect.height > window.innerHeight - 8
    ? Math.max(8, y - rect.height - 10)
    : y;

  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;

  requestAnimationFrame(() => menu.classList.add('is-open'));
  viewPopover = menu;

  const onPointerDown = (event) => {
    if (menu.contains(event.target)) return;
    if (anchor && anchor.contains(event.target)) return;
    closeViewPopover();
  };

  const onKeyDown = (event) => {
    if (event.key === 'Escape') closeViewPopover();
  };

  const cleanup = () => {
    document.removeEventListener('pointerdown', onPointerDown, true);
    document.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('blur', cleanup);
    window.removeEventListener('resize', cleanup);
  };

  viewPopoverCleanup = cleanup;

  document.addEventListener('pointerdown', onPointerDown, true);
  document.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('blur', cleanup);
  window.addEventListener('resize', cleanup);
}

function toggleViewPopover(anchor, items) {
  closeViewPopover();
  openViewPopover(anchor, items);
}

let marqueeFrame = 0;

function scheduleMarqueeMeasure(force = false) {
  if (marqueeFrame) return;

  marqueeFrame = requestAnimationFrame(() => {
    marqueeFrame = 0;
    measureAllMarquees(force);
  });
}

function measureMarquee(inner, force = false) {
  if (!inner) return;

  const wrap = inner.closest('.marquee');
  if (!wrap) return;

  const available = wrap.clientWidth;
  if (available <= 0) return;

  const text = inner.textContent || '';
  const key = `${text}\u0000${available}`;

  if (!force && inner.__mmvMarqueeKey === key) {
    syncMarqueePlayback();
    return;
  }

  inner.__mmvMarqueeKey = key;
  inner.classList.remove('is-scrolling', 'is-paused');
  wrap.classList.remove('has-overflow');
  inner.style.removeProperty('--marquee-distance');
  inner.style.removeProperty('--marquee-duration');

  void inner.offsetWidth;

  const contentWidth = inner.scrollWidth;
  if (contentWidth > available + 2) {
    const distance = Math.max(8, contentWidth - available + 14);
    const duration = Math.max(4.5, distance / 30);

    inner.style.setProperty('--marquee-distance', `${distance}px`);
    inner.style.setProperty('--marquee-duration', `${duration.toFixed(2)}s`);
    wrap.classList.add('has-overflow');
    inner.classList.add('is-scrolling');
  }

  syncMarqueePlayback();
}

function measureAllMarquees(force = false) {
  document.querySelectorAll('#player-title, #player-artist').forEach((inner) => {
    measureMarquee(inner, force);
  });
}

function syncMarqueePlayback() {
  const playing = !!state.player?.playing;

  document.querySelectorAll('.player-meta .marquee-inner.is-scrolling').forEach((inner) => {
    inner.classList.toggle('is-paused', !playing);
  });
}

let marqueeObserversStarted = false;

function initMarqueeObservers() {
  if (marqueeObserversStarted) return;
  marqueeObserversStarted = true;

  const root = document.querySelector('.player-track');
  if (root) {
    const mutationObserver = new MutationObserver(() => scheduleMarqueeMeasure(false));
    mutationObserver.observe(root, {
      childList: true,
      characterData: true,
      subtree: true,
    });

    if (typeof ResizeObserver !== 'undefined') {
      const resizeObserver = new ResizeObserver(() => scheduleMarqueeMeasure(false));
      root.querySelectorAll('.marquee').forEach((wrap) => resizeObserver.observe(wrap));
    }
  }

  setTimeout(() => measureAllMarquees(true), 0);

  if (document.fonts?.ready) {
    document.fonts.ready.then(() => measureAllMarquees(true)).catch(() => {});
  }
}

function playTrackFromOptions(track, options = {}) {
  const ids = options.playIds?.length ? options.playIds : [track.id];

  if (typeof ctx.playTracks === 'function') {
    ctx.playTracks(ids, track.id, !!options.fullLibrary);
  } else {
    api.player.play(track.id).catch(() => {});
  }
}

function openTrackMenuAt(position, track, options = {}) {
  if (typeof ctx.openTrackMenu === 'function') {
    ctx.openTrackMenu(position, track, {
      playIds: options.playIds,
      fullLibrary: !!options.fullLibrary,
      playlistId: options.playlistId ?? null,
    });
    return;
  }

  openViewPopover(position, [
    {
      label: tr('menu.play', 'Play', 'Слушать'),
      icon: 'play',
      action: () => playTrackFromOptions(track, options),
    },
  ]);
}

function playingBars() {
  return el('span', { class: 'playing-bars', attrs: { 'aria-hidden': 'true' } }, [
    el('i'),
    el('i'),
    el('i'),
  ]);
}

function trackRow(track, index, options = {}, favSet = favoriteIdSet()) {
  const currentId = state.player?.current_track?.id;
  const isCurrent = currentId != null && String(currentId) === String(track.id);
  const isPlaying = isCurrent && !!state.player?.playing;
  const favorite = favSet.has(String(track.id));

  const play = (event) => {
    event?.stopPropagation?.();
    playTrackFromOptions(track, options);
  };

  const openMenu = (event) => {
    event.preventDefault();
    event.stopPropagation();

    const rect = event.currentTarget.getBoundingClientRect();
    openTrackMenuAt(
      { x: rect.right - 8, y: rect.bottom + 6 },
      track,
      options,
    );
  };

  const indexButton = el('button', {
    class: 'track-index',
    attrs: {
      type: 'button',
      'aria-label': tr('player.play', 'Play', 'Слушать'),
    },
    on: { click: play },
  }, [
    el('span', { class: 'track-number', text: String(index + 1) }),
    el('span', {
      class: 'track-play-icon',
      html: icon('play'),
      attrs: { 'aria-hidden': 'true' },
    }),
    isCurrent ? playingBars() : null,
  ].filter(Boolean));

  const coverButton = el('button', {
    class: 'track-cover',
    attrs: { type: 'button', tabindex: '-1', 'aria-hidden': 'true' },
    on: { click: play },
  }, [cover(track, { className: 'track-artwork' })]);

  const titleButton = el('button', {
    class: 'track-title-button',
    attrs: {
      type: 'button',
      title: track.title || tr('common.untitled', 'Untitled', 'Без названия'),
    },
    on: { click: play },
  }, [
    el('span', {
      class: 'track-title',
      text: track.title || tr('common.untitled', 'Untitled', 'Без названия'),
    }),
  ]);

  const artistNode = track.artist
    ? el('button', {
        class: 'track-artist track-artist-button',
        attrs: { type: 'button', title: track.artist },
        on: {
          click: (event) => {
            event.stopPropagation();
            invoke('navigate', 'artist', track.artist);
          },
        },
      }, [el('span', { text: track.artist })])
    : el('span', { class: 'track-artist', text: unknownArtist() });

  const albumNode = track.album
    ? el('button', {
        class: 'track-album',
        attrs: { type: 'button', title: track.album },
        on: {
          click: (event) => {
            event.stopPropagation();
            invoke('navigate', 'album', `${track.album || ''}\u0000${track.artist || ''}`);
          },
        },
      }, [el('span', { text: track.album })])
    : el('span', { class: 'track-album is-muted', text: '—' });

  const favoriteButton = el('button', {
    class: `icon-button track-action favorite-button${favorite ? ' is-active' : ''}`,
    dataset: { favoriteId: String(track.id) },
    attrs: {
      type: 'button',
      title: favorite
        ? tr('menu.unfavorite', 'Remove from favorites', 'Убрать из избранного')
        : tr('menu.favorite', 'Add to favorites', 'В избранное'),
      'aria-label': favorite
        ? tr('menu.unfavorite', 'Remove from favorites', 'Убрать из избранного')
        : tr('menu.favorite', 'Add to favorites', 'В избранное'),
      'aria-pressed': String(favorite),
    },
    on: {
      click: (event) => {
        event.stopPropagation();
        if (typeof ctx.toggleFavorite === 'function') ctx.toggleFavorite(track.id);
        else api.favorites.toggle(track.id).catch(() => {});
      },
    },
  }, [iconEl('heart')]);

  const moreButton = iconButton(
    'more',
    tr('common.more', 'More', 'Ещё'),
    openMenu,
    'track-action',
  );

  return el('div', {
    class: [
      'track-row',
      isCurrent ? 'is-current' : '',
      isCurrent && !isPlaying ? 'is-paused' : '',
    ].filter(Boolean).join(' '),
    dataset: { trackId: String(track.id) },
    attrs: { role: 'row' },
    on: {
      dblclick: play,
      contextmenu: (event) => {
        event.preventDefault();
        openTrackMenuAt({ x: event.clientX, y: event.clientY }, track, options);
      },
    },
  }, [
    indexButton,
    coverButton,
    el('div', { class: 'track-main' }, [titleButton, artistNode]),
    albumNode,
    el('span', {
      class: 'track-format',
      text: (track.format || '').toUpperCase() || '—',
    }),
    el('span', {
      class: 'track-duration',
      text: formatTime(Number(track.duration) || 0),
    }),
    el('div', { class: 'track-actions' }, [favoriteButton, moreButton]),
  ]);
}

function renderListHead() {
  return el('div', { class: 'list-head', attrs: { role: 'row' } }, [
    el('span', { class: 'list-cell-index', text: '#' }),
    el('span', { class: 'list-cell-cover' }),
    el('span', {
      class: 'list-cell-title',
      text: tr('library.columnTitle', 'Title', 'Название'),
    }),
    el('span', {
      class: 'list-cell-album',
      text: tr('library.columnAlbum', 'Album', 'Альбом'),
    }),
    el('span', {
      class: 'list-cell-format',
      text: tr('library.columnFormat', 'Format', 'Формат'),
    }),
    el('span', {
      class: 'list-cell-duration',
      text: tr('library.columnDuration', 'Time', 'Время'),
    }),
    el('span', { class: 'list-cell-actions' }),
  ]);
}

function renderTrackList(tracks, options = {}) {
  const list = tracks.filter(Boolean);
  if (!list.length) return null;

  const playIds = options.playIds?.length ? options.playIds : list.map((track) => track.id);
  const favSet = favoriteIdSet();

  return el('div', {
    class: `track-list${options.compact ? ' is-compact' : ''}`,
    attrs: { role: 'table' },
  }, [
    options.hideHead ? null : renderListHead(),
    ...list.map((track, index) => trackRow(
      track,
      index,
      { ...options, playIds },
      favSet,
    )),
  ].filter(Boolean));
}

function refreshShell() {
  if (typeof ctx.refreshAll === 'function') {
    ctx.refreshAll({ animate: false });
    return;
  }

  if (typeof ctx.navigate === 'function') {
    ctx.navigate(currentPage(), currentDetail());
    return;
  }

  renderView({ animate: false });
}

function paintHomeVinyl(label, track) {
  if (!label) return;

  const key = track ? `${track.id}:${track.title || ''}` : 'mymusicvault';
  if (label.dataset.trackKey === key && label.dataset.painted === '1') return;

  label.dataset.trackKey = key;
  label.dataset.painted = '1';
  label.style.backgroundImage = '';
  label.classList.remove('has-art');
  delete label.dataset.artworkId;
  delete label.dataset.artworkLarge;
  delete label.dataset.artPending;

  if (track) {
    applySeedGradient(label, key);
    Promise.resolve(loadArtwork(label, track, true)).catch(() => {});
  } else {
    applySeedGradient(label, 'mymusicvault');
  }
}

function homeTracks(source, limit = 12) {
  return normalizeTracks(source || []).slice(0, limit);
}

function renderHomeCard(track, playIds) {
  const play = (event) => {
    event?.stopPropagation?.();
    playTrackFromOptions(track, { playIds, fullLibrary: false });
  };

  const openMenu = (event) => {
    event.preventDefault();
    event.stopPropagation();
    openTrackMenuAt({ x: event.clientX, y: event.clientY }, track, {
      playIds,
      fullLibrary: false,
    });
  };

  return el('article', {
    class: 'home-card',
    attrs: { role: 'button', tabindex: '0' },
    on: {
      click: play,
      contextmenu: openMenu,
      keydown: (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          play(event);
        }
      },
    },
  }, [
    el('div', { class: 'home-card-cover' }, [
      cover(track, { className: 'home-card-art' }),
      el('span', {
        class: 'home-card-play',
        html: icon('play'),
        attrs: { 'aria-hidden': 'true' },
      }),
    ]),
    el('div', { class: 'home-card-info' }, [
      el('span', {
        class: 'home-card-title',
        text: track.title || tr('common.untitled', 'Untitled', 'Без названия'),
      }),
      el('span', {
        class: 'home-card-artist',
        text: trackArtist(track),
      }),
    ]),
  ]);
}

function renderHomeShelf({ title, tracks, emptyText, seeAll }) {
  const playIds = tracks.map((track) => track.id);

  return el('section', { class: 'home-shelf' }, [
    el('header', { class: 'home-shelf-head' }, [
      el('h2', { class: 'home-shelf-title', text: title }),
      seeAll
        ? el('button', {
            class: 'home-shelf-link',
            attrs: { type: 'button' },
            on: { click: seeAll },
          }, [
            el('span', { text: tr('common.seeAll', 'See all', 'Все') }),
            iconEl('next'),
          ])
        : null,
    ].filter(Boolean)),
    tracks.length
      ? el('div', { class: 'home-shelf-row' }, tracks.map((track) => renderHomeCard(track, playIds)))
      : el('div', { class: 'home-shelf-empty' }, [
          iconEl('music'),
          el('span', { text: emptyText }),
        ]),
  ]);
}

function renderHome() {
  const library = state.tracks || [];
  const allIds = library.map((track) => track.id);
  const featured = featuredTrack();
  const playing = !!state.player?.playing;

  const label = el('div', { class: 'home-vinyl-label artwork round' });
  paintHomeVinyl(label, featured);

  const vinylClass = [
    'home-vinyl',
    featured ? 'is-spinning' : '',
    featured && !playing ? 'is-paused' : '',
  ].filter(Boolean).join(' ');

  const vinyl = el('div', {
    class: vinylClass,
    attrs: { 'aria-hidden': 'true' },
  }, [label]);

  const slogan = el('h1', { class: 'home-slogan' }, [
    el('span', { class: 'home-slogan-line', text: t('home.slogan1') }),
    el('em', { class: 'home-slogan-line', text: t('home.slogan2') }),
  ]);

  const totalDuration = library.reduce(
    (sum, track) => sum + (Number(track.duration) || 0),
    0,
  );

  const stat = (value, labelText) => el('div', { class: 'home-stat' }, [
    el('span', { class: 'home-stat-value', text: String(value) }),
    el('span', { class: 'home-stat-label', text: labelText }),
  ]);

  const stats = el('div', { class: 'home-stats' }, [
    stat(library.length, t('home.statTracks')),
    stat(albumsList().length, t('home.statAlbums')),
    stat(
      formatLongDuration(totalDuration, t('unit.h'), t('unit.m')),
      t('home.statDuration'),
    ),
  ]);

  const heroActions = el('div', { class: 'home-hero-actions' }, [
    actionButton(
      tr('common.playAll', 'Play all', 'Слушать всё'),
      'play',
      () => {
        if (!allIds.length) return;
        invoke('playTracks', allIds, allIds[0], true);
      },
      'primary',
      !allIds.length,
    ),
    actionButton(
      tr('common.shuffle', 'Shuffle', 'Перемешать'),
      'shuffle',
      () => {
        if (allIds.length) invoke('shuffleTracks', allIds);
      },
      'secondary',
      !allIds.length,
    ),
  ]);

  const historyTracks = homeTracks(state.collection?.history || []);
  const favoriteTracks = homeTracks(state.collection?.favorites || []);

  let recentTracks = homeTracks(
    Array.isArray(state.collection?.recently_added) && state.collection.recently_added.length
      ? state.collection.recently_added
      : library,
  );
  if (!recentTracks.length) recentTracks = library.slice(0, 12);

  const shelves = [];

  if (library.length) {
    shelves.push(renderHomeShelf({
      title: tr('home.recentlyPlayed', 'Recently played', 'Недавно прослушанные'),
      tracks: historyTracks,
      emptyText: tr(
        'home.recentlyPlayedEmpty',
        'Nothing played yet. Start with any track.',
        'Пока ничего не играло. Начни с любого трека.',
      ),
      seeAll: () => invoke('navigate', 'history'),
    }));

    shelves.push(renderHomeShelf({
      title: tr('favorites.title', 'Favorites', 'Избранное'),
      tracks: favoriteTracks,
      emptyText: tr(
        'home.favoritesEmpty',
        'Tap the heart on a track to keep it here.',
        'Нажми на сердечко у трека, чтобы сохранить его здесь.',
      ),
      seeAll: () => invoke('navigate', 'favorites'),
    }));

    shelves.push(renderHomeShelf({
      title: tr('home.recentlyAdded', 'Recently added', 'Недавно добавленные'),
      tracks: recentTracks,
      emptyText: tr(
        'home.recentlyAddedEmpty',
        'New tracks will appear here.',
        'Новые треки появятся здесь.',
      ),
      seeAll: () => invoke('navigate', 'library'),
    }));
  } else {
    shelves.push(emptyState(
      'music',
      tr('library.emptyTitle', 'No music yet', 'Музыки пока нет'),
      tr(
        'library.emptyText',
        'Add audio files to your Music folder and refresh the library.',
        'Добавь аудиофайлы в папку Music и обнови библиотеку.',
      ),
      [
        actionButton(
          tr('common.refresh', 'Refresh', 'Обновить'),
          'refresh',
          () => {
            if (typeof ctx.refreshLibrary === 'function') ctx.refreshLibrary();
            else api.library.refresh().catch(() => {});
          },
          'primary',
        ),
        actionButton(
          tr('sidebar.openFolder', 'Open music folder', 'Открыть папку музыки'),
          'folder',
          () => {
            if (typeof ctx.openFolder === 'function') ctx.openFolder();
            else api.library.openFolder().catch(() => {});
          },
          'secondary',
        ),
      ],
    ));
  }

  return el('section', { class: 'page home-page' }, [
    el('div', { class: 'home-hero' }, [
      el('div', { class: 'home-hero-copy' }, [slogan, stats, heroActions]),
      el('div', { class: 'home-hero-stage' }, [
        el('div', { class: 'home-vinyl-halo', attrs: { 'aria-hidden': 'true' } }),
        el('div', { class: 'home-vinyl-pulse' }, [vinyl]),
        el('div', { class: 'home-stage-orbit', attrs: { 'aria-hidden': 'true' } }),
      ]),
    ]),
    el('div', { class: 'home-shelves' }, shelves),
  ]);
}

function currentFilters() {
  const raw = state.filters || state.library || {};

  return {
    ...raw,
    search: raw.search || '',
    sort: raw.sort || raw.sortBy || 'title',
    format: raw.format || raw.formatFilter || 'all',
  };
}

function applyLibraryFilters(patch) {
  const next = { ...currentFilters(), ...patch };
  next.sortBy = next.sort;
  next.formatFilter = next.format;

  saveFilter(next);

  if ('search' in patch) {
    const input = document.getElementById('search-input');
    if (input) input.value = patch.search || '';
  }

  renderView({ animate: false });
}

function sortOptionLabel(value) {
  const item = SORT_OPTIONS.find((option) => option.value === value);
  if (!item) return value;

  return tr(`sort.${value}`, item.en, item.ru);
}

function selectButton(label, onClick) {
  return el('button', {
    class: 'select-button',
    attrs: { type: 'button' },
    on: { click: onClick },
  }, [
    el('span', { class: 'select-label', text: label }),
    iconEl('chevronDown', 'select-caret'),
  ]);
}

function renderLibrary() {
  const filters = currentFilters();
  const tracks = libraryView();
  const favoriteSet = favoriteIdSet();

  const formats = Array.from(new Set(
    (state.tracks || [])
      .map((track) => (track.format || '').toLowerCase())
      .filter(Boolean),
  )).sort();

  const isUnfiltered = !filters.search && (!filters.format || filters.format === 'all');
  const ids = tracks.map((track) => track.id);

  const hasLibrary = (state.tracks || []).length > 0;
  const hasVisible = tracks.length > 0;

  const subtitle = hasLibrary
    ? tr(
        'library.subtitle',
        `${tracks.length} of ${state.tracks.length} tracks`,
        `${tracks.length} из ${state.tracks.length} треков`,
      )
    : tr('library.subtitleEmpty', 'Your library is empty', 'Библиотека пуста');

  const refreshAction = iconButton(
    'refresh',
    tr('common.refresh', 'Refresh', 'Обновить'),
    () => {
      if (typeof ctx.refreshLibrary === 'function') ctx.refreshLibrary();
      else api.library.refresh().catch(() => {});
    },
  );

  if (!hasLibrary) {
    return el('section', { class: 'page library-page' }, [
      pageHeader(
        tr('library.title', 'Library', 'Библиотека'),
        subtitle,
        [refreshAction],
      ),
      emptyState(
        'music',
        tr('library.emptyTitle', 'No music yet', 'Музыки пока нет'),
        tr(
          'library.emptyText',
          'Add audio files to your Music folder and refresh the library.',
          'Добавь аудиофайлы в папку Music и обнови библиотеку.',
        ),
        [
          actionButton(
            tr('common.refresh', 'Refresh', 'Обновить'),
            'refresh',
            () => {
              if (typeof ctx.refreshLibrary === 'function') ctx.refreshLibrary();
              else api.library.refresh().catch(() => {});
            },
            'primary',
          ),
          actionButton(
            tr('sidebar.openFolder', 'Open music folder', 'Открыть папку музыки'),
            'folder',
            () => {
              if (typeof ctx.openFolder === 'function') ctx.openFolder();
              else api.library.openFolder().catch(() => {});
            },
            'secondary',
          ),
        ],
      ),
    ]);
  }

  const actions = [
    actionButton(
      tr('common.playAll', 'Play all', 'Слушать всё'),
      'play',
      () => {
        if (!ids.length) return;
        invoke('playTracks', ids, ids[0], isUnfiltered);
      },
      'primary',
      !hasVisible,
    ),
    actionButton(
      tr('common.shuffle', 'Shuffle', 'Перемешать'),
      'shuffle',
      () => {
        if (ids.length) invoke('shuffleTracks', ids);
      },
      'secondary',
      !hasVisible,
    ),
    refreshAction,
  ];

  const toolbar = el('div', { class: 'library-toolbar' }, [
    el('div', { class: 'toolbar-group' }, [
      selectButton(
        `${tr('sort.title', 'Sort', 'Сортировка')}: ${sortOptionLabel(filters.sort)}`,
        (event) => {
          toggleViewPopover(event.currentTarget, SORT_OPTIONS.map((item) => ({
            label: tr(`sort.${item.value}`, item.en, item.ru),
            icon: 'sliders',
            selected: filters.sort === item.value,
            action: () => applyLibraryFilters({ sort: item.value }),
          })));
        },
      ),
      selectButton(
        `${tr('filter.title', 'Format', 'Формат')}: ${
          filters.format === 'all'
            ? tr('filter.all', 'All', 'Все')
            : String(filters.format).toUpperCase()
        }`,
        (event) => {
          const items = [
            {
              label: tr('filter.all', 'All formats', 'Все форматы'),
              selected: filters.format === 'all',
              action: () => applyLibraryFilters({ format: 'all' }),
            },
            ...formats.map((format) => ({
              label: format.toUpperCase(),
              selected: String(filters.format).toLowerCase() === format,
              action: () => applyLibraryFilters({ format }),
            })),
          ];
          toggleViewPopover(event.currentTarget, items);
        },
      ),
    ]),
    el('div', { class: 'toolbar-group' }, [
      el('span', {
        class: 'library-count',
        text: tr(
          'library.visibleCount',
          `${tracks.length} shown`,
          `${tracks.length} показано`,
        ),
      }),
    ]),
  ]);

  let body;

  if (!hasVisible) {
    body = emptyState(
      'search',
      tr('library.noResultsTitle', 'Nothing found', 'Ничего не найдено'),
      tr(
        'library.noResultsText',
        'Try another search query or reset the format filter.',
        'Попробуй другой запрос или сбрось фильтр формата.',
      ),
      actionButton(
        tr('filter.reset', 'Reset filters', 'Сбросить фильтры'),
        'close',
        () => applyLibraryFilters({ search: '', format: 'all' }),
        'secondary',
      ),
    );
  } else {
    body = renderTrackList(tracks, {
      playIds: ids,
      fullLibrary: isUnfiltered,
    });
  }

  return el('section', { class: 'page library-page' }, [
    pageHeader(
      tr('library.title', 'Library', 'Библиотека'),
      subtitle,
      actions,
    ),
    toolbar,
    body,
  ]);
}

function albumTracks(album) {
  return normalizeTracks(album?.tracks || album?.trackIds || album?.track_ids || []);
}

function albumTitle(album) {
  return album?.album || album?.name || album?.title || unknownAlbum();
}

function albumArtist(album) {
  return album?.artist || unknownArtist();
}

function albumKey(album) {
  return album?.key || `${albumTitle(album)}\u0000${albumArtist(album)}`;
}

function renderAlbumCard(album) {
  const tracks = albumTracks(album);
  const first = tracks[0] || null;
  const ids = tracks.map((track) => track.id);

  const open = () => invoke('navigate', 'album', albumKey(album));

  return el('article', {
    class: 'collection-card album-card',
    attrs: { role: 'button', tabindex: '0' },
    on: {
      click: open,
      keydown: (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          open();
        }
      },
    },
  }, [
    el('div', { class: 'collection-cover' }, [
      first
        ? cover(first, { className: 'collection-cover-art' })
        : el('span', { class: 'collection-placeholder', html: icon('albums') }),
      ids.length
        ? el('button', {
            class: 'card-play',
            attrs: {
              type: 'button',
              title: tr('common.play', 'Play', 'Слушать'),
              'aria-label': tr('common.play', 'Play', 'Слушать'),
            },
            on: {
              click: (event) => {
                event.stopPropagation();
                invoke('playTracks', ids, ids[0], false);
              },
            },
          }, [iconEl('play')])
        : null,
    ].filter(Boolean)),
    el('div', { class: 'collection-card-body' }, [
      el('span', { class: 'collection-card-title', text: albumTitle(album) }),
      el('span', { class: 'collection-card-subtitle', text: albumArtist(album) }),
      el('span', {
        class: 'collection-card-meta',
        text: tr(
          'albums.trackCount',
          `${tracks.length} tracks`,
          `${tracks.length} треков`,
        ),
      }),
    ]),
  ]);
}

function renderAlbums() {
  const albums = albumsList();

  const header = pageHeader(
    tr('albums.title', 'Albums', 'Альбомы'),
    tr(
      'albums.subtitle',
      `${albums.length} albums in your library`,
      `${albums.length} альбомов в библиотеке`,
    ),
  );

  if (!albums.length) {
    return el('section', { class: 'page albums-page' }, [
      header,
      emptyState(
        'albums',
        tr('albums.emptyTitle', 'No albums yet', 'Альбомов пока нет'),
        tr(
          'albums.emptyText',
          'Albums appear automatically when your tracks contain album tags.',
          'Альбомы появятся автоматически, когда в треках будут заполнены теги альбома.',
        ),
      ),
    ]);
  }

  return el('section', { class: 'page albums-page' }, [
    header,
    el('div', { class: 'collection-grid album-grid' }, albums.map(renderAlbumCard)),
  ]);
}

function artistTracks(artist) {
  return normalizeTracks(artist?.tracks || artist?.trackIds || artist?.track_ids || []);
}

function artistName(artist) {
  return artist?.name || artist?.artist || unknownArtist();
}

function renderArtistCard(artist) {
  const name = artistName(artist);
  const tracks = artistTracks(artist);
  const ids = tracks.map((track) => track.id);

  const albums = new Set(tracks.map((track) => albumKey({
    album: track.album || '',
    artist: track.artist || '',
  }))).size;

  const avatar = el('div', {
    class: 'artist-avatar',
    attrs: { 'aria-hidden': 'true' },
  }, [el('span', { text: name.trim().charAt(0).toUpperCase() || '?' })]);

  applySeedGradient(avatar, name);

  const open = () => invoke('navigate', 'artist', name);

  return el('article', {
    class: 'artist-card',
    attrs: { role: 'button', tabindex: '0' },
    on: {
      click: open,
      keydown: (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          open();
        }
      },
    },
  }, [
    avatar,
    el('div', { class: 'artist-card-body' }, [
      el('span', { class: 'collection-card-title', text: name }),
      el('span', {
        class: 'collection-card-meta',
        text: `${tracks.length} ${tr('unit.tracks', 'tracks', 'треков')} · ${albums} ${tr('unit.albums', 'albums', 'альбомов')}`,
      }),
    ]),
    ids.length
      ? el('button', {
          class: 'icon-button artist-play',
          attrs: {
            type: 'button',
            title: tr('common.play', 'Play', 'Слушать'),
            'aria-label': tr('common.play', 'Play', 'Слушать'),
          },
          on: {
            click: (event) => {
              event.stopPropagation();
              invoke('playTracks', ids, ids[0], false);
            },
          },
        }, [iconEl('play')])
      : null,
  ].filter(Boolean));
}

function renderArtists() {
  const artists = artistsList();

  const header = pageHeader(
    tr('artists.title', 'Artists', 'Исполнители'),
    tr(
      'artists.subtitle',
      `${artists.length} artists in your library`,
      `${artists.length} исполнителей в библиотеке`,
    ),
  );

  if (!artists.length) {
    return el('section', { class: 'page artists-page' }, [
      header,
      emptyState(
        'artists',
        tr('artists.emptyTitle', 'No artists yet', 'Исполнителей пока нет'),
        tr(
          'artists.emptyText',
          'Artists are collected automatically from track tags.',
          'Исполнители собираются автоматически из тегов треков.',
        ),
      ),
    ]);
  }

  return el('section', { class: 'page artists-page' }, [
    header,
    el('div', { class: 'artist-grid' }, artists.map(renderArtistCard)),
  ]);
}

function renderFavorites() {
  const tracks = normalizeTracks(state.collection?.favorites || []);
  const ids = tracks.map((track) => track.id);

  const actions = tracks.length ? [
    actionButton(
      tr('common.playAll', 'Play all', 'Слушать всё'),
      'play',
      () => invoke('playTracks', ids, ids[0], false),
      'primary',
    ),
    actionButton(
      tr('common.shuffle', 'Shuffle', 'Перемешать'),
      'shuffle',
      () => invoke('shuffleTracks', ids),
      'secondary',
    ),
  ] : [];

  const header = pageHeader(
    tr('favorites.title', 'Favorites', 'Избранное'),
    tr(
      'favorites.subtitle',
      `${tracks.length} favorite tracks`,
      `${tracks.length} любимых треков`,
    ),
    actions,
  );

  if (!tracks.length) {
    return el('section', { class: 'page favorites-page' }, [
      header,
      emptyState(
        'heart',
        tr('favorites.emptyTitle', 'No favorites yet', 'В избранном пока пусто'),
        tr(
          'favorites.emptyText',
          'Press the heart on a track to keep it here.',
          'Нажми на сердечко у трека, чтобы сохранить его здесь.',
        ),
      ),
    ]);
  }

  return el('section', { class: 'page favorites-page' }, [
    header,
    renderTrackList(tracks, { playIds: ids }),
  ]);
}

function renderQueue() {
  const tracks = normalizeTracks(state.queue?.tracks || []);
  const currentId = state.player?.current_track?.id;

  const header = pageHeader(
    tr('queue.title', 'Queue', 'Очередь'),
    tr(
      'queue.subtitle',
      `${tracks.length} tracks in queue`,
      `${tracks.length} треков в очереди`,
    ),
  );

  if (!tracks.length) {
    return el('section', { class: 'page queue-page' }, [
      header,
      emptyState(
        'queue',
        tr('queue.emptyTitle', 'Queue is empty', 'Очередь пуста'),
        tr(
          'queue.emptyText',
          'Start playing an album, playlist, or the whole library.',
          'Запусти альбом, плейлист или всю библиотеку.',
        ),
      ),
    ]);
  }

  const ids = tracks.map((track) => track.id);
  const currentIndex = currentId != null
    ? tracks.findIndex((track) => String(track.id) === String(currentId))
    : -1;

  return el('section', { class: 'page queue-page' }, [
    header,
    currentIndex >= 0
      ? el('div', { class: 'queue-now' }, [
          el('span', { class: 'queue-now-dot', attrs: { 'aria-hidden': 'true' } }),
          el('span', {
            text: tr(
              'queue.current',
              `Now at position ${currentIndex + 1}`,
              `Сейчас на позиции ${currentIndex + 1}`,
            ),
          }),
        ])
      : null,
    renderTrackList(tracks, { playIds: ids }),
  ].filter(Boolean));
}

function historyIds() {
  return (state.collection?.history || [])
    .map((item) => idOf(item))
    .filter((id) => id != null);
}

function renderHistory() {
  const tracks = normalizeTracks(historyIds());
  const ids = tracks.map((track) => track.id);

  const actions = tracks.length ? [
    actionButton(
      tr('history.clear', 'Clear history', 'Очистить историю'),
      'trash',
      async () => {
        try {
          await api.history.clear();
        } catch {}
      },
      'ghost',
    ),
  ] : [];

  const header = pageHeader(
    tr('history.title', 'History', 'История'),
    tr(
      'history.subtitle',
      `${tracks.length} recently played tracks`,
      `${tracks.length} недавно прослушанных треков`,
    ),
    actions,
  );

  if (!tracks.length) {
    return el('section', { class: 'page history-page' }, [
      header,
      emptyState(
        'history',
        tr('history.emptyTitle', 'Nothing played yet', 'Пока ничего не играло'),
        tr(
          'history.emptyText',
          'Your listening history will appear here.',
          'Здесь появится история прослушивания.',
        ),
      ),
    ]);
  }

  return el('section', { class: 'page history-page' }, [
    header,
    renderTrackList(tracks, { playIds: ids }),
  ]);
}

function playlistTracks(playlist) {
  return normalizeTracks(playlist?.tracks || []);
}

function openPlaylistMenu(anchor, playlist) {
  const tracks = playlistTracks(playlist);
  const ids = tracks.map((track) => track.id);

  openViewPopover(anchor, [
    {
      label: tr('menu.open', 'Open', 'Открыть'),
      icon: 'playlist',
      action: () => invoke('navigate', 'playlist', playlist.id),
    },
    {
      label: tr('common.play', 'Play', 'Слушать'),
      icon: 'play',
      disabled: !ids.length,
      action: () => invoke('playTracks', ids, ids[0], false),
    },
    {
      label: tr('common.rename', 'Rename', 'Переименовать'),
      icon: 'edit',
      action: () => invoke('renamePlaylist', playlist),
    },
    {
      label: tr('common.delete', 'Delete', 'Удалить'),
      icon: 'trash',
      danger: true,
      action: () => invoke('deletePlaylist', playlist),
    },
  ]);
}

function renderPlaylistCard(playlist) {
  const tracks = playlistTracks(playlist);
  const first = tracks[0] || null;
  const ids = tracks.map((track) => track.id);

  const open = () => invoke('navigate', 'playlist', playlist.id);

  return el('article', {
    class: 'collection-card playlist-card',
    attrs: { role: 'button', tabindex: '0' },
    on: {
      click: open,
      keydown: (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          open();
        }
      },
      contextmenu: (event) => {
        event.preventDefault();
        openPlaylistMenu({ x: event.clientX, y: event.clientY }, playlist);
      },
    },
  }, [
    el('div', { class: 'collection-cover' }, [
      first
        ? cover(first, { className: 'collection-cover-art' })
        : el('span', { class: 'collection-placeholder', html: icon('playlist') }),
      ids.length
        ? el('button', {
            class: 'card-play',
            attrs: {
              type: 'button',
              title: tr('common.play', 'Play', 'Слушать'),
              'aria-label': tr('common.play', 'Play', 'Слушать'),
            },
            on: {
              click: (event) => {
                event.stopPropagation();
                invoke('playTracks', ids, ids[0], false);
              },
            },
          }, [iconEl('play')])
        : null,
      el('button', {
        class: 'icon-button card-more',
        attrs: {
          type: 'button',
          title: tr('common.more', 'More', 'Ещё'),
          'aria-label': tr('common.more', 'More', 'Ещё'),
        },
        on: {
          click: (event) => {
            event.stopPropagation();
            openPlaylistMenu(event.currentTarget, playlist);
          },
        },
      }, [iconEl('more')]),
    ].filter(Boolean)),
    el('div', { class: 'collection-card-body' }, [
      el('span', {
        class: 'collection-card-title',
        text: playlist.name || tr('playlists.untitled', 'Untitled playlist', 'Без названия'),
      }),
      el('span', {
        class: 'collection-card-meta',
        text: tr(
          'playlists.trackCount',
          `${tracks.length} tracks`,
          `${tracks.length} треков`,
        ),
      }),
    ]),
  ]);
}

function renderPlaylists() {
  const playlists = state.collection?.playlists || [];

  const header = pageHeader(
    tr('playlists.title', 'Playlists', 'Плейлисты'),
    tr(
      'playlists.subtitle',
      `${playlists.length} playlists`,
      `${playlists.length} плейлистов`,
    ),
    [
      actionButton(
        tr('playlists.create', 'New playlist', 'Новый плейлист'),
        'plus',
        () => invoke('createPlaylist'),
        'primary',
      ),
    ],
  );

  if (!playlists.length) {
    return el('section', { class: 'page playlists-page' }, [
      header,
      emptyState(
        'playlist',
        tr('playlists.emptyTitle', 'No playlists yet', 'Плейлистов пока нет'),
        tr(
          'playlists.emptyText',
          'Create a playlist and add tracks from their context menu.',
          'Создай плейлист и добавляй треки через контекстное меню.',
        ),
        actionButton(
          tr('playlists.create', 'New playlist', 'Новый плейлист'),
          'plus',
          () => invoke('createPlaylist'),
          'primary',
        ),
      ),
    ]);
  }

  return el('section', { class: 'page playlists-page' }, [
    header,
    el('div', { class: 'collection-grid playlist-grid' }, playlists.map(renderPlaylistCard)),
  ]);
}

function findPlaylist(detail) {
  const direct = playlistById(detail);
  if (direct) return direct;

  return (state.collection?.playlists || []).find(
    (playlist) => String(playlist.id) === String(detail),
  ) || null;
}

function renderPlaylistDetail(detail) {
  const playlist = findPlaylist(detail);

  if (!playlist) {
    return el('section', { class: 'page playlist-detail-page' }, [
      pageHeader(
        tr('playlists.title', 'Playlists', 'Плейлисты'),
        null,
        [],
        backButton('playlists'),
      ),
      emptyState(
        'playlist',
        tr('playlists.notFound', 'Playlist not found', 'Плейлист не найден'),
        tr('playlists.notFoundText', 'It may have been deleted.', 'Возможно, он был удалён.'),
      ),
    ]);
  }

  const tracks = playlistTracks(playlist);
  const ids = tracks.map((track) => track.id);
  const first = tracks[0] || null;

  const hero = el('div', { class: 'detail-head' }, [
    el('div', { class: 'detail-cover' }, [
      first
        ? cover(first, { className: 'detail-cover-art', large: true })
        : el('span', { class: 'collection-placeholder', html: icon('playlist') }),
    ]),
    el('div', { class: 'detail-info' }, [
      el('span', {
        class: 'detail-eyebrow',
        text: tr('playlists.eyebrow', 'Playlist', 'Плейлист'),
      }),
      el('h1', {
        class: 'detail-title',
        text: playlist.name || tr('playlists.untitled', 'Untitled playlist', 'Без названия'),
      }),
      el('p', {
        class: 'detail-meta',
        text: tr(
          'playlists.trackCount',
          `${tracks.length} tracks`,
          `${tracks.length} треков`,
        ),
      }),
      el('div', { class: 'detail-actions' }, [
        actionButton(
          tr('common.playAll', 'Play all', 'Слушать всё'),
          'play',
          () => invoke('playTracks', ids, ids[0], false),
          'primary',
          !ids.length,
        ),
        actionButton(
          tr('common.shuffle', 'Shuffle', 'Перемешать'),
          'shuffle',
          () => invoke('shuffleTracks', ids),
          'secondary',
          !ids.length,
        ),
        actionButton(
          tr('common.rename', 'Rename', 'Переименовать'),
          'edit',
          () => invoke('renamePlaylist', playlist),
          'ghost',
        ),
        actionButton(
          tr('common.delete', 'Delete', 'Удалить'),
          'trash',
          () => invoke('deletePlaylist', playlist),
          'danger',
        ),
      ]),
    ]),
  ]);

  let body;

  if (!tracks.length) {
    body = emptyState(
      'music',
      tr('playlists.emptyTracksTitle', 'Playlist is empty', 'Плейлист пуст'),
      tr(
        'playlists.emptyTracksText',
        'Use the context menu on any track to add it here.',
        'Добавь треки через контекстное меню трека.',
      ),
    );
  } else {
    body = renderTrackList(tracks, {
      playIds: ids,
      playlistId: playlist.id,
    });
  }

  return el('section', { class: 'page playlist-detail-page' }, [
    pageHeader(
      tr('playlists.title', 'Playlists', 'Плейлисты'),
      null,
      [],
      backButton('playlists'),
    ),
    hero,
    body,
  ]);
}

function findAlbum(detail) {
  const albums = albumsList();

  if (detail && typeof detail === 'object') {
    return albums.find((album) => albumKey(album) === albumKey(detail)) || detail;
  }

  return albums.find((album) => albumKey(album) === String(detail)) || null;
}

function renderAlbumDetail(detail) {
  const album = findAlbum(detail);

  if (!album) {
    return el('section', { class: 'page album-detail-page' }, [
      pageHeader(
        tr('albums.title', 'Albums', 'Альбомы'),
        null,
        [],
        backButton('albums'),
      ),
      emptyState(
        'albums',
        tr('albums.notFound', 'Album not found', 'Альбом не найден'),
        tr(
          'albums.notFoundText',
          'It may no longer exist in the library.',
          'Возможно, его больше нет в библиотеке.',
        ),
      ),
    ]);
  }

  const tracks = albumTracks(album);
  const ids = tracks.map((track) => track.id);
  const first = tracks[0] || null;
  const artist = albumArtist(album);

  const hero = el('div', { class: 'detail-head' }, [
    el('div', { class: 'detail-cover' }, [
      first
        ? cover(first, { className: 'detail-cover-art', large: true })
        : el('span', { class: 'collection-placeholder', html: icon('albums') }),
    ]),
    el('div', { class: 'detail-info' }, [
      el('span', {
        class: 'detail-eyebrow',
        text: tr('albums.eyebrow', 'Album', 'Альбом'),
      }),
      el('h1', { class: 'detail-title', text: albumTitle(album) }),
      el('button', {
        class: 'detail-artist detail-link',
        attrs: { type: 'button' },
        text: artist,
        on: { click: () => invoke('navigate', 'artist', artist) },
      }),
      el('p', {
        class: 'detail-meta',
        text: tr(
          'albums.trackCount',
          `${tracks.length} tracks`,
          `${tracks.length} треков`,
        ),
      }),
      el('div', { class: 'detail-actions' }, [
        actionButton(
          tr('common.playAll', 'Play all', 'Слушать всё'),
          'play',
          () => invoke('playTracks', ids, ids[0], false),
          'primary',
          !ids.length,
        ),
        actionButton(
          tr('common.shuffle', 'Shuffle', 'Перемешать'),
          'shuffle',
          () => invoke('shuffleTracks', ids),
          'secondary',
          !ids.length,
        ),
      ]),
    ]),
  ]);

  return el('section', { class: 'page album-detail-page' }, [
    pageHeader(
      tr('albums.title', 'Albums', 'Альбомы'),
      null,
      [],
      backButton('albums'),
    ),
    hero,
    tracks.length
      ? renderTrackList(tracks, { playIds: ids })
      : emptyState(
          'albums',
          tr('albums.emptyTitle', 'Album is empty', 'Альбом пуст'),
          tr(
            'albums.emptyText',
            'No tracks were found for this album.',
            'Для этого альбома не найдено треков.',
          ),
        ),
  ]);
}

function findArtist(detail) {
  const name = typeof detail === 'string' ? detail : artistName(detail);
  return artistsList().find((artist) => artistName(artist) === name) || null;
}

function renderArtistDetail(detail) {
  const artist = findArtist(detail);
  const name = artist ? artistName(artist) : String(detail || unknownArtist());

  if (!artist) {
    return el('section', { class: 'page artist-detail-page' }, [
      pageHeader(
        tr('artists.title', 'Artists', 'Исполнители'),
        null,
        [],
        backButton('artists'),
      ),
      emptyState(
        'artists',
        tr('artists.notFound', 'Artist not found', 'Исполнитель не найден'),
        tr(
          'artists.notFoundText',
          'It may no longer exist in the library.',
          'Возможно, его больше нет в библиотеке.',
        ),
      ),
    ]);
  }

  const tracks = artistTracks(artist);
  const ids = tracks.map((track) => track.id);

  const avatar = el('div', {
    class: 'detail-cover artist-detail-avatar',
    attrs: { 'aria-hidden': 'true' },
  }, [el('span', { text: name.trim().charAt(0).toUpperCase() || '?' })]);

  applySeedGradient(avatar, name);

  const artistAlbums = albumsList().filter((album) => albumArtist(album) === name);

  const hero = el('div', { class: 'detail-head' }, [
    avatar,
    el('div', { class: 'detail-info' }, [
      el('span', {
        class: 'detail-eyebrow',
        text: tr('artists.eyebrow', 'Artist', 'Исполнитель'),
      }),
      el('h1', { class: 'detail-title', text: name }),
      el('p', {
        class: 'detail-meta',
        text: `${tracks.length} ${tr('unit.tracks', 'tracks', 'треков')} · ${artistAlbums.length} ${tr('unit.albums', 'albums', 'альбомов')}`,
      }),
      el('div', { class: 'detail-actions' }, [
        actionButton(
          tr('common.playAll', 'Play all', 'Слушать всё'),
          'play',
          () => invoke('playTracks', ids, ids[0], false),
          'primary',
          !ids.length,
        ),
        actionButton(
          tr('common.shuffle', 'Shuffle', 'Перемешать'),
          'shuffle',
          () => invoke('shuffleTracks', ids),
          'secondary',
          !ids.length,
        ),
      ]),
    ]),
  ]);

  const albumsBlock = artistAlbums.length
    ? el('section', { class: 'artist-albums-block' }, [
        el('div', { class: 'section-head' }, [
          el('h2', { class: 'section-title', text: tr('albums.title', 'Albums', 'Альбомы') }),
        ]),
        el('div', { class: 'collection-grid album-grid' }, artistAlbums.map(renderAlbumCard)),
      ])
    : null;

  return el('section', { class: 'page artist-detail-page' }, [
    pageHeader(
      tr('artists.title', 'Artists', 'Исполнители'),
      null,
      [],
      backButton('artists'),
    ),
    hero,
    albumsBlock,
    el('section', { class: 'artist-tracks-block' }, [
      el('div', { class: 'section-head' }, [
        el('h2', { class: 'section-title', text: tr('artists.tracks', 'Tracks', 'Треки') }),
      ]),
      renderTrackList(tracks, { playIds: ids }),
    ].filter(Boolean)),
  ].filter(Boolean));
}

function selectTheme(themeId) {
  document.documentElement.dataset.theme = themeId;

  try {
    localStorage.setItem('mmv-theme', themeId);
  } catch {}

  document.querySelectorAll('.theme-card').forEach((card) => {
    const active = card.dataset.themeId === themeId;
    card.classList.toggle('is-active', active);
    card.setAttribute('aria-pressed', String(active));
  });
}

function settingsSection(title, content, description = '') {
  return el('section', { class: 'settings-section' }, [
    el('div', { class: 'settings-section-head' }, [
      el('h2', { class: 'section-title', text: title }),
      description ? el('p', { class: 'section-description', text: description }) : null,
    ].filter(Boolean)),
    el('div', { class: 'settings-section-body' }, content),
  ]);
}

function saveSidebarPreference(key, value) {
  const next = {
    ...(state.sidebar || {}),
    [key]: !!value,
  };

  state.sidebar = next;

  try {
    localStorage.setItem('mmv-sidebar-preferences', JSON.stringify(next));
  } catch {}
}

function renderSettings() {
  const activeTheme = document.documentElement.dataset.theme || 'vault-carbon';
  const language = getLanguage();
  const sidebarPrefs = { ...(state.sidebar || {}) };

  const themeGrid = el('div', { class: 'theme-grid' }, THEMES.map((theme) => {
    const active = theme.id === activeTheme;

    return el('button', {
      class: `theme-card${active ? ' is-active' : ''}`,
      dataset: { themeId: theme.id },
      attrs: {
        type: 'button',
        'aria-pressed': String(active),
      },
      on: { click: () => selectTheme(theme.id) },
    }, [
      el('div', {
        class: 'theme-preview',
        dataset: { theme: theme.id },
      }, [
        el('span', { class: 'theme-preview-bar' }),
        el('span', { class: 'theme-preview-line' }),
        el('span', { class: 'theme-preview-block' }),
        el('span', { class: 'theme-preview-dot' }),
      ]),
      el('span', { class: 'theme-card-name', text: theme.name }),
    ]);
  }));

  const languageButton = el('button', {
    class: 'select-button language-select-button',
    attrs: { type: 'button' },
    on: {
      click: (event) => {
        toggleViewPopover(event.currentTarget, [
          {
            label: 'English',
            icon: 'info',
            selected: language === 'en',
            action: () => {
              setLanguage('en');
              refreshShell();
            },
          },
          {
            label: 'Русский',
            icon: 'info',
            selected: language === 'ru',
            action: () => {
              setLanguage('ru');
              refreshShell();
            },
          },
        ]);
      },
    },
  }, [
    el('span', {
      class: 'select-label',
      text: language === 'ru' ? 'Русский' : 'English',
    }),
    iconEl('chevronDown', 'select-caret'),
  ]);

  const sidebarRows = SIDEBAR_KEYS.map((key) => {
    const checked = sidebarPrefs[key] !== false;
    const [i18nKey, en, ru] = SIDEBAR_LABELS[key];
    const labelText = tr(i18nKey, en, ru);

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = checked;
    input.setAttribute('aria-label', labelText);

    input.addEventListener('change', () => {
      saveSidebarPreference(key, input.checked);
      refreshShell();
    });

    const toggle = el('span', { class: 'toggle' }, [
      input,
      el('span', { class: 'toggle-track', attrs: { 'aria-hidden': 'true' } }),
    ]);

    return el('label', { class: 'setting-row sidebar-toggle-row' }, [
      el('span', { class: 'setting-row-label', text: labelText }),
      toggle,
    ]);
  });

  const pathCode = el('code', {
    class: 'path-code',
    text: '…',
  });

  api.library.directory()
    .then((path) => {
      if (pathCode.isConnected) pathCode.textContent = path || '—';
    })
    .catch(() => {
      if (pathCode.isConnected) pathCode.textContent = '—';
    });

  const libraryRows = el('div', { class: 'settings-library' }, [
    el('div', { class: 'setting-row setting-row-stack' }, [
      el('span', {
        class: 'setting-row-label',
        text: tr('settings.musicFolder', 'Music folder', 'Папка музыки'),
      }),
      pathCode,
    ]),
    el('div', { class: 'settings-actions' }, [
      actionButton(
        tr('common.refresh', 'Refresh library', 'Обновить библиотеку'),
        'refresh',
        () => {
          if (typeof ctx.refreshLibrary === 'function') ctx.refreshLibrary();
          else api.library.refresh().catch(() => {});
        },
        'secondary',
      ),
      actionButton(
        tr('sidebar.openFolder', 'Open folder', 'Открыть папку'),
        'folder',
        () => {
          if (typeof ctx.openFolder === 'function') ctx.openFolder();
          else api.library.openFolder().catch(() => {});
        },
        'ghost',
      ),
    ]),
  ]);

  return el('section', { class: 'page settings-page' }, [
    pageHeader(
      tr('settings.title', 'Settings', 'Настройки'),
      tr(
        'settings.subtitle',
        'Appearance, language, sidebar, and library location.',
        'Внешний вид, язык, боковая панель и расположение библиотеки.',
      ),
    ),
    el('div', { class: 'settings-stack' }, [
      settingsSection(
        tr('settings.theme', 'Theme', 'Тема'),
        themeGrid,
        tr(
          'settings.themeDescription',
          'Choose one of the built-in palettes. The change applies immediately.',
          'Выбери одну из встроенных палитр. Изменение применяется сразу.',
        ),
      ),
      settingsSection(
        tr('settings.language', 'Language', 'Язык'),
        el('div', { class: 'setting-row' }, [
          el('div', { class: 'setting-copy' }, [
            el('span', {
              class: 'setting-row-label',
              text: tr('settings.interfaceLanguage', 'Interface language', 'Язык интерфейса'),
            }),
            el('span', {
              class: 'setting-row-hint',
              text: tr(
                'settings.interfaceLanguageHint',
                'English is the default. The choice is saved locally.',
                'Английский используется по умолчанию. Выбор сохраняется локально.',
              ),
            }),
          ]),
          el('div', { class: 'setting-control' }, [languageButton]),
        ]),
      ),
      settingsSection(
        tr('settings.sidebar', 'Sidebar', 'Боковая панель'),
        el('div', { class: 'settings-list' }, sidebarRows),
        tr(
          'settings.sidebarDescription',
          'Hide the sidebar entries you do not use. Settings always stays visible.',
          'Скрой пункты боковой панели, которыми не пользуешься. Настройки всегда остаются видимыми.',
        ),
      ),
      settingsSection(
        tr('settings.library', 'Library', 'Библиотека'),
        libraryRows,
        tr(
          'settings.libraryDescription',
          'MyMusicVault scans the standard Music folder recursively and never modifies your files from here.',
          'MyMusicVault рекурсивно сканирует стандартную папку Music и не изменяет файлы из этого раздела.',
        ),
      ),
    ]),
  ]);
}

function renderCurrentPage() {
  const page = currentPage();
  const detail = currentDetail();

  if (!KNOWN_PAGES.has(page)) return renderHome();

  switch (page) {
    case 'library':
      return renderLibrary();
    case 'albums':
      return renderAlbums();
    case 'artists':
      return renderArtists();
    case 'favorites':
      return renderFavorites();
    case 'queue':
      return renderQueue();
    case 'history':
      return renderHistory();
    case 'playlists':
      return renderPlaylists();
    case 'playlist':
      return renderPlaylistDetail(detail);
    case 'album':
      return renderAlbumDetail(detail);
    case 'artist':
      return renderArtistDetail(detail);
    case 'settings':
      return renderSettings();
    case 'home':
    default:
      return renderHome();
  }
}

export function renderView(options = {}) {
  closeViewPopover();

  const animate = options.animate !== false;
  const node = renderCurrentPage();
  const workspace = document.getElementById('workspace');

  if (node && !animate) {
    node.classList.add('page--instant');
  }

  if (workspace) {
    workspace.replaceChildren(node);
    bindArtwork(workspace);
  }

  updateNowPlaying();
  updateFavoriteButtons();

  return node;
}

export function updateNowPlaying() {
  const currentId = state.player?.current_track?.id ?? null;
  const playing = !!state.player?.playing;

  document.querySelectorAll('.track-row[data-track-id]').forEach((row) => {
    const current = currentId != null && String(row.dataset.trackId) === String(currentId);
    row.classList.toggle('is-current', current);
    row.classList.toggle('is-paused', current && !playing);
  });

  const label = document.querySelector('.home-vinyl-label');
  if (label) {
    paintHomeVinyl(label, featuredTrack());
  }

  const vinyl = document.querySelector('.home-vinyl');
  if (vinyl) {
    const featured = featuredTrack();
    vinyl.classList.toggle('is-spinning', !!featured);
    vinyl.classList.toggle('is-paused', !!featured && !playing);
  }

  syncMarqueePlayback();
}

export function updateFavoriteButtons() {
  const favorites = favoriteIdSet();

  document.querySelectorAll('[data-favorite-id]').forEach((button) => {
    const active = favorites.has(String(button.dataset.favoriteId));
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));

    const label = active
      ? tr('menu.unfavorite', 'Remove from favorites', 'Убрать из избранного')
      : tr('menu.favorite', 'Add to favorites', 'В избранное');

    button.setAttribute('title', label);
    button.setAttribute('aria-label', label);
  });
}

export function initViews(context) {
  ctx = context || {};

  window.addEventListener('resize', closeViewPopover);
  window.addEventListener('blur', closeViewPopover);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeViewPopover();
  });

  initMarqueeObservers();
}
