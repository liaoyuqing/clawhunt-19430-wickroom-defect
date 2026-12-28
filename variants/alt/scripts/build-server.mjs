import { build } from "esbuild";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

await build({
  entryPoints: [resolve(appRoot, "server/main.ts")],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  outfile: resolve(appRoot, "release/server/server.mjs"),
  banner: {
    js: "import { createRequire as __wickroomCreateRequire } from 'node:module';\nconst require = __wickroomCreateRequire(import.meta.url);\n// Bundled runtime for offline start. Source: server/*.ts and locked dependencies."
  },
  logLevel: "info"
});
