import express from "express";
import { db } from "./auth.ts";

const MESSAGE_MAX_LENGTH = 1000;
const MESSAGE_PAGE_SIZE = 100;

db.run(`
  CREATE TABLE IF NOT EXISTS chat_friend_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    from_user_id INTEGER NOT NULL REFERENCES users(id),
    to_user_id INTEGER NOT NULL REFERENCES users(id),
    status TEXT NOT NULL CHECK (status IN ('pending', 'accepted', 'declined')),
    created_at INTEGER NOT NULL,
    UNIQUE (from_user_id, to_user_id),
    CHECK (from_user_id <> to_user_id)
  );
`);

db.run(`
  CREATE TABLE IF NOT EXISTS chat_friendships (
    user_low INTEGER NOT NULL REFERENCES users(id),
    user_high INTEGER NOT NULL REFERENCES users(id),
    created_at INTEGER NOT NULL,
    PRIMARY KEY (user_low, user_high),
    CHECK (user_low < user_high)
  );
`);

db.run(`
  CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender_id INTEGER NOT NULL REFERENCES users(id),
    recipient_id INTEGER REFERENCES users(id),
    body TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    CHECK (recipient_id IS NULL OR recipient_id <> sender_id),
    CHECK (length(body) BETWEEN 1 AND ${MESSAGE_MAX_LENGTH})
  );
`);

db.run(`
  CREATE INDEX IF NOT EXISTS chat_messages_room_idx
  ON chat_messages (recipient_id, id);
`);
db.run(`
  CREATE INDEX IF NOT EXISTS chat_messages_dm_idx
  ON chat_messages (sender_id, recipient_id, id);
`);

export const chatRouter = express.Router();
chatRouter.use(express.json({ limit: "4kb" }));

function requireUserId(req: any, res: any): number | null {
  const id = req.user?.id;
  if (!Number.isSafeInteger(id) || id < 1) {
    res.status(401).json({ error: "Sign in to use chat" });
    return null;
  }
  return id;
}

function parseId(value: unknown): number | null {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function parseCursor(value: unknown): number | null {
  if (value === undefined) return 0;
  const cursor = Number(value);
  return Number.isSafeInteger(cursor) && cursor >= 0 ? cursor : null;
}

function orderedPair(a: number, b: number): [number, number] {
  return a < b ? [a, b] : [b, a];
}

function areFriends(a: number, b: number): boolean {
  const [low, high] = orderedPair(a, b);
  return Boolean(
    db
      .query(
        "SELECT 1 FROM chat_friendships WHERE user_low = ? AND user_high = ?",
      )
      .get(low, high),
  );
}

function fetchMessages(
  predicate: string,
  parameters: (number | string | null)[],
  after: number,
) {
  const cursorClause = after > 0 ? " AND m.id > ?" : "";
  const args = after > 0 ? [...parameters, after] : parameters;
  const rows = db
    .query(
      `SELECT m.id, m.sender_id AS senderId, u.username AS sender,
              m.body, m.created_at AS createdAt
       FROM chat_messages m
       JOIN users u ON u.id = m.sender_id
       WHERE ${predicate}${cursorClause}
       ORDER BY m.id ${after > 0 ? "ASC" : "DESC"}
       LIMIT ?`,
    )
    .all(...args, MESSAGE_PAGE_SIZE) as any[];
  return after > 0 ? rows : rows.reverse();
}

function createMessage(req: any, res: any, senderId: number, recipientId: number | null) {
  const body =
    typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!body) return res.status(400).json({ error: "Message cannot be empty" });
  if (body.length > MESSAGE_MAX_LENGTH) {
    return res
      .status(400)
      .json({ error: `Messages must be ${MESSAGE_MAX_LENGTH} characters or fewer` });
  }

  const result = db
    .query(
      `INSERT INTO chat_messages (sender_id, recipient_id, body, created_at)
       VALUES (?, ?, ?, ?)`,
    )
    .run(senderId, recipientId, body, Date.now());
  const message = db
    .query(
      `SELECT m.id, m.sender_id AS senderId, u.username AS sender,
              m.body, m.created_at AS createdAt
       FROM chat_messages m
       JOIN users u ON u.id = m.sender_id
       WHERE m.id = ?`,
    )
    .get(result.lastInsertRowid);
  return res.status(201).json({ message });
}

chatRouter.get("/friends", (req, res) => {
  const userId = requireUserId(req, res);
  if (userId === null) return;

  const friends = db
    .query(
      `SELECT u.id, u.username
       FROM chat_friendships f
       JOIN users u ON u.id = CASE
         WHEN f.user_low = ? THEN f.user_high ELSE f.user_low
       END
       WHERE f.user_low = ? OR f.user_high = ?
       ORDER BY u.username COLLATE NOCASE`,
    )
    .all(userId, userId, userId);
  return res.json({ friends });
});

chatRouter.get("/requests", (req, res) => {
  const userId = requireUserId(req, res);
  if (userId === null) return;

  const incoming = db
    .query(
      `SELECT r.id, r.created_at AS createdAt, u.username
       FROM chat_friend_requests r
       JOIN users u ON u.id = r.from_user_id
       WHERE r.to_user_id = ? AND r.status = 'pending'
       ORDER BY r.created_at DESC`,
    )
    .all(userId);
  const outgoing = db
    .query(
      `SELECT r.id, r.created_at AS createdAt, u.username
       FROM chat_friend_requests r
       JOIN users u ON u.id = r.to_user_id
       WHERE r.from_user_id = ? AND r.status = 'pending'
       ORDER BY r.created_at DESC`,
    )
    .all(userId);
  return res.json({ incoming, outgoing });
});

chatRouter.post("/requests", (req, res) => {
  const userId = requireUserId(req, res);
  if (userId === null) return;
  const username =
    typeof req.body?.username === "string" ? req.body.username.trim() : "";
  if (!username || username.length > 64) {
    return res.status(400).json({ error: "Enter a valid username" });
  }

  const target = db
    .query("SELECT id, username FROM users WHERE username = ?")
    .get(username) as { id: number; username: string } | null;
  if (!target) return res.status(404).json({ error: "User not found" });
  if (target.id === userId) {
    return res.status(400).json({ error: "You cannot add yourself" });
  }
  if (areFriends(userId, target.id)) {
    return res.status(409).json({ error: "You are already friends" });
  }

  const incoming = db
    .query(
      `SELECT id FROM chat_friend_requests
       WHERE from_user_id = ? AND to_user_id = ? AND status = 'pending'`,
    )
    .get(target.id, userId);
  if (incoming) {
    return res
      .status(409)
      .json({ error: "This user already sent you a request" });
  }

  const outgoing = db
    .query(
      `SELECT status FROM chat_friend_requests
       WHERE from_user_id = ? AND to_user_id = ?`,
    )
    .get(userId, target.id) as { status: string } | null;
  if (outgoing?.status === "pending") {
    return res.status(409).json({ error: "Friend request already sent" });
  }
  if (outgoing?.status === "accepted") {
    return res.status(409).json({ error: "You are already friends" });
  }

  const now = Date.now();
  db.query(
    `INSERT INTO chat_friend_requests
       (from_user_id, to_user_id, status, created_at)
     VALUES (?, ?, 'pending', ?)
     ON CONFLICT (from_user_id, to_user_id) DO UPDATE SET
       status = 'pending', created_at = excluded.created_at`,
  ).run(userId, target.id, now);
  return res.status(201).json({ ok: true, username: target.username });
});

chatRouter.post("/requests/:requestId/:action", (req, res) => {
  const userId = requireUserId(req, res);
  if (userId === null) return;
  const requestId = parseId(req.params.requestId);
  const action = req.params.action;
  if (!requestId || (action !== "accept" && action !== "decline")) {
    return res.status(400).json({ error: "Invalid friend request action" });
  }

  const request = db
    .query(
      `SELECT from_user_id AS fromUserId, status
       FROM chat_friend_requests
       WHERE id = ? AND to_user_id = ?`,
    )
    .get(requestId, userId) as { fromUserId: number; status: string } | null;
  if (!request) return res.status(404).json({ error: "Request not found" });
  if (request.status !== "pending") {
    return res.status(409).json({ error: "Request is no longer pending" });
  }

  if (action === "accept") {
    const [low, high] = orderedPair(userId, request.fromUserId);
    const accept = db.transaction(() => {
      db.query(
        `INSERT OR IGNORE INTO chat_friendships (user_low, user_high, created_at)
         VALUES (?, ?, ?)`,
      ).run(low, high, Date.now());
      db.query(
        "UPDATE chat_friend_requests SET status = 'accepted' WHERE id = ?",
      ).run(requestId);
    });
    accept();
  } else {
    db.query(
      "UPDATE chat_friend_requests SET status = 'declined' WHERE id = ?",
    ).run(requestId);
  }

  return res.json({ ok: true });
});

chatRouter.get("/messages/main", (req, res) => {
  const userId = requireUserId(req, res);
  if (userId === null) return;
  const after = parseCursor(req.query.after);
  if (after === null) return res.status(400).json({ error: "Invalid cursor" });
  return res.json({
    messages: fetchMessages("m.recipient_id IS NULL", [], after),
  });
});

chatRouter.post("/messages/main", (req, res) => {
  const userId = requireUserId(req, res);
  if (userId === null) return;
  return createMessage(req, res, userId, null);
});

chatRouter.get("/messages/dm/:friendId", (req, res) => {
  const userId = requireUserId(req, res);
  if (userId === null) return;
  const friendId = parseId(req.params.friendId);
  if (!friendId || !areFriends(userId, friendId)) {
    return res.status(404).json({ error: "Friend conversation not found" });
  }
  const after = parseCursor(req.query.after);
  if (after === null) return res.status(400).json({ error: "Invalid cursor" });
  return res.json({
    messages: fetchMessages(
      "((m.sender_id = ? AND m.recipient_id = ?) OR (m.sender_id = ? AND m.recipient_id = ?))",
      [userId, friendId, friendId, userId],
      after,
    ),
  });
});

chatRouter.post("/messages/dm/:friendId", (req, res) => {
  const userId = requireUserId(req, res);
  if (userId === null) return;
  const friendId = parseId(req.params.friendId);
  if (!friendId || !areFriends(userId, friendId)) {
    return res.status(404).json({ error: "Friend conversation not found" });
  }
  return createMessage(req, res, userId, friendId);
});
