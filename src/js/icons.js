const icons = {
    logo: `
        <path d="M3 6v12"/>
        <path d="M7.5 3v18"/>
        <path d="M12 7v10"/>
        <path d="M16.5 4v16"/>
        <path d="M21 8v8"/>
    `,

    library: `
        <path d="M4 4v16"/>
        <path d="M9 4v16"/>
        <path d="M14 4v16"/>
        <path d="m18 4 3 16"/>
    `,

    music: `
        <path d="M9 18V5l12-2v13"/>
        <ellipse cx="6" cy="18" rx="3" ry="3"/>
        <ellipse cx="18" cy="16" rx="3" ry="3"/>
    `,

    folder: `
        <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>
    `,

    search: `
        <circle cx="10.5" cy="10.5" r="6.5"/>
        <path d="m16 16 5 5"/>
    `,

    settings: `
        <path d="M4 6h16M4 12h16M4 18h16"/>
        <circle cx="8" cy="6" r="2" fill="var(--surface)"/>
        <circle cx="16" cy="12" r="2" fill="var(--surface)"/>
        <circle cx="10" cy="18" r="2" fill="var(--surface)"/>
    `,

    refresh: `
        <path d="M20 11a8 8 0 1 0-2 6"/>
        <path d="M20 4v7h-7"/>
    `,

    clock: `
        <circle cx="12" cy="12" r="9"/>
        <path d="M12 7v5l3 2"/>
    `,

    play: `
        <path
            d="M7 4v16l13-8Z"
            fill="currentColor"
            stroke="none"
        />
    `,

    pause: `
        <rect x="6" y="4" width="4" height="16"
            rx="1" fill="currentColor" stroke="none"/>
        <rect x="14" y="4" width="4" height="16"
            rx="1" fill="currentColor" stroke="none"/>
    `,

    next: `
        <path d="M5 5v14l11-7Z"
            fill="currentColor" stroke="none"/>
        <path d="M18 5v14"/>
    `,

    previous: `
        <path d="M19 5v14L8 12Z"
            fill="currentColor" stroke="none"/>
        <path d="M6 5v14"/>
    `,

    volume: `
        <path d="M4 9h4l5-4v14l-5-4H4Z"/>
        <path d="M16 8a6 6 0 0 1 0 8"/>
        <path d="M19 5a10 10 0 0 1 0 14"/>
    `,

    muted: `
        <path d="M4 9h4l5-4v14l-5-4H4Z"/>
        <path d="m17 9 5 6m0-6-5 6"/>
    `,

    shuffle: `
        <path d="M3 6h3c5 0 7 12 12 12h3"/>
        <path d="m18 15 3 3-3 3"/>
        <path d="M3 18h3c5 0 7-12 12-12h3"/>
        <path d="m18 3 3 3-3 3"/>
    `,

    repeat: `
        <path d="M4 11V9a4 4 0 0 1 4-4h12"/>
        <path d="m17 2 3 3-3 3"/>
        <path d="M20 13v2a4 4 0 0 1-4 4H4"/>
        <path d="m7 16-3 3 3 3"/>
    `,

    repeatOne: `
        <path d="M4 11V9a4 4 0 0 1 4-4h12"/>
        <path d="m17 2 3 3-3 3"/>
        <path d="M20 13v2a4 4 0 0 1-4 4H4"/>
        <path d="m7 16-3 3 3 3"/>
        <path d="m10 11 2-2v6"/>
    `,

    minimize: `
        <path d="M5 12h14"/>
    `,

    maximize: `
        <rect x="5" y="5" width="14" height="14" rx="1"/>
    `,

    close: `
        <path d="M5 5l14 14M19 5 5 19"/>
    `
};

export function icon(name) {
    const content = icons[name] ?? "";

    return `
        <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
        >
            ${content}
        </svg>
    `;
}

export function setIcon(element, name) {
    if (element.dataset.renderedIcon === name) {
        return;
    }

    element.innerHTML = icon(name);

    element.dataset.renderedIcon = name;
}

export function initializeIcons() {
    document.querySelectorAll("[data-icon]").forEach(element => {
        setIcon(element, element.dataset.icon);
    });
}
