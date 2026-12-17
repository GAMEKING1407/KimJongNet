import { Database } from "bun:sqlite";
import express, { type Request, type Response, type NextFunction } from "express";

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: number;
        username: string;
        data: {
          playlists: unknown[];
          tabs: unknown[];
          settings: Record<string, unknown>;
        };
      };
    }
  }
}

const db = new Database("users.db", { create: true });

db.run("PRAGMA journal_mode = WAL;");
db.run("PRAGMA foreign_keys = ON;");

db.run(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL COLLATE NOCASE,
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

db.run("CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);");

setInterval(() => {
  db.query("DELETE FROM sessions WHERE expires_at <= ?").run(Date.now());
}, 60 * 60 * 1000);

const attempts = new Map<string, { count: number; resetAt: number }>();
function rateLimit(req: Request, res: Response, next: NextFunction) {
  const ip = req.ip || "unknown";
  const now = Date.now();
  const record = attempts.get(ip);

  if (record && now < record.resetAt) {
    if (record.count >= 10) {
      return res.status(429).json({ error: "Too many attempts. Try again in 15 minutes." });
    }
    record.count++;
  } else {
    attempts.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
  }
  next();
}

function setSessionCookie(res: Response, token: string, maxAgeMs: number) {
  const isProd = process.env.NODE_ENV === "production";
  const secureFlag = isProd ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${Math.floor(maxAgeMs / 1000)}${secureFlag}`
  );
}

export const authRouter = express.Router();
authRouter.use(express.json({ limit: "512kb" }));

export function attachUser(req: Request, _res: Response, next: NextFunction) {
  const cookieHeader = req.headers.cookie || "";
  const match = cookieHeader.match(/(?:^|;\s*)session=([^;]+)/);

  if (match) {
    const row = db
      .query(
        `SELECT users.id, users.username, users.data_json 
         FROM sessions JOIN users ON sessions.user_id = users.id 
         WHERE sessions.token = ? AND sessions.expires_at > ?`
      )
      .get(match[1], Date.now()) as { id: number; username: string; data_json: string } | null;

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

authRouter.post("/register", rateLimit, async (req: Request, res: Response) => {
  const { username, password } = req.body;

  if (typeof username !== "string" || typeof password !== "string") {
    return res.status(400).json({ error: "Invalid payload format" });
  }

  const cleanUsername = username.trim();
  if (!/^[a-zA-Z0-9_-]{3,24}$/.test(cleanUsername)) {
    return res.status(400).json({ error: "Username must be 3-24 characters (letters, numbers, _, -)" });
  }
  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({ error: "Password must be between 8 and 128 characters" });
  }

  try {
    const hash = await Bun.password.hash(password);
    const result = db
      .query("INSERT INTO users (username, password_hash) VALUES (?, ?)")
      .run(cleanUsername, hash);

    const token = crypto.randomUUID();
    const maxAge = 30 * 24 * 60 * 60 * 1000;
    db.query("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)").run(
      token,
      result.lastInsertRowid,
      Date.now() + maxAge
    );

    setSessionCookie(res, token, maxAge);
    res.status(201).json({ ok: true, username: cleanUsername });
  } catch (err: any) {
    if (err?.code === "SQLITE_CONSTRAINT_UNIQUE") {
      return res.status(409).json({ error: "Username already taken" });
    }
    console.error("Registration error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

authRouter.post("/login", rateLimit, async (req: Request, res: Response) => {
  const { username, password } = req.body;

  if (typeof username !== "string" || typeof password !== "string") {
    return res.status(400).json({ error: "Invalid credentials" });
  }

  const user = db
    .query("SELECT * FROM users WHERE username = ?")
    .get(username.trim()) as { id: number; username: string; password_hash: string; data_json: string } | null;

  const dummyHash = "$argon2id$v=19$m=65536,t=2,p=1$c29tZXNhbHQ$RdescudvJCsgt3ub+b+dWRWJTmaaJObG";
  const isValid = await Bun.password.verify(password, user ? user.password_hash : dummyHash);

  if (!user || !isValid) {
    return res.status(401).json({ error: "Invalid credentials" });
  }

  const token = crypto.randomUUID();
  const maxAge = 30 * 24 * 60 * 60 * 1000;
  db.query("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)").run(
    token,
    user.id,
    Date.now() + maxAge
  );

  setSessionCookie(res, token, maxAge);
  res.json({ ok: true, username: user.username, data: JSON.parse(user.data_json) });
});

authRouter.get("/me", (req: Request, res: Response) => {
  if (!req.user) return res.status(401).json({ user: null });
  res.json({ user: req.user });
});

authRouter.put("/sync", (req: Request, res: Response) => {
  if (!req.user) return res.status(401).json({ error: "Not logged in" });

  const { playlists, tabs, settings } = req.body;
  const updated = { ...req.user.data };

  if (Array.isArray(playlists)) updated.playlists = playlists;
  if (Array.isArray(tabs)) updated.tabs = tabs;
  if (settings && typeof settings === "object" && !Array.isArray(settings)) {
    updated.settings = settings;
  }

  db.query("UPDATE users SET data_json = ? WHERE id = ?").run(JSON.stringify(updated), req.user.id);
  res.json({ ok: true, data: updated });
});

authRouter.post("/logout", (req: Request, res: Response) => {
  const match = (req.headers.cookie || "").match(/(?:^|;\s*)session=([^;]+)/);
  if (match) db.query("DELETE FROM sessions WHERE token = ?").run(match[1]);
  res.setHeader("Set-Cookie", "session=; HttpOnly; Path=/; Max-Age=0");
  res.json({ ok: true });
});
