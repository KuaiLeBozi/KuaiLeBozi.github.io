import {
  awardPyroxenes,
  readPyroxeneWallet,
  unlockAchievement,
} from "./achievements";

interface FocusLogEntry {
  time: string;
  task: string;
  minutes: number;
  reward: number;
}

interface FocusStore {
  totalSessions: number;
  totalMinutes: number;
  logs: FocusLogEntry[];
}

const FOCUS_STORE_KEY = "kb_focus_stats_v1";

function loadFocusStore(): FocusStore {
  try {
    const raw = JSON.parse(localStorage.getItem(FOCUS_STORE_KEY) || "null");
    if (raw && typeof raw.totalSessions === "number") {
      return {
        totalSessions: raw.totalSessions,
        totalMinutes: Number(raw.totalMinutes) || 0,
        logs: Array.isArray(raw.logs) ? raw.logs : [],
      };
    }
  } catch {
    // ignore
  }
  return { totalSessions: 0, totalMinutes: 0, logs: [] };
}

function saveFocusStore(store: FocusStore) {
  try {
    localStorage.setItem(FOCUS_STORE_KEY, JSON.stringify(store));
  } catch {
    // ignore
  }
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

/**
 * Pure Web Audio API 0 KB Ambient Noise Synthesizer (Ocean Waves / Rain / Desk + Soft Key Taps)
 */
class AmbientNoiseEngine {
  private ctx: AudioContext | null = null;
  private oceanGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private deskGain: GainNode | null = null;
  private deskLevel = 0;
  private keyTapTimer = 0;
  private sources: AudioNode[] = [];

  private ensureContext(): AudioContext | null {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      return this.ctx;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    // Create 3-second seamless pink noise buffer
    const sampleRate = ctx.sampleRate;
    const len = sampleRate * 3;
    const pinkBuf = ctx.createBuffer(1, len, sampleRate);
    const data = pinkBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
      b6 = white * 0.115926;
    }

    // 1. Ocean waves: pink noise -> sweeping lowpass filter modulated by slow LFO
    const oceanSrc = ctx.createBufferSource();
    oceanSrc.buffer = pinkBuf;
    oceanSrc.loop = true;
    const oceanFilter = ctx.createBiquadFilter();
    oceanFilter.type = "lowpass";
    oceanFilter.frequency.value = 420;
    const waveLfo = ctx.createOscillator();
    waveLfo.type = "sine";
    waveLfo.frequency.value = 0.13; // ~7.7s wave cycle
    const waveLfoGain = ctx.createGain();
    waveLfoGain.gain.value = 260;
    waveLfo.connect(waveLfoGain);
    waveLfoGain.connect(oceanFilter.frequency);
    this.oceanGain = ctx.createGain();
    this.oceanGain.gain.value = 0;
    oceanSrc.connect(oceanFilter);
    oceanFilter.connect(this.oceanGain);
    this.oceanGain.connect(ctx.destination);
    oceanSrc.start();
    waveLfo.start();
    this.sources.push(oceanSrc, waveLfo);

    // 2. Soft rain: pink noise -> gentle bandpass
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = pinkBuf;
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = "bandpass";
    rainFilter.frequency.value = 1450;
    rainFilter.Q.value = 0.65;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;
    rainSrc.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(ctx.destination);
    rainSrc.start();
    this.sources.push(rainSrc);

    // 3. Cozy study room hum + rhythmic subtle mechanical key clicks
    const deskSrc = ctx.createBufferSource();
    deskSrc.buffer = pinkBuf;
    deskSrc.loop = true;
    const deskFilter = ctx.createBiquadFilter();
    deskFilter.type = "lowpass";
    deskFilter.frequency.value = 220;
    this.deskGain = ctx.createGain();
    this.deskGain.gain.value = 0;
    deskSrc.connect(deskFilter);
    deskFilter.connect(this.deskGain);
    this.deskGain.connect(ctx.destination);
    deskSrc.start();
    this.sources.push(deskSrc);

    this.scheduleKeyTap();
    return ctx;
  }

  private scheduleKeyTap() {
    window.clearTimeout(this.keyTapTimer);
    this.keyTapTimer = window.setTimeout(() => {
      if (this.ctx && this.deskLevel > 0.04 && this.ctx.state === "running") {
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(1600 + Math.random() * 900, now);
        osc.frequency.exponentialRampToValueAtTime(280, now + 0.018);
        gain.gain.setValueAtTime(0.032 * this.deskLevel, now);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.025);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.03);
      }
      if (this.ctx) this.scheduleKeyTap();
    }, 150 + Math.random() * 340);
  }

  setLevels(oceanPct: number, rainPct: number, deskPct: number) {
    const anyOn = oceanPct > 0 || rainPct > 0 || deskPct > 0;
    if (!anyOn && !this.ctx) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.deskLevel = deskPct / 100;
    this.oceanGain?.gain.setTargetAtTime((oceanPct / 100) * 0.42, now, 0.08);
    this.rainGain?.gain.setTargetAtTime((rainPct / 100) * 0.34, now, 0.08);
    this.deskGain?.gain.setTargetAtTime((deskPct / 100) * 0.28, now, 0.08);
  }

  dispose() {
    window.clearTimeout(this.keyTapTimer);
    this.sources.forEach((n) => {
      try {
        (n as AudioScheduledSourceNode).stop?.();
      } catch {
        // ignore
      }
    });
    this.sources = [];
    this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.oceanGain = null;
    this.rainGain = null;
    this.deskGain = null;
  }
}

function playFocusCompleteBell() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = window.__KB_AUDIO_CTX__ || new AudioCtx();
    window.__KB_AUDIO_CTX__ = ctx;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const t = ctx.currentTime + idx * 0.12;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  } catch {
    // ignore
  }
}

export function initFocusStudyRoom(showToast: (msg: string) => void) {
  const root = document.querySelector<HTMLElement>("#blogShell [data-focus-root]");
  if (!root || root.dataset.initialized === "1") return;
  root.dataset.initialized = "1";

  const pyroxenePill = document.getElementById("focusPyroxenePill");
  const todayPill = document.getElementById("focusTodayPill");
  const presetBtns = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-focus-min]"));
  const taskInput = document.getElementById("focusTaskInput") as HTMLInputElement | null;
  const customMinInput = document.getElementById("focusCustomMin") as HTMLInputElement | null;
  const dialProgress = document.getElementById("focusDialProgress") as SVGCircleElement | null;
  const stateLabel = document.getElementById("focusStateLabel");
  const timeDisplay = document.getElementById("focusTimeDisplay");
  const rewardHint = document.getElementById("focusRewardHint");
  const startBtn = document.getElementById("focusStartBtn") as HTMLButtonElement | null;
  const pauseBtn = document.getElementById("focusPauseBtn") as HTMLButtonElement | null;
  const resetBtn = document.getElementById("focusResetBtn") as HTMLButtonElement | null;
  const logList = document.getElementById("focusLogList");

  const oceanSlider = document.getElementById("noiseOceanSlider") as HTMLInputElement | null;
  const rainSlider = document.getElementById("noiseRainSlider") as HTMLInputElement | null;
  const deskSlider = document.getElementById("noiseDeskSlider") as HTMLInputElement | null;
  const oceanVal = document.getElementById("noiseOceanVal");
  const rainVal = document.getElementById("noiseRainVal");
  const deskVal = document.getElementById("noiseDeskVal");
  const muteAllBtn = document.getElementById("focusMuteAllBtn");
  const mixPresetBtns = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-mix-preset]"));

  const CIRCUMFERENCE = 2 * Math.PI * 94;
  if (dialProgress) {
    dialProgress.style.strokeDasharray = `${CIRCUMFERENCE}`;
    dialProgress.style.strokeDashoffset = "0";
  }

  let store = loadFocusStore();
  let durationSec = 25 * 60;
  let remainingSec = durationSec;
  let rewardAmount = 1200;
  let running = false;
  let timerId = 0;
  let targetEndTs = 0;
  const noiseEngine = new AmbientNoiseEngine();

  function computeRewardForMinutes(min: number): number {
    if (min >= 45) return 2400;
    if (min >= 20) return 1200;
    if (min >= 10) return 600;
    return 240;
  }

  function syncWalletAndStats() {
    const w = readPyroxeneWallet();
    if (pyroxenePill) pyroxenePill.textContent = `💎 ${w.pyroxene.toLocaleString()} 青辉石`;
    if (todayPill) {
      todayPill.textContent = `🍅 累计专注 ${store.totalSessions} 轮 · ${store.totalMinutes} 分钟`;
    }
    if (logList) {
      if (store.logs.length === 0) {
        const empty = document.createElement("p");
        empty.style.cssText = "margin:4px 0;color:var(--muted);font-size:0.82rem;";
        empty.textContent = "还没有专注记录，挑一个番茄时长开始今天的第一次心流打卡吧～";
        logList.replaceChildren(empty);
      } else {
        logList.replaceChildren(
          ...store.logs.slice(0, 6).map((item) => {
            const row = document.createElement("div");
            row.className = "focus-log-item";
            const left = document.createElement("div");
            const strong = document.createElement("strong");
            strong.textContent = item.task || "自由专注打卡";
            const small = document.createElement("small");
            small.textContent = `${item.time} · ${item.minutes} 分钟`;
            left.append(strong, small);

            const badge = document.createElement("span");
            badge.className = "tag-chip";
            badge.textContent = `+${item.reward} 💎`;
            row.append(left, badge);
            return row;
          })
        );
      }
    }
  }

  function renderDial() {
    if (timeDisplay) timeDisplay.textContent = formatClock(remainingSec);
    if (rewardHint) rewardHint.textContent = `完成后奖励 +${rewardAmount.toLocaleString()} 青辉石`;
    if (dialProgress) {
      const ratio = durationSec > 0 ? remainingSec / durationSec : 0;
      const offset = CIRCUMFERENCE * (1 - ratio);
      dialProgress.style.strokeDashoffset = String(offset);
    }
    if (startBtn) {
      startBtn.hidden = running;
      startBtn.textContent = remainingSec < durationSec ? "▶ 继续专注" : "▶ 开始专注";
    }
    if (pauseBtn) pauseBtn.hidden = !running;
    if (stateLabel) {
      stateLabel.textContent = running
        ? "FOCUSING · 正在心流专注中..."
        : remainingSec === 0
          ? "COMPLETED · 本轮专注达成！"
          : remainingSec < durationSec
            ? "PAUSED · 暂时歇一口气"
            : "READY · 准备专注";
    }
  }

  function applyMinutes(min: number, explicitReward?: number) {
    stopTimer();
    const clamped = Math.max(1, Math.min(120, Math.round(min)));
    durationSec = clamped * 60;
    remainingSec = durationSec;
    rewardAmount = explicitReward ?? computeRewardForMinutes(clamped);
    if (customMinInput) customMinInput.value = String(clamped);
    renderDial();
  }

  function stopTimer() {
    running = false;
    window.clearInterval(timerId);
    timerId = 0;
  }

  function completeSession() {
    stopTimer();
    remainingSec = 0;
    const mins = Math.max(1, Math.round(durationSec / 60));
    const taskName = (taskInput?.value || "").trim() || "沙勒安静自习";
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

    store.totalSessions += 1;
    store.totalMinutes += mins;
    store.logs.unshift({
      time: timeStr,
      task: taskName,
      minutes: mins,
      reward: rewardAmount,
    });
    store.logs = store.logs.slice(0, 20);
    saveFocusStore(store);

    awardPyroxenes(rewardAmount);
    unlockAchievement("focus_sensei");
    playFocusCompleteBell();
    syncWalletAndStats();
    renderDial();
    showToast(`🍅 专注 ${mins} 分钟达成！阿罗娜向你的抽卡钱包空投了 +${rewardAmount} 青辉石 💎`);
  }

  function startTimer() {
    if (running) return;
    if (remainingSec <= 0) remainingSec = durationSec;
    running = true;
    targetEndTs = Date.now() + remainingSec * 1000;
    renderDial();
    timerId = window.setInterval(() => {
      if (!root?.isConnected) {
        stopTimer();
        noiseEngine.dispose();
        return;
      }
      const left = Math.ceil((targetEndTs - Date.now()) / 1000);
      if (left <= 0) {
        completeSession();
      } else {
        remainingSec = left;
        renderDial();
      }
    }, 250);
  }

  presetBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      presetBtns.forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      const m = Number(btn.dataset.focusMin || 25);
      const r = Number(btn.dataset.focusReward || computeRewardForMinutes(m));
      applyMinutes(m, r);
    });
  });

  customMinInput?.addEventListener("change", () => {
    presetBtns.forEach((b) => b.classList.remove("is-active"));
    applyMinutes(Number(customMinInput.value) || 25);
  });

  startBtn?.addEventListener("click", startTimer);
  pauseBtn?.addEventListener("click", () => {
    stopTimer();
    renderDial();
  });
  resetBtn?.addEventListener("click", () => {
    stopTimer();
    remainingSec = durationSec;
    renderDial();
  });

  function syncNoiseSliders() {
    const o = Number(oceanSlider?.value || 0);
    const r = Number(rainSlider?.value || 0);
    const d = Number(deskSlider?.value || 0);
    if (oceanVal) oceanVal.textContent = `${o}%`;
    if (rainVal) rainVal.textContent = `${r}%`;
    if (deskVal) deskVal.textContent = `${d}%`;
    noiseEngine.setLevels(o, r, d);
  }

  [oceanSlider, rainSlider, deskSlider].forEach((s) =>
    s?.addEventListener("input", syncNoiseSliders)
  );

  muteAllBtn?.addEventListener("click", () => {
    if (oceanSlider) oceanSlider.value = "0";
    if (rainSlider) rainSlider.value = "0";
    if (deskSlider) deskSlider.value = "0";
    syncNoiseSliders();
    showToast("🔇 已静音全部白噪音音轨");
  });

  mixPresetBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = btn.dataset.mixPreset;
      if (p === "beach") {
        if (oceanSlider) oceanSlider.value = "62";
        if (rainSlider) rainSlider.value = "10";
        if (deskSlider) deskSlider.value = "0";
      } else if (p === "rainy") {
        if (oceanSlider) oceanSlider.value = "15";
        if (rainSlider) rainSlider.value = "65";
        if (deskSlider) deskSlider.value = "35";
      } else {
        if (oceanSlider) oceanSlider.value = "0";
        if (rainSlider) rainSlider.value = "28";
        if (deskSlider) deskSlider.value = "55";
      }
      syncNoiseSliders();
      showToast(`🎧 已启用「${btn.textContent?.trim()}」白噪音混音`);
    });
  });

  const onWalletChange = () => {
    if (!root.isConnected) {
      window.removeEventListener("kb:pyroxene-changed", onWalletChange);
      return;
    }
    syncWalletAndStats();
  };
  window.addEventListener("kb:pyroxene-changed", onWalletChange);

  // Stop background noise cleanly when leaving /focus/ via SPA View Transition
  const onSwapCleanup = () => {
    stopTimer();
    noiseEngine.dispose();
    document.removeEventListener("astro:before-swap", onSwapCleanup);
  };
  document.addEventListener("astro:before-swap", onSwapCleanup);

  syncWalletAndStats();
  renderDial();
}
