export interface AchievementDef {
  id: string;
  icon: string;
  title: string;
  desc: string;
  reward: number;
  secret?: boolean;
}

export interface AchievementState {
  unlocked: Record<string, string>; // id -> ISO date string
  headpatCount: number;
}

export interface GachaWalletSnapshot {
  pyroxene: number;
  pity: number;
  totalPulls: number;
  total3Stars: number;
  owned: Record<string, number>;
}

const ACH_STORAGE_KEY = "kb_achievements_v1";
const GACHA_WALLET_KEY = "kb_arona_gacha_v1";
const PIXEL_AVATAR_KEY = "kb_pixel_halo_avatar_v1";

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: "headpat_master",
    icon: "🏖️",
    title: "摸头大师",
    desc: "触发圣娅记忆大厅互动语音或播放台词 3 次",
    reward: 600,
  },
  {
    id: "gacha_ssr",
    icon: "🌈",
    title: "天选欧皇",
    desc: "在阿罗娜抽卡机或终端中成功抽出 3★ 彩光学生",
    reward: 600,
  },
  {
    id: "midnight_shittim",
    icon: "🌙",
    title: "深夜什亭管理员",
    desc: "切换至「普拉娜·夜」暗黑主题并呼出 Ctrl+K 命令终端",
    reward: 400,
  },
  {
    id: "focus_sensei",
    icon: "🍅",
    title: "自律的老师",
    desc: "在沙勒专注自习室完成 1 轮番茄钟专注打卡",
    reward: 600,
  },
  {
    id: "arcade_ace",
    icon: "🕹️",
    title: "电玩部王牌",
    desc: "在基沃托斯电玩厅蓝信封拦截战或 2048 刷新高分",
    reward: 600,
  },
  {
    id: "momotalk_creator",
    icon: "💬",
    title: "沙勒大导演",
    desc: "在 MomoTalk 梗图工坊导出一张剧场长图或 Markdown 剧本",
    reward: 400,
  },
  {
    id: "terminal_hacker",
    icon: "🖥️",
    title: "什亭终端骇客",
    desc: "在极客终端中触发隐藏指令彩蛋",
    reward: 400,
    secret: true,
  },
  {
    id: "konami_firewall",
    icon: "✨",
    title: "突破防火墙的老师",
    desc: "输入秘密指令 ↑↑↓↓←→←→BA 召唤全屏阿罗娜彩信封雨",
    reward: 1200,
    secret: true,
  },
];

/* ==========================================================================
   1. Shared Pyroxene Wallet Sync (Links Focus / Arcade / Terminal / Gacha)
   ========================================================================== */
export function readPyroxeneWallet(): GachaWalletSnapshot {
  try {
    const raw = JSON.parse(localStorage.getItem(GACHA_WALLET_KEY) || "null");
    if (raw && typeof raw.pyroxene === "number") {
      return {
        pyroxene: raw.pyroxene,
        pity: Number(raw.pity) || 0,
        totalPulls: Number(raw.totalPulls) || 0,
        total3Stars: Number(raw.total3Stars) || 0,
        owned: raw.owned && typeof raw.owned === "object" ? raw.owned : {},
      };
    }
  } catch {
    // ignore
  }
  return { pyroxene: 24000, pity: 0, totalPulls: 0, total3Stars: 0, owned: {} };
}

export function writePyroxeneWallet(next: GachaWalletSnapshot) {
  try {
    localStorage.setItem(GACHA_WALLET_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent("kb:pyroxene-changed", { detail: next }));
}

export function awardPyroxenes(amount: number): number {
  const wallet = readPyroxeneWallet();
  wallet.pyroxene = Math.max(0, wallet.pyroxene + Math.round(amount));
  writePyroxeneWallet(wallet);
  return wallet.pyroxene;
}

/* ==========================================================================
   2. Custom 16x16 Pixel Halo Avatar Storage
   ========================================================================== */
export function getCustomPixelAvatar(): string {
  try {
    const v = localStorage.getItem(PIXEL_AVATAR_KEY) || "";
    return v.startsWith("data:image/") ? v : "";
  } catch {
    return "";
  }
}

export function setCustomPixelAvatar(dataUrl: string) {
  try {
    if (!dataUrl) {
      localStorage.removeItem(PIXEL_AVATAR_KEY);
    } else {
      localStorage.setItem(PIXEL_AVATAR_KEY, dataUrl);
    }
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent("kb:pixel-avatar-changed", { detail: dataUrl }));
}

/* ==========================================================================
   3. Persistent Achievement Store & Blue Archive Unlock Toast
   ========================================================================== */
export function loadAchievementState(): AchievementState {
  try {
    const raw = JSON.parse(localStorage.getItem(ACH_STORAGE_KEY) || "null");
    if (raw && typeof raw === "object") {
      return {
        unlocked: raw.unlocked && typeof raw.unlocked === "object" ? raw.unlocked : {},
        headpatCount: Number(raw.headpatCount) || 0,
      };
    }
  } catch {
    // ignore
  }
  return { unlocked: {}, headpatCount: 0 };
}

function saveAchievementState(state: AchievementState) {
  try {
    localStorage.setItem(ACH_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent("kb:achievements-changed", { detail: state }));
}

function playAchievementFanfare() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!window.__KB_AUDIO_CTX__) window.__KB_AUDIO_CTX__ = new AudioCtx();
    const ctx = window.__KB_AUDIO_CTX__;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});

    const notes = [587.33, 739.99, 880, 1174.66];
    notes.forEach((freq, i) => {
      const now = ctx.currentTime + i * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.085, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    });
  } catch {
    // ignore
  }
}

let toastHideTimer = 0;

function showAchievementToast(def: AchievementDef) {
  let el = document.getElementById("baAchievementToast");
  if (!el) {
    el = document.createElement("div");
    el.id = "baAchievementToast";
    el.className = "ba-ach-toast";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    document.body.appendChild(el);
  }

  el.replaceChildren();

  const iconBox = document.createElement("div");
  iconBox.className = "ba-ach-toast-icon";
  iconBox.textContent = def.icon;

  const textWrap = document.createElement("div");
  textWrap.className = "ba-ach-toast-body";

  const kicker = document.createElement("small");
  kicker.textContent = "SCHALE ACHIEVEMENT · 成就解锁";

  const title = document.createElement("strong");
  title.textContent = `🏆 ${def.title}`;

  const desc = document.createElement("span");
  desc.textContent = def.desc;

  textWrap.append(kicker, title, desc);

  const reward = document.createElement("div");
  reward.className = "ba-ach-toast-reward";
  reward.textContent = `+${def.reward} 💎`;

  el.append(iconBox, textWrap, reward);

  el.classList.remove("is-visible");
  void el.offsetWidth;
  el.classList.add("is-visible");

  window.clearTimeout(toastHideTimer);
  toastHideTimer = window.setTimeout(() => {
    el?.classList.remove("is-visible");
  }, 4600);
}

export function unlockAchievement(id: string): boolean {
  const def = ACHIEVEMENTS.find((a) => a.id === id);
  if (!def) return false;
  const state = loadAchievementState();
  if (state.unlocked[id]) return false;

  state.unlocked[id] = new Date().toISOString();
  saveAchievementState(state);
  awardPyroxenes(def.reward);
  playAchievementFanfare();
  showAchievementToast(def);
  return true;
}

export function recordHeadpatInteraction() {
  const state = loadAchievementState();
  state.headpatCount += 1;
  saveAchievementState(state);
  if (state.headpatCount >= 3) {
    unlockAchievement("headpat_master");
  }
}

/* ==========================================================================
   4. Full-Screen Arona Rainbow Envelope Rain (Konami Code & Celebrations)
   ========================================================================== */
export function triggerRainbowEnvelopeRain(durationMs = 4200) {
  if (document.getElementById("aronaEnvelopeRainCanvas")) return;

  const canvas = document.createElement("canvas");
  canvas.id = "aronaEnvelopeRainCanvas";
  canvas.style.cssText =
    "position:fixed;inset:0;width:100vw;height:100vh;z-index:95;pointer-events:none;";
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let w = window.innerWidth;
  let h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  document.body.appendChild(canvas);

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    canvas.remove();
    return;
  }
  ctx.scale(dpr, dpr);

  interface Drop {
    x: number;
    y: number;
    vx: number;
    vy: number;
    rot: number;
    vrot: number;
    scale: number;
    tier: "rainbow" | "gold" | "blue";
  }

  const drops: Drop[] = Array.from({ length: 46 }, (_, i) => ({
    x: Math.random() * w,
    y: -60 - Math.random() * h * 0.85,
    vx: (Math.random() - 0.5) * 1.8,
    vy: 3.4 + Math.random() * 4.4,
    rot: (Math.random() - 0.5) * 0.8,
    vrot: (Math.random() - 0.5) * 0.06,
    scale: 0.72 + Math.random() * 0.55,
    tier: i % 3 === 0 ? "rainbow" : i % 3 === 1 ? "gold" : "blue",
  }));

  const start = performance.now();

  function drawEnvelope(d: Drop, alpha: number) {
    if (!ctx) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(d.x, d.y);
    ctx.rotate(d.rot);
    ctx.scale(d.scale, d.scale);

    const ew = 44;
    const eh = 30;
    const grad = ctx.createLinearGradient(-ew / 2, -eh / 2, ew / 2, eh / 2);
    if (d.tier === "rainbow") {
      grad.addColorStop(0, "#ff7eb3");
      grad.addColorStop(0.5, "#c084fc");
      grad.addColorStop(1, "#38bdf8");
      ctx.shadowColor = "rgba(236, 72, 153, 0.7)";
      ctx.shadowBlur = 14;
    } else if (d.tier === "gold") {
      grad.addColorStop(0, "#fef08a");
      grad.addColorStop(1, "#f59e0b");
      ctx.shadowColor = "rgba(245, 158, 11, 0.5)";
      ctx.shadowBlur = 8;
    } else {
      grad.addColorStop(0, "#bae6fd");
      grad.addColorStop(1, "#27a8ff");
      ctx.shadowColor = "rgba(39, 168, 255, 0.45)";
      ctx.shadowBlur = 8;
    }

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(-ew / 2, -eh / 2, ew, eh, 5);
    ctx.fill();

    // Flap lines
    ctx.strokeStyle = "rgba(255,255,255,0.88)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-ew / 2 + 2, -eh / 2 + 2);
    ctx.lineTo(0, 3);
    ctx.lineTo(ew / 2 - 2, -eh / 2 + 2);
    ctx.stroke();

    // Wax seal dot
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(0, 3, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function frame(now: number) {
    if (!ctx) return;
    const elapsed = now - start;
    if (elapsed > durationMs) {
      canvas.remove();
      return;
    }
    ctx.clearRect(0, 0, w, h);
    const fade = elapsed > durationMs - 850 ? Math.max(0, (durationMs - elapsed) / 850) : 1;

    for (const d of drops) {
      d.x += d.vx;
      d.y += d.vy;
      d.rot += d.vrot;
      if (d.y > h + 50 && elapsed < durationMs - 1100) {
        d.y = -40;
        d.x = Math.random() * w;
      }
      drawEnvelope(d, fade);
    }
    window.requestAnimationFrame(frame);
  }

  window.requestAnimationFrame(frame);
}

/* ==========================================================================
   5. Boot Konami Code & DevTools ASCII Schale Halo
   ========================================================================== */
let easterEggsBooted = false;

export function bootSiteEasterEggs(showToast: (msg: string) => void) {
  if (easterEggsBooted) return;
  easterEggsBooted = true;

  // Styled DevTools Schale Halo Welcome
  try {
    console.log(
      "%c   ✦ SCHALE // SHITTIM CHEST OS v3.2 ✦   \n%c" +
        "        .-''''''-.         Welcome, Sensei!\n" +
        "      .'  .--.    '.       Blog: KuaileBozi\n" +
        "     /   / 💠 \\     \\      Hint: Try ↑↑↓↓←→←→BA on any page,\n" +
        "     \\   \\    /     /      or open /terminal/ for Shittim CLI!\n" +
        "      '.  '--'    .'\n" +
        "        '-......-'",
      "background:linear-gradient(90deg,#1279dc,#ff7eb3);color:#fff;font-weight:900;padding:4px 10px;border-radius:6px;font-size:13px;",
      "color:#27a8ff;font-family:monospace;font-size:12px;line-height:1.45;"
    );
  } catch {
    // ignore
  }

  // Global Konami Code Listener (↑↑↓↓←→←→BA)
  const seq = [
    "arrowup",
    "arrowup",
    "arrowdown",
    "arrowdown",
    "arrowleft",
    "arrowright",
    "arrowleft",
    "arrowright",
    "b",
    "a",
  ];
  let cursor = 0;

  document.addEventListener("keydown", (e) => {
    const active = document.activeElement;
    if (
      active &&
      (active.tagName === "INPUT" ||
        active.tagName === "TEXTAREA" ||
        (active as HTMLElement).isContentEditable)
    ) {
      return;
    }
    const key = e.key.toLowerCase();
    if (key === seq[cursor]) {
      cursor += 1;
      if (cursor === seq.length) {
        cursor = 0;
        triggerRainbowEnvelopeRain(4600);
        const firstUnlock = unlockAchievement("konami_firewall");
        if (!firstUnlock) {
          awardPyroxenes(120);
          showToast("🌈 密令触发成功！阿罗娜空投了一波彩光信封雨 (+120 💎)！");
        } else {
          showToast("🌈 隐藏密令破解成功！阿罗娜全屏空投彩光信封雨！");
        }
      }
    } else {
      cursor = key === seq[0] ? 1 : 0;
    }
  });
}
