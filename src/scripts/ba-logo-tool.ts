/**
 * Blue Archive Style Dual-Tone Halo Logo & Blog Cover Generator
 * Inspired by Nulla Lab's BA Logo Generator, extended with Schale tactical blog cover presets.
 */

export type BaCoverTheme = "transparent" | "schale" | "sunset" | "millennium" | "plana";

export interface BaLogoConfig {
  leftText: string;
  rightText: string;
  subtitle: string;
  theme: BaCoverTheme;
  haloOffsetX: number;
  haloOffsetY: number;
  skewDeg: number;
  fontSize: number;
}

export const PENDING_COVER_KEY = "kb_pending_ba_cover_v1";

export function renderBaLogoCanvas(canvas: HTMLCanvasElement, cfg: BaLogoConfig) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  const isDarkTheme = cfg.theme === "plana" || cfg.theme === "millennium";

  // 1. Optional Tactical Cover Background
  if (cfg.theme !== "transparent") {
    const grad = ctx.createLinearGradient(0, 0, W, H);
    if (cfg.theme === "schale") {
      grad.addColorStop(0, "#eff9ff");
      grad.addColorStop(0.55, "#d8f2ff");
      grad.addColorStop(1, "#ffeef7");
    } else if (cfg.theme === "sunset") {
      grad.addColorStop(0, "#fff5eb");
      grad.addColorStop(0.52, "#ffd9e8");
      grad.addColorStop(1, "#dbeafe");
    } else if (cfg.theme === "millennium") {
      grad.addColorStop(0, "#0b1936");
      grad.addColorStop(0.55, "#11366f");
      grad.addColorStop(1, "#0d2a58");
    } else {
      // plana midnight
      grad.addColorStop(0, "#071022");
      grad.addColorStop(0.55, "#16213e");
      grad.addColorStop(1, "#351a48");
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Tactical blueprint dot-grid & diagonal stripe bands
    ctx.save();
    ctx.fillStyle = isDarkTheme ? "rgba(125, 211, 252, 0.14)" : "rgba(18, 138, 250, 0.12)";
    for (let x = 28; x < W; x += 28) {
      for (let y = 28; y < H; y += 28) {
        ctx.beginPath();
        ctx.arc(x, y, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.strokeStyle = isDarkTheme ? "rgba(56, 189, 248, 0.11)" : "rgba(39, 168, 255, 0.12)";
    ctx.lineWidth = 22;
    for (let x = -120; x < 340; x += 58) {
      ctx.beginPath();
      ctx.moveTo(x, H);
      ctx.lineTo(x + 220, 0);
      ctx.stroke();
    }

    // Schale corner classification stamps
    ctx.fillStyle = isDarkTheme ? "rgba(186, 230, 253, 0.72)" : "rgba(16, 58, 125, 0.62)";
    ctx.font = '700 18px "JetBrains Mono", monospace';
    ctx.fillText("SCHALE // ARCHIVE FILE", 42, 52);
    ctx.textAlign = "right";
    ctx.fillText("KUAILEBOZI.GITHUB.IO", W - 42, H - 34);
    ctx.textAlign = "left";

    // Bottom neon accent bar
    const barGrad = ctx.createLinearGradient(0, 0, W, 0);
    barGrad.addColorStop(0, "#128afa");
    barGrad.addColorStop(0.6, "#38bdf8");
    barGrad.addColorStop(1, "#ff7eb3");
    ctx.fillStyle = barGrad;
    ctx.fillRect(0, H - 12, W, 12);
    ctx.restore();
  }

  // 2. Measure dual-tone skewed typography
  const fontStack = '"Nunito", "smiley-sans", "SchaleRoundLocal", "Microsoft YaHei", sans-serif';
  const fontSize = Math.max(42, Math.min(138, cfg.fontSize));
  const leftText = cfg.leftText || "Kuaile";
  const rightText = cfg.rightText || "Bozi";

  ctx.save();
  ctx.font = `900 ${fontSize}px ${fontStack}`;
  const leftW = ctx.measureText(leftText).width;
  const rightW = ctx.measureText(rightText).width;
  const totalW = leftW + rightW;
  const centerX = W / 2;
  const centerY = H / 2 + (cfg.subtitle ? -16 : 12);
  const startX = centerX - totalW / 2;
  const joinX = startX + leftW;

  // 3. Draw Blue Archive Rotating Halo Ring BEHIND text
  const haloX = joinX + cfg.haloOffsetX;
  const haloY = centerY - fontSize * 0.34 + cfg.haloOffsetY;
  const haloR = fontSize * 0.92;

  ctx.save();
  ctx.translate(haloX, haloY);
  ctx.rotate((-24 * Math.PI) / 180);
  // Outer sky-cyan halo
  ctx.strokeStyle = isDarkTheme ? "#38bdf8" : "#128afa";
  ctx.lineWidth = Math.max(6, fontSize * 0.085);
  ctx.beginPath();
  ctx.ellipse(0, 0, haloR, haloR * 0.44, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Inner thin orbital halo
  ctx.strokeStyle = isDarkTheme ? "#f472b6" : "#ff7eb3";
  ctx.lineWidth = Math.max(3, fontSize * 0.036);
  ctx.beginPath();
  ctx.ellipse(0, 0, haloR * 0.72, haloR * 0.31, 0.38, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 4. Draw Skewed Text with crisp white/dark knockout outline
  const skewRad = (-cfg.skewDeg * Math.PI) / 180;
  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.transform(1, 0, Math.tan(skewRad), 1, 0, 0);
  ctx.font = `900 ${fontSize}px ${fontStack}`;
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";

  const drawX = -totalW / 2;
  // Crisp outer sticker border for legibility over halo
  ctx.lineWidth = Math.max(10, fontSize * 0.14);
  ctx.strokeStyle = isDarkTheme ? "#09152a" : "#ffffff";
  ctx.strokeText(leftText, drawX, 0);
  ctx.strokeText(rightText, drawX + leftW, 0);

  // Left half: Official BA Cyan
  ctx.fillStyle = isDarkTheme ? "#38bdf8" : "#128afa";
  ctx.fillText(leftText, drawX, 0);

  // Right half: Crisp Slate / Snow White
  ctx.fillStyle = isDarkTheme ? "#f0f7ff" : "#1f2e47";
  ctx.fillText(rightText, drawX + leftW, 0);
  ctx.restore();

  // 5. Draw Tactical Crosshair Reticle OVER text junction
  ctx.save();
  ctx.translate(haloX, haloY);
  ctx.strokeStyle = isDarkTheme ? "#e0f2fe" : "#10284e";
  ctx.lineWidth = Math.max(3.5, fontSize * 0.045);
  ctx.lineCap = "round";
  const arm = haloR * 0.56;
  const gap = haloR * 0.14;
  ctx.beginPath();
  ctx.moveTo(0, -arm);
  ctx.lineTo(0, -gap);
  ctx.moveTo(0, gap);
  ctx.lineTo(0, arm);
  ctx.moveTo(-arm, 0);
  ctx.lineTo(-gap, 0);
  ctx.moveTo(gap, 0);
  ctx.lineTo(arm, 0);
  ctx.stroke();

  ctx.fillStyle = "#38bdf8";
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(4.5, fontSize * 0.06), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 6. Optional Subtitle Pill below logo
  if (cfg.subtitle.trim()) {
    ctx.save();
    const subText = cfg.subtitle.trim();
    ctx.font = `700 ${Math.round(fontSize * 0.28)}px ${fontStack}`;
    const subW = ctx.measureText(subText).width + 44;
    const subH = Math.round(fontSize * 0.48);
    const subY = centerY + fontSize * 0.68;

    ctx.fillStyle = isDarkTheme ? "rgba(56, 189, 248, 0.22)" : "rgba(18, 138, 250, 0.14)";
    ctx.strokeStyle = isDarkTheme ? "rgba(125, 211, 252, 0.65)" : "rgba(18, 138, 250, 0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(centerX - subW / 2, subY - subH / 2, subW, subH, 999);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isDarkTheme ? "#e0f2fe" : "#103a7d";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(subText, centerX, subY + 1);
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Generates an instant 1200x630 Blue Archive cover DataURL for any blog post title & category.
 */
export function generateQuickBlogCoverDataUrl(
  rawTitle: string,
  category = "技术乐趣",
  theme: BaCoverTheme = "schale"
): string {
  const clean = (rawTitle || "KuaileBozi Blog").trim();
  const splitIdx = Math.max(1, Math.min(clean.length - 1, Math.ceil(clean.length * 0.45)));
  const leftText = clean.length > 1 ? clean.slice(0, splitIdx) : clean;
  const rightText = clean.length > 1 ? clean.slice(splitIdx) : " Log";

  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 630;
  const estSize = clean.length > 16 ? 56 : clean.length > 10 ? 74 : 96;

  renderBaLogoCanvas(canvas, {
    leftText,
    rightText,
    subtitle: `${category} · KuaileBozi Tech Playground`,
    theme,
    haloOffsetX: 6,
    haloOffsetY: -6,
    skewDeg: 11,
    fontSize: estSize,
  });

  const out = canvas.toDataURL("image/webp", 0.88);
  return out.startsWith("data:image/webp") ? out : canvas.toDataURL("image/png");
}

export function initBaLogoTool(showToast: (msg: string) => void) {
  const root = document.querySelector<HTMLElement>("#blogShell [data-logo-tool-root]");
  if (!root || root.dataset.initialized === "1") return;
  root.dataset.initialized = "1";

  const canvas = document.getElementById("baLogoCanvas") as HTMLCanvasElement | null;
  const leftInput = document.getElementById("logoLeftText") as HTMLInputElement | null;
  const rightInput = document.getElementById("logoRightText") as HTMLInputElement | null;
  const subInput = document.getElementById("logoSubText") as HTMLInputElement | null;
  const themeSelect = document.getElementById("logoThemeSelect") as HTMLSelectElement | null;
  const sizeRange = document.getElementById("logoSizeRange") as HTMLInputElement | null;
  const skewRange = document.getElementById("logoSkewRange") as HTMLInputElement | null;
  const haloXRange = document.getElementById("logoHaloXRange") as HTMLInputElement | null;
  const haloYRange = document.getElementById("logoHaloYRange") as HTMLInputElement | null;
  const downloadBtn = document.getElementById("logoDownloadBtn") as HTMLButtonElement | null;
  const applyCoverBtn = document.getElementById("logoApplyCoverBtn") as HTMLButtonElement | null;

  function redraw() {
    if (!canvas) return;
    renderBaLogoCanvas(canvas, {
      leftText: leftInput?.value ?? "Kuaile",
      rightText: rightInput?.value ?? "Bozi",
      subtitle: subInput?.value ?? "TECH FUN · SCHALE PLAYGROUND",
      theme: (themeSelect?.value as BaCoverTheme) || "schale",
      fontSize: Number(sizeRange?.value || 94),
      skewDeg: Number(skewRange?.value || 12),
      haloOffsetX: Number(haloXRange?.value || 0),
      haloOffsetY: Number(haloYRange?.value || 0),
    });
  }

  [leftInput, rightInput, subInput, themeSelect, sizeRange, skewRange, haloXRange, haloYRange].forEach(
    (el) => {
      el?.addEventListener("input", redraw);
      el?.addEventListener("change", redraw);
    }
  );

  downloadBtn?.addEventListener("click", () => {
    if (!canvas) return;
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = `blue-archive-logo-${Date.now()}.png`;
    link.click();
    showToast("🎨 高清 Blue Archive 风格 PNG 已保存下载！");
  });

  applyCoverBtn?.addEventListener("click", () => {
    if (!canvas) return;
    const dataUrl = canvas.toDataURL("image/webp", 0.88);
    try {
      localStorage.setItem(PENDING_COVER_KEY, dataUrl);
    } catch {
      // ignore quota
    }
    showToast("✨ 已保存为待用博客封面！正在前往写博客工作台...");
    window.location.href = "/studio/";
  });

  // Preset quick chips
  root.querySelectorAll<HTMLButtonElement>("[data-logo-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = btn.dataset.logoPreset;
      if (p === "kuailebozi") {
        if (leftInput) leftInput.value = "Kuaile";
        if (rightInput) rightInput.value = "Bozi";
        if (subInput) subInput.value = "TECH FUN · SCHALE PLAYGROUND";
        if (themeSelect) themeSelect.value = "schale";
      } else if (p === "transparent") {
        if (leftInput) leftInput.value = "Blue";
        if (rightInput) rightInput.value = "Archive";
        if (subInput) subInput.value = "";
        if (themeSelect) themeSelect.value = "transparent";
      } else if (p === "plana") {
        if (leftInput) leftInput.value = "Shittim";
        if (rightInput) rightInput.value = "Chest";
        if (subInput) subInput.value = "PLANA MIDNIGHT EDITION";
        if (themeSelect) themeSelect.value = "plana";
      }
      redraw();
    });
  });

  redraw();
}
