import type { LyricsResult } from "./types";

let queue: Promise<unknown> = Promise.resolve();
let lastRequest = 0;

async function request(params: URLSearchParams): Promise<LyricsResult[]> {
    const saved = await chrome.storage.local.get(["providerRetryAt"]);
    const retryAt = typeof saved.providerRetryAt === "number" ? saved.providerRetryAt : 0;
    if (retryAt > Date.now()) {
        throw new Error(`O LRCLIB está ocupado. Aguarde ${Math.ceil((retryAt - Date.now()) / 1000)} s e busque novamente.`);
    }
    const wait = Math.max(0, lastRequest + 250 - Date.now());
    if (wait) await new Promise(resolve => setTimeout(resolve, wait));
    lastRequest = Date.now();
    const response = await fetch(`https://lrclib.net/api/search?${params}`, {
        credentials: "omit", signal: AbortSignal.timeout(12000),
        headers: { "Lrclib-Client": "YouTubeMusicVideoLyrics/0.1.1 (local browser extension)" }
    });
    if (response.status === 429 || response.status === 503) {
        const header = response.headers.get("Retry-After");
        const seconds = header && /^\d+$/.test(header) ? Number(header)
            : header ? Math.max(0, (Date.parse(header) - Date.now()) / 1000) : NaN;
        const delay = Number.isFinite(seconds) ? Math.max(1, seconds) : response.status === 429 ? 60 : 5;
        await chrome.storage.local.set({ providerRetryAt: Date.now() + Math.ceil(delay * (1 + Math.random() * 0.3) * 1000) });
    }
    if (!response.ok) throw new Error(`LRCLIB HTTP ${response.status}`);
    const results: unknown = await response.json();
    if (!Array.isArray(results) || !results.every(validRecord)) {
        throw new Error("O LRCLIB retornou dados inválidos.");
    }
    return results;
}

function validRecord(value: unknown): value is LyricsResult {
    const record = value as Partial<LyricsResult> | null;
    return Boolean(record && typeof record === "object" && Number.isSafeInteger(record.id)
        && typeof record.trackName === "string" && typeof record.artistName === "string"
        && typeof record.albumName === "string" && typeof record.duration === "number"
        && Number.isFinite(record.duration) && typeof record.instrumental === "boolean"
        && (record.syncedLyrics === null || typeof record.syncedLyrics === "string"));
}

export async function search(query: unknown): Promise<LyricsResult[]> {
    if (typeof query !== "string" || query.length > 8000) throw new Error("Busca inválida.");
    const params = new URLSearchParams(query);
    const allowed = new Set(["q", "track_name", "artist_name"]);
    if (!params.size || [...params].some(([key, value]) =>
        !allowed.has(key) || !value.trim() || value.length > 1500) ||
        [...params.keys()].some(key => params.getAll(key).length !== 1)) {
        throw new Error("Parâmetros de busca inválidos.");
    }
    // Serialize requests across tabs and use only the fixed provider endpoint.
    const result = queue.then(() => request(params));
    queue = result.catch(() => undefined);
    return result;
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
    const request = message as { type?: string; query?: unknown } | null;
    if (request?.type !== "ytmv:search") return;
    if (sender.id !== chrome.runtime.id || !sender.url?.startsWith("https://music.youtube.com/")) {
        respond({ ok: false, error: "Origem não permitida." });
        return;
    }
    void search(request.query).then(
        results => respond({ ok: true, results }),
        error => respond({
            ok: false,
            error: error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name)
                ? "O LRCLIB demorou para responder. Tente buscar novamente."
                : error instanceof TypeError ? "Falha de rede ao consultar o LRCLIB."
                : error instanceof Error ? error.message : "Não foi possível buscar as letras."
        })
    );
    return true;
});
