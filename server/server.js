import { createServer } from "node:http";
import express from "express";
import wisp from "wisp-server-node";
import { createProxyMiddleware } from "http-proxy-middleware";

const rootDir = process.cwd();
const app = express();
const PORT = process.env.PORT || 8000;
const MUSIC_API_URL = process.env.MUSIC_API_URL || "http://localhost:2010";

app.use((req, _res, next) => {
  console.log(`${req.method} ${req.url}`);
  next();
});

// Forward /api/music requests to the Bun/Fastify music backend
app.use(
  "/api/music",
  createProxyMiddleware({
    target: MUSIC_API_URL,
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
  console.log(`Server running on http://localhost:${PORT}`);
});
