import { afterAll, beforeAll, expect, test } from "bun:test";
import express from "express";
import { type Server } from "node:http";
import { promises as fsp } from "node:fs";
import os from "node:os";
import path from "node:path";

let tempDir: string;
let baseUrl: string;
let server: Server;
let aliceCookie: string;
let bobCookie: string;
let aliceId: number;
let bobId: number;

async function call(
  route: string,
  cookie?: string,
  options: RequestInit = {},
): Promise<Response> {
  return fetch(`${baseUrl}${route}`, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...options.headers,
    },
  });
}

async function register(username: string): Promise<{ cookie: string; id: number }> {
  const response = await call("/api/auth/register", undefined, {
    method: "POST",
    body: JSON.stringify({ username, password: "chat-test-password" }),
  });
  expect(response.status).toBe(200);
  const cookie = response.headers.get("set-cookie")?.split(";", 1)[0];
  if (!cookie) throw new Error("Register response did not set a session cookie");
  const session = await call("/api/auth/me", cookie);
  const { user } = await session.json();
  return { cookie, id: user.id };
}

beforeAll(async () => {
  tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), "kimjongnet-chat-"));
  process.env.USERS_DB_PATH = path.join(tempDir, "users.db");

  const { authRouter, attachUser } = await import("./auth.ts");
  const { chatRouter } = await import("./chat.ts");
  const app = express();
  app.use(attachUser);
  app.use("/api/auth", authRouter);
  app.use("/api/chat", chatRouter);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Could not start chat test server");
  }
  baseUrl = `http://127.0.0.1:${address.port}`;

  const alice = await register("alice");
  const bob = await register("bob");
  aliceCookie = alice.cookie;
  aliceId = alice.id;
  bobCookie = bob.cookie;
  bobId = bob.id;
});

afterAll(async () => {
  if (server) {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
  if (tempDir) await fsp.rm(tempDir, { recursive: true, force: true });
  delete process.env.USERS_DB_PATH;
});

test("chat endpoints require an authenticated account", async () => {
  const response = await call("/api/chat/messages/main", undefined);
  expect(response.status).toBe(401);
});

test("friends must accept a request before they can exchange DMs", async () => {
  const mainPost = await call("/api/chat/messages/main", aliceCookie, {
    method: "POST",
    body: JSON.stringify({ message: "Hello, everyone!" }),
  });
  expect(mainPost.status).toBe(201);
  const mainPoll = await call("/api/chat/messages/main", bobCookie);
  const mainMessages = await mainPoll.json();
  expect(
    mainMessages.messages.map((message: { body: string }) => message.body),
  ).toContain("Hello, everyone!");

  const request = await call("/api/chat/requests", aliceCookie, {
    method: "POST",
    body: JSON.stringify({ username: "bob" }),
  });
  expect(request.status).toBe(201);

  const requestsResponse = await call("/api/chat/requests", bobCookie);
  const requests = await requestsResponse.json();
  expect(requests.incoming).toHaveLength(1);

  const blockedDm = await call(`/api/chat/messages/dm/${bobId}`, aliceCookie, {
    method: "POST",
    body: JSON.stringify({ message: "Not friends yet" }),
  });
  expect(blockedDm.status).toBe(404);

  const accepted = await call(
    `/api/chat/requests/${requests.incoming[0].id}/accept`,
    bobCookie,
    { method: "POST" },
  );
  expect(accepted.status).toBe(200);

  const sent = await call(`/api/chat/messages/dm/${bobId}`, aliceCookie, {
    method: "POST",
    body: JSON.stringify({ message: "Hello, Bob!" }),
  });
  expect(sent.status).toBe(201);

  const conversation = await call(
    `/api/chat/messages/dm/${aliceId}`,
    bobCookie,
  );
  const { messages } = await conversation.json();
  expect(messages.map((message: { body: string }) => message.body)).toContain(
    "Hello, Bob!",
  );
});
