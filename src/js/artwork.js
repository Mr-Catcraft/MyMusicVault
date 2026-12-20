import { api } from "./api.js";

import { icon } from "./icons.js";

const cache = new Map();

const pending = new Map();

const jobs = [];

const MAX_CACHE = 160;

const MAX_PARALLEL = 3;

let active = 0;

let revision = 0;

function makeColor(seed) {
    let hash = 0;

    for (const character of String(seed)) {
        hash = (
            (hash << 5)
            - hash
            + character.charCodeAt(0)
        ) | 0;
    }

    return Math.abs(hash) % 360;
}

function remember(key, value) {
    if (cache.has(key)) {
        cache.delete(key);
    }

    cache.set(key, value);

    while (cache.size > MAX_CACHE) {
        const first = cache.keys().next().value;

        cache.delete(first);
    }
}

function processJobs() {
    while (
        active < MAX_PARALLEL &&
        jobs.length > 0
    ) {
        const job = jobs.shift();

        if (job.revision !== revision) {
            job.resolve(null);

            continue;
        }

        active++;

        api.artwork.get(
            job.id,
            job.large
        )
            .then(value => {
                if (job.revision === revision) {
                    remember(job.key, value);
                }

                job.resolve(value);
            })
            .catch(error => {
                console.warn(
                    "Artwork error:",
                    error
                );

                job.resolve(null);
            })
            .finally(() => {
                active--;

                pending.delete(job.key);

                processJobs();
            });
    }
}

function getArtwork(id, large) {
    const key = `${revision}:${id}:${large}`;

    if (cache.has(key)) {
        const cached = cache.get(key);

        remember(key, cached);

        return Promise.resolve(cached);
    }

    if (pending.has(key)) {
        return pending.get(key);
    }

    const promise = new Promise(resolve => {
        jobs.push({
            key,

            id,

            large,

            resolve,

            revision
        });
    });

    pending.set(key, promise);

    processJobs();

    return promise;
}

async function load(element) {
    const id = Number(element.dataset.artworkId);

    const large =
        element.dataset.large === "true";

    const token = element.dataset.artworkToken;

    if (!id || !element.isConnected) {
        return;
    }

    const image = await getArtwork(
        id,
        large
    );

    if (
        !image ||
        !element.isConnected ||
        element.dataset.artworkToken !== token
    ) {
        return;
    }

    const img = new Image();

    img.alt = "";

    img.decoding = "async";

    img.onload = () => {
        if (element.dataset.artworkToken === token) {
            element.classList.add("has-image");
        }
    };

    img.src = image;

    element.append(img);
}

const observer = new IntersectionObserver(
    entries => {
        for (const entry of entries) {
            if (!entry.isIntersecting) {
                continue;
            }

            observer.unobserve(entry.target);

            load(entry.target);
        }
    },

    {
        root: null,

        rootMargin: "150px"
    }
);

let tokenCounter = 0;

export function setArtwork(
    element,
    track,
    large = false
) {
    observer.unobserve(element);

    const seed = track
        ? track.album || track.artist || track.title
        : "MyMusicVault";

    const hue = makeColor(seed);

    element.classList.add("artwork");

    element.classList.remove("has-image");

    element.style.setProperty(
        "--cover-start",
        `hsl(${hue} 42% 44%)`
    );

    element.style.setProperty(
        "--cover-end",
        `hsl(${(hue + 38) % 360} 38% 22%)`
    );

    element.innerHTML = icon("music");

    element.dataset.artworkToken =
        String(++tokenCounter);

    if (!track) {
        delete element.dataset.artworkId;

        return;
    }

    element.dataset.artworkId = String(track.id);

    element.dataset.large = String(large);

    observer.observe(element);
}

export function createArtwork(
    track,
    className,
    large = false
) {
    const element = document.createElement("div");

    element.className = className;

    setArtwork(
        element,
        track,
        large
    );

    return element;
}

export function releaseArtwork(container) {
    container.querySelectorAll("[data-artwork-id]")
        .forEach(element => {
            observer.unobserve(element);

            delete element.dataset.artworkToken;
        });
}

export function invalidateArtwork() {
    revision++;

    cache.clear();

    pending.clear();

    while (jobs.length > 0) {
        jobs.shift().resolve(null);
    }
}
