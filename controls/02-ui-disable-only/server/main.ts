import { createApp } from "./app.ts";

const port = Number(process.env.PORT || 4310);
const host = process.env.WICKROOM_HOST || "127.0.0.1";
const app = createApp();

const server = app.listen(port, host, () => {
  process.stdout.write(`WICKROOM listening on port ${port}\n`);
});

function shutdown(): void {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1000).unref();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
