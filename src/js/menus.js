import { el } from "./utils.js";
import { icon } from "./icons.js";
import { t } from "./i18n.js";

const $ = (id) => document.getElementById(id);

let toastTimer = null;

export function toast(message, isError = false) {
  const node = $("toast");
  node.textContent = String(message);
  node.classList.toggle("error", Boolean(isError));
  node.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    node.hidden = true;
  }, 3200);
}

export function showContextMenu(items, position) {
  const menu = $("context-menu");
  menu.replaceChildren();

  for (const item of items) {
    if (item === "separator") {
      menu.appendChild(el("div", { class: "separator" }));
      continue;
    }
    if (item.heading) {
      menu.appendChild(el("div", { class: "menu-heading", text: item.heading }));
      continue;
    }
    const button = el("button", { attrs: { type: "button" } });
    if (item.icon) button.insertAdjacentHTML("beforeend", icon(item.icon));
    button.appendChild(el("span", { text: item.label }));
    if (item.danger) button.classList.add("danger");
    button.addEventListener("click", () => {
      hideContextMenu();
      item.onClick?.();
    });
    menu.appendChild(button);
  }

  menu.hidden = false;
  const rect = menu.getBoundingClientRect();
  const x = Math.max(8, Math.min(position?.x ?? 0, window.innerWidth - rect.width - 8));
  const y = Math.max(8, Math.min(position?.y ?? 0, window.innerHeight - rect.height - 8));
  menu.style.left = `${x}px`;
  menu.style.top = `${y}px`;
}

export function hideContextMenu() {
  $("context-menu").hidden = true;
}

let modalContext = null;

function modalEls() {
  return {
    dialog: $("modal"),
    form: $("modal-form"),
    title: $("modal-title"),
    desc: $("modal-description"),
    input: $("modal-input"),
    extra: $("modal-extra"),
    cancel: $("modal-cancel"),
    confirm: $("modal-confirm"),
  };
}

function openModal(config) {
  return new Promise((resolve) => {
    modalContext = { resolve, kind: config.kind };
    const { dialog, title, desc, input, extra, cancel, confirm } = modalEls();

    title.textContent = config.title || "";
    desc.textContent = config.description || "";
    desc.hidden = !config.description;
    input.hidden = true;
    extra.hidden = true;
    extra.replaceChildren();
    confirm.hidden = false;
    cancel.hidden = Boolean(config.hideCancel);

    confirm.textContent = config.confirmLabel || t("common.confirm");
    cancel.textContent = config.cancelLabel || t("common.cancel");
    confirm.classList.toggle("danger", Boolean(config.danger));
    confirm.classList.toggle("primary", !config.danger);

    if (config.kind === "prompt") {
      input.hidden = false;
      input.value = config.value || "";
      input.placeholder = config.placeholder || "";
    }

    if (config.kind === "choose") {
      extra.hidden = false;
      for (const choice of config.choices || []) {
        const button = el("button", { class: "modal-choice", attrs: { type: "button" } });
        button.appendChild(el("strong", { text: choice.label }));
        if (choice.sub) button.appendChild(el("span", { text: choice.sub }));
        button.addEventListener("click", () => finishModal(choice.value ?? choice.label));
        extra.appendChild(button);
      }
      confirm.hidden = true;
    }

    dialog.showModal();
    if (config.kind === "prompt") {
      input.focus();
      input.select();
    } else if (!confirm.hidden) {
      confirm.focus();
    }
  });
}

function finishModal(value) {
  const context = modalContext;
  modalContext = null;
  const { dialog } = modalEls();
  if (dialog.open) dialog.close();
  context?.resolve(value);
}

export function promptModal(options) {
  return openModal({ kind: "prompt", ...options });
}

export function confirmModal(options) {
  return openModal({ kind: "confirm", ...options });
}

export function messageModal(options) {
  return openModal({ kind: "message", hideCancel: true, confirmLabel: t("common.ok"), ...options });
}

export function chooseModal(options) {
  return openModal({ kind: "choose", ...options });
}

let openDropdown = null;

export function createDropdown({ options, value, onChange, ariaLabel }) {
  const wrapper = el("div", { class: "dropdown" });
  const button = el("button", {
    class: "dropdown-button",
    attrs: { type: "button", "aria-haspopup": "listbox", "aria-expanded": "false" },
  });
  if (ariaLabel) button.setAttribute("aria-label", ariaLabel);

  const label = el("span", { class: "dropdown-label" });
  const caret = el("span", { class: "dropdown-caret", html: icon("chevronDown") });
  button.append(label, caret);

  let current = value;
  const optionMap = new Map(options.map((option) => [option.value, option]));

  const refreshLabel = () => {
    label.textContent = optionMap.get(current)?.label ?? "";
  };
  refreshLabel();

  let menu = null;

  const close = () => {
    if (openDropdown?.button === button) {
      menu?.remove();
      openDropdown = null;
      button.classList.remove("open");
      button.setAttribute("aria-expanded", "false");
    }
  };

  const open = () => {
    if (openDropdown?.button === button) {
      close();
      return;
    }
    closeDropdown();

    menu = el("div", { class: "dropdown-menu", attrs: { role: "listbox" } });
    for (const option of options) {
      const item = el("button", {
        class: "dropdown-option",
        attrs: { type: "button", role: "option" },
      });
      item.append(
        el("span", { text: option.label }),
        el("span", { class: "check", text: option.value === current ? "✓" : "" }),
      );
      item.setAttribute("aria-selected", String(option.value === current));
      item.addEventListener("click", () => {
        current = option.value;
        refreshLabel();
        close();
        onChange(option.value);
      });
      menu.appendChild(item);
    }

    document.body.appendChild(menu);
    const rect = button.getBoundingClientRect();
    menu.style.minWidth = `${Math.max(rect.width, 170)}px`;
    const menuRect = menu.getBoundingClientRect();
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - menuRect.width - 8));
    menu.style.left = `${left}px`;
    const below = rect.bottom + 6;
    if (below + menuRect.height > window.innerHeight - 8) {
      menu.style.top = `${Math.max(8, rect.top - menuRect.height - 6)}px`;
    } else {
      menu.style.top = `${below}px`;
    }

    button.classList.add("open");
    button.setAttribute("aria-expanded", "true");
    openDropdown = { button, menu, close };
  };

  button.addEventListener("click", (event) => {
    event.stopPropagation();
    open();
  });

  wrapper.appendChild(button);
  return { element: wrapper, close };
}

export function closeDropdown() {
  openDropdown?.close();
}

export function initMenus() {
  const { form, cancel, dialog } = modalEls();

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!modalContext) return;
    const { input } = modalEls();
    if (modalContext.kind === "prompt") {
      finishModal(input.value.trim());
    } else {
      finishModal(true);
    }
  });

  cancel.addEventListener("click", () => finishModal(null));

  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    finishModal(null);
  });

  dialog.addEventListener("close", () => {
    if (modalContext) {
      const context = modalContext;
      modalContext = null;
      context.resolve(null);
    }
  });

  document.addEventListener(
    "pointerdown",
    (event) => {
      const menu = $("context-menu");
      if (!menu.hidden && !menu.contains(event.target)) hideContextMenu();
    },
    true,
  );

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      hideContextMenu();
      closeDropdown();
    }
  });
  window.addEventListener("blur", () => {
    hideContextMenu();
    closeDropdown();
  });
}
