import { server as wisp } from "@mercuryworkshop/wisp-js/server";
import http from "node:http";

const server = http.createServer(/* your static/express handler */);

server.on("upgrade", (req, socket, head) => {
  if (req.url.endsWith("/wisp/")) {
    // <-- Check this exact path in your backend!
    wisp.routeRequest(req, socket, head);
  } else {
    socket.end();
  }
});
