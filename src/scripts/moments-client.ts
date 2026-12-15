import { getCurrentSession, getOwnerGithubToken, recordAuditLog } from "./security";

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

async function syncMomentsToGithub(
  list: MomentItem[],
  owner: string,
  repo: string,
  branch: string
): Promise<boolean> {
  const token = getOwnerGithubToken();
  if (!token || !owner || !repo) return false;
  const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/public/data/moments.json`;
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
  try {
    let sha: string | undefined;
    const getRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, { headers });
    if (getRes.ok) {
      const data = (await getRes.json()) as { sha?: string };
      sha = data.sha;
    }
    const cleanList = list.slice(0, 60).map((item) => ({
      ...item,
      // Keep cloud JSON lean: inline tiny data URLs only if under 90KB
      images: (item.images || []).filter((src) => !src.startsWith("data:") || src.length < 95000),
    }));
    const putRes = await fetch(apiUrl, {
      method: "PUT",
      headers,
      body: JSON.stringify({
        message: "chore(moments): sync kivotos moments feed",
        content: utf8ToBase64(`${JSON.stringify(cleanList, null, 2)}\n`),
        branch,
        ...(sha ? { sha } : {}),
      }),
    });
    return putRes.ok;
  } catch {
    return false;
  }
}

export interface MomentItem {
  id: string;
  time: string;
  mood: string;
  text: string;
  tags: string[];
  images: string[];
  likes: number;
  isSeed?: boolean;
}

const MOMENTS_STORAGE_KEY = "kb_moments_feed_v1";
const MOMENTS_LIKED_KEY = "kb_moments_liked_v1";

const SEED_MOMENTS: MomentItem[] = [
  {
    id: "seed-m3",
    time: "2026-12-14 18:30",
    mood: "🌙 深夜整活",
    text: "给个人站实装了「☀️ 阿罗娜·昼 ⇄ 🌙 普拉娜·夜」双主题切屏波纹，晚上写代码终于不晃眼啦！按 Ctrl + K 还能随时呼出什亭之匣终端，顺便把右下角播放器改成了会转的光环黑胶碟片 ♪",
    tags: ["UI进化", "Plana", "ShittimChest"],
    images: [],
    likes: 18,
    isSeed: true,
  },
  {
    id: "seed-m2",
    time: "2026-12-12 21:15",
    mood: "💎 欧气记录",
    text: "把抽卡模拟器升级成了 3D 翻牌信封 + 高清学生立绘，测试「15% 蓝变彩」机制的时候自己居然一发十连双彩，快乐加倍！还可以点「导出战报长图」保存下来发群里晒欧气～",
    tags: ["抽卡整活", "蔚蓝档案"],
    images: ["/media/kuailebozi-icon-512.png"],
    likes: 24,
    isSeed: true,
  },
  {
    id: "seed-m1",
    time: "2026-12-11 23:20",
    mood: "☕ 摸鱼灵感",
    text: "写技术博客最大的乐趣就是随心所欲把好玩的东西拼在一起：写着写着可以在正文里插一段 :::momotalk 阿罗娜吐槽剧场，还能用 BA Logo 工坊一秒做张专属封面图。",
    tags: ["技术乐趣", "MomoTalk"],
    images: [],
    likes: 15,
    isSeed: true,
  },
];

function loadMoments(): MomentItem[] {
  try {
    const raw = JSON.parse(localStorage.getItem(MOMENTS_STORAGE_KEY) || "null");
    if (Array.isArray(raw) && raw.length > 0) return raw;
  } catch {
    // ignore
  }
  return [...SEED_MOMENTS];
}

function saveMoments(list: MomentItem[]) {
  try {
    localStorage.setItem(MOMENTS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

function loadLikedSet(): Set<string> {
  try {
    const arr = JSON.parse(localStorage.getItem(MOMENTS_LIKED_KEY) || "[]");
    return new Set(Array.isArray(arr) ? arr.map(String) : []);
  } catch {
    return new Set();
  }
}

function saveLikedSet(set: Set<string>) {
  try {
    localStorage.setItem(MOMENTS_LIKED_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // ignore
  }
}

function compressMomentImage(file: File): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 900;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result || ""));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const out = canvas.toDataURL("image/webp", 0.82);
        resolve(out.startsWith("data:image/webp") ? out : canvas.toDataURL("image/jpeg", 0.82));
      };
      img.onerror = () => resolve(String(reader.result || ""));
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

export function initMomentsFeed(showToast: (msg: string) => void) {
  const root = document.querySelector<HTMLElement>("#blogShell [data-moments-root]");
  if (!root || root.dataset.initialized === "1") return;
  root.dataset.initialized = "1";

  const listEl = document.getElementById("momentsList");
  const countBadge = document.getElementById("momentsCountBadge");
  const syncBadge = document.getElementById("momentsSyncBadge");
  const form = document.getElementById("momentComposerForm") as HTMLFormElement | null;
  const textInput = document.getElementById("momentTextInput") as HTMLTextAreaElement | null;
  const moodSelect = document.getElementById("momentMoodSelect") as HTMLSelectElement | null;
  const tagsInput = document.getElementById("momentTagsInput") as HTMLInputElement | null;
  const imgInput = document.getElementById("momentImgInput") as HTMLInputElement | null;
  const previewRow = document.getElementById("momentUploadPreview");

  const ghOwner = root.dataset.ghOwner || "KuaiLeBozi";
  const ghRepo = root.dataset.ghRepo || "KuaiLeBozi.github.io";
  const ghBranch = root.dataset.ghBranch || "main";

  let moments = loadMoments();
  const liked = loadLikedSet();
  let pendingImages: string[] = [];

  function updateSyncBadge(statusText?: string) {
    if (!syncBadge) return;
    if (statusText) {
      syncBadge.textContent = statusText;
      return;
    }
    syncBadge.textContent = getOwnerGithubToken() ? "☁️ GitHub 云端同步就绪" : "💾 本地浏览器存储";
  }

  // Hydrate latest published moments from /data/moments.json (non-blocking)
  fetch("/data/moments.json", { cache: "no-cache" })
    .then((r) => (r.ok ? r.json() : null))
    .then((cloud: unknown) => {
      if (!Array.isArray(cloud) || cloud.length === 0) return;
      const seen = new Set<string>();
      const merged: MomentItem[] = [];
      for (const item of [...(cloud as MomentItem[]), ...moments]) {
        if (item && typeof item.id === "string" && !seen.has(item.id)) {
          seen.add(item.id);
          merged.push(item);
        }
      }
      moments = merged;
      saveMoments(moments);
      renderMoments();
    })
    .catch(() => {});

  function renderUploadPreview() {
    if (!previewRow) return;
    if (pendingImages.length === 0) {
      previewRow.hidden = true;
      previewRow.replaceChildren();
      return;
    }
    previewRow.hidden = false;
    previewRow.replaceChildren(
      ...pendingImages.map((src, idx) => {
        const wrap = document.createElement("div");
        wrap.style.position = "relative";
        wrap.style.width = "76px";
        wrap.style.height = "76px";

        const img = document.createElement("img");
        img.src = src;
        img.alt = "待发配图";
        img.style.width = "100%";
        img.style.height = "100%";
        img.style.objectFit = "cover";
        img.style.borderRadius = "10px";
        img.style.border = "1px solid var(--line)";

        const rm = document.createElement("button");
        rm.type = "button";
        rm.textContent = "×";
        rm.style.position = "absolute";
        rm.style.top = "-6px";
        rm.style.right = "-6px";
        rm.style.width = "20px";
        rm.style.height = "20px";
        rm.style.borderRadius = "50%";
        rm.style.border = "0";
        rm.style.background = "#e11d48";
        rm.style.color = "#ffffff";
        rm.style.fontSize = "0.75rem";
        rm.addEventListener("click", () => {
          pendingImages.splice(idx, 1);
          renderUploadPreview();
        });

        wrap.append(img, rm);
        return wrap;
      })
    );
  }

  function renderMoments() {
    if (!listEl) return;
    if (countBadge) countBadge.textContent = `${moments.length} 条动态`;
    const isOwner = getCurrentSession().role === "owner";

    listEl.replaceChildren(
      ...moments.map((m) => {
        const card = document.createElement("article");
        card.className = "moment-card";

        const head = document.createElement("div");
        head.className = "moment-head";

        const authorWrap = document.createElement("div");
        authorWrap.className = "moment-author";
        const avatar = document.createElement("img");
        avatar.className = "moment-avatar";
        avatar.src = "/media/kuailebozi-icon.png";
        avatar.alt = "KuaileBozi";
        const metaTxt = document.createElement("div");
        const nameEl = document.createElement("strong");
        nameEl.style.display = "block";
        nameEl.style.fontSize = "0.94rem";
        nameEl.style.color = "var(--ink-strong)";
        nameEl.textContent = "KuaileBozi";
        const timeEl = document.createElement("small");
        timeEl.style.color = "var(--muted)";
        timeEl.style.fontSize = "0.74rem";
        timeEl.textContent = m.time;
        metaTxt.append(nameEl, timeEl);
        authorWrap.append(avatar, metaTxt);

        const moodPill = document.createElement("span");
        moodPill.className = "tag-chip";
        moodPill.textContent = m.mood;

        head.append(authorWrap, moodPill);

        const body = document.createElement("p");
        body.style.margin = "0";
        body.style.whiteSpace = "pre-wrap";
        body.style.fontSize = "0.95rem";
        body.style.color = "var(--ink-body)";
        body.textContent = m.text;

        card.append(head, body);

        if (m.images && m.images.length > 0) {
          const gal = document.createElement("div");
          gal.className = "moment-gallery";
          m.images.forEach((src) => {
            const img = document.createElement("img");
            img.src = src;
            img.alt = "碎碎念配图";
            img.loading = "lazy";
            gal.appendChild(img);
          });
          card.appendChild(gal);
        }

        const foot = document.createElement("div");
        foot.className = "moment-foot";

        const tagRow = document.createElement("div");
        tagRow.className = "tag-row";
        (m.tags || []).forEach((t) => {
          const chip = document.createElement("span");
          chip.className = "tag-chip";
          chip.textContent = `#${t}`;
          tagRow.appendChild(chip);
        });

        const actionsWrap = document.createElement("div");
        actionsWrap.style.display = "flex";
        actionsWrap.style.gap = "8px";
        actionsWrap.style.alignItems = "center";

        const likeBtn = document.createElement("button");
        likeBtn.type = "button";
        likeBtn.className = `ba-react-btn${liked.has(m.id) ? " is-reacted" : ""}`;
        likeBtn.style.padding = "4px 11px";
        likeBtn.style.fontSize = "0.78rem";
        likeBtn.textContent = `💗 ${m.likes}`;
        likeBtn.addEventListener("click", (e) => {
          if (liked.has(m.id)) {
            liked.delete(m.id);
            m.likes = Math.max(0, m.likes - 1);
          } else {
            liked.add(m.id);
            m.likes += 1;
            const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
            window.dispatchEvent(
              new CustomEvent("kb:halo-burst", {
                detail: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, kind: "normal" },
              })
            );
          }
          saveLikedSet(liked);
          saveMoments(moments);
          renderMoments();
        });
        actionsWrap.appendChild(likeBtn);

        if (isOwner && !m.isSeed) {
          const delBtn = document.createElement("button");
          delBtn.type = "button";
          delBtn.className = "studio-tool-btn";
          delBtn.textContent = "删除";
          delBtn.addEventListener("click", async () => {
            moments = moments.filter((item) => item.id !== m.id);
            saveMoments(moments);
            renderMoments();
            if (getOwnerGithubToken()) {
              updateSyncBadge("☁️ 正在同步删除...");
              const ok = await syncMomentsToGithub(moments, ghOwner, ghRepo, ghBranch);
              updateSyncBadge(ok ? "☁️ 云端已同步 ✓" : "💾 本地已删除（云端未同步）");
            }
            showToast("已删除该条碎碎念");
          });
          actionsWrap.appendChild(delBtn);
        }

        foot.append(tagRow, actionsWrap);
        card.appendChild(foot);
        return card;
      })
    );
  }

  imgInput?.addEventListener("change", async () => {
    const files = Array.from(imgInput.files || []).filter((f) => f.type.startsWith("image/"));
    for (const file of files.slice(0, 6 - pendingImages.length)) {
      pendingImages.push(await compressMomentImage(file));
    }
    renderUploadPreview();
    imgInput.value = "";
  });

  textInput?.addEventListener("paste", async (e) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imgs = items
      .filter((it) => it.type.startsWith("image/"))
      .map((it) => it.getAsFile())
      .filter((f): f is File => Boolean(f));
    if (imgs.length > 0) {
      e.preventDefault();
      for (const file of imgs.slice(0, 6 - pendingImages.length)) {
        pendingImages.push(await compressMomentImage(file));
      }
      renderUploadPreview();
      showToast(`已粘贴 ${imgs.length} 张碎碎念配图 ✨`);
    }
  });

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (getCurrentSession().role !== "owner") {
      showToast("🔒 发布碎碎念需要站长管理员权限");
      return;
    }
    const text = (textInput?.value || "").trim();
    if (!text && pendingImages.length === 0) {
      showToast("先写点想法或贴张图再发送吧～");
      return;
    }

    const now = new Date();
    const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
      now.getDate()
    ).padStart(2, "0")} ${String(now.getHours()).padStart(2, "0")}:${String(
      now.getMinutes()
    ).padStart(2, "0")}`;

    const tags = (tagsInput?.value || "")
      .split(/[,，\s]+/)
      .map((s) => s.replace(/^#/, "").trim())
      .filter(Boolean);

    moments.unshift({
      id: `m-${Date.now()}`,
      time: stamp,
      mood: moodSelect?.value || "✨ 灵感瞬间",
      text,
      tags: tags.length ? tags : ["碎碎念"],
      images: [...pendingImages],
      likes: 1,
    });

    saveMoments(moments);
    recordAuditLog("info", "发布碎碎念动态", text.slice(0, 40) || "图片动态");
    if (textInput) textInput.value = "";
    if (tagsInput) tagsInput.value = "";
    pendingImages = [];
    renderUploadPreview();
    renderMoments();

    if (getOwnerGithubToken()) {
      updateSyncBadge("☁️ 同步至 GitHub...");
      const ok = await syncMomentsToGithub(moments, ghOwner, ghRepo, ghBranch);
      updateSyncBadge(ok ? "☁️ 云端已同步 ✓" : "💾 本地已发（云端同步失败）");
      showToast(ok ? "☁️ 碎碎念已同步上线至 GitHub 仓库！" : "✨ 碎碎念已在本机上墙（云端同步稍后重试）");
    } else {
      showToast("✨ 新的基沃托斯碎碎念已发布上墙！");
    }
  });

  window.addEventListener("kb:auth-changed", () => {
    updateSyncBadge();
    renderMoments();
  });
  updateSyncBadge();
  renderMoments();
}
