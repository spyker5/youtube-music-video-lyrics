
import type { LyricsLine } from "./types";

export function parseLRC(content: string): LyricsLine[] {
    const lines: LyricsLine[] = [];

    const offsetMatch = content.match(
        /\[offset:([+-]?\d+)\]/i
    );

    const offset = offsetMatch
        ? Number(offsetMatch[1]) / 1000
        : 0;

    for (const line of content.split(/\r?\n/)) {
        const regex =
            /\[(\d+):(\d+(?:\.\d+)?)\]/g;

        const timestamps = [...line.matchAll(regex)];

        const text = line
            .replace(regex, "")
            .trim();

        for (const timestamp of timestamps) {
            const minutes = Number(timestamp[1]);
            const seconds = Number(timestamp[2]);

            lines.push({
                time: Math.max(
                    0,
                    minutes * 60 + seconds + offset
                ),
                text
            });
        }
    }

    return lines.sort((a, b) => a.time - b.time);
}
