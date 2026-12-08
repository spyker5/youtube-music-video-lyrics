import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";

async function load(path) {
    const { outputFiles } = await build({ entryPoints: [path], bundle: true, write: false, platform: "node", format: "esm" });
    return import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString("base64")}`);
}
const { parseLRC } = await load("src/parser.ts");
const { findCurrentLine } = await load("src/synchronizer.ts");

test("LRC timestamps, multiple tags, blanks and a millisecond offset remain synchronized after a seek", () => {
    const lines = parseLRC("[offset:-500]\n[00:03.00][00:08.00]Repeated\n[00:01.25]First\n[00:05.00]\n[ar:Fixture]");
    assert.equal(findCurrentLine(lines, 0), null);
    assert.equal(findCurrentLine(lines, 0.75).text, "First");
    assert.equal(findCurrentLine(lines, 2.5).text, "Repeated");
    assert.equal(findCurrentLine(lines, 4.5).text, "");
    assert.equal(findCurrentLine(lines, 7.5).text, "Repeated");
    assert.equal(findCurrentLine(lines, 1).text, "First");
});
