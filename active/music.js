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
const loopBtn = document.getElementById("loopBtn");

// State
let loopMode = localStorage.getItem("musicLoopMode") || "off";
let shuffleEnabled = localStorage.getItem("musicShuffle") === "true";

let currentTrackList = [];
let currentTrackIndex = -1;
let activeCard = null;
let isSearching = false;

// Volume
audio.volume = Number(volumeBar.value);

// --------------------------------------------------
// UTILITIES
// --------------------------------------------------

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return "0:00";
  }

  const minutes = Math.floor(seconds / 60);
  const remaining = Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0");

  return `${minutes}:${remaining}`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function getArtUrl(rawUrl) {
  if (!rawUrl) return "";

  return `/api/music/art?u=${encodeURIComponent(rawUrl)}`;
}

function getArtist(track) {
  if (Array.isArray(track.artists) && track.artists.length) {
    return track.artists.map((artist) => artist.name || artist).join(", ");
  }

  return track.artist?.name || track.artist || "Unknown Artist";
}

function getTitle(track) {
  return track.title || track.name || "Unknown Title";
}

// --------------------------------------------------
// LOOP
// --------------------------------------------------

function updateLoopUI() {
  if (!loopBtn) return;

  loopBtn.classList.remove("active", "loop-one");

  audio.loop = loopMode === "one";

  if (loopMode === "all") {
    loopBtn.classList.add("active");
    loopBtn.title = "Loop: All";
  } else if (loopMode === "one") {
    loopBtn.classList.add("active", "loop-one");
    loopBtn.title = "Loop: Current Track";
  } else {
    loopBtn.title = "Loop: Off";
  }
}

updateLoopUI();

loopBtn?.addEventListener("click", () => {
  if (loopMode === "off") {
    loopMode = "all";
  } else if (loopMode === "all") {
    loopMode = "one";
  } else {
    loopMode = "off";
  }

  localStorage.setItem("musicLoopMode", loopMode);
  updateLoopUI();
});

// --------------------------------------------------
// SHUFFLE
// --------------------------------------------------

function updateShuffleUI() {
  const shuffleBtn = document.getElementById("shuffleBtn");

  if (!shuffleBtn) return;

  shuffleBtn.classList.toggle("active", shuffleEnabled);
  shuffleBtn.title = shuffleEnabled ? "Shuffle: On" : "Shuffle: Off";
}

document.getElementById("shuffleBtn")?.addEventListener("click", () => {
  shuffleEnabled = !shuffleEnabled;

  localStorage.setItem("musicShuffle", String(shuffleEnabled));

  updateShuffleUI();
});

updateShuffleUI();

// --------------------------------------------------
// TRACK NAVIGATION
// --------------------------------------------------

function getNextTrackIndex() {
  if (!currentTrackList.length) return -1;

  if (shuffleEnabled && currentTrackList.length > 1) {
    let nextIndex;

    do {
      nextIndex = Math.floor(Math.random() * currentTrackList.length);
    } while (nextIndex === currentTrackIndex);

    return nextIndex;
  }

  const nextIndex = currentTrackIndex + 1;

  if (nextIndex >= currentTrackList.length) {
    return loopMode === "all" ? 0 : -1;
  }

  return nextIndex;
}

function nextTrack() {
  const index = getNextTrackIndex();

  if (index === -1) {
    playerArtist.textContent = "End of playlist";
    return;
  }

  playTrackAt(index);
}

function previousTrack() {
  if (!currentTrackList.length) return;

  // Restart current track if it has played for more than 3 seconds.
  if (audio.currentTime > 3) {
    audio.currentTime = 0;
    return;
  }

  let index = currentTrackIndex - 1;

  if (index < 0) {
    index = loopMode === "all" ? currentTrackList.length - 1 : 0;
  }

  playTrackAt(index);
}

// Existing HTML can optionally have these buttons:
// <button id="previousBtn">Previous</button>
// <button id="nextBtn">Next</button>

document
  .getElementById("previousBtn")
  ?.addEventListener("click", previousTrack);

document.getElementById("nextBtn")?.addEventListener("click", nextTrack);

// --------------------------------------------------
// SEARCH
// --------------------------------------------------

searchForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const query = searchInput.value.trim();

  if (!query || isSearching) return;

  isSearching = true;

  statusEl.textContent = "Searching...";
  statusEl.style.display = "block";

  trackListEl.innerHTML = "";

  try {
    const response = await fetch(
      `/api/music/search?q=${encodeURIComponent(query)}&limit=25`,
    );

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();

    const tracks = Array.isArray(data)
      ? data
      : data.items || data.tracks || data.results || [];

    if (!Array.isArray(tracks) || !tracks.length) {
      statusEl.textContent = "No tracks found.";
      return;
    }

    statusEl.style.display = "none";

    renderTracks(tracks, data.source || "ytm");
  } catch (error) {
    console.error("Music search error:", error);

    statusEl.textContent = `Search failed (${error.message}). Check that the server is running.`;
  } finally {
    isSearching = false;
  }
});

// --------------------------------------------------
// RENDER TRACKS
// --------------------------------------------------

function renderTracks(tracks, defaultSource = "ytm") {
  trackListEl.innerHTML = "";

  currentTrackList = tracks;

  currentTrackIndex = -1;
  activeCard = null;

  tracks.forEach((track, index) => {
    const title = getTitle(track);
    const artist = getArtist(track);
    const duration = Number(track.duration) || 0;

    const source = track.source || defaultSource;

    const rawArt = track.artwork || track.album?.cover || track.cover || "";

    const artUrl = getArtUrl(rawArt);

    const item = document.createElement("div");

    item.className = "track-item";

    item.innerHTML = `
      <img
        class="track-art"
        src="${escapeHtml(artUrl)}"
        alt=""
        onerror="this.style.visibility='hidden'"
      />

      <div class="track-info">
        <div class="track-title">
          ${escapeHtml(title)}
        </div>

        <div class="track-artist">
          ${escapeHtml(artist)}
        </div>
      </div>

      <div class="track-duration">
        ${formatTime(duration)}
      </div>
    `;

    item.addEventListener("click", () => {
      playTrackAt(index);
    });

    trackListEl.appendChild(item);
  });
}

// --------------------------------------------------
// PLAY TRACK BY INDEX
// --------------------------------------------------

function playTrackAt(index) {
  if (index < 0 || index >= currentTrackList.length) {
    return;
  }

  const track = currentTrackList[index];

  currentTrackIndex = index;

  if (activeCard) {
    activeCard.classList.remove("active");
  }

  const items = trackListEl.querySelectorAll(".track-item");

  activeCard = items[index] || null;

  activeCard?.classList.add("active");

  const title = getTitle(track);
  const artist = getArtist(track);

  const duration = Number(track.duration) || 0;

  const rawArt = track.artwork || track.album?.cover || track.cover || "";

  const artUrl = getArtUrl(rawArt);

  playTrack({
    id: track.id,
    source: track.source || "ytm",
    title,
    artist,
    duration,
    artUrl,
  });
}

// --------------------------------------------------
// PLAYBACK
// --------------------------------------------------

function playTrack({ id, source, title, artist, duration, artUrl }) {
  playerTitle.textContent = title;
  playerArtist.textContent = "Loading stream...";

  playerArt.hidden = false;
  playerArt.style.visibility = artUrl ? "visible" : "hidden";
  playerArt.src = artUrl || "";

  seekBar.value = 0;
  currentTimeEl.textContent = "0:00";
  totalTimeEl.textContent = formatTime(duration);

  const params = new URLSearchParams({
    id: String(id ?? ""),
    source: source || "ytm",
    title: title || "",
    artist: artist || "",
    duration: String(duration || ""),
  });

  audio.src = `/api/music/stream?${params.toString()}`;

  audio.load();

  audio
    .play()
    .then(() => {
      playerArtist.textContent = artist;
    })
    .catch((error) => {
      console.error("Playback error:", error);

      playerArtist.textContent = `Playback failed (${error.message})`;
    });
}

// --------------------------------------------------
// PLAY / PAUSE
// --------------------------------------------------

playPauseBtn.addEventListener("click", async () => {
  if (!audio.src) return;

  if (audio.paused) {
    try {
      await audio.play();
    } catch (error) {
      console.error("Playback error:", error);
    }
  } else {
    audio.pause();
  }
});

audio.addEventListener("play", () => {
  playPauseBtn.innerHTML = `<ion-icon name="pause-outline"></ion-icon>`;
});

audio.addEventListener("pause", () => {
  playPauseBtn.innerHTML = `<ion-icon name="play-outline"></ion-icon>`;
});

audio.addEventListener("error", () => {
  if (!audio.src) return;

  console.error("Audio error:", audio.error);

  playerArtist.textContent = "Unable to load audio.";
});

// --------------------------------------------------
// AUTO ADVANCE
// --------------------------------------------------

audio.addEventListener("ended", () => {
  if (loopMode === "one") return;

  if (loopMode === "all" || shuffleEnabled) {
    nextTrack();
  } else if (currentTrackIndex < currentTrackList.length - 1) {
    nextTrack();
  } else {
    playerArtist.textContent = "Finished playing";
  }
});

// --------------------------------------------------
// SEEK BAR
// --------------------------------------------------

audio.addEventListener("loadedmetadata", () => {
  if (!Number.isFinite(audio.duration)) return;

  seekBar.max = Math.floor(audio.duration);
  totalTimeEl.textContent = formatTime(audio.duration);
});

audio.addEventListener("timeupdate", () => {
  if (!Number.isFinite(audio.duration)) return;

  seekBar.max = Math.floor(audio.duration);
  seekBar.value = Math.floor(audio.currentTime);

  currentTimeEl.textContent = formatTime(audio.currentTime);
  totalTimeEl.textContent = formatTime(audio.duration);
});

seekBar.addEventListener("input", () => {
  audio.currentTime = Number(seekBar.value);
});

// --------------------------------------------------
// VOLUME
// --------------------------------------------------

volumeBar.addEventListener("input", () => {
  audio.volume = Number(volumeBar.value);
});

// --------------------------------------------------
// KEYBOARD SHORTCUTS
// --------------------------------------------------

document.addEventListener("keydown", (event) => {
  const tag = event.target.tagName;

  if (tag === "INPUT" || tag === "TEXTAREA" || event.target.isContentEditable) {
    return;
  }

  if (event.code === "Space") {
    event.preventDefault();
    playPauseBtn.click();
  }

  if (event.code === "ArrowRight") {
    audio.currentTime = Math.min(
      audio.currentTime + 5,
      audio.duration || audio.currentTime + 5,
    );
  }

  if (event.code === "ArrowLeft") {
    audio.currentTime = Math.max(audio.currentTime - 5, 0);
  }

  if (event.code === "ArrowUp") {
    event.preventDefault();

    audio.volume = Math.min(audio.volume + 0.05, 1);
    volumeBar.value = audio.volume;
  }

  if (event.code === "ArrowDown") {
    event.preventDefault();

    audio.volume = Math.max(audio.volume - 0.05, 0);
    volumeBar.value = audio.volume;
  }

  if (event.code === "KeyN") {
    nextTrack();
  }

  if (event.code === "KeyP") {
    previousTrack();
  }
});

// --------------------------------------------------
// ACCOUNT SYNC
// --------------------------------------------------

window.addEventListener("auth:change", (event) => {
  const user = event.detail;

  if (user) {
    console.log("Music player: user authenticated");
  }
});

async function onPlaylistUpdate(updatedPlaylists) {
  if (!window.AccountSync?.save) {
    console.warn("AccountSync is unavailable.");
    return;
  }

  try {
    await window.AccountSync.save({
      playlists: updatedPlaylists,
    });
  } catch (error) {
    console.error("Playlist sync failed:", error);
  }
}
