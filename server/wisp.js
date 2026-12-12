import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import wisp from "wisp-server-node";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.join(__dirname, "..");

const app = express();
const PORT = process.env.PORT || 8080;

app.use(express.static(rootDir));

const server = createServer(app);

// Make sure it accepts BOTH "/wisp" and "/wisp/"
server.on("upgrade", (req, socket, head) => {
  if (req.url.startsWith("/wisp")) {
    wisp.routeRequest(req, socket, head);
  } else {
    socket.end();
  }
});

server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
