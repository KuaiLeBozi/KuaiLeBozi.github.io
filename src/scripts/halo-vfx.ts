/**
 * Blue Archive Halo Click Particle VFX
 * Renders crisp Schale halo rings + angled cyan/pink diamond shards on pointerdown.
 * Automatically sleeps when particle pool is empty (0% idle CPU).
 */

interface HaloRing {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
  color: string;
  dashed: boolean;
  rotation: number;
}

interface DiamondShard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  color: string;
  rot: number;
  vrot: number;
}

const VFX_STORAGE_KEY = "kb_vfx_mode";

export function isVfxEnabled(): boolean {
  try {
    return localStorage.getItem(VFX_STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setVfxEnabled(enabled: boolean) {
  try {
    localStorage.setItem(VFX_STORAGE_KEY, enabled ? "on" : "off");
  } catch {
    // ignore
  }
  document.body.dataset.vfxMode = enabled ? "on" : "off";
  window.dispatchEvent(new CustomEvent("kb:vfx-changed", { detail: { enabled } }));
}

export function bootHaloClickVfx() {
  const canvas = document.getElementById("haloVfxCanvas") as HTMLCanvasElement | null;
  if (!canvas || canvas.dataset.booted === "1") return;
  canvas.dataset.booted = "1";

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const rings: HaloRing[] = [];
  const shards: DiamondShard[] = [];
  let rafId = 0;

  function resize() {
    if (!canvas || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  resize();
  window.addEventListener("resize", resize, { passive: true });

  function getPalette(burstKind: "normal" | "rainbow"): string[] {
    if (burstKind === "rainbow") {
      return ["#ff5fa2", "#a855f7", "#38bdf8", "#facc15", "#ffffff"];
    }
    const isPlana = document.body.dataset.theme === "plana";
    return isPlana
      ? ["#67e8f9", "#c084fc", "#f472b6", "#38bdf8", "#f0f9ff"]
      : ["#27a8ff", "#1279dc", "#ff7eb3", "#ffe27a", "#ffffff"];
  }

  function spawnBurst(x: number, y: number, kind: "normal" | "rainbow" = "normal") {
    if (!isVfxEnabled()) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const palette = getPalette(kind);
    const isRainbow = kind === "rainbow";

    // Inner bright Schale halo ring
    rings.push({
      x,
      y,
      r: 5,
      maxR: isRainbow ? 78 : 42,
      alpha: 0.92,
      color: palette[0],
      dashed: false,
      rotation: 0,
    });

    // Outer tactical dashed reticle ring
    rings.push({
      x,
      y,
      r: 10,
      maxR: isRainbow ? 105 : 58,
      alpha: 0.72,
      color: palette[2],
      dashed: true,
      rotation: Math.random() * Math.PI,
    });

    const shardCount = isRainbow ? 22 : 7;
    for (let i = 0; i < shardCount; i += 1) {
      const angle = (Math.PI * 2 * i) / shardCount + (Math.random() - 0.5) * 0.45;
      const speed = (isRainbow ? 3.2 : 1.9) + Math.random() * (isRainbow ? 4.4 : 2.3);
      shards.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: (isRainbow ? 4.5 : 3.2) + Math.random() * 3.2,
        alpha: 0.95,
        color: palette[i % palette.length],
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 0.18,
      });
    }

    if (!rafId) {
      rafId = window.requestAnimationFrame(tick);
    }
  }

  function tick() {
    if (!ctx || !canvas) return;
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    // Update & draw rings
    for (let i = rings.length - 1; i >= 0; i -= 1) {
      const ring = rings[i];
      ring.r += (ring.maxR - ring.r) * 0.16 + 0.8;
      ring.alpha *= 0.89;
      ring.rotation += 0.035;

      if (ring.alpha < 0.025 || ring.r >= ring.maxR) {
        rings.splice(i, 1);
        continue;
      }

      ctx.save();
      ctx.translate(ring.x, ring.y);
      ctx.rotate(ring.rotation);
      ctx.globalAlpha = ring.alpha;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = ring.dashed ? 1.4 : 2.1;
      if (ring.dashed) {
        ctx.setLineDash([5, 6]);
      }
      ctx.beginPath();
      ctx.arc(0, 0, ring.r, 0, Math.PI * 2);
      ctx.stroke();

      // Tiny cardinal reticle ticks on dashed ring
      if (ring.dashed) {
        ctx.setLineDash([]);
        for (let k = 0; k < 4; k += 1) {
          const a = (Math.PI / 2) * k;
          const x1 = Math.cos(a) * (ring.r - 4);
          const y1 = Math.sin(a) * (ring.r - 4);
          const x2 = Math.cos(a) * (ring.r + 4);
          const y2 = Math.sin(a) * (ring.r + 4);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Update & draw diamond shards
    for (let i = shards.length - 1; i >= 0; i -= 1) {
      const s = shards[i];
      s.x += s.vx;
      s.y += s.vy;
      s.vx *= 0.93;
      s.vy *= 0.93;
      s.rot += s.vrot;
      s.alpha *= 0.91;

      if (s.alpha < 0.03) {
        shards.splice(i, 1);
        continue;
      }

      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.globalAlpha = s.alpha;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.moveTo(0, -s.size);
      ctx.lineTo(s.size * 0.65, 0);
      ctx.lineTo(0, s.size);
      ctx.lineTo(-s.size * 0.65, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    if (rings.length > 0 || shards.length > 0) {
      rafId = window.requestAnimationFrame(tick);
    } else {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      rafId = 0;
    }
  }

  document.addEventListener(
    "pointerdown",
    (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      spawnBurst(e.clientX, e.clientY, "normal");
    },
    { passive: true }
  );

  // Allow Gacha / Reactions / Celebrations to trigger rainbow halo fireworks!
  window.addEventListener("kb:halo-burst", (raw) => {
    const detail = (raw as CustomEvent<{ x?: number; y?: number; kind?: "normal" | "rainbow" }>)
      .detail;
    const x = detail?.x ?? window.innerWidth / 2;
    const y = detail?.y ?? window.innerHeight * 0.42;
    spawnBurst(x, y, detail?.kind || "rainbow");
  });
}
