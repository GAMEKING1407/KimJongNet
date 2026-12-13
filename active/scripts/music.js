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
let currentRequest = 0;

audio.volume = Number(volumeBar.value);

function formatTime(sec) {
  if (!Number.isFinite(sec)) return "0:00";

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

searchForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  const q = searchInput.value.trim();
  if (!q) return;

  const requestId = ++currentRequest;

  statusEl.textContent = "Searching...";
  statusEl.style.display = "block";
  trackListEl.replaceChildren();

  try {
    const res = await fetch(
      `/api/music/search?q=${encodeURIComponent(q)}&limit=25`,
    );

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const data = await res.json();

    if (requestId !== currentRequest) return;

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
    if (requestId !== currentRequest) return;

    console.error(err);
    statusEl.textContent = `Search failed: ${err.message}`;
  }
});

function renderTracks(tracks, defaultSource) {
  trackListEl.replaceChildren();

  tracks.forEach((track) => {
    const title = track.title || track.name || "Unknown Title";

    const artist =
      Array.isArray(track.artists) && track.artists.length
        ? track.artists.map((a) => a.name || a).join(", ")
        : track.artist?.name || track.artist || "Unknown Artist";

    const duration = Number(track.duration) || 0;
    const source = track.source || defaultSource;

    const rawArt = track.artwork || track.album?.cover || track.cover || "";

    const artUrl = getArtUrl(rawArt);

    const item = document.createElement("button");
    item.type = "button";
    item.className = "track-item";

    const img = document.createElement("img");
    img.className = "track-art";
    img.alt = "";
    img.src = artUrl;

    img.addEventListener("error", () => {
      img.hidden = true;
    });

    const info = document.createElement("div");
    info.className = "track-info";

    const titleEl = document.createElement("div");
    titleEl.className = "track-title";
    titleEl.textContent = title;

    const artistEl = document.createElement("div");
    artistEl.className = "track-artist";
    artistEl.textContent = artist;

    info.append(titleEl, artistEl);

    const durationEl = document.createElement("span");
    durationEl.className = "track-duration";
    durationEl.textContent = formatTime(duration);

    item.append(img, info, durationEl);

    item.addEventListener("click", () => {
      if (activeCard) {
        activeCard.classList.remove("active");
      }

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

async function playTrack({ id, source, title, artist, duration, artUrl }) {
  playerTitle.textContent = title;
  playerArtist.textContent = "Loading...";

  playerArt.hidden = !artUrl;

  if (artUrl) {
    playerArt.src = artUrl;
  }

  const params = new URLSearchParams({
    id: String(id ?? ""),
    source: source ?? "ytm",
    title: title ?? "",
    artist: artist ?? "",
    duration: String(duration ?? ""),
  });

  audio.src = `/api/music/stream?${params.toString()}`;

  try {
    await audio.play();
    playerArtist.textContent = artist;
  } catch (err) {
    console.error("Playback error:", err);
    playerArtist.textContent = "Playback unavailable";
  }
}

playPauseBtn.addEventListener("click", async () => {
  if (!audio.src) return;

  if (audio.paused) {
    try {
      await audio.play();
    } catch (err) {
      console.error(err);
    }
  } else {
    audio.pause();
  }
});

audio.addEventListener("play", () => {
  playPauseBtn.textContent = "⏸";
});

audio.addEventListener("pause", () => {
  playPauseBtn.textContent = "▶";
});

audio.addEventListener("timeupdate", () => {
  if (!Number.isFinite(audio.duration)) return;

  seekBar.max = Math.floor(audio.duration);
  seekBar.value = Math.floor(audio.currentTime);

  currentTimeEl.textContent = formatTime(audio.currentTime);
  totalTimeEl.textContent = formatTime(audio.duration);
});

audio.addEventListener("loadedmetadata", () => {
  totalTimeEl.textContent = formatTime(audio.duration);
});

seekBar.addEventListener("input", () => {
  if (Number.isFinite(audio.duration)) {
    audio.currentTime = Number(seekBar.value);
  }
});

volumeBar.addEventListener("input", () => {
  audio.volume = Number(volumeBar.value);
});

audio.addEventListener("ended", () => {
  playPauseBtn.textContent = "▶";
});
