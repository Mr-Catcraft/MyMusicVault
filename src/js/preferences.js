const STORAGE_KEY = "mmv-sidebar-preferences";

const DEFAULT_VISIBILITY = Object.freeze({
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
    openFolder: true
});

const SIDEBAR_ITEMS = [
    {
        key: "home",
        selector: '[data-page="home"]'
    },
    {
        key: "library",
        selector: '[data-page="library"]'
    },
    {
        key: "albums",
        selector: '[data-page="albums"]'
    },
    {
        key: "artists",
        selector: '[data-page="artists"]'
    },
    {
        key: "favorites",
        selector: '[data-page="favorites"]'
    },
    {
        key: "queue",
        selector: '[data-page="queue"]'
    },
    {
        key: "history",
        selector: '[data-page="history"]'
    },
    {
        key: "playlists",
        selector: '[data-page="playlists"]'
    },
    {
        key: "playlistShortcuts",
        selector: "#sidebar-playlists"
    },
    {
        key: "createPlaylist",
        selector: "#create-playlist"
    },
    {
        key: "openFolder",
        selector: "#open-folder"
    }
];

const TRANSLATIONS = {
    en: {
        sidebar: "Sidebar",

        sidebarDescription:
            "Choose which items appear in the sidebar.",

        navigation: "Navigation",

        additional: "Additional elements",

        home: "Home",

        library: "Library",

        albums: "Albums",

        artists: "Artists",

        favorites: "Favorites",

        queue: "Queue",

        history: "History",

        playlists: "Playlists",

        playlistShortcuts: "Playlist shortcuts",

        createPlaylist: "Create playlist",

        openFolder: "Open music folder",

        restore: "Restore defaults",

        sidebarNote:
            "Hidden items remain available in your collection.",

        dropdown: "Select an option"
    },

    ru: {
        sidebar: "Боковая панель",

        sidebarDescription:
            "Выберите элементы, которые будут отображаться на боковой панели.",

        navigation: "Навигация",

        additional: "Дополнительные элементы",

        home: "Главная",

        library: "Медиатека",

        albums: "Альбомы",

        artists: "Исполнители",

        favorites: "Избранное",

        queue: "Очередь",

        history: "История",

        playlists: "Плейлисты",

        playlistShortcuts: "Список плейлистов",

        createPlaylist: "Создание плейлиста",

        openFolder: "Открыть папку с музыкой",

        restore: "Восстановить по умолчанию",

        sidebarNote:
            "Скрытые элементы остаются в вашей коллекции.",

        dropdown: "Выберите значение"
    }
};

let visibility = loadVisibility();

let activeDropdown = null;

let dropdownCounter = 0;

const enhancedSelects = new WeakMap();

function getLanguage() {
    const language =
        document.documentElement.lang ||
        localStorage.getItem("mmv-language") ||
        "en";

    return language
        .toLowerCase()
        .startsWith("ru")
        ? "ru"
        : "en";
}

function translate(key) {
    const language = getLanguage();

    return (
        TRANSLATIONS[language]?.[key] ??
        TRANSLATIONS.en[key] ??
        key
    );
}

function loadVisibility() {
    const result = {
        ...DEFAULT_VISIBILITY
    };

    try {
        const saved = JSON.parse(
            localStorage.getItem(
                STORAGE_KEY
            ) || "{}"
        );

        if (
            !saved ||
            typeof saved !== "object"
        ) {
            return result;
        }

        for (const key of Object.keys(result)) {
            if (
                typeof saved[key] === "boolean"
            ) {
                result[key] = saved[key];
            }
        }
    } catch (error) {
        console.warn(
            "Unable to load sidebar preferences:",
            error
        );
    }

    return result;
}

function saveVisibility() {
    try {
        localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(visibility)
        );
    } catch (error) {
        console.warn(
            "Unable to save sidebar preferences:",
            error
        );
    }
}

function loadStylesheet() {
    if (
        document.getElementById(
            "mmv-preferences-styles"
        )
    ) {
        return;
    }

    const stylesheet =
        document.createElement("link");

    stylesheet.id =
        "mmv-preferences-styles";

    stylesheet.rel = "stylesheet";

    stylesheet.href = new URL(
        "../css/preferences.css",
        import.meta.url
    ).href;

    document.head.appendChild(stylesheet);
}

function getSidebar() {
    return (
        document.querySelector(".sidebar") ||
        document
            .getElementById("main-navigation")
            ?.closest("aside") ||
        document.querySelector("aside")
    );
}

function applyVisibility() {
    const sidebar = getSidebar();

    if (!sidebar) {
        return;
    }

    for (const item of SIDEBAR_ITEMS) {
        const elements =
            sidebar.querySelectorAll(
                item.selector
            );

        for (const element of elements) {
            element.classList.toggle(
                "mmv-sidebar-hidden",
                !visibility[item.key]
            );
        }
    }

    const navigation =
        document.getElementById(
            "main-navigation"
        );

    if (navigation) {
        const links =
            navigation.querySelectorAll(
                "[data-page]"
            );

        const hasVisibleLink =
            Array.from(links).some(
                (link) =>
                    !link.classList.contains(
                        "mmv-sidebar-hidden"
                    )
            );

        navigation.classList.toggle(
            "mmv-navigation-empty",
            links.length > 0 &&
            !hasVisibleLink
        );
    }
}

function createTextElement(
    tag,
    className,
    translationKey
) {
    const element =
        document.createElement(tag);

    element.className = className;

    element.dataset.mmvTranslation =
        translationKey;

    element.textContent =
        translate(translationKey);

    return element;
}

function createSwitch(item) {
    const row =
        document.createElement("label");

    row.className =
        "mmv-preference-row";

    const title = createTextElement(
        "span",
        "mmv-preference-name",
        item.key
    );

    const control =
        document.createElement("span");

    control.className = "mmv-switch";

    const input =
        document.createElement("input");

    input.type = "checkbox";

    input.checked =
        visibility[item.key];

    input.dataset.sidebarPreference =
        item.key;

    input.setAttribute(
        "role",
        "switch"
    );

    input.addEventListener(
        "change",
        () => {
            visibility[item.key] =
                input.checked;

            saveVisibility();

            applyVisibility();
        }
    );

    const track =
        document.createElement("span");

    track.className =
        "mmv-switch-track";

    track.setAttribute(
        "aria-hidden",
        "true"
    );

    const thumb =
        document.createElement("span");

    thumb.className =
        "mmv-switch-thumb";

    track.appendChild(thumb);

    control.append(
        input,
        track
    );

    row.append(
        title,
        control
    );

    return row;
}

function createPreferenceGroup(
    titleKey,
    items
) {
    const group =
        document.createElement("div");

    group.className =
        "mmv-preference-group";

    const heading = createTextElement(
        "h3",
        "mmv-preference-group-title",
        titleKey
    );

    const list =
        document.createElement("div");

    list.className =
        "mmv-preference-list";

    for (const item of items) {
        list.appendChild(
            createSwitch(item)
        );
    }

    group.append(
        heading,
        list
    );

    return group;
}

function createSidebarSettings() {
    const settingsPage =
        document.getElementById(
            "settings-page"
        );

    if (!settingsPage) {
        return;
    }

    if (
        document.getElementById(
            "mmv-sidebar-settings"
        )
    ) {
        return;
    }

    const section =
        document.createElement("section");

    section.id =
        "mmv-sidebar-settings";

    section.className =
        "mmv-settings-section";

    const heading = createTextElement(
        "h2",
        "mmv-settings-title",
        "sidebar"
    );

    const description = createTextElement(
        "p",
        "mmv-settings-description",
        "sidebarDescription"
    );

    const navigation =
        createPreferenceGroup(
            "navigation",
            SIDEBAR_ITEMS.slice(0, 8)
        );

    const additional =
        createPreferenceGroup(
            "additional",
            SIDEBAR_ITEMS.slice(8)
        );

    const footer =
        document.createElement("div");

    footer.className =
        "mmv-preference-footer";

    const restoreButton =
        createTextElement(
            "button",
            "mmv-secondary-button",
            "restore"
        );

    restoreButton.type = "button";

    restoreButton.addEventListener(
        "click",
        restoreDefaults
    );

    const note = createTextElement(
        "p",
        "mmv-preference-note",
        "sidebarNote"
    );

    footer.append(
        restoreButton,
        note
    );

    section.append(
        heading,
        description,
        navigation,
        additional,
        footer
    );

    const content =
        settingsPage.querySelector(
            ".settings-content"
        ) ||
        settingsPage.querySelector(
            ".settings-container"
        ) ||
        settingsPage;

    content.appendChild(section);
}

function restoreDefaults() {
    visibility = {
        ...DEFAULT_VISIBILITY
    };

    saveVisibility();

    applyVisibility();

    const inputs =
        document.querySelectorAll(
            "[data-sidebar-preference]"
        );

    for (const input of inputs) {
        const key =
            input.dataset.sidebarPreference;

        input.checked =
            visibility[key] ?? true;
    }
}

function updateTranslations() {
    const elements =
        document.querySelectorAll(
            "[data-mmv-translation]"
        );

    for (const element of elements) {
        element.textContent = translate(
            element.dataset.mmvTranslation
        );
    }

    refreshSelects();
}

function observeSidebar() {
    const sidebar = getSidebar();

    if (!sidebar) {
        return;
    }

    const observer =
        new MutationObserver(() => {
            applyVisibility();
        });

    observer.observe(sidebar, {
        childList: true,
        subtree: true
    });
}

function observeLanguage() {
    const observer =
        new MutationObserver(() => {
            updateTranslations();
        });

    observer.observe(
        document.documentElement,
        {
            attributes: true,
            attributeFilter: ["lang"]
        }
    );
}

function createChevron() {
    const namespace =
        "http://www.w3.org/2000/svg";

    const svg =
        document.createElementNS(
            namespace,
            "svg"
        );

    svg.setAttribute(
        "viewBox",
        "0 0 24 24"
    );

    svg.setAttribute(
        "width",
        "16"
    );

    svg.setAttribute(
        "height",
        "16"
    );

    svg.setAttribute(
        "fill",
        "none"
    );

    svg.setAttribute(
        "stroke",
        "currentColor"
    );

    svg.setAttribute(
        "stroke-width",
        "2"
    );

    svg.setAttribute(
        "stroke-linecap",
        "round"
    );

    svg.setAttribute(
        "stroke-linejoin",
        "round"
    );

    svg.setAttribute(
        "aria-hidden",
        "true"
    );

    const path =
        document.createElementNS(
            namespace,
            "path"
        );

    path.setAttribute(
        "d",
        "m6 9 6 6 6-6"
    );

    svg.appendChild(path);

    return svg;
}

function closeDropdown(
    restoreFocus = false
) {
    if (!activeDropdown) {
        return;
    }

    const {
        menu,
        button
    } = activeDropdown;

    activeDropdown = null;

    menu.remove();

    button.setAttribute(
        "aria-expanded",
        "false"
    );

    button.removeAttribute(
        "aria-controls"
    );

    button.classList.remove(
        "mmv-select-open"
    );

    if (
        restoreFocus &&
        button.isConnected
    ) {
        button.focus();
    }
}

function positionDropdown(
    button,
    menu
) {
    const rect =
        button.getBoundingClientRect();

    const margin = 12;

    const gap = 7;

    const availableWidth =
        window.innerWidth - margin * 2;

    const width = Math.min(
        Math.max(
            rect.width,
            180
        ),
        availableWidth
    );

    const left = Math.max(
        margin,
        Math.min(
            rect.left,
            window.innerWidth -
            width -
            margin
        )
    );

    menu.style.width = `${width}px`;

    menu.style.left = `${left}px`;

    const spaceBelow =
        window.innerHeight -
        rect.bottom -
        margin -
        gap;

    const spaceAbove =
        rect.top -
        margin -
        gap;

    const desiredHeight = Math.min(
        menu.scrollHeight + 2,
        320
    );

    const openAbove =
        desiredHeight > spaceBelow &&
        spaceAbove > spaceBelow;

    const availableHeight = openAbove
        ? spaceAbove
        : spaceBelow;

    const height = Math.max(
        40,
        Math.min(
            320,
            availableHeight
        )
    );

    menu.style.maxHeight =
        `${height}px`;

    if (openAbove) {
        menu.style.bottom =
            `${
                window.innerHeight -
                rect.top +
                gap
            }px`;

        menu.style.top = "auto";

        menu.classList.add(
            "mmv-dropdown-above"
        );
    } else {
        menu.style.top =
            `${rect.bottom + gap}px`;

        menu.style.bottom = "auto";
    }
}

function selectOption(
    select,
    option
) {
    if (
        option.disabled ||
        select.disabled
    ) {
        return;
    }

    const changed =
        select.selectedIndex !==
        option.index;

    select.selectedIndex =
        option.index;

    closeDropdown(true);

    if (changed) {
        select.dispatchEvent(
            new Event("input", {
                bubbles: true
            })
        );

        select.dispatchEvent(
            new Event("change", {
                bubbles: true
            })
        );
    }

    updateSelect(select);
}

function focusDropdownOption(index) {
    if (!activeDropdown) {
        return;
    }

    const options =
        activeDropdown.options;

    if (options.length === 0) {
        return;
    }

    const next =
        (
            index +
            options.length
        ) % options.length;

    activeDropdown.focusedIndex =
        next;

    for (
        let position = 0;
        position < options.length;
        position += 1
    ) {
        options[position].classList.toggle(
            "mmv-option-focused",
            position === next
        );
    }

    options[next].focus({
        preventScroll: true
    });

    options[next].scrollIntoView({
        block: "nearest"
    });
}

function openDropdown(
    select,
    button
) {
    if (select.disabled) {
        return;
    }

    if (
        activeDropdown?.button === button
    ) {
        closeDropdown(true);

        return;
    }

    closeDropdown();

    const menu =
        document.createElement("div");

    menu.id =
        `mmv-dropdown-${++dropdownCounter}`;

    menu.className =
        "mmv-dropdown-menu";

    menu.setAttribute(
        "role",
        "listbox"
    );

    menu.setAttribute(
        "aria-label",
        button.getAttribute(
            "aria-label"
        ) || translate("dropdown")
    );

    const enabledOptions = [];

    let selectedIndex = 0;

    for (const option of select.options) {
        if (option.hidden) {
            continue;
        }

        const item =
            document.createElement(
                "button"
            );

        item.type = "button";

        item.className =
            "mmv-dropdown-option";

        item.tabIndex = -1;

        item.setAttribute(
            "role",
            "option"
        );

        item.setAttribute(
            "aria-selected",
            String(option.selected)
        );

        const label =
            document.createElement(
                "span"
            );

        label.className =
            "mmv-option-label";

        label.textContent =
            option.label ||
            option.textContent;

        const checkmark =
            document.createElement(
                "span"
            );

        checkmark.className =
            "mmv-option-check";

        checkmark.textContent =
            option.selected ? "✓" : "";

        checkmark.setAttribute(
            "aria-hidden",
            "true"
        );

        item.append(
            label,
            checkmark
        );

        item.disabled =
            option.disabled ||
            option.closest("optgroup")
                ?.disabled === true;

        if (!item.disabled) {
            if (option.selected) {
                selectedIndex =
                    enabledOptions.length;
            }

            enabledOptions.push(item);
        }

        item.addEventListener(
            "click",
            (event) => {
                event.stopPropagation();

                selectOption(
                    select,
                    option
                );
            }
        );

        menu.appendChild(item);
    }

    if (enabledOptions.length === 0) {
        return;
    }

    document.body.appendChild(menu);

    button.setAttribute(
        "aria-expanded",
        "true"
    );

    button.setAttribute(
        "aria-controls",
        menu.id
    );

    button.classList.add(
        "mmv-select-open"
    );

    activeDropdown = {
        select,
        button,
        menu,
        options: enabledOptions,
        focusedIndex: selectedIndex
    };

    positionDropdown(
        button,
        menu
    );

    focusDropdownOption(
        selectedIndex
    );
}

function updateSelect(select) {
    const enhanced =
        enhancedSelects.get(select);

    if (!enhanced) {
        return;
    }

    const {
        button,
        label,
        wrapper
    } = enhanced;

    const selected =
        select.selectedOptions[0];

    const text =
        selected?.label ||
        selected?.textContent ||
        translate("dropdown");

    label.textContent = text;

    button.disabled =
        select.disabled;

    button.title = text;

    const associatedLabel =
        select.labels?.[0]
            ?.textContent
            ?.trim();

    const accessibleLabel =
        select.getAttribute(
            "aria-label"
        ) ||
        associatedLabel ||
        select.title ||
        "";

    button.setAttribute(
        "aria-label",
        accessibleLabel
            ? `${accessibleLabel}: ${text}`
            : text
    );

    wrapper.hidden =
        select.hidden ||
        select.classList.contains(
            "hidden"
        );

    if (
        activeDropdown?.select === select &&
        select.disabled
    ) {
        closeDropdown();
    }
}

function enhanceSelect(select) {
    if (
        enhancedSelects.has(select) ||
        select.multiple ||
        select.size > 1
    ) {
        return;
    }

    const wrapper =
        document.createElement("div");

    wrapper.className =
        "mmv-select-wrapper";

    wrapper.dataset.select =
        select.id;

    const button =
        document.createElement("button");

    button.type = "button";

    button.className =
        "mmv-select-button";

    button.setAttribute(
        "aria-haspopup",
        "listbox"
    );

    button.setAttribute(
        "aria-expanded",
        "false"
    );

    const label =
        document.createElement("span");

    label.className =
        "mmv-select-label";

    const chevron =
        createChevron();

    button.append(
        label,
        chevron
    );

    select.insertAdjacentElement(
        "afterend",
        wrapper
    );

    wrapper.appendChild(button);

    select.classList.add(
        "mmv-native-select"
    );

    select.tabIndex = -1;

    select.setAttribute(
        "aria-hidden",
        "true"
    );

    enhancedSelects.set(
        select,
        {
            wrapper,
            button,
            label
        }
    );

    button.addEventListener(
        "click",
        (event) => {
            event.preventDefault();

            event.stopPropagation();

            openDropdown(
                select,
                button
            );
        }
    );

    button.addEventListener(
        "keydown",
        (event) => {
            if (
                event.key === "ArrowDown" ||
                event.key === "ArrowUp" ||
                event.key === "Enter" ||
                event.key === " "
            ) {
                event.preventDefault();

                event.stopPropagation();

                openDropdown(
                    select,
                    button
                );
            }
        }
    );

    select.addEventListener(
        "change",
        () => {
            updateSelect(select);
        }
    );

    const observer =
        new MutationObserver(() => {
            updateSelect(select);

            if (
                activeDropdown?.select ===
                select
            ) {
                closeDropdown();
            }
        });

    observer.observe(select, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: [
            "disabled",
            "selected",
            "hidden",
            "class",
            "label"
        ]
    });

    updateSelect(select);
}

function refreshSelects() {
    const selectors = [
        "#theme-select",
        "#language-select",
        "#format-filter",
        "#sort-select"
    ];

    for (const selector of selectors) {
        const select =
            document.querySelector(
                selector
            );

        if (
            !(select instanceof
                HTMLSelectElement)
        ) {
            continue;
        }

        enhanceSelect(select);

        updateSelect(select);
    }
}

function handleDropdownKeyboard(event) {
    if (!activeDropdown) {
        return;
    }

    const {
        focusedIndex,
        options
    } = activeDropdown;

    if (event.key === "Tab") {
        closeDropdown(true);

        return;
    }

    event.stopPropagation();

    switch (event.key) {
        case "Escape":
            event.preventDefault();

            closeDropdown(true);

            break;

        case "ArrowDown":
            event.preventDefault();

            focusDropdownOption(
                focusedIndex + 1
            );

            break;

        case "ArrowUp":
            event.preventDefault();

            focusDropdownOption(
                focusedIndex - 1
            );

            break;

        case "Home":
            event.preventDefault();

            focusDropdownOption(0);

            break;

        case "End":
            event.preventDefault();

            focusDropdownOption(
                options.length - 1
            );

            break;

        case "Enter":
        case " ":
            event.preventDefault();

            options[focusedIndex]?.click();

            break;

        default:
            if (
                event.key.length === 1 &&
                !event.ctrlKey &&
                !event.altKey &&
                !event.metaKey
            ) {
                const character =
                    event.key.toLocaleLowerCase();

                const match =
                    options.findIndex(
                        (option) =>
                            option.textContent
                                .trim()
                                .toLocaleLowerCase()
                                .startsWith(
                                    character
                                )
                    );

                if (match >= 0) {
                    event.preventDefault();

                    focusDropdownOption(match);
                }
            }
    }
}

function initializeDropdownEvents() {
    document.addEventListener(
        "pointerdown",
        (event) => {
            if (!activeDropdown) {
                return;
            }

            if (
                activeDropdown.menu.contains(
                    event.target
                ) ||
                activeDropdown.button.contains(
                    event.target
                )
            ) {
                return;
            }

            closeDropdown();
        },
        true
    );

    window.addEventListener(
        "keydown",
        handleDropdownKeyboard,
        true
    );

    window.addEventListener(
        "resize",
        () => closeDropdown()
    );

    window.addEventListener(
        "blur",
        () => closeDropdown()
    );

    document.addEventListener(
        "scroll",
        (event) => {
            if (!activeDropdown) {
                return;
            }

            if (
                event.target instanceof Node &&
                activeDropdown.menu.contains(
                    event.target
                )
            ) {
                return;
            }

            closeDropdown();
        },
        true
    );

    // Refresh select labels after existing application
    // handlers update sorting, filters or language.

    document.addEventListener(
        "click",
        () => {
            requestAnimationFrame(
                refreshSelects
            );
        }
    );

    document.addEventListener(
        "change",
        () => {
            queueMicrotask(
                refreshSelects
            );
        }
    );
}

function initializePreferences() {
    loadStylesheet();

    createSidebarSettings();

    applyVisibility();

    observeSidebar();

    observeLanguage();

    refreshSelects();

    initializeDropdownEvents();

    updateTranslations();

    requestAnimationFrame(() => {
        applyVisibility();

        refreshSelects();

        updateTranslations();
    });
}

if (
    document.readyState === "loading"
) {
    document.addEventListener(
        "DOMContentLoaded",
        initializePreferences,
        {
            once: true
        }
    );
} else {
    initializePreferences();
}
