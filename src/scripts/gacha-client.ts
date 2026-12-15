import { unlockAchievement } from "./achievements";

interface StudentDef {
  id: string;
  schaleId: number;
  name: string;
  rarity: 1 | 2 | 3;
  academy: string;
  accent: string;
  icon: string;
}

interface PullResult {
  student: StudentDef;
  isNew: boolean;
  isPickup: boolean;
  envelopeTier: "blue" | "gold" | "rainbow";
  isFakeout: boolean;
  flipped: boolean;
}

interface GachaSaveState {
  pyroxene: number;
  pity: number;
  totalPulls: number;
  total3Stars: number;
  owned: Record<string, number>;
}

const SAVE_KEY = "kb_arona_gacha_v1";

const STUDENTS: StudentDef[] = [
  // 3★ Students (Verified SchaleDB Official IDs)
  { id: "seia_swim", schaleId: 10123, name: "圣娅 (泳装)", rarity: 3, academy: "三一综合学园", accent: "#ff7eb3", icon: "🏖️" },
  { id: "shiroko_terror", schaleId: 10100, name: "白子＊恐怖", rarity: 3, academy: "阿拜多斯", accent: "#38bdf8", icon: "🐺" },
  { id: "mika", schaleId: 10059, name: "圣园未花", rarity: 3, academy: "三一综合学园", accent: "#f472b6", icon: "👑" },
  { id: "hina_dress", schaleId: 10086, name: "空崎日奈 (礼服)", rarity: 3, academy: "格黑娜学园", accent: "#a855f7", icon: "🎻" },
  { id: "aris", schaleId: 10015, name: "天童爱丽丝", rarity: 3, academy: "千禧年科技", accent: "#0ea5e9", icon: "🎮" },
  { id: "hoshino_swim", schaleId: 10045, name: "小鸟游星野 (泳装)", rarity: 3, academy: "阿拜多斯", accent: "#ec4899", icon: "🐳" },
  { id: "yuuka_track", schaleId: 10053, name: "早濑优香 (体操服)", rarity: 3, academy: "千禧年科技", accent: "#2563eb", icon: "📘" },
  { id: "aru", schaleId: 10000, name: "陆八魔阿露", rarity: 3, academy: "格黑娜学园", accent: "#ef4444", icon: "💼" },
  { id: "azusa", schaleId: 10019, name: "白洲梓", rarity: 3, academy: "三一综合学园", accent: "#6366f1", icon: "🕊️" },
  { id: "wakamo", schaleId: 10033, name: "狐坂若藻", rarity: 3, academy: "百鬼夜行", accent: "#e11d48", icon: "🦊" },

  // 2★ Students
  { id: "momoi", schaleId: 13011, name: "才羽桃井", rarity: 2, academy: "千禧年科技", accent: "#fb7185", icon: "🎧" },
  { id: "mutsuki", schaleId: 13006, name: "浅黄睦月", rarity: 2, academy: "格黑娜学园", accent: "#f59e0b", icon: "💣" },
  { id: "serika", schaleId: 13008, name: "黑见芹香", rarity: 2, academy: "阿拜多斯", accent: "#3b82f6", icon: "🍜" },
  { id: "fuuka", schaleId: 23001, name: "爱清风香", rarity: 2, academy: "格黑娜学园", accent: "#10b981", icon: "🍱" },
  { id: "hanako", schaleId: 23007, name: "浦和花子", rarity: 2, academy: "三一综合学园", accent: "#f472b6", icon: "🌸" },
  { id: "akari", schaleId: 13002, name: "鳄渊明里", rarity: 2, academy: "格黑娜学园", accent: "#f97316", icon: "🍔" },

  // 1★ Students
  { id: "kotama", schaleId: 26001, name: "音濑小玉", rarity: 1, academy: "千禧年科技", accent: "#06b6d4", icon: "📻" },
  { id: "serina", schaleId: 26003, name: "鹫见芹娜", rarity: 1, academy: "三一综合学园", accent: "#ec4899", icon: "🩺" },
  { id: "yoshimi", schaleId: 26005, name: "伊原木好美", rarity: 1, academy: "三一综合学园", accent: "#fbbf24", icon: "🍰" },
  { id: "haruka", schaleId: 16000, name: "伊草遥香", rarity: 1, academy: "格黑娜学园", accent: "#8b5cf6", icon: "🌱" },
  { id: "asuna", schaleId: 16001, name: "一之濑明日奈", rarity: 1, academy: "千禧年科技", accent: "#38bdf8", icon: "🎀" },
  { id: "suzumi", schaleId: 16003, name: "守月铃美", rarity: 1, academy: "三一综合学园", accent: "#64748b", icon: "⚡" },
];

const POOL_3 = STUDENTS.filter((s) => s.rarity === 3);
const POOL_2 = STUDENTS.filter((s) => s.rarity === 2);
const POOL_1 = STUDENTS.filter((s) => s.rarity === 1);

function getCollectionPortraitUrl(schaleId: number): string {
  return `https://schaledb.com/images/student/collection/${schaleId}.webp`;
}

function getIconUrl(schaleId: number): string {
  return `https://schaledb.com/images/student/icon/${schaleId}.webp`;
}

function playGachaSound(kind: "rainbow" | "blue" | "reveal" | "flip") {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!window.__KB_AUDIO_CTX__) window.__KB_AUDIO_CTX__ = new AudioCtx();
    const ctx = window.__KB_AUDIO_CTX__;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});

    const notes =
      kind === "rainbow"
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98]
        : kind === "flip"
          ? [880, 1174.66]
          : kind === "reveal"
            ? [783.99, 1046.5]
            : [440, 587.33, 659.25];

    notes.forEach((freq, idx) => {
      const now = ctx.currentTime + idx * (kind === "flip" ? 0.04 : 0.06);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === "rainbow" ? "triangle" : "sine";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(kind === "flip" ? 0.06 : 0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (kind === "flip" ? 0.14 : 0.24));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    });
  } catch {
    // ignore WebAudio errors
  }
}

function loadState(): GachaSaveState {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || "null");
    if (raw && typeof raw.pyroxene === "number") return raw;
  } catch {
    // ignore
  }
  return {
    pyroxene: 24000,
    pity: 0,
    totalPulls: 0,
    total3Stars: 0,
    owned: {},
  };
}

function saveState(state: GachaSaveState) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Loads an image with CORS if supported so we can draw HD portraits onto the recruitment poster;
 * falls back gracefully to vector stylized badges if external host omits CORS headers.
 */
function tryLoadCorsImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const timer = window.setTimeout(() => resolve(null), 2600);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

function createSchaleCrestSvg(tier: "blue" | "gold" | "rainbow"): SVGSVGElement {
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", "0 0 40 40");
  svg.setAttribute("width", "26");
  svg.setAttribute("height", "26");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("env-crest-svg");

  const outerRing = document.createElementNS(svgNS, "circle");
  outerRing.setAttribute("cx", "20");
  outerRing.setAttribute("cy", "20");
  outerRing.setAttribute("r", "16");
  outerRing.setAttribute("fill", "none");
  outerRing.setAttribute("stroke", "currentColor");
  outerRing.setAttribute("stroke-width", "1.6");
  outerRing.setAttribute("stroke-dasharray", tier === "rainbow" ? "4 2" : "none");

  const haloArc = document.createElementNS(svgNS, "ellipse");
  haloArc.setAttribute("cx", "20");
  haloArc.setAttribute("cy", "20");
  haloArc.setAttribute("rx", "12");
  haloArc.setAttribute("ry", "6.5");
  haloArc.setAttribute("transform", "rotate(-22 20 20)");
  haloArc.setAttribute("fill", "none");
  haloArc.setAttribute("stroke", "currentColor");
  haloArc.setAttribute("stroke-width", "1.8");

  const star = document.createElementNS(svgNS, "path");
  star.setAttribute(
    "d",
    "M20 7.5 L22.6 17.4 L32.5 20 L22.6 22.6 L20 32.5 L17.4 22.6 L7.5 20 L17.4 17.4 Z"
  );
  star.setAttribute("fill", "currentColor");

  svg.append(outerRing, haloArc, star);
  return svg;
}

async function exportRecruitmentPoster(
  batch: PullResult[],
  bannerName: string,
  state: GachaSaveState
) {
  const canvas = document.createElement("canvas");
  canvas.width = 1120;
  canvas.height = 780;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // Background gradient (Schale Daylight -> Sakura glow)
  const bg = ctx.createLinearGradient(0, 0, 1120, 780);
  bg.addColorStop(0, "#0b224d");
  bg.addColorStop(0.55, "#113b7a");
  bg.addColorStop(1, "#3b1c5a");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1120, 780);

  // Diagonal tactical stripes watermark
  ctx.save();
  ctx.strokeStyle = "rgba(125, 211, 252, 0.08)";
  ctx.lineWidth = 14;
  for (let x = -220; x < 1360; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x - 240, 780);
    ctx.stroke();
  }
  ctx.restore();

  // Header strip
  ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
  ctx.fillRect(36, 24, 1048, 84);
  ctx.fillStyle = "#38bdf8";
  ctx.fillRect(36, 24, 8, 84);

  ctx.fillStyle = "#7dd3fc";
  ctx.font = '700 16px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  ctx.fillText("SCHALE RECRUITMENT REPORT // 什亭之匣招募战报", 62, 54);

  ctx.fillStyle = "#ffffff";
  ctx.font = '800 28px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  ctx.fillText(bannerName, 62, 92);

  const ssrInBatch = batch.filter((b) => b.student.rarity === 3).length;
  const rate = state.totalPulls > 0 ? ((state.total3Stars / state.totalPulls) * 100).toFixed(2) : "0.00";
  ctx.textAlign = "right";
  ctx.fillStyle = ssrInBatch > 0 ? "#f9a8d4" : "#bae6fd";
  ctx.font = '800 24px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  ctx.fillText(
    ssrInBatch > 0 ? `🌈 本次出彩 ×${ssrInBatch} !!` : "💙 蓝光保底 · 下次必出彩！",
    1058,
    64
  );
  ctx.fillStyle = "#cbd5e1";
  ctx.font = '600 15px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  ctx.fillText(`累计 ${state.totalPulls} 抽 · 综合 3★ 率 ${rate}% · 招募点数 ${state.pity}/200`, 1058, 94);
  ctx.textAlign = "left";

  // Preload CORS images if allowed
  const imgs = await Promise.all(
    batch.map((item) => tryLoadCorsImage(getCollectionPortraitUrl(item.student.schaleId)))
  );

  // Draw cards (5x2 or centered 1) with uncropped 200:226 portrait boxes (184x208)
  const cols = batch.length === 1 ? 1 : 5;
  const cardW = 190;
  const cardH = 282;
  const gapX = 20;
  const gapY = 16;
  const totalW = cols * cardW + (cols - 1) * gapX;
  const startX = (1120 - totalW) / 2;
  const startY = batch.length === 1 ? 228 : 132;
  const portraitW = 184;
  const portraitH = 208;

  batch.forEach((item, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = startX + col * (cardW + gapX);
    const y = startY + row * (cardH + gapY);

    // Card surface
    const r = item.student.rarity;
    ctx.save();
    ctx.fillStyle = r === 3 ? "#fff0f8" : r === 2 ? "#fffbeb" : "#f0f9ff";
    ctx.strokeStyle = r === 3 ? "#ff5fa2" : r === 2 ? "#f59e0b" : "#38bdf8";
    ctx.lineWidth = r === 3 ? 4 : 2.5;
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, cardH, 14);
    ctx.fill();
    ctx.stroke();

    // Clip portrait area (184x208 matching 200:226 natural aspect ratio)
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x + 3, y + 3, portraitW, portraitH, [11, 11, 0, 0]);
    ctx.clip();

    const img = imgs[idx];
    if (img) {
      const scale = Math.max(portraitW / img.width, portraitH / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, x + 3 + (portraitW - dw) / 2, y + 3, dw, dh);
    } else {
      const grad = ctx.createLinearGradient(x, y, x + cardW, y + portraitH);
      grad.addColorStop(0, item.student.accent);
      grad.addColorStop(1, "#1e3a8a");
      ctx.fillStyle = grad;
      ctx.fillRect(x + 3, y + 3, portraitW, portraitH);
      ctx.font = "54px serif";
      ctx.textAlign = "center";
      ctx.fillText(item.student.icon, x + cardW / 2, y + 124);
    }
    ctx.restore();

    // Non-overlapping badges in lower info band
    if (item.isPickup) {
      ctx.fillStyle = "#fde047";
      ctx.beginPath();
      ctx.roundRect(x + 8, y + 215, 48, 18, 99);
      ctx.fill();
      ctx.fillStyle = "#78350f";
      ctx.textAlign = "center";
      ctx.font = '800 10px "Nunito", sans-serif';
      ctx.fillText("PICK UP", x + 32, y + 227);
    }

    if (item.isNew) {
      ctx.fillStyle = "#ff4785";
      ctx.beginPath();
      ctx.roundRect(x + cardW - 50, y + 215, 42, 18, 99);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.font = '800 10px "Nunito", sans-serif';
      ctx.fillText("NEW!", x + cardW - 29, y + 227);
    }

    // Stars & Name
    ctx.textAlign = "center";
    ctx.fillStyle = r === 3 ? "#e11d74" : r === 2 ? "#d97706" : "#0284c7";
    ctx.font = '800 15px "Nunito", sans-serif';
    ctx.fillText("★".repeat(r), x + cardW / 2, y + 230);

    ctx.fillStyle = "#0f294d";
    ctx.font = '800 16px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
    ctx.fillText(item.student.name, x + cardW / 2, y + 253);

    ctx.fillStyle = "#51698e";
    ctx.font = '600 11.5px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
    ctx.fillText(item.student.academy, x + cardW / 2, y + 272);
    ctx.restore();
  });

  // Footer watermark
  ctx.fillStyle = "rgba(224, 242, 254, 0.78)";
  ctx.font = '600 14px "Nunito", monospace';
  ctx.fillText(
    `Generated by KuaileBozi · https://kuailebozi.github.io/gacha/ · ${new Date().toLocaleString("zh-CN")}`,
    38,
    752
  );

  try {
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = `kuailebozi-gacha-${Date.now()}.png`;
    link.click();
  } catch {
    // fallback if anything unexpected occurs
  }
}

export function initGachaSimulator(showToast: (msg: string) => void) {
  const root = document.querySelector<HTMLElement>("#blogShell [data-gacha-root]");
  if (!root || root.dataset.initialized === "1") return;
  root.dataset.initialized = "1";

  const pyroxeneEl = document.getElementById("gachaPyroxene");
  const pityEl = document.getElementById("gachaPity");
  const refillBtn = document.getElementById("gachaRefillBtn") as HTMLButtonElement | null;
  const bannerTabs = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-banner-id]"));

  const cutinBanner = document.getElementById("gachaCutinBanner");
  const cutinText = document.getElementById("gachaCutinText");

  const signStage = document.getElementById("gachaSignStage");
  const omenTitle = document.getElementById("gachaOmenTitle");
  const signCanvas = document.getElementById("gachaSignCanvas") as HTMLCanvasElement | null;
  const signWatermark = document.getElementById("gachaSignWatermark");
  const fastRevealBtn = document.getElementById("gachaFastRevealBtn") as HTMLButtonElement | null;

  const actionBar = document.getElementById("gachaActionBar");
  const flipHint = document.getElementById("gachaFlipHint");
  const flipAllBtn = document.getElementById("gachaFlipAllBtn") as HTMLButtonElement | null;
  const exportPosterBtn = document.getElementById("gachaExportPosterBtn") as HTMLButtonElement | null;

  const emptyPrompt = document.getElementById("gachaEmptyPrompt");
  const resultsGrid = document.getElementById("gachaResultsGrid");
  const pull1Btn = document.getElementById("gachaPull1Btn") as HTMLButtonElement | null;
  const pull10Btn = document.getElementById("gachaPull10Btn") as HTMLButtonElement | null;
  const sparkBtn = document.getElementById("gachaSparkBtn") as HTMLButtonElement | null;

  const statTotal = document.getElementById("gachaStatTotal");
  const stat3Star = document.getElementById("gachaStat3Star");
  const statRate = document.getElementById("gachaStatRate");
  const statDex = document.getElementById("gachaStatDex");
  const rosterList = document.getElementById("gachaRosterList");
  const resetStatsBtn = document.getElementById("gachaResetStatsBtn") as HTMLButtonElement | null;

  let state = loadState();
  let activeBanner: "pickup" | "fes" = "pickup";
  let pendingResults: PullResult[] | null = null;
  let activeBoardResults: PullResult[] = [];
  let activeSlotEls: HTMLElement[] = [];

  function getBannerDisplayName(): string {
    return activeBanner === "fes"
      ? "周年庆典 FES：三星概率翻倍（6.0%）"
      : "特选募集：圣娅（泳装）PICK UP";
  }

  function syncUI() {
    if (pyroxeneEl) pyroxeneEl.textContent = String(state.pyroxene);
    if (pityEl) pityEl.textContent = `${state.pity} / 200`;
    if (sparkBtn) sparkBtn.hidden = state.pity < 200;

    if (statTotal) statTotal.textContent = `${state.totalPulls} 抽`;
    if (stat3Star) stat3Star.textContent = `${state.total3Stars} 人`;
    if (statRate) {
      const rate =
        state.totalPulls > 0 ? ((state.total3Stars / state.totalPulls) * 100).toFixed(2) : "0.00";
      statRate.textContent = `${rate}%`;
    }
    const unlockedCount = Object.keys(state.owned).length;
    if (statDex) statDex.textContent = `${unlockedCount} / ${STUDENTS.length}`;

    if (rosterList) {
      if (unlockedCount === 0) {
        const hint = document.createElement("span");
        hint.style.fontSize = "0.85rem";
        hint.style.color = "var(--muted)";
        hint.textContent = "暂未招募到学生，抽一发开启你的基沃托斯名册吧～";
        rosterList.replaceChildren(hint);
      } else {
        const ownedStudents = STUDENTS.filter((s) => (state.owned[s.id] || 0) > 0).sort(
          (a, b) => b.rarity - a.rarity
        );
        rosterList.replaceChildren(
          ...ownedStudents.map((s) => {
            const chip = document.createElement("span");
            chip.className = `roster-chip ${s.rarity === 3 ? "is-3star" : ""}`;

            const avatarImg = document.createElement("img");
            avatarImg.className = "roster-chip-img";
            avatarImg.src = getIconUrl(s.schaleId);
            avatarImg.alt = s.name;
            avatarImg.loading = "lazy";
            avatarImg.onerror = () => {
              avatarImg.remove();
            };

            const txt = document.createElement("span");
            txt.textContent = `${"★".repeat(s.rarity)} ${s.name} ×${state.owned[s.id]}`;

            chip.append(avatarImg, txt);
            return chip;
          })
        );
      }
    }
  }

  bannerTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      activeBanner = (tab.dataset.bannerId as "pickup" | "fes") || "pickup";
      bannerTabs.forEach((t) => t.classList.toggle("is-active", t === tab));
      showToast(
        activeBanner === "fes"
          ? "已切换至「周年庆典 FES 池」（3★ 综合概率 6.0%！）"
          : "已切换至「圣娅 (泳装) 特选募集 UP 池」"
      );
    });
  });

  refillBtn?.addEventListener("click", () => {
    state.pyroxene += 12000;
    saveState(state);
    syncUI();
    playGachaSound("reveal");
    showToast("💎 阿罗娜偷偷给你补发了 12,000 青辉石！");
  });

  function rollOne(guaranteed2Plus: boolean): { student: StudentDef; isPickup: boolean } {
    const rate3 = activeBanner === "fes" ? 0.06 : 0.03;
    const rate2 = 0.185;
    const r = Math.random();

    if (r < rate3) {
      if (activeBanner === "pickup" && Math.random() < 0.7 / 3.0) {
        return { student: STUDENTS[0], isPickup: true };
      }
      if (activeBanner === "fes" && Math.random() < 0.35) {
        const fesPick = Math.random() < 0.5 ? STUDENTS[1] : STUDENTS[2];
        return { student: fesPick, isPickup: true };
      }
      return { student: pickRandom(POOL_3), isPickup: false };
    }

    if (guaranteed2Plus || r < rate3 + rate2) {
      return { student: pickRandom(POOL_2), isPickup: false };
    }

    return { student: pickRandom(POOL_1), isPickup: false };
  }

  function checkAllFlippedAndCelebrate() {
    if (activeBoardResults.length === 0) return;
    const allDone = activeBoardResults.every((r) => r.flipped);
    if (flipAllBtn) flipAllBtn.hidden = allDone;
    if (exportPosterBtn) exportPosterBtn.hidden = !allDone;
    if (flipHint) {
      const flippedCount = activeBoardResults.filter((r) => r.flipped).length;
      flipHint.textContent = allDone
        ? "✨ 全部信封已拆封！可导出战报长图保存炫耀～"
        : `已拆封 ${flippedCount} / ${activeBoardResults.length} 封信，继续点击翻牌或一键全翻！`;
    }

    const revealed3s = activeBoardResults.filter((r) => r.flipped && r.student.rarity === 3);
    if (revealed3s.length > 0 && cutinBanner && cutinText) {
      cutinBanner.hidden = false;
      const names = revealed3s.map((r) => `「${r.student.name}」`).join("、");
      cutinText.textContent =
        revealed3s.length >= 2
          ? `🌈 欧皇附体！连出 ${revealed3s.length} 名 3★ 学生：${names}`
          : `✨ 彩光绽放！欢迎 3★ 学生 ${names} 加入沙勒！`;
    }
  }

  function flipCardAt(idx: number, silent = false) {
    const res = activeBoardResults[idx];
    const slot = activeSlotEls[idx];
    if (!res || !slot || res.flipped) return;

    res.flipped = true;
    slot.classList.add("is-flipped");
    // Drop out of 3D GPU transform layer after flip finishes so Safari/macOS renders crisp 2D Retina fonts
    window.setTimeout(() => {
      if (slot.isConnected && slot.classList.contains("is-flipped")) {
        slot.classList.add("is-settled");
      }
    }, 560);

    const rect = slot.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    if (res.student.rarity === 3) {
      unlockAchievement("gacha_ssr");
      if (!silent) playGachaSound("rainbow");
      window.dispatchEvent(
        new CustomEvent("kb:halo-burst", { detail: { x: cx, y: cy, kind: "rainbow" } })
      );
      if (res.isFakeout) {
        showToast(`🌈 奇迹反转「蓝/金变彩」！！竟然翻出了 3★「${res.student.name}」！！`);
      } else if (!silent) {
        showToast(`✨ 出彩啦！成功招募 3★ 学生「${res.student.name}」！`);
      }
    } else if (!silent) {
      playGachaSound("flip");
    }

    checkAllFlippedAndCelebrate();
  }

  function deployEnvelopesBoard(autoFlipImmediate = false) {
    if (!pendingResults || !resultsGrid) return;
    const batch = pendingResults;
    pendingResults = null;
    activeBoardResults = batch;
    activeSlotEls = [];

    if (signStage) signStage.hidden = true;
    if (emptyPrompt) emptyPrompt.hidden = true;
    if (cutinBanner) cutinBanner.hidden = true;
    if (actionBar) actionBar.hidden = false;
    if (flipAllBtn) flipAllBtn.hidden = false;
    if (exportPosterBtn) exportPosterBtn.hidden = true;
    resultsGrid.hidden = false;

    // Persist stats immediately upon opening tablet
    batch.forEach((item) => {
      state.totalPulls += 1;
      state.pity += 1;
      if (item.student.rarity === 3) {
        state.total3Stars += 1;
      }
      state.owned[item.student.id] = (state.owned[item.student.id] || 0) + 1;
    });
    saveState(state);
    syncUI();

    resultsGrid.style.gridTemplateColumns =
      batch.length === 1 ? "minmax(180px, 230px)" : "";
    resultsGrid.style.justifyContent = batch.length === 1 ? "center" : "";

    const nodes = batch.map((res, idx) => {
      const slot = document.createElement("div");
      slot.className = "gacha-card-slot";
      slot.setAttribute("role", "button");
      slot.setAttribute("tabindex", "0");
      slot.setAttribute("aria-label", `点击拆开第 ${idx + 1} 封募集信封`);

      const inner = document.createElement("div");
      inner.className = "gacha-card-inner";

      // Front: Sealed Schale Recruitment Envelope
      const front = document.createElement("div");
      front.className = `gacha-envelope-front env-${res.envelopeTier}`;

      const flap = document.createElement("div");
      flap.className = "env-flap-line";

      const tacticalBand = document.createElement("div");
      tacticalBand.className = "env-tactical-band";
      tacticalBand.textContent =
        res.envelopeTier === "rainbow"
          ? "SCHALE // SSR-03"
          : res.envelopeTier === "gold"
            ? "SCHALE // SR-02"
            : `SCHALE // #${String(idx + 1).padStart(2, "0")}`;

      const seal = document.createElement("div");
      seal.className = "env-seal-wax";
      seal.appendChild(createSchaleCrestSvg(res.envelopeTier));

      const envTitle = document.createElement("strong");
      envTitle.className = "env-title";
      envTitle.textContent =
        res.envelopeTier === "rainbow"
          ? "彩光机密档案"
          : res.envelopeTier === "gold"
            ? "金封推荐信"
            : "沙勒募集信封";

      const envTap = document.createElement("small");
      envTap.className = "env-tap-hint";
      envTap.textContent = "点击拆封 ↻";

      front.append(flap, tacticalBand, seal, envTitle, envTap);

      // Back: HD Student Portrait Card
      const back = document.createElement("div");
      back.className = `gacha-card-back rarity-${res.student.rarity}`;

      // Non-overlapping top badge strip (strictly outside .gacha-portrait-frame)
      const badgesBar = document.createElement("div");
      badgesBar.className = "gacha-card-badges";

      if (res.isPickup) {
        const upBadge = document.createElement("span");
        upBadge.className = "gacha-up-tag";
        upBadge.textContent = "PICK UP";
        badgesBar.appendChild(upBadge);
      } else {
        const serialBadge = document.createElement("span");
        serialBadge.className = "gacha-serial-tag";
        serialBadge.textContent = `#${String(idx + 1).padStart(2, "0")}`;
        badgesBar.appendChild(serialBadge);
      }

      if (res.isNew) {
        const newBadge = document.createElement("span");
        newBadge.className = "gacha-new-tag";
        newBadge.textContent = "NEW!";
        badgesBar.appendChild(newBadge);
      }

      const portraitFrame = document.createElement("div");
      portraitFrame.className = "gacha-portrait-frame";

      const portraitImg = document.createElement("img");
      portraitImg.className = "gacha-portrait-img";
      portraitImg.src = getCollectionPortraitUrl(res.student.schaleId);
      portraitImg.alt = res.student.name;
      portraitImg.loading = "eager";
      portraitImg.onerror = () => {
        portraitImg.remove();
        const fb = document.createElement("div");
        fb.className = "gacha-portrait-fallback";
        fb.style.background = `linear-gradient(135deg, ${res.student.accent}, #1e3a8a)`;
        fb.textContent = res.student.icon;
        portraitFrame.appendChild(fb);
      };
      portraitFrame.appendChild(portraitImg);

      const info = document.createElement("div");
      info.className = "gacha-card-info";

      const stars = document.createElement("div");
      stars.className = "gacha-stars";
      stars.textContent = "★".repeat(res.student.rarity);

      const name = document.createElement("strong");
      name.className = "gacha-student-name";
      name.textContent = res.student.name;

      const acad = document.createElement("span");
      acad.className = "gacha-academy";
      acad.textContent = res.student.academy;

      info.append(stars, name, acad);
      back.append(badgesBar, portraitFrame, info);
      inner.append(front, back);
      slot.appendChild(inner);

      slot.addEventListener("click", () => flipCardAt(idx, false));
      slot.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          flipCardAt(idx, false);
        }
      });

      activeSlotEls.push(slot);
      return slot;
    });

    resultsGrid.replaceChildren(...nodes);
    checkAllFlippedAndCelebrate();

    if (autoFlipImmediate) {
      window.setTimeout(() => flipAllSequential(), 160);
    } else {
      playGachaSound("reveal");
    }
  }

  function flipAllSequential() {
    let delay = 0;
    let hasAny3 = false;
    activeBoardResults.forEach((res, idx) => {
      if (res.flipped) return;
      if (res.student.rarity === 3) hasAny3 = true;
      window.setTimeout(() => {
        flipCardAt(idx, true);
      }, delay);
      delay += 72;
    });
    if (delay > 0) {
      playGachaSound(hasAny3 ? "rainbow" : "reveal");
    }
  }

  function startPull(count: 1 | 10) {
    const cost = count === 1 ? 120 : 1200;
    if (state.pyroxene < cost) {
      showToast("青辉石不足啦！点击右上角「+ 领 12000 钻」免费补满吧～");
      return;
    }

    state.pyroxene -= cost;
    syncUI();

    const tempOwned = new Set(Object.keys(state.owned));
    const batch: PullResult[] = [];
    let has2OrHigher = false;

    for (let i = 0; i < count; i += 1) {
      const force2Plus = count === 10 && i === 9 && !has2OrHigher;
      const { student, isPickup } = rollOne(force2Plus);
      if (student.rarity >= 2) has2OrHigher = true;
      const isNew = !tempOwned.has(student.id);
      tempOwned.add(student.id);

      // 15% exciting fake-out where a 3★ hides inside a blue/gold envelope!
      const isFakeout = student.rarity === 3 && Math.random() < 0.15;
      const envelopeTier: "blue" | "gold" | "rainbow" =
        student.rarity === 3
          ? isFakeout
            ? Math.random() < 0.5
              ? "gold"
              : "blue"
            : "rainbow"
          : student.rarity === 2
            ? "gold"
            : "blue";

      batch.push({ student, isNew, isPickup, envelopeTier, isFakeout, flipped: false });
    }

    pendingResults = batch;
    const showRainbowOmen = batch.some((b) => b.envelopeTier === "rainbow");

    if (resultsGrid) resultsGrid.hidden = true;
    if (emptyPrompt) emptyPrompt.hidden = true;
    if (actionBar) actionBar.hidden = true;
    if (cutinBanner) cutinBanner.hidden = true;

    if (signStage) {
      signStage.hidden = false;
      signStage.classList.toggle("is-rainbow", showRainbowOmen);
    }
    if (omenTitle) {
      omenTitle.textContent = showRainbowOmen
        ? "🌈 什亭之匣绽放出了耀眼的紫粉彩光！！快签字空投 3★ 彩信封！"
        : "💠 阿罗娜递来了募集信封，请在下方画一笔签字空投～";
      omenTitle.style.color = showRainbowOmen ? "#d946ef" : "var(--blue-900)";
    }

    const ctx = signCanvas?.getContext("2d");
    if (ctx && signCanvas) {
      ctx.clearRect(0, 0, signCanvas.width, signCanvas.height);
    }
    if (signWatermark) signWatermark.style.opacity = "1";

    playGachaSound(showRainbowOmen ? "rainbow" : "blue");
  }

  pull1Btn?.addEventListener("click", () => startPull(1));
  pull10Btn?.addEventListener("click", () => startPull(10));
  fastRevealBtn?.addEventListener("click", () => deployEnvelopesBoard(false));
  flipAllBtn?.addEventListener("click", flipAllSequential);

  const handleExportPoster = async () => {
    if (!activeBoardResults.length) return;
    showToast("📸 正在绘制你的专属沙勒十连战报长图...");
    await exportRecruitmentPoster(activeBoardResults, getBannerDisplayName(), state);
    showToast("✨ 战报长图已保存下载！");
  };
  exportPosterBtn?.addEventListener("click", handleExportPoster);

  // 200 Recruitment Points Spark Exchange
  sparkBtn?.addEventListener("click", () => {
    if (state.pity < 200) return;
    state.pity -= 200;
    const target = activeBanner === "fes" ? STUDENTS[1] : STUDENTS[0];
    const isNew = !state.owned[target.id];
    pendingResults = [
      {
        student: target,
        isNew,
        isPickup: true,
        envelopeTier: "rainbow",
        isFakeout: false,
        flipped: false,
      },
    ];
    state.totalPulls -= 1;
    state.pity -= 1;
    deployEnvelopesBoard(true);
    showToast(`🌟 已消耗 200 招募点数保底兑换 3★「${target.name}」！`);
  });

  // Interactive Signature Drawing Canvas
  if (signCanvas) {
    let drawing = false;
    let strokeDistance = 0;
    let lastX = 0;
    let lastY = 0;

    const getCanvasCoords = (e: PointerEvent) => {
      const rect = signCanvas.getBoundingClientRect();
      const scaleX = signCanvas.width / rect.width;
      const scaleY = signCanvas.height / rect.height;
      return {
        x: (e.clientX - rect.left) * scaleX,
        y: (e.clientY - rect.top) * scaleY,
      };
    };

    signCanvas.addEventListener("pointerdown", (e) => {
      if (!pendingResults) return;
      drawing = true;
      strokeDistance = 0;
      const pt = getCanvasCoords(e);
      lastX = pt.x;
      lastY = pt.y;
      if (signWatermark) signWatermark.style.opacity = "0.15";
      signCanvas.setPointerCapture?.(e.pointerId);
    });

    signCanvas.addEventListener("pointermove", (e) => {
      if (!drawing || !pendingResults) return;
      const ctx = signCanvas.getContext("2d");
      if (!ctx) return;
      const pt = getCanvasCoords(e);
      const isRainbow = signStage?.classList.contains("is-rainbow");
      ctx.strokeStyle = isRainbow ? "#ec4899" : "#27a8ff";
      ctx.lineWidth = 4.5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(lastX, lastY);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();

      strokeDistance += Math.hypot(pt.x - lastX, pt.y - lastY);
      lastX = pt.x;
      lastY = pt.y;
    });

    const finishSign = () => {
      if (!drawing) return;
      drawing = false;
      if (strokeDistance > 18 && pendingResults) {
        window.setTimeout(() => deployEnvelopesBoard(false), 180);
      }
    };

    signCanvas.addEventListener("pointerup", finishSign);
    signCanvas.addEventListener("pointercancel", finishSign);
  }

  resetStatsBtn?.addEventListener("click", () => {
    if (!window.confirm("确定要重置模拟抽卡记录与已收集学生图鉴吗？")) return;
    state = {
      pyroxene: 24000,
      pity: 0,
      totalPulls: 0,
      total3Stars: 0,
      owned: {},
    };
    activeBoardResults = [];
    saveState(state);
    if (resultsGrid) resultsGrid.hidden = true;
    if (signStage) signStage.hidden = true;
    if (actionBar) actionBar.hidden = true;
    if (cutinBanner) cutinBanner.hidden = true;
    if (emptyPrompt) emptyPrompt.hidden = false;
    syncUI();
    showToast("已重置抽卡记录并重新发放 24,000 青辉石！");
  });

  const onExternalPyroxene = () => {
    state = loadState();
    syncUI();
  };
  window.addEventListener("kb:pyroxene-changed", onExternalPyroxene);

  syncUI();
}
