
import type { LyricsLine } from "./types";

import {
    getVideo,
    getCurrentTrack
} from "./player";

import {
    fetchLyrics,
    resetLyricsState
} from "./lyrics";

import { setLyricsSelection } from "./settings";
import { findCurrentLine } from "./synchronizer";

import {
    createOverlay,
    updateOverlay,
    removeOverlay,
    hideOverlay,
    applyStyles
} from "./overlay";

import {
    settings,
    initializeSettings,
    updateSettings,
    resetSettings,
    getTrackOffset,
    setTrackOffset,
    resetTrackOffset,
    getTrackOffsets
} from "./settings";

import {
    createControls,
    removeControls,
    refreshControls
} from "./controls";

const PREFIX = "[YouTube Music Video Lyrics]";

let currentTrackUri: string | null = null;
let currentTrackKey: string | null = null;
let currentVideo: HTMLVideoElement | null = null;
let lyrics: LyricsLine[] = [];

let request: AbortController | null = null;
let loadingTrackUri: string | null = null;

let lastText: string | null = null;

function toggleSubtitles(): void {
    updateSettings({
        enabled: !settings.enabled
    });

    lastText = null;

    synchronize();
    refreshControls();
}

function getCurrentOffset(): number {
    const track = getCurrentTrack();

    return track
        ? getTrackOffset(track.uri)
        : settings.offset;
}

function changeCurrentOffset(seconds: number): void {
    const track = getCurrentTrack();

    if (!track?.isVideo || !Number.isFinite(seconds)) {
        return;
    }

    setTrackOffset(track.uri, seconds);

    lastText = null;

    synchronize();
    refreshControls();
}

function resetCurrentOffset(): void {
    const track = getCurrentTrack();

    if (!track?.isVideo) return;

    resetTrackOffset(track.uri);

    lastText = null;

    synchronize();
    refreshControls();
}

function changeLyricsSelection(
    id: number | null
): void {
    const track = getCurrentTrack();

    if (!track?.isVideo) return;

    setLyricsSelection(track.uri, id);

    void detectChanges(true, false);
}

function refreshCurrentLyrics(): void {
    void detectChanges(true, true);
}


async function detectChanges(
    forceReload = false,
    forceRefresh = false
): Promise<void> {
    const track = getCurrentTrack();
    const video = getVideo();

    // Remove os componentes quando não houver vídeo
    if (!track?.isVideo || !video) {
        if (!currentVideo && !currentTrackUri && !request) return;
        request?.abort();

        request = null;
        loadingTrackUri = null;
        currentTrackUri = null;
        currentTrackKey = null;
        currentVideo = null;

        lyrics = [];
        lastText = null;

        removeOverlay();
        removeControls();
        resetLyricsState();

        return;
    }

    // Detecta alterações no elemento de vídeo
    if (video !== currentVideo) {
        currentVideo = video;
        lastText = null;

        createOverlay(video);

        createControls(video, {
            toggle: toggleSubtitles,
            getOffset: getCurrentOffset,
            setOffset: changeCurrentOffset,
            resetOffset: resetCurrentOffset,
            selectLyrics: changeLyricsSelection,
            refreshLyrics: refreshCurrentLyrics
        });
    }

    const trackUri = track.uri;
    const trackKey = JSON.stringify([trackUri, track.title, track.artist, Math.round(track.duration)]);

    // Não carrega novamente a música atual
    if (!forceReload && currentTrackKey === trackKey) {
        return;
    }

    // Impede requisições simultâneas para a mesma música
    if (!forceReload && loadingTrackUri === trackKey) {
        return;
    }

    // Cancela a requisição da música anterior
    request?.abort();

    const controller = new AbortController();

    request = controller;
    currentTrackUri = trackUri;
    currentTrackKey = trackKey;
    loadingTrackUri = trackKey;

    lyrics = [];
    lastText = null;

    hideOverlay();
    refreshControls();

    console.info(
        PREFIX,
        "Loading lyrics:",
        track.title,
        track.artist
    );

    try {
        const result = await fetchLyrics(
            track,
            controller.signal,
            forceRefresh
        );

        if (controller.signal.aborted) {
            return;
        }

        if (currentTrackUri !== trackUri) {
            return;
        }

        lyrics = result;
        lastText = null;

        console.info(
            PREFIX,
            "Lyrics loaded:",
            lyrics.length
        );

        synchronize();

    } catch (error) {
        if (!controller.signal.aborted) {
            console.error(
                PREFIX,
                "Failed to load lyrics:",
                error
            );
        }
    } finally {
        if (request === controller) {
            request = null;
            loadingTrackUri = null;
        }
    }
}


function synchronize(): void {
    if (!currentVideo || !settings.enabled) {
        hideOverlay();
        lastText = null;

        return;
    }

    const track = getCurrentTrack();

    if (
        track?.uri !== currentTrackUri ||
        !track?.isVideo ||
        !currentVideo.isConnected
    ) {
        hideOverlay();
        lastText = null;

        return;
    }

    const time =
        currentVideo.currentTime + getTrackOffset(track.uri);

    const line = findCurrentLine(lyrics, time);

    const text = line?.text || "";

    if (text === lastText) return;

    lastText = text;

    updateOverlay(text);
}

async function initialize(): Promise<void> {
    await initializeSettings();

    console.info(PREFIX, "Extension initialized!");

    window.setInterval(() => {
        void detectChanges();
    }, 500);

    window.setInterval(synchronize, 100);

    Object.assign(window, {
    YouTubeMusicVideoLyrics: {
        settings,

        configure(values: Partial<typeof settings>) {
            updateSettings(values);
            applyStyles();
            lastText = null;
            synchronize();
            refreshControls();
        },

        reset() {
            resetSettings();
            applyStyles();
            lastText = null;
            synchronize();
            refreshControls();
        },

        getLyrics() {
            return lyrics;
        },

        setOffset(seconds: number) {
            changeCurrentOffset(seconds);
        },

        getOffset() {
            return getCurrentOffset();
        },

        resetOffset() {
            resetCurrentOffset();
        },

        getSavedOffsets() {
            return getTrackOffsets();
        }
    }
});

    void detectChanges();
}

void initialize();
