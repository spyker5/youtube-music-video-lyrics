import { mkdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";

if (!process.env.npm_execpath) throw new Error("Execute este script com npm run package.");
await mkdir("artifacts", { recursive: true });
execFileSync(process.execPath, [process.env.npm_execpath, "pack", "--ignore-scripts", "--pack-destination", "artifacts"], { stdio: "inherit" });
