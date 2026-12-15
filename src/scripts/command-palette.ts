import { getCurrentSession } from "./security";
import { isVfxEnabled } from "./halo-vfx";
import { unlockAchievement } from "./achievements";

interface InstantPostLite {
  slug: string;
  title: string;
  summary: string;
  category?: string;
  tags?: string[];
  draft?: boolean;
}

function readLocalInstantPostsLite(): InstantPostLite[] {
  try {
    const raw = JSON.parse(localStorage.getItem("kb_instant_posts_v1") || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export interface CommandPaletteActions {
  toggleTheme: (originEl?: HTMLElement | null) => void;
  cycleGlass: () => void;
  toggleLayout: () => void;
  toggleVfx: () => void;
  togglePeek: () => void;
  toggleMusic: () => void;
  nextTrack: () => void;
  toggleQuality: () => void;
  navigate: (href: string) => void;
}

interface PaletteEntry {
  group: string;
  icon: string;
  title: string;
  subtitle: string;
  keywords: string;
  run: () => void;
}

export function initCommandPalette(actions: CommandPaletteActions) {
  const backdrop = document.getElementById("cmdkBackdrop");
  const input = document.getElementById("cmdkInput") as HTMLInputElement | null;
  const listEl = document.getElementById("cmdkList");
  const openBtn = document.getElementById("cmdkOpenButton");
  if (!backdrop || !input || !listEl) return;

  let activeIndex = 0;
  let renderedEntries: PaletteEntry[] = [];
  let searchTimer = 0;

  function buildStaticCommands(): PaletteEntry[] {
    const isPlana = document.body.dataset.theme === "plana";
    const isLeftPeek = document.body.dataset.layout === "left-peek";
    const isOwner = getCurrentSession().role === "owner";
    const vfxOn = isVfxEnabled();

    const base: PaletteEntry[] = [
      {
        group: "页面导航 · NAVIGATION",
        icon: "🏠",
        title: "返回首页",
        subtitle: "/",
        keywords: "home index 首页 主页",
        run: () => actions.navigate("/"),
      },
      {
        group: "页面导航 · NAVIGATION",
        icon: "📚",
        title: "浏览全部博客文章与搜索",
        subtitle: "/posts/",
        keywords: "posts articles archive 文章 归档 搜索",
        run: () => actions.navigate("/posts/"),
      },
      {
        group: "页面导航 · NAVIGATION",
        icon: "✨",
        title: "基沃托斯碎碎念 · 轻量动态",
        subtitle: "/moments/",
        keywords: "moments diary shuoshuo 碎碎念 动态 说说",
        run: () => actions.navigate("/moments/"),
      },
      {
        group: "页面导航 · NAVIGATION",
        icon: "💎",
        title: "阿罗娜 3D 模拟抽卡机",
        subtitle: "/gacha/",
        keywords: "gacha pull 抽卡 十连 阿罗娜 圣娅",
        run: () => actions.navigate("/gacha/"),
      },
      {
        group: "页面导航 · NAVIGATION",
        icon: "🎮",
        title: "沙勒游乐场（圣娅语音盒 / 像素画板 / 成就墙）",
        subtitle: "/playground/",
        keywords: "playground voice pixel achievements 游乐场 语音 像素画板 成就",
        run: () => actions.navigate("/playground/"),
      },
      {
        group: "页面导航 · NAVIGATION",
        icon: "🍅",
        title: "沙勒专注自习室（番茄钟 + 0KB白噪音赚青辉石）",
        subtitle: "/focus/",
        keywords: "focus pomodoro study noise 番茄钟 自习 专注 白噪音 海浪 雨声",
        run: () => actions.navigate("/focus/"),
      },
      {
        group: "页面导航 · NAVIGATION",
        icon: "🕹️",
        title: "基沃托斯迷你电玩厅（蓝信封拦截战 / 2048合圣娅）",
        subtitle: "/arcade/",
        keywords: "arcade game 2048 envelope 游戏 电玩 蓝信封 2048",
        run: () => actions.navigate("/arcade/"),
      },
      {
        group: "页面导航 · NAVIGATION",
        icon: "💬",
        title: "MomoTalk 梗图与小剧场工坊（导出高清 PNG）",
        subtitle: "/tools/momotalk/",
        keywords: "momotalk yuzutalk skit meme 梗图 剧场 对话 生成器",
        run: () => actions.navigate("/tools/momotalk/"),
      },
      {
        group: "页面导航 · NAVIGATION",
        icon: "🖥️",
        title: "什亭之匣交互极客终端（neofetch / gacha / sudo）",
        subtitle: "/terminal/",
        keywords: "terminal cli shell neofetch sudo 终端 命令行 极客",
        run: () => actions.navigate("/terminal/"),
      },
      {
        group: "页面导航 · NAVIGATION",
        icon: "🎨",
        title: "蔚蓝档案风 Logo & 博客封面生成器",
        subtitle: "/tools/logo/",
        keywords: "logo cover generator 封面 标志 生成器 工具",
        run: () => actions.navigate("/tools/logo/"),
      },
      {
        group: "页面导航 · NAVIGATION",
        icon: "💬",
        title: "MomoTalk 访客留言板",
        subtitle: "/guestbook/",
        keywords: "guestbook momotalk 留言 评论",
        run: () => actions.navigate("/guestbook/"),
      },
      {
        group: "什亭之匣系统 · SYSTEM",
        icon: isPlana ? "☀️" : "🌙",
        title: isPlana ? "切换为「阿罗娜 · 昼」浅色主题" : "切换为「普拉娜 · 夜」暗黑主题",
        subtitle: "Theme Switch",
        keywords: "theme dark light plana arona 暗黑 深色 浅色 阿罗娜 普拉娜 主题",
        run: () => actions.toggleTheme(openBtn),
      },
      {
        group: "什亭之匣系统 · SYSTEM",
        icon: "📐",
        title: isLeftPeek ? "切换为「经典居中大视野」布局" : "切换为「左置赏景」非对称布局",
        subtitle: isLeftPeek ? "当前：左置" : "当前：居中",
        keywords: "layout center left peek 布局 居中 左置 赏景",
        run: () => actions.toggleLayout(),
      },
      {
        group: "什亭之匣系统 · SYSTEM",
        icon: "🪟",
        title: "切换全站玻璃通透度（均衡 / 通透 / 专注）",
        subtitle: "Glass Clarity",
        keywords: "glass opacity blur 透明 通透 磨砂 玻璃",
        run: () => actions.cycleGlass(),
      },
      {
        group: "什亭之匣系统 · SYSTEM",
        icon: "💫",
        title: vfxOn ? "关闭全站点击光环粒子特效" : "开启全站点击光环粒子特效",
        subtitle: vfxOn ? "当前已开启" : "当前已关闭",
        keywords: "vfx particle halo click 特效 光环 粒子",
        run: () => actions.toggleVfx(),
      },
      {
        group: "什亭之匣系统 · SYSTEM",
        icon: "🏖️",
        title: "进入 / 退出赏景互动模式（点击圣娅触发语音）",
        subtitle: "Peek Lobby",
        keywords: "peek lobby seia 赏景 背景 圣娅 语音",
        run: () => actions.togglePeek(),
      },
      {
        group: "什亭之匣系统 · SYSTEM",
        icon: "🎵",
        title: "播放 / 暂停蔚蓝档案 OST 背景音乐",
        subtitle: "Audio Toggle",
        keywords: "music ost bgm play pause 音乐 播放 暂停",
        run: () => actions.toggleMusic(),
      },
      {
        group: "什亭之匣系统 · SYSTEM",
        icon: "⏭️",
        title: "切换下一首蔚蓝档案 OST",
        subtitle: "Next Track",
        keywords: "next music track 切歌 下一首",
        run: () => actions.nextTrack(),
      },
      {
        group: "什亭之匣系统 · SYSTEM",
        icon: "🖼️",
        title: "切换动态大厅画质（2K 省流 / 8K 原画）",
        subtitle: "2K / 8K",
        keywords: "2k 8k quality 画质 原画",
        run: () => actions.toggleQuality(),
      },
    ];

    if (isOwner) {
      base.splice(6, 0,
        {
          group: "站长控制台 · OWNER",
          icon: "✎",
          title: "打开多字体富文本写博客工作台",
          subtitle: "/studio/",
          keywords: "studio write post edit 写博客 发文 编辑",
          run: () => actions.navigate("/studio/"),
        },
        {
          group: "站长控制台 · OWNER",
          icon: "🛡️",
          title: "打开全站安全策略与审计管理台",
          subtitle: "/security/",
          keywords: "security audit waf 安全 审计 权限",
          run: () => actions.navigate("/security/"),
        }
      );
    }

    return base;
  }

  function renderEntries(entries: PaletteEntry[]) {
    if (!listEl) return;
    renderedEntries = entries;
    activeIndex = 0;

    if (entries.length === 0) {
      const empty = document.createElement("div");
      empty.style.padding = "22px 14px";
      empty.style.textAlign = "center";
      empty.style.color = "var(--muted)";
      empty.style.fontSize = "0.88rem";
      empty.textContent = "未找到匹配的文章或系统指令，换个关键词试试～";
      listEl.replaceChildren(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    let lastGroup = "";
    entries.forEach((entry, idx) => {
      if (entry.group !== lastGroup) {
        lastGroup = entry.group;
        const gEl = document.createElement("div");
        gEl.className = "cmdk-group-label";
        gEl.textContent = entry.group;
        frag.appendChild(gEl);
      }

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `cmdk-item${idx === 0 ? " is-selected" : ""}`;
      btn.dataset.cmdkIdx = String(idx);
      btn.setAttribute("role", "option");

      const left = document.createElement("span");
      left.className = "cmdk-item-main";
      const iconSpan = document.createElement("span");
      iconSpan.textContent = entry.icon;
      const titleSpan = document.createElement("strong");
      titleSpan.style.fontSize = "0.88rem";
      titleSpan.textContent = entry.title;
      left.append(iconSpan, titleSpan);

      const sub = document.createElement("span");
      sub.className = "cmdk-item-sub";
      sub.textContent = entry.subtitle;

      btn.append(left, sub);
      btn.addEventListener("mouseenter", () => highlightIndex(idx));
      btn.addEventListener("click", () => executeEntry(idx));
      frag.appendChild(btn);
    });

    listEl.replaceChildren(frag);
  }

  function highlightIndex(idx: number) {
    if (!listEl || renderedEntries.length === 0) return;
    activeIndex = (idx + renderedEntries.length) % renderedEntries.length;
    const buttons = Array.from(listEl.querySelectorAll<HTMLButtonElement>(".cmdk-item"));
    buttons.forEach((b, i) => {
      const active = i === activeIndex;
      b.classList.toggle("is-selected", active);
      if (active) b.scrollIntoView({ block: "nearest" });
    });
  }

  function executeEntry(idx: number) {
    const target = renderedEntries[idx];
    if (!target) return;
    closePalette();
    target.run();
  }

  async function refreshList(queryRaw: string) {
    const q = queryRaw.trim().toLowerCase();
    const commands = buildStaticCommands();
    const filteredCommands = q
      ? commands.filter(
          (c) =>
            c.title.toLowerCase().includes(q) ||
            c.keywords.toLowerCase().includes(q) ||
            c.subtitle.toLowerCase().includes(q)
        )
      : commands;

    // Instant browser-published local posts
    const localHits: PaletteEntry[] = readLocalInstantPostsLite()
      .filter((p) => !p.draft)
      .filter(
        (p) =>
          !q ||
          p.title.toLowerCase().includes(q) ||
          (p.summary || "").toLowerCase().includes(q) ||
          (p.tags || []).some((t) => t.toLowerCase().includes(q))
      )
      .slice(0, 4)
      .map((p) => ({
        group: "本地新发布文章 · INSTANT POSTS",
        icon: "✨",
        title: p.title,
        subtitle: p.category || "技术乐趣",
        keywords: (p.tags || []).join(" "),
        run: () => actions.navigate(`/posts/local/?slug=${encodeURIComponent(p.slug)}`),
      }));

    if (!q) {
      renderEntries([...localHits, ...filteredCommands]);
      return;
    }

    // Also query Pagefind static search index when typing!
    const pfHits: PaletteEntry[] = [];
    try {
      if (!window.__KB_PAGEFIND__) {
        const pfUrl = `${window.location.origin}/pagefind/pagefind.js`;
        const pf = await import(/* @vite-ignore */ pfUrl);
        await pf.init?.();
        window.__KB_PAGEFIND__ = pf;
      }
      const res = await window.__KB_PAGEFIND__!.search(q);
      const top = await Promise.all(res.results.slice(0, 5).map((r) => r.data()));
      top.forEach((hit) => {
        pfHits.push({
          group: "全站文章检索 · PAGEFIND",
          icon: "📖",
          title: hit.meta?.title || hit.url,
          subtitle: hit.url,
          keywords: q,
          run: () => actions.navigate(hit.url),
        });
      });
    } catch {
      // Dev mode without built pagefind index; local & command search still work smoothly
    }

    renderEntries([...pfHits, ...localHits, ...filteredCommands]);
  }

  function openPalette() {
    if (!backdrop || !input) return;
    if (document.body.dataset.theme === "plana") {
      unlockAchievement("midnight_shittim");
    }
    backdrop.hidden = false;
    input.value = "";
    refreshList("");
    window.setTimeout(() => input.focus(), 20);
  }

  function closePalette() {
    if (!backdrop) return;
    backdrop.hidden = true;
  }

  openBtn?.addEventListener("click", openPalette);
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) closePalette();
  });

  input.addEventListener("input", () => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => {
      refreshList(input.value);
    }, 110);
  });

  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      highlightIndex(activeIndex + 1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      highlightIndex(activeIndex - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      executeEntry(activeIndex);
    } else if (e.key === "Escape") {
      e.preventDefault();
      closePalette();
    }
  });

  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      // Keep Ctrl+K inside Blog Studio textarea as Markdown link shortcut
      if (document.activeElement?.id === "studioBody") return;
      e.preventDefault();
      if (backdrop.hidden) {
        openPalette();
      } else {
        closePalette();
      }
    } else if (e.key === "Escape" && !backdrop.hidden) {
      closePalette();
    }
  });
}
