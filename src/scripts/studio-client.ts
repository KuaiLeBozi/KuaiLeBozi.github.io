import {
  deleteInstantPost,
  loadInstantPosts,
  renderRichMarkdownHtml,
  saveInstantPost,
  type InstantBlogPost,
} from "./markdown-renderer";
import {
  getCurrentSession,
  getOwnerGithubToken,
  loginWithGithubToken,
  recordAuditLog,
  touchSessionActivity,
} from "./security";
import {
  generateQuickBlogCoverDataUrl,
  PENDING_COVER_KEY,
} from "./ba-logo-tool";

const DRAFT_STORAGE_KEY = "kb_studio_autosave_v3";

const FONT_CLASS_MAP: Record<string, string> = {
  round: "bf-round",
  wenkai: "bf-wenkai",
  kuaile: "bf-kuaile",
  smiley: "bf-smiley",
  serif: "bf-serif",
  brush: "bf-brush",
  mono: "bf-mono",
};

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToUtf8(b64: string): string {
  const clean = b64.replace(/\s+/g, "");
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function escapeYamlString(raw: string): string {
  return `"${raw.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function slugifyTitle(raw: string): string {
  const ascii = raw
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (/^[a-z0-9-]+$/.test(ascii) && ascii.length >= 3) {
    return ascii;
  }
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const latinPart = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const suffix = Math.random().toString(36).slice(2, 6);
  return latinPart ? `${latinPart}-${stamp}` : `post-${stamp}-${suffix}`;
}

/**
 * Compresses a browser File into a crisp, lightweight WebP/JPEG data URL (<= 1100px)
 * so instant local publishing & preview work at 0ms even without a GitHub Token.
 */
function compressImageToDataUrl(file: File, maxWidth = 1100): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("图片读取失败"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(String(reader.result || ""));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result || ""));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const out = canvas.toDataURL("image/webp", 0.84);
        resolve(out.startsWith("data:image/webp") ? out : canvas.toDataURL("image/jpeg", 0.84));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

function buildMarkdownDocument(meta: InstantBlogPost): string {
  const tagsYaml = meta.tags.map((t) => escapeYamlString(t)).join(", ");
  const lines = [
    "---",
    `title: ${escapeYamlString(meta.title)}`,
    `summary: ${escapeYamlString(meta.summary)}`,
    `pubDate: ${meta.pubDate}`,
    `category: ${escapeYamlString(meta.category || "技术乐趣")}`,
    `tags: [${tagsYaml}]`,
    `font: ${escapeYamlString(meta.font || "round")}`,
  ];
  if (meta.cover && !meta.cover.startsWith("data:")) {
    lines.push(`cover: ${escapeYamlString(meta.cover)}`);
  }
  lines.push(
    `featured: ${meta.featured ? "true" : "false"}`,
    `draft: ${meta.draft ? "true" : "false"}`,
    "---",
    "",
    meta.body.trim(),
    ""
  );
  return lines.join("\n");
}

function parseMarkdownDocument(slug: string, rawMd: string, sha?: string): InstantBlogPost {
  const today = new Date().toISOString().slice(0, 10);
  const match = rawMd.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return {
      slug,
      title: slug,
      summary: "",
      pubDate: today,
      category: "技术乐趣",
      tags: [],
      cover: "",
      font: "round",
      featured: false,
      draft: false,
      body: rawMd,
      sha,
    };
  }

  const fm = match[1];
  const body = match[2] || "";
  const getScalar = (key: string, fallback = ""): string => {
    const line = fm.match(new RegExp(`^${key}:\\s*(.+)$`, "m"));
    if (!line) return fallback;
    return line[1].trim().replace(/^["']|["']$/g, "").replace(/\\"/g, '"');
  };

  const tagsMatch = fm.match(/^tags:\s*\[(.*)\]/m);
  const tags = tagsMatch
    ? tagsMatch[1]
        .split(",")
        .map((s) => s.trim().replace(/^["']|["']$/g, ""))
        .filter(Boolean)
    : [];

  return {
    slug,
    title: getScalar("title", slug),
    summary: getScalar("summary", ""),
    pubDate: getScalar("pubDate", today).slice(0, 10),
    category: getScalar("category", "技术乐趣"),
    tags,
    cover: getScalar("cover", ""),
    font: getScalar("font", "round"),
    featured: getScalar("featured", "false") === "true",
    draft: getScalar("draft", "false") === "true",
    body: body.trim(),
    sha,
  };
}

export function initBlogStudio(
  showToast: (msg: string) => void,
  renderMermaid: () => Promise<void>
) {
  const root = document.querySelector<HTMLElement>("#blogShell [data-studio-root]");
  if (!root || root.dataset.initialized === "1") return;
  root.dataset.initialized = "1";

  const ghOwner = root.dataset.ghOwner || "KuaiLeBozi";
  const ghRepo = root.dataset.ghRepo || "KuaiLeBozi.github.io";
  const ghBranch = root.dataset.ghBranch || "main";

  const viewPublishedLink = document.getElementById(
    "studioViewPublishedLink"
  ) as HTMLAnchorElement | null;

  const tokenInput = document.getElementById("studioTokenInput") as HTMLInputElement | null;
  const connectBtn = document.getElementById("studioConnectBtn") as HTMLButtonElement | null;
  const logoutBtn = document.getElementById("studioLogoutBtn") as HTMLButtonElement | null;
  const authBadge = document.getElementById("studioAuthBadge");

  const newPostBtn = document.getElementById("studioNewPostBtn") as HTMLButtonElement | null;
  const postSelect = document.getElementById("studioPostSelect") as HTMLSelectElement | null;
  const syncRemoteBtn = document.getElementById("studioSyncRemoteBtn") as HTMLButtonElement | null;
  const exportMdBtn = document.getElementById("studioExportMdBtn") as HTMLButtonElement | null;
  const deletePostBtn = document.getElementById("studioDeletePostBtn") as HTMLButtonElement | null;

  const titleInput = document.getElementById("studioTitle") as HTMLInputElement | null;
  const postFontSelect = document.getElementById("studioPostFont") as HTMLSelectElement | null;
  const categoryInput = document.getElementById("studioCategory") as HTMLInputElement | null;
  const summaryInput = document.getElementById("studioSummary") as HTMLInputElement | null;
  const tagsInput = document.getElementById("studioTags") as HTMLInputElement | null;
  const slugInput = document.getElementById("studioSlug") as HTMLInputElement | null;
  const coverInput = document.getElementById("studioCover") as HTMLInputElement | null;
  const coverFileInput = document.getElementById("studioCoverFile") as HTMLInputElement | null;
  const genBaCoverBtn = document.getElementById("studioGenBaCoverBtn") as HTMLButtonElement | null;
  const dateInput = document.getElementById("studioDate") as HTMLInputElement | null;
  const featuredCheck = document.getElementById("studioFeatured") as HTMLInputElement | null;
  const draftCheck = document.getElementById("studioDraft") as HTMLInputElement | null;

  const inlineFontSelect = document.getElementById(
    "studioInlineFontSelect"
  ) as HTMLSelectElement | null;
  const inlineSizeSelect = document.getElementById(
    "studioInlineSizeSelect"
  ) as HTMLSelectElement | null;
  const toggleImgDrawerBtn = document.getElementById(
    "studioToggleImgDrawerBtn"
  ) as HTMLButtonElement | null;
  const imgDrawer = document.getElementById("studioImgDrawer");
  const imgWidthSelect = document.getElementById("studioImgWidth") as HTMLSelectElement | null;
  const imgCaptionInput = document.getElementById("studioImgCaption") as HTMLInputElement | null;
  const imageInput = document.getElementById("studioImageInput") as HTMLInputElement | null;
  const insertUrlImgBtn = document.getElementById(
    "studioInsertUrlImgBtn"
  ) as HTMLButtonElement | null;

  const panes = document.getElementById("studioPanes");
  const editorPane = document.getElementById("studioEditorPane");
  const previewPane = document.getElementById("studioPreviewPane");
  const bodyInput = document.getElementById("studioBody") as HTMLTextAreaElement | null;
  const previewCover = document.getElementById("studioPreviewCover") as HTMLImageElement | null;
  const previewTitle = document.getElementById("studioPreviewTitle");
  const previewContent = document.getElementById("studioPreviewContent");
  const wordStats = document.getElementById("studioWordStats");
  const statusMsg = document.getElementById("studioStatusMsg");
  const clearDraftBtn = document.getElementById("studioClearDraftBtn") as HTMLButtonElement | null;
  const publishBtn = document.getElementById("studioPublishBtn") as HTMLButtonElement | null;

  const postStore = new Map<string, InstantBlogPost>();
  try {
    const seeds = JSON.parse(
      document.getElementById("studioSeedPosts")?.textContent || "[]"
    ) as InstantBlogPost[];
    seeds.forEach((p) => postStore.set(p.slug, p));
  } catch {
    // ignore
  }
  loadInstantPosts().forEach((p) => postStore.set(p.slug, p));

  let activeToken = "";
  let currentSha: string | undefined;
  let slugManuallyEdited = false;

  function setStatus(text: string, kind: "normal" | "ok" | "error" = "normal") {
    if (!statusMsg) return;
    statusMsg.textContent = text;
    statusMsg.classList.toggle("is-ok", kind === "ok");
    statusMsg.classList.toggle("is-error", kind === "error");
  }

  function refreshPostSelect(selectedSlug = "") {
    if (!postSelect) return;
    const first = document.createElement("option");
    first.value = "";
    first.textContent = `— 选择已有文章加载编辑（共 ${postStore.size} 篇）—`;
    const opts = Array.from(postStore.values()).map((p) => {
      const opt = document.createElement("option");
      opt.value = p.slug;
      opt.textContent = `${p.draft ? "[草稿] " : ""}${p.title} (${p.slug})`;
      return opt;
    });
    postSelect.replaceChildren(first, ...opts);
    postSelect.value = selectedSlug;
    if (deletePostBtn) deletePostBtn.hidden = !selectedSlug;
  }

  let mermaidTimer = 0;
  function updateLivePreview() {
    const fontId = postFontSelect?.value || "round";
    const fontClass = FONT_CLASS_MAP[fontId] || "bf-round";

    if (previewPane) {
      Object.values(FONT_CLASS_MAP).forEach((cls) => previewPane.classList.remove(cls));
      previewPane.classList.add(fontClass);
    }

    const coverUrl = (coverInput?.value || "").trim();
    if (previewCover) {
      if (coverUrl) {
        previewCover.src = coverUrl;
        previewCover.hidden = false;
      } else {
        previewCover.hidden = true;
      }
    }

    if (previewTitle) {
      previewTitle.textContent = titleInput?.value.trim() || "（实时排版预览）";
    }

    const rawBody = bodyInput?.value || "";
    if (wordStats) {
      const stripped = rawBody.replace(/<[^>]+>/g, "");
      const chars = stripped.replace(/\s+/g, "").length;
      const mins = Math.max(1, Math.ceil(chars / 380));
      wordStats.textContent = `${chars} 字 · 约 ${mins} 分钟阅读`;
    }

    if (previewContent) {
      previewContent.innerHTML = renderRichMarkdownHtml(rawBody);
      window.clearTimeout(mermaidTimer);
      mermaidTimer = window.setTimeout(() => {
        renderMermaid();
      }, 260);
    }
  }

  function collectFormState(): InstantBlogPost {
    const title = (titleInput?.value || "").trim();
    const slug = (slugInput?.value || "").trim() || slugifyTitle(title);
    const pubDate = (dateInput?.value || "").trim() || new Date().toISOString().slice(0, 10);
    const category = (categoryInput?.value || "").trim() || "技术乐趣";
    const tags = (tagsInput?.value || "")
      .split(/[,，]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const summary = (summaryInput?.value || "").trim();
    const cover = (coverInput?.value || "").trim();
    const font = postFontSelect?.value || "round";
    const featured = Boolean(featuredCheck?.checked);
    const draft = Boolean(draftCheck?.checked);
    const body = bodyInput?.value || "";
    return {
      slug,
      title,
      summary,
      pubDate,
      category,
      tags,
      cover,
      font,
      featured,
      draft,
      body,
      sha: currentSha,
    };
  }

  function saveLocalDraft() {
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(collectFormState()));
    } catch {
      // ignore
    }
  }

  function fillEditor(post: InstantBlogPost) {
    if (titleInput) titleInput.value = post.title || "";
    if (slugInput) slugInput.value = post.slug || "";
    if (dateInput) dateInput.value = post.pubDate || new Date().toISOString().slice(0, 10);
    if (categoryInput) categoryInput.value = post.category || "技术乐趣";
    if (tagsInput) tagsInput.value = (post.tags || []).join(", ");
    if (summaryInput) summaryInput.value = post.summary || "";
    if (coverInput) coverInput.value = post.cover || "";
    if (postFontSelect) postFontSelect.value = post.font || "round";
    if (featuredCheck) featuredCheck.checked = Boolean(post.featured);
    if (draftCheck) draftCheck.checked = Boolean(post.draft);
    if (bodyInput) bodyInput.value = post.body || "";
    currentSha = post.sha;
    slugManuallyEdited = Boolean(post.slug);
    if (deletePostBtn) deletePostBtn.hidden = !post.slug || !postStore.has(post.slug);
    updateLivePreview();
  }

  function resetBlankPost() {
    const today = new Date().toISOString().slice(0, 10);
    fillEditor({
      slug: "",
      title: "",
      summary: "",
      pubDate: today,
      category: "技术乐趣",
      tags: ["fun", "tech"],
      cover: "",
      font: "round",
      featured: false,
      draft: false,
      body: [
        "## 今天折腾了什么好玩的东西？",
        "",
        '你可以选中任意文字在上方切换 <span class="bf-kuaile bs-lg bc-blue">站酷快乐体</span>、<span class="bf-wenkai">霞鹜文楷</span> 或加上 <mark class="bh-yellow">荧光笔高亮</mark> ✨',
        "",
        "直接按 `Ctrl + V` 就能粘贴剪贴板截图，或者把多张图片拖进这里自动生成画廊！",
      ].join("\n"),
    });
    slugManuallyEdited = false;
    if (postSelect) postSelect.value = "";
    if (deletePostBtn) deletePostBtn.hidden = true;
    if (viewPublishedLink) viewPublishedLink.hidden = true;
    setStatus("已开启空白文章模板。", "normal");
  }

  refreshPostSelect("");

  // Check if navigated with ?edit=<slug>
  const editParam = new URLSearchParams(window.location.search).get("edit");
  if (editParam && postStore.has(editParam)) {
    fillEditor(postStore.get(editParam)!);
    if (postSelect) postSelect.value = editParam;
    setStatus(`正在编辑文章：${postStore.get(editParam)!.title}`, "ok");
  } else {
    try {
      const savedDraft = JSON.parse(localStorage.getItem(DRAFT_STORAGE_KEY) || "null");
      if (savedDraft && (savedDraft.title || savedDraft.body)) {
        fillEditor(savedDraft);
        setStatus("已自动恢复上次未发布的本地草稿。", "normal");
      } else {
        resetBlankPost();
      }
    } catch {
      resetBlankPost();
    }
  }

  // Auto-apply cover exported from /tools/logo/ if present
  try {
    const pendingCover = localStorage.getItem(PENDING_COVER_KEY);
    if (pendingCover && coverInput) {
      coverInput.value = pendingCover;
      localStorage.removeItem(PENDING_COVER_KEY);
      updateLivePreview();
      saveLocalDraft();
      setStatus("✨ 已自动载入你在 BA 封面工坊中生成的定制封面！", "ok");
    }
  } catch {
    // ignore
  }

  // Helper to wrap or insert text around current selection without jumping page scroll
  function transformSelection(
    transformer: (selected: string) => { text: string; selectInner?: boolean }
  ) {
    if (!bodyInput) return;
    const start = bodyInput.selectionStart ?? bodyInput.value.length;
    const end = bodyInput.selectionEnd ?? bodyInput.value.length;
    const selected = bodyInput.value.slice(start, end);
    const { text } = transformer(selected);
    bodyInput.value = bodyInput.value.slice(0, start) + text + bodyInput.value.slice(end);
    bodyInput.focus({ preventScroll: true });
    const cursor = start + text.length;
    bodyInput.setSelectionRange(cursor, cursor);
    updateLivePreview();
    saveLocalDraft();
  }

  // Inline Multi-Font Mixer
  inlineFontSelect?.addEventListener("change", () => {
    const cls = inlineFontSelect.value;
    if (!cls) return;
    transformSelection((sel) => ({
      text: `<span class="${cls}">${sel || "在这里输入不同字体的文字"}</span>`,
    }));
    inlineFontSelect.value = "";
  });

  // Inline Font Size Picker
  inlineSizeSelect?.addEventListener("change", () => {
    const cls = inlineSizeSelect.value;
    if (!cls) return;
    transformSelection((sel) => ({
      text: `<span class="${cls}">${sel || "放大或缩小的文字"}</span>`,
    }));
    inlineSizeSelect.value = "";
  });

  // Markdown / Tag Wrappers (Bold, Italic, Underline, Strike, Inline Code)
  root.querySelectorAll<HTMLButtonElement>("[data-wrap]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const token = btn.dataset.wrap || "**";
      transformSelection((sel) => ({
        text: `${token}${sel || "重点文字"}${token}`,
      }));
    });
  });

  root.querySelectorAll<HTMLButtonElement>("[data-tag]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tag = btn.dataset.tag || "u";
      transformSelection((sel) => ({
        text: `<${tag}>${sel || "下划线文字"}</${tag}>`,
      }));
    });
  });

  // Text Color Swatches
  root.querySelectorAll<HTMLButtonElement>("[data-color]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const cls = btn.dataset.color || "bc-blue";
      transformSelection((sel) => ({
        text: `<span class="${cls}">${sel || "彩色文字"}</span>`,
      }));
    });
  });

  // Highlighter Swatches
  root.querySelectorAll<HTMLButtonElement>("[data-hl]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const cls = btn.dataset.hl || "bh-yellow";
      transformSelection((sel) => ({
        text: `<mark class="${cls}">${sel || "荧光笔高亮内容"}</mark>`,
      }));
    });
  });

  // Alignment Blocks
  root.querySelectorAll<HTMLButtonElement>("[data-align]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const dir = btn.dataset.align || "center";
      transformSelection((sel) => ({
        text: `\n<div class="ba-align-${dir}">\n${sel || "居中或居右排版的段落文字"}\n</div>\n`,
      }));
    });
  });

  // Block Snippets
  const snippets: Record<string, string> = {
    h2: "\n## 二级章节标题\n\n",
    h3: "\n### 三级小节标题\n\n",
    "callout-blue":
      '\n<div class="ba-callout">\n  <div class="ba-callout-title"><strong>💠 沙勒终端笔记</strong></div>\n  <div>在这里写下提示、总结或灵感批注...</div>\n</div>\n',
    "callout-pink":
      '\n<div class="ba-callout ba-callout-pink">\n  <div class="ba-callout-title"><strong>🌸 阿罗娜的小贴士</strong></div>\n  <div>在这里写下可爱的重点提醒或避坑指南～</div>\n</div>\n',
    momotalk:
      '\n:::momotalk 阿罗娜的技术小剧场\n阿罗娜: 老师，这一段原理听起来好酷！能用一句话解释吗？\n> 老师: 简单来说，就是把复杂逻辑拆成轻量级小模块，跑起来又快又稳！\n圣娅: 原来如此，一边喝茶一边读博客确实轻松多了～\n普拉娜: 系统监测正常。已记录至沙勒知识档案。\n:::\n',
    spoiler:
      '\n<details class="ba-spoiler">\n  <summary>🎁 点击展开隐藏彩蛋 / 详细推导</summary>\n  <p style="margin:8px 0 0;">这里是折叠起来的惊喜内容！</p>\n</details>\n',
    checklist: "\n- [x] 已完成的第一步\n- [ ] 待继续折腾的下一步\n",
    codeblock: '\n```python\ndef hello_kivotos():\n    print("Hello from KuaileBozi!")\n```\n',
    math: "\n$$\nE(X) = \\sum_{i=1}^{n} x_i \\cdot P(X = x_i)\n$$\n",
    mermaid:
      '\n```mermaid\nflowchart TD\n    A["突发奇想"] --> B["动手写代码验证"]\n    B --> C["发一篇好玩的博客 ✨"]\n```\n',
    table:
      "\n| 玩法 / 方案 | 折腾难度 | 快乐指数 |\n| :--- | :---: | :---: |\n| 方案 A | ⭐⭐ | ⭐⭐⭐⭐⭐ |\n",
    hr: "\n---\n",
  };

  root.querySelectorAll<HTMLButtonElement>("[data-insert]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.insert || "";
      const snippet = snippets[key] || "";
      if (!snippet) return;
      transformSelection(() => ({ text: snippet }));
    });
  });

  // Keyboard Shortcuts inside Editor Textarea
  bodyInput?.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey) {
      const k = e.key.toLowerCase();
      if (k === "b") {
        e.preventDefault();
        transformSelection((sel) => ({ text: `**${sel || "粗体"}**` }));
      } else if (k === "i") {
        e.preventDefault();
        transformSelection((sel) => ({ text: `*${sel || "斜体"}*` }));
      } else if (k === "u") {
        e.preventDefault();
        transformSelection((sel) => ({ text: `<u>${sel || "下划线"}</u>` }));
      } else if (k === "k") {
        e.preventDefault();
        transformSelection((sel) => ({ text: `[${sel || "链接文字"}](https://)` }));
      } else if (k === "s") {
        e.preventDefault();
        saveLocalDraft();
        showToast("草稿已保存 ✓");
      }
    }
  });

  // Live Listeners
  titleInput?.addEventListener("input", () => {
    if (!slugManuallyEdited && slugInput) {
      slugInput.value = slugifyTitle(titleInput.value);
    }
    updateLivePreview();
    saveLocalDraft();
  });
  slugInput?.addEventListener("input", () => {
    slugManuallyEdited = Boolean(slugInput.value.trim());
    saveLocalDraft();
  });
  [postFontSelect, coverInput, dateInput, categoryInput, tagsInput, summaryInput, featuredCheck, draftCheck].forEach(
    (el) => {
      el?.addEventListener("change", () => {
        updateLivePreview();
        saveLocalDraft();
      });
      el?.addEventListener("input", () => {
        updateLivePreview();
        saveLocalDraft();
      });
    }
  );
  bodyInput?.addEventListener("input", () => {
    updateLivePreview();
    saveLocalDraft();
  });

  // Image Drawer Toggle & URL Image Insert
  toggleImgDrawerBtn?.addEventListener("click", () => {
    if (imgDrawer) imgDrawer.hidden = !imgDrawer.hidden;
  });

  // Visual MomoTalk Bubble Composer Mini-Drawer
  const toggleMtDrawerBtn = document.getElementById("studioToggleMtDrawerBtn");
  const mtDrawer = document.getElementById("studioMtDrawer");
  const mtTitleInput = document.getElementById("studioMtTitle") as HTMLInputElement | null;
  const mtLinesBox = document.getElementById("studioMtLinesBox");
  const mtAddLineBtn = document.getElementById("studioMtAddLineBtn");
  const mtInsertBtn = document.getElementById("studioMtInsertBtn");

  interface MtDraftLine {
    speaker: string;
    side: "left" | "right";
    text: string;
  }

  const mtSpeakerChoices = ["阿罗娜", "圣娅", "普拉娜", "老师", "圣园未花", "天童爱丽丝", "早濑优香", "空崎日奈", "小鸟游星野", "白子"];
  const mtDraftLines: MtDraftLine[] = [
    { speaker: "阿罗娜", side: "left", text: "老师，这一段原理解释得好清楚！" },
    { speaker: "老师", side: "right", text: "把复杂问题拆成小模块，读起来就轻松多了～" },
    { speaker: "圣娅", side: "left", text: "一边喝茶一边读博客确实很惬意呢。" },
  ];

  function renderMtDraftLines() {
    if (!mtLinesBox) return;
    mtLinesBox.replaceChildren(
      ...mtDraftLines.map((line, idx) => {
        const row = document.createElement("div");
        row.style.display = "flex";
        row.style.flexWrap = "wrap";
        row.style.gap = "6px";
        row.style.alignItems = "center";

        const spSelect = document.createElement("select");
        spSelect.className = "studio-tool-select";
        mtSpeakerChoices.forEach((sp) => {
          const opt = document.createElement("option");
          opt.value = sp;
          opt.textContent = sp;
          if (sp === line.speaker) opt.selected = true;
          spSelect.appendChild(opt);
        });
        spSelect.addEventListener("change", () => {
          line.speaker = spSelect.value;
          if (line.speaker === "老师") {
            line.side = "right";
            sideBtn.textContent = "右侧 ▸";
          }
        });

        const sideBtn = document.createElement("button");
        sideBtn.type = "button";
        sideBtn.className = "studio-tool-btn";
        sideBtn.textContent = line.side === "right" ? "右侧 ▸" : "◂ 左侧";
        sideBtn.addEventListener("click", () => {
          line.side = line.side === "right" ? "left" : "right";
          sideBtn.textContent = line.side === "right" ? "右侧 ▸" : "◂ 左侧";
        });

        const txt = document.createElement("input");
        txt.type = "text";
        txt.className = "studio-input";
        txt.style.height = "30px";
        txt.style.flex = "1 1 200px";
        txt.style.fontSize = "0.82rem";
        txt.placeholder = "输入角色台词...";
        txt.value = line.text;
        txt.addEventListener("input", () => {
          line.text = txt.value;
        });

        const rmBtn = document.createElement("button");
        rmBtn.type = "button";
        rmBtn.className = "studio-tool-btn";
        rmBtn.textContent = "✕";
        rmBtn.title = "删除这一行";
        rmBtn.addEventListener("click", () => {
          if (mtDraftLines.length <= 1) return;
          mtDraftLines.splice(idx, 1);
          renderMtDraftLines();
        });

        row.append(spSelect, sideBtn, txt, rmBtn);
        return row;
      })
    );
  }

  toggleMtDrawerBtn?.addEventListener("click", () => {
    if (!mtDrawer) return;
    mtDrawer.hidden = !mtDrawer.hidden;
    if (!mtDrawer.hidden) renderMtDraftLines();
  });

  mtAddLineBtn?.addEventListener("click", () => {
    mtDraftLines.push({ speaker: "阿罗娜", side: "left", text: "" });
    renderMtDraftLines();
  });

  mtInsertBtn?.addEventListener("click", () => {
    const title = (mtTitleInput?.value || "阿罗娜的小剧场").trim();
    const lines = mtDraftLines
      .filter((l) => l.text.trim().length > 0)
      .map((l) => `${l.side === "right" ? "> " : ""}${l.speaker}: ${l.text.trim()}`);
    if (lines.length === 0) {
      showToast("请至少填写一句角色台词～");
      return;
    }
    const block = `\n:::momotalk ${title}\n${lines.join("\n")}\n:::\n`;
    transformSelection(() => ({ text: block }));
    if (mtDrawer) mtDrawer.hidden = true;
    showToast("💬 已插入可视化编排的 MomoTalk 剧场！");
  });

  insertUrlImgBtn?.addEventListener("click", () => {
    const url = window.prompt("粘贴图片链接 URL（例如 https://... 或 /media/kuailebozi-icon-512.png）：");
    if (!url) return;
    const widthCls = imgWidthSelect?.value || "w-75";
    const cap = (imgCaptionInput?.value || "").trim();
    const html = [
      "",
      `<figure class="ba-figure ${widthCls}">`,
      `  <img src="${url.trim()}" alt="${cap || "博客插图"}" />`,
      ...(cap ? [`  <figcaption>${cap}</figcaption>`] : []),
      `</figure>`,
      "",
    ].join("\n");
    transformSelection(() => ({ text: html }));
  });

  // GitHub API Helpers (prefers in-memory decrypted Owner Vault token)
  function resolveActiveGhToken(): string {
    return activeToken || getOwnerGithubToken();
  }

  async function ghFetch(path: string, init: RequestInit = {}) {
    const headers: Record<string, string> = {
      Accept: "application/vnd.github+json",
      ...(init.headers as Record<string, string> | undefined),
    };
    const tok = resolveActiveGhToken();
    if (tok) headers.Authorization = `Bearer ${tok}`;
    return fetch(`https://api.github.com${path}`, { ...init, headers });
  }

  /**
   * Resolves an image File to either a GitHub-uploaded `/uploads/...` URL (when Token is connected)
   * or a crisp compressed WebP DataURL (so local preview & local instant publish work with 0 setup!).
   */
  async function resolveUploadedImageUrl(file: File): Promise<string> {
    const safeName = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    if (resolveActiveGhToken()) {
      try {
        setStatus(`正在上传图片 ${file.name} 到 GitHub 仓库...`, "normal");
        const buf = await file.arrayBuffer();
        const res = await ghFetch(
          `/repos/${ghOwner}/${ghRepo}/contents/public/uploads/${encodeURIComponent(safeName)}`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              message: `docs(blog): upload image ${safeName}`,
              content: arrayBufferToBase64(buf),
              branch: ghBranch,
            }),
          }
        );
        if (res.ok) {
          setStatus(`图片已上传至 /uploads/${safeName}`, "ok");
          return `/uploads/${safeName}`;
        }
      } catch {
        // Fallback to compressed local data URL
      }
    }
    return compressImageToDataUrl(file);
  }

  async function handleIncomingImages(files: File[]) {
    const imgFiles = files.filter((f) => f.type.startsWith("image/"));
    if (imgFiles.length === 0) return;

    setStatus(`正在处理 ${imgFiles.length} 张图片...`, "normal");
    const urls = await Promise.all(imgFiles.map((f) => resolveUploadedImageUrl(f)));
    const cap = (imgCaptionInput?.value || "").trim();
    const widthCls = imgWidthSelect?.value || "w-75";

    let blockHtml = "";
    if (urls.length === 1) {
      blockHtml = [
        "",
        `<figure class="ba-figure ${widthCls}">`,
        `  <img src="${urls[0]}" alt="${cap || imgFiles[0].name}" />`,
        ...(cap ? [`  <figcaption>${cap}</figcaption>`] : []),
        `</figure>`,
        "",
      ].join("\n");
    } else {
      blockHtml = [
        "",
        `<div class="ba-gallery">`,
        ...urls.map((u, idx) => `  <img src="${u}" alt="${imgFiles[idx]?.name || "画廊图片"}" />`),
        `</div>`,
        "",
      ].join("\n");
    }

    transformSelection(() => ({ text: blockHtml }));
    if (imgCaptionInput) imgCaptionInput.value = "";
    setStatus(
      urls.length > 1
        ? `✨ 已生成 ${urls.length} 图并排画廊！`
        : "✨ 图片已插入正文并实时渲染！",
      "ok"
    );
    showToast(urls.length > 1 ? `已插入 ${urls.length} 张图片画廊 ✨` : "图片已插入正文 ✨");
  }

  // Cover File Upload & Instant BA Tactical Cover Generator
  coverFileInput?.addEventListener("change", async () => {
    const file = coverFileInput.files?.[0];
    if (!file || !coverInput) return;
    const url = await resolveUploadedImageUrl(file);
    coverInput.value = url;
    updateLivePreview();
    saveLocalDraft();
    showToast("文章封面头图已设置 ✨");
    coverFileInput.value = "";
  });

  genBaCoverBtn?.addEventListener("click", () => {
    if (!coverInput) return;
    const title = (titleInput?.value || "").trim() || "KuaileBozi Playground";
    const cat = (categoryInput?.value || "").trim() || "技术乐趣";
    const isPlana = document.body.dataset.theme === "plana";
    coverInput.value = generateQuickBlogCoverDataUrl(title, cat, isPlana ? "plana" : "schale");
    updateLivePreview();
    saveLocalDraft();
    showToast("🎨 已按当前标题一键生成蔚蓝档案风格头图封面！");
  });

  // Toolbar Multi-Image File Input
  imageInput?.addEventListener("change", async () => {
    const files = Array.from(imageInput.files || []);
    await handleIncomingImages(files);
    imageInput.value = "";
  });

  // Clipboard Ctrl+V Screenshot Paste directly inside Textarea!
  bodyInput?.addEventListener("paste", async (e) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imgFiles = items
      .filter((item) => item.type.startsWith("image/"))
      .map((item) => item.getAsFile())
      .filter((f): f is File => Boolean(f));
    if (imgFiles.length > 0) {
      e.preventDefault();
      await handleIncomingImages(imgFiles);
    }
  });

  // Drag & Drop Single or Multiple Images directly onto Editor!
  editorPane?.addEventListener("dragover", (e) => {
    e.preventDefault();
    editorPane.classList.add("is-dragover");
  });
  editorPane?.addEventListener("dragleave", () => {
    editorPane.classList.remove("is-dragover");
  });
  editorPane?.addEventListener("drop", async (e) => {
    e.preventDefault();
    editorPane.classList.remove("is-dragover");
    const files = Array.from(e.dataTransfer?.files || []);
    await handleIncomingImages(files);
  });

  // View Switcher
  const viewBtns = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-studio-view]"));
  viewBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.studioView || "split";
      viewBtns.forEach((b) => b.classList.toggle("is-active", b === btn));
      if (panes) panes.dataset.view = mode;
      updateLivePreview();
    });
  });

  // Post Loader, Reset & Export
  postSelect?.addEventListener("change", async () => {
    const slug = postSelect.value;
    if (!slug) return;
    const cached = postStore.get(slug);
    if (cached && cached.body) {
      fillEditor(cached);
      setStatus(`已加载文章：${cached.title}`, "ok");
      return;
    }
    if (resolveActiveGhToken()) {
      try {
        const res = await ghFetch(
          `/repos/${ghOwner}/${ghRepo}/contents/src/content/posts/${encodeURIComponent(
            slug
          )}.md?ref=${encodeURIComponent(ghBranch)}`
        );
        if (res.ok) {
          const file = (await res.json()) as { content: string; sha: string };
          const parsed = parseMarkdownDocument(slug, base64ToUtf8(file.content), file.sha);
          postStore.set(slug, parsed);
          fillEditor(parsed);
          setStatus(`已从云端加载：${parsed.title}`, "ok");
        }
      } catch {
        setStatus("拉取云端文章失败", "error");
      }
    }
  });

  newPostBtn?.addEventListener("click", resetBlankPost);
  clearDraftBtn?.addEventListener("click", () => {
    localStorage.removeItem(DRAFT_STORAGE_KEY);
    resetBlankPost();
    showToast("已清空并重置编辑器");
  });

  exportMdBtn?.addEventListener("click", () => {
    const state = collectFormState();
    if (!state.title) {
      showToast("请先填写文章标题");
      titleInput?.focus();
      return;
    }
    const md = buildMarkdownDocument(state);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${state.slug || "post"}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`已导出 ${state.slug}.md`);
  });

  // GitHub Connection (via centralized encrypted Auth Engine — never writes plaintext token to localStorage!)
  function syncStudioAuthBadge() {
    const tok = resolveActiveGhToken();
    if (authBadge) {
      if (tok) {
        authBadge.textContent = "✓ 云端 GitHub 已通过加密会话连接";
        authBadge.classList.add("is-connected");
      } else {
        authBadge.textContent = "当前模式：本机浏览器秒级发布";
        authBadge.classList.remove("is-connected");
      }
    }
    if (logoutBtn) logoutBtn.hidden = !tok;
  }
  syncStudioAuthBadge();
  window.addEventListener("kb:auth-changed", syncStudioAuthBadge);

  async function verifyAndConnectToken(token: string, silent = false) {
    const clean = token.trim();
    if (!clean) {
      if (!silent) showToast("请先粘贴 GitHub Token");
      return;
    }
    try {
      const session = await loginWithGithubToken(clean, `${ghOwner}/${ghRepo}`, ghOwner);
      if (session.role !== "owner") {
        throw new Error("该 GitHub 账号非仓库所有者");
      }
      activeToken = clean;
      syncStudioAuthBadge();
      if (!silent) showToast("已连接站长 GitHub，发布时将自动同步云端仓库！");
    } catch {
      activeToken = "";
      syncStudioAuthBadge();
      if (!silent) showToast("GitHub 站长 Token 验证失败");
    }
  }

  connectBtn?.addEventListener("click", () => verifyAndConnectToken(tokenInput?.value || ""));
  logoutBtn?.addEventListener("click", () => {
    activeToken = "";
    if (tokenInput) tokenInput.value = "";
    syncStudioAuthBadge();
    showToast("已断开工作室 GitHub 令牌连接");
  });

  syncRemoteBtn?.addEventListener("click", async () => {
    if (!resolveActiveGhToken()) {
      showToast("请先连接 GitHub Token");
      return;
    }
    try {
      const res = await ghFetch(
        `/repos/${ghOwner}/${ghRepo}/contents/src/content/posts?ref=${encodeURIComponent(ghBranch)}`
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const files = (await res.json()) as Array<{ name: string; sha: string; type: string }>;
      files.forEach((f) => {
        if (f.type === "file" && f.name.endsWith(".md")) {
          const s = f.name.replace(/\.md$/, "");
          const ex = postStore.get(s);
          if (ex) ex.sha = f.sha;
        }
      });
      refreshPostSelect(postSelect?.value || "");
      showToast("云端文章目录已同步 ✓");
    } catch {
      showToast("同步失败，请确认仓库分支已推送新结构");
    }
  });

  // Dual-Engine Publish: Enforce Owner RBAC -> Instant Local Publish + Optional GitHub Cloud Commit!
  publishBtn?.addEventListener("click", async () => {
    if (getCurrentSession().role !== "owner") {
      recordAuditLog("block", "越权发布拦截", "非站长会话尝试触发文章发布操作");
      showToast("权限不足：请先完成站长身份认证！");
      return;
    }
    touchSessionActivity();
    const state = collectFormState();
    if (!state.title) {
      showToast("请先给文章起个标题吧～");
      titleInput?.focus();
      return;
    }
    if (!state.summary) {
      state.summary = state.body.replace(/<[^>]+>/g, "").replace(/[#*`>-]/g, "").trim().slice(0, 90) || state.title;
      if (summaryInput) summaryInput.value = state.summary;
    }
    if (slugInput && !slugInput.value.trim()) {
      slugInput.value = state.slug;
    }

    // 1. Always save & publish immediately in local Instant Blog Store (0ms latency!)
    saveInstantPost(state);
    postStore.set(state.slug, state);
    refreshPostSelect(state.slug);
    localStorage.removeItem(DRAFT_STORAGE_KEY);

    const localReaderUrl = `/posts/local/?slug=${encodeURIComponent(state.slug)}`;
    if (viewPublishedLink) {
      viewPublishedLink.href = localReaderUrl;
      viewPublishedLink.hidden = false;
    }

    // 2. If GitHub Token is connected, ALSO push .md directly to GitHub repo!
    if (resolveActiveGhToken()) {
      publishBtn.disabled = true;
      const filePath = `src/content/posts/${state.slug}.md`;
      setStatus(`本机已秒级发布，正在同步推送 ${filePath} 到 GitHub...`, "normal");
      try {
        let remoteSha = currentSha;
        const checkRes = await ghFetch(
          `/repos/${ghOwner}/${ghRepo}/contents/${filePath}?ref=${encodeURIComponent(ghBranch)}`
        );
        if (checkRes.ok) {
          const ex = (await checkRes.json()) as { sha: string };
          remoteSha = ex.sha;
        }

        const putRes = await ghFetch(`/repos/${ghOwner}/${ghRepo}/contents/${filePath}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: `post(${state.slug}): ${state.title}`,
            content: utf8ToBase64(buildMarkdownDocument(state)),
            branch: ghBranch,
            ...(remoteSha ? { sha: remoteSha } : {}),
          }),
        });
        if (!putRes.ok) throw new Error(`HTTP ${putRes.status}`);
        const resJson = (await putRes.json()) as { content?: { sha?: string } };
        currentSha = resJson.content?.sha;
        setStatus(
          `🎉 本机与 GitHub 云端均已发布成功！点击右上角「查看刚发布的文章」即可立刻阅读。`,
          "ok"
        );
        showToast("🎉 发布成功（本机即刻可见 + GitHub 云端已同步）！");
      } catch (err) {
        setStatus(
          `✨ 已在本机秒级发布（可点右上角立刻查看）；GitHub 云端推送失败：${
            err instanceof Error ? err.message : "请检查 Token"
          }`,
          "error"
        );
      } finally {
        publishBtn.disabled = false;
      }
      return;
    }

    recordAuditLog("info", "发布博客文章", `发布《${state.title}》 (${state.slug})`);
    setStatus(
      "🎉 博客发布成功！已即时出现在首页与文章列表中，点击右上角「查看刚发布的文章 →」即可阅读！",
      "ok"
    );
    showToast("✨ 博客已发布！点击右上角即可立即查看");
  });

  // Delete Post (Owner RBAC enforced!)
  deletePostBtn?.addEventListener("click", async () => {
    if (getCurrentSession().role !== "owner") {
      recordAuditLog("block", "越权删文拦截", "非站长会话尝试删除博客文章");
      showToast("权限不足：仅站长可执行删除操作！");
      return;
    }
    const slug = (slugInput?.value || "").trim();
    if (!slug) return;
    if (!window.confirm(`确定要删除文章 "${slug}" 吗？`)) return;

    deleteInstantPost(slug);
    postStore.delete(slug);
    recordAuditLog("warn", "删除博客文章", `已删除文章 slug=${slug}`);

    if (resolveActiveGhToken()) {
      const filePath = `src/content/posts/${slug}.md`;
      try {
        const checkRes = await ghFetch(
          `/repos/${ghOwner}/${ghRepo}/contents/${filePath}?ref=${encodeURIComponent(ghBranch)}`
        );
        if (checkRes.ok) {
          const ex = (await checkRes.json()) as { sha: string };
          await ghFetch(`/repos/${ghOwner}/${ghRepo}/contents/${filePath}`, {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              message: `chore(blog): delete ${slug}`,
              sha: ex.sha,
              branch: ghBranch,
            }),
          });
        }
      } catch {
        // ignore remote delete failure if local-only
      }
    }

    refreshPostSelect("");
    resetBlankPost();
    showToast(`已删除文章 ${slug}`);
  });

  // Remove any legacy plaintext PAT left over from earlier local sessions
  try {
    localStorage.removeItem("kb_studio_gh_token");
  } catch {
    // ignore
  }
}
