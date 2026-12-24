const FALLBACK_DATA = {
  welcomeMessage: "Armé este reproductor con tu discografía favorita de José Madero y el color de cada era.",
  letter: "Para ti, mi kiwi.\n\n— Con todo mi cariño",
  gallery: [
    "img/parati.jfif",
    "img/parati2.jpg",
    "img/parati3.jfif",
    "img/parati4.jfif",
    "img/parati5.jfif",
    "img/parati6.jfif",
    "img/parati7.jfif",
    "img/parati8.jfif",
    "img/parati9.jfif"
  ],
  albums: []
};

let APP_DATA = { ...FALLBACK_DATA };
const audio = document.getElementById("audio");
const views = {
  welcome: document.getElementById("viewWelcome"),
  albums: document.getElementById("viewAlbums"),
  album: document.getElementById("viewAlbum"),
  parati: document.getElementById("viewParaTi")
};
const btnBack = document.getElementById("btnBack");
const btnParaTi = document.getElementById("btnParaTi");
const seekBar = document.getElementById("seekBar");
const volBar = document.getElementById("volBar");
const btnMute = document.getElementById("btnMute");
const qtClock = document.getElementById("qtClock");

const nowPlayingModal = document.getElementById("nowPlayingModal");
const turntable = document.getElementById("turntable");
const vinylLabel = document.getElementById("vinylLabel");
const npSeekBar = document.getElementById("npSeekBar");
const npCurrentTime = document.getElementById("npCurrentTime");
const npDuration = document.getElementById("npDuration");

let currentAlbum = null;
let currentTrackIdx = -1;
let lastAudioError = "";
let isSeeking = false;
let pendingSeekRatio = null;
let pendingJumpDelta = 0;
let lastVolume = 1;
let currentBlobUrl = null;
let activeLoadId = 0;

let wheelSelectedIdx = 0;
let wheelAngleOffset = 0;

function hasValidDuration() {
  return typeof audio.duration === "number" && !Number.isNaN(audio.duration) && Number.isFinite(audio.duration) && audio.duration > 0;
}

function getMaxSeekableTime() {
  if (audio.seekable && audio.seekable.length > 0) {
    const end = audio.seekable.end(audio.seekable.length - 1);
    if (Number.isFinite(end) && end > 0) return end;
  }
  return hasValidDuration() ? audio.duration : null;
}

function formatTime(sec) {
  if (!sec || Number.isNaN(sec) || !Number.isFinite(sec)) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

function formatClock(sec) {
  if (!sec || Number.isNaN(sec) || !Number.isFinite(sec)) return "00:00:00";
  const h = Math.floor(sec / 3600).toString().padStart(2, "0");
  const m = Math.floor((sec % 3600) / 60).toString().padStart(2, "0");
  const s = Math.floor(sec % 60).toString().padStart(2, "0");
  return `${h}:${m}:${s}`;
}

function setAccent(hex) {
  const color = hex || "#c81d25";
  document.documentElement.style.setProperty("--accent", color);
  document.documentElement.style.setProperty("--accent-soft", color + "45");
}

function syncPlayUI(isPlaying) {
  document.getElementById("btnPlay").textContent = isPlaying ? "⏸" : "▶";
  document.getElementById("npPlay").textContent = isPlaying ? "⏸" : "▶";
  turntable.classList.toggle("is-playing", isPlaying);
}

function showView(name) {
  Object.values(views).forEach(v => v.classList.add("hidden"));
  views[name].classList.remove("hidden");
  btnBack.classList.toggle("hidden", name === "welcome" || name === "albums");
  if (name === "parati") {
    startLoveAnimation();
  }
}

function renderGallery() {
  const galleryEl = document.getElementById("paraTiGallery");
  if (!galleryEl) return;
  const photos = APP_DATA.gallery || [];
  galleryEl.innerHTML = photos
    .map(src => `<img src="${encodeURI(src)}" alt="Recuerdo" loading="lazy" />`)
    .join("");
}

function renderAlbums() {
  const grid = document.getElementById("albumGrid");
  grid.innerHTML = "";

  const albums = APP_DATA.albums || [];
  if (!albums.length) {
    grid.style.display = "";
    grid.innerHTML = `<div class="card" style="grid-column:1/-1;">
      <strong>No se pudo leer data.json</strong>
      <p style="color:var(--muted);margin-top:6px;">Revisa que el servidor local esté encendido (http://localhost:5500).</p>
    </div>`;
    return;
  }

  if (wheelSelectedIdx >= albums.length) wheelSelectedIdx = 0;

  grid.style.display = "block";
  grid.innerHTML = `
    <div class="wheel-layout">
      <div class="wheel-stage" id="wheelStage" title="Arrastra o usa la rueda para girar">
        <div class="wheel-arc-ring"></div>
      </div>
      <div class="wheel-inspector" id="wheelInspector"></div>
    </div>
  `;

  const stage = document.getElementById("wheelStage");
  const inspector = document.getElementById("wheelInspector");

  function drawWheel() {
    stage.querySelectorAll(".wheel-item").forEach(n => n.remove());
    const stepDeg = 34;
    const radiusX = 112;
    const radiusY = 135;

    albums.forEach((album, idx) => {
      const rel = idx - wheelSelectedIdx;
      const angleDeg = rel * stepDeg + wheelAngleOffset;
      const rad = (angleDeg * Math.PI) / 180;

      const x = Math.cos(rad) * radiusX - 66;
      const y = Math.sin(rad) * radiusY;
      const dist = Math.abs(rel);
      const scale = idx === wheelSelectedIdx ? 1.14 : Math.max(0.72, 1 - dist * 0.1);
      const opacity = dist > 3 ? 0 : Math.max(0.32, 1 - dist * 0.22);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "wheel-item" + (idx === wheelSelectedIdx ? " is-active" : "");
      btn.style.setProperty("--item-color", album.color || "#c81d25");
      btn.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
      btn.style.opacity = String(opacity);
      btn.setAttribute("aria-label", album.title);

      const thumb = album.cover || album.photo;
      btn.innerHTML = thumb
        ? `<img src="${encodeURI(thumb)}" alt="${album.title}" />`
        : `<span style="font-weight:800;">${album.title.slice(0, 2).toUpperCase()}</span>`;

      btn.onclick = () => {
        wheelSelectedIdx = idx;
        wheelAngleOffset = 0;
        setAccent(album.color || "#c81d25");
        drawWheel();
        drawInspector();
      };
      stage.appendChild(btn);
    });
  }

  function drawInspector() {
    const album = albums[wheelSelectedIdx];
    setAccent(album.color || "#c81d25");
    const thumb = album.cover || album.photo;
    const tracks = album.tracks || [];

    inspector.innerHTML = `
      <div class="wheel-card">
        ${thumb ? `<img class="wheel-cover" src="${encodeURI(thumb)}" alt="${album.title}" />` : ""}
        <div class="album-year">${album.year || ""} · ${tracks.length} pistas</div>
        <h3 class="album-title" style="font-size:20px;margin-top:2px;">${album.title}</h3>
        <p class="album-desc">${album.desc || ""}</p>
        <div style="display:flex;gap:8px;margin-top:10px;">
          <button class="btn accent" id="wheelOpenAlbum" type="button">Abrir álbum</button>
          <button class="btn" id="wheelPlayFirst" type="button">▶ Tocar 1ª</button>
        </div>
      </div>
      <div class="wheel-card wheel-tracks">
        ${tracks.map((t, i) => `<button class="wheel-track-btn" type="button" data-track="${i}">${i + 1}. ${t.title}</button>`).join("")}
      </div>
    `;

    document.getElementById("wheelOpenAlbum").onclick = () => openAlbum(album);
    document.getElementById("wheelPlayFirst").onclick = () => playTrack(album, 0);
    inspector.querySelectorAll("[data-track]").forEach(el => {
      el.onclick = () => playTrack(album, Number(el.dataset.track));
    });
  }

  let dragging = false;
  let startY = 0;

  stage.addEventListener("pointerdown", (e) => {
    dragging = true;
    startY = e.clientY;
    stage.setPointerCapture?.(e.pointerId);
  });

  stage.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    wheelAngleOffset = (e.clientY - startY) * 0.25;
    drawWheel();
  });

  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    const shift = Math.round(-wheelAngleOffset / 28);
    wheelSelectedIdx = Math.max(0, Math.min(albums.length - 1, wheelSelectedIdx + shift));
    wheelAngleOffset = 0;
    drawWheel();
    drawInspector();
  };

  stage.addEventListener("pointerup", endDrag);
  stage.addEventListener("pointercancel", endDrag);

  stage.addEventListener("wheel", (e) => {
    e.preventDefault();
    const dir = e.deltaY > 0 ? 1 : -1;
    wheelSelectedIdx = (wheelSelectedIdx + dir + albums.length) % albums.length;
    drawWheel();
    drawInspector();
  }, { passive: false });

  drawWheel();
  drawInspector();
}

function openAlbum(album) {
  currentAlbum = album;
  setAccent(album.color || "#c81d25");
  document.getElementById("albumTitle").textContent = album.title;
  document.getElementById("albumYear").textContent = album.year || "";
  document.getElementById("albumDesc").textContent = album.desc || "";

  const cover = document.getElementById("albumCover");
  const imgSrc = album.photo || album.cover;
  cover.innerHTML = imgSrc
    ? `<img src="${encodeURI(imgSrc)}" alt="${album.title}" />`
    : album.title.slice(0, 2).toUpperCase();

  const list = document.getElementById("trackList");
  list.innerHTML = "";
  (album.tracks || []).forEach((track, idx) => {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "track" + (currentAlbum?.id === album.id && currentTrackIdx === idx ? " active" : "");
    el.innerHTML = `<span>${idx + 1}. ${track.title}</span><span style="color:var(--muted);font-size:13px;">${track.duration || ""}</span>`;
    el.onclick = () => playTrack(album, idx);
    list.appendChild(el);
  });

  showView("album");
}

function updateNowPlayingInfo(album, track) {
  document.getElementById("npAlbumBadge").textContent = `${album.title} · ${album.year || ""}`;
  document.getElementById("npTitle").textContent = track.title;
  document.getElementById("npArtist").textContent = "José Madero";

  const imgSrc = album.cover || album.photo;
  vinylLabel.innerHTML = imgSrc
    ? `<img src="${encodeURI(imgSrc)}" alt="${album.title}" />`
    : `<span class="vinyl-fallback">${album.title.slice(0, 2).toUpperCase()}</span>`;
}

function resetSeekUI() {
  seekBar.value = 0;
  npSeekBar.value = 0;
  qtClock.textContent = "00:00:00";
  npCurrentTime.textContent = "0:00";
  npDuration.textContent = "0:00";
  pendingSeekRatio = null;
  pendingJumpDelta = 0;
  isSeeking = false;
}

function releaseBlobUrl() {
  if (currentBlobUrl) {
    URL.revokeObjectURL(currentBlobUrl);
    currentBlobUrl = null;
  }
}

async function playTrack(album, idx) {
  currentAlbum = album;
  currentTrackIdx = idx;
  lastAudioError = "";
  resetSeekUI();
  setAccent(album.color || "#c81d25");
  const track = album.tracks[idx];
  const loadId = ++activeLoadId;

  document.getElementById("nowTitle").textContent = track.title;
  document.getElementById("nowAlbum").textContent = `${album.title} (${album.year || ""}) · Cargando...`;
  updateNowPlayingInfo(album, track);

  if (!views.album.classList.contains("hidden")) {
    openAlbum(album);
  }

  if (!track.audio) {
    audio.removeAttribute("src");
    syncPlayUI(false);
    return;
  }

  const encodedUrl = encodeURI(track.audio);

  try {
    const res = await fetch(encodedUrl);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const blob = await res.blob();
    if (loadId !== activeLoadId) return;

    releaseBlobUrl();
    currentBlobUrl = URL.createObjectURL(blob);
    audio.src = currentBlobUrl;
    audio.load();
    await audio.play();
    syncPlayUI(true);
    document.getElementById("nowAlbum").textContent = `${album.title} (${album.year || ""})`;
  } catch (_) {
    if (loadId !== activeLoadId) return;
    releaseBlobUrl();
    audio.src = encodedUrl;
    audio.load();
    audio.play()
      .then(() => {
        syncPlayUI(true);
        document.getElementById("nowAlbum").textContent = `${album.title} (${album.year || ""})`;
      })
      .catch(() => syncPlayUI(false));
  }
}

audio.onerror = () => {
  syncPlayUI(false);
  const track = currentAlbum?.tracks?.[currentTrackIdx];
  const errCode = audio.error?.code;
  lastAudioError = errCode === 4 ? "Formato no soportado o archivo dañado" : "Archivo no encontrado";
  document.getElementById("nowAlbum").textContent = `${lastAudioError}${track ? ` · ${track.audio}` : ""}`;
  document.getElementById("npArtist").textContent = `José Madero · ${lastAudioError}`;
};

audio.oncanplay = () => {
  if (!lastAudioError && currentAlbum) {
    document.getElementById("nowAlbum").textContent = `${currentAlbum.title} (${currentAlbum.year || ""})`;
    document.getElementById("npArtist").textContent = "José Madero";
  }
};

function togglePlay() {
  if (!audio.src) return;
  if (audio.paused) {
    audio.play().then(() => syncPlayUI(true)).catch(() => {});
  } else {
    audio.pause();
    syncPlayUI(false);
  }
}

function prevTrack() {
  if (!currentAlbum?.tracks?.length) return;
  const nextIdx = (currentTrackIdx - 1 + currentAlbum.tracks.length) % currentAlbum.tracks.length;
  playTrack(currentAlbum, nextIdx);
}

function nextTrack() {
  if (!currentAlbum?.tracks?.length) return;
  const nextIdx = (currentTrackIdx + 1) % currentAlbum.tracks.length;
  playTrack(currentAlbum, nextIdx);
}

function setAudioTime(target) {
  const maxEnd = getMaxSeekableTime();
  const safeTarget = maxEnd !== null
    ? Math.max(0, Math.min(maxEnd - 0.05, target))
    : Math.max(0, target);

  try {
    audio.currentTime = safeTarget;
  } catch (_) {}

  qtClock.textContent = formatClock(safeTarget);
  npCurrentTime.textContent = formatTime(safeTarget);
  if (hasValidDuration()) {
    const val = Math.round((safeTarget / audio.duration) * 1000);
    seekBar.value = val;
    npSeekBar.value = val;
  }
}

function jumpSeconds(delta) {
  if (!audio.src) return;
  const current = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
  const maxEnd = getMaxSeekableTime();

  if (maxEnd === null && audio.readyState < 1) {
    pendingJumpDelta += delta;
    return;
  }

  const target = maxEnd !== null
    ? Math.max(0, Math.min(maxEnd - 0.05, current + delta))
    : Math.max(0, current + delta);

  setAudioTime(target);
}

function applySeekRatio(ratio, commit) {
  const clamped = Math.max(0, Math.min(1, ratio));
  const maxVal = Number(seekBar.max || 1000);
  const scaled = Math.round(clamped * maxVal);
  seekBar.value = scaled;
  npSeekBar.value = scaled;

  const total = getMaxSeekableTime();
  if (total !== null) {
    const target = clamped * total;
    qtClock.textContent = formatClock(target);
    npCurrentTime.textContent = formatTime(target);
    if (commit) {
      pendingSeekRatio = null;
      setAudioTime(target);
    }
  } else if (commit) {
    pendingSeekRatio = clamped;
  }
}

function ratioFromClientX(inputEl, clientX) {
  const rect = inputEl.getBoundingClientRect();
  if (!rect.width) return Number(inputEl.value) / Number(inputEl.max || 1000);
  return (clientX - rect.left) / rect.width;
}

function bindScrubber(inputEl) {
  let activePointerId = null;

  const onPointerDown = (e) => {
    e.stopPropagation();
    activePointerId = e.pointerId;
    isSeeking = true;
    try { inputEl.setPointerCapture(e.pointerId); } catch (_) {}
    applySeekRatio(ratioFromClientX(inputEl, e.clientX), false);
  };

  const onPointerMove = (e) => {
    if (!isSeeking || (activePointerId !== null && e.pointerId !== activePointerId)) return;
    e.stopPropagation();
    applySeekRatio(ratioFromClientX(inputEl, e.clientX), false);
  };

  const finishPointerSeek = (e, commit) => {
    if (!isSeeking) return;
    if (e) e.stopPropagation();
    const ratio = e && typeof e.clientX === "number"
      ? ratioFromClientX(inputEl, e.clientX)
      : Number(inputEl.value) / Number(inputEl.max || 1000);
    applySeekRatio(ratio, commit);
    isSeeking = false;
    activePointerId = null;
  };

  inputEl.addEventListener("pointerdown", onPointerDown);
  inputEl.addEventListener("pointermove", onPointerMove);
  inputEl.addEventListener("pointerup", (e) => finishPointerSeek(e, true));
  inputEl.addEventListener("pointercancel", (e) => finishPointerSeek(e, false));

  inputEl.addEventListener("input", (e) => {
    e.stopPropagation();
    const ratio = Number(inputEl.value) / Number(inputEl.max || 1000);
    applySeekRatio(ratio, !isSeeking);
  });

  inputEl.addEventListener("change", (e) => {
    e.stopPropagation();
    const ratio = Number(inputEl.value) / Number(inputEl.max || 1000);
    applySeekRatio(ratio, true);
    isSeeking = false;
    activePointerId = null;
  });
}

bindScrubber(seekBar);
bindScrubber(npSeekBar);

function syncVolumeUI() {
  const muted = audio.muted || audio.volume === 0;
  btnMute.textContent = muted ? "🔇" : "🔊";
  volBar.value = muted ? 0 : Math.round(audio.volume * 100);
}

volBar.addEventListener("input", (e) => {
  e.stopPropagation();
  const v = Math.max(0, Math.min(1, Number(volBar.value) / 100));
  audio.volume = v;
  audio.muted = v === 0;
  if (v > 0) lastVolume = v;
  syncVolumeUI();
});

btnMute.addEventListener("click", (e) => {
  e.stopPropagation();
  if (audio.muted || audio.volume === 0) {
    audio.muted = false;
    audio.volume = lastVolume || 1;
  } else {
    lastVolume = audio.volume || 1;
    audio.muted = true;
  }
  syncVolumeUI();
});

const LOVE_WORDS = [
  "Te amo", "Je t'aime", "Eu te amo", "I love you", "我爱你", "Ti amo",
  "Ich liebe dich", "愛してる", "사랑해", "T'estimo", "Ik hou van jou", "Jag älskar dig"
];

let loveMode = "rose";
let loveParticles = [];
let loveRafId = null;

function buildLoveParticles(canvas) {
  const cx = canvas.width / 2;
  const cy = canvas.height / 2 + 12;
  const count = 160;
  loveParticles = [];

  for (let i = 0; i < count; i++) {
    const t = (i / count) * Math.PI * 2;
    let tx = cx;
    let ty = cy;
    let isStem = false;

    if (loveMode === "heart") {
      const scale = 8.2;
      tx = cx + scale * 16 * Math.pow(Math.sin(t), 3);
      ty = cy - scale * (
        13 * Math.cos(t) -
        5 * Math.cos(2 * t) -
        2 * Math.cos(3 * t) -
        Math.cos(4 * t)
      ) - 10;
    } else {
      if (i > count * 0.86) {
        isStem = true;
        const p = (i - count * 0.86) / (count * 0.14);
        tx = cx + Math.sin(p * 4) * 6;
        ty = cy + 28 + p * 105;
      } else {
        const k = 5;
        const r = 112 * Math.cos(k * t * 0.5) * (0.45 + 0.55 * Math.abs(Math.sin(t * 2)));
        tx = cx + Math.cos(t) * r;
        ty = cy - 18 + Math.sin(t) * r * 0.85;
      }
    }

    loveParticles.push({
      word: LOVE_WORDS[i % LOVE_WORDS.length],
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      tx,
      ty,
      isStem,
      size: isStem ? 10 : (9 + (i % 5)),
      phase: Math.random() * Math.PI * 2
    });
  }
}

function startLoveAnimation() {
  const canvas = document.getElementById("loveCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (loveRafId) cancelAnimationFrame(loveRafId);
  buildLoveParticles(canvas);

  let tick = 0;
  function frame() {
    tick += 0.03;
    ctx.fillStyle = "rgba(5, 5, 8, 0.28)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    loveParticles.forEach(p => {
      p.x += (p.tx - p.x) * 0.06;
      p.y += (p.ty - p.y) * 0.06;

      const pulse = 0.65 + 0.35 * Math.sin(tick + p.phase);
      ctx.font = `${p.size}px system-ui, sans-serif`;
      ctx.fillStyle = p.isStem
        ? `rgba(74, 222, 128, ${pulse})`
        : `rgba(255, 110, 165, ${pulse})`;
      ctx.fillText(p.word, p.x, p.y);
    });

    loveRafId = requestAnimationFrame(frame);
  }
  frame();
}

document.getElementById("modeRose").addEventListener("click", () => {
  loveMode = "rose";
  document.getElementById("modeRose").classList.add("active");
  document.getElementById("modeHeart").classList.remove("active");
  startLoveAnimation();
});

document.getElementById("modeHeart").addEventListener("click", () => {
  loveMode = "heart";
  document.getElementById("modeHeart").classList.add("active");
  document.getElementById("modeRose").classList.remove("active");
  startLoveAnimation();
});

document.getElementById("btnEnter").addEventListener("click", () => {
  renderAlbums();
  showView("albums");
});

btnBack.addEventListener("click", () => {
  setAccent("#c81d25");
  showView("albums");
});

btnParaTi.addEventListener("click", () => {
  renderGallery();
  showView(views.parati.classList.contains("hidden") ? "parati" : "albums");
  btnBack.classList.remove("hidden");
});

document.getElementById("btnPlay").addEventListener("click", (e) => { e.stopPropagation(); togglePlay(); });
document.getElementById("btnPrev").addEventListener("click", (e) => { e.stopPropagation(); prevTrack(); });
document.getElementById("btnNext").addEventListener("click", (e) => { e.stopPropagation(); nextTrack(); });
document.getElementById("btnRew").addEventListener("click", (e) => { e.stopPropagation(); jumpSeconds(-10); });
document.getElementById("btnFwd").addEventListener("click", (e) => { e.stopPropagation(); jumpSeconds(10); });

document.getElementById("npPlay").addEventListener("click", togglePlay);
document.getElementById("npPrev").addEventListener("click", prevTrack);
document.getElementById("npNext").addEventListener("click", nextTrack);

const openNP = () => {
  if (!currentAlbum || currentTrackIdx < 0) return;
  nowPlayingModal.classList.remove("hidden");
};

document.getElementById("openNowPlaying").addEventListener("click", openNP);
document.getElementById("btnOpenNPFromDock").addEventListener("click", (e) => {
  e.stopPropagation();
  openNP();
});

document.getElementById("btnCloseNP").addEventListener("click", () => {
  nowPlayingModal.classList.add("hidden");
});

function syncDurationAndSeek() {
  if (hasValidDuration()) {
    npDuration.textContent = formatTime(audio.duration);
    if (pendingSeekRatio !== null) {
      applySeekRatio(pendingSeekRatio, true);
    }
    if (pendingJumpDelta !== 0) {
      const delta = pendingJumpDelta;
      pendingJumpDelta = 0;
      jumpSeconds(delta);
    }
  }
}

audio.addEventListener("loadedmetadata", syncDurationAndSeek);
audio.addEventListener("durationchange", syncDurationAndSeek);

audio.ontimeupdate = () => {
  if (!hasValidDuration() || isSeeking) return;
  const val = Math.round((audio.currentTime / audio.duration) * 1000);
  seekBar.value = val;
  npSeekBar.value = val;
  qtClock.textContent = formatClock(audio.currentTime);
  npCurrentTime.textContent = formatTime(audio.currentTime);
  npDuration.textContent = formatTime(audio.duration);
};

audio.onplay = () => syncPlayUI(true);
audio.onpause = () => syncPlayUI(false);
audio.onended = nextTrack;

fetch("./data.json")
  .then(res => {
    if (!res.ok) throw new Error("HTTP " + res.status);
    return res.json();
  })
  .then(data => {
    APP_DATA = data;
    if (data.welcomeMessage) document.getElementById("welcomeText").textContent = data.welcomeMessage;
    if (data.letter) document.getElementById("letterText").textContent = data.letter;
    renderGallery();
  })
  .catch(() => {
    document.getElementById("welcomeText").textContent = FALLBACK_DATA.welcomeMessage;
    document.getElementById("letterText").textContent = FALLBACK_DATA.letter;
    renderGallery();
  });