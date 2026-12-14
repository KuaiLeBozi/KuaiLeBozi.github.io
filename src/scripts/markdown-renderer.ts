import katex from "katex";
import { sanitizeRichHtml } from "./security";

export interface InstantBlogPost {
  slug: string;
  title: string;
  summary: string;
  pubDate: string;
  category: string;
  tags: string[];
  cover?: string;
  font: string;
  featured: boolean;
  draft: boolean;
  body: string;
  sha?: string;
  updatedAt?: string;
}

export const INSTANT_POSTS_KEY = "kb_instant_posts_v1";

export function loadInstantPosts(): InstantBlogPost[] {
  try {
    const raw = JSON.parse(localStorage.getItem(INSTANT_POSTS_KEY) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function saveInstantPost(post: InstantBlogPost) {
  const list = loadInstantPosts().filter((p) => p.slug !== post.slug);
  list.unshift({ ...post, updatedAt: new Date().toISOString() });
  localStorage.setItem(INSTANT_POSTS_KEY, JSON.stringify(list));
}

export function deleteInstantPost(slug: string) {
  const list = loadInstantPosts().filter((p) => p.slug !== slug);
  localStorage.setItem(INSTANT_POSTS_KEY, JSON.stringify(list));
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

const MOMO_SPEAKERS: Record<string, { img?: string; icon: string; bg: string; fg?: string }> = {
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

function renderMomoTalkTheater(title: string, bodyLines: string[]): string {
  const rows: string[] = [];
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
      ? `<img src="${preset.img}" alt="${escapeHtml(speaker)}" />`
      : `<span>${preset?.icon || (isRight ? "⚡" : "🌸")}</span>`;

    rows.push(
      `<div class="ba-mt-row${isRight ? " is-right" : ""}">` +
        `<div class="ba-mt-avatar" style="background:${bg};color:${fg};">${avatarInner}</div>` +
        `<div class="ba-mt-bubble-wrap">` +
          `<span class="ba-mt-speaker">${escapeHtml(speaker)}</span>` +
          `<div class="ba-mt-bubble">${processInlineRichMarkdown(text)}</div>` +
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

/**
 * Sanitizes inline HTML while preserving safe rich-blog formatting tags:
 * <span class="...">, <mark class="...">, <u>, <s>, <sub>, <sup>, <br>, <kbd>
 */
function processInlineRichMarkdown(line: string): string {
  const tokens: string[] = [];
  const stash = (html: string) => {
    const id = `\u0000TK${tokens.length}\u0000`;
    tokens.push(html);
    return id;
  };

  let working = line;

  working = working.replace(
    /<\/?(?:span|mark|u|s|sub|sup|kbd|strong|em|br)(?:\s+class="[a-zA-Z0-9 _-]+")?\s*\/?>/g,
    (tag) => stash(tag)
  );

  // Inline math $...$
  working = working.replace(/\$([^$\n]+)\$/g, (_, expr) => {
    try {
      return stash(katex.renderToString(expr, { throwOnError: false, displayMode: false }));
    } catch {
      return stash(`<code>${escapeHtml(expr)}</code>`);
    }
  });

  // Inline code `...`
  working = working.replace(/`([^`]+)`/g, (_, code) => stash(`<code>${escapeHtml(code)}</code>`));

  working = escapeHtml(working);

  // Markdown images ![alt](url)
  working = working.replace(
    /!\[([^\]]*)\]\(([^)]+)\)/g,
    '<img src="$2" alt="$1" style="border-radius:12px;margin:8px 0;max-width:100%;" />'
  );

  // Markdown links [label](url)
  working = working.replace(
    /\[([^\]]+)\]\(([^)]+)\)/g,
    '<a href="$2" target="_blank" rel="noreferrer">$1</a>'
  );

  working = working.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  working = working.replace(/~~([^~]+)~~/g, "<del>$1</del>");
  working = working.replace(/\*([^*]+)\*/g, "<em>$1</em>");

  return working.replace(/\u0000TK(\d+)\u0000/g, (_, idx) => tokens[Number(idx)] || "");
}

export function renderRichMarkdownHtml(md: string): string {
  const chunks: string[] = [];
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // :::momotalk Title ... ::: Dialogue Theater Block
    const mtStart = line.match(/^:::momotalk(?:\s+(.*))?$/);
    if (mtStart) {
      const title = (mtStart[1] || "").replace(/^标题[:：]\s*/, "").trim() || "沙勒小剧场";
      const buf: string[] = [];
      i += 1;
      while (i < lines.length && lines[i].trim() !== ":::") {
        buf.push(lines[i]);
        i += 1;
      }
      i += 1;
      chunks.push(renderMomoTalkTheater(title, buf));
      continue;
    }

    // Pass-through structured rich HTML blocks generated by Studio
    const blockTagMatch = line.match(
      /^<(figure|div|details)\b[^>]*class="(?:ba-figure|ba-gallery|ba-callout|ba-spoiler|ba-align-|ba-mt-)[^"]*"[^>]*>/
    );
    if (blockTagMatch) {
      const tagName = blockTagMatch[1];
      const closeRe = new RegExp(`</${tagName}>\\s*$`);
      const blockLines: string[] = [];
      let depth = 0;
      const openRe = new RegExp(`<${tagName}\\b`);
      while (i < lines.length) {
        const cur = lines[i];
        if (openRe.test(cur)) depth += 1;
        if (closeRe.test(cur)) depth -= 1;
        const safeLine = cur
          .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
          .replace(/\son\w+="[^"]*"/gi, "");
        blockLines.push(safeLine);
        i += 1;
        if (depth <= 0) break;
      }
      chunks.push(blockLines.join("\n"));
      continue;
    }

    // Horizontal Rule
    if (/^\s*(?:---|\*\*\*|___)\s*$/.test(line)) {
      chunks.push('<hr style="border:0;border-top:1.5px dashed var(--line);margin:1.6em 0;" />');
      i += 1;
      continue;
    }

    // Fenced code block ```lang
    const fenceMatch = line.match(/^```(\S*)\s*$/);
    if (fenceMatch) {
      const lang = fenceMatch[1].toLowerCase();
      const buf: string[] = [];
      i += 1;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) {
        buf.push(lines[i]);
        i += 1;
      }
      i += 1;
      if (lang === "mermaid") {
        chunks.push(
          `<figure class="mermaid-figure"><pre class="mermaid">${escapeHtml(buf.join("\n"))}</pre></figure>`
        );
      } else if (lang === "momotalk") {
        let title = "沙勒小剧场";
        if (buf[0] && /^标题[:：]/.test(buf[0].trim())) {
          title = buf.shift()!.trim().replace(/^标题[:：]\s*/, "");
        }
        chunks.push(renderMomoTalkTheater(title, buf));
      } else {
        chunks.push(
          `<div class="code-frame"><div class="code-frame-bar"><span class="code-frame-left"><span class="code-term-dots"><i></i><i></i><i></i></span><span>${escapeHtml(
            (lang || "code").toUpperCase()
          )}</span></span></div><pre class="astro-code" style="color:#e5f2ff;"><code>${escapeHtml(
            buf.join("\n")
          )}</code></pre></div>`
        );
      }
      continue;
    }

    // Display math $$ ... $$
    if (/^\$\$\s*$/.test(line)) {
      const buf: string[] = [];
      i += 1;
      while (i < lines.length && !/^\$\$\s*$/.test(lines[i])) {
        buf.push(lines[i]);
        i += 1;
      }
      i += 1;
      try {
        chunks.push(katex.renderToString(buf.join("\n"), { throwOnError: false, displayMode: true }));
      } catch {
        chunks.push(`<pre>${escapeHtml(buf.join("\n"))}</pre>`);
      }
      continue;
    }

    // Headings
    const hMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      const level = Math.min(4, Math.max(2, hMatch[1].length));
      chunks.push(`<h${level}>${processInlineRichMarkdown(hMatch[2])}</h${level}>`);
      i += 1;
      continue;
    }

    // Blockquote
    if (line.startsWith(">")) {
      const qLines: string[] = [];
      while (i < lines.length && lines[i].startsWith(">")) {
        qLines.push(lines[i].replace(/^>\s?/, ""));
        i += 1;
      }
      chunks.push(
        `<blockquote><p>${qLines.map(processInlineRichMarkdown).join("<br/>")}</p></blockquote>`
      );
      continue;
    }

    // Markdown Table
    if (line.includes("|") && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])) {
      const parseRow = (r: string) =>
        r
          .trim()
          .replace(/^\||\|$/g, "")
          .split("|")
          .map((c) => processInlineRichMarkdown(c.trim()));
      const headers = parseRow(line);
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim() !== "") {
        bodyRows.push(parseRow(lines[i]));
        i += 1;
      }
      chunks.push(
        `<table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${bodyRows
          .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`)
          .join("")}</tbody></table>`
      );
      continue;
    }

    // Unordered & Task Lists
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        const rawItem = lines[i].replace(/^\s*[-*]\s+/, "");
        const taskMatch = rawItem.match(/^\[([ xX])\]\s+(.*)$/);
        if (taskMatch) {
          const checked = taskMatch[1].toLowerCase() === "x";
          items.push(
            `<li style="list-style:none;margin-left:-1.2em;"><input type="checkbox" disabled ${
              checked ? "checked" : ""
            } style="margin-right:6px;" />${processInlineRichMarkdown(taskMatch[2])}</li>`
          );
        } else {
          items.push(`<li>${processInlineRichMarkdown(rawItem)}</li>`);
        }
        i += 1;
      }
      chunks.push(`<ul>${items.join("")}</ul>`);
      continue;
    }

    // Ordered List
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(`<li>${processInlineRichMarkdown(lines[i].replace(/^\s*\d+\.\s+/, ""))}</li>`);
        i += 1;
      }
      chunks.push(`<ol>${items.join("")}</ol>`);
      continue;
    }

    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Paragraph
    const pLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^(#{1,4}\s|```|\$\$|:::momotalk|>|\s*(?:---|\*\*\*|___)\s*$|\s*[-*]\s|\s*\d+\.\s|<(?:figure|div|details)\b)/.test(
        lines[i]
      )
    ) {
      pLines.push(processInlineRichMarkdown(lines[i]));
      i += 1;
    }
    chunks.push(`<p>${pLines.join(" ")}</p>`);
  }

  return sanitizeRichHtml(chunks.join("\n"));
}
