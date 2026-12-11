interface StudentDef {
  id: string;
  name: string;
  rarity: 1 | 2 | 3;
  academy: string;
  icon: string;
}

interface PullResult {
  student: StudentDef;
  isNew: boolean;
  isPickup: boolean;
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
  // 3★ Students
  { id: "seia_swim", name: "圣娅 (泳装)", rarity: 3, academy: "三一综合学园", icon: "🏖️" },
  { id: "shiroko_terror", name: "白子＊恐怖", rarity: 3, academy: "阿拜多斯", icon: "🐺" },
  { id: "mika", name: "圣园未花", rarity: 3, academy: "三一综合学园", icon: "👑" },
  { id: "hina_dress", name: "空崎日奈 (礼服)", rarity: 3, academy: "格黑娜学园", icon: "🎻" },
  { id: "aris", name: "天童爱丽丝", rarity: 3, academy: "千禧年科技", icon: "🎮" },
  { id: "hoshino_swim", name: "小鸟游星野 (泳装)", rarity: 3, academy: "阿拜多斯", icon: "🐳" },
  { id: "yuuka_track", name: "早濑优香 (体操服)", rarity: 3, academy: "千禧年科技", icon: "📘" },
  { id: "aru", name: "陆八魔阿露", rarity: 3, academy: "格黑娜学园", icon: "💼" },
  { id: "azusa", name: "白洲梓", rarity: 3, academy: "三一综合学园", icon: "🕊️" },
  { id: "wakamo", name: "狐坂若藻", rarity: 3, academy: "百鬼夜行", icon: "🦊" },

  // 2★ Students
  { id: "momoi", name: "才羽桃井", rarity: 2, academy: "千禧年科技", icon: "🎧" },
  { id: "mutsuki", name: "浅黄睦月", rarity: 2, academy: "格黑娜学园", icon: "💣" },
  { id: "serika", name: "黑见芹香", rarity: 2, academy: "阿拜多斯", icon: "🍜" },
  { id: "fuuka", name: "爱清风香", rarity: 2, academy: "格黑娜学园", icon: "🍱" },
  { id: "hanako", name: "浦和花子", rarity: 2, academy: "三一综合学园", icon: "🌸" },
  { id: "akari", name: "鳄渊明里", rarity: 2, academy: "格黑娜学园", icon: "🍔" },

  // 1★ Students
  { id: "kotama", name: "音濑小玉", rarity: 1, academy: "千禧年科技", icon: "📻" },
  { id: "serina", name: "鹫见芹娜", rarity: 1, academy: "三一综合学园", icon: "🩺" },
  { id: "yoshimi", name: "伊原木好美", rarity: 1, academy: "三一综合学园", icon: "🍰" },
  { id: "haruka", name: "伊草遥香", rarity: 1, academy: "格黑娜学园", icon: "🌱" },
  { id: "asuna", name: "一之濑明日奈", rarity: 1, academy: "千禧年科技", icon: "🎀" },
  { id: "suzumi", name: "守月铃美", rarity: 1, academy: "三一综合学园", icon: "⚡" },
];

const POOL_3 = STUDENTS.filter((s) => s.rarity === 3);
const POOL_2 = STUDENTS.filter((s) => s.rarity === 2);
const POOL_1 = STUDENTS.filter((s) => s.rarity === 1);

function playGachaSound(kind: "rainbow" | "blue" | "reveal") {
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
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
        : kind === "reveal"
          ? [783.99, 1174.66]
          : [440, 587.33, 659.25];

    notes.forEach((freq, idx) => {
      const now = ctx.currentTime + idx * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === "rainbow" ? "triangle" : "sine";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    });
  } catch {
    // ignore audio errors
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

export function initGachaSimulator(showToast: (msg: string) => void) {
  const root = document.querySelector<HTMLElement>("#blogShell [data-gacha-root]");
  if (!root || root.dataset.initialized === "1") return;
  root.dataset.initialized = "1";

  const pyroxeneEl = document.getElementById("gachaPyroxene");
  const pityEl = document.getElementById("gachaPity");
  const refillBtn = document.getElementById("gachaRefillBtn") as HTMLButtonElement | null;
  const bannerTabs = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-banner-id]"));

  const signStage = document.getElementById("gachaSignStage");
  const omenTitle = document.getElementById("gachaOmenTitle");
  const signCanvas = document.getElementById("gachaSignCanvas") as HTMLCanvasElement | null;
  const signWatermark = document.getElementById("gachaSignWatermark");
  const fastRevealBtn = document.getElementById("gachaFastRevealBtn") as HTMLButtonElement | null;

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

  function syncUI() {
    if (pyroxeneEl) pyroxeneEl.textContent = String(state.pyroxene);
    if (pityEl) pityEl.textContent = `${state.pity} / 200`;
    if (sparkBtn) sparkBtn.hidden = state.pity < 200;

    if (statTotal) statTotal.textContent = `${state.totalPulls} 抽`;
    if (stat3Star) stat3Star.textContent = `${state.total3Stars} 人`;
    if (statRate) {
      const rate = state.totalPulls > 0 ? ((state.total3Stars / state.totalPulls) * 100).toFixed(2) : "0.00";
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
            chip.textContent = `${s.icon} ${"★".repeat(s.rarity)} ${s.name} ×${state.owned[s.id]}`;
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

  function revealPendingResults() {
    if (!pendingResults || !resultsGrid) return;
    const batch = pendingResults;
    pendingResults = null;

    if (signStage) signStage.hidden = true;
    if (emptyPrompt) emptyPrompt.hidden = true;
    resultsGrid.hidden = false;

    let batch3Count = 0;
    batch.forEach((item) => {
      state.totalPulls += 1;
      state.pity += 1;
      if (item.student.rarity === 3) {
        state.total3Stars += 1;
        batch3Count += 1;
      }
      state.owned[item.student.id] = (state.owned[item.student.id] || 0) + 1;
    });

    saveState(state);
    syncUI();

    resultsGrid.style.gridTemplateColumns =
      batch.length === 1 ? "minmax(180px, 240px)" : "";
    resultsGrid.style.justifyContent = batch.length === 1 ? "center" : "";

    resultsGrid.replaceChildren(
      ...batch.map((res, idx) => {
        const card = document.createElement("div");
        card.className = `gacha-card rarity-${res.student.rarity}`;
        card.style.animationDelay = `${idx * 45}ms`;

        if (res.isNew) {
          const newBadge = document.createElement("span");
          newBadge.className = "gacha-new-tag";
          newBadge.textContent = "NEW!";
          card.appendChild(newBadge);
        }
        if (res.isPickup) {
          const upBadge = document.createElement("span");
          upBadge.className = "gacha-up-tag";
          upBadge.textContent = "PICK UP";
          card.appendChild(upBadge);
        }

        const icon = document.createElement("div");
        icon.className = "gacha-avatar-icon";
        icon.textContent = res.student.icon;

        const stars = document.createElement("div");
        stars.className = "gacha-stars";
        stars.textContent = "★".repeat(res.student.rarity);

        const name = document.createElement("strong");
        name.className = "gacha-student-name";
        name.textContent = res.student.name;

        const acad = document.createElement("span");
        acad.className = "gacha-academy";
        acad.textContent = res.student.academy;

        card.append(icon, stars, name, acad);
        return card;
      })
    );

    playGachaSound(batch3Count > 0 ? "rainbow" : "reveal");
    if (batch3Count >= 2) {
      showToast(`🌈 欧皇降临！！一发入魂出了 ${batch3Count} 名三星学生！！`);
    } else if (batch3Count === 1) {
      const who = batch.find((b) => b.student.rarity === 3)!.student.name;
      showToast(`✨ 出彩啦！成功招募 3★ 学生「${who}」！`);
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
      batch.push({ student, isNew, isPickup });
    }

    pendingResults = batch;
    const has3Star = batch.some((b) => b.student.rarity === 3);
    // 15% chance of exciting "金变彩 (fake-out)" where blue envelope flips into 3★ on reveal!
    const showRainbowOmen = has3Star && Math.random() < 0.85;

    if (resultsGrid) resultsGrid.hidden = true;
    if (emptyPrompt) emptyPrompt.hidden = true;

    if (signStage) {
      signStage.hidden = false;
      signStage.classList.toggle("is-rainbow", showRainbowOmen);
    }
    if (omenTitle) {
      omenTitle.textContent = showRainbowOmen
        ? "🌈 什亭之匣绽放出了耀眼的紫粉彩光！！快签字迎接 3★ 学生！"
        : "💠 阿罗娜递来了募集信封，请在下方画一笔签字开封～";
      omenTitle.style.color = showRainbowOmen ? "#c02678" : "var(--blue-900)";
    }

    // Clear signature canvas
    const ctx = signCanvas?.getContext("2d");
    if (ctx && signCanvas) {
      ctx.clearRect(0, 0, signCanvas.width, signCanvas.height);
    }
    if (signWatermark) signWatermark.style.opacity = "1";

    playGachaSound(showRainbowOmen ? "rainbow" : "blue");
  }

  pull1Btn?.addEventListener("click", () => startPull(1));
  pull10Btn?.addEventListener("click", () => startPull(10));
  fastRevealBtn?.addEventListener("click", revealPendingResults);

  // 200 Recruitment Points Spark Exchange
  sparkBtn?.addEventListener("click", () => {
    if (state.pity < 200) return;
    state.pity -= 200;
    const target = activeBanner === "fes" ? STUDENTS[1] : STUDENTS[0];
    const isNew = !state.owned[target.id];
    pendingResults = [{ student: target, isNew, isPickup: true }];
    state.totalPulls -= 1; // Spark doesn't add an extra pull count
    state.pity -= 1;
    revealPendingResults();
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
        window.setTimeout(revealPendingResults, 180);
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
    saveState(state);
    if (resultsGrid) resultsGrid.hidden = true;
    if (signStage) signStage.hidden = true;
    if (emptyPrompt) emptyPrompt.hidden = false;
    syncUI();
    showToast("已重置抽卡记录并重新发放 24,000 青辉石！");
  });

  syncUI();
}
