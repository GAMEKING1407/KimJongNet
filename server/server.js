import { createServer } from "node:http";
import express from "express";
import wisp from "wisp-server-node";

const rootDir = process.cwd();
const app = express();
const PORT = process.env.PORT || 8000;

app.use((req, _res, next) => {
  console.log(`${req.method} ${req.url}`);
  next();
});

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
