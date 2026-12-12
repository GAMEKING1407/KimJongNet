import { registerSW } from "/active/prxy/register-sw.mjs";
import * as BareMux from "/active/prxy/baremux/index.mjs";
import { getFavicon, rAlert } from "./utils.mjs";

const connection = new BareMux.BareMuxConnection(
  "/active/prxy/baremux/worker.js",
);

export function search(input, template) {
  try {
    return new URL(input).toString();
  } catch (err) {}

  try {
    const url = new URL(`http://${input}`);
    if (url.hostname.includes(".")) return url.toString();
  } catch (err) {}

  return template.replace("%s", encodeURIComponent(input));
}

export async function getUV(input) {
  try {
    await registerSW();
    rAlert("SW ✓");
  } catch (err) {
    rAlert(`SW failed to register.<br>${err.toString()}`);
    throw err;
  }

  const url = search(input, "https://duckduckgo.com");

  // Matches your current domain/port (e.g., ws://localhost:8080/wisp/ or wss://https://onrender.com)
  const wispUrl =
    (location.protocol === "https:" ? "wss://" : "ws://") +
    location.host +
    "/wisp/";

  // Always update transport so BareMux overwrites the old cached port 3000 URL
  await connection.setTransport("/active/prxy/epoxy/index.mjs", [
    { wisp: wispUrl },
  ]);

  const viewUrl = __uv$config.prefix + __uv$config.encodeUrl(url);
  return viewUrl;
}
