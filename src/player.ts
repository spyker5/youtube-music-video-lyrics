import type { Track } from "./types";

let track: Track | null = null;
let lastUpdate = 0;

window.addEventListener("message", (event: MessageEvent) => {
    if (event.source !== window || event.origin !== location.origin ||
        event.data?.source !== "ytmv-player-v1") return;
    const value = event.data.track;
    lastUpdate = Date.now();
    if (!value || typeof value.id !== "string" || !/^[\w-]{11}$/.test(value.id) ||
        typeof value.title !== "string" || !value.title.trim() || value.title.length > 1000 ||
        typeof value.artist !== "string" || !value.artist.trim() || value.artist.length > 1000 ||
        typeof value.duration !== "number" || !Number.isFinite(value.duration) || value.duration <= 0) {
        track = null;
        return;
    }
    track = {
        uri: `youtube:video:${value.id}`, audioUri: `youtube:video:${value.id}`,
        title: value.title, artist: value.artist,
        album: typeof value.album === "string" ? value.album.slice(0, 1000) : "",
        duration: value.duration, isVideo: true
    };
});

export function getVideo(): HTMLVideoElement | null {
    return document.querySelector<HTMLVideoElement>("ytmusic-player video, #movie_player video");
}

export function getOverlayContainer(video: HTMLVideoElement): HTMLElement | null {
    return video.closest<HTMLElement>("#movie_player") ?? video.parentElement;
}

export function getCurrentTrack(): Track | null {
    if (Date.now() - lastUpdate > 5000 || document.querySelector(
        "#movie_player.ad-showing, #movie_player.ad-interrupting, ytmusic-player-bar.advertisement, ytmusic-miniplayer.advertisement"
    )) return null;
    return track;
}
