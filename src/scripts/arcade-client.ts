import {
  awardPyroxenes,
  readPyroxeneWallet,
  unlockAchievement,
} from "./achievements";

interface ArcadeScores {
  envelopeBest: number;
  g2048Best: number;
}

const SCORES_KEY = "kb_arcade_scores_v1";

function loadScores(): ArcadeScores {
  try {
    const raw = JSON.parse(localStorage.getItem(SCORES_KEY) || "null");
    if (raw && typeof raw === "object") {
      return {
        envelopeBest: Number(raw.envelopeBest) || 0,
        g2048Best: Number(raw.g2048Best) || 0,
      };
    }
  } catch {
    // ignore
  }
  return { envelopeBest: 0, g2048Best: 0 };
}

function saveScores(s: ArcadeScores) {
  try {
    localStorage.setItem(SCORES_KEY, JSON.stringify(s));
  } catch {
    // ignore
  }
}

function playArcadeSfx(kind: "slap" | "rainbow" | "hurt" | "merge") {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = window.__KB_AUDIO_CTX__ || new AudioCtx();
    window.__KB_AUDIO_CTX__ = ctx;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (kind === "slap") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.08);
      gain.gain.setValueAtTime(0.075, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    } else if (kind === "rainbow") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(1568, now + 0.16);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    } else if (kind === "hurt") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.18);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    } else {
      osc.type = "sine";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.07);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    }
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.23);
  } catch {
    // ignore
  }
}

interface TierMeta {
  value: number;
  name: string;
  schaleId: number;
  bg: string;
  color: string;
}

const G2048_TIERS: TierMeta[] = [
  { value: 2, name: "小玉", schaleId: 26001, bg: "#e0f2fe", color: "#0369a1" },
  { value: 4, name: "铃美", schaleId: 16003, bg: "#dbeafe", color: "#1d4ed8" },
  { value: 8, name: "明日奈", schaleId: 16001, bg: "#cffafe", color: "#0e7490" },
  { value: 16, name: "桃井", schaleId: 13011, bg: "#ffe4e6", color: "#be123c" },
  { value: 32, name: "睦月", schaleId: 13006, bg: "#fef3c7", color: "#b45309" },
  { value: 64, name: "芹香", schaleId: 13008, bg: "#e0e7ff", color: "#4338ca" },
  { value: 128, name: "优香", schaleId: 10053, bg: "#bfdbfe", color: "#1e3a8a" },
  { value: 256, name: "爱丽丝", schaleId: 10015, bg: "#7dd3fc", color: "#0c4a6e" },
  { value: 512, name: "未花", schaleId: 10059, bg: "#fbcfe8", color: "#9d174d" },
  { value: 1024, name: "白子＊恐怖", schaleId: 10100, bg: "#c4b5fd", color: "#4c1d95" },
  { value: 2048, name: "泳装圣娅", schaleId: 10123, bg: "linear-gradient(135deg,#ff7eb3,#a855f7,#38bdf8)", color: "#ffffff" },
];

function getTierMeta(val: number): TierMeta {
  return (
    G2048_TIERS.find((t) => t.value === val) || {
      value: val,
      name: "彩光传说",
      schaleId: 10123,
      bg: "linear-gradient(135deg,#f43f5e,#f59e0b)",
      color: "#ffffff",
    }
  );
}

export function initKivotosArcade(showToast: (msg: string) => void) {
  const root = document.querySelector<HTMLElement>("#blogShell [data-arcade-root]");
  if (!root || root.dataset.initialized === "1") return;
  root.dataset.initialized = "1";

  const pyroxenePill = document.getElementById("arcadePyroxenePill");
  const tabBtns = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-arcade-tab]"));
  const paneEnv = document.getElementById("arcadePaneEnvelope");
  const pane2048 = document.getElementById("arcadePane2048");

  let scores = loadScores();
  let activeGame: "envelope" | "2048" = "envelope";

  function syncPyroxenePill() {
    if (pyroxenePill) {
      pyroxenePill.textContent = `💎 ${readPyroxeneWallet().pyroxene.toLocaleString()} 青辉石`;
    }
  }

  tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.arcadeTab === "2048" ? "2048" : "envelope";
      activeGame = target;
      tabBtns.forEach((b) => {
        const active = b.dataset.arcadeTab === target;
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-selected", String(active));
      });
      if (paneEnv) paneEnv.hidden = target !== "envelope";
      if (pane2048) pane2048.hidden = target !== "2048";
    });
  });

  /* ========================================================================
     GAME 1: Arona Blue Envelope Reflex Interceptor
     ======================================================================== */
  const canvas = document.getElementById("envelopeGameCanvas") as HTMLCanvasElement | null;
  const overlay = document.getElementById("envelopeOverlay");
  const overlayTitle = document.getElementById("envelopeOverlayTitle");
  const overlayDesc = document.getElementById("envelopeOverlayDesc");
  const overlayBtn = document.getElementById("envelopeOverlayBtn");
  const startTopBtn = document.getElementById("envStartBtn");

  const envScorePill = document.getElementById("envScorePill");
  const envComboPill = document.getElementById("envComboPill");
  const envTimerPill = document.getElementById("envTimerPill");
  const envLivesPill = document.getElementById("envLivesPill");
  const envBestPill = document.getElementById("envBestPill");

  interface FallingEnvelope {
    id: number;
    x: number;
    y: number;
    w: number;
    h: number;
    vy: number;
    vx: number;
    rot: number;
    tier: "blue" | "gold" | "rainbow";
  }

  interface FloatPop {
    x: number;
    y: number;
    text: string;
    color: string;
    life: number;
  }

  let envRunning = false;
  let envRaf = 0;
  let envScore = 0;
  let envCombo = 0;
  let envLives = 3;
  let envTimeLeft = 45;
  let envLastTs = 0;
  let envSpawnCooldown = 0;
  let envNextId = 1;
  let envelopes: FallingEnvelope[] = [];
  let pops: FloatPop[] = [];

  function syncEnvHud() {
    if (envScorePill) envScorePill.textContent = `得分 ${envScore}`;
    const mult = Math.min(4, 1 + Math.floor(envCombo / 5));
    if (envComboPill) envComboPill.textContent = `连击 ${envCombo} (×${mult})`;
    if (envTimerPill) envTimerPill.textContent = `⏱ ${Math.ceil(envTimeLeft)}s`;
    if (envLivesPill) envLivesPill.textContent = "❤️".repeat(Math.max(0, envLives)) || "💔";
    if (envBestPill) envBestPill.textContent = `最高分 ${scores.envelopeBest}`;
  }

  function finishEnvelopeGame(reason: string) {
    envRunning = false;
    window.cancelAnimationFrame(envRaf);
    const isRecord = envScore > scores.envelopeBest;
    if (isRecord) {
      scores.envelopeBest = envScore;
      saveScores(scores);
    }
    const reward = Math.min(600, Math.max(60, Math.floor(envScore / 15) * 10));
    if (envScore > 0) {
      awardPyroxenes(reward);
    }
    if (envScore >= 1200) {
      unlockAchievement("arcade_ace");
    }
    syncEnvHud();
    syncPyroxenePill();

    if (overlay && overlayTitle && overlayDesc && overlayBtn) {
      overlay.hidden = false;
      overlayTitle.textContent = isRecord ? "🏆 新纪录达成！" : "🕹️ 本轮拦截结束";
      overlayDesc.textContent = `${reason} 最终得分 ${envScore} 分，已为你发放 +${reward} 青辉石 💎！`;
      overlayBtn.textContent = "再来一局 ↻";
    }
  }

  function startEnvelopeGame() {
    envRunning = true;
    envScore = 0;
    envCombo = 0;
    envLives = 3;
    envTimeLeft = 45;
    envSpawnCooldown = 0.25;
    envelopes = [];
    pops = [];
    envLastTs = performance.now();
    if (overlay) overlay.hidden = true;
    syncEnvHud();
    window.cancelAnimationFrame(envRaf);
    envRaf = window.requestAnimationFrame(envelopeLoop);
  }

  function spawnEnvelope(W: number) {
    const r = Math.random();
    const tier: "blue" | "gold" | "rainbow" = r < 0.22 ? "rainbow" : r < 0.45 ? "gold" : "blue";
    const speedBoost = 1 + (45 - envTimeLeft) * 0.018;
    envelopes.push({
      id: envNextId++,
      x: 56 + Math.random() * (W - 112),
      y: -34,
      w: 76,
      h: 52,
      vy: (118 + Math.random() * 88) * speedBoost,
      vx: (Math.random() - 0.5) * 44,
      rot: (Math.random() - 0.5) * 0.24,
      tier,
    });
  }

  function envelopeLoop(now: number) {
    if (!envRunning || !canvas || !root?.isConnected) return;
    const dt = Math.min(0.05, (now - envLastTs) / 1000);
    envLastTs = now;

    envTimeLeft -= dt;
    if (envTimeLeft <= 0) {
      envTimeLeft = 0;
      finishEnvelopeGame("⏱ 45 秒时间到！");
      return;
    }

    const W = canvas.width;
    const H = canvas.height;
    const trayY = H - 56;

    envSpawnCooldown -= dt;
    if (envSpawnCooldown <= 0) {
      spawnEnvelope(W);
      envSpawnCooldown = Math.max(0.32, 0.78 - (45 - envTimeLeft) * 0.009);
    }

    // Update falling envelopes
    for (let i = envelopes.length - 1; i >= 0; i -= 1) {
      const e = envelopes[i];
      e.y += e.vy * dt;
      e.x += e.vx * dt;
      if (e.x < 46 || e.x > W - 46) e.vx *= -1;

      if (e.y + e.h / 2 >= trayY) {
        envelopes.splice(i, 1);
        if (e.tier === "rainbow") {
          envCombo += 1;
          const mult = Math.min(4, 1 + Math.floor(envCombo / 5));
          const pts = 300 * mult;
          envScore += pts;
          playArcadeSfx("rainbow");
          pops.push({ x: e.x, y: trayY - 12, text: `🌈 +${pts}`, color: "#f472b6", life: 1 });
        } else {
          envCombo = 0;
          envLives -= 1;
          playArcadeSfx("hurt");
          pops.push({ x: e.x, y: trayY - 12, text: "💙 漏接蓝光!", color: "#38bdf8", life: 1 });
          if (envLives <= 0) {
            finishEnvelopeGame("💔 什亭之匣被蓝信封塞满啦！");
            return;
          }
        }
      }
    }

    // Draw stage
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const isPlana = document.body.dataset.theme === "plana";
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, isPlana ? "#0a1730" : "#e8f6ff");
      bg.addColorStop(1, isPlana ? "#181d3f" : "#fff1f7");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Subtle tactical grid
      ctx.strokeStyle = isPlana ? "rgba(56,189,248,0.09)" : "rgba(39,168,255,0.12)";
      ctx.lineWidth = 1;
      for (let gx = 0; gx < W; gx += 40) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, H);
        ctx.stroke();
      }

      // Bottom Shittim Chest receiver bar
      const trayGrad = ctx.createLinearGradient(0, trayY, W, H);
      trayGrad.addColorStop(0, "#1279dc");
      trayGrad.addColorStop(0.5, "#6366f1");
      trayGrad.addColorStop(1, "#ec4899");
      ctx.fillStyle = trayGrad;
      ctx.fillRect(0, trayY, W, H - trayY);
      ctx.fillStyle = "#ffffff";
      ctx.font = '700 15px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = "center";
      ctx.fillText("▼ 什亭之匣收件区 · 只放行 🌈 3★ 彩信封，拍飞 💙 蓝/💛 金信封 ▼", W / 2, trayY + 33);

      // Draw Envelopes
      for (const e of envelopes) {
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(e.rot);
        const g = ctx.createLinearGradient(-e.w / 2, -e.h / 2, e.w / 2, e.h / 2);
        if (e.tier === "rainbow") {
          g.addColorStop(0, "#ff6fa1");
          g.addColorStop(0.5, "#a855f7");
          g.addColorStop(1, "#38bdf8");
          ctx.shadowColor = "rgba(236, 72, 153, 0.55)";
          ctx.shadowBlur = 16;
        } else if (e.tier === "gold") {
          g.addColorStop(0, "#fde047");
          g.addColorStop(1, "#f59e0b");
          ctx.shadowColor = "rgba(245, 158, 11, 0.35)";
          ctx.shadowBlur = 8;
        } else {
          g.addColorStop(0, "#7dd3fc");
          g.addColorStop(1, "#1279dc");
          ctx.shadowColor = "rgba(18, 121, 220, 0.32)";
          ctx.shadowBlur = 8;
        }

        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.roundRect(-e.w / 2, -e.h / 2, e.w, e.h, 8);
        ctx.fill();

        ctx.strokeStyle = "rgba(255,255,255,0.9)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-e.w / 2 + 4, -e.h / 2 + 4);
        ctx.lineTo(0, 5);
        ctx.lineTo(e.w / 2 - 4, -e.h / 2 + 4);
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.fillStyle = "#ffffff";
        ctx.font = '800 13px "PingFang SC", sans-serif';
        ctx.textAlign = "center";
        ctx.fillText(
          e.tier === "rainbow" ? "🌈 3★" : e.tier === "gold" ? "💛 2★" : "💙 1★",
          0,
          19
        );
        ctx.restore();
      }

      // Floating score popups
      for (let i = pops.length - 1; i >= 0; i -= 1) {
        const p = pops[i];
        p.y -= 42 * dt;
        p.life -= dt * 1.4;
        if (p.life <= 0) {
          pops.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.font = '900 18px "PingFang SC", sans-serif';
        ctx.textAlign = "center";
        ctx.fillText(p.text, p.x, p.y);
        ctx.restore();
      }
    }

    syncEnvHud();
    envRaf = window.requestAnimationFrame(envelopeLoop);
  }

  canvas?.addEventListener("pointerdown", (ev) => {
    if (!envRunning || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = ((ev.clientX - rect.left) / rect.width) * canvas.width;
    const py = ((ev.clientY - rect.top) / rect.height) * canvas.height;

    for (let i = envelopes.length - 1; i >= 0; i -= 1) {
      const e = envelopes[i];
      if (Math.abs(px - e.x) <= e.w * 0.65 && Math.abs(py - e.y) <= e.h * 0.68) {
        envelopes.splice(i, 1);
        if (e.tier === "rainbow") {
          envCombo = 0;
          envLives -= 1;
          playArcadeSfx("hurt");
          pops.push({ x: e.x, y: e.y, text: "😭 误拍彩光!", color: "#ef4444", life: 1.1 });
          if (envLives <= 0) {
            finishEnvelopeGame("😭 居然亲手把 3★ 彩光拍飞啦！");
            return;
          }
        } else {
          envCombo += 1;
          const mult = Math.min(4, 1 + Math.floor(envCombo / 5));
          const pts = (e.tier === "blue" ? 100 : 60) * mult;
          envScore += pts;
          playArcadeSfx("slap");
          pops.push({ x: e.x, y: e.y, text: `💥 +${pts}`, color: "#0ea5e9", life: 0.9 });
        }
        syncEnvHud();
        break;
      }
    }
  });

  startTopBtn?.addEventListener("click", startEnvelopeGame);
  overlayBtn?.addEventListener("click", startEnvelopeGame);

  /* ========================================================================
     GAME 2: 2048 Schale Card Merge
     ======================================================================== */
  const gridEl = document.getElementById("g2048Grid");
  const g2048ScorePill = document.getElementById("g2048ScorePill");
  const g2048BestPill = document.getElementById("g2048BestPill");
  const g2048MaxTilePill = document.getElementById("g2048MaxTilePill");
  const g2048NewBtn = document.getElementById("g2048NewBtn");
  const tierListEl = document.getElementById("g2048TierList");

  let board: number[][] = [];
  let g2048Score = 0;
  let rewardedMilestones = new Set<number>();

  if (tierListEl) {
    tierListEl.replaceChildren(
      ...G2048_TIERS.map((t) => {
        const chip = document.createElement("div");
        chip.className = "g2048-tier-chip";
        const img = document.createElement("img");
        img.src = `https://schaledb.com/images/student/icon/${t.schaleId}.webp`;
        img.alt = t.name;
        img.loading = "lazy";
        const txt = document.createElement("span");
        txt.textContent = `${t.value} · ${t.name}`;
        chip.append(img, txt);
        return chip;
      })
    );
  }

  function spawn2048Tile() {
    const empties: Array<[number, number]> = [];
    for (let r = 0; r < 4; r += 1) {
      for (let c = 0; c < 4; c += 1) {
        if (board[r][c] === 0) empties.push([r, c]);
      }
    }
    if (!empties.length) return;
    const [r, c] = empties[Math.floor(Math.random() * empties.length)];
    board[r][c] = Math.random() < 0.9 ? 2 : 4;
  }

  function render2048() {
    if (!gridEl) return;
    let maxVal = 2;
    const cells: HTMLElement[] = [];
    for (let r = 0; r < 4; r += 1) {
      for (let c = 0; c < 4; c += 1) {
        const val = board[r][c];
        if (val > maxVal) maxVal = val;
        const cell = document.createElement("div");
        cell.className = `g2048-cell${val ? " has-tile" : ""}${val >= 512 ? " is-high" : ""}`;
        if (val) {
          const meta = getTierMeta(val);
          cell.style.background = meta.bg;
          cell.style.color = meta.color;

          const img = document.createElement("img");
          img.className = "g2048-tile-icon";
          img.src = `https://schaledb.com/images/student/icon/${meta.schaleId}.webp`;
          img.alt = meta.name;
          img.loading = "eager";

          const num = document.createElement("strong");
          num.className = "g2048-tile-num";
          num.textContent = String(val);

          const nm = document.createElement("small");
          nm.className = "g2048-tile-name";
          nm.textContent = meta.name;

          cell.append(img, num, nm);
        }
        cells.push(cell);
      }
    }
    gridEl.replaceChildren(...cells);

    if (g2048Score > scores.g2048Best) {
      scores.g2048Best = g2048Score;
      saveScores(scores);
    }
    if (g2048ScorePill) g2048ScorePill.textContent = `分数 ${g2048Score}`;
    if (g2048BestPill) g2048BestPill.textContent = `最高分 ${scores.g2048Best}`;
    if (g2048MaxTilePill) {
      const m = getTierMeta(maxVal);
      g2048MaxTilePill.textContent = `最高合出 ${maxVal} (${m.name})`;
    }

    // Milestone Pyroxene rewards
    for (const ms of [256, 512, 1024, 2048]) {
      if (maxVal >= ms && !rewardedMilestones.has(ms)) {
        rewardedMilestones.add(ms);
        const bonus = ms === 2048 ? 1200 : ms === 1024 ? 600 : 300;
        awardPyroxenes(bonus);
        syncPyroxenePill();
        showToast(`🎉 2048 合出 ${ms}「${getTierMeta(ms).name}」！空投 +${bonus} 青辉石 💎`);
        if (ms >= 512) unlockAchievement("arcade_ace");
      }
    }
  }

  function reset2048() {
    board = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
    g2048Score = 0;
    rewardedMilestones = new Set();
    spawn2048Tile();
    spawn2048Tile();
    render2048();
  }

  function slideLine(line: number[]): { next: number[]; gained: number } {
    const nums = line.filter((v) => v !== 0);
    let gained = 0;
    const out: number[] = [];
    for (let i = 0; i < nums.length; i += 1) {
      if (i + 1 < nums.length && nums[i] === nums[i + 1]) {
        const merged = nums[i] * 2;
        out.push(merged);
        gained += merged;
        i += 1;
      } else {
        out.push(nums[i]);
      }
    }
    while (out.length < 4) out.push(0);
    return { next: out, gained };
  }

  function move2048(dir: "left" | "right" | "up" | "down") {
    let moved = false;
    let totalGain = 0;

    for (let i = 0; i < 4; i += 1) {
      let line: number[] = [];
      if (dir === "left") line = [...board[i]];
      else if (dir === "right") line = [...board[i]].reverse();
      else if (dir === "up") line = [board[0][i], board[1][i], board[2][i], board[3][i]];
      else line = [board[3][i], board[2][i], board[1][i], board[0][i]];

      const { next, gained } = slideLine(line);
      totalGain += gained;
      const finalLine = dir === "right" || dir === "down" ? [...next].reverse() : next;

      for (let j = 0; j < 4; j += 1) {
        if (dir === "left" || dir === "right") {
          if (board[i][j] !== finalLine[j]) moved = true;
          board[i][j] = finalLine[j];
        } else {
          if (board[j][i] !== finalLine[j]) moved = true;
          board[j][i] = finalLine[j];
        }
      }
    }

    if (moved) {
      g2048Score += totalGain;
      if (totalGain > 0) playArcadeSfx("merge");
      spawn2048Tile();
      render2048();
    }
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (!root.isConnected) {
      document.removeEventListener("keydown", onKeyDown);
      return;
    }
    if (activeGame !== "2048") return;
    const tag = (document.activeElement?.tagName || "").toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA") return;

    const map: Record<string, "left" | "right" | "up" | "down"> = {
      ArrowLeft: "left",
      a: "left",
      A: "left",
      ArrowRight: "right",
      d: "right",
      D: "right",
      ArrowUp: "up",
      w: "up",
      W: "up",
      ArrowDown: "down",
      s: "down",
      S: "down",
    };
    const dir = map[e.key];
    if (dir) {
      e.preventDefault();
      move2048(dir);
    }
  };
  document.addEventListener("keydown", onKeyDown);

  root.querySelectorAll<HTMLButtonElement>("[data-g2048-dir]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const dir = btn.dataset.g2048Dir as "left" | "right" | "up" | "down";
      move2048(dir);
    });
  });

  // Touch swipe on 2048 grid
  let touchX = 0;
  let touchY = 0;
  gridEl?.addEventListener(
    "touchstart",
    (e) => {
      const t = e.touches[0];
      if (!t) return;
      touchX = t.clientX;
      touchY = t.clientY;
    },
    { passive: true }
  );
  gridEl?.addEventListener("touchend", (e) => {
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - touchX;
    const dy = t.clientY - touchY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      move2048(dx > 0 ? "right" : "left");
    } else {
      move2048(dy > 0 ? "down" : "up");
    }
  });

  g2048NewBtn?.addEventListener("click", reset2048);

  const onSwapStop = () => {
    envRunning = false;
    window.cancelAnimationFrame(envRaf);
    document.removeEventListener("keydown", onKeyDown);
    document.removeEventListener("astro:before-swap", onSwapStop);
  };
  document.addEventListener("astro:before-swap", onSwapStop);

  syncPyroxenePill();
  syncEnvHud();
  reset2048();
}
