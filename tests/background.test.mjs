import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { build } from "esbuild";

const { outputFiles } = await build({
    entryPoints: ["src/background.ts"], bundle: true, write: false, platform: "node", format: "esm"
});
const code = Buffer.from(outputFiles[0].contents).toString("base64");
let search, listener, stored, calls, reply;
const record = {
    id: 1, trackName: "Example", artistName: "Artist", albumName: "Album",
    duration: 100, instrumental: false, syncedLyrics: "[00:01]Synthetic fixture", plainLyrics: null
};
beforeEach(async () => {
    stored = {}; calls = []; reply = Response.json([record]);
    globalThis.chrome = {
        runtime: { id: "test-id", onMessage: { addListener: fn => { listener = fn; } } },
        storage: { local: {
            get: async () => ({ ...stored }), set: async value => Object.assign(stored, value)
        } }
    };
    globalThis.fetch = async (...args) => { calls.push(args); return reply; };
    ({ search } = await import(`data:text/javascript;base64,${code}#${Math.random()}`));
});

test("the worker calls the fixed HTTPS endpoint without cookies and identifies the client", async () => {
    assert.deepEqual(await search("track_name=Example&artist_name=Artist"), [record]);
    assert.equal(new URL(calls[0][0]).origin, "https://lrclib.net");
    assert.equal(new URL(calls[0][0]).pathname, "/api/search");
    assert.equal(calls[0][1].credentials, "omit");
    assert.match(calls[0][1].headers["Lrclib-Client"], /YouTubeMusicVideoLyrics/);
});
test("unexpected parameters, duplicate keys and empty queries are rejected before the network", async () => {
    for (const query of ["", "url=https://example.org", "q=one&q=two", "q=", { q: "song" }]) {
        await assert.rejects(search(query));
    }
    assert.equal(calls.length, 0);
});
test("invalid provider responses produce an error", async () => {
    reply = Response.json([{ ...record, duration: "100" }]);
    await assert.rejects(search("q=Example"), /dados inválidos/);
});
test("Retry-After is saved and blocks immediate retries, including after worker restart", async () => {
    reply = new Response("Busy", { status: 429, headers: { "Retry-After": "30" } });
    await assert.rejects(search("q=Example"), /HTTP 429/);
    assert.ok(stored.providerRetryAt >= Date.now() + 29000);
    const restarted = await import(`data:text/javascript;base64,${code}#restart${Math.random()}`);
    await assert.rejects(restarted.search("q=Example"), /Aguarde/);
    assert.equal(calls.length, 1);
});
test("messages from another site cannot invoke provider requests", () => {
    let response;
    listener({ type: "ytmv:search", query: "q=Example" },
        { id: "test-id", url: "https://example.org/" }, value => { response = value; });
    assert.equal(response.ok, false);
    assert.equal(calls.length, 0);
});
test("the service-worker message channel stays open and returns the result", async () => {
    let keptOpen;
    const response = await new Promise(resolve => {
        keptOpen = listener({ type: "ytmv:search", query: "q=Example" },
            { id: "test-id", url: "https://music.youtube.com/watch?v=fixture0001" }, resolve);
    });
    assert.equal(keptOpen, true);
    assert.deepEqual(response, { ok: true, results: [record] });
});
