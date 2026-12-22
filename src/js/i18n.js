const LANGUAGE_KEY = 'mmv-language';

const translations = {
  en: {
    window: {
      minimize: 'Minimize',
      maximize: 'Maximize',
      close: 'Close',
    },
    nav: {
      home: 'Home',
      library: 'Library',
      albums: 'Albums',
      artists: 'Artists',
      favorites: 'Favorites',
      queue: 'Queue',
      history: 'History',
      playlists: 'Playlists',
      settings: 'Settings',
    },
    sidebar: {
      playlists: 'Playlists',
      playlistShortcuts: 'Playlist shortcuts',
      createPlaylist: 'New playlist button',
      openFolder: 'Music folder',
      empty: 'No playlists yet',
    },
    search: {
      placeholder: 'Search your collection…',
      clear: 'Clear search',
    },
    language: {
      switch: 'Language',
      en: 'English',
      ru: 'Русский',
    },
    common: {
      cancel: 'Cancel',
      confirm: 'Confirm',
      save: 'Save',
      delete: 'Delete',
      create: 'Create',
      rename: 'Rename',
      close: 'Close',
      ok: 'OK',
      back: 'Back',
      more: 'More actions',
      unknownTitle: 'Untitled track',
      unknownArtist: 'Unknown artist',
      unknownAlbum: 'Unknown album',
    },
    home: {
      slogan1: 'Your music,',
      slogan2: 'pressed in time.',
      statTracks: 'Tracks',
      statAlbums: 'Albums',
      statDuration: 'Total time',
    },
    unit: {
      h: 'h',
      m: 'min',
    },
    filter: {
      all: 'All',
    },
    sort: {
      title: 'Title',
      artist: 'Artist',
      album: 'Album',
      duration: 'Duration',
      direction: 'Sort direction',
    },
    track: {
      title: 'Title',
      artist: 'Artist',
      duration: 'Duration',
    },
    library: {
      title: 'Library',
      emptyTitle: 'Your library is empty',
      emptyText: 'Add audio files to your Music folder and refresh. MyMusicVault scans it recursively.',
      noResultsTitle: 'Nothing matches',
      noResultsText: 'Try another search or clear the filters.',
      clearFilters: 'Clear filters',
      playAll: 'Play all',
      shuffle: 'Shuffle',
      refresh: 'Refresh library',
    },
    albums: {
      title: 'Albums',
      emptyTitle: 'No albums yet',
      emptyText: 'Albums are built automatically from your track tags.',
    },
    artists: {
      title: 'Artists',
      emptyTitle: 'No artists yet',
      emptyText: 'Artists are built automatically from your track tags.',
    },
    favorites: {
      title: 'Favorites',
      emptyTitle: 'No favorites yet',
      emptyText: 'Tap the heart on a track to keep it here.',
    },
    queue: {
      title: 'Queue',
      emptyTitle: 'Queue is empty',
      emptyText: 'Start a track or a playlist to fill the queue.',
    },
    history: {
      title: 'History',
      clear: 'Clear history',
      emptyTitle: 'No listening history',
      emptyText: 'Tracks you play will show up here.',
      confirmTitle: 'Clear listening history?',
      confirmText: 'This only removes the history list. Your music files stay untouched.',
      confirm: 'Clear history',
    },
    playlists: {
      title: 'Playlists',
      create: 'New playlist',
      emptyTitle: 'No playlists yet',
      emptyText: 'Create a playlist to group tracks your way.',
      emptyPlaylistTitle: 'This playlist is empty',
      emptyPlaylistText: 'Add tracks from the context menu.',
      createTitle: 'New playlist',
      createText: 'Give the playlist a name.',
      namePlaceholder: 'Playlist name',
      createConfirm: 'Create',
      renameTitle: 'Rename playlist',
      renameText: 'Enter a new name.',
      renameConfirm: 'Rename',
      rename: 'Rename',
      delete: 'Delete',
      deleteTitle: 'Delete playlist?',
      deleteText: 'The playlist will be removed. Your audio files stay untouched.',
      deleteConfirm: 'Delete',
      noneTitle: 'No playlists yet',
      noneText: 'Create a playlist first, then add tracks to it.',
      chooseText: 'Choose a playlist.',
    },
    menu: {
      play: 'Play',
      favorite: 'Add to favorites',
      unfavorite: 'Remove from favorites',
      addToPlaylist: 'Add to playlist…',
      removeFromPlaylist: 'Remove from playlist',
      editTags: 'Edit tags…',
      goToAlbum: 'Go to album',
      goToArtist: 'Go to artist',
      trackInfo: 'Track info',
      renamePlaylist: 'Rename playlist',
      deletePlaylist: 'Delete playlist',
    },
    info: {
      file: 'File',
      format: 'Format',
      bitrate: 'Bitrate',
      duration: 'Duration',
    },
    settings: {
      title: 'Settings',
      appearance: 'Appearance',
      theme: 'Theme',
      themeHint: 'Themes apply immediately.',
      language: 'Language',
      sidebar: 'Sidebar',
      sidebarHint: 'Choose which sections stay visible. Settings always remains available.',
      restoreDefaults: 'Restore defaults',
      library: 'Library',
      folder: 'Music folder',
      openFolder: 'Open folder',
      refreshLibrary: 'Refresh library',
      history: 'Listening history',
      metadata: 'Metadata backups',
      metadataHint: 'Backups are stored in the app data folder.',
      openBackups: 'Open backups folder',
      about: 'About',
      versionLabel: 'Version',
      aboutText: 'Local-first music player. No accounts, no ads, no telemetry.',
      license: 'License: GPL-3.0-or-later',
    },
    studio: {
      title: 'Metadata Studio',
      pick: 'Choose a track to edit',
      search: 'Search tracks…',
      noResults: 'No supported tracks found.',
      pickerEmpty: 'No tracks to edit yet.',
      unsupported: 'This format is not supported by Metadata Studio.',
      unavailable: 'Metadata Studio is unavailable. Make sure the backend is version 2.1.0.',
      loading: 'Reading tags…',
      saving: 'Saving tags…',
      saved: 'Tags saved.',
      saveFailed: 'Could not save tags.',
      discardTitle: 'Discard changes?',
      discardText: 'Unsaved tag changes will be lost.',
      discard: 'Discard',
      titleField: 'Title',
      artistField: 'Artist',
      albumField: 'Album',
      another: 'Choose another track',
      note: 'Tags are written directly into the audio file. A backup is created before every save.',
      backups: 'Open backups',
      cancel: 'Close',
      save: 'Save tags',
      close: 'Close studio',
      tooLong: 'Each field must be 1024 characters or fewer.',
      invalidChars: 'Control characters are not allowed in tags.',
    },
    player: {
      play: 'Play',
      pause: 'Pause',
      previous: 'Previous',
      next: 'Next',
      shuffle: 'Shuffle',
      repeat: 'Repeat',
      repeatOne: 'Repeat one',
      queue: 'Queue',
      mute: 'Mute',
      unmute: 'Unmute',
      favorite: 'Add to favorites',
      unfavorite: 'Remove from favorites',
      tags: 'Edit tags',
      seek: 'Seek',
      volume: 'Volume',
      nothingTitle: 'Nothing playing',
      nothingArtist: 'Pick a track from your collection',
    },
    toast: {
      playlistCreated: 'Playlist created',
      addedToPlaylist: 'Added to playlist',
      historyCleared: 'History cleared',
    },
    count: {
      track: { one: '{n} track', other: '{n} tracks' },
      album: { one: '{n} album', other: '{n} albums' },
      artist: { one: '{n} artist', other: '{n} artists' },
      playlist: { one: '{n} playlist', other: '{n} playlists' },
    },
  },

  ru: {
    window: {
      minimize: 'Свернуть',
      maximize: 'Развернуть',
      close: 'Закрыть',
    },
    nav: {
      home: 'Главная',
      library: 'Медиатека',
      albums: 'Альбомы',
      artists: 'Исполнители',
      favorites: 'Избранное',
      queue: 'Очередь',
      history: 'История',
      playlists: 'Плейлисты',
      settings: 'Настройки',
    },
    sidebar: {
      playlists: 'Плейлисты',
      playlistShortcuts: 'Список плейлистов',
      createPlaylist: 'Кнопка нового плейлиста',
      openFolder: 'Папка с музыкой',
      empty: 'Плейлистов пока нет',
    },
    search: {
      placeholder: 'Поиск по коллекции…',
      clear: 'Очистить поиск',
    },
    language: {
      switch: 'Язык',
      en: 'English',
      ru: 'Русский',
    },
    common: {
      cancel: 'Отмена',
      confirm: 'Подтвердить',
      save: 'Сохранить',
      delete: 'Удалить',
      create: 'Создать',
      rename: 'Переименовать',
      close: 'Закрыть',
      ok: 'ОК',
      back: 'Назад',
      more: 'Действия',
      unknownTitle: 'Без названия',
      unknownArtist: 'Неизвестный исполнитель',
      unknownAlbum: 'Неизвестный альбом',
    },
    home: {
      slogan1: 'Твоя музыка,',
      slogan2: 'застывшая во времени.',
      statTracks: 'Треки',
      statAlbums: 'Альбомы',
      statDuration: 'Общее время',
    },
    unit: {
      h: 'ч',
      m: 'мин',
    },
    filter: {
      all: 'Все',
    },
    sort: {
      title: 'Название',
      artist: 'Исполнитель',
      album: 'Альбом',
      duration: 'Длительность',
      direction: 'Направление сортировки',
    },
    track: {
      title: 'Название',
      artist: 'Исполнитель',
      duration: 'Длительность',
    },
    library: {
      title: 'Медиатека',
      emptyTitle: 'Медиатека пуста',
      emptyText: 'Добавьте аудиофайлы в папку Music и обновите. MyMusicVault сканирует её рекурсивно.',
      noResultsTitle: 'Ничего не найдено',
      noResultsText: 'Попробуйте другой запрос или сбросьте фильтры.',
      clearFilters: 'Сбросить фильтры',
      playAll: 'Слушать всё',
      shuffle: 'Перемешать',
      refresh: 'Обновить медиатеку',
    },
    albums: {
      title: 'Альбомы',
      emptyTitle: 'Альбомов пока нет',
      emptyText: 'Альбомы собираются автоматически из тегов треков.',
    },
    artists: {
      title: 'Исполнители',
      emptyTitle: 'Исполнителей пока нет',
      emptyText: 'Исполнители собираются автоматически из тегов треков.',
    },
    favorites: {
      title: 'Избранное',
      emptyTitle: 'В избранном пока пусто',
      emptyText: 'Нажмите на сердечко у трека, чтобы добавить его сюда.',
    },
    queue: {
      title: 'Очередь',
      emptyTitle: 'Очередь пуста',
      emptyText: 'Запустите трек или плейлист, чтобы наполнить очередь.',
    },
    history: {
      title: 'История',
      clear: 'Очистить историю',
      emptyTitle: 'История прослушиваний пуста',
      emptyText: 'Здесь появятся треки, которые вы слушали.',
      confirmTitle: 'Очистить историю?',
      confirmText: 'Будет удалён только список истории. Музыкальные файлы останутся на месте.',
      confirm: 'Очистить историю',
    },
    playlists: {
      title: 'Плейлисты',
      create: 'Новый плейлист',
      emptyTitle: 'Плейлистов пока нет',
      emptyText: 'Создайте плейлист и соберите треки так, как хочется.',
      emptyPlaylistTitle: 'В плейлисте пока нет треков',
      emptyPlaylistText: 'Добавьте треки через контекстное меню.',
      createTitle: 'Новый плейлист',
      createText: 'Придумайте название плейлиста.',
      namePlaceholder: 'Название плейлиста',
      createConfirm: 'Создать',
      renameTitle: 'Переименовать плейлист',
      renameText: 'Введите новое название.',
      renameConfirm: 'Переименовать',
      rename: 'Переименовать',
      delete: 'Удалить',
      deleteTitle: 'Удалить плейлист?',
      deleteText: 'Плейлист будет удалён. Музыкальные файлы останутся на месте.',
      deleteConfirm: 'Удалить',
      noneTitle: 'Плейлистов пока нет',
      noneText: 'Сначала создайте плейлист, затем добавьте в него треки.',
      chooseText: 'Выберите плейлист.',
    },
    menu: {
      play: 'Воспроизвести',
      favorite: 'В избранное',
      unfavorite: 'Убрать из избранного',
      addToPlaylist: 'Добавить в плейлист…',
      removeFromPlaylist: 'Убрать из плейлиста',
      editTags: 'Редактировать теги…',
      goToAlbum: 'Перейти к альбому',
      goToArtist: 'Перейти к исполнителю',
      trackInfo: 'Информация о треке',
      renamePlaylist: 'Переименовать плейлист',
      deletePlaylist: 'Удалить плейлист',
    },
    info: {
      file: 'Файл',
      format: 'Формат',
      bitrate: 'Битрейт',
      duration: 'Длительность',
    },
    settings: {
      title: 'Настройки',
      appearance: 'Внешний вид',
      theme: 'Тема',
      themeHint: 'Темы применяются сразу.',
      language: 'Язык',
      sidebar: 'Боковая панель',
      sidebarHint: 'Выберите, какие разделы оставить видимыми. Настройки доступны всегда.',
      restoreDefaults: 'Вернуть по умолчанию',
      library: 'Медиатека',
      folder: 'Папка с музыкой',
      openFolder: 'Открыть папку',
      refreshLibrary: 'Обновить медиатеку',
      history: 'История прослушиваний',
      metadata: 'Резервные копии метаданных',
      metadataHint: 'Резервные копии хранятся в папке данных приложения.',
      openBackups: 'Открыть папку копий',
      about: 'О приложении',
      versionLabel: 'Версия',
      aboutText: 'Локальный музыкальный плеер. Без аккаунтов, рекламы и телеметрии.',
      license: 'Лицензия: GPL-3.0-or-later',
    },
    studio: {
      title: 'Студия метаданных',
      pick: 'Выберите трек для редактирования',
      search: 'Поиск треков…',
      noResults: 'Поддерживаемые треки не найдены.',
      pickerEmpty: 'Пока нет треков для редактирования.',
      unsupported: 'Этот формат не поддерживается студией метаданных.',
      unavailable: 'Студия метаданных недоступна. Убедитесь, что бэкенд версии 2.1.0.',
      loading: 'Чтение тегов…',
      saving: 'Сохранение тегов…',
      saved: 'Теги сохранены.',
      saveFailed: 'Не удалось сохранить теги.',
      discardTitle: 'Сбросить изменения?',
      discardText: 'Несохранённые изменения тегов будут потеряны.',
      discard: 'Сбросить',
      titleField: 'Название',
      artistField: 'Исполнитель',
      albumField: 'Альбом',
      another: 'Выбрать другой трек',
      note: 'Теги записываются прямо в аудиофайл. Перед каждым сохранением создаётся резервная копия.',
      backups: 'Открыть резервные копии',
      cancel: 'Закрыть',
      save: 'Сохранить теги',
      close: 'Закрыть студию',
      tooLong: 'Каждое поле должно быть не длиннее 1024 символов.',
      invalidChars: 'Управляющие символы в тегах запрещены.',
    },
    player: {
      play: 'Воспроизвести',
      pause: 'Пауза',
      previous: 'Предыдущий',
      next: 'Следующий',
      shuffle: 'Перемешивание',
      repeat: 'Повтор',
      repeatOne: 'Повтор одного трека',
      queue: 'Очередь',
      mute: 'Выключить звук',
      unmute: 'Включить звук',
      favorite: 'В избранное',
      unfavorite: 'Убрать из избранного',
      tags: 'Теги',
      seek: 'Перемотка',
      volume: 'Громкость',
      nothingTitle: 'Ничего не играет',
      nothingArtist: 'Выберите трек из коллекции',
    },
    toast: {
      playlistCreated: 'Плейлист создан',
      addedToPlaylist: 'Добавлено в плейлист',
      historyCleared: 'История очищена',
    },
    count: {
      track: { one: '{n} трек', few: '{n} трека', many: '{n} треков', other: '{n} трека' },
      album: { one: '{n} альбом', few: '{n} альбома', many: '{n} альбомов', other: '{n} альбома' },
      artist: { one: '{n} исполнитель', few: '{n} исполнителя', many: '{n} исполнителей', other: '{n} исполнителя' },
      playlist: { one: '{n} плейлист', few: '{n} плейлиста', many: '{n} плейлистов', other: '{n} плейлиста' },
    },
  },
};

function lookup(lang, key) {
  const parts = String(key).split('.');
  let value = translations[lang];
  for (const part of parts) {
    if (value == null) return undefined;
    value = value[part];
  }
  return value;
}

function interpolate(template, vars) {
  if (typeof template !== 'string') return '';
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, name) => {
    if (Object.prototype.hasOwnProperty.call(vars, name)) {
      return String(vars[name]);
    }
    return `{${name}}`;
  });
}

export function getLanguage() {
  let stored = null;
  try {
    stored = localStorage.getItem(LANGUAGE_KEY);
  } catch {
    // localStorage unavailable
  }
  if (stored && translations[stored]) return stored;
  return 'en';
}

export function t(key, vars) {
  const lang = getLanguage();
  const value = lookup(lang, key);
  if (typeof value === 'string') return interpolate(value, vars);
  if (value && typeof value === 'object') {
    return interpolate(value.other || value.one || key, vars);
  }
  return key;
}

export function tc(key, count) {
  const lang = getLanguage();
  const value = lookup(lang, key);
  const n = Number(count) || 0;

  if (typeof value === 'string') return interpolate(value, { n });
  if (!value || typeof value !== 'object') return key;

  let form = 'other';
  try {
    form = new Intl.PluralRules(lang).select(n);
  } catch {
    form = n === 1 ? 'one' : 'other';
  }

  const template = value[form] || value.other || value.one || value.many || '';
  return interpolate(template, { n });
}

export function applyI18n(root = document) {
  if (!root || typeof root.querySelectorAll !== 'function') return;

  root.querySelectorAll('[data-i18n]').forEach((node) => {
    node.textContent = t(node.dataset.i18n);
  });

  root.querySelectorAll('[data-i18n-placeholder]').forEach((node) => {
    node.setAttribute('placeholder', t(node.dataset.i18nPlaceholder));
  });

  root.querySelectorAll('[data-i18n-title]').forEach((node) => {
    node.setAttribute('title', t(node.dataset.i18nTitle));
  });

  root.querySelectorAll('[data-i18n-aria]').forEach((node) => {
    node.setAttribute('aria-label', t(node.dataset.i18nAria));
  });
}

export function setLanguage(lang) {
  if (!translations[lang]) return;
  try {
    localStorage.setItem(LANGUAGE_KEY, lang);
  } catch {
    // ignore
  }
  document.documentElement.lang = lang;
  applyI18n(document);
}

export { translations };
