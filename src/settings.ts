import type { Settings } from "./types";

const DEFAULT_SETTINGS: Settings = {
    enabled: true, fontSize: 30, color: "#ffffff",
    backgroundOpacity: 0.65, bottomPosition: 8, offset: 0
};
export const settings: Settings = { ...DEFAULT_SETTINGS };
const offsets: Record<string, number> = Object.create(null);
const selections: Record<string, number> = Object.create(null);
function record(value: unknown): Record<string, unknown> {
    return value && typeof value === "object" && !Array.isArray(value)
        ? value as Record<string, unknown> : {};
}
function sanitize(values: unknown): Partial<Settings> {
    const input = record(values);
    const clean: Partial<Settings> = {};
    if (typeof input.enabled === "boolean") clean.enabled = input.enabled;
    if (typeof input.color === "string" && /^#[\da-f]{6}$/i.test(input.color)) clean.color = input.color;
    for (const [key, min, max] of [
        ["fontSize", 16, 64], ["backgroundOpacity", 0, 1],
        ["bottomPosition", 0, 40], ["offset", -3600, 3600]
    ] as const) {
        const value = input[key];
        if (typeof value === "number" && Number.isFinite(value)) {
            clean[key] = Math.min(max, Math.max(min, value));
        }
    }
    return clean;
}
export async function initializeSettings(): Promise<void> {
    try {
        const stored = await chrome.storage.local.get(["settings", "trackOffsets", "lyricsSelections"]);
        Object.assign(settings, sanitize(stored.settings));
        for (const [key, value] of Object.entries(record(stored.trackOffsets))) {
            if (typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= 3600) offsets[key] = value;
        }
        for (const [key, value] of Object.entries(record(stored.lyricsSelections))) {
            if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) selections[key] = value;
        }
    } catch (error) {
        console.warn("[YouTube Music Video Lyrics] Falha ao carregar preferências:", error);
    }
}
function persist(key: string, value: unknown): void {
    void chrome.storage.local.set({ [key]: value }).catch(error => {
        console.warn("[YouTube Music Video Lyrics] Falha ao salvar preferências:", error);
    });
}
export function updateSettings(values: Partial<Settings>): void {
    Object.assign(settings, sanitize(values));
    persist("settings", { ...settings });
}
export function resetSettings(): void { updateSettings(DEFAULT_SETTINGS); }
export function getTrackOffset(uri: string): number { return offsets[uri] ?? settings.offset; }
export function getTrackOffsets(): Record<string, number> { return { ...offsets }; }
export function setTrackOffset(uri: string, seconds: number): void {
    if (!Number.isFinite(seconds) || Math.abs(seconds) > 3600) return;
    offsets[uri] = seconds;
    persist("trackOffsets", { ...offsets });
}
export function resetTrackOffset(uri: string): void {
    delete offsets[uri];
    persist("trackOffsets", { ...offsets });
}
export function getLyricsSelection(uri: string): number | undefined { return selections[uri]; }
export function setLyricsSelection(uri: string, id: number | null): void {
    if (id === null) delete selections[uri];
    else if (Number.isSafeInteger(id) && id >= 0) selections[uri] = id;
    else return;
    persist("lyricsSelections", { ...selections });
}
