import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { build } from "esbuild";

globalThis.chrome = { storage: { local: { get: async () => ({}), set: async () => {} } }, runtime: {} };
globalThis.document = new EventTarget();

const { outputFiles } = await build({
    entryPoints: ["src/lyrics.ts"], bundle: true, write: false,
    platform: "node", format: "esm"
});
const { fetchLyrics, getLyricsState, clearLyricsCache } = await import(
    `data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString("base64")}`
);

const track = {
    uri: "youtube:video:Haifisch001", audioUri: "youtube:video:Haifisch001",
    title: "Haifisch", artist: "Rammstein", album: "", duration: 300, isVideo: true
};
// Metadata verified against LRCLIB /api/get/8998389; lyrics are synthetic.
const haifisch = {
    id: 8998389, trackName: "Haifisch", artistName: "Rammstein",
    albumName: "Haifisch", duration: 228, instrumental: false,
    plainLyrics: null, syncedLyrics: "[00:10.00]Test line\n[00:20.00]Next line"
};

let calls;
let respond;
beforeEach(() => {
    clearLyricsCache();
    calls = [];
    respond = () => [haifisch];
    globalThis.chrome.runtime.sendMessage = async message => {
        calls.push(new URL(`https://lrclib.net/api/search?${message.query}`));
        const data = await respond(calls.at(-1));
        if (data instanceof Response) {
            if (!data.ok) return { ok: false, error: `LRCLIB HTTP ${data.status}` };
            return { ok: true, results: await data.json() };
        }
        return { ok: true, results: data };
    };
});

test("a long music video loads Haifisch rather than a longer concert recording", async () => {
    respond = () => [
        { ...haifisch, id: 4108744, albumName: "Paris", duration: 324 },
        haifisch
    ];
    assert.equal((await fetchLyrics(track)).length, 2);
    assert.equal(getLyricsState().selectedId, 8998389);
    assert.equal(getLyricsState().status, "available");
    assert.equal(calls.length, 1);
});

test("audio tracks retain their duration safeguard", async () => {
    assert.deepEqual(await fetchLyrics({ ...track, isVideo: false }), []);
    assert.equal(getLyricsState().status, "unavailable");
});

test("the closest duration still wins when it fits", async () => {
    respond = () => [haifisch, { ...haifisch, id: 2, duration: 274 }];
    await fetchLyrics({ ...track, duration: 275 });
    assert.equal(getLyricsState().selectedId, 2);
});

test("presentation labels are removed for a second structured search", async () => {
    respond = () => calls.length === 1 ? [] : [haifisch];
    assert.equal((await fetchLyrics({ ...track, title: "Haifisch (Official Music Video)" })).length, 2);
    assert.equal(calls.length, 2);
    assert.equal(calls[1].searchParams.get("track_name"), "Haifisch");
    assert.equal(calls[1].searchParams.get("artist_name"), "Rammstein");
});

test("free text recovers from empty structured results", async () => {
    respond = url => url.searchParams.has("q") ? [haifisch] : [];
    assert.equal((await fetchLyrics(track)).length, 2);
    assert.equal(calls.length, 2);
    assert.equal(calls[1].searchParams.get("q"), "Haifisch Rammstein");
});

test("title-only fallback excludes another artist and unsynchronized lyrics", async () => {
    respond = () => calls.length < 3 ? [] : [
        { ...haifisch, id: 2, artistName: "Cover band" },
        { ...haifisch, id: 3, syncedLyrics: null },
        { ...haifisch, id: 4, instrumental: true },
        haifisch
    ];
    assert.equal((await fetchLyrics(track)).length, 2);
    assert.equal(calls.length, 3);
    assert.equal(calls[2].searchParams.has("artist_name"), false);
    assert.deepEqual(getLyricsState().results.map(result => result.id), [8998389]);
});

test("artist ordering, separators, repeated names and accents are normalized", async () => {
    respond = () => [{ ...haifisch, artistName: "Béta & Rammstein" }];
    assert.equal((await fetchLyrics({ ...track, artist: "Rammstein, Beta, Rammstein" })).length, 2);
});

test("Live and Remix labels remain distinct recordings", async () => {
    for (const title of ["Haifisch (Live)", "Haifisch - Remix"]) {
        assert.deepEqual(await fetchLyrics({ ...track, title }), []);
    }
});

test("cache reuses successful searches and refresh bypasses it", async () => {
    await fetchLyrics(track);
    await fetchLyrics(track);
    assert.equal(calls.length, 1);
    await fetchLyrics(track, undefined, true);
    assert.equal(calls.length, 2);
    await fetchLyrics({ ...track, title: "Haifisch (Official Video)" });
    assert.equal(calls.length, 3);
});

test("an empty search is retried on the next load", async () => {
    respond = () => [];
    assert.deepEqual(await fetchLyrics(track), []);
    respond = () => [haifisch];
    assert.equal((await fetchLyrics(track)).length, 2);
});

test("aborting stops fallbacks and prevents caching the response", async () => {
    const controller = new AbortController();
    respond = () => { controller.abort(); return [haifisch]; };
    await assert.rejects(fetchLyrics(track, controller.signal), { name: "AbortError" });
    assert.equal(calls.length, 1);
    respond = () => [haifisch];
    assert.equal((await fetchLyrics(track)).length, 2);
    assert.equal(calls.length, 2);
});

test("an upstream error is reported rather than interpreted as missing lyrics", async () => {
    respond = () => new Response("Unavailable", { status: 503 });
    await assert.rejects(fetchLyrics(track), /LRCLIB HTTP 503/);
    assert.equal(getLyricsState().status, "error");
    assert.equal(calls.length, 1);
});
