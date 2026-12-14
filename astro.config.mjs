import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";

function escapeHtml(raw) {
  return String(raw || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const MOMO_SPEAKERS = {
  阿罗娜: { icon: "💠", bg: "#dff3ff", fg: "#0b4f8c" },
  arona: { icon: "💠", bg: "#dff3ff", fg: "#0b4f8c" },
  普拉娜: { icon: "🌙", bg: "#172544", fg: "#e0f2fe" },
  plana: { icon: "🌙", bg: "#172544", fg: "#e0f2fe" },
  圣娅: { img: "https://schaledb.com/images/student/icon/10123.webp", icon: "🏖️", bg: "#ffe4f0" },
  seia: { img: "https://schaledb.com/images/student/icon/10123.webp", icon: "🏖️", bg: "#ffe4f0" },
  未花: { img: "https://schaledb.com/images/student/icon/10059.webp", icon: "👑", bg: "#fce7f3" },
  爱丽丝: { img: "https://schaledb.com/images/student/icon/10015.webp", icon: "🎮", bg: "#e0f2fe" },
  优香: { img: "https://schaledb.com/images/student/icon/10053.webp", icon: "📘", bg: "#dbeafe" },
  白子: { img: "https://schaledb.com/images/student/icon/10100.webp", icon: "🐺", bg: "#e0f2fe" },
  日奈: { img: "https://schaledb.com/images/student/icon/10086.webp", icon: "🎻", bg: "#f3e8ff" },
  星野: { img: "https://schaledb.com/images/student/icon/10045.webp", icon: "🐳", bg: "#fce7f3" },
  老师: { img: "/media/kuailebozi-icon.png", icon: "⚡", bg: "#e0f2fe" },
  sensei: { img: "/media/kuailebozi-icon.png", icon: "⚡", bg: "#e0f2fe" },
  kuailebozi: { img: "/media/kuailebozi-icon.png", icon: "⚡", bg: "#e0f2fe" },
};

function buildMomoTalkTheaterHtml(title, bodyLines) {
  const rows = [];
  for (const rawLine of bodyLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const isRight = trimmed.startsWith(">");
    const clean = isRight ? trimmed.replace(/^>\s*/, "") : trimmed;
    const match = clean.match(/^([^:：]{1,20})[:：]\s*(.+)$/);
    const speaker = match ? match[1].trim() : isRight ? "老师" : "阿罗娜";
    const text = match ? match[2].trim() : clean;

    const preset = MOMO_SPEAKERS[speaker] || MOMO_SPEAKERS[speaker.toLowerCase()];
    const bg = preset?.bg || (isRight ? "#dbeafe" : "#ffeaf2");
    const fg = preset?.fg || "#0f294d";
    const avatarInner = preset?.img
      ? `<img src="${preset.img}" alt="${escapeHtml(speaker)}" loading="lazy" />`
      : `<span>${preset?.icon || (isRight ? "⚡" : "🌸")}</span>`;

    rows.push(
      `<div class="ba-mt-row${isRight ? " is-right" : ""}">` +
        `<div class="ba-mt-avatar" style="background:${bg};color:${fg};">${avatarInner}</div>` +
        `<div class="ba-mt-bubble-wrap">` +
          `<span class="ba-mt-speaker">${escapeHtml(speaker)}</span>` +
          `<div class="ba-mt-bubble">${escapeHtml(text)}</div>` +
        `</div>` +
      `</div>`
    );
  }

  return (
    `<div class="ba-mt-theater">` +
      `<div class="ba-mt-head">` +
        `<strong>💬 MomoTalk · ${escapeHtml(title || "沙勒小剧场")}</strong>` +
        `<span style="font-family:var(--font-mono);font-size:0.7rem;opacity:0.9;">SCHALE COMM</span>` +
      `</div>` +
      `<div class="ba-mt-body">${rows.join("")}</div>` +
    `</div>`
  );
}

function extractNodeText(node) {
  if (!node) return "";
  if (typeof node.value === "string") return node.value;
  if (Array.isArray(node.children)) {
    return node.children.map(extractNodeText).join("");
  }
  return "";
}

/**
 * Remark plugin: transforms ```mermaid blocks into raw <pre class="mermaid">
 * AND transforms ```momotalk / :::momotalk ... ::: blocks into MomoTalk Theater HTML
 * using verbatim source lines from `file.value` so `> Speaker:` lines are never mangled
 * into CommonMark blockquotes!
 */
function remarkBlueArchiveBlocks() {
  return (tree, file) => {
    const rawLines = String(file?.value || "").replace(/\r\n/g, "\n").split("\n");

    function walk(node) {
      if (!node || !Array.isArray(node.children)) return;
      for (let i = 0; i < node.children.length; i += 1) {
        const child = node.children[i];
        if (!child) continue;

        if (child.type === "code" && child.lang === "mermaid") {
          node.children[i] = {
            type: "html",
            value: `<figure class="mermaid-figure"><pre class="mermaid">${escapeHtml(child.value || "")}</pre></figure>`,
          };
          continue;
        }

        if (child.type === "code" && child.lang === "momotalk") {
          const lines = String(child.value || "").split(/\r?\n/);
          let title = child.meta || "沙勒小剧场";
          if (lines[0] && /^标题[:：]/.test(lines[0].trim())) {
            title = lines.shift().trim().replace(/^标题[:：]\s*/, "");
          }
          node.children[i] = {
            type: "html",
            value: buildMomoTalkTheaterHtml(title, lines),
          };
          continue;
        }

        if (child.type === "paragraph") {
          const text = extractNodeText(child).trim();
          if (text.startsWith(":::momotalk")) {
            let endIdx = i;
            let foundEnd = false;
            for (let j = i; j < node.children.length; j += 1) {
              const candidateText = extractNodeText(node.children[j]).trim();
              if (candidateText === ":::" || candidateText.endsWith("\n:::") || candidateText.endsWith(":::")) {
                endIdx = j;
                foundEnd = true;
                break;
              }
            }

            if (foundEnd) {
              const openedFirstLine = text.split(/\r?\n/)[0].trim();
              let blockLines = null;
              const matchIdx = rawLines.findIndex((ln) => ln.trim() === openedFirstLine);
              if (matchIdx >= 0) {
                const closeIdx = rawLines.findIndex(
                  (ln, idx) => idx > matchIdx && ln.trim() === ":::"
                );
                if (closeIdx > matchIdx) {
                  blockLines = rawLines.slice(matchIdx, closeIdx + 1);
                }
              }

              if (!blockLines) {
                blockLines = node.children
                  .slice(i, endIdx + 1)
                  .map((n) => extractNodeText(n))
                  .join("\n")
                  .split(/\r?\n/);
              }

              const firstLine = (blockLines[0] || "").trim();
              const header = firstLine
                .replace(/^:::momotalk\s*/, "")
                .replace(/^标题[:：]\s*/, "")
                .trim();

              // Remove opening :::momotalk line and closing ::: line
              const body = blockLines.slice(1);
              while (body.length > 0 && body[body.length - 1].trim() === ":::") {
                body.pop();
              }
              if (body.length > 0 && body[body.length - 1].trim().endsWith(":::")) {
                body[body.length - 1] = body[body.length - 1].replace(/:::\s*$/, "");
              }

              node.children.splice(i, endIdx - i + 1, {
                type: "html",
                value: buildMomoTalkTheaterHtml(header || "沙勒小剧场", body),
              });
              continue;
            }
          }
        }

        walk(child);
      }
    }
    walk(tree);
  };
}

export default defineConfig({
  site: "https://kuailebozi.github.io",
  output: "static",
  trailingSlash: "ignore",
  integrations: [sitemap()],
  markdown: {
    remarkPlugins: [remarkBlueArchiveBlocks, remarkMath],
    rehypePlugins: [rehypeKatex],
    shikiConfig: {
      theme: "night-owl",
      wrap: false,
    },
  },
});
