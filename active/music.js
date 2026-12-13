import { createServer } from "node:http";
import path from "node:path";
import express from "express";
import wisp from "wisp-server-node";
import { createProxyMiddleware } from "http-proxy-middleware";
import { authRouter, attachUser } from "./auth.ts";
import freekeys from "freekeys";

const rootDir = path.resolve(import.meta.dirname, "..");
const musicDir = path.join(rootDir, "music-backend");

const app = express();
const PORT = Number(process.env.PORT) || 8000;
const MUSIC_PORT = 2010;

const { tmdb_key: TMDB_API_KEY } = await freekeys();
const TMDB_BASE = "https://themoviedb.org";

const musicProc = Bun.spawn(["bun", "run", "index.ts"], {
  cwd: musicDir,
  env: { ...process.env, PORT: String(MUSIC_PORT) },
  stdout: "inherit",
  stderr: "inherit",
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

app.get("/api/embed", async (req, res) => {
  try {
    const query = String(req.query.query || "").trim();
    const season = Number(req.query.season) || 1;
    const episode = Number(req.query.episode) || 1;

    if (!query) {
      return res.status(400).json({ error: "Missing query parameter" });
    }

    const response = await fetch(
      `${TMDB_BASE}/search/multi?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(query)}`
    );
    const data = await response.json();

    const match = (data.results || []).find(
      (item: any) => item.media_type === "movie" || item.media_type === "tv"
    );

    if (!match) {
      return res.status(404).json({ error: "No matching movie or TV show found" });
    }

    const embedUrl =
      match.media_type === "movie"
        ? `https://bingeapi.st{match.id}`
        : `https://bingeapi.st{match.id}/${season}/${episode}`;

    res.json({
      id: match.id,
      type: match.media_type,
      title: match.title || match.name,
      embedUrl,
    });
  } catch (err) {
    console.error("TMDB Embed Lookup Error:", err);
    res.status(500).json({ error: "Failed to generate embed URL" });
  }
});

app.get("/api/trending", async (_req, res) => {
  try {
    const response = await fetch(
      `${TMDB_BASE}/trending/all/week?api_key=${TMDB_API_KEY}`
    );
    const data = await response.json();
    res.json(data);
  } catch (err) {
    console.error("TMDB Trending Error:", err);
    res.status(500).json({ error: "Failed to fetch trending titles" });
  }
});

app.get("/api/search", async (req, res) => {
  try {
    const query = String(req.query.query || "").trim();
    if (!query) {
      return res.json({ results: [] });
    }

    const response = await fetch(
      `${TMDB_BASE}/search/multi?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(query)}`
    );
    const data = await response.json();
    res.json(data);
  } catch (err) {
    console.error("TMDB Search Error:", err);
    res.status(500).json({ error: "Failed to search titles" });
  }
});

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
  })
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
