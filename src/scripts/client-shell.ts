import { initMomoTalkComments } from "./momotalk-comments";
import { bootHaloClickVfx, isVfxEnabled, setVfxEnabled } from "./halo-vfx";
import { initCommandPalette } from "./command-palette";
import { bootSiteEasterEggs, recordHeadpatInteraction } from "./achievements";
import {
  clearOwnerVault,
  getCurrentSession,
  hasEncryptedOwnerVault,
  isLocalhostEnv,
  loginLocalhostDevOwner,
  loginWithGithubToken,
  loginWithVisitorPass,
  logoutSession,
  syncAuthDomAttributes,
  touchSessionActivity,
  unlockOwnerTokenFromVault,
} from "./security";

interface MusicTrack {
  title: string;
  src: string;
}

declare global {
  interface Window {
    __KB_SHELL_BOOTED__?: boolean;
    __LIVE_BG_BRANCH__?: unknown;
    __KB_AUDIO_CTX__?: AudioContext;
    __KB_PAGEFIND__?: {
      init?: () => Promise<void>;
      search: (query: string) => Promise<{
        results: Array<{
          data: () => Promise<{
            url: string;
            meta?: { title?: string };
            excerpt?: string;
          }>;
        }>;
      }>;
    };
  }
}

function syncHeadMetadata(currentHead: HTMLHeadElement, nextHead: HTMLHeadElement) {
  const selectorList = [
    'meta[name="description"]',
    'link[rel="canonical"]',
    'meta[property="og:title"]',
    'meta[property="og:description"]',
    'meta[property="og:url"]',
  ];

  for (const selector of selectorList) {
    const incoming = nextHead.querySelector(selector);
    const existing = currentHead.querySelector(selector);
    if (incoming && existing) {
      existing.replaceWith(incoming.cloneNode(true));
    } else if (incoming && !existing) {
      currentHead.appendChild(incoming.cloneNode(true));
    }
  }

  const existingHrefs = new Set(
    Array.from(currentHead.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')).map(
      (el) => el.getAttribute("href") || ""
    )
  );
  for (const link of Array.from(
    nextHead.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')
  )) {
    const href = link.getAttribute("href") || "";
    if (href && !existingHrefs.has(href)) {
      currentHead.appendChild(link.cloneNode(true));
    }
  }
}

function showToast(message: string) {
  const toast = document.getElementById("copyToast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("is-visible");
  window.clearTimeout((toast as unknown as { __timer?: number }).__timer);
  (toast as unknown as { __timer?: number }).__timer = window.setTimeout(() => {
    toast.classList.remove("is-visible");
  }, 2400);
}

/**
 * Synthesizes a soft, authentic Blue Archive Schale UI crystal chime on character tap/head-pat
 */
function playSchaleTapChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!window.__KB_AUDIO_CTX__) {
      window.__KB_AUDIO_CTX__ = new AudioCtx();
    }
    const ctx = window.__KB_AUDIO_CTX__;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1046.5, now); // C6
    osc.frequency.exponentialRampToValueAtTime(1567.98, now + 0.075); // G6 crystal sparkle
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  } catch {
    // ignore WebAudio restrictions
  }
}

function syncActiveNav() {
  const path = window.location.pathname;
  const tabs = document.querySelectorAll<HTMLAnchorElement>(".nav-tab[data-nav-href]");
  tabs.forEach((tab) => {
    const href = tab.dataset.navHref || "/";
    const mode = tab.dataset.navMatch || "prefix";
    const multiPrefixes = (tab.dataset.navPrefixes || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const active =
      multiPrefixes.length > 0
        ? multiPrefixes.some((p) => path === p || path.startsWith(p))
        : mode === "exact"
          ? path === "/" || path === "/index.html"
          : path === href || path.startsWith(href);
    tab.classList.toggle("is-active", active);
    if (active) {
      tab.setAttribute("aria-current", "page");
    } else {
      tab.removeAttribute("aria-current");
    }
  });
}

function enhanceCodeBlocks() {
  const blocks = document.querySelectorAll<HTMLPreElement>(
    "#blogShell .prose-content pre.astro-code"
  );
  blocks.forEach((pre) => {
    if (pre.parentElement?.classList.contains("code-frame")) return;
    const lang = (pre.dataset.language || "text").toUpperCase();
    const wrapper = document.createElement("div");
    wrapper.className = "code-frame";

    const bar = document.createElement("div");
    bar.className = "code-frame-bar";

    const leftWrap = document.createElement("span");
    leftWrap.className = "code-frame-left";
    const dots = document.createElement("span");
    dots.className = "code-term-dots";
    dots.innerHTML = "<i></i><i></i><i></i>";
    const label = document.createElement("span");
    label.textContent = lang;
    leftWrap.append(dots, label);

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "code-copy-btn";
    copyBtn.textContent = "复制代码";
    copyBtn.addEventListener("click", async () => {
      const code = pre.querySelector("code")?.innerText ?? pre.innerText;
      try {
        await navigator.clipboard.writeText(code);
        playSchaleTapChime();
        copyBtn.textContent = "已复制 ✓";
        window.setTimeout(() => {
          copyBtn.textContent = "复制代码";
        }, 1600);
      } catch {
        showToast("复制失败，请手动选中复制");
      }
    });

    bar.append(leftWrap, copyBtn);
    pre.replaceWith(wrapper);
    wrapper.append(bar, pre);
  });
}

let mermaidInitialized = false;
async function renderMermaidDiagrams() {
  const nodes = Array.from(
    document.querySelectorAll<HTMLElement>("#blogShell pre.mermaid:not([data-processed])")
  );
  if (nodes.length === 0) return;

  try {
    const mod = await import("mermaid");
    const mermaid = mod.default;
    if (!mermaidInitialized) {
      mermaid.initialize({
        startOnLoad: false,
        theme: "base",
        themeVariables: {
          primaryColor: "#e6f5ff",
          primaryTextColor: "#082b64",
          primaryBorderColor: "#27a8ff",
          lineColor: "#1279dc",
          secondaryColor: "#f3faff",
          tertiaryColor: "#ffffff",
          fontFamily:
            '"Nunito", "寒蝉全圆体", "Chill Round Gothic", "PingFang SC", "Microsoft YaHei UI", sans-serif',
        },
      });
      mermaidInitialized = true;
    }
    await mermaid.run({ nodes });
  } catch (err) {
    console.warn("[Mermaid] Diagram render skipped:", err);
  }
}

let activeTocObserver: IntersectionObserver | null = null;
function initTocScrollSpy() {
  if (activeTocObserver) {
    activeTocObserver.disconnect();
    activeTocObserver = null;
  }

  const tocLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>("#blogShell .toc-link"));
  if (tocLinks.length === 0) return;

  const linkMap = new Map<string, HTMLAnchorElement>();
  const headings: HTMLElement[] = [];

  for (const link of tocLinks) {
    const hash = link.getAttribute("href") || "";
    if (!hash.startsWith("#")) continue;
    const id = decodeURIComponent(hash.slice(1));
    const target = document.getElementById(id);
    if (target) {
      linkMap.set(id, link);
      headings.push(target);
    }
  }

  if (headings.length === 0) return;

  activeTocObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          tocLinks.forEach((l) => l.classList.remove("is-active"));
          linkMap.get(entry.target.id)?.classList.add("is-active");
          break;
        }
      }
    },
    { rootMargin: "-90px 0px -68% 0px", threshold: 0.1 }
  );

  headings.forEach((h) => activeTocObserver?.observe(h));
}

function initArchiveSearchAndFilter() {
  const filterButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>("#blogShell [data-filter-tag]")
  );
  const postItems = Array.from(
    document.querySelectorAll<HTMLElement>("#blogShell [data-post-tags]")
  );

  if (filterButtons.length > 0 && postItems.length > 0) {
    filterButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const selected = btn.dataset.filterTag || "all";
        filterButtons.forEach((b) =>
          b.classList.toggle("is-active", b.dataset.filterTag === selected)
        );
        postItems.forEach((card) => {
          const tags = (card.dataset.postTags || "").split(",").filter(Boolean);
          const visible = selected === "all" || tags.includes(selected);
          card.hidden = !visible;
        });
      });
    });
  }

  const searchInput = document.querySelector<HTMLInputElement>("#pagefindSearchInput");
  const resultsBox = document.querySelector<HTMLElement>("#pagefindResults");
  if (!searchInput || !resultsBox) return;

  let debounceTimer = 0;
  searchInput.addEventListener("input", () => {
    window.clearTimeout(debounceTimer);
    const query = searchInput.value.trim();
    if (!query) {
      resultsBox.replaceChildren();
      return;
    }

    debounceTimer = window.setTimeout(async () => {
      try {
        if (!window.__KB_PAGEFIND__) {
          const pfUrl = `${window.location.origin}/pagefind/pagefind.js`;
          const pf = await import(/* @vite-ignore */ pfUrl);
          await pf.init?.();
          window.__KB_PAGEFIND__ = pf;
        }
        const search = await window.__KB_PAGEFIND__!.search(query);
        if (!search.results.length) {
          const empty = document.createElement("p");
          empty.style.margin = "4px 0 0";
          empty.style.fontSize = "0.88rem";
          empty.textContent = `未找到与 “${query}” 匹配的文章。`;
          resultsBox.replaceChildren(empty);
          return;
        }

        const topHits = await Promise.all(search.results.slice(0, 6).map((r) => r.data()));
        const nodes = topHits.map((hit) => {
          const link = document.createElement("a");
          link.className = "search-hit";
          link.href = hit.url;

          const title = document.createElement("strong");
          title.textContent = hit.meta?.title || hit.url;

          const excerpt = document.createElement("p");
          excerpt.innerHTML = hit.excerpt || "";

          link.append(title, excerpt);
          return link;
        });
        resultsBox.replaceChildren(...nodes);
      } catch {
        const fallback = document.createElement("p");
        fallback.style.margin = "4px 0 0";
        fallback.style.fontSize = "0.85rem";
        fallback.textContent = "静态索引仅在生产构建（npm run build）后可用，当前可直接使用下方标签筛选。";
        resultsBox.replaceChildren(fallback);
      }
    }, 180);
  });
}

function initHomeFortuneWidget() {
  const btn = document.getElementById("homeFortuneBtn") as HTMLButtonElement | null;
  const box = document.getElementById("homeFortuneResult");
  if (!btn || !box || btn.dataset.bound === "1") return;
  btn.dataset.bound = "1";

  const fortunes = [
    "🌈 【特大吉 · 双彩预兆】今天写代码一次编译通过，去抽十连极易出 3★ 彩光！",
    "✨ 【大吉 · 灵感迸发】非常适合动手写一篇新博客或者折腾好玩的新工具！",
    "🌸 【中吉 · 圣娅的祝福】宜泡杯热茶听着 Hello to Halo 慢慢敲代码～",
    "💠 【小吉 · 稳扎稳打】Bug 自动绕道走，适合给旧代码做一次清爽重构！",
    "🍰 【甜品吉 · 摸鱼许可】放空十分钟点点右上角「赏景」听听圣娅语音吧 ♪",
  ];

  btn.addEventListener("click", () => {
    playSchaleTapChime();
    const pick = fortunes[Math.floor(Math.random() * fortunes.length)];
    box.textContent = pick;
  });
}

async function hydrateInstantPostsAndLocalReader() {
  const slots = Array.from(
    document.querySelectorAll<HTMLElement>("#blogShell [data-instant-posts-slot]")
  );
  const localReader = document.querySelector<HTMLElement>("#blogShell [data-local-post-reader]");
  if (slots.length === 0 && !localReader) return;

  const { loadInstantPosts, renderRichMarkdownHtml } = await import("./markdown-renderer");
  const list = loadInstantPosts().filter((p) => !p.draft);

  const fontClassMap: Record<string, string> = {
    round: "bf-round",
    wenkai: "bf-wenkai",
    kuaile: "bf-kuaile",
    smiley: "bf-smiley",
    serif: "bf-serif",
    brush: "bf-brush",
    mono: "bf-mono",
  };

  if (slots.length > 0) {
    slots.forEach((slot) => {
      if (list.length === 0) {
        slot.hidden = true;
        slot.replaceChildren();
        return;
      }
      slot.hidden = false;
      slot.replaceChildren(
        ...list.map((post) => {
          const href = `/posts/local/?slug=${encodeURIComponent(post.slug)}`;
          const article = document.createElement("article");
          article.className = `post-card ${post.cover ? "has-cover" : ""}`;
          article.dataset.postTags = (post.tags || []).join(",");

          const inner = document.createElement("div");
          inner.style.display = "grid";
          inner.style.gap = "9px";
          inner.style.minWidth = "0";

          const meta = document.createElement("div");
          meta.className = "post-card-meta";

          const localBadge = document.createElement("span");
          localBadge.className = "local-pill";
          localBadge.textContent = "✨ 新发布";

          const cat = document.createElement("span");
          cat.className = "category-pill";
          cat.textContent = post.category || "技术乐趣";

          const time = document.createElement("time");
          time.textContent = post.pubDate;

          meta.append(localBadge, cat, time);

          const h3 = document.createElement("h3");
          h3.className = fontClassMap[post.font] || "bf-round";
          const titleLink = document.createElement("a");
          titleLink.href = href;
          titleLink.textContent = post.title;
          h3.appendChild(titleLink);

          const summary = document.createElement("p");
          summary.textContent = post.summary;

          const footer = document.createElement("div");
          footer.className = "post-card-footer";

          const tagRow = document.createElement("div");
          tagRow.className = "tag-row";
          (post.tags || []).forEach((t) => {
            const chip = document.createElement("span");
            chip.className = "tag-chip";
            chip.textContent = `#${t}`;
            tagRow.appendChild(chip);
          });

          const actions = document.createElement("div");
          actions.style.display = "flex";
          actions.style.gap = "10px";
          actions.style.alignItems = "center";

          const editLink = document.createElement("a");
          editLink.className = "tag-chip";
          editLink.href = `/studio/?edit=${encodeURIComponent(post.slug)}`;
          editLink.textContent = "✎ 编辑";

          const readLink = document.createElement("a");
          readLink.className = "read-link";
          readLink.href = href;
          readLink.textContent = "阅读全文 →";

          actions.append(editLink, readLink);
          footer.append(tagRow, actions);
          inner.append(meta, h3, summary, footer);
          article.appendChild(inner);

          if (post.cover) {
            const coverLink = document.createElement("a");
            coverLink.href = href;
            const img = document.createElement("img");
            img.className = "post-card-cover";
            img.src = post.cover;
            img.alt = post.title;
            coverLink.appendChild(img);
            article.appendChild(coverLink);
          }

          return article;
        })
      );
    });
  }

  if (localReader) {
    const slug = new URLSearchParams(window.location.search).get("slug") || "";
    const allLocal = loadInstantPosts();
    const target = allLocal.find((p) => p.slug === slug) || allLocal[0];

    const titleEl = document.getElementById("localPostTitle");
    const summaryEl = document.getElementById("localPostSummary");
    const catEl = document.getElementById("localPostCategory");
    const dateEl = document.getElementById("localPostDate");
    const coverEl = document.getElementById("localPostCover") as HTMLImageElement | null;
    const tagsEl = document.getElementById("localPostTags");
    const bodyEl = document.getElementById("localPostBody");
    const editEl = document.getElementById("localPostEditLink") as HTMLAnchorElement | null;

    if (!target) {
      if (titleEl) titleEl.textContent = "暂未找到该本地文章";
      if (summaryEl) summaryEl.textContent = "你可以前往「✎ 写博客」工作台随时创作并一键发布新文章！";
      return;
    }

    document.title = `${target.title} | KuaileBozi`;
    Object.values(fontClassMap).forEach((cls) => localReader.classList.remove(cls));
    localReader.classList.add(fontClassMap[target.font] || "bf-round");

    if (titleEl) titleEl.textContent = target.title;
    if (summaryEl) summaryEl.textContent = target.summary;
    if (catEl) catEl.textContent = target.category || "技术乐趣";
    if (dateEl) dateEl.textContent = target.pubDate;
    if (editEl) editEl.href = `/studio/?edit=${encodeURIComponent(target.slug)}`;

    if (coverEl) {
      if (target.cover) {
        coverEl.src = target.cover;
        coverEl.alt = target.title;
        coverEl.hidden = false;
      } else {
        coverEl.hidden = true;
      }
    }

    if (tagsEl) {
      tagsEl.replaceChildren(
        ...(target.tags || []).map((t) => {
          const chip = document.createElement("span");
          chip.className = "tag-chip";
          chip.textContent = `#${t}`;
          return chip;
        })
      );
    }

    if (bodyEl) {
      bodyEl.innerHTML = renderRichMarkdownHtml(target.body);
      enhanceCodeBlocks();
      await renderMermaidDiagrams();
    }
  }
}

function initGlobalAuthModal() {
  const backdrop = document.getElementById("authModalBackdrop");
  const closeBtn = document.getElementById("authModalCloseBtn");
  const topbarBtn = document.getElementById("topbarAuthButton");
  const topbarLabel = document.getElementById("topbarAuthLabel");
  const errEl = document.getElementById("authModalError");

  const activeBox = document.getElementById("authActiveSessionBox");
  const sessionIcon = document.getElementById("authSessionIcon");
  const sessionName = document.getElementById("authSessionName");
  const sessionMeta = document.getElementById("authSessionMeta");
  const logoutBtn = document.getElementById("authLogoutBtn");
  const goStudioLink = document.getElementById("authGoStudioLink");
  const goSecurityLink = document.getElementById("authGoSecurityLink");

  const tabBtns = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-auth-tab]"));
  const visitorPane = document.getElementById("authVisitorPane") as HTMLFormElement | null;
  const ownerPane = document.getElementById("authOwnerPane");
  const visitorNick = document.getElementById("authVisitorNickname") as HTMLInputElement | null;
  const avatarBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>("[data-auth-avatar-icon]")
  );

  const vaultForm = document.getElementById("authVaultUnlockForm") as HTMLFormElement | null;
  const vaultPassInput = document.getElementById("authVaultPassInput") as HTMLInputElement | null;
  const clearVaultBtn = document.getElementById("authClearVaultBtn");
  const ghForm = document.getElementById("authGithubOwnerForm") as HTMLFormElement | null;
  const ghTokenInput = document.getElementById("authGhTokenInput") as HTMLInputElement | null;
  const newVaultPassInput = document.getElementById("authNewVaultPass") as HTMLInputElement | null;
  const ghSubmitBtn = document.getElementById("authGhSubmitBtn") as HTMLButtonElement | null;
  const localhostBox = document.getElementById("authLocalhostDevBox");
  const localhostBtn = document.getElementById("authLocalhostOwnerBtn");

  let pickedIcon = "💠";
  let pickedBg = "#dff3ff";

  function setError(msg = "") {
    if (!errEl) return;
    errEl.textContent = msg;
    errEl.hidden = !msg;
  }

  function switchAuthTab(tab: "visitor" | "owner") {
    setError("");
    tabBtns.forEach((b) => b.classList.toggle("is-active", b.dataset.authTab === tab));
    if (visitorPane) visitorPane.hidden = tab !== "visitor";
    if (ownerPane) ownerPane.hidden = tab !== "owner";
    if (tab === "owner") {
      if (vaultForm) vaultForm.hidden = !hasEncryptedOwnerVault();
      if (localhostBox) localhostBox.hidden = !isLocalhostEnv();
    }
  }

  function syncTopbarAndModalSession() {
    syncAuthDomAttributes();
    const s = getCurrentSession();
    if (topbarLabel) {
      if (s.role === "owner") {
        topbarLabel.textContent = `👑 ${s.nickname}`;
      } else if (s.role === "visitor") {
        topbarLabel.textContent = `${s.avatarIcon} ${s.nickname}`;
      } else {
        topbarLabel.textContent = "🔐 登录";
      }
    }

    if (activeBox) {
      activeBox.hidden = s.role === "guest";
      if (s.role !== "guest") {
        if (sessionIcon) sessionIcon.textContent = s.avatarIcon;
        if (sessionName) {
          sessionName.textContent = `${s.nickname} (${
            s.role === "owner" ? "站长管理员" : "认证访客通行证"
          })`;
        }
        if (sessionMeta) {
          sessionMeta.textContent = `安全指纹: ${s.fingerprint}`;
        }
      }
    }
  }

  function openAuthModal(preferredTab?: "visitor" | "owner") {
    if (!backdrop) return;
    syncTopbarAndModalSession();
    const cur = getCurrentSession();
    switchAuthTab(preferredTab || (cur.role === "owner" ? "owner" : "visitor"));
    backdrop.hidden = false;
  }

  function closeAuthModal() {
    if (backdrop) backdrop.hidden = true;
    setError("");
  }

  topbarBtn?.addEventListener("click", () => openAuthModal());
  closeBtn?.addEventListener("click", closeAuthModal);
  backdrop?.addEventListener("click", (e) => {
    if (e.target === backdrop) closeAuthModal();
  });
  [goStudioLink, goSecurityLink].forEach((a) => a?.addEventListener("click", closeAuthModal));

  document.addEventListener("click", (e) => {
    const trigger = (e.target as Element | null)?.closest<HTMLElement>("[data-open-auth-modal]");
    if (!trigger) return;
    e.preventDefault();
    const tab = trigger.dataset.openAuthModal === "owner" ? "owner" : "visitor";
    openAuthModal(tab);
  });

  tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      switchAuthTab(btn.dataset.authTab === "owner" ? "owner" : "visitor");
    });
  });

  avatarBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      avatarBtns.forEach((b) => b.classList.remove("is-selected"));
      btn.classList.add("is-selected");
      pickedIcon = btn.dataset.authAvatarIcon || "💠";
      pickedBg = btn.dataset.authAvatarBg || "#dff3ff";
    });
  });

  visitorPane?.addEventListener("submit", async (e) => {
    e.preventDefault();
    setError("");
    try {
      const s = await loginWithVisitorPass(visitorNick?.value || "", pickedIcon, pickedBg);
      syncTopbarAndModalSession();
      closeAuthModal();
      showToast(`✨ 已激活通行证：${s.nickname} (${s.fingerprint})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "通行证签发失败");
    }
  });

  vaultForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    setError("");
    try {
      const pass = vaultPassInput?.value || "";
      const token = await unlockOwnerTokenFromVault(pass);
      await loginWithGithubToken(token);
      if (vaultPassInput) vaultPassInput.value = "";
      syncTopbarAndModalSession();
      closeAuthModal();
      showToast("👑 加密保险箱已解锁，欢迎回来 KuaileBozi 站长！");
    } catch {
      setError("保险箱口令错误或令牌已失效");
    }
  });

  clearVaultBtn?.addEventListener("click", () => {
    clearOwnerVault();
    if (vaultForm) vaultForm.hidden = true;
    showToast("本地加密保险箱已清除");
  });

  ghForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    setError("");
    if (ghSubmitBtn) ghSubmitBtn.disabled = true;
    try {
      const token = ghTokenInput?.value || "";
      const vaultPass = (newVaultPassInput?.value || "").trim();
      const s = await loginWithGithubToken(
        token,
        "KuaiLeBozi/KuaiLeBozi.github.io",
        "KuaiLeBozi",
        vaultPass || undefined
      );
      if (ghTokenInput) ghTokenInput.value = "";
      if (newVaultPassInput) newVaultPassInput.value = "";
      syncTopbarAndModalSession();
      closeAuthModal();
      showToast(
        s.role === "owner"
          ? "👑 GitHub 站长权限验证通过！写博客与安全台已解锁"
          : `✓ 已登录 GitHub 访客身份 @${s.nickname}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "GitHub 身份认证失败");
    } finally {
      if (ghSubmitBtn) ghSubmitBtn.disabled = false;
    }
  });

  localhostBtn?.addEventListener("click", () => {
    setError("");
    try {
      loginLocalhostDevOwner();
      syncTopbarAndModalSession();
      closeAuthModal();
      showToast("👑 已激活本地站长管理权限（发博台与安全台已解锁）！");
    } catch (err) {
      setError(err instanceof Error ? err.message : "无法激活本地管理权限");
    }
  });

  logoutBtn?.addEventListener("click", () => {
    logoutSession();
    syncTopbarAndModalSession();
    closeAuthModal();
    showToast("🔒 已安全退出并锁定当前会话");
  });

  // Auto-refresh owner idle timer on interaction
  document.addEventListener("pointerdown", () => touchSessionActivity(), { passive: true });
  window.addEventListener("kb:auth-changed", syncTopbarAndModalSession);
  syncTopbarAndModalSession();
}

function initCopyChannels() {
  const buttons = document.querySelectorAll<HTMLButtonElement>("#blogShell [data-copy-value]");
  buttons.forEach((btn) => {
    btn.addEventListener("click", async () => {
      const value = btn.dataset.copyValue || "";
      const label = btn.dataset.copyLabel || "内容";
      if (!value) return;
      try {
        await navigator.clipboard.writeText(value);
        showToast(`已复制 ${label}：${value}`);
      } catch {
        showToast(`${label}：${value}`);
      }
    });
  });
}

function initArticleReactions() {
  const root = document.querySelector<HTMLElement>("#blogShell [data-reactions-root]");
  if (!root || root.dataset.bound === "1") return;
  root.dataset.bound = "1";

  const slug =
    root.dataset.reactionSlug === "local-post"
      ? `local:${new URLSearchParams(window.location.search).get("slug") || "default"}`
      : root.dataset.reactionSlug || window.location.pathname;

  const STORAGE_KEY = "kb_article_reacts_v1";
  let store: Record<string, Record<string, boolean>> = {};
  try {
    store = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
  } catch {
    store = {};
  }
  const pageState = store[slug] || {};

  root.querySelectorAll<HTMLButtonElement>("[data-react-key]").forEach((btn) => {
    const key = btn.dataset.reactKey || "";
    const countEl = btn.querySelector<HTMLElement>("[data-react-count]");
    const baseCount = Number(countEl?.textContent || 0);

    const syncBtn = () => {
      const active = Boolean(pageState[key]);
      btn.classList.toggle("is-reacted", active);
      if (countEl) countEl.textContent = String(baseCount + (active ? 1 : 0));
    };
    syncBtn();

    btn.addEventListener("click", () => {
      pageState[key] = !pageState[key];
      store[slug] = pageState;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
      } catch {
        // ignore
      }
      syncBtn();
      if (pageState[key]) {
        playSchaleTapChime();
        const rect = btn.getBoundingClientRect();
        window.dispatchEvent(
          new CustomEvent("kb:halo-burst", {
            detail: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, kind: "normal" },
          })
        );
      }
    });
  });
}

function updateReadingProgressBar() {
  const bar = document.getElementById("readingProgressBar");
  if (!bar) return;
  const article = document.querySelector<HTMLElement>("#blogShell .prose-surface");
  if (!article) {
    bar.classList.remove("is-active");
    bar.style.width = "0%";
    return;
  }
  bar.classList.add("is-active");
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const pct = Math.min(100, Math.max(0, (window.scrollY / maxScroll) * 100));
  bar.style.width = `${pct.toFixed(1)}%`;
}

function initGlobalLightbox() {
  const box = document.getElementById("baLightbox");
  const imgEl = document.getElementById("baLightboxImg") as HTMLImageElement | null;
  const capEl = document.getElementById("baLightboxCap");
  const closeBtn = document.getElementById("baLightboxClose");
  if (!box || !imgEl) return;

  const close = () => {
    box.hidden = true;
    imgEl.src = "";
  };

  closeBtn?.addEventListener("click", close);
  box.addEventListener("click", (e) => {
    if (e.target === box) close();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !box.hidden) close();
  });

  document.addEventListener("click", (e) => {
    const target = e.target as Element | null;
    if (!target || target.tagName !== "IMG") return;
    if (!target.closest(".prose-content, .article-cover-banner, .moment-gallery")) return;
    const clickedImg = target as HTMLImageElement;
    if (!clickedImg.src) return;
    imgEl.src = clickedImg.src;
    imgEl.alt = clickedImg.alt || "";
    const figCap = clickedImg.closest("figure")?.querySelector("figcaption")?.textContent?.trim();
    if (capEl) capEl.textContent = figCap || clickedImg.alt || "";
    box.hidden = false;
    playSchaleTapChime();
  });
}

const loadedFontPacks = new Set<string>();
function injectAsyncStylesheet(id: string, href: string, noReferrer = false) {
  if (loadedFontPacks.has(id)) return;
  loadedFontPacks.add(id);
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  if (noReferrer) link.referrerPolicy = "no-referrer";
  document.head.appendChild(link);
}

/**
 * Lazily injects heavy authoring / reading webfont stylesheets ONLY when actually used
 * (never blocks initial landing FCP or DOMContentLoaded!).
 */
function ensureRichBlogFontsLoaded() {
  const isStudioOrLogo = Boolean(
    document.querySelector("#blogShell [data-studio-root], #blogShell [data-logo-tool-root]")
  );
  const needsWenkai =
    isStudioOrLogo ||
    document.body.dataset.fontMode === "reading" ||
    Boolean(document.querySelector("#blogShell .prose-surface.bf-wenkai, #blogShell .prose-surface .bf-wenkai"));
  const needsSmiley =
    isStudioOrLogo ||
    Boolean(document.querySelector("#blogShell .prose-surface.bf-smiley, #blogShell .prose-surface .bf-smiley"));
  const needsGoogleSuite =
    isStudioOrLogo ||
    Boolean(
      document.querySelector(
        "#blogShell .prose-surface.bf-kuaile, #blogShell .prose-surface.bf-serif, #blogShell .prose-surface.bf-brush, #blogShell .prose-surface .bf-kuaile, #blogShell .prose-surface .bf-serif, #blogShell .prose-surface .bf-brush"
      )
    );

  if (needsWenkai) {
    injectAsyncStylesheet(
      "wenkai",
      "https://cdn.jsdelivr.net/npm/lxgw-wenkai-screen-webfont@1.7.0/style.css"
    );
  }
  if (needsSmiley) {
    injectAsyncStylesheet(
      "smiley",
      "https://cdn.jsdelivr.net/npm/font-smiley-sans@1.0.0/style.min.css"
    );
  }
  if (needsGoogleSuite) {
    injectAsyncStylesheet(
      "google-suite",
      "https://fonts.googleapis.com/css2?family=Ma+Shan+Zheng&family=Noto+Serif+SC:wght@500;700&family=Nunito:wght@500;700;800&family=ZCOOL+KuaiLe&family=ZCOOL+XiaoWei&display=swap"
    );
  }
}

function onPageHydrate() {
  syncActiveNav();
  ensureRichBlogFontsLoaded();
  enhanceCodeBlocks();
  renderMermaidDiagrams();
  initTocScrollSpy();
  initArchiveSearchAndFilter();
  initMomoTalkComments(showToast);
  initHomeFortuneWidget();
  initArticleReactions();
  updateReadingProgressBar();
  hydrateInstantPostsAndLocalReader();

  const homeCmdkTile = document.getElementById("homeOpenCmdkTile");
  if (homeCmdkTile && homeCmdkTile.dataset.bound !== "1") {
    homeCmdkTile.dataset.bound = "1";
    homeCmdkTile.addEventListener("click", () => {
      document.getElementById("cmdkOpenButton")?.click();
    });
  }

  if (document.querySelector("#blogShell [data-studio-root]")) {
    import("./studio-client").then((m) => m.initBlogStudio(showToast, renderMermaidDiagrams));
  }
  if (document.querySelector("#blogShell [data-gacha-root]")) {
    import("./gacha-client").then((m) => m.initGachaSimulator(showToast));
  }
  if (document.querySelector("#blogShell [data-security-console-root]")) {
    import("./security-console").then((m) => m.initSecurityConsole(showToast));
  }
  if (document.querySelector("#blogShell [data-logo-tool-root]")) {
    import("./ba-logo-tool").then((m) => m.initBaLogoTool(showToast));
  }
  if (document.querySelector("#blogShell [data-moments-root]")) {
    import("./moments-client").then((m) => m.initMomentsFeed(showToast));
  }
  if (document.querySelector("#blogShell [data-focus-root]")) {
    import("./focus-client").then((m) => m.initFocusStudyRoom(showToast));
  }
  if (document.querySelector("#blogShell [data-arcade-root]")) {
    import("./arcade-client").then((m) => m.initKivotosArcade(showToast));
  }
  if (document.querySelector("#blogShell [data-momotalk-studio-root]")) {
    import("./momotalk-studio").then((m) => m.initMomoTalkStudio(showToast));
  }
  if (document.querySelector("#blogShell [data-terminal-root]")) {
    import("./terminal-client").then((m) => m.initShittimTerminal(showToast));
  }
  if (document.querySelector("#blogShell [data-playground-root]")) {
    import("./playground-toys").then((m) => m.initPlaygroundHub(showToast));
  }
  initCopyChannels();
}

function bootPersistentShell() {
  if (window.__KB_SHELL_BOOTED__) return;
  window.__KB_SHELL_BOOTED__ = true;

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => regs.forEach((r) => r.unregister()))
      .catch(() => {});
  }
  if ("caches" in window) {
    caches
      .keys()
      .then((keys) => keys.filter((k) => k.includes("kuailebozi")).forEach((k) => caches.delete(k)))
      .catch(() => {});
  }

  // 1. Custom in-place swapper: keeps document.body, <iframe id="liveBackground"> & <audio> untouched!
  document.addEventListener("astro:before-swap", (rawEvent) => {
    const event = rawEvent as Event & {
      newDocument: Document;
      to?: URL;
      swap: () => void;
    };
    const currentShell = document.getElementById("blogShell");
    const incomingShell = event.newDocument?.getElementById("blogShell");
    if (!currentShell || !incomingShell) return;

    event.swap = () => {
      document.title = event.newDocument.title;
      syncHeadMetadata(document.head, event.newDocument.head);
      document.body.classList.add("has-entered");
      document.body.classList.remove("is-peek-mode");
      document.getElementById("peekModeButton")?.setAttribute("aria-pressed", "false");

      currentShell.replaceWith(incomingShell);

      const targetHash = event.to?.hash;
      if (targetHash && targetHash.length > 1) {
        const anchor = document.getElementById(decodeURIComponent(targetHash.slice(1)));
        if (anchor) {
          anchor.scrollIntoView({ behavior: "smooth" });
          return;
        }
      }
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    };
  });

  document.addEventListener("astro:page-load", onPageHydrate);
  initGlobalAuthModal();
  initGlobalLightbox();
  bootHaloClickVfx();
  bootSiteEasterEggs(showToast);
  window.addEventListener("scroll", updateReadingProgressBar, { passive: true });

  // 2. Shell DOM references
  const liveBackground = document.getElementById("liveBackground") as HTMLIFrameElement | null;
  const siteVoice = document.getElementById("siteVoice") as HTMLAudioElement | null;
  const enterButton = document.getElementById("enterButton") as HTMLButtonElement | null;
  const enterButtonStatus = document.getElementById("enterButtonStatus");
  const skipGateButton = document.getElementById("skipGateButton") as HTMLButtonElement | null;
  const bgmPromptPill = document.getElementById("bgmPromptPill") as HTMLButtonElement | null;
  const themeModeButton = document.getElementById("themeModeButton") as HTMLButtonElement | null;
  const themeModeLabel = document.getElementById("themeModeLabel");
  const themeRevealOverlay = document.getElementById("themeRevealOverlay");
  const glassModeButton = document.getElementById("glassModeButton") as HTMLButtonElement | null;
  const glassModeLabel = document.getElementById("glassModeLabel");
  const fontModeButton = document.getElementById("fontModeButton") as HTMLButtonElement | null;
  const fontModeLabel = document.getElementById("fontModeLabel");
  const peekModeButton = document.getElementById("peekModeButton") as HTMLButtonElement | null;
  const peekRestoreButton = document.getElementById("peekRestoreButton") as HTMLButtonElement | null;
  const bgQualityButton = document.getElementById("bgQualityButton") as HTMLButtonElement | null;
  const bgQualityLabel = document.getElementById("bgQualityLabel");
  const liveDialog = document.getElementById("liveDialog");
  const customCursor = document.getElementById("customCursor");

  const fixedPlayer = document.getElementById("fixedPlayer");
  const playerResize = document.getElementById("playerResize") as HTMLButtonElement | null;
  const musicToggle = document.getElementById("musicToggle") as HTMLButtonElement | null;
  const musicTitle = document.getElementById("musicTitle");
  const musicPrev = document.getElementById("musicPrev") as HTMLButtonElement | null;
  const musicNext = document.getElementById("musicNext") as HTMLButtonElement | null;
  const musicSelect = document.getElementById("musicSelect") as HTMLSelectElement | null;
  const musicModeBtn = document.getElementById("musicModeBtn") as HTMLButtonElement | null;
  const musicProgressSlider = document.getElementById("musicProgressSlider") as HTMLInputElement | null;
  const musicCurrentTime = document.getElementById("musicCurrentTime");
  const musicDurationTime = document.getElementById("musicDurationTime");
  const musicVolumeDown = document.getElementById("musicVolumeDown") as HTMLButtonElement | null;
  const musicVolumeUp = document.getElementById("musicVolumeUp") as HTMLButtonElement | null;
  const musicVolumeSlider = document.getElementById("musicVolumeSlider") as HTMLInputElement | null;
  const musicVolumeLabel = document.getElementById("musicVolumeLabel");
  const musicVisualizer = document.getElementById("musicVisualizer") as HTMLCanvasElement | null;
  const siteMusic = document.getElementById("siteMusic") as HTMLAudioElement | null;

  const tracks: MusicTrack[] = siteMusic?.dataset.tracks
    ? JSON.parse(siteMusic.dataset.tracks)
    : [];

  let musicIndex = 0;
  let musicReady = false;
  let musicPlaying = false;
  let musicPlayMode: "order" | "single" | "shuffle" = "order";
  let seekingProgress = false;
  let playerCompact = true;
  let bgQuality = "2k";
  let fontMode: "cute" | "reading" = "cute";
  let themeMode: "arona" | "plana" = "arona";
  let glassMode: "balanced" | "airy" | "solid" = "balanced";
  let layoutMode: "centered" | "left-peek" = "centered";

  fixedPlayer?.classList.toggle("is-compact", playerCompact);
  playerResize?.setAttribute("aria-pressed", String(playerCompact));
  playerResize?.setAttribute("aria-label", playerCompact ? "展开播放器" : "收起播放器");

  try {
    // Always start in 2k on a fresh visit; remove any legacy persisted 8k flag
    localStorage.removeItem("kb_bg_quality");
    const storedFont = localStorage.getItem("kb_font_mode");
    if (storedFont === "reading" || storedFont === "cute") fontMode = storedFont;
    const storedTheme = localStorage.getItem("kb_theme");
    if (storedTheme === "plana" || storedTheme === "arona") themeMode = storedTheme;
    const storedGlass = localStorage.getItem("kb_glass_mode");
    if (storedGlass === "airy" || storedGlass === "balanced" || storedGlass === "solid") {
      glassMode = storedGlass;
    }
    const storedLayout = localStorage.getItem("kb_layout_mode");
    if (storedLayout === "left-peek" || storedLayout === "centered") {
      layoutMode = storedLayout;
    }
  } catch {
    // ignore
  }

  function syncThemeUI() {
    document.body.dataset.theme = themeMode;
    if (themeModeLabel) {
      themeModeLabel.textContent = themeMode === "plana" ? "🌙 普拉娜" : "☀️ 阿罗娜";
    }
    themeModeButton?.setAttribute("aria-pressed", String(themeMode === "plana"));
  }

  function toggleThemeMode(originEl?: HTMLElement | null) {
    themeMode = themeMode === "arona" ? "plana" : "arona";
    try {
      localStorage.setItem("kb_theme", themeMode);
    } catch {
      // ignore
    }

    if (themeRevealOverlay) {
      const rect = (originEl || themeModeButton)?.getBoundingClientRect();
      const rx = rect ? `${Math.round(rect.left + rect.width / 2)}px` : "85%";
      const ry = rect ? `${Math.round(rect.top + rect.height / 2)}px` : "36px";
      themeRevealOverlay.style.setProperty("--reveal-x", rx);
      themeRevealOverlay.style.setProperty("--reveal-y", ry);
      themeRevealOverlay.dataset.targetTheme = themeMode;
      themeRevealOverlay.classList.remove("is-animating");
      void themeRevealOverlay.offsetWidth;
      themeRevealOverlay.classList.add("is-animating");
    }

    syncThemeUI();
    playSchaleTapChime();
    showToast(
      themeMode === "plana"
        ? "🌙 已切换至「普拉娜 · 夜」深空暗夜护眼模式"
        : "☀️ 已切换至「阿罗娜 · 昼」清透沙勒晴空模式"
    );
  }

  function syncGlassUI() {
    document.body.dataset.glass = glassMode;
    if (glassModeLabel) {
      glassModeLabel.textContent =
        glassMode === "airy" ? "通透" : glassMode === "solid" ? "专注" : "均衡";
    }
  }

  function cycleGlassMode() {
    glassMode = glassMode === "balanced" ? "airy" : glassMode === "airy" ? "solid" : "balanced";
    try {
      localStorage.setItem("kb_glass_mode", glassMode);
    } catch {
      // ignore
    }
    syncGlassUI();
    playSchaleTapChime();
    showToast(
      glassMode === "airy"
        ? "🪟 玻璃通透度：极简通透（让背景圣娅清晰透出）"
        : glassMode === "solid"
          ? "🪟 玻璃通透度：专注高对比阅读模式"
          : "🪟 玻璃通透度：均衡毛玻璃默认模式"
    );
  }

  function syncQualityUI() {
    if (bgQualityLabel) bgQualityLabel.textContent = bgQuality.toUpperCase();
    bgQualityButton?.setAttribute("aria-pressed", String(bgQuality === "8k"));
  }

  function syncFontUI() {
    document.body.dataset.fontMode = fontMode;
    if (fontModeLabel) {
      fontModeLabel.textContent = fontMode === "cute" ? "圆萌字" : "文楷字";
    }
    fontModeButton?.setAttribute("aria-pressed", String(fontMode === "reading"));
    if (fontMode === "reading") {
      ensureRichBlogFontsLoaded();
    }
  }

  function syncLayoutUI() {
    document.body.dataset.layout = layoutMode;
  }

  function toggleLayoutMode() {
    layoutMode = layoutMode === "centered" ? "left-peek" : "centered";
    try {
      localStorage.setItem("kb_layout_mode", layoutMode);
    } catch {
      // ignore
    }
    syncLayoutUI();
    playSchaleTapChime();
    showToast(
      layoutMode === "centered"
        ? "📐 已切换为「经典居中大视野」布局"
        : "📐 已切换为「左置赏景」布局（右侧留出更多空间欣赏圣娅）"
    );
  }

  syncThemeUI();
  syncGlassUI();
  syncQualityUI();
  syncFontUI();
  syncLayoutUI();

  themeModeButton?.addEventListener("click", () => toggleThemeMode(themeModeButton));
  glassModeButton?.addEventListener("click", cycleGlassMode);

  fontModeButton?.addEventListener("click", () => {
    fontMode = fontMode === "cute" ? "reading" : "cute";
    try {
      localStorage.setItem("kb_font_mode", fontMode);
    } catch {
      // ignore
    }
    syncFontUI();
    showToast(
      fontMode === "cute"
        ? "已切换为「圆萌大圆体」（蔚蓝档案可爱圆润风格）"
        : "已切换为「霞鹜文楷」（温润长文阅读风格）"
    );
  });

  if (document.body.dataset.deeplinkEntry === "1" && bgmPromptPill) {
    bgmPromptPill.hidden = false;
  }

  function clamp(val: number, min: number, max: number) {
    return Math.min(max, Math.max(min, val));
  }

  // 3. Music Player Logic & Real-Time Audio Spectrum Visualizer
  let analyserNode: AnalyserNode | null = null;
  let analyserBins: Uint8Array<ArrayBuffer> | null = null;
  let vizRafId = 0;

  function ensureAudioAnalyser() {
    if (analyserNode || !siteMusic) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!window.__KB_AUDIO_CTX__) window.__KB_AUDIO_CTX__ = new AudioCtx();
      const ctx = window.__KB_AUDIO_CTX__;
      const source = ctx.createMediaElementSource(siteMusic);
      analyserNode = ctx.createAnalyser();
      analyserNode.fftSize = 64;
      source.connect(analyserNode);
      analyserNode.connect(ctx.destination);
      analyserBins = new Uint8Array(new ArrayBuffer(analyserNode.frequencyBinCount));
    } catch {
      analyserNode = null;
    }
  }

  function drawVisualizerFrame() {
    if (!musicVisualizer) return;
    const ctx = musicVisualizer.getContext("2d");
    if (!ctx) return;

    const W = musicVisualizer.width;
    const H = musicVisualizer.height;
    ctx.clearRect(0, 0, W, H);

    const bars = 24;
    const gap = 3;
    const barW = (W - gap * (bars - 1)) / bars;
    const now = performance.now() / 1000;

    if (analyserNode && analyserBins && musicPlaying) {
      analyserNode.getByteFrequencyData(analyserBins);
    }

    for (let i = 0; i < bars; i += 1) {
      let norm = 0.08;
      if (musicPlaying) {
        if (analyserNode && analyserBins) {
          norm = Math.max(0.12, (analyserBins[i % analyserBins.length] || 0) / 255);
        } else {
          norm = 0.25 + 0.55 * Math.abs(Math.sin(now * 4.2 + i * 0.55));
        }
      }
      const h = Math.max(3, Math.round(norm * (H - 4)));
      const x = i * (barW + gap);
      const y = H - h;
      const g = ctx.createLinearGradient(0, y, 0, H);
      g.addColorStop(0, "#ff7eb3");
      g.addColorStop(1, "#38bdf8");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(x, y, barW, h, 2);
      ctx.fill();
    }

    if (musicPlaying && !playerCompact) {
      vizRafId = window.requestAnimationFrame(drawVisualizerFrame);
    } else {
      vizRafId = 0;
    }
  }

  function updateMusicState(playing: boolean) {
    musicPlaying = playing;
    fixedPlayer?.classList.toggle("is-playing", playing);
    musicToggle?.setAttribute("aria-label", playing ? "暂停音乐" : "播放音乐");
    if (playing && bgmPromptPill) {
      bgmPromptPill.hidden = true;
    }
    if (playing && !playerCompact && !vizRafId) {
      drawVisualizerFrame();
    } else if (!playing) {
      drawVisualizerFrame();
    }
  }

  function setMusicVolume(vol: number) {
    if (!siteMusic) return;
    siteMusic.volume = clamp(vol, 0, 1);
    const pct = Math.round(siteMusic.volume * 100);
    if (musicVolumeLabel) {
      musicVolumeLabel.textContent = `${pct}%`;
    }
    if (musicVolumeSlider) {
      musicVolumeSlider.value = String(pct);
    }
  }

  function setMusicTrack(index: number) {
    if (!siteMusic || !tracks[index]) return;
    const shouldResume = musicReady && !siteMusic.paused;
    musicIndex = index;
    siteMusic.src = tracks[index].src;
    if (musicTitle) musicTitle.textContent = tracks[index].title;
    if (musicSelect) musicSelect.value = String(index);
    if (shouldResume) {
      playMusic();
    }
  }

  function playMusic() {
    if (!siteMusic || tracks.length === 0) return;
    ensureAudioAnalyser();
    if (window.__KB_AUDIO_CTX__?.state === "suspended") {
      window.__KB_AUDIO_CTX__.resume().catch(() => {});
    }
    if (!musicReady) {
      setMusicTrack(musicIndex);
      setMusicVolume(0.38);
      musicReady = true;
    }
    siteMusic
      .play()
      .then(() => updateMusicState(true))
      .catch(() => updateMusicState(false));
  }

  function pauseMusic() {
    siteMusic?.pause();
    updateMusicState(false);
  }

  function toggleMusic() {
    if (!siteMusic || siteMusic.paused) {
      playMusic();
    } else {
      pauseMusic();
    }
  }

  // 4. Entry Gate & Peek Mode
  function markEntered(withAudio: boolean) {
    document.body.classList.add("has-entered");
    try {
      sessionStorage.setItem("kb_entered", "1");
    } catch {
      // ignore
    }
    if (withAudio) {
      playSchaleTapChime();
      playMusic();
    } else if (bgmPromptPill && !musicPlaying) {
      bgmPromptPill.hidden = false;
    }
  }

  const liveBgStatusHint = document.getElementById("liveBgStatusHint");

  function loadRoundUiFontAsync() {
    injectAsyncStylesheet(
      "zeoseven-round",
      "https://fontsapi.zeoseven.com/3/main/result.css",
      true
    );
  }

  function unlockEnterButton() {
    document.body.classList.add("is-live-ready");
    if (enterButton) {
      enterButton.disabled = false;
      enterButton.classList.add("is-ready");
    }
    if (enterButtonStatus) enterButtonStatus.textContent = "进入基沃托斯";
    if (liveBgStatusHint) liveBgStatusHint.textContent = "🏖️ 圣娅记忆大厅已就绪 ♪";
    // Start loading the 28-chunk decorative rounded webfont only AFTER Spine2D finishes
    loadRoundUiFontAsync();
  }

  // Fallback: load rounded UI webfont after 1.8s even if background is still streaming
  window.setTimeout(loadRoundUiFontAsync, 1800);

  // Handle ultra-fast cached iframe finishing before deferred shell script attaches message listener
  try {
    const ld = liveBackground?.contentDocument;
    if (ld && !ld.getElementById("loading") && ld.querySelector("canvas")) {
      unlockEnterButton();
    }
  } catch {
    // ignore
  }

  window.setTimeout(() => {
    document.body.classList.add("is-live-ready");
  }, 4500);

  enterButton?.addEventListener("click", () => markEntered(true));
  skipGateButton?.addEventListener("click", () => markEntered(false));
  bgmPromptPill?.addEventListener("click", () => {
    bgmPromptPill.hidden = true;
    markEntered(true);
  });

  function setPeekMode(active: boolean) {
    document.body.classList.toggle("is-peek-mode", active);
    peekModeButton?.setAttribute("aria-pressed", String(active));
    if (active) {
      showToast("已进入赏景互动模式：点击圣娅或摸头可触发语音台词 ♪");
    }
  }

  peekModeButton?.addEventListener("click", () => {
    setPeekMode(!document.body.classList.contains("is-peek-mode"));
  });
  peekRestoreButton?.addEventListener("click", () => setPeekMode(false));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && document.body.classList.contains("is-peek-mode")) {
      setPeekMode(false);
    }
  });

  bgQualityButton?.addEventListener("click", () => {
    bgQuality = bgQuality === "2k" ? "8k" : "2k";
    syncQualityUI();
    if (liveBackground?.dataset.src) {
      document.body.classList.remove("is-live-ready");
      liveBackground.src = `${liveBackground.dataset.src}?quality=${bgQuality}&v=2026.12.5`;
      showToast(
        bgQuality === "8k"
          ? "正在切换至 8K 超清原画（仅本次浏览生效，下次打开默认 2K）..."
          : "已切换至 2K 流畅动态背景"
      );
    }
  });

  // 5. Draggable & Compactable Player Events
  let dragging = false;
  let moved = false;
  let dragPid: number | null = null;
  let offsetX = 0;
  let offsetY = 0;

  fixedPlayer?.addEventListener("pointerdown", (e) => {
    const target = e.target as Element | null;
    if (target?.closest(".player-resize, .music-toggle, .music-control, .music-select, .music-volume-slider, .music-progress-slider")) return;
    const rect = fixedPlayer.getBoundingClientRect();
    dragging = true;
    moved = false;
    dragPid = e.pointerId;
    offsetX = e.clientX - rect.left;
    offsetY = e.clientY - rect.top;
    fixedPlayer.classList.add("is-dragging");
    fixedPlayer.setPointerCapture?.(e.pointerId);
    e.preventDefault();
  });

  document.addEventListener(
    "pointermove",
    (e) => {
      if (customCursor && !window.matchMedia("(pointer: coarse)").matches) {
        customCursor.style.setProperty("--cursor-x", `${e.clientX}px`);
        customCursor.style.setProperty("--cursor-y", `${e.clientY}px`);
        customCursor.classList.add("is-visible");
      }

      if (!dragging || e.pointerId !== dragPid || !fixedPlayer) return;
      const rect = fixedPlayer.getBoundingClientRect();
      const gap = 10;
      const left = clamp(e.clientX - offsetX, gap, window.innerWidth - rect.width - gap);
      const top = clamp(e.clientY - offsetY, gap, window.innerHeight - rect.height - gap);
      fixedPlayer.style.left = `${left}px`;
      fixedPlayer.style.top = `${top}px`;
      fixedPlayer.style.right = "auto";
      fixedPlayer.style.bottom = "auto";
      moved = true;
      e.preventDefault();
    },
    true
  );

  function endDrag(e: PointerEvent) {
    if (!dragging || e.pointerId !== dragPid || !fixedPlayer) return;
    dragging = false;
    dragPid = null;
    fixedPlayer.classList.remove("is-dragging");
    fixedPlayer.releasePointerCapture?.(e.pointerId);
  }

  document.addEventListener("pointerup", endDrag, true);
  document.addEventListener("pointercancel", endDrag, true);

  window.addEventListener("resize", () => {
    if (!fixedPlayer) return;
    fixedPlayer.style.left = "";
    fixedPlayer.style.top = "";
    fixedPlayer.style.right = "";
    fixedPlayer.style.bottom = "";
  });

  playerResize?.addEventListener("click", () => {
    playerCompact = !playerCompact;
    fixedPlayer?.classList.toggle("is-compact", playerCompact);
    playerResize.setAttribute("aria-pressed", String(playerCompact));
    playerResize.setAttribute("aria-label", playerCompact ? "展开播放器" : "收起播放器");
    if (!playerCompact) {
      drawVisualizerFrame();
    }
  });

  musicVolumeSlider?.addEventListener("input", () => {
    if (!siteMusic) return;
    setMusicVolume(Number(musicVolumeSlider.value) / 100);
  });

  drawVisualizerFrame();

  function formatAudioTime(sec: number): string {
    if (!Number.isFinite(sec) || sec < 0) return "00:00";
    const s = Math.floor(sec);
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  }

  function syncPlayModeUI() {
    if (!musicModeBtn) return;
    if (musicPlayMode === "single") {
      musicModeBtn.textContent = "🔂";
      musicModeBtn.setAttribute("aria-label", "播放模式：单曲循环");
    } else if (musicPlayMode === "shuffle") {
      musicModeBtn.textContent = "🔀";
      musicModeBtn.setAttribute("aria-label", "播放模式：随机播放");
    } else {
      musicModeBtn.textContent = "🔁";
      musicModeBtn.setAttribute("aria-label", "播放模式：列表循环");
    }
  }
  syncPlayModeUI();

  musicModeBtn?.addEventListener("click", () => {
    musicPlayMode =
      musicPlayMode === "order" ? "single" : musicPlayMode === "single" ? "shuffle" : "order";
    syncPlayModeUI();
    showToast(
      musicPlayMode === "single"
        ? "🔂 播放器模式：单曲循环"
        : musicPlayMode === "shuffle"
          ? "🔀 播放器模式：随机播放"
          : "🔁 播放器模式：列表循环"
    );
  });

  musicProgressSlider?.addEventListener("pointerdown", () => {
    seekingProgress = true;
  });
  musicProgressSlider?.addEventListener("input", () => {
    if (!siteMusic || !Number.isFinite(siteMusic.duration) || siteMusic.duration <= 0) return;
    const pct = Number(musicProgressSlider.value) / 1000;
    if (musicCurrentTime) musicCurrentTime.textContent = formatAudioTime(pct * siteMusic.duration);
  });
  musicProgressSlider?.addEventListener("change", () => {
    seekingProgress = false;
    if (!siteMusic || !Number.isFinite(siteMusic.duration) || siteMusic.duration <= 0) return;
    siteMusic.currentTime = (Number(musicProgressSlider.value) / 1000) * siteMusic.duration;
  });

  siteMusic?.addEventListener("loadedmetadata", () => {
    if (musicDurationTime && siteMusic) {
      musicDurationTime.textContent = formatAudioTime(siteMusic.duration);
    }
  });
  siteMusic?.addEventListener("timeupdate", () => {
    if (!siteMusic || seekingProgress) return;
    if (musicCurrentTime) musicCurrentTime.textContent = formatAudioTime(siteMusic.currentTime);
    if (Number.isFinite(siteMusic.duration) && siteMusic.duration > 0) {
      if (musicDurationTime) musicDurationTime.textContent = formatAudioTime(siteMusic.duration);
      if (musicProgressSlider) {
        musicProgressSlider.value = String(Math.round((siteMusic.currentTime / siteMusic.duration) * 1000));
      }
    }
  });

  // Initialize Ctrl+K Shittim Chest Command Palette with zero-reload SPA navigation
  initCommandPalette({
    toggleTheme: (el) => toggleThemeMode(el),
    cycleGlass: cycleGlassMode,
    toggleLayout: toggleLayoutMode,
    toggleVfx: () => {
      const next = !isVfxEnabled();
      setVfxEnabled(next);
      showToast(next ? "✨ 已开启全站蔚蓝光环点击粒子特效" : "已关闭全站点击光环粒子特效");
    },
    togglePeek: () => setPeekMode(!document.body.classList.contains("is-peek-mode")),
    toggleMusic,
    nextTrack: () => {
      if (!tracks.length) return;
      setMusicTrack((musicIndex + 1) % tracks.length);
      playMusic();
    },
    toggleQuality: () => bgQualityButton?.click(),
    navigate: (href: string) => {
      const a = document.createElement("a");
      a.href = href;
      a.style.display = "none";
      document.body.appendChild(a);
      a.click();
      a.remove();
    },
  });

  musicToggle?.addEventListener("click", () => {
    if (moved) {
      moved = false;
      return;
    }
    toggleMusic();
  });

  musicPrev?.addEventListener("click", () => {
    if (!tracks.length) return;
    const prev = (musicIndex - 1 + tracks.length) % tracks.length;
    setMusicTrack(prev);
    if (musicPlaying) playMusic();
  });

  musicNext?.addEventListener("click", () => {
    if (!tracks.length) return;
    const next = (musicIndex + 1) % tracks.length;
    setMusicTrack(next);
    playMusic();
  });

  musicSelect?.addEventListener("change", () => {
    const idx = Number(musicSelect.value);
    if (Number.isInteger(idx) && tracks[idx]) {
      setMusicTrack(idx);
      playMusic();
    }
  });

  musicVolumeDown?.addEventListener("click", () => {
    if (siteMusic) setMusicVolume(siteMusic.volume - 0.08);
  });
  musicVolumeUp?.addEventListener("click", () => {
    if (siteMusic) setMusicVolume(siteMusic.volume + 0.08);
  });

  siteMusic?.addEventListener("ended", () => {
    if (!tracks.length) return;
    if (musicPlayMode === "single") {
      siteMusic.currentTime = 0;
      playMusic();
      return;
    }
    if (musicPlayMode === "shuffle" && tracks.length > 1) {
      let pick = musicIndex;
      while (pick === musicIndex) {
        pick = Math.floor(Math.random() * tracks.length);
      }
      setMusicTrack(pick);
      playMusic();
      return;
    }
    setMusicTrack((musicIndex + 1) % tracks.length);
    playMusic();
  });
  siteMusic?.addEventListener("play", () => updateMusicState(true));
  siteMusic?.addEventListener("pause", () => updateMusicState(false));

  // 6. Spine2D Pointer Forwarding (Head-Patting, Body Touch & Eye-Tracking)
  function shouldForwardPointer(event: Event): boolean {
    if (!document.body.classList.contains("has-entered")) {
      return false;
    }
    if (document.body.classList.contains("is-peek-mode")) {
      const t = event.target instanceof Element ? event.target : null;
      return !t?.closest(".fixed-player, .peek-restore-pill");
    }
    if (event.type === "pointermove") return true;

    if (!(event.target instanceof Element)) return true;
    const blocked = event.target.closest(
      "a, button, input, select, textarea, label, details, pre, code, table, .topbar, .glass-card, .post-card, .prose-surface, .toc-card, .fixed-player, .site-footer, .bgm-prompt-pill, .momotalk-box, .auth-modal-backdrop, .cmdk-backdrop, .ba-lightbox, .bento-tile, .moment-card"
    );
    return !blocked;
  }

  function forwardPointerToSpine(event: PointerEvent) {
    if (!liveBackground || !shouldForwardPointer(event)) return;
    const liveDoc = liveBackground.contentDocument;
    const target = liveDoc?.elementFromPoint(event.clientX, event.clientY);
    if (!target) return;

    if (event.type === "pointerdown") {
      playSchaleTapChime();
    }

    const Ctor =
      (liveBackground.contentWindow as (Window & typeof globalThis) | null)?.PointerEvent ||
      window.PointerEvent;
    const init: PointerEventInit = {
      bubbles: true,
      cancelable: true,
      composed: true,
      clientX: event.clientX,
      clientY: event.clientY,
      screenX: event.screenX,
      screenY: event.screenY,
      button: event.button || 0,
      buttons: event.buttons || 0,
      pointerId: event.pointerId || 1,
      pointerType: event.pointerType || "mouse",
      isPrimary: event.isPrimary ?? true,
      width: event.width || 1,
      height: event.height || 1,
      pressure: event.pressure ?? 0.5,
    };

    target.dispatchEvent(new Ctor(event.type, init));
    if (event.type === "pointerup") {
      target.dispatchEvent(
        new MouseEvent("click", {
          bubbles: true,
          cancelable: true,
          clientX: event.clientX,
          clientY: event.clientY,
          buttons: 0,
        })
      );
    }
  }

  document.addEventListener("pointerdown", forwardPointerToSpine, true);
  document.addEventListener("pointermove", forwardPointerToSpine, true);
  document.addEventListener("pointerup", forwardPointerToSpine, true);

  // 7. Memorial Lobby postMessage Bridge (Ready, Voice WAV Playback & Subtitles)
  window.addEventListener("message", (event) => {
    if (event.origin !== window.location.origin) return;
    if (event.data?.source === "kuailebozi-live-branch") {
      window.__LIVE_BG_BRANCH__ = event.data;
      return;
    }
    if (event.data?.source === "kuailebozi-live-ready") {
      unlockEnterButton();
      return;
    }
    if (event.data?.source === "kuailebozi-live-voice" && siteVoice) {
      const voiceUrl = String(event.data.url || "").trim();
      if (voiceUrl) {
        siteVoice.src = voiceUrl;
        siteVoice.volume = clamp(Number(event.data.volume) || 0.88, 0, 1);
        siteVoice.currentTime = 0;
        siteVoice.play().catch(() => {});
        recordHeadpatInteraction();
      }
      return;
    }
    if (event.data?.source === "kuailebozi-live-dialog" && liveDialog) {
      const text = String(event.data.text || "").trim();
      liveDialog.textContent = text;
      liveDialog.classList.toggle("is-visible", Boolean(event.data.visible && text));
    }
  });
}

bootPersistentShell();
