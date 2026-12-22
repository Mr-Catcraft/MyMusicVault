const ICONS = {
  vinyl: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.2"/><path d="M12 3a9 9 0 0 1 9 9M12 21a9 9 0 0 1-9-9" opacity=".45"/>',
  home: '<path d="m3 10.8 9-7.8 9 7.8"/><path d="M5 9.3V20a1 1 0 0 0 1 1h4.2v-6h3.6v6H18a1 1 0 0 0 1-1V9.3"/>',
  library: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.2"/><circle cx="12" cy="12" r=".7" fill="currentColor" stroke="none"/>',
  albums: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>',
  artists: '<rect x="9.2" y="3" width="5.6" height="10.5" rx="2.8"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0"/><path d="M12 17.5V21"/><path d="M9 21h6"/>',
  heart: '<path d="M12 20.2 4.9 13a4.5 4.5 0 0 1 0-6.4 4.5 4.5 0 0 1 6.4 0l.7.8.7-.8a4.5 4.5 0 0 1 6.4 0 4.5 4.5 0 0 1 0 6.4Z"/>',
  queue: '<path d="M4 6h16"/><path d="M4 12h9"/><path d="M4 18h9"/><path d="M16 13.5v7l5.5-3.5Z" fill="currentColor" stroke-linejoin="round"/>',
  history: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
  playlist: '<path d="M4 6h13"/><path d="M4 11h13"/><path d="M4 16h7"/><path d="M19 8v9.5"/><circle cx="16.8" cy="17.5" r="2.2"/>',
  sliders: '<path d="M3 8h10"/><path d="M17 8h4"/><circle cx="15" cy="8" r="2.2"/><path d="M3 16h4"/><path d="M11 16h10"/><circle cx="9" cy="16" r="2.2"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h5l2 2.5h7a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.9-3.9L4 8.5"/><path d="M4 4v4.5h4.5"/><path d="M4 13a8 8 0 0 0 14.9 3.9L20 15.5"/><path d="M20 20v-4.5h-4.5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20.5 20.5-4.1-4.1"/>',
  plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
  play: '<path d="M8 5.3v13.4L19 12Z" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>',
  pause: '<rect x="6.4" y="5" width="3.8" height="14" rx="1.4" fill="currentColor" stroke="none"/><rect x="13.8" y="5" width="3.8" height="14" rx="1.4" fill="currentColor" stroke="none"/>',
  prev: '<path d="M19 6.2v11.6L9.8 12Z" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M6.4 5.6v12.8" stroke-width="2.2"/>',
  next: '<path d="M5 6.2v11.6L14.2 12Z" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M17.6 5.6v12.8" stroke-width="2.2"/>',
  shuffle: '<path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="m15 15 6 6"/><path d="m4 4 5 5"/>',
  repeat: '<path d="m17 2.5 4 4-4 4"/><path d="M3 11.5v-1a4 4 0 0 1 4-4h14"/><path d="m7 21.5-4-4 4-4"/><path d="M21 12.5v1a4 4 0 0 1-4 4H3"/>',
  repeatOne: '<path d="m17 2.5 4 4-4 4"/><path d="M3 11.5v-1a4 4 0 0 1 4-4h14"/><path d="m7 21.5-4-4 4-4"/><path d="M21 12.5v1a4 4 0 0 1-4 4H3"/><path d="m11.4 10.6 1-.9v4.2"/>',
  volume: '<path d="M4 9.5v5h3.2l4.8 4V5.5l-4.8 4Z" fill="currentColor" stroke-linejoin="round"/><path d="M15.5 8.6a5 5 0 0 1 0 6.8"/><path d="M18.3 6a8.5 8.5 0 0 1 0 12"/>',
  mute: '<path d="M4 9.5v5h3.2l4.8 4V5.5l-4.8 4Z" fill="currentColor" stroke-linejoin="round"/><path d="m16 9.5 5 5"/><path d="m21 9.5-5 5"/>',
  more: '<circle cx="5.5" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.5" fill="currentColor" stroke="none"/>',
  edit: '<path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17Z"/><path d="m13.5 8.5 3 3"/>',
  trash: '<path d="M4 7h16"/><path d="M9.5 7V5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v2"/><path d="m6.5 7 1 13h9l1-13"/><path d="M10 11v5.5"/><path d="M14 11v5.5"/>',
  close: '<path d="m6 6 12 12"/><path d="m18 6-12 12"/>',
  minimize: '<path d="M5 12h14"/>',
  maximize: '<rect x="5.5" y="5.5" width="13" height="13" rx="1.6"/>',
  tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z"/><circle cx="7.5" cy="7.5" r="1.2" fill="currentColor" stroke="none"/>',
  music: '<path d="M9 18V5.5l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="15.5" r="2.5"/>',
  chevronDown: '<path d="m6 9.5 6 6 6-6"/>',
  arrowUp: '<path d="M12 19V5"/><path d="m6 11 6-6 6 6"/>',
  arrowDown: '<path d="M12 5v14"/><path d="m6 13 6 6 6-6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle cx="12" cy="7.6" r="1" fill="currentColor" stroke="none"/>',
};

export function icon(name) {
  const content = ICONS[name] || "";
  return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${content}</svg>`;
}

export function applyIcons(root = document) {
  for (const node of root.querySelectorAll("[data-icon]")) {
    const name = node.dataset.icon;
    if (!name || node.dataset.iconApplied === name) continue;
    node.innerHTML = icon(name);
    node.dataset.iconApplied = name;
  }
}
