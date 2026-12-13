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
audio.volume = volumeBar.value;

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

  statusEl.textContent = "Searching...";
  statusEl.style.display = "block";
  trackListEl.innerHTML = "";

  try {
    const res = await fetch(
      `/api/music/search?q=${encodeURIComponent(q)}&limit=25`,
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    // Supports both YTM (data.items) and Tidal (data.tracks)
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

    const item = document.createElement("div");
    item.className = "track-item";
    item.innerHTML = `
      <img class="track-art" style="border-radius: 95%" src="${artUrl}" alt="" onerror="this.style.visibility='hidden'" />
      <div class="track-info">
        <div class="track-title">${escapeHtml(title)}</div>
        <div class="track-artist">${escapeHtml(artist)}</div>
      </div>
      <div class="track-duration">${formatTime(duration)}</div>
    `;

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

window.addEventListener("auth:change", (e) => {
  const user = e.detail;
  if (user) {
  }
});

async function onPlaylistUpdate(updatedPlaylists) {
  await window.AccountSync.save({ playlists: updatedPlaylists });
}
