import { createServer } from "node:http";
import path from "node:path";
import express from "express";
import wisp from "wisp-server-node";
import { createProxyMiddleware } from "http-proxy-middleware";
import { authRouter, attachUser } from "./auth.ts";
import { chatRouter } from "./chat.ts";

import fs from "node:fs";

console.log("YT_DLP_PATH:", process.env.YT_DLP_PATH);
console.log(
  "yt-dlp exists:",
  fs.existsSync(process.env.YT_DLP_PATH || "")
);

const rootDir = path.resolve(import.meta.dirname, "..");
const musicDir = path.join(rootDir, "music-backend");

const app = express();
const PORT = Number(process.env.PORT) || 8000;
const MUSIC_PORT = 2010;

const musicBin = path.join(musicDir, "bin");


const musicProc = Bun.spawn(["bun", "run", "index.ts"], {
  cwd: musicDir,
  env: {
    ...process.env,
    PORT: String(MUSIC_PORT),
    HOST: "127.0.0.1",
    YT_DLP_PATH: process.env.YT_DLP_PATH || path.join(musicBin, "yt-dlp"),
    PATH: `${musicBin}:${process.env.PATH ?? ""}`,
  },
  stdout: "inherit",
  stderr: "inherit",
});

musicProc.exited.then((code) => {
  console.error(`[Music Backend] Exited with code ${code}`);
});



process.on("exit", () => musicProc.kill());
process.on("SIGINT", () => {
  musicProc.kill();
  process.exit();
});

app.use((req, _res, next) => {
  console.log(`${req.method} ${req.url}`);
  next();
});

app.use(attachUser);
app.use("/api/auth", authRouter);
app.use("/api/chat", chatRouter);

app.use(
  createProxyMiddleware({
    pathFilter: "/api/music",
    target: `http://127.0.0.1:${MUSIC_PORT}`,
    changeOrigin: true,
    on: {
      proxyReq: (proxyReq, req: any) => {
        if (req.user) {
          proxyReq.setHeader("X-User-Id", String(req.user.id));
          proxyReq.setHeader("X-Username", req.user.username);
        }
      },
    },
  }),
);

app.get("/", (_req, res) => {
  res.sendFile(path.join(rootDir, "index.html"));
});

app.use("/active", express.static(path.join(rootDir, "active"), {
  dotfiles: "deny",
}));

app.get("/active", (_req, res) => {
  res.redirect("/active/");
});

const server = createServer(app);

server.on("upgrade", (req, socket, head) => {
  console.log("WebSocket upgrade:", req.url);
  wisp.routeRequest(req, socket, head);
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`server running on http://localhost:${PORT}`);
});

// the server
