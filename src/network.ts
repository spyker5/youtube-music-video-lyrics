import type { LyricsResult } from "./types";

export async function searchRecords(query: URLSearchParams, signal?: AbortSignal): Promise<LyricsResult[]> {
    signal?.throwIfAborted();
    let response: unknown;
    try {
        response = await chrome.runtime.sendMessage({ type: "ytmv:search", query: query.toString() });
    } catch {
        throw new Error("Conexão com a extensão perdida. Recarregue a página do YouTube Music.");
    }
    signal?.throwIfAborted();
    const reply = response as { ok?: boolean; results?: LyricsResult[]; error?: string } | undefined;
    if (!reply?.ok || !Array.isArray(reply.results)) {
        throw new Error(reply?.error || "Resposta inválida do serviço de letras.");
    }
    return reply.results;
}
