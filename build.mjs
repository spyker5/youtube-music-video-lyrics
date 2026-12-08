import { build } from "esbuild";
import { mkdir, copyFile } from "node:fs/promises";

await mkdir("dist", { recursive: true });
await build({
  entryPoints: { content: "src/index.ts", bridge: "src/bridge.ts", background: "src/background.ts" },
  outdir: "dist", bundle: true, minify: true,
  platform: "browser", format: "iife", target: "chrome111", charset: "utf8",
  logLevel: "info"
});
await copyFile("extension/manifest.json", "dist/manifest.json");
console.log("Extensão pronta em dist/. Carregue essa pasta no navegador.");
