import { api } from "./api.js";

import {
    initializeIcons,
    setIcon
} from "./icons.js";

import {
    formatTime,
    updateSlider,
    debounce,
    createElement,
    normalizeText
} from "./utils.js";

import {
    setLanguage,
    t
} from "./i18n.js";

import {
    createArtwork,
    setArtwork,
    releaseArtwork,
    invalidateArtwork
} from "./artwork.js";

const $ = id => document.getElementById(id);

const el = createElement;

const collator = new Intl.Collator(undefined, {
    numeric: true,

    sensitivity: "base"
});

const state = {
    tracks: [],

    trackMap: new Map(),

    favorites: new Set(),

    playlists: [],

    history: [],

    recentlyAdded: [],

    addedRanks: new Map(),

    queue: {
        tracks: [],

        current_index: null
    },

    player: {
        current_track: null,

        playing: false,

        position: 0,
        duration: 0,

        volume: 70,
        muted: false,

        shuffle: false,

        repeat: "off"
    },

    page: "home",

    detail: null,

    search: "",

    format: "all",

    sort: localStorage.getItem(
        "mmv-sort"
    ) || "title",

    direction:
        localStorage.getItem("mmv-direction") === "desc"
            ? "desc"
            : "asc",

    language: "en",

    seeking: false,

    changingVolume: false
};

let visibleTracks = [];

let notificationTimer = null;

let highlightedId = null;

let highlightedPlaying = null;

let currentArtworkId = undefined;

let modalCallback = null;

let volumeFrame = null;

let libraryReady = false;

const navigation = [
    ["home", "⌂"],

    ["library", "♫"],

    ["albums", "◉"],

    ["artists", "♙"],

    ["favorites", "♡"],

    ["queue", "☷"],

    ["history", "◷"],

    ["playlists", "▤"]
];

const validPages = [
    ...navigation.map(([page]) => page),

    "settings",

    "album",

    "artist",

    "playlist"
];

function notify(message) {
    const notification = $("notification");

    notification.textContent = String(message);

    notification.hidden = false;

    clearTimeout(notificationTimer);

    notificationTimer = setTimeout(() => {
        notification.hidden = true;
    }, 3500);
}

function run(callback) {
    Promise.resolve()
        .then(callback)
        .catch(error => {
            console.error(error);

            notify(error);
        });
}

function button(
    label,
    className,
    callback
) {
    const element = el(
        "button",
        className,
        label
    );

    element.type = "button";

    element.addEventListener("click", () => {
        run(callback);
    });

    return element;
}

function tracksFromIds(ids) {
    return ids
        .map(id => state.trackMap.get(id))
        .filter(Boolean);
}

function currentPlaylist() {
    return state.playlists.find(playlist => {
        return playlist.id === Number(state.detail);
    });
}

function applyTheme(theme) {
    const select = $("theme-select");

    const available = Array.from(select.options)
        .map(option => option.value);

    const selected = available.includes(theme)
        ? theme
        : "vault-dark";

    document.documentElement.dataset.theme = selected;

    select.value = selected;

    localStorage.setItem(
        "mmv-theme",
        selected
    );
}

function albumKey(track) {
    return JSON.stringify([
        track.album || "",

        track.artist || ""
    ]);
}

function getAlbums() {
    const groups = new Map();

    for (const track of state.tracks) {
        const key = albumKey(track);

        if (!groups.has(key)) {
            groups.set(key, {
                key,

                title: track.album || t("unknownAlbum"),

                subtitle:
                    track.artist || t("unknownArtist"),

                tracks: []
            });
        }

        groups.get(key).tracks.push(track);
    }

    return [...groups.values()].sort((a, b) => {
        return collator.compare(
            a.title,
            b.title
        );
    });
}

function getArtists() {
    const groups = new Map();

    for (const track of state.tracks) {
        const key = track.artist || "";

        if (!groups.has(key)) {
            groups.set(key, {
                key,

                title:
                    track.artist || t("unknownArtist"),

                tracks: []
            });
        }

        groups.get(key).tracks.push(track);
    }

    return [...groups.values()].sort((a, b) => {
        return collator.compare(
            a.title,
            b.title
        );
    });
}

/* ======================================
   Navigation
====================================== */

function renderNavigation() {
    const nav = $("main-navigation");

    nav.replaceChildren();

    nav.append(
        el(
            "span",
            "section-label",
            t("collection")
        )
    );

    for (const [page, symbol] of navigation) {
        const item = el(
            "button",
            "nav-item"
        );

        item.type = "button";

        item.dataset.page = page;

        item.append(
            el("span", "nav-symbol", symbol),

            el("span", "nav-label", t(page))
        );

        let count = null;

        if (page === "library") {
            count = state.tracks.length;
        }

        if (page === "favorites") {
            count = state.tracks.filter(track => {
                return state.favorites.has(track.id);
            }).length;
        }

        if (page === "queue") {
            count = state.queue.tracks.length;
        }

        if (count !== null) {
            item.append(
                el("span", "count", String(count))
            );
        }

        nav.append(item);
    }

    const playlists = $("sidebar-playlists");

    playlists.replaceChildren();

    for (const playlist of state.playlists) {
        const item = el(
            "button",
            "nav-item"
        );

        item.type = "button";

        item.dataset.playlist = String(
            playlist.id
        );

        item.title = playlist.name;

        item.append(
            el("span", "nav-symbol", "≡"),

            el("span", "nav-label", playlist.name)
        );

        playlists.append(item);
    }

    updateNavigation();
}

function updateNavigation() {
    document.querySelectorAll("[data-page]")
        .forEach(item => {
            const page = item.dataset.page;

            const active =
                page === state.page ||

                (
                    page === "albums" &&
                    state.page === "album"
                ) ||

                (
                    page === "artists" &&
                    state.page === "artist"
                );

            item.classList.toggle(
                "active",
                active
            );
        });

    document.querySelectorAll("[data-playlist]")
        .forEach(item => {
            item.classList.toggle(
                "active",

                state.page === "playlist" &&
                Number(item.dataset.playlist)
                    === Number(state.detail)
            );
        });

    $("open-queue").classList.toggle(
        "active",
        state.page === "queue"
    );
}

function showPage(
    page,
    detail = null,
    reset = true
) {
    if (!validPages.includes(page)) {
        page = "home";
    }

    state.page = page;

    state.detail = detail;

    if (reset) {
        state.search = "";

        state.format = "all";

        $("search-input").value = "";

        $("format-filter").value = "all";

        $("track-list").scrollTop = 0;
    }

    localStorage.setItem(
        "mmv-page",
        JSON.stringify({
            page,

            detail
        })
    );

    hideMenu();

    updateNavigation();

    renderPage();
}

function goBack() {
    const parents = {
        album: "albums",

        artist: "artists",

        playlist: "playlists"
    };

    showPage(
        parents[state.page] || "library"
    );
}

function renderPage() {
    const page = state.page;

    const home = page === "home";

    const settings = page === "settings";

    const grid = [
        "albums",
        "artists",
        "playlists"
    ].includes(page);

    $("home-page").hidden = !home;

    $("settings-page").hidden = !settings;

    $("grid-page").hidden = !grid;

    $("library-page").hidden =
        home || settings || grid;

    $("topbar").hidden = settings;

    $("back-button").hidden = ![
        "album",
        "artist",
        "playlist"
    ].includes(page);

    if (home) {
        renderHome();

        return;
    }

    if (grid) {
        renderGrid();

        return;
    }

    if (!settings) {
        renderLibrary();
    }
}

/* ======================================
   Home
====================================== */

function greeting() {
    const hour = new Date().getHours();

    if (hour < 12) {
        return t("goodMorning");
    }

    if (hour < 18) {
        return t("goodAfternoon");
    }

    return t("goodEvening");
}

function createCard(
    track,
    title,
    subtitle,
    callback,
    kind = ""
) {
    const card = button(
        "",
        `collection-card ${kind}`,
        callback
    );

    card.title = title;

    card.append(
        createArtwork(
            track,
            "card-artwork",
            true
        ),

        el(
            "strong",
            "",
            title
        ),

        el(
            "small",
            "",
            subtitle
        )
    );

    return card;
}

function appendHomeSection(
    container,
    title,
    tracks,
    page
) {
    if (!tracks.length) {
        return;
    }

    const heading = el(
        "div",
        "section-heading"
    );

    heading.append(
        el("h2", "", title),

        button(
            t("viewAll"),
            "text-button",

            () => {
                if (page === "recent") {
                    state.sort = "added";

                    state.direction = "desc";

                    $("sort-select").value = "added";

                    updateSortDirection();

                    showPage("library");

                    return;
                }

                showPage(page);
            }
        )
    );

    const grid = el(
        "div",
        "collection-grid home-grid"
    );

    for (const track of tracks.slice(0, 5)) {
        const card = createCard(
            track,

            track.title,

            track.artist || t("unknownArtist"),

            () => {
                return api.player.playQueue(
                    tracks.map(item => item.id),

                    track.id
                );
            }
        );

        card.addEventListener(
            "contextmenu",
            event => {
                event.preventDefault();

                showTrackMenu(
                    event.clientX,
                    event.clientY,
                    track
                );
            }
        );

        grid.append(card);
    }

    container.append(
        heading,
        grid
    );
}

function renderHome() {
    const container = $("home-page");

    const previousScroll = container.scrollTop;

    releaseArtwork(container);

    container.replaceChildren();

    const heading = el(
        "div",
        "home-heading"
    );

    const text = el("div");

    text.append(
        el("h1", "", greeting()),

        el(
            "p",
            "",
            `${t("welcome")} · ` +
            `${t("tracks")}: ${state.tracks.length}`
        )
    );

    heading.append(text);

    container.append(heading);

    const current = state.player.current_track;

    const featured =
        current ||
        tracksFromIds(state.recentlyAdded)[0] ||
        state.tracks[0];

    const hero = el(
        "div",
        "home-hero"
    );

    hero.append(
        createArtwork(
            featured,
            "hero-artwork",
            true
        )
    );

    const info = el(
        "div",
        "hero-info"
    );

    if (featured) {
        const label = current
            ? t("continueListening")
            : t("startListening");

        const action = current
            ? (
                state.player.playing
                    ? t("pause")
                    : t("resume")
            )
            : t("play");

        info.append(
            el("span", "eyebrow", label),

            el("h2", "", featured.title),

            el(
                "p",
                "",
                [
                    featured.artist ||
                        t("unknownArtist"),

                    featured.album,

                    featured.format
                ].filter(Boolean).join(" · ")
            ),

            button(
                action,
                "primary-button",

                () => current
                    ? api.player.toggle()
                    : api.player.play(featured.id)
            )
        );
    } else {
        info.append(
            el("h2", "", t("emptyTitle")),

            el("p", "", t("emptyDescription")),

            button(
                t("openFolder"),
                "primary-button",
                api.library.openFolder
            )
        );
    }

    hero.append(info);

    container.append(hero);

    appendHomeSection(
        container,

        t("recentlyPlayed"),

        tracksFromIds(state.history),

        "history"
    );

    appendHomeSection(
        container,

        t("recentlyAdded"),

        tracksFromIds(state.recentlyAdded),

        "recent"
    );

    const albums = getAlbums();

    if (albums.length) {
        const heading = el(
            "div",
            "section-heading"
        );

        heading.append(
            el("h2", "", t("albums")),

            button(
                t("viewAll"),

                "text-button",

                () => showPage("albums")
            )
        );

        const grid = el(
            "div",
            "collection-grid home-grid"
        );

        for (const album of albums.slice(0, 5)) {
            grid.append(
                createCard(
                    album.tracks[0],

                    album.title,

                    album.subtitle,

                    () => {
                        showPage(
                            "album",
                            album.key
                        );
                    }
                )
            );
        }

        container.append(
            heading,
            grid
        );
    }

    container.scrollTop = previousScroll;
}

/* ======================================
   Albums, artists and playlists
====================================== */

function renderGrid() {
    const grid = $("collection-grid");

    releaseArtwork(grid);

    grid.replaceChildren();

    $("grid-title").textContent = t(state.page);

    $("grid-create-playlist").hidden =
        state.page !== "playlists";

    const query = normalizeText(
        state.search.trim()
    );

    let groups = [];

    if (state.page === "albums") {
        groups = getAlbums().map(album => ({
            title: album.title,

            subtitle: album.subtitle,

            track: album.tracks[0],

            kind: "album",

            detail: album.key
        }));
    }

    if (state.page === "artists") {
        groups = getArtists().map(artist => ({
            title: artist.title,

            subtitle:
                `${t("tracks")}: ${artist.tracks.length}`,

            track: artist.tracks[0],

            kind: "artist",

            detail: artist.key
        }));
    }

    if (state.page === "playlists") {
        groups = state.playlists.map(playlist => {
            const tracks = tracksFromIds(
                playlist.tracks
            );

            return {
                title: playlist.name,

                subtitle:
                    `${t("tracks")}: ${tracks.length}`,

                track: tracks[0],

                kind: "playlist",

                detail: playlist.id
            };
        });
    }

    groups = groups.filter(group => {
        return normalizeText(
            `${group.title} ${group.subtitle}`
        ).includes(query);
    });

    if (!groups.length) {
        const message =
            state.page === "playlists" && !query
                ? t("emptyPlaylists")
                : t("noResults");

        grid.append(
            el("p", "grid-empty", message)
        );

        return;
    }

    for (const group of groups) {
        const card = createCard(
            group.track,

            group.title,

            group.subtitle,

            () => showPage(
                group.kind,
                group.detail
            ),

            group.kind
        );

        if (group.kind === "playlist") {
            card.addEventListener(
                "contextmenu",
                event => {
                    event.preventDefault();

                    const playlist = state.playlists
                        .find(item => {
                            return item.id === group.detail;
                        });

                    if (playlist) {
                        showPlaylistMenu(
                            event.clientX,
                            event.clientY,
                            playlist
                        );
                    }
                }
            );
        }

        grid.append(card);
    }
}

/* ======================================
   Collection filtering
====================================== */

function getCollectionTracks() {
    switch (state.page) {
        case "favorites":
            return state.tracks.filter(track => {
                return state.favorites.has(track.id);
            });

        case "queue":
            return tracksFromIds(
                state.queue.tracks
            );

        case "history":
            return tracksFromIds(
                state.history
            );

        case "playlist":
            return tracksFromIds(
                currentPlaylist()?.tracks || []
            );

        case "album":
            return state.tracks.filter(track => {
                return albumKey(track) === state.detail;
            });

        case "artist":
            return state.tracks.filter(track => {
                return (track.artist || "") === state.detail;
            });

        default:
            return state.tracks;
    }
}

function collectionTitle() {
    if (state.page === "playlist") {
        return currentPlaylist()?.name
            || t("playlists");
    }

    if (state.page === "album") {
        const track = getCollectionTracks()[0];

        return track?.album || t("unknownAlbum");
    }

    if (state.page === "artist") {
        return state.detail || t("unknownArtist");
    }

    return t(state.page);
}

function preserveCollectionOrder() {
    return [
        "queue",
        "history",
        "playlist"
    ].includes(state.page);
}

function getFilteredTracks() {
    let tracks = getCollectionTracks();

    const query = normalizeText(
        state.search.trim()
    );

    if (query) {
        tracks = tracks.filter(track => {
            const content = normalizeText([
                track.title,

                track.artist,

                track.album,

                track.filename,

                track.format
            ].join(" "));

            return content.includes(query);
        });
    }

    if (
        state.format !== "all" &&
        !preserveCollectionOrder()
    ) {
        tracks = tracks.filter(track => {
            return track.format === state.format;
        });
    }

    if (preserveCollectionOrder()) {
        return tracks;
    }

    const direction =
        state.direction === "asc"
            ? 1
            : -1;

    return [...tracks].sort((a, b) => {
        let result = 0;

        if (state.sort === "duration") {
            result = a.duration - b.duration;
        } else if (state.sort === "added") {
            result =
                (state.addedRanks.get(b.id) ?? 0) -
                (state.addedRanks.get(a.id) ?? 0);
        } else {
            result = collator.compare(
                a[state.sort] || "",

                b[state.sort] || ""
            );
        }

        if (result === 0) {
            result = collator.compare(
                a.title,

                b.title
            );
        }

        if (result === 0) {
            result = a.id - b.id;
        }

        return result * direction;
    });
}

function updateFormatFilter() {
    const select = $("format-filter");

    const formats = [
        ...new Set(
            state.tracks
                .map(track => track.format)
                .filter(Boolean)
        )
    ].sort();

    select.replaceChildren();

    const all = el(
        "option",
        "",
        t("allFormats")
    );

    all.value = "all";

    select.append(all);

    for (const format of formats) {
        const option = el(
            "option",
            "",
            format
        );

        option.value = format;

        select.append(option);
    }

    if (
        state.format !== "all" &&
        !formats.includes(state.format)
    ) {
        state.format = "all";
    }

    select.value = state.format;
}

function updateSortDirection() {
    $("sort-direction").textContent =
        state.direction === "asc"
            ? "↑"
            : "↓";
}

/* ======================================
   Track rows
====================================== */

function updateFavorite(button, id) {
    const available =
        id !== undefined &&
        id !== null &&
        state.trackMap.has(id);

    const favorite =
        available &&
        state.favorites.has(id);

    button.disabled = !available;

    button.classList.toggle(
        "active",
        favorite
    );

    const symbol = favorite ? "♥" : "♡";

    if (button.textContent !== symbol) {
        button.textContent = symbol;
    }

    button.title = favorite
        ? t("removeFavorite")
        : t("addFavorite");

    button.setAttribute(
        "aria-label",
        button.title
    );

    button.setAttribute(
        "aria-pressed",
        String(favorite)
    );
}

function createTrackRow(track, index) {
    const row = el(
        "div",
        "track-row"
    );

    row.dataset.trackId = String(track.id);

    row.dataset.index = String(index + 1);

    row.tabIndex = 0;

    row.title = track.filename;

    const number = el(
        "span",
        "track-index",
        String(index + 1)
    );

    const main = el(
        "div",
        "track-main"
    );

    const details = el(
        "div",
        "track-information"
    );

    details.append(
        el(
            "span",
            "track-title",
            track.title
        ),

        el(
            "span",
            "track-artist",
            track.artist || t("unknownArtist")
        )
    );

    main.append(
        createArtwork(
            track,
            "track-artwork"
        ),

        details
    );

    const album = el(
        "span",
        "track-album",
        track.album || t("unknownAlbum")
    );

    const format = el(
        "div",
        "track-format"
    );

    format.append(
        el("strong", "", track.format)
    );

    if (track.bitrate > 0) {
        format.append(
            el(
                "small",
                "",
                `${track.bitrate} kbps`
            )
        );
    }

    const favorite = el(
        "button",
        "icon-button favorite-button"
    );

    favorite.type = "button";

    favorite.dataset.favoriteId = String(track.id);

    updateFavorite(favorite, track.id);

    const duration = el(
        "span",

        "track-duration",

        track.duration > 0
            ? formatTime(track.duration)
            : "—"
    );

    row.append(
        number,

        main,

        album,

        format,

        favorite,

        duration
    );

    return row;
}

function updateSummary() {
    const total = visibleTracks.reduce(
        (sum, track) => {
            return sum + (track.duration || 0);
        },

        0
    );

    const hours = Math.floor(total / 3600);

    const minutes = Math.floor(
        (total % 3600) / 60
    );

    let summary =
        `${t("tracks")}: ${visibleTracks.length} · ` +
        `${hours} ${t("hours")} ` +
        `${minutes} ${t("minutes")}`;

    if (
        state.page === "queue" &&
        state.queue.current_index !== null
    ) {
        summary +=
            ` · ${state.queue.current_index + 1}` +
            `/${state.queue.tracks.length}`;
    }

    $("library-summary").textContent = summary;
}

function highlightCurrentTrack() {
    const id =
        state.player.current_track?.id ?? null;

    const playing = state.player.playing;

    if (
        id === highlightedId &&
        playing === highlightedPlaying
    ) {
        return;
    }

    const previous = document.querySelector(
        ".track-row.current"
    );

    if (previous) {
        previous.classList.remove("current");

        previous.querySelector(
            ".track-index"
        ).textContent = previous.dataset.index;
    }

    if (id !== null) {
        const current = document.querySelector(
            `.track-row[data-track-id="${id}"]`
        );

        if (current) {
            current.classList.add("current");

            current.querySelector(
                ".track-index"
            ).textContent =
                playing ? "♫" : "Ⅱ";
        }
    }

    highlightedId = id;

    highlightedPlaying = playing;
}

function renderLibrary() {
    const list = $("track-list");

    const scroll = list.scrollTop;

    releaseArtwork(list);

    visibleTracks = getFilteredTracks();

    const fragment =
        document.createDocumentFragment();

    visibleTracks.forEach((track, index) => {
        fragment.append(
            createTrackRow(track, index)
        );
    });

    list.replaceChildren(fragment);

    list.scrollTop = scroll;

    $("collection-title").textContent =
        collectionTitle();

    $("collection-menu").hidden =
        state.page !== "playlist";

    $("collection-toolbar").hidden =
        preserveCollectionOrder();

    $("clear-filters").hidden =
        !state.search &&
        state.format === "all";

    const empty = visibleTracks.length === 0;

    $("empty-state").hidden = !empty;

    $("track-header").hidden = empty;

    $("track-list").hidden = empty;

    $("play-all").disabled = empty;

    $("empty-open-folder").hidden =
        state.page !== "library" ||
        state.tracks.length > 0;

    let title = t("noResults");

    let description = "";

    if (!state.search && state.format === "all") {
        if (state.page === "favorites") {
            title = t("emptyFavorites");

            description = t(
                "emptyFavoritesDescription"
            );
        }

        if (state.page === "playlist") {
            title = t("emptyPlaylist");

            description = t(
                "emptyPlaylistDescription"
            );
        }

        if (state.page === "history") {
            title = t("emptyHistory");
        }

        if (state.page === "queue") {
            title = t("emptyQueue");
        }

        if (
            state.page === "library" &&
            !state.tracks.length
        ) {
            title = t("emptyTitle");

            description = t("emptyDescription");
        }
    }

    $("empty-title").textContent = title;

    $("empty-description").textContent =
        description;

    updateSummary();

    highlightedId = null;

    highlightedPlaying = null;

    highlightCurrentTrack();
}

function playVisibleTrack(id) {
    if (state.page === "queue") {
        return api.player.playQueueTrack(id);
    }

    const ids = visibleTracks.map(track => {
        return track.id;
    });

    if (!ids.includes(id)) {
        return Promise.resolve();
    }

    const fullLibrary =
        state.page === "library" &&
        !state.search &&
        state.format === "all";

    return api.player.playQueue(
        ids,
        id,
        fullLibrary
    );
}

/* ======================================
   Modal dialogs
====================================== */

function showModal({
    title,

    description = "",

    value = "",

    input = false,

    confirm = t("save"),

    callback
}) {
    $("modal-title").textContent = title;

    $("modal-description").textContent =
        description;

    $("modal-description").hidden =
        !description;

    $("modal-input").hidden = !input;

    $("modal-input").required = input;

    $("modal-input").value = value;

    $("modal-input").placeholder = t(
        "playlistName"
    );

    $("modal-confirm").textContent = confirm;

    modalCallback = callback;

    $("modal").showModal();

    if (input) {
        $("modal-input").focus();

        $("modal-input").select();
    }
}

function createPlaylist() {
    showModal({
        title: t("createPlaylist"),

        input: true,

        confirm: t("create"),

        callback: name => {
            return api.playlists.create(name);
        }
    });
}

function renamePlaylist(playlist) {
    showModal({
        title: t("renamePlaylist"),

        value: playlist.name,

        input: true,

        callback: name => {
            return api.playlists.rename(
                playlist.id,
                name
            );
        }
    });
}

function deletePlaylist(playlist) {
    showModal({
        title: `${t("deletePlaylist")}: ${playlist.name}`,

        description: t("deletePlaylistConfirm"),

        confirm: t("delete"),

        callback: async () => {
            await api.playlists.delete(
                playlist.id
            );

            if (
                state.page === "playlist" &&
                Number(state.detail) === playlist.id
            ) {
                showPage("playlists");
            }
        }
    });
}

/* ======================================
   Context menu
====================================== */

function hideMenu() {
    $("context-menu").hidden = true;
}

function showMenu(x, y, items) {
    const menu = $("context-menu");

    menu.replaceChildren();

    for (const item of items) {
        if (!item) {
            menu.append(
                document.createElement("hr")
            );

            continue;
        }

        if (item.label) {
            menu.append(
                el(
                    "span",
                    "menu-label",
                    item.label
                )
            );

            continue;
        }

        const option = button(
            item.text,

            item.danger ? "danger" : "",

            () => {
                hideMenu();

                return item.action();
            }
        );

        menu.append(option);
    }

    menu.hidden = false;

    const width = menu.offsetWidth;

    const height = menu.offsetHeight;

    menu.style.left = `${
        Math.max(
            8,
            Math.min(
                x,
                window.innerWidth - width - 8
            )
        )
    }px`;

    menu.style.top = `${
        Math.max(
            8,
            Math.min(
                y,
                window.innerHeight - height - 8
            )
        )
    }px`;
}

function showPlaylistMenu(x, y, playlist) {
    showMenu(x, y, [
        {
            text: t("renamePlaylist"),

            action: () => {
                renamePlaylist(playlist);
            }
        },

        null,

        {
            text: t("deletePlaylist"),

            danger: true,

            action: () => {
                deletePlaylist(playlist);
            }
        }
    ]);
}

function showTrackMenu(x, y, track) {
    const favorite = state.favorites.has(
        track.id
    );

    const items = [
        {
            text: t("play"),

            action: () => {
                if (
                    !$("library-page").hidden &&
                    visibleTracks.some(item => {
                        return item.id === track.id;
                    })
                ) {
                    return playVisibleTrack(track.id);
                }

                return api.player.play(track.id);
            }
        },

        {
            text: favorite
                ? t("removeFavorite")
                : t("addFavorite"),

            action: () => {
                return api.favorites.toggle(track.id);
            }
        },

        null,

        {
            label: t("addToPlaylist")
        }
    ];

    for (const playlist of state.playlists) {
        items.push({
            text: playlist.name,

            action: () => {
                return api.playlists.add(
                    playlist.id,

                    track.id
                );
            }
        });
    }

    items.push({
        text: `+ ${t("createPlaylist")}`,

        action: createPlaylist
    });

    if (state.page === "playlist") {
        const playlistId = Number(state.detail);

        items.push({
            text: t("removeFromPlaylist"),

            danger: true,

            action: () => {
                return api.playlists.remove(
                    playlistId,

                    track.id
                );
            }
        });
    }

    items.push(
        null,

        {
            text: t("goToAlbum"),

            action: () => {
                showPage(
                    "album",

                    albumKey(track)
                );
            }
        },

        {
            text: t("goToArtist"),

            action: () => {
                showPage(
                    "artist",

                    track.artist || ""
                );
            }
        },

        null,

        {
            text: t("trackInformation"),

            action: () => {
                showModal({
                    title: track.title,

                    description: [
                        track.filename,

                        track.artist,

                        track.album,

                        track.format,

                        track.bitrate
                            ? `${track.bitrate} kbps`
                            : "",

                        formatTime(track.duration)
                    ].filter(Boolean).join(" · "),

                    confirm: "OK",

                    callback: () => {}
                });
            }
        }
    );

    showMenu(x, y, items);
}

/* ======================================
   Playback UI
====================================== */

function updatePlayer() {
    const player = state.player;

    const track = player.current_track;

    const title = track?.title ||
        t("nothingPlaying");

    const artist = track
        ? track.artist || t("unknownArtist")
        : "MyMusicVault";

    if ($("current-title").textContent !== title) {
        $("current-title").textContent = title;
    }

    if ($("current-artist").textContent !== artist) {
        $("current-artist").textContent = artist;
    }

    const artworkId = track?.id ?? null;

    if (artworkId !== currentArtworkId) {
        currentArtworkId = artworkId;

        setArtwork(
            $("current-cover"),

            track,

            true
        );
    }

    updateFavorite(
        $("current-favorite"),

        track?.id
    );

    setIcon(
        $("play-pause"),

        player.playing
            ? "pause"
            : "play"
    );

    setIcon(
        $("mute"),

        player.muted || player.volume === 0
            ? "muted"
            : "volume"
    );

    setIcon(
        $("repeat"),

        player.repeat === "one"
            ? "repeatOne"
            : "repeat"
    );

    $("shuffle").classList.toggle(
        "active",

        player.shuffle
    );

    $("repeat").classList.toggle(
        "active",

        player.repeat !== "off"
    );

    $("shuffle").title = player.shuffle
        ? t("shuffleOn")
        : t("shuffleOff");

    $("repeat").title = {
        off: t("repeatOff"),

        all: t("repeatAll"),

        one: t("repeatOne")
    }[player.repeat];

    const progress = $("progress");

    const duration = player.duration || 0;

    progress.disabled = duration <= 0;

    if (!state.seeking) {
        progress.max = String(
            Math.max(duration, 0.1)
        );

        progress.value = String(
            player.position
        );

        updateSlider(
            progress,

            player.position,

            duration
        );

        $("current-time").textContent =
            formatTime(player.position);
    }

    $("total-time").textContent =
        formatTime(duration);

    if (!state.changingVolume) {
        $("volume").value = String(
            player.volume
        );

        $("volume-value").textContent =
            `${Math.round(player.volume)}%`;

        updateSlider(
            $("volume"),

            player.volume,

            100
        );
    }

    highlightCurrentTrack();
}

/* ======================================
   Controls
====================================== */

function onClick(id, callback) {
    $(id).addEventListener("click", () => {
        run(callback);
    });
}

function initializeControls() {
    onClick("play-pause", api.player.toggle);

    onClick("next", api.player.next);

    onClick("previous", api.player.previous);

    onClick("shuffle", api.player.shuffle);

    onClick("repeat", api.player.repeat);

    onClick("mute", api.player.mute);

    onClick("back-button", goBack);

    onClick("open-folder", api.library.openFolder);

    onClick(
        "empty-open-folder",

        api.library.openFolder
    );

    onClick(
        "settings-open-folder",

        api.library.openFolder
    );

    onClick(
        "create-playlist",

        createPlaylist
    );

    onClick(
        "grid-create-playlist",

        createPlaylist
    );

    onClick("clear-history", () => {
        showModal({
            title: t("clearHistory"),

            description: t("clearHistoryConfirm"),

            confirm: t("delete"),

            callback: api.history.clear
        });
    });

    onClick("open-queue", () => {
        showPage(
            state.page === "queue"
                ? "library"
                : "queue"
        );
    });

    onClick("current-favorite", () => {
        const id = state.player.current_track?.id;

        if (id) {
            return api.favorites.toggle(id);
        }
    });

    onClick("refresh-library", () => {
        notify(t("refreshing"));

        return api.library.refresh();
    });

    onClick("play-all", () => {
        if (!visibleTracks.length) {
            return;
        }

        let track = visibleTracks[0];

        if (
            state.player.shuffle &&
            state.page !== "queue"
        ) {
            track = visibleTracks[
                Math.floor(
                    Math.random() * visibleTracks.length
                )
            ];
        }

        return playVisibleTrack(track.id);
    });

    onClick("collection-menu", () => {
        const playlist = currentPlaylist();

        if (!playlist) {
            return;
        }

        const rect = $("collection-menu")
            .getBoundingClientRect();

        showPlaylistMenu(
            rect.left,

            rect.bottom + 5,

            playlist
        );
    });

    const progress = $("progress");

    progress.addEventListener("input", () => {
        state.seeking = true;

        const position = Number(progress.value);

        $("current-time").textContent =
            formatTime(position);

        updateSlider(
            progress,

            position,

            Number(progress.max)
        );
    });

    progress.addEventListener("change", () => {
        state.seeking = false;

        run(() => {
            return api.player.seek(
                Number(progress.value)
            );
        });
    });

    progress.addEventListener(
        "pointercancel",

        () => {
            state.seeking = false;

            updatePlayer();
        }
    );

    const volume = $("volume");

    volume.addEventListener("input", () => {
        state.changingVolume = true;

        const value = Number(volume.value);

        $("volume-value").textContent =
            `${value}%`;

        updateSlider(
            volume,
            value,
            100
        );

        if (volumeFrame !== null) {
            return;
        }

        volumeFrame = requestAnimationFrame(() => {
            volumeFrame = null;

            run(() => {
                return api.player.volume(
                    Number(volume.value)
                );
            });
        });
    });

    volume.addEventListener("change", () => {
        state.changingVolume = false;

        run(() => {
            return api.player.volume(
                Number(volume.value)
            );
        });
    });

    volume.addEventListener(
        "pointercancel",

        () => {
            state.changingVolume = false;
        }
    );
}

/* ======================================
   Library events
====================================== */

function initializeLibrary() {
    const search = $("search-input");

    search.addEventListener(
        "input",

        debounce(() => {
            if (state.page === "home") {
                showPage(
                    "library",

                    null,

                    false
                );
            }

            state.search = search.value;

            $("track-list").scrollTop = 0;

            renderPage();
        }, 120)
    );

    $("track-list").addEventListener(
        "click",

        event => {
            const favorite = event.target.closest(
                "[data-favorite-id]"
            );

            if (favorite) {
                const id = Number(
                    favorite.dataset.favoriteId
                );

                run(() => api.favorites.toggle(id));

                return;
            }

            const row = event.target.closest(
                "[data-track-id]"
            );

            if (!row) {
                return;
            }

            const id = Number(
                row.dataset.trackId
            );

            run(() => playVisibleTrack(id));
        }
    );

    $("track-list").addEventListener(
        "contextmenu",

        event => {
            const row = event.target.closest(
                "[data-track-id]"
            );

            if (!row) {
                return;
            }

            event.preventDefault();

            const track = state.trackMap.get(
                Number(row.dataset.trackId)
            );

            if (track) {
                showTrackMenu(
                    event.clientX,

                    event.clientY,

                    track
                );
            }
        }
    );

    $("track-list").addEventListener(
        "keydown",

        event => {
            if (
                event.key !== "Enter" ||
                event.target.closest("button")
            ) {
                return;
            }

            const row = event.target.closest(
                "[data-track-id]"
            );

            if (row) {
                event.preventDefault();

                row.click();
            }
        }
    );

    $("format-filter").addEventListener(
        "change",

        event => {
            state.format = event.target.value;

            $("track-list").scrollTop = 0;

            renderLibrary();
        }
    );

    const sortSelect = $("sort-select");

    const allowedSorts = [
        ...sortSelect.options
    ].map(option => option.value);

    if (!allowedSorts.includes(state.sort)) {
        state.sort = "title";
    }

    sortSelect.value = state.sort;

    sortSelect.addEventListener(
        "change",

        event => {
            state.sort = event.target.value;

            localStorage.setItem(
                "mmv-sort",

                state.sort
            );

            $("track-list").scrollTop = 0;

            renderLibrary();
        }
    );

    updateSortDirection();

    onClick("sort-direction", () => {
        state.direction =
            state.direction === "asc"
                ? "desc"
                : "asc";

        localStorage.setItem(
            "mmv-direction",

            state.direction
        );

        updateSortDirection();

        renderLibrary();
    });

    onClick("clear-filters", () => {
        state.search = "";

        state.format = "all";

        search.value = "";

        $("format-filter").value = "all";

        renderLibrary();
    });

    document.querySelector(".sidebar")
        .addEventListener("click", event => {
            const page = event.target.closest(
                "[data-page]"
            );

            if (page) {
                showPage(page.dataset.page);

                return;
            }

            const playlist = event.target.closest(
                "[data-playlist]"
            );

            if (playlist) {
                showPage(
                    "playlist",

                    Number(
                        playlist.dataset.playlist
                    )
                );
            }
        });

    $("sidebar-playlists").addEventListener(
        "contextmenu",

        event => {
            const item = event.target.closest(
                "[data-playlist]"
            );

            if (!item) {
                return;
            }

            event.preventDefault();

            const playlist = state.playlists.find(
                playlist => {
                    return playlist.id === Number(
                        item.dataset.playlist
                    );
                }
            );

            if (playlist) {
                showPlaylistMenu(
                    event.clientX,

                    event.clientY,

                    playlist
                );
            }
        }
    );
}

/* ======================================
   Dialog and menu events
====================================== */

function initializeDialogs() {
    onClick("modal-cancel", () => {
        $("modal").close();
    });

    $("modal-form").addEventListener(
        "submit",

        event => {
            event.preventDefault();

            const value = $("modal-input")
                .value
                .trim();

            if (
                !$("modal-input").hidden &&
                !value
            ) {
                return;
            }

            const callback = modalCallback;

            $("modal").close();

            if (callback) {
                run(() => callback(value));
            }
        }
    );

    $("modal").addEventListener("close", () => {
        modalCallback = null;
    });

    document.addEventListener(
        "pointerdown",

        event => {
            if (!event.target.closest("#context-menu")) {
                hideMenu();
            }
        }
    );

    window.addEventListener(
        "resize",

        hideMenu
    );

    window.addEventListener(
        "blur",

        hideMenu
    );
}

/* ======================================
   Settings and window
====================================== */

function initializeWindow() {
    onClick(
        "window-minimize",

        () => api.window.minimize()
    );

    onClick(
        "window-maximize",

        () => api.window.toggleMaximize()
    );

    onClick(
        "window-close",

        () => api.window.close()
    );
}

function initializeSettings() {
    applyTheme(
        localStorage.getItem("mmv-theme")
            || "vault-dark"
    );

    state.language = setLanguage(
        localStorage.getItem("mmv-language")
            || "en"
    );

    $("language-select").value = state.language;

    $("theme-select").addEventListener(
        "change",

        event => {
            applyTheme(event.target.value);
        }
    );

    $("language-select").addEventListener(
        "change",

        event => {
            state.language = setLanguage(
                event.target.value
            );

            updateFormatFilter();

            renderNavigation();

            renderPage();

            updatePlayer();
        }
    );
}

/* ======================================
   Keyboard
====================================== */

function initializeKeyboard() {
    document.addEventListener(
        "keydown",

        event => {
            if ($("modal").open) {
                return;
            }

            const key = event.key.toLowerCase();

            if (event.ctrlKey && key === "f") {
                event.preventDefault();

                showPage("library");

                $("search-input").focus();

                return;
            }

            if (event.ctrlKey && key === ",") {
                event.preventDefault();

                showPage("settings");

                return;
            }

            if (key === "escape") {
                if (!$("context-menu").hidden) {
                    hideMenu();

                    return;
                }

                if (
                    document.activeElement ===
                    $("search-input")
                ) {
                    $("search-input").blur();

                    return;
                }

                goBack();

                return;
            }

            if (
                event.target.matches(
                    "input, select, textarea, [contenteditable]"
                )
            ) {
                return;
            }

            if (
                event.altKey ||
                event.metaKey
            ) {
                return;
            }

            if (event.ctrlKey) {
                switch (key) {
                    case "arrowright":
                        event.preventDefault();

                        run(api.player.next);

                        break;

                    case "arrowleft":
                        event.preventDefault();

                        run(api.player.previous);

                        break;

                    case "r":
                        event.preventDefault();

                        run(api.library.refresh);

                        break;

                    case "l":
                        event.preventDefault();

                        showPage("library");

                        break;

                    case "n":
                        event.preventDefault();

                        createPlaylist();

                        break;
                }

                return;
            }

            switch (key) {
                case " ":
                    event.preventDefault();

                    if (!event.repeat) {
                        run(api.player.toggle);
                    }

                    break;

                case "arrowright":
                    event.preventDefault();

                    run(() => {
                        return api.player.seek(
                            state.player.position + 5
                        );
                    });

                    break;

                case "arrowleft":
                    event.preventDefault();

                    run(() => {
                        return api.player.seek(
                            state.player.position - 5
                        );
                    });

                    break;

                case "arrowup":
                    event.preventDefault();

                    run(() => {
                        return api.player.volume(
                            state.player.volume + 5
                        );
                    });

                    break;

                case "arrowdown":
                    event.preventDefault();

                    run(() => {
                        return api.player.volume(
                            state.player.volume - 5
                        );
                    });

                    break;

                case "m":
                    if (!event.repeat) {
                        run(api.player.mute);
                    }

                    break;

                case "s":
                    if (!event.repeat) {
                        run(api.player.shuffle);
                    }

                    break;

                case "r":
                    if (!event.repeat) {
                        run(api.player.repeat);
                    }

                    break;

                case "q":
                    if (!event.repeat) {
                        showPage(
                            state.page === "queue"
                                ? "library"
                                : "queue"
                        );
                    }

                    break;

                case "l":
                    if (!event.repeat) {
                        const id =
                            state.player.current_track?.id;

                        if (id) {
                            run(() => {
                                return api.favorites.toggle(
                                    id
                                );
                            });
                        }
                    }

                    break;
            }
        }
    );
}

/* ======================================
   Rust event subscriptions
====================================== */

async function initializeEvents() {
    await api.events.player(player => {
        const previousTrack =
            state.player.current_track?.id;

        const previousPlaying =
            state.player.playing;

        state.player = player;

        updatePlayer();

        if (
            state.page === "home" &&
            (
                previousTrack !==
                    player.current_track?.id ||

                previousPlaying !== player.playing
            )
        ) {
            renderHome();
        }
    });

    await api.events.library(tracks => {
        libraryReady = true;

        state.tracks = tracks;

        state.trackMap = new Map(
            tracks.map(track => [
                track.id,

                track
            ])
        );

        invalidateArtwork();

        currentArtworkId = undefined;

        updateFormatFilter();

        renderNavigation();

        renderPage();

        updatePlayer();
    });

    await api.events.collection(collection => {
        const previousFavorites = state.favorites;

        const previousPlaylists = state.playlists;

        state.favorites = new Set(
            collection.favorites
        );

        state.playlists = collection.playlists;

        state.history = collection.history;

        state.recentlyAdded =
            collection.recently_added;

        state.addedRanks = new Map(
            state.recentlyAdded.map((id, index) => {
                return [id, index];
            })
        );

        const favoritesChanged =
            previousFavorites.size !==
                state.favorites.size ||

            [...state.favorites].some(id => {
                return !previousFavorites.has(id);
            });

        const playlistsChanged =
            JSON.stringify(previousPlaylists) !==
            JSON.stringify(state.playlists);

        if (
            state.page === "playlist" &&
            !currentPlaylist() &&
            libraryReady &&
            playlistsChanged
        ) {
            showPage("playlists");
        }

        if (
            favoritesChanged ||
            playlistsChanged
        ) {
            renderNavigation();
        }

        if (
            state.page === "home" ||

            state.page === "history" ||

            (
                favoritesChanged &&
                state.page === "favorites"
            ) ||

            (
                playlistsChanged &&
                [
                    "playlist",
                    "playlists"
                ].includes(state.page)
            ) ||

            (
                state.sort === "added" &&
                !$("library-page").hidden
            )
        ) {
            renderPage();
        } else if (favoritesChanged) {
            document.querySelectorAll(
                "[data-favorite-id]"
            ).forEach(element => {
                updateFavorite(
                    element,

                    Number(
                        element.dataset.favoriteId
                    )
                );
            });
        }

        updateFavorite(
            $("current-favorite"),

            state.player.current_track?.id
        );
    });

    await api.events.queue(queue => {
        const old = state.queue.tracks;

        const changed =
            old.length !== queue.tracks.length ||

            old.some((id, index) => {
                return id !== queue.tracks[index];
            });

        state.queue = queue;

        if (changed) {
            renderNavigation();
        }

        if (state.page === "queue") {
            if (changed) {
                renderLibrary();
            } else {
                updateSummary();
            }
        }
    });

    await api.events.error(error => {
        console.error(error);

        notify(error);
    });
}

/* ======================================
   Application startup
====================================== */

async function initialize() {
    initializeIcons();

    initializeSettings();

    initializeWindow();

    initializeControls();

    initializeLibrary();

    initializeDialogs();

    initializeKeyboard();

    renderNavigation();

    let previous = {
        page: "home",

        detail: null
    };

    const saved = localStorage.getItem(
        "mmv-page"
    );

    if (saved) {
        try {
            const parsed = JSON.parse(saved);

            if (
                parsed &&
                validPages.includes(parsed.page)
            ) {
                previous = parsed;
            }
        } catch {
            if (validPages.includes(saved)) {
                previous.page = saved;
            }
        }
    }

    showPage(
        previous.page,

        previous.detail
    );

    updatePlayer();

    await initializeEvents();

    $("music-directory").textContent =
        await api.library.directory();

    await api.player.sync();
}

initialize().catch(error => {
    console.error(error);

    notify(error);
});
