import { unlockAchievement } from "./achievements";

interface SpeakerProfile {
  id: string;
  name: string;
  schaleId?: number;
  icon: string;
  bg: string;
}

type MsgKind = "student" | "sensei" | "bond" | "reply";

interface StudioMessage {
  id: string;
  kind: MsgKind;
  speakerId: string;
  text: string;
}

const SPEAKERS: SpeakerProfile[] = [
  { id: "arona", name: "阿罗娜", icon: "💠", bg: "#27a8ff" },
  { id: "seia", name: "圣娅 (泳装)", schaleId: 10123, icon: "🏖️", bg: "#ff7eb3" },
  { id: "plana", name: "普拉娜", icon: "🌙", bg: "#1e293b" },
  { id: "mika", name: "圣园未花", schaleId: 10059, icon: "👑", bg: "#f472b6" },
  { id: "aris", name: "天童爱丽丝", schaleId: 10015, icon: "🎮", bg: "#0ea5e9" },
  { id: "yuuka", name: "早濑优香", schaleId: 10053, icon: "📘", bg: "#2563eb" },
  { id: "hina", name: "空崎日奈", schaleId: 10086, icon: "🎻", bg: "#a855f7" },
  { id: "hoshino", name: "小鸟游星野", schaleId: 10045, icon: "🐳", bg: "#ec4899" },
  { id: "shiroko", name: "白子＊恐怖", schaleId: 10100, icon: "🐺", bg: "#38bdf8" },
  { id: "aru", name: "陆八魔阿露", schaleId: 10000, icon: "💼", bg: "#ef4444" },
  { id: "momoi", name: "才羽桃井", schaleId: 13011, icon: "🎧", bg: "#fb7185" },
  { id: "serika", name: "黑见芹香", schaleId: 13008, icon: "🍜", bg: "#3b82f6" },
  { id: "sensei", name: "老师", icon: "🎓", bg: "#1279dc" },
];

const PRESETS: Record<string, { title: string; items: Omit<StudioMessage, "id">[] }> = {
  arona_blue: {
    title: "阿罗娜的募集报告",
    items: [
      { kind: "student", speakerId: "arona", text: "老师！这次十连的募集信封已经全部空投完毕啦～" },
      { kind: "sensei", speakerId: "sensei", text: "让我看看……为什么又是九蓝一金？！" },
      { kind: "student", speakerId: "arona", text: "诶嘿嘿…蓝色代表着夏天的晴空与海浪，很护眼对吧！(≧▽≦)" },
      { kind: "reply", speakerId: "sensei", text: "把草莓牛奶没收！\n好吧，再抽一发十连！" },
      { kind: "bond", speakerId: "arona", text: "前往与 阿罗娜 的羁绊剧情「蓝光背后的奇迹」" },
    ],
  },
  seia_drive: {
    title: "圣娅的海边邀约",
    items: [
      { kind: "student", speakerId: "seia", text: "风真好。仿佛比平时更清凉了一些。" },
      { kind: "student", speakerId: "seia", text: "从副驾驶座看出去的景色漂亮吗？" },
      { kind: "sensei", speakerId: "sensei", text: "比想象中还要漂亮，不过……我们这是开去哪儿？" },
      { kind: "student", speakerId: "seia", text: "人们把这种举动称作什么来着……嗯，私奔？呵呵，开玩笑的。" },
      { kind: "bond", speakerId: "seia", text: "前往与 圣娅 (泳装) 的羁绊剧情「只属于两人的夏日公路」" },
    ],
  },
  debug_night: {
    title: "凌晨三点沙勒技术支援",
    items: [
      { kind: "student", speakerId: "yuuka", text: "老师！服务器账单和凌晨三点的提交记录是怎么回事？！" },
      { kind: "student", speakerId: "aris", text: "邦邦咔邦！爱丽丝刚刚帮老师把一个隐藏 Boss 级 Bug 讨伐掉了！" },
      { kind: "sensei", speakerId: "sensei", text: "其实只改了一行 CSS，然后顺手重构了半个网站……" },
      { kind: "student", speakerId: "plana", text: "检测到老师咖啡因摄入超标。建议立即保存代码并进入休眠模式。" },
      { kind: "reply", speakerId: "sensei", text: "跑完最后一次 build 就睡！\n再去抽一发十连庆祝！" },
    ],
  },
};

function getSpeaker(id: string): SpeakerProfile {
  return SPEAKERS.find((s) => s.id === id) || SPEAKERS[0];
}

function getAvatarUrl(sp: SpeakerProfile): string {
  return sp.schaleId ? `https://schaledb.com/images/student/icon/${sp.schaleId}.webp` : "";
}

function loadCorsImg(url: string): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const t = window.setTimeout(() => resolve(null), 2400);
    img.onload = () => {
      window.clearTimeout(t);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(t);
      resolve(null);
    };
    img.src = url;
  });
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split("\n");
  const lines: string[] = [];
  for (const para of paragraphs) {
    if (!para) {
      lines.push("");
      continue;
    }
    let current = "";
    for (const ch of para) {
      const test = current + ch;
      if (ctx.measureText(test).width > maxWidth && current.length > 0) {
        lines.push(current);
        current = ch;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
  }
  return lines.length ? lines : [""];
}

async function exportMomoTalkPng(title: string, items: StudioMessage[]) {
  const W = 720;
  const PAD = 26;
  const FONT = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

  // Measure layout pass
  const measureCanvas = document.createElement("canvas");
  const mctx = measureCanvas.getContext("2d");
  if (!mctx) return;

  interface LayoutBlock {
    msg: StudioMessage;
    lines: string[];
    height: number;
    bubbleW: number;
  }

  mctx.font = `500 22px ${FONT}`;
  const blocks: LayoutBlock[] = [];
  let totalH = 92 + PAD; // header + top pad

  for (const msg of items) {
    if (msg.kind === "bond") {
      const lines = wrapCanvasText(mctx, msg.text, W - PAD * 2 - 64);
      const h = 66 + lines.length * 30;
      blocks.push({ msg, lines, height: h, bubbleW: W - PAD * 2 });
      totalH += h + 18;
    } else if (msg.kind === "reply") {
      const opts = msg.text.split("\n").map((s) => s.trim()).filter(Boolean);
      const safeOpts = opts.length ? opts : ["好的！"];
      const h = 52 + safeOpts.length * 52 + 12;
      blocks.push({ msg, lines: safeOpts, height: h, bubbleW: W - PAD * 2 - 36 });
      totalH += h + 18;
    } else {
      const maxBubbleW = 450;
      const lines = wrapCanvasText(mctx, msg.text, maxBubbleW - 34);
      let widest = 90;
      for (const l of lines) widest = Math.max(widest, mctx.measureText(l).width + 34);
      const bubbleW = Math.min(maxBubbleW, Math.ceil(widest));
      const bubbleH = lines.length * 31 + 26;
      const h = msg.kind === "student" ? bubbleH + 30 : bubbleH + 6;
      blocks.push({ msg, lines, height: h, bubbleW });
      totalH += h + 18;
    }
  }
  totalH += 48; // footer

  // Preload speaker avatars
  const avatarCache = new Map<string, HTMLImageElement | null>();
  await Promise.all(
    Array.from(new Set(items.map((i) => i.speakerId))).map(async (sid) => {
      const sp = getSpeaker(sid);
      avatarCache.set(sid, await loadCorsImg(getAvatarUrl(sp)));
    })
  );

  const canvas = document.createElement("canvas");
  canvas.width = W * 2;
  canvas.height = totalH * 2;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.scale(2, 2);

  // Background
  ctx.fillStyle = "#f4f8fc";
  ctx.fillRect(0, 0, W, totalH);

  // Subtle dot grid
  ctx.fillStyle = "rgba(39, 168, 255, 0.08)";
  for (let gx = 14; gx < W; gx += 24) {
    for (let gy = 98; gy < totalH; gy += 24) {
      ctx.fillRect(gx, gy, 2, 2);
    }
  }

  // Authentic Pink MomoTalk Header
  const headGrad = ctx.createLinearGradient(0, 0, W, 86);
  headGrad.addColorStop(0, "#fb7185");
  headGrad.addColorStop(0.65, "#ff87b2");
  headGrad.addColorStop(1, "#38bdf8");
  ctx.fillStyle = headGrad;
  ctx.fillRect(0, 0, W, 86);

  ctx.fillStyle = "#ffffff";
  ctx.font = `800 22px ${FONT}`;
  ctx.textBaseline = "middle";
  ctx.fillText("💬 MomoTalk", 24, 34);

  ctx.font = `700 24px ${FONT}`;
  ctx.fillText(title || "沙勒日常通讯", 24, 64);

  ctx.textAlign = "right";
  ctx.font = `700 15px ${FONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.fillText("SCHALE // KuaileBozi", W - 24, 34);
  ctx.textAlign = "left";

  // Draw Blocks
  let y = 92 + PAD;
  for (const b of blocks) {
    const { msg, lines, bubbleW } = b;
    const sp = getSpeaker(msg.speakerId);

    if (msg.kind === "bond") {
      // Pink Bond Story Card
      const cardX = PAD;
      const cardW = W - PAD * 2;
      ctx.fillStyle = "#fff0f6";
      ctx.strokeStyle = "#fb7185";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(cardX, y, cardW, b.height, 14);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#db2777";
      ctx.font = `800 16px ${FONT}`;
      ctx.fillText("💗 羁绊事件 · BOND STORY", cardX + 20, y + 24);

      const btnGrad = ctx.createLinearGradient(cardX + 18, y + 42, cardX + cardW - 18, y + b.height - 14);
      btnGrad.addColorStop(0, "#ff6fa1");
      btnGrad.addColorStop(1, "#f43f5e");
      ctx.fillStyle = btnGrad;
      ctx.beginPath();
      ctx.roundRect(cardX + 18, y + 42, cardW - 36, b.height - 54, 10);
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.font = `700 20px ${FONT}`;
      lines.forEach((ln, idx) => {
        ctx.fillText(ln, cardX + 34, y + 66 + idx * 30);
      });
    } else if (msg.kind === "reply") {
      // Sensei Reply Choice Card
      const cardX = PAD + 18;
      const cardW = W - PAD * 2 - 36;
      ctx.fillStyle = "#eff8ff";
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(cardX, y, cardW, b.height, 14);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#0369a1";
      ctx.font = `800 15px ${FONT}`;
      ctx.fillText("💬 回复 · SENSEI CHOICE", cardX + 18, y + 24);

      lines.forEach((opt, idx) => {
        const oy = y + 44 + idx * 52;
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#bae6fd";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(cardX + 16, oy, cardW - 32, 42, 10);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#0f2c59";
        ctx.font = `700 19px ${FONT}`;
        ctx.textAlign = "center";
        ctx.fillText(opt, cardX + cardW / 2, oy + 22);
        ctx.textAlign = "left";
      });
    } else if (msg.kind === "sensei") {
      // Right Blue Bubble
      const bx = W - PAD - bubbleW;
      const bh = lines.length * 31 + 26;
      const grad = ctx.createLinearGradient(bx, y, bx + bubbleW, y + bh);
      grad.addColorStop(0, "#27a8ff");
      grad.addColorStop(1, "#1279dc");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(bx, y, bubbleW, bh, [16, 4, 16, 16]);
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.font = `500 22px ${FONT}`;
      lines.forEach((ln, idx) => {
        ctx.fillText(ln, bx + 17, y + 26 + idx * 31);
      });
    } else {
      // Left Student Avatar + Name + White Bubble
      const avX = PAD;
      const avY = y + 2;
      const avR = 28;
      const img = avatarCache.get(msg.speakerId);

      ctx.save();
      ctx.beginPath();
      ctx.arc(avX + avR, avY + avR, avR, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      if (img) {
        ctx.drawImage(img, avX, avY, avR * 2, avR * 2);
      } else {
        ctx.fillStyle = sp.bg;
        ctx.fillRect(avX, avY, avR * 2, avR * 2);
        ctx.fillStyle = "#ffffff";
        ctx.font = `700 28px ${FONT}`;
        ctx.textAlign = "center";
        ctx.fillText(sp.icon, avX + avR, avY + avR + 2);
        ctx.textAlign = "left";
      }
      ctx.restore();

      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(avX + avR, avY + avR, avR, 0, Math.PI * 2);
      ctx.stroke();

      const bx = avX + avR * 2 + 14;
      ctx.fillStyle = "#475569";
      ctx.font = `700 16px ${FONT}`;
      ctx.fillText(sp.name, bx + 2, y + 12);

      const by = y + 26;
      const bh = lines.length * 31 + 26;
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(bx, by, bubbleW, bh, [4, 16, 16, 16]);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#0f294a";
      ctx.font = `500 22px ${FONT}`;
      lines.forEach((ln, idx) => {
        ctx.fillText(ln, bx + 17, by + 26 + idx * 31);
      });
    }

    y += b.height + 18;
  }

  // Footer Watermark
  ctx.fillStyle = "#64748b";
  ctx.font = `600 14px ${FONT}`;
  ctx.textAlign = "center";
  ctx.fillText("Generated by KuaileBozi MomoTalk Studio · kuailebozi.github.io/tools/momotalk/", W / 2, totalH - 20);

  const link = document.createElement("a");
  link.download = `momotalk-${Date.now()}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

export function initMomoTalkStudio(showToast: (msg: string) => void) {
  const root = document.querySelector<HTMLElement>("#blogShell [data-momotalk-studio-root]");
  if (!root || root.dataset.initialized === "1") return;
  root.dataset.initialized = "1";

  const titleInput = document.getElementById("mtHeaderTitleInput") as HTMLInputElement | null;
  const previewTitle = document.getElementById("mtPreviewHeaderTitle");
  const previewBox = document.getElementById("mtPreviewMessages");
  const form = document.getElementById("mtAddMsgForm") as HTMLFormElement | null;
  const kindSelect = document.getElementById("mtMsgKindSelect") as HTMLSelectElement | null;
  const speakerSelect = document.getElementById("mtSpeakerSelect") as HTMLSelectElement | null;
  const textInput = document.getElementById("mtMsgTextInput") as HTMLTextAreaElement | null;
  const scriptList = document.getElementById("mtScriptList");
  const exportPngBtn = document.getElementById("mtStudioExportPngBtn");
  const copyMdBtn = document.getElementById("mtStudioCopyMdBtn");
  const clearBtn = document.getElementById("mtStudioClearBtn");

  if (speakerSelect) {
    speakerSelect.replaceChildren(
      ...SPEAKERS.map((sp) => {
        const opt = document.createElement("option");
        opt.value = sp.id;
        opt.textContent = `${sp.icon} ${sp.name}`;
        return opt;
      })
    );
  }

  let seq = 1;
  let messages: StudioMessage[] = PRESETS.arona_blue.items.map((it) => ({
    ...it,
    id: `m-${seq++}`,
  }));

  function renderAll() {
    if (previewTitle && titleInput) {
      previewTitle.textContent = titleInput.value.trim() || "MomoTalk 小剧场";
    }

    if (previewBox) {
      if (messages.length === 0) {
        const empty = document.createElement("p");
        empty.style.cssText = "text-align:center;color:var(--muted);padding:28px 12px;font-size:0.86rem;";
        empty.textContent = "在右侧添加对话气泡或选择一个快捷剧本模板～";
        previewBox.replaceChildren(empty);
      } else {
        previewBox.replaceChildren(
          ...messages.map((m) => {
            const sp = getSpeaker(m.speakerId);
            if (m.kind === "bond") {
              const card = document.createElement("div");
              card.className = "mt-bond-card";
              const label = document.createElement("small");
              label.textContent = "💗 羁绊事件 · BOND STORY";
              const btn = document.createElement("div");
              btn.className = "mt-bond-btn";
              btn.textContent = m.text;
              card.append(label, btn);
              return card;
            }
            if (m.kind === "reply") {
              const box = document.createElement("div");
              box.className = "mt-reply-card";
              const label = document.createElement("small");
              label.textContent = "💬 回复 · SENSEI CHOICE";
              box.appendChild(label);
              const opts = m.text.split("\n").map((s) => s.trim()).filter(Boolean);
              (opts.length ? opts : ["好的！"]).forEach((o) => {
                const pill = document.createElement("div");
                pill.className = "mt-reply-option";
                pill.textContent = o;
                box.appendChild(pill);
              });
              return box;
            }

            const row = document.createElement("div");
            row.className = `ba-mt-row${m.kind === "sensei" ? " is-right" : ""}`;

            if (m.kind === "student") {
              const av = document.createElement("div");
              av.className = "ba-mt-avatar";
              av.style.background = sp.bg;
              const url = getAvatarUrl(sp);
              if (url) {
                const img = document.createElement("img");
                img.src = url;
                img.alt = sp.name;
                img.onerror = () => {
                  img.remove();
                  av.textContent = sp.icon;
                };
                av.appendChild(img);
              } else {
                av.textContent = sp.icon;
              }
              row.appendChild(av);
            }

            const wrap = document.createElement("div");
            wrap.className = "ba-mt-bubble-wrap";
            if (m.kind === "student") {
              const nm = document.createElement("span");
              nm.className = "ba-mt-speaker";
              nm.textContent = sp.name;
              wrap.appendChild(nm);
            }
            const bub = document.createElement("div");
            bub.className = "ba-mt-bubble";
            bub.style.whiteSpace = "pre-wrap";
            bub.textContent = m.text;
            wrap.appendChild(bub);
            row.appendChild(wrap);
            return row;
          })
        );
      }
    }

    if (scriptList) {
      scriptList.replaceChildren(
        ...messages.map((m, idx) => {
          const sp = getSpeaker(m.speakerId);
          const item = document.createElement("div");
          item.className = "mt-script-item";

          const tag = document.createElement("span");
          tag.className = "tag-chip";
          tag.style.flexShrink = "0";
          tag.textContent =
            m.kind === "bond"
              ? "💗 羁绊"
              : m.kind === "reply"
                ? "💬 选项"
                : m.kind === "sensei"
                  ? "▸ 老师"
                  : `${sp.icon} ${sp.name}`;

          const txt = document.createElement("span");
          txt.className = "mt-script-preview";
          txt.textContent = m.text.replace(/\n+/g, " / ");

          const ops = document.createElement("div");
          ops.style.cssText = "display:flex;gap:4px;flex-shrink:0;";

          const up = document.createElement("button");
          up.type = "button";
          up.className = "studio-tool-btn";
          up.textContent = "↑";
          up.disabled = idx === 0;
          up.addEventListener("click", () => {
            if (idx === 0) return;
            [messages[idx - 1], messages[idx]] = [messages[idx], messages[idx - 1]];
            renderAll();
          });

          const down = document.createElement("button");
          down.type = "button";
          down.className = "studio-tool-btn";
          down.textContent = "↓";
          down.disabled = idx === messages.length - 1;
          down.addEventListener("click", () => {
            if (idx >= messages.length - 1) return;
            [messages[idx], messages[idx + 1]] = [messages[idx + 1], messages[idx]];
            renderAll();
          });

          const del = document.createElement("button");
          del.type = "button";
          del.className = "studio-tool-btn";
          del.textContent = "✕";
          del.addEventListener("click", () => {
            messages.splice(idx, 1);
            renderAll();
          });

          ops.append(up, down, del);
          item.append(tag, txt, ops);
          return item;
        })
      );
    }
  }

  titleInput?.addEventListener("input", renderAll);

  kindSelect?.addEventListener("change", () => {
    if (!speakerSelect) return;
    const k = kindSelect.value as MsgKind;
    speakerSelect.disabled = k === "sensei" || k === "reply";
  });

  form?.addEventListener("submit", (e) => {
    e.preventDefault();
    const kind = (kindSelect?.value || "student") as MsgKind;
    const speakerId = kind === "sensei" || kind === "reply" ? "sensei" : speakerSelect?.value || "arona";
    const text = (textInput?.value || "").trim();
    if (!text) {
      showToast("先写一句台词或羁绊剧情标题吧～");
      return;
    }
    messages.push({ id: `m-${seq++}`, kind, speakerId, text });
    if (textInput) textInput.value = "";
    renderAll();
  });

  root.querySelectorAll<HTMLButtonElement>("[data-mt-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = PRESETS[btn.dataset.mtPreset || ""];
      if (!p) return;
      if (titleInput) titleInput.value = p.title;
      messages = p.items.map((it) => ({ ...it, id: `m-${seq++}` }));
      renderAll();
      showToast(`✨ 已加载剧本模板：${p.title}`);
    });
  });

  clearBtn?.addEventListener("click", () => {
    messages = [];
    renderAll();
  });

  exportPngBtn?.addEventListener("click", async () => {
    if (messages.length === 0) {
      showToast("先添加至少一条对话再导出长图～");
      return;
    }
    showToast("📸 正在渲染 2× 高清 MomoTalk 长图...");
    await exportMomoTalkPng(titleInput?.value || "MomoTalk 小剧场", messages);
    unlockAchievement("momotalk_creator");
    showToast("✨ 高清 MomoTalk 梗图 PNG 已下载保存！");
  });

  copyMdBtn?.addEventListener("click", async () => {
    if (messages.length === 0) {
      showToast("先添加至少一条对话再复制源码～");
      return;
    }
    const header = (titleInput?.value || "MomoTalk 小剧场").trim();
    const bodyLines = messages.map((m) => {
      const sp = getSpeaker(m.speakerId);
      if (m.kind === "sensei") return `> 老师: ${m.text.replace(/\n+/g, " ")}`;
      if (m.kind === "bond") return `阿罗娜: 💗 [羁绊剧情] ${m.text}`;
      if (m.kind === "reply") return `> 老师: [选项] ${m.text.replace(/\n+/g, " / ")}`;
      return `${sp.name}: ${m.text.replace(/\n+/g, " ")}`;
    });
    const md = `:::momotalk ${header}\n${bodyLines.join("\n")}\n:::`;
    try {
      await navigator.clipboard.writeText(md);
      unlockAchievement("momotalk_creator");
      showToast("📋 已复制 :::momotalk 剧本代码，可直接粘贴进写博客工作台！");
    } catch {
      showToast("复制失败，请检查浏览器剪贴板权限");
    }
  });

  renderAll();
}
