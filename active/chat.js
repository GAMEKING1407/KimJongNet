const authNotice = document.getElementById("chatAuthNotice");
const chatLayout = document.getElementById("chatLayout");
const chatStatus = document.getElementById("chatStatus");
const mainRoomButton = document.getElementById("mainRoomButton");
const friendRequestForm = document.getElementById("friendRequestForm");
const friendUsername = document.getElementById("friendUsername");
const incomingRequests = document.getElementById("incomingRequests");
const outgoingRequests = document.getElementById("outgoingRequests");
const friendList = document.getElementById("friendList");
const roomTitle = document.getElementById("roomTitle");
const roomSubtitle = document.getElementById("roomSubtitle");
const messageList = document.getElementById("messageList");
const messageForm = document.getElementById("messageForm");
const messageInput = document.getElementById("messageInput");

let currentUser = null;
let currentRoom = { type: "main" };
let messageCursor = 0;
let roomVersion = 0;
let isLoadingMessages = false;

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

function setStatus(message = "", isError = false) {
  chatStatus.textContent = message;
  chatStatus.classList.toggle("error", isError);
}

function setAuthenticated(user) {
  currentUser = user;
  authNotice.hidden = Boolean(user);
  chatLayout.hidden = !user;
  if (user) {
    refreshSidebar();
    openMainRoom();
  } else {
    roomVersion++;
    messageCursor = 0;
    isLoadingMessages = false;
    messageList.replaceChildren();
    setStatus("");
  }
}

function showEmptyMessage(text) {
  const empty = document.createElement("p");
  empty.className = "message-empty";
  empty.textContent = text;
  messageList.replaceChildren(empty);
}

function renderMessage(message) {
  if (message.id <= messageCursor) return;
  messageList.querySelector(".message-empty")?.remove();

  const item = document.createElement("article");
  item.className = "chat-message";
  if (message.senderId === currentUser?.id) item.classList.add("mine");

  const meta = document.createElement("div");
  meta.className = "message-meta";

  const author = document.createElement("span");
  author.className = "message-author";
  author.textContent = `@${message.sender}`;

  const time = document.createElement("time");
  time.dateTime = new Date(message.createdAt).toISOString();
  time.textContent = new Date(message.createdAt).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });

  const body = document.createElement("div");
  body.className = "message-body";
  body.textContent = message.body;

  meta.append(author, time);
  item.append(meta, body);
  messageList.append(item);
  messageCursor = Math.max(messageCursor, message.id);
  messageList.scrollTop = messageList.scrollHeight;
}

function addEmptyList(container, text) {
  const empty = document.createElement("div");
  empty.className = "empty-list";
  empty.textContent = text;
  container.append(empty);
}

async function refreshSidebar() {
  try {
    const [friendsData, requestsData] = await Promise.all([
      api("/api/chat/friends"),
      api("/api/chat/requests"),
    ]);

    friendList.replaceChildren();
    if (!friendsData.friends.length) {
      addEmptyList(friendList, "No friends yet.");
    }
    for (const friend of friendsData.friends) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "friend-link";
      button.textContent = `@${friend.username}`;
      button.classList.toggle(
        "active",
        currentRoom.type === "dm" && currentRoom.friendId === friend.id,
      );
      button.addEventListener("click", () => openDirectMessage(friend));
      friendList.append(button);
    }

    incomingRequests.replaceChildren();
    if (!requestsData.incoming.length) {
      addEmptyList(incomingRequests, "No incoming requests.");
    }
    for (const request of requestsData.incoming) {
      const row = document.createElement("div");
      row.className = "request-row";
      const name = document.createElement("span");
      name.textContent = `@${request.username}`;

      const actions = document.createElement("div");
      actions.className = "request-actions";
      const accept = document.createElement("button");
      accept.type = "button";
      accept.textContent = "Accept";
      accept.addEventListener("click", () =>
        respondToRequest(request.id, "accept"),
      );
      const decline = document.createElement("button");
      decline.type = "button";
      decline.className = "decline";
      decline.textContent = "Decline";
      decline.addEventListener("click", () =>
        respondToRequest(request.id, "decline"),
      );
      actions.append(accept, decline);
      row.append(name, actions);
      incomingRequests.append(row);
    }

    outgoingRequests.replaceChildren();
    for (const request of requestsData.outgoing) {
      const row = document.createElement("div");
      row.className = "outgoing-request";
      row.textContent = `Pending · @${request.username}`;
      outgoingRequests.append(row);
    }
  } catch (error) {
    setStatus(error.message, true);
  }
}

async function respondToRequest(requestId, action) {
  try {
    await api(`/api/chat/requests/${requestId}/${action}`, { method: "POST" });
    setStatus(action === "accept" ? "Friend request accepted." : "Request declined.");
    await refreshSidebar();
  } catch (error) {
    setStatus(error.message, true);
  }
}

function setActiveRoomButton() {
  mainRoomButton.classList.toggle("active", currentRoom.type === "main");
  friendList.querySelectorAll(".friend-link").forEach((button) => {
    button.classList.toggle(
      "active",
      currentRoom.type === "dm" &&
        button.textContent === `@${currentRoom.username}`,
    );
  });
}

function openMainRoom() {
  currentRoom = { type: "main" };
  roomTitle.textContent = "Public Server chat";
  roomSubtitle.textContent = "Messages are visible to signed-in users.";
  setActiveRoomButton();
  loadMessages(true);
}

function openDirectMessage(friend) {
  currentRoom = {
    type: "dm",
    friendId: friend.id,
    username: friend.username,
  };
  roomTitle.textContent = `@${friend.username}`;
  roomSubtitle.textContent = "Direct message";
  setActiveRoomButton();
  loadMessages(true);
}

function messageUrl() {
  return currentRoom.type === "main"
    ? "/api/chat/messages/main"
    : `/api/chat/messages/dm/${currentRoom.friendId}`;
}

async function loadMessages(reset = false) {
  if (!currentUser) return;
  if (reset) {
    roomVersion++;
    isLoadingMessages = false;
    messageCursor = 0;
    messageList.replaceChildren();
  }
  const loadVersion = roomVersion;
  if (isLoadingMessages) return;
  isLoadingMessages = true;

  try {
    const url = `${messageUrl()}?after=${messageCursor}`;
    const data = await api(url);
    if (loadVersion !== roomVersion) return;
    if (!data.messages.length && messageCursor === 0) {
      showEmptyMessage("No messages yet. Start the conversation.");
    } else {
      for (const message of data.messages) renderMessage(message);
    }
  } catch (error) {
    if (loadVersion === roomVersion) setStatus(error.message, true);
  } finally {
    if (loadVersion === roomVersion) isLoadingMessages = false;
  }
}

mainRoomButton.addEventListener("click", openMainRoom);

friendRequestForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const username = friendUsername.value.trim();
  if (!username) return;
  try {
    const result = await api("/api/chat/requests", {
      method: "POST",
      body: JSON.stringify({ username }),
    });
    friendUsername.value = "";
    setStatus(`Friend request sent to @${result.username}.`);
    await refreshSidebar();
  } catch (error) {
    setStatus(error.message, true);
  }
});

messageForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = messageInput.value.trim();
  if (!message || !currentUser) return;
  const room = currentRoom;
  const url = messageUrl();
  try {
    const result = await api(url, {
      method: "POST",
      body: JSON.stringify({ message }),
    });
    messageInput.value = "";
    if (room === currentRoom) renderMessage(result.message);
    setStatus("");
  } catch (error) {
    setStatus(error.message, true);
  }
});

window.addEventListener("auth:change", (event) => {
  setAuthenticated(event.detail || null);
});

setAuthenticated(null);
api("/api/auth/me")
  .then(({ user }) => setAuthenticated(user))
  .catch(() => setAuthenticated(null));

setInterval(() => loadMessages(), 2500);
setInterval(() => {
  if (currentUser) refreshSidebar();
}, 10000);
