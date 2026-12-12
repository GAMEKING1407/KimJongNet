import { createServer } from "node:http";
import path from "node:path";
import express from "express";
import wisp from "wisp-server-node";
import { createProxyMiddleware } from "http-proxy-middleware";

const rootDir = path.resolve(import.meta.dirname, "..");
const musicDir = path.join(rootDir, "music-backend");
const app = express();
const PORT = process.env.PORT || 8000;
const MUSIC_PORT = 2010;

// 1. Automatically start x8rr/music inside the same Bun runtime
const musicProc = Bun.spawn(["bun", "run", "index.ts"], {
  cwd: musicDir,
  env: { ...process.env, PORT: String(MUSIC_PORT) },
  stdout: "inherit",
  stderr: "inherit",
});

// Clean up child process when the main server exits
process.on("exit", () => musicProc.kill());
process.on("SIGINT", () => {
  musicProc.kill();
  process.exit();
});

app.use((req, _res, next) => {
  console.log(`${req.method} ${req.url}`);
  next();
});

// 2. Proxy /api/music to the internal Fastify instance
app.use(
  "/api/music",
  createProxyMiddleware({
    target: `http://127.0.0.1:${MUSIC_PORT}`,
    changeOrigin: true,
  }),
);

app.use(express.static(rootDir));

app.get("/active", (_req, res) => {
  res.redirect("/active/");
});

const server = createServer(app);

server.on("upgrade", (req, socket, head) => {
  console.log("WebSocket upgrade:", req.url);
  wisp.routeRequest(req, socket, head);
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Unified server running on http://localhost:${PORT}`);
});
