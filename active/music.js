const searchForm = document.getElementById("searchForm");
const searchInput = document.getElementById("searchInput");
const statusEl = document.getElementById("status");
const trackListEl = document.getElementById("trackList");

const audio = document.getElementById("audio");
const playPauseBtn = document.getElementById("playPauseBtn");
const seekBar = document.getElementById("seekBar");
const volumeBar = document.getElementById("volumeBar");
const currentTimeEl = document.getElementById("currentTime");
const totalTimeEl = document.getElementById("totalTime");
const playerTitle = document.getElementById("playerTitle");
const playerArtist = document.getElementById("playerArtist");
const playerArt = document.getElementById("playerArt");

let activeCard = null;
let likedTracks = [];
let showingLibrary = false;

audio.volume = volumeBar.value;

// Support both standalone page and iframe inside main shell
const getSync = () => window.AccountSync || window.parent?.AccountSync;

// Inject Liked Songs button next to search form
const libBtn = document.createElement("button");
libBtn.type = "button";
libBtn.textContent = "♥ Liked (0)";
Object.assign(libBtn.style, {
  background: "#1c1c1c",
  color: "#e5e5e5",
  border: "1px solid #2e2e2e",
  borderRadius: "8px",
  padding: "8px 12px",
  cursor: "pointer",
  marginLeft: "8px",
  fontSize: "13px",
});
searchForm.appendChild(libBtn);

libBtn.addEventListener("click", () => {
  showingLibrary = !showingLibrary;
  if (showingLibrary) {
    libBtn.style.borderColor = "#ff6b6b";
    if (!likedTracks.length) {
      trackListEl.innerHTML = "";
      statusEl.textContent = getSync()?.getUser()
        ? "No liked songs yet. Click ♥ on any track to save it."
        : "Sign in to save and sync your liked songs.";
      statusEl.style.display = "block";
    } else {
      statusEl.style.display = "none";
      renderTracks(likedTracks, "ytm");
    }
  } else {
    libBtn.style.borderColor = "#2e2e2e";
    trackListEl.innerHTML = "";
  }
});

function updateLibBadge() {
  libBtn.textContent = `♥ Liked (${likedTracks.length})`;
}

function isLiked(trackId) {
  return likedTracks.some((t) => String(t.id) === String(trackId));
}

async function toggleLike(trackObj, btnEl) {
  const sync = getSync();
  if (!sync?.getUser()) {
    alert("Please sign in first to save songs to your account.");
    return;
  }

  if (isLiked(trackObj.id)) {
    likedTracks = likedTracks.filter(
      (t) => String(t.id) !== String(trackObj.id),
    );
    btnEl.textContent = "♡";
    btnEl.style.color = "#888";
  } else {
    likedTracks.unshift(trackObj);
    btnEl.textContent = "♥";
    btnEl.style.color = "#ff6b6b";
  }

  updateLibBadge();
  if (showingLibrary) renderTracks(likedTracks, "ytm");
  await onPlaylistUpdate(likedTracks);
}

function formatTime(sec) {
  if (!sec || isNaN(sec)) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60)
    .toString()
    .padStart(2, "0");
  return `${m}:${s}`;
}

function getArtUrl(rawUrl) {
  if (!rawUrl) return "";
  if (rawUrl.startsWith("/api/music/art")) return rawUrl;
  return `/api/music/art?u=${encodeURIComponent(rawUrl)}`;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

searchForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const q = searchInput.value.trim();
  if (!q) return;

  showingLibrary = false;
  libBtn.style.borderColor = "#2e2e2e";
  statusEl.textContent = "Searching...";
  statusEl.style.display = "block";
  trackListEl.innerHTML = "";

  try {
    const res = await fetch(
      `/api/music/search?q=${encodeURIComponent(q)}&limit=25`,
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    const tracks = Array.isArray(data)
      ? data
      : data.items || data.tracks || data.results || [];

    if (!tracks.length) {
      statusEl.textContent = "No tracks found.";
      return;
    }

    statusEl.style.display = "none";
    renderTracks(tracks, data.source || "ytm");
  } catch (err) {
    console.error(err);
    statusEl.textContent = `Search failed (${err.message}). Check that the server is running.`;
  }
});

function renderTracks(tracks, defaultSource) {
  trackListEl.innerHTML = "";
  tracks.forEach((track) => {
    const title = track.title || track.name || "Unknown Title";
    const artist =
      Array.isArray(track.artists) && track.artists.length
        ? track.artists.map((a) => a.name || a).join(", ")
        : track.artist?.name || track.artist || "Unknown Artist";
    const duration = track.duration || 0;
    const source = track.source || defaultSource;
    const rawArt = track.artwork || track.album?.cover || track.cover || "";
    const artUrl = getArtUrl(rawArt);
    const liked = isLiked(track.id);

    const item = document.createElement("div");
    item.className = "track-item";
    item.innerHTML = `
      <img class="track-art" style="border-radius: 95%" src="${artUrl}" alt="" onerror="this.style.visibility='hidden'" />
      <div class="track-info">
        <div class="track-title">${escapeHtml(title)}</div>
        <div class="track-artist">${escapeHtml(artist)}</div>
      </div>
      <button type="button" class="like-btn" title="Save to Liked" style="background:none;border:none;font-size:17px;cursor:pointer;padding:4px 10px;color:${liked ? "#ff6b6b" : "#888"};">${liked ? "♥" : "♡"}</button>
      <div class="track-duration">${formatTime(duration)}</div>
    `;

    const likeBtn = item.querySelector(".like-btn");
    likeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleLike(
        { id: track.id, source, title, artist, duration, artwork: rawArt },
        likeBtn,
      );
    });

    item.addEventListener("click", () => {
      if (activeCard) activeCard.classList.remove("active");
      item.classList.add("active");
      activeCard = item;

      playTrack({
        id: track.id,
        source,
        title,
        artist,
        duration,
        artUrl,
      });
    });

    trackListEl.appendChild(item);
  });
}

function playTrack({ id, source, title, artist, duration, artUrl }) {
  playerTitle.textContent = title;
  playerArtist.textContent = "Loading stream...";
  playerArt.src = artUrl;
  playerArt.style.visibility = artUrl ? "visible" : "hidden";

  const params = new URLSearchParams({
    id: String(id ?? ""),
    source: source ?? "ytm",
    title: title ?? "",
    artist: artist ?? "",
    duration: String(duration ?? ""),
  });

  audio.src = `/api/music/stream?${params.toString()}`;
  audio
    .play()
    .then(() => {
      playerArtist.textContent = artist;
    })
    .catch((err) => {
      console.error("Playback error:", err);
      playerArtist.textContent = `Playback failed (${err.message})`;
    });
}

playPauseBtn.addEventListener("click", () => {
  if (!audio.src) return;
  if (audio.paused) {
    audio.play();
  } else {
    audio.pause();
  }
});

audio.addEventListener("play", () => {
  playPauseBtn.innerHTML = `<ion-icon name="pause"></ion-icon>`;
});

audio.addEventListener("pause", () => {
  playPauseBtn.innerHTML = `<ion-icon name="play"></ion-icon>`;
});

audio.addEventListener("timeupdate", () => {
  if (!audio.duration) return;
  seekBar.max = Math.floor(audio.duration);
  seekBar.value = Math.floor(audio.currentTime);
  currentTimeEl.textContent = formatTime(audio.currentTime);
  totalTimeEl.textContent = formatTime(audio.duration);
});

seekBar.addEventListener("input", () => {
  audio.currentTime = seekBar.value;
});

volumeBar.addEventListener("input", () => {
  audio.volume = volumeBar.value;
});

// Sync state on login/logout (works both standalone and inside parent iframe)
function handleAuthUser(user) {
  likedTracks = Array.isArray(user?.data?.playlists) ? user.data.playlists : [];
  updateLibBadge();
  if (showingLibrary) {
    if (likedTracks.length) {
      statusEl.style.display = "none";
      renderTracks(likedTracks, "ytm");
    } else {
      trackListEl.innerHTML = "";
      statusEl.textContent = user
        ? "No liked songs yet."
        : "Sign in to save and sync your liked songs.";
      statusEl.style.display = "block";
    }
  }
}

window.addEventListener("auth:change", (e) => handleAuthUser(e.detail));
if (window.parent && window.parent !== window) {
  window.parent.addEventListener("auth:change", (e) =>
    handleAuthUser(e.detail),
  );
}

// Hydrate immediately if already logged in before music.js loaded
const existingUser = getSync()?.getUser();
if (existingUser) handleAuthUser(existingUser);

async function onPlaylistUpdate(updatedPlaylists) {
  const sync = getSync();
  if (sync) await sync.save({ playlists: updatedPlaylists });
}
