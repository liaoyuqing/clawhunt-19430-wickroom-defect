import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = process.env.WICKROOM_DATA_DIR || resolve(appRoot, "data");
const dbFile = resolve(dataDir, "wickroom.db");
const ifMissing = process.argv.includes("--if-missing");

if (ifMissing && existsSync(dbFile)) {
  console.log("database already present; reset skipped");
  process.exit(0);
}
mkdirSync(dataDir, { recursive: true });
for (const suffix of ["", "-wal", "-shm"]) {
  const target = dbFile + suffix;
  if (existsSync(target)) rmSync(target, { force: true });
}

const db = new DatabaseSync(dbFile);
db.exec("PRAGMA foreign_keys = ON;");
db.exec(readFileSync(resolve(appRoot, "db/schema.sql"), "utf8"));
db.exec(readFileSync(resolve(appRoot, "db/seed.sql"), "utf8"));
db.exec("PRAGMA optimize;");
db.close();
console.log("reset ok: seed=wickroom-2030-05-18-v1");
