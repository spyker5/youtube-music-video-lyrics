
import type { LyricsLine } from "./types";

export function findCurrentLine(
    lyrics: LyricsLine[],
    time: number
): LyricsLine | null {
    let left = 0;
    let right = lyrics.length - 1;
    let result = -1;

    while (left <= right) {
        const middle = Math.floor(
            (left + right) / 2
        );

        if (lyrics[middle].time <= time) {
            result = middle;
            left = middle + 1;
        } else {
            right = middle - 1;
        }
    }

    return result >= 0
        ? lyrics[result]
        : null;
}
