import {
  ACHIEVEMENTS,
  getCustomPixelAvatar,
  loadAchievementState,
  readPyroxeneWallet,
  recordHeadpatInteraction,
  setCustomPixelAvatar,
  triggerRainbowEnvelopeRain,
} from "./achievements";

interface SeiaVoiceLine {
  file: string;
  zh: string;
  jp: string;
}

const SEIA_VOICES: SeiaVoiceLine[] = [
  {
    file: "CH0295_MemorialLobby_1_1.wav",
    zh: "风真好。仿佛比平时更清凉了一些。",
    jp: "良い風だ。やはり、心なしか涼やかに感じられる。",
  },
  {
    file: "CH0295_MemorialLobby_1_2.wav",
    zh: "没有任何阻碍……这个世界只属于我们两人。",
    jp: "邪魔するものはなく……この世界は私たちだけのものだ。",
  },
  {
    file: "CH0295_MemorialLobby_2_1.wav",
    zh: "从副驾驶座看出去的景色漂亮吗？",
    jp: "助手席からの眺めは美しいかな？",
  },
  {
    file: "CH0295_MemorialLobby_2_2.wav",
    zh: "你的表情……是沉醉于风景？还是……对我的邀请感到意外？",
    jp: "その表情は……景色に驚いているのかい？それとも……",
  },
  {
    file: "CH0295_MemorialLobby_3_1.wav",
    zh: "不管怎样，能看到你这样的表情我已满足。这番邀约果然值得。",
    jp: "どちらにせよ、その顔を拝めただけで満足だ。",
  },
  {
    file: "CH0295_MemorialLobby_3_2.wav",
    zh: "若你追问宏大的理由，我也不知道。随心所欲……仅此而已。",
    jp: "大それた理由を求められても困ってしまうな。気の向くままに……",
  },
  {
    file: "CH0295_MemorialLobby_4_1.wav",
    zh: "人们把这种举动称作什么来着……",
    jp: "こういうのを、何と言ったかね……",
  },
  {
    file: "CH0295_MemorialLobby_4_2.wav",
    zh: "嗯……私奔？",
    jp: "ふむ……逃避行？",
  },
  {
    file: "CH0295_MemorialLobby_5_1.wav",
    zh: "呵呵……开玩笑的。",
    jp: "ふふ……冗談さ。",
  },
  {
    file: "CH0295_MemorialLobby_5_2.wav",
    zh: "不过，再稍微——这样吧。",
    jp: "けれど、まだしばらくは……そうだな。",
  },
  {
    file: "CH0295_MemorialLobby_5_3.wav",
    zh: "在把你送回去之前，就陪我玩完这场“游戏”如何？",
    jp: "君を送り返すまでは、この「戯れ」に付き合ってもらうとしようか。",
  },
];

const PIXEL_PALETTE = [
  { label: "沙勒青", hex: "#27a8ff" },
  { label: "深海蓝", hex: "#1279dc" },
  { label: "阿罗娜粉", hex: "#ff7eb3" },
  { label: "彩光紫", hex: "#a855f7" },
  { label: "圣娅金", hex: "#fde047" },
  { label: "纯白", hex: "#ffffff" },
  { label: "午夜黑", hex: "#0b1930" },
  { label: "橡皮擦", hex: "" },
];

function buildPresetGrid(kind: "halo" | "crown" | "plana"): string[][] {
  const g: string[][] = Array.from({ length: 16 }, () => Array(16).fill(""));
  const paint = (x: number, y: number, c: string) => {
    if (x >= 0 && x < 16 && y >= 0 && y < 16) g[y][x] = c;
  };
  if (kind === "halo") {
    // Schale cyan halo ring + pink inner sparkle
    for (let y = 0; y < 16; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        const dx = x - 7.5;
        const dy = y - 7.5;
        const d = Math.hypot(dx, dy);
        if (d >= 5.1 && d <= 6.6) paint(x, y, "#27a8ff");
        else if (d >= 2.2 && d <= 3.1) paint(x, y, "#ffffff");
      }
    }
    paint(7, 7, "#ff7eb3");
    paint(8, 7, "#ff7eb3");
    paint(7, 8, "#ff7eb3");
    paint(8, 8, "#ff7eb3");
    for (const [x, y] of [[7, 1], [8, 1], [7, 14], [8, 14], [1, 7], [1, 8], [14, 7], [14, 8]]) {
      paint(x, y, "#fde047");
    }
  } else if (kind === "crown") {
    // Seia pastel pink/gold halo crown
    for (let x = 3; x <= 12; x += 1) paint(x, 11, "#fde047");
    for (let x = 4; x <= 11; x += 1) paint(x, 10, "#ff7eb3");
    for (let y = 6; y <= 10; y += 1) {
      paint(3, y, "#fde047");
      paint(12, y, "#fde047");
    }
    for (const [x, y] of [[5, 7], [6, 8], [7, 5], [8, 5], [9, 8], [10, 7]]) {
      paint(x, y, "#fde047");
    }
    paint(7, 4, "#a855f7");
    paint(8, 4, "#a855f7");
    paint(7, 8, "#27a8ff");
    paint(8, 8, "#27a8ff");
  } else {
    // Plana midnight star emblem
    for (let y = 1; y < 15; y += 1) {
      for (let x = 1; x < 15; x += 1) {
        const d = Math.hypot(x - 7.5, y - 7.5);
        if (d <= 6.5) paint(x, y, "#0b1930");
        if (d >= 5.5 && d <= 6.6) paint(x, y, "#a855f7");
      }
    }
    for (let i = 3; i <= 12; i += 1) {
      paint(i, 7, "#27a8ff");
      paint(i, 8, "#27a8ff");
      paint(7, i, "#ff7eb3");
      paint(8, i, "#ff7eb3");
    }
    paint(7, 7, "#ffffff");
    paint(8, 8, "#ffffff");
  }
  return g;
}

export function initPlaygroundHub(showToast: (msg: string) => void) {
  const root = document.querySelector<HTMLElement>("#blogShell [data-playground-root]");
  if (!root || root.dataset.initialized === "1") return;
  root.dataset.initialized = "1";

  const pyroxenePill = document.getElementById("pgPyroxenePill");
  const achCountPill = document.getElementById("pgAchCountPill");
  const voiceGrid = document.getElementById("seiaVoiceGrid");
  const randomVoiceBtn = document.getElementById("seiaRandomVoiceBtn");
  const achGrid = document.getElementById("pgAchievementsGrid");
  const testRainBtn = document.getElementById("pgTestRainBtn");

  let dialogHideTimer = 0;

  function playVoiceLine(line: SeiaVoiceLine) {
    const siteVoice = document.getElementById("siteVoice") as HTMLAudioElement | null;
    const liveDialog = document.getElementById("liveDialog");
    if (siteVoice) {
      siteVoice.src = `/live-bg/sound/${line.file}`;
      siteVoice.volume = 0.9;
      siteVoice.currentTime = 0;
      siteVoice.play().catch(() => {});
    }
    if (liveDialog) {
      liveDialog.textContent = `🏖️ 圣娅：${line.zh}`;
      liveDialog.classList.add("is-visible");
      window.clearTimeout(dialogHideTimer);
      dialogHideTimer = window.setTimeout(() => {
        liveDialog.classList.remove("is-visible");
      }, 4200);
    }
    recordHeadpatInteraction();
    renderAchievementsAndStats();
  }

  if (voiceGrid) {
    voiceGrid.replaceChildren(
      ...SEIA_VOICES.map((line, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "seia-voice-btn";

        const badge = document.createElement("span");
        badge.className = "seia-voice-idx";
        badge.textContent = `▶ #${String(idx + 1).padStart(2, "0")}`;

        const zh = document.createElement("strong");
        zh.textContent = line.zh;

        const jp = document.createElement("small");
        jp.textContent = line.jp;

        btn.append(badge, zh, jp);
        btn.addEventListener("click", () => {
          voiceGrid.querySelectorAll(".is-playing").forEach((el) => el.classList.remove("is-playing"));
          btn.classList.add("is-playing");
          playVoiceLine(line);
        });
        return btn;
      })
    );
  }

  randomVoiceBtn?.addEventListener("click", () => {
    const pick = SEIA_VOICES[Math.floor(Math.random() * SEIA_VOICES.length)];
    playVoiceLine(pick);
  });

  /* ========================================================================
     16x16 Pixel Halo Avatar Studio
     ======================================================================== */
  const pxCanvas = document.getElementById("pxHaloCanvas") as HTMLCanvasElement | null;
  const pxPaletteRow = document.getElementById("pxPaletteRow");
  const pxClearBtn = document.getElementById("pxClearBtn");
  const pxDownloadBtn = document.getElementById("pxDownloadBtn");
  const pxApplyBtn = document.getElementById("pxApplyAvatarBtn");
  const pxResetBtn = document.getElementById("pxResetAvatarBtn");
  const pxPreviewImg = document.getElementById("pxAvatarPreview") as HTMLImageElement | null;
  const pxAvatarStatus = document.getElementById("pxAvatarStatus");

  let selectedColor = PIXEL_PALETTE[0].hex;
  let pxGrid: string[][] = buildPresetGrid("halo");
  let pxDrawing = false;

  function exportGridToDataUrl(size = 256): string {
    const off = document.createElement("canvas");
    off.width = size;
    off.height = size;
    const octx = off.getContext("2d");
    if (!octx) return "";
    const cell = size / 16;
    octx.fillStyle = "#0b1930";
    octx.fillRect(0, 0, size, size);
    for (let y = 0; y < 16; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        if (pxGrid[y][x]) {
          octx.fillStyle = pxGrid[y][x];
          octx.fillRect(x * cell, y * cell, cell, cell);
        }
      }
    }
    return off.toDataURL("image/png");
  }

  function renderPixelCanvas() {
    if (!pxCanvas) return;
    const ctx = pxCanvas.getContext("2d");
    if (!ctx) return;
    const cell = pxCanvas.width / 16;

    // Checkerboard dark canvas
    for (let y = 0; y < 16; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        ctx.fillStyle = (x + y) % 2 === 0 ? "#0f203d" : "#152b4f";
        ctx.fillRect(x * cell, y * cell, cell, cell);
        if (pxGrid[y][x]) {
          ctx.fillStyle = pxGrid[y][x];
          ctx.fillRect(x * cell, y * cell, cell, cell);
        }
      }
    }

    // Subtle grid lines
    ctx.strokeStyle = "rgba(148, 197, 255, 0.16)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 16; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * cell, 0);
      ctx.lineTo(i * cell, pxCanvas.height);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * cell);
      ctx.lineTo(pxCanvas.width, i * cell);
      ctx.stroke();
    }

    if (pxPreviewImg) {
      pxPreviewImg.src = exportGridToDataUrl(64);
    }
  }

  function syncSavedAvatarStatus() {
    if (!pxAvatarStatus) return;
    pxAvatarStatus.textContent = getCustomPixelAvatar()
      ? "✅ 已设为你的 MomoTalk 专属头像"
      : "未应用到留言板（使用默认图标）";
  }

  if (pxPaletteRow) {
    pxPaletteRow.replaceChildren(
      ...PIXEL_PALETTE.map((swatch, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `px-swatch-btn${idx === 0 ? " is-active" : ""}`;
        btn.title = swatch.label;
        if (swatch.hex) {
          const dot = document.createElement("i");
          dot.style.background = swatch.hex;
          btn.appendChild(dot);
        }
        const sp = document.createElement("span");
        sp.textContent = swatch.label;
        btn.appendChild(sp);
        btn.addEventListener("click", () => {
          selectedColor = swatch.hex;
          pxPaletteRow.querySelectorAll(".px-swatch-btn").forEach((b) => b.classList.remove("is-active"));
          btn.classList.add("is-active");
        });
        return btn;
      })
    );
  }

  function paintCanvasAt(e: PointerEvent) {
    if (!pxCanvas) return;
    const rect = pxCanvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * 16);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * 16);
    if (x >= 0 && x < 16 && y >= 0 && y < 16) {
      pxGrid[y][x] = selectedColor;
      renderPixelCanvas();
    }
  }

  pxCanvas?.addEventListener("pointerdown", (e) => {
    pxDrawing = true;
    pxCanvas.setPointerCapture?.(e.pointerId);
    paintCanvasAt(e);
  });
  pxCanvas?.addEventListener("pointermove", (e) => {
    if (pxDrawing) paintCanvasAt(e);
  });
  pxCanvas?.addEventListener("pointerup", () => {
    pxDrawing = false;
  });
  pxCanvas?.addEventListener("pointercancel", () => {
    pxDrawing = false;
  });

  root.querySelectorAll<HTMLButtonElement>("[data-px-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const k = btn.dataset.pxPreset as "halo" | "crown" | "plana";
      pxGrid = buildPresetGrid(k);
      renderPixelCanvas();
    });
  });

  pxClearBtn?.addEventListener("click", () => {
    pxGrid = Array.from({ length: 16 }, () => Array(16).fill(""));
    renderPixelCanvas();
  });

  pxDownloadBtn?.addEventListener("click", () => {
    const a = document.createElement("a");
    a.download = `pixel-halo-${Date.now()}.png`;
    a.href = exportGridToDataUrl(256);
    a.click();
    showToast("⬇ 256×256 像素光环头像已下载保存！");
  });

  pxApplyBtn?.addEventListener("click", () => {
    const url = exportGridToDataUrl(96);
    setCustomPixelAvatar(url);
    syncSavedAvatarStatus();
    showToast("✨ 已设为你的 MomoTalk 留言板专属像素头像！快去留言板试试吧～");
  });

  pxResetBtn?.addEventListener("click", () => {
    setCustomPixelAvatar("");
    syncSavedAvatarStatus();
    showToast("已恢复默认 MomoTalk 图标头像");
  });

  /* ========================================================================
     Achievements Wall Renderer
     ======================================================================== */
  function renderAchievementsAndStats() {
    const wallet = readPyroxeneWallet();
    const state = loadAchievementState();
    const unlockedCount = Object.keys(state.unlocked).length;

    if (pyroxenePill) pyroxenePill.textContent = `💎 ${wallet.pyroxene.toLocaleString()} 青辉石`;
    if (achCountPill) achCountPill.textContent = `🏆 成就 ${unlockedCount}/${ACHIEVEMENTS.length}`;

    if (achGrid) {
      achGrid.replaceChildren(
        ...ACHIEVEMENTS.map((def) => {
          const unlockedAt = state.unlocked[def.id];
          const card = document.createElement("div");
          card.className = `pg-ach-card${unlockedAt ? " is-unlocked" : ""}`;

          const icon = document.createElement("div");
          icon.className = "pg-ach-icon";
          icon.textContent = unlockedAt || !def.secret ? def.icon : "🔒";

          const body = document.createElement("div");
          body.className = "pg-ach-body";

          const title = document.createElement("strong");
          title.textContent = unlockedAt || !def.secret ? def.title : `${def.title} (隐藏)`;

          const desc = document.createElement("p");
          desc.textContent = unlockedAt || !def.secret ? def.desc : "探索站内神秘机关或终端指令以解锁此隐藏成就...";

          const foot = document.createElement("div");
          foot.className = "pg-ach-foot";
          const rew = document.createElement("span");
          rew.className = "tag-chip";
          rew.textContent = `+${def.reward} 💎`;
          const st = document.createElement("small");
          st.textContent = unlockedAt ? `✓ 已解锁` : "未解锁";
          foot.append(rew, st);

          body.append(title, desc, foot);
          card.append(icon, body);
          return card;
        })
      );
    }
  }

  testRainBtn?.addEventListener("click", () => {
    triggerRainbowEnvelopeRain(3800);
    showToast("🌈 阿罗娜向屏幕空投了一波彩光信封雨！");
  });

  const onSync = () => {
    if (!root.isConnected) {
      window.removeEventListener("kb:pyroxene-changed", onSync);
      window.removeEventListener("kb:achievements-changed", onSync);
      return;
    }
    renderAchievementsAndStats();
  };
  window.addEventListener("kb:pyroxene-changed", onSync);
  window.addEventListener("kb:achievements-changed", onSync);

  renderPixelCanvas();
  syncSavedAvatarStatus();
  renderAchievementsAndStats();
}
