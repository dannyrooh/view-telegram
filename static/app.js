let allVideos = [];
let currentFilter = "all";
let authStep = "code";
let progressInterval = null;
let activeDownloads = new Set();

document.addEventListener("DOMContentLoaded", () => {
    checkAuth();
});

async function checkAuth() {
    try {
        const res = await fetch("/api/auth/status");
        const data = await res.json();
        if (data.authenticated) {
            loadVideos();
        } else if (data.needs === "code") {
            showAuthModal("code");
        } else {
            showAuthModal("code");
        }
    } catch (e) {
        console.error("Auth check failed:", e);
    }
}

function showAuthModal(step) {
    authStep = step;
    const modal = document.getElementById("auth-modal");
    const msg = document.getElementById("auth-message");
    const input = document.getElementById("auth-input");

    modal.style.display = "flex";
    if (step === "code") {
        msg.textContent = "Digite o codigo enviado ao seu Telegram:";
        input.placeholder = "Codigo de verificacao";
    } else {
        msg.textContent = "Digite sua senha 2FA:";
        input.placeholder = "Senha 2FA";
        input.type = "password";
    }
    input.value = "";
    input.focus();
}

async function submitAuth() {
    const input = document.getElementById("auth-input");
    const value = input.value.trim();
    if (!value) return;

    const body = authStep === "code" ? { code: value } : { password: value };
    try {
        const res = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        const data = await res.json();
        if (data.success) {
            document.getElementById("auth-modal").style.display = "none";
            loadVideos();
        } else if (data.needs === "password") {
            showAuthModal("password");
        } else {
            alert("Erro: " + (data.error || "Falha na autenticacao"));
        }
    } catch (e) {
        alert("Erro de conexao: " + e.message);
    }
}

async function loadVideos() {
    const res = await fetch("/api/videos");
    allVideos = await res.json();
    if (allVideos.length === 0) {
        document.getElementById("empty-state").style.display = "block";
    } else {
        document.getElementById("empty-state").style.display = "none";
    }
    renderVideos();
}

async function fetchVideos() {
    const btn = document.getElementById("btn-fetch");
    btn.disabled = true;
    btn.textContent = "Buscando...";
    document.getElementById("loading").style.display = "block";
    document.getElementById("video-grid").innerHTML = "";

    try {
        const res = await fetch("/api/videos/fetch");
        const data = await res.json();
        if (data.success) {
            allVideos = data.videos;
            document.getElementById("empty-state").style.display = allVideos.length === 0 ? "block" : "none";
            renderVideos();
        } else {
            alert("Erro: " + data.error);
        }
    } catch (e) {
        alert("Erro ao buscar videos: " + e.message);
    } finally {
        btn.disabled = false;
        btn.textContent = "Atualizar Videos";
        document.getElementById("loading").style.display = "none";
    }
}

function filterVideos(filter, el) {
    currentFilter = filter;
    document.querySelectorAll(".filter").forEach(b => b.classList.remove("active"));
    if (el) el.classList.add("active");
    renderVideos();
}

function renderVideos() {
    const grid = document.getElementById("video-grid");
    let filtered = allVideos;

    if (currentFilter === "watched") {
        filtered = allVideos.filter(v => v.watched);
    } else if (currentFilter === "unwatched") {
        filtered = allVideos.filter(v => !v.watched);
    }

    const isDownloading = (id) => activeDownloads.has(id);

    grid.innerHTML = filtered.map(v => `
        <div class="video-card ${v.watched ? 'watched' : ''}" id="card-${v.message_id}">
            <div class="video-thumb" onclick="playVideo(${v.message_id})">
                <span class="play-icon">&#9654;</span>
                ${v.duration ? `<span class="duration">${formatDuration(v.duration)}</span>` : ''}
            </div>
            <div class="video-info">
                <h3>
                    ${escapeHtml(v.file_name)}
                    ${v.watched ? '<span class="status-badge watched">Assistido</span>' : ''}
                    ${v.downloaded ? '<span class="status-badge downloaded">Baixado</span>' : ''}
                </h3>
                <div class="video-meta">
                    <span>${formatSize(v.file_size)}</span>
                    <span>${formatDate(v.date)}</span>
                </div>
                ${isDownloading(v.message_id) ? `
                    <div class="download-status">
                        <div class="progress-bar">
                            <div class="fill" id="progress-${v.message_id}" style="width: 0%"></div>
                        </div>
                        <span class="pct-text" id="pct-${v.message_id}">0%</span>
                    </div>
                ` : ''}
                <div class="video-actions">
                    <button class="btn-watch ${v.watched ? 'watched' : ''}" onclick="toggleWatched(${v.message_id}, ${v.watched ? 'false' : 'true'})">
                        ${v.watched ? 'Nao Assistido' : 'Assistido'}
                    </button>
                    <button class="btn-download ${v.downloaded ? 'downloaded' : ''}"
                        onclick="downloadVideo(${v.message_id})"
                        ${v.downloaded || isDownloading(v.message_id) ? 'disabled' : ''}>
                        ${isDownloading(v.message_id) ? 'Baixando...' : v.downloaded ? 'Baixado' : 'Baixar'}
                    </button>
                    ${v.downloaded ? `<button class="btn-play" onclick="playVideo(${v.message_id})">Assistir</button>` : ''}
                </div>
            </div>
        </div>
    `).join('');
}

async function toggleWatched(messageId, watched) {
    await fetch(`/api/videos/${messageId}/watch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ watched })
    });
    const video = allVideos.find(v => v.message_id === messageId);
    if (video) video.watched = watched ? 1 : 0;
    renderVideos();
}

async function downloadVideo(messageId) {
    if (activeDownloads.has(messageId)) return;
    activeDownloads.add(messageId);
    renderVideos();

    try {
        const res = await fetch(`/api/videos/${messageId}/download`, { method: "POST" });
        const data = await res.json();
        if (!data.success) {
            alert("Erro ao iniciar download: " + data.error);
            activeDownloads.delete(messageId);
            renderVideos();
        } else {
            startProgressPolling();
        }
    } catch (e) {
        alert("Erro: " + e.message);
        activeDownloads.delete(messageId);
        renderVideos();
    }
}

function startProgressPolling() {
    if (progressInterval) return;
    progressInterval = setInterval(async () => {
        try {
            const res = await fetch("/api/downloads/progress");
            const progress = await res.json();
            let hasActive = false;

            for (const [msgId, info] of Object.entries(progress)) {
                const id = parseInt(msgId);
                const bar = document.getElementById(`progress-${id}`);
                const pctText = document.getElementById(`pct-${id}`);

                if (bar) bar.style.width = info.percent + "%";
                if (pctText) pctText.textContent = info.percent + "%";

                if (info.status === "completed") {
                    activeDownloads.delete(id);
                    const video = allVideos.find(v => v.message_id === id);
                    if (video) {
                        video.downloaded = 1;
                    }
                    renderVideos();
                } else if (info.status === "error") {
                    activeDownloads.delete(id);
                    alert(`Erro no download de ${info.file_name || msgId}: ${info.error}`);
                    renderVideos();
                } else {
                    hasActive = true;
                }
            }

            if (!hasActive && activeDownloads.size === 0) {
                clearInterval(progressInterval);
                progressInterval = null;
            }
        } catch (e) {
            console.error("Progress poll error:", e);
        }
    }, 1000);
}

function playVideo(messageId) {
    const video = allVideos.find(v => v.message_id === messageId);
    if (!video || !video.downloaded) {
        alert("Baixe o video primeiro para assistir.");
        return;
    }

    const modal = document.getElementById("player-modal");
    const player = document.getElementById("video-player");
    const title = document.getElementById("player-title");

    player.querySelector("source").src = `/api/videos/${messageId}/serve`;
    player.load();
    title.textContent = video.file_name;
    modal.style.display = "flex";

    // Mark as watched
    toggleWatched(messageId, true);
}

function closePlayer(event) {
    if (event.target === event.currentTarget) {
        closePlayerDirect();
    }
}

function closePlayerDirect() {
    const modal = document.getElementById("player-modal");
    const player = document.getElementById("video-player");
    player.pause();
    modal.style.display = "none";
}

function formatDuration(seconds) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return `${m}:${String(s).padStart(2, '0')}`;
}

function formatSize(bytes) {
    if (!bytes) return "N/A";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + " MB";
    return (bytes / (1024 * 1024 * 1024)).toFixed(2) + " GB";
}

function formatDate(dateStr) {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    return d.toLocaleDateString("pt-BR");
}

function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text || "";
    return div.innerHTML;
}

// Enter key on auth input
document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && document.getElementById("auth-modal").style.display === "flex") {
        submitAuth();
    }
});
