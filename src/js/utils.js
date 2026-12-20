import "./preferences.js";

export function formatTime(seconds) {
    const value = Number(seconds);

    if (!Number.isFinite(value) || value < 0) {
        return "0:00";
    }

    const total = Math.floor(value);

    const hours = Math.floor(total / 3600);

    const minutes = Math.floor(
        (total % 3600) / 60
    );

    const remainingSeconds = total % 60;

    const formattedSeconds = String(
        remainingSeconds
    ).padStart(2, "0");

    if (hours > 0) {
        const formattedMinutes = String(
            minutes
        ).padStart(2, "0");

        return (
            `${hours}:` +
            `${formattedMinutes}:` +
            formattedSeconds
        );
    }

    return `${minutes}:${formattedSeconds}`;
}

export function updateSlider(
    slider,
    value,
    max = null
) {
    if (!slider) {
        return;
    }

    const minimum =
        Number(slider.min) || 0;

    const maximum = Number(
        max ?? slider.max ?? 100
    );

    const safeMaximum =
        Number.isFinite(maximum) &&
        maximum > minimum
            ? maximum
            : minimum + 1;

    const numericValue = Number(value);

    const safeValue = Number.isFinite(
        numericValue
    )
        ? Math.min(
            safeMaximum,
            Math.max(minimum, numericValue)
        )
        : minimum;

    slider.max = String(safeMaximum);

    slider.value = String(safeValue);

    const percentage =
        (
            (safeValue - minimum) /
            (safeMaximum - minimum)
        ) * 100;

    slider.style.setProperty(
        "--fill",
        `${percentage}%`
    );
}

export function debounce(
    callback,
    delay = 100
) {
    let timer = null;

    return function (...args) {
        const context = this;

        clearTimeout(timer);

        timer = setTimeout(() => {
            callback.apply(context, args);
        }, delay);
    };
}

export function createElement(
    tag,
    className = "",
    text = null
) {
    const element =
        document.createElement(tag);

    if (className) {
        element.className = className;
    }

    if (
        text !== null &&
        text !== undefined
    ) {
        element.textContent = String(text);
    }

    return element;
}

export function normalizeText(value) {
    return String(value ?? "")
        .normalize("NFKC")
        .toLocaleLowerCase();
}
