import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = process.env.WICKROOM_DATA_DIR || resolve(appRoot, "data");
const dbFile = resolve(dataDir, "wickroom.db");
if (!existsSync(dbFile)) {
  const result = spawnSync(process.execPath, [resolve(appRoot, "scripts/reset-db.mjs")], {
    cwd: appRoot,
    env: { ...process.env, WICKROOM_DATA_DIR: dataDir },
    stdio: "inherit"
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
process.chdir(appRoot);
await import(pathToFileURL(resolve(appRoot, "release/server/server.mjs")).href);
