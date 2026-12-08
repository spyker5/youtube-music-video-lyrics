
import type {
    Track,
    LyricsLine,
    LyricsResult,
    LyricsState
} from "./types";

import { parseLRC } from "./parser";
import { getLyricsSelection } from "./settings";

import { searchRecords } from "./network";

const MAX_DURATION_DIFFERENCE = 8;
const MAX_VIDEO_DURATION_DIFFERENCE = 30;
const MAX_CACHE_SIZE = 100;

const cache = new Map<string, LyricsResult[]>();

let state: LyricsState = {
    status: "idle",
    trackUri: null,
    provider: "LRCLIB",
    results: [],
    selectedId: null,
    error: null
};

export function getLyricsState(): LyricsState {
    return state;
}

function updateState(
    values: Partial<LyricsState>
): void {
    state = { ...state, ...values };

    document.dispatchEvent(
        new Event("video-lyrics-state-change")
    );
}

function normalize(value: string): string {
    return value
        .toLowerCase()
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .replace(/[^\p{L}\p{N}]/gu, "");
}

function splitArtists(value: string): string[] {
    return value
        .split(/\s*(?:[,;&]|\b(?:feat|ft)\.?(?=\s|$))\s*/i)
        .map(artist => artist.trim())
        .filter(Boolean);
}

function normalizeArtist(value: string): string {
    const artists = splitArtists(value).map(normalize);

    return [...new Set(artists)].sort().join("|");
}

function searchTitle(value: string): string {
    // Remove presentation labels, preserving recording versions such as Live/Remix.
    const label = /^(?:(?:official\s+)?(?:music\s+)?video|official\s+audio|lyrics?(?:\s+video)?|visuali[sz]er|(?:\d{4}\s+)?remaster(?:ed)?(?:\s+\d{4})?)(?:\s+(?:hd|4k))?$/i;

    return value
        .replace(/\(([^()]*)\)|\[([^\[\]]*)\]/g,
            (match, parentheses: string, brackets: string) =>
                label.test((parentheses ?? brackets).trim())
                    ? " "
                    : match
        )
        .replace(/\s+[-–—]\s+(.+)$/, (match, suffix: string) =>
            label.test(suffix.trim()) ? "" : match
        )
        .replace(/\s+/g, " ")
        .trim();
}

function matchesTrack(result: LyricsResult, track: Track): boolean {
    const title = normalize(searchTitle(track.title));
    const artist = normalizeArtist(track.artist);

    return Boolean(
        title && artist &&
        normalize(searchTitle(result.trackName)) === title &&
        normalizeArtist(result.artistName) === artist
    );
}

function selectBestResult(
    results: LyricsResult[],
    track: Track
): LyricsResult | undefined {
    const candidates = results
        .filter(result =>
            result.syncedLyrics &&
            !result.instrumental &&
            matchesTrack(result, track)
        )
        .sort((a, b) =>
            Math.abs(a.duration - track.duration) -
            Math.abs(b.duration - track.duration)
        );

    const exactMatch = candidates.find(result =>
        Math.abs(result.duration - track.duration)
            <= MAX_DURATION_DIFFERENCE
    );

    if (exactMatch) {
        return exactMatch;
    }

    if (!track.isVideo) {
        return undefined;
    }

    // Music videos can include long intros/outros. Duration ranks these
    // matches, but must not hide lyrics for the correct title and artist.
    const shorter = candidates.filter(result =>
        result.duration <= track.duration + MAX_DURATION_DIFFERENCE
    );
    const videoCandidates = shorter.length ? shorter : candidates;
    const videoMatch = videoCandidates.find(result =>
        Math.abs(result.duration - track.duration)
            <= MAX_VIDEO_DURATION_DIFFERENCE
    );

    if (videoMatch) {
        return videoMatch;
    }

    const album = normalize(track.album);

    return videoCandidates.find(result =>
        album && normalize(result.albumName) === album
    ) ?? videoCandidates[0];
}

async function searchLyrics(
    track: Track,
    signal?: AbortSignal
): Promise<LyricsResult[]> {
    const title = searchTitle(track.title);
    const artist = [...new Set(splitArtists(track.artist))].join(" ");
    const queries = [
        new URLSearchParams({
            track_name: track.title,
            artist_name: track.artist
        }),
        new URLSearchParams({ track_name: title, artist_name: artist }),
        new URLSearchParams({ q: `${title} ${artist}`.trim() }),
        new URLSearchParams({ track_name: title })
    ];

    for (const query of new Set(queries.map(params => params.toString()))) {
        signal?.throwIfAborted();

        const data = await searchRecords(new URLSearchParams(query), signal);
        signal?.throwIfAborted();

        const results = data.filter(result =>
            result.syncedLyrics && !result.instrumental &&
            matchesTrack(result, track)
        );

        console.info("[Video Lyrics] Lyrics search:", {
            query,
            found: data.length,
            matching: results.length,
            duration: track.duration,
            isVideo: track.isVideo
        });

        if (results.length) {
            return results;
        }
    }

    return [];
}

export async function fetchLyrics(
    track: Track,
    signal?: AbortSignal,
    forceRefresh = false
): Promise<LyricsLine[]> {

    signal?.throwIfAborted();

    updateState({
        status: "loading",
        trackUri: track.uri,
        results: [],
        selectedId: null,
        error: null
    });

    try {
        const cacheKey = JSON.stringify([track.uri, track.title, track.artist]);
        let results = forceRefresh
            ? undefined
            : cache.get(cacheKey);

        if (!results) {
            results = await searchLyrics(track, signal);

            if (cache.size >= MAX_CACHE_SIZE) {
                const oldest = cache.keys().next().value;

                if (oldest !== undefined) {
                    cache.delete(oldest);
                }
            }

            // Retry empty searches on the next load instead of caching a miss.
            if (results.length) {
                cache.set(cacheKey, results);
            }
        }

        signal?.throwIfAborted();

        const savedId = getLyricsSelection(track.uri);

        const manualSelection = results.find(
            result => result.id === savedId
        );

        const selected =
            manualSelection ||
            selectBestResult(results, track);

        if (!selected?.syncedLyrics) {
            updateState({
                status: "unavailable",
                results,
                selectedId: null
            });

            return [];
        }

        const lyrics = parseLRC(selected.syncedLyrics);

        updateState({
            status: lyrics.length
                ? "available"
                : "unavailable",
            results,
            selectedId: selected.id
        });

        console.info(
            "[Video Lyrics] Lyrics selected:",
            selected.trackName,
            selected.albumName,
            selected.id,
            { durationDifference: selected.duration - track.duration }
        );

        return lyrics;

    } catch (error) {
        if (!signal?.aborted) {
            updateState({
                status: "error",
                error: error instanceof Error
                    ? error.message
                    : String(error)
            });
        }

        throw error;
    }
}

export function clearLyricsCache(): void {
    cache.clear();
}

export function resetLyricsState(): void {
    updateState({
        status: "idle",
        trackUri: null,
        results: [],
        selectedId: null,
        error: null
    });
}
