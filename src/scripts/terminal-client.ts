import {
  ACHIEVEMENTS,
  loadAchievementState,
  readPyroxeneWallet,
  triggerRainbowEnvelopeRain,
  unlockAchievement,
  writePyroxeneWallet,
} from "./achievements";
import { getCurrentSession } from "./security";

interface TermPost {
  slug: string;
  title: string;
  summary: string;
  date: string;
  category: string;
  tags: string[];
  url: string;
}

const TERM_STUDENTS = {
  s3: ["圣娅 (泳装)", "白子＊恐怖", "圣园未花", "空崎日奈 (礼服)", "天童爱丽丝", "小鸟游星野 (泳装)", "早濑优香 (体操服)", "陆八魔阿露", "白洲梓", "狐坂若藻"],
  s2: ["才羽桃井", "浅黄睦月", "黑见芹香", "爱清风香", "浦和花子", "鳄渊明里"],
  s1: ["音濑小玉", "鹫见芹娜", "伊原木好美", "伊草遥香", "一之濑明日奈", "守月铃美"],
};

const KNOWN_CMDS = [
  "help",
  "neofetch",
  "ls",
  "posts",
  "cat",
  "open",
  "gacha",
  "ost",
  "theme",
  "achievements",
  "rain",
  "whoami",
  "clear",
  "sudo rm -rf /",
];

function loadMergedPosts(staticPosts: TermPost[]): TermPost[] {
  const out = [...staticPosts];
  try {
    const raw = JSON.parse(localStorage.getItem("kb_instant_posts_v1") || "[]");
    if (Array.isArray(raw)) {
      for (const p of raw) {
        if (!p || p.draft) continue;
        out.unshift({
          slug: String(p.slug || "local"),
          title: String(p.title || "未命名"),
          summary: String(p.summary || ""),
          date: String(p.pubDate || ""),
          category: String(p.category || "技术乐趣"),
          tags: Array.isArray(p.tags) ? p.tags : [],
          url: `/posts/local/?slug=${encodeURIComponent(p.slug)}`,
        });
      }
    }
  } catch {
    // ignore
  }
  return out;
}

export function initShittimTerminal(showToast: (msg: string) => void) {
  const root = document.querySelector<HTMLElement>("#blogShell [data-terminal-root]");
  if (!root || root.dataset.initialized === "1") return;
  root.dataset.initialized = "1";

  const output = document.getElementById("termOutput");
  const form = document.getElementById("termForm") as HTMLFormElement | null;
  const input = document.getElementById("termInput") as HTMLInputElement | null;
  const clearBtn = document.getElementById("termClearBtn");
  const termBox = document.getElementById("shittimTerminalBox");

  const staticPosts: TermPost[] = (() => {
    try {
      return JSON.parse(root.dataset.posts || "[]");
    } catch {
      return [];
    }
  })();

  const history: string[] = [];
  let histIdx = -1;

  function appendLine(text: string, cls = "term-line") {
    if (!output) return;
    const div = document.createElement("div");
    div.className = cls;
    div.textContent = text;
    output.appendChild(div);
    output.scrollTop = output.scrollHeight;
  }

  function appendRichRow(builder: (el: HTMLElement) => void, cls = "term-line") {
    if (!output) return;
    const div = document.createElement("div");
    div.className = cls;
    builder(div);
    output.appendChild(div);
    output.scrollTop = output.scrollHeight;
  }

  function navigateSpa(href: string) {
    const a = document.createElement("a");
    a.href = href;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function runNeofetch() {
    const w = readPyroxeneWallet();
    const ach = loadAchievementState();
    const unlockedCount = Object.keys(ach.unlocked).length;
    const posts = loadMergedPosts(staticPosts);
    const theme = document.body.dataset.theme === "plana" ? "Plana Midnight (Dark)" : "Arona Daylight (Light)";
    const glass = document.body.dataset.glass || "balanced";
    const font = document.body.dataset.fontMode === "reading" ? "LXGW WenKai" : "Chill Round Cute";
    const s = getCurrentSession();

    const lines = [
      "        .-''''''-.         sensei@shittim-chest",
      "      .'  .--.    '.       ------------------------",
      `     /   / 💠 \\     \\      OS:        Shittim Chest OS v3.2 (Astro 5)`,
      `     \\   \\    /     /      Host:      KuaileBozi.github.io`,
      `      '.  '--'    .'       Identity:  ${s.nickname} [${s.role.toUpperCase()}]`,
      `        '-......-'         Theme:     ${theme}`,
      `   ✦ SCHALE HALO ENGINE    Glass:     ${glass} | Font: ${font}`,
      `                           Posts:     ${posts.length} articles indexed`,
      `                           Pyroxene:  💎 ${w.pyroxene.toLocaleString()} (Pity: ${w.pity}/200)`,
      `                           Badges:    🏆 ${unlockedCount}/${ACHIEVEMENTS.length} unlocked`,
    ];
    lines.forEach((l, idx) => appendLine(l, idx < 6 ? "term-line is-cyan" : "term-line is-pink"));
  }

  function runGacha(count: 1 | 10) {
    const cost = count === 1 ? 120 : 1200;
    const wallet = readPyroxeneWallet();
    if (wallet.pyroxene < cost) {
      appendLine(`❌ 青辉石不足 (当前 ${wallet.pyroxene} 💎，需要 ${cost} 💎)。去 /focus/ 自习或 /gacha/ 领补给吧！`, "term-line is-err");
      return;
    }
    wallet.pyroxene -= cost;
    const results: Array<{ r: 1 | 2 | 3; name: string }> = [];
    let has2Plus = false;
    for (let i = 0; i < count; i += 1) {
      const roll = Math.random();
      const force2 = count === 10 && i === 9 && !has2Plus;
      let r: 1 | 2 | 3 = 1;
      if (roll < 0.06) r = 3;
      else if (roll < 0.245 || force2) r = 2;
      if (r >= 2) has2Plus = true;

      const pool = r === 3 ? TERM_STUDENTS.s3 : r === 2 ? TERM_STUDENTS.s2 : TERM_STUDENTS.s1;
      const name = pool[Math.floor(Math.random() * pool.length)];
      results.push({ r, name });
      wallet.totalPulls += 1;
      wallet.pity += 1;
      if (r === 3) wallet.total3Stars += 1;
    }
    writePyroxeneWallet(wallet);

    const ssrCount = results.filter((x) => x.r === 3).length;
    appendLine(
      `💠 阿罗娜终端空投完成 (${count} 连, 消耗 ${cost} 💎, 剩余 ${wallet.pyroxene.toLocaleString()} 💎):`,
      "term-line is-cyan"
    );
    results.forEach((res, idx) => {
      const tag = res.r === 3 ? "🌈 ★★★" : res.r === 2 ? "💛 ★★ " : "💙 ★  ";
      appendLine(
        `  [${String(idx + 1).padStart(2, "0")}] ${tag} ${res.name}`,
        res.r === 3 ? "term-line is-pink" : res.r === 2 ? "term-line is-gold" : "term-line"
      );
    });
    if (ssrCount > 0) {
      unlockAchievement("gacha_ssr");
      triggerRainbowEnvelopeRain(2800);
      appendLine(`🎉 恭喜老师在命令行直接出彩 ×${ssrCount}！！`, "term-line is-pink");
    }
  }

  function executeCommand(raw: string) {
    const cmdline = raw.trim();
    if (!cmdline) return;
    history.unshift(cmdline);
    histIdx = -1;
    appendLine(`sensei@schale:~$ ${cmdline}`, "term-line is-cmd");

    const lower = cmdline.toLowerCase();
    const parts = cmdline.split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const arg = parts.slice(1).join(" ").trim();

    if (cmd === "clear" || cmd === "cls") {
      if (output) output.replaceChildren();
      return;
    }

    if (cmd === "help" || cmd === "?") {
      appendLine("可用什亭之匣指令列表：", "term-line is-cyan");
      const helpRows = [
        "  neofetch            查看站点状态、主题、青辉石与成就概览",
        "  ls / posts          列出全部博客文章（点击链接直接无刷新跳转）",
        "  cat <slug>          预览指定文章的摘要与标签",
        "  open <slug|route>   跳转至指定文章或页面（如 open /gacha/）",
        "  gacha [1|10]        命令行实弹抽卡（同步真实青辉石钱包！）",
        "  ost [play|pause|next] 控制右下角蔚蓝档案 OST 播放器",
        "  theme [arona|plana|toggle] 切换「阿罗娜·昼 / 普拉娜·夜」主题",
        "  achievements        查看全站沙勒成就解锁进度",
        "  rain                手动召唤一次全屏阿罗娜彩信封雨",
        "  whoami              显示当前安全通行证 / 站长身份指纹",
        "  clear               清空终端输出",
      ];
      helpRows.forEach((r) => appendLine(r));
      return;
    }

    if (cmd === "neofetch") {
      runNeofetch();
      return;
    }

    if (cmd === "ls" || cmd === "posts") {
      const list = loadMergedPosts(staticPosts);
      appendLine(`共找到 ${list.length} 篇文章（点击标题或输入 open <slug> 阅读）：`, "term-line is-cyan");
      list.forEach((p) => {
        appendRichRow((el) => {
          const dt = document.createElement("span");
          dt.style.color = "#7dd3fc";
          dt.textContent = `[${p.date}] `;
          const link = document.createElement("a");
          link.href = p.url;
          link.className = "term-link";
          link.textContent = `${p.slug}`;
          const rest = document.createElement("span");
          rest.textContent = `  — ${p.title}`;
          el.append(dt, link, rest);
        });
      });
      return;
    }

    if (cmd === "cat") {
      if (!arg) {
        appendLine("用法: cat <文章slug>（先输入 ls 查看可用 slug）", "term-line is-gold");
        return;
      }
      const list = loadMergedPosts(staticPosts);
      const found = list.find((p) => p.slug.toLowerCase().includes(arg.toLowerCase()));
      if (!found) {
        appendLine(`cat: ${arg}: 未找到匹配文章`, "term-line is-err");
        return;
      }
      appendLine(`# ${found.title}`, "term-line is-cyan");
      appendLine(`日期: ${found.date} | 分类: ${found.category} | 标签: ${found.tags.map((t) => `#${t}`).join(" ")}`, "term-line is-gold");
      appendLine(found.summary);
      appendRichRow((el) => {
        el.append("直达链接: ");
        const a = document.createElement("a");
        a.href = found.url;
        a.className = "term-link";
        a.textContent = found.url;
        el.appendChild(a);
      });
      return;
    }

    if (cmd === "open" || cmd === "cd") {
      if (!arg) {
        appendLine("用法: open <slug 或 路径，如 /gacha/ /focus/ /arcade/>", "term-line is-gold");
        return;
      }
      if (arg.startsWith("/")) {
        appendLine(`🚀 正在跳转至 ${arg} ...`, "term-line is-cyan");
        navigateSpa(arg);
        return;
      }
      const list = loadMergedPosts(staticPosts);
      const found = list.find((p) => p.slug.toLowerCase().includes(arg.toLowerCase()));
      if (found) {
        appendLine(`🚀 正在打开文章「${found.title}」...`, "term-line is-cyan");
        navigateSpa(found.url);
      } else {
        appendLine(`open: 找不到目标 '${arg}'`, "term-line is-err");
      }
      return;
    }

    if (cmd === "gacha") {
      const n = arg === "1" ? 1 : 10;
      runGacha(n);
      return;
    }

    if (cmd === "ost" || cmd === "music") {
      const audio = document.getElementById("siteMusic") as HTMLAudioElement | null;
      const toggleBtn = document.getElementById("musicToggle") as HTMLButtonElement | null;
      const nextBtn = document.getElementById("musicNext") as HTMLButtonElement | null;
      const titleEl = document.getElementById("musicTitle");
      if (arg === "next") {
        nextBtn?.click();
        appendLine(`⏭️ 已切换下一首 OST: ${titleEl?.textContent || ""}`, "term-line is-cyan");
      } else if (arg === "pause") {
        if (audio && !audio.paused) toggleBtn?.click();
        appendLine("⏸️ OST 播放器已暂停。", "term-line is-gold");
      } else if (arg === "play") {
        if (audio && audio.paused) toggleBtn?.click();
        appendLine(`▶️ 正在播放 OST: ${titleEl?.textContent || ""}`, "term-line is-cyan");
      } else {
        appendLine(
          `🎵 当前曲目: ${titleEl?.textContent || "Unknown"} (${audio && !audio.paused ? "播放中" : "已暂停"})`,
          "term-line is-cyan"
        );
      }
      return;
    }

    if (cmd === "theme") {
      const btn = document.getElementById("themeModeButton") as HTMLButtonElement | null;
      const cur = document.body.dataset.theme === "plana" ? "plana" : "arona";
      if (arg === "plana" && cur !== "plana") btn?.click();
      else if (arg === "arona" && cur !== "arona") btn?.click();
      else if (!arg || arg === "toggle") btn?.click();
      const after = document.body.dataset.theme === "plana" ? "🌙 普拉娜 · 夜 (Plana)" : "☀️ 阿罗娜 · 昼 (Arona)";
      appendLine(`🎨 当前主题已切换为：${after}`, "term-line is-pink");
      return;
    }

    if (cmd === "achievements" || cmd === "badges") {
      const st = loadAchievementState();
      const count = Object.keys(st.unlocked).length;
      appendLine(`🏆 沙勒全站成就进度 (${count}/${ACHIEVEMENTS.length}):`, "term-line is-gold");
      ACHIEVEMENTS.forEach((a) => {
        const done = Boolean(st.unlocked[a.id]);
        appendLine(
          `  ${done ? "[✓]" : "[ ]"} ${a.icon} ${a.title} (+${a.reward} 💎) — ${done || !a.secret ? a.desc : "??? 隐藏成就"}`,
          done ? "term-line is-cyan" : "term-line"
        );
      });
      return;
    }

    if (cmd === "rain") {
      triggerRainbowEnvelopeRain(3800);
      appendLine("🌈 正在向全屏空投阿罗娜彩光信封雨！！", "term-line is-pink");
      return;
    }

    if (cmd === "whoami") {
      const s = getCurrentSession();
      appendLine(`User: ${s.nickname} | Role: ${s.role} | Fingerprint: ${s.fingerprint}`, "term-line is-cyan");
      return;
    }

    if (lower.startsWith("sudo") || lower.includes("rm -rf")) {
      unlockAchievement("terminal_hacker");
      appendLine("🚨 [ALERT] SHITTIM CHEST FIREWALL INTERCEPTED!!", "term-line is-err");
      appendLine("  (；ﾟДﾟ) 阿罗娜：老、老师？！不要删掉什亭之匣的系统盘呀！！", "term-line is-pink");
      appendLine("  ( ˘•ω•˘ ) 普拉娜：已自动拦截危险指令，并扣除今日份草莓牛奶预算。", "term-line is-cyan");
      showToast("🚨 阿罗娜惊慌地抱住了服务器机箱！");
      return;
    }

    appendLine(`arona-zsh: command not found: ${cmd}（输入 help 查看可用指令）`, "term-line is-err");
  }

  // Welcome boot banner
  appendLine("SHITTIM CHEST OS v3.2 // Interactive Schale CLI Ready.", "term-line is-cyan");
  appendLine('输入 "help" 查看指令，或点击上方快捷按钮体验 neofetch / gacha 10 / sudo rm -rf /', "term-line");
  runNeofetch();

  form?.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!input) return;
    const val = input.value;
    input.value = "";
    executeCommand(val);
  });

  input?.addEventListener("keydown", (e) => {
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (history.length > 0) {
        histIdx = Math.min(history.length - 1, histIdx + 1);
        input.value = history[histIdx];
      }
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (histIdx > 0) {
        histIdx -= 1;
        input.value = history[histIdx];
      } else {
        histIdx = -1;
        input.value = "";
      }
    } else if (e.key === "Tab") {
      e.preventDefault();
      const v = input.value.trim().toLowerCase();
      if (!v) return;
      const hit = KNOWN_CMDS.find((c) => c.startsWith(v));
      if (hit) input.value = hit;
    }
  });

  root.querySelectorAll<HTMLButtonElement>("[data-term-cmd]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const c = btn.dataset.termCmd || "";
      if (c) executeCommand(c);
      input?.focus();
    });
  });

  clearBtn?.addEventListener("click", () => {
    if (output) output.replaceChildren();
    input?.focus();
  });

  termBox?.addEventListener("click", (e) => {
    const t = e.target as Element | null;
    if (t?.closest("a, button")) return;
    input?.focus();
  });
}
