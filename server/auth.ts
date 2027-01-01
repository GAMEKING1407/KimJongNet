import { Database } from "bun:sqlite";
import express from "express";
import fs from "node:fs";
import path from "node:path";

const dataDir = process.env.USERS_DB_PATH
  ? path.dirname(process.env.USERS_DB_PATH)
  : path.resolve(import.meta.dirname, "..", "data");
fs.mkdirSync(dataDir, { recursive: true });

const dbPath = process.env.USERS_DB_PATH || path.join(dataDir, "users.db");
export const db = new Database(dbPath, { create: true });

const secureCookie = process.env.NODE_ENV === "production" || process.env.RENDER === "true";
const cookieAttributes = `HttpOnly; Path=/; SameSite=Lax${secureCookie ? "; Secure" : ""}`;

db.run(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    data_json TEXT DEFAULT '{"playlists":[],"tabs":[],"settings":{}}'
  );
`);

db.run(`
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

export const authRouter = express.Router();
authRouter.use(express.json());

export function attachUser(req: any, _res: any, next: any) {
  const cookieHeader = req.headers.cookie || "";
  const match = cookieHeader.match(/(?:^|;\s*)session=([^;]+)/);
  if (match) {
    const row = db
      .query(
        `SELECT users.id, users.username, users.data_json 
         FROM sessions JOIN users ON sessions.user_id = users.id 
         WHERE sessions.token = ? AND sessions.expires_at > ?`
      )
      .get(match[1], Date.now()) as any;

    if (row) {
      req.user = {
        id: row.id,
        username: row.username,
        data: JSON.parse(row.data_json),
      };
    }
  }
  next();
}

authRouter.post("/register", async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password || password.length < 4) {
    return res.status(400).json({ error: "Username and 4+ char password required" });
  }

  try {
    const hash = await Bun.password.hash(password);
    const result = db
      .query("INSERT INTO users (username, password_hash) VALUES (?, ?)")
      .run(username.trim(), hash);

    const token = crypto.randomUUID();
    const maxAge = 30 * 24 * 60 * 60 * 1000;
    db.query("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)").run(
      token,
      result.lastInsertRowid,
      Date.now() + maxAge
    );

    res.setHeader("Set-Cookie", `session=${token}; ${cookieAttributes}; Max-Age=${maxAge / 1000}`);
    res.json({ ok: true, username: username.trim() });
  } catch {
    res.status(409).json({ error: "Username already taken" });
  }
});

authRouter.post("/login", async (req, res) => {
  const { username, password } = req.body;
  const user = db.query("SELECT * FROM users WHERE username = ?").get(username?.trim()) as any;

  if (!user || !(await Bun.password.verify(password || "", user.password_hash))) {
    return res.status(401).json({ error: "Invalid credentials" });
  }

  const token = crypto.randomUUID();
  const maxAge = 30 * 24 * 60 * 60 * 1000;
  db.query("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)").run(
    token,
    user.id,
    Date.now() + maxAge
  );

  res.setHeader("Set-Cookie", `session=${token}; ${cookieAttributes}; Max-Age=${maxAge / 1000}`);
  res.json({ ok: true, username: user.username, data: JSON.parse(user.data_json) });
});

authRouter.get("/me", (req: any, res) => {
  if (!req.user) return res.status(401).json({ user: null });
  res.json({ user: req.user });
});

authRouter.put("/sync", (req: any, res) => {
  if (!req.user) return res.status(401).json({ error: "Not logged in" });
  const merged = { ...req.user.data, ...req.body };
  db.query("UPDATE users SET data_json = ? WHERE id = ?").run(JSON.stringify(merged), req.user.id);
  res.json({ ok: true, data: merged });
});

authRouter.post("/logout", (req, res) => {
  const match = (req.headers.cookie || "").match(/(?:^|;\s*)session=([^;]+)/);
  if (match) db.query("DELETE FROM sessions WHERE token = ?").run(match[1]);
  res.setHeader("Set-Cookie", `session=; ${cookieAttributes}; Max-Age=0`);
  res.json({ ok: true });
});
