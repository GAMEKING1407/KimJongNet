import express from "express";
import http from "http";
import { WebSocketServer } from "ws";

const app = express();

// Your static/express middleware and routes
app.use(express.static("public"));

// 1. Create the HTTP server using your Express app
const server = http.createServer(app);

// 2. Attach the WebSocket server to the HTTP server
const wss = new WebSocketServer({ server });

wss.on("connection", (ws) => {
  ws.on("message", (data) => {
    console.log("received:", data);
  });
  ws.send("Connected!");
});

server.listen(8080, () => {
  console.log("Server running on http://localhost:8080");
});
