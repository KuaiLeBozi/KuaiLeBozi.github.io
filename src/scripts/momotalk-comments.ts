import {
  evaluateCommentSecurityGate,
  getCurrentSession,
  loadSecurityPolicy,
  recordAuditLog,
  saveSecurityPolicy,
  signCommentPayload,
  verifyCommentSignature,
} from "./security";

export interface MomoComment {
  id: string;
  thread_key: string;
  parent_id: string | null;
  nickname: string;
  qq?: string;
  avatar_icon: string;
  avatar_bg: string;
  mood: string;
  content: string;
  likes: number;
  is_author?: boolean;
  status?: "approved" | "pending" | "hidden";
  fingerprint?: string;
  signature?: string;
  public_key_jwk?: JsonWebKey;
  created_at: string;
}

export const LOCAL_COMMENTS_PREFIX = "kb_momotalk_v2:";
const LIKED_CACHE_KEY = "kb_momotalk_liked_ids";

function canonicalizeForSig(c: {
  id: string;
  thread_key: string;
  nickname: string;
  content: string;
  created_at: string;
}): string {
  return `${c.id}|${c.thread_key}|${c.nickname}|${c.content}|${c.created_at}`;
}

function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return "刚刚";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小时前`;
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${d} ${hh}:${mm}`;
}

function renderFormattedText(container: HTMLElement, raw: string) {
  container.replaceChildren();
  const segments = raw.split(/(`[^`]+`)/g);
  for (const seg of segments) {
    if (seg.startsWith("`") && seg.endsWith("`") && seg.length > 2) {
      const code = document.createElement("code");
      code.textContent = seg.slice(1, -1);
      container.appendChild(code);
    } else if (seg) {
      container.appendChild(document.createTextNode(seg));
    }
  }
}

function getSeedComments(threadKey: string): MomoComment[] {
  return [
    {
      id: "seed-arona-welcome",
      thread_key: threadKey,
      parent_id: null,
      nickname: "阿罗娜 · 安全终端",
      avatar_icon: "💠",
      avatar_bg: "#dff3ff",
      mood: "🎉 路过打卡",
      content:
        "沙勒六层留言安全闸门已启动 🛡️！支持访客 ECDSA 数字签名通行证防冒充、WAF 脚本注入拦截与站长审核管理。领一张通行证开始聊天吧 (≧▽≦)～",
      likes: 6,
      is_author: true,
      status: "approved",
      fingerprint: "SYSTEM",
      created_at: "2026-12-11T12:00:00.000Z",
    },
  ];
}

export function loadAllLocalCommentThreads(): Array<{ threadKey: string; comments: MomoComment[] }> {
  const result: Array<{ threadKey: string; comments: MomoComment[] }> = [];
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i) || "";
      if (key.startsWith(LOCAL_COMMENTS_PREFIX)) {
        const threadKey = key.slice(LOCAL_COMMENTS_PREFIX.length);
        const list = JSON.parse(localStorage.getItem(key) || "[]");
        if (Array.isArray(list)) {
          result.push({ threadKey, comments: list });
        }
      }
    }
  } catch {
    // ignore
  }
  return result;
}

export function saveLocalThreadComments(threadKey: string, list: MomoComment[]) {
  try {
    localStorage.setItem(LOCAL_COMMENTS_PREFIX + threadKey, JSON.stringify(list));
  } catch {
    // ignore
  }
}

function loadLocalComments(threadKey: string): MomoComment[] {
  try {
    const raw = localStorage.getItem(LOCAL_COMMENTS_PREFIX + threadKey);
    if (!raw) {
      const seed = getSeedComments(threadKey);
      saveLocalThreadComments(threadKey, seed);
      return seed;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : getSeedComments(threadKey);
  } catch {
    return getSeedComments(threadKey);
  }
}

function getLikedSet(): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(LIKED_CACHE_KEY) || "[]");
    return new Set(Array.isArray(raw) ? raw : []);
  } catch {
    return new Set();
  }
}

function saveLikedSet(set: Set<string>) {
  try {
    localStorage.setItem(LIKED_CACHE_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // ignore
  }
}

export function initMomoTalkComments(showToast: (msg: string) => void) {
  const root = document.querySelector<HTMLElement>("#blogShell [data-momotalk-root]");
  if (!root || root.dataset.initialized === "1") return;
  root.dataset.initialized = "1";

  const rawKey = root.dataset.threadKey || "pathname";
  const threadKey = rawKey === "pathname" ? window.location.pathname : rawKey;
  const supabaseUrl = (root.dataset.supabaseUrl || "").trim().replace(/\/$/, "");
  const supabaseKey = (root.dataset.supabaseKey || "").trim();
  const tableName = (root.dataset.supabaseTable || "momotalk_comments").trim();
  const isCloud = Boolean(supabaseUrl && supabaseKey);

  const countPill = root.querySelector<HTMLElement>("[data-mm-count]");
  const gateBadge = root.querySelector<HTMLElement>("[data-mm-gate-badge]");
  const guestGateBanner = root.querySelector<HTMLElement>("[data-mm-guest-gate]");
  const form = root.querySelector<HTMLFormElement>("[data-mm-form]");
  const honeypotInput = root.querySelector<HTMLInputElement>("[data-mm-honeypot]");
  const nicknameInput = root.querySelector<HTMLInputElement>("[data-mm-nickname]");
  const qqInput = root.querySelector<HTMLInputElement>("[data-mm-qq]");
  const contentInput = root.querySelector<HTMLTextAreaElement>("[data-mm-content]");
  const submitBtn = root.querySelector<HTMLButtonElement>("[data-mm-submit]");
  const listEl = root.querySelector<HTMLElement>("[data-mm-list]");
  const replyBanner = root.querySelector<HTMLElement>("[data-mm-reply-banner]");
  const replyText = root.querySelector<HTMLElement>("[data-mm-reply-text]");
  const replyCancel = root.querySelector<HTMLButtonElement>("[data-mm-reply-cancel]");

  let selectedIcon = "💠";
  let selectedBg = "#dff3ff";
  let selectedMood = "💙 喜欢";
  let replyParentId: string | null = null;
  let comments: MomoComment[] = [];
  const verifiedSigIds = new Set<string>();

  function syncComposerWithAuthAndPolicy() {
    const session = getCurrentSession();
    const policy = loadSecurityPolicy();

    if (gateBadge) {
      if (policy.commentAccess === "lockdown") {
        gateBadge.textContent = "🔒 维护禁言中";
      } else if (policy.requireApproval) {
        gateBadge.textContent = "🛡️ 先审后发隔离";
      } else if (policy.commentAccess === "pass_required") {
        gateBadge.textContent = "🛡️ 通行证签名准入";
      } else {
        gateBadge.textContent = "🛡️ WAF 防护开启";
      }
    }

    const blockedForGuest = policy.commentAccess === "pass_required" && session.role === "guest";
    const blockedByLockdown = policy.commentAccess === "lockdown" && session.role !== "owner";

    if (guestGateBanner) {
      guestGateBanner.hidden = !blockedForGuest;
    }
    if (form) {
      form.hidden = blockedForGuest || blockedByLockdown;
    }

    if (session.role !== "guest" && nicknameInput) {
      nicknameInput.value = session.nickname;
      nicknameInput.readOnly = true;
      selectedIcon = session.avatarIcon || selectedIcon;
      selectedBg = session.avatarBg || selectedBg;
    } else if (nicknameInput) {
      nicknameInput.readOnly = false;
    }
  }

  syncComposerWithAuthAndPolicy();
  window.addEventListener("kb:auth-changed", () => {
    syncComposerWithAuthAndPolicy();
    renderList();
  });
  window.addEventListener("kb:security-updated", () => {
    syncComposerWithAuthAndPolicy();
    renderList();
  });

  const avatarBtns = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-mm-avatar]"));
  avatarBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      avatarBtns.forEach((b) => b.classList.remove("is-selected"));
      btn.classList.add("is-selected");
      selectedIcon = btn.dataset.mmIcon || "💠";
      selectedBg = btn.dataset.mmBg || "#dff3ff";
    });
  });

  const moodBtns = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-mm-mood]"));
  moodBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      moodBtns.forEach((b) => b.classList.remove("is-selected"));
      btn.classList.add("is-selected");
      selectedMood = btn.dataset.mmMood || "💙 喜欢";
    });
  });

  root.querySelectorAll<HTMLButtonElement>("[data-mm-kaomoji]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!contentInput) return;
      const km = btn.dataset.mmKaomoji || "";
      const start = contentInput.selectionStart ?? contentInput.value.length;
      const end = contentInput.selectionEnd ?? contentInput.value.length;
      contentInput.value =
        contentInput.value.slice(0, start) + ` ${km} ` + contentInput.value.slice(end);
      contentInput.focus();
    });
  });

  replyCancel?.addEventListener("click", () => {
    replyParentId = null;
    if (replyBanner) replyBanner.hidden = true;
  });

  async function verifyAllSignatures(list: MomoComment[]) {
    verifiedSigIds.clear();
    await Promise.all(
      list.map(async (c) => {
        if (c.signature && c.public_key_jwk) {
          const ok = await verifyCommentSignature(
            canonicalizeForSig(c),
            c.signature,
            c.public_key_jwk
          );
          if (ok) verifiedSigIds.add(c.id);
        }
      })
    );
  }

  async function fetchComments(): Promise<MomoComment[]> {
    if (!isCloud) return loadLocalComments(threadKey);
    try {
      const url = `${supabaseUrl}/rest/v1/${tableName}?thread_key=eq.${encodeURIComponent(
        threadKey
      )}&order=created_at.asc`;
      const res = await fetch(url, {
        headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as MomoComment[];
    } catch {
      return loadLocalComments(threadKey);
    }
  }

  async function insertComment(entry: MomoComment): Promise<MomoComment> {
    if (!isCloud) {
      const current = loadLocalComments(threadKey);
      current.push(entry);
      saveLocalThreadComments(threadKey, current);
      return entry;
    }
    const res = await fetch(`${supabaseUrl}/rest/v1/${tableName}`, {
      method: "POST",
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify(entry),
    });
    if (!res.ok) throw new Error(`Cloud insert failed (${res.status})`);
    const rows = (await res.json()) as MomoComment[];
    return rows[0] || entry;
  }

  function createCommentNode(item: MomoComment, childrenMap: Map<string, MomoComment[]>): HTMLElement {
    const session = getCurrentSession();
    const isOwner = session.role === "owner";
    const likedSet = getLikedSet();

    const row = document.createElement("div");
    row.className = "momotalk-item";

    const avatar = document.createElement("div");
    avatar.className = "momotalk-avatar-bubble";
    avatar.style.background = item.avatar_bg || "#dff3ff";
    if (item.qq && /^\d{5,12}$/.test(item.qq)) {
      const img = document.createElement("img");
      img.src = `https://q1.qlogo.cn/g?b=qq&nk=${encodeURIComponent(item.qq)}&s=100`;
      img.alt = item.nickname;
      img.loading = "lazy";
      img.addEventListener("error", () => {
        avatar.textContent = item.avatar_icon || "💠";
      });
      avatar.appendChild(img);
    } else {
      avatar.textContent = item.avatar_icon || "💠";
    }

    const card = document.createElement("div");
    card.className = "momotalk-card";
    if (item.status === "pending") {
      card.style.borderStyle = "dashed";
      card.style.borderColor = "#f59e0b";
      card.style.background = "#fffdf5";
    }

    const meta = document.createElement("div");
    meta.className = "momotalk-meta";

    const authorWrap = document.createElement("div");
    authorWrap.className = "momotalk-author-wrap";

    const author = document.createElement("strong");
    author.className = "momotalk-author";
    author.textContent = item.nickname;
    authorWrap.appendChild(author);

    // Anti-spoofing: ONLY genuinely authenticated owner comments carry `is_author: true`
    if (item.is_author) {
      const badge = document.createElement("span");
      badge.className = "momotalk-sensei-badge";
      badge.textContent = "👑 站长认证";
      authorWrap.appendChild(badge);
    } else if (item.fingerprint && verifiedSigIds.has(item.id)) {
      const passChip = document.createElement("span");
      passChip.style.padding = "1px 7px";
      passChip.style.borderRadius = "999px";
      passChip.style.fontSize = "0.68rem";
      passChip.style.background = "#e0f2fe";
      passChip.style.color = "#0369a1";
      passChip.title = "ECDSA P-256 数字签名校验通过";
      passChip.textContent = `✓ 通行证 ${item.fingerprint}`;
      authorWrap.appendChild(passChip);
    }

    if (item.status === "pending") {
      const pend = document.createElement("span");
      pend.style.padding = "1px 7px";
      pend.style.borderRadius = "999px";
      pend.style.fontSize = "0.68rem";
      pend.style.background = "#fef3c7";
      pend.style.color = "#92400e";
      pend.textContent = "⏳ 待站长审核";
      authorWrap.appendChild(pend);
    } else if (item.status === "hidden") {
      const hid = document.createElement("span");
      hid.style.padding = "1px 7px";
      hid.style.borderRadius = "999px";
      hid.style.fontSize = "0.68rem";
      hid.style.background = "#fee2e2";
      hid.style.color = "#991b1b";
      hid.textContent = "👁 已隐藏";
      authorWrap.appendChild(hid);
    }

    if (item.mood) {
      const mood = document.createElement("span");
      mood.className = "momotalk-mood-tag";
      mood.textContent = item.mood;
      authorWrap.appendChild(mood);
    }

    const time = document.createElement("time");
    time.className = "momotalk-time";
    time.textContent = formatRelativeTime(item.created_at);

    meta.append(authorWrap, time);

    const text = document.createElement("p");
    text.className = "momotalk-text";
    renderFormattedText(text, item.content);

    const actions = document.createElement("div");
    actions.className = "momotalk-actions";

    const likeBtn = document.createElement("button");
    likeBtn.type = "button";
    likeBtn.className = `momotalk-act-btn ${likedSet.has(item.id) ? "is-liked" : ""}`;
    likeBtn.textContent = `♥ ${item.likes || 0}`;
    likeBtn.addEventListener("click", () => {
      const liked = getLikedSet();
      const already = liked.has(item.id);
      item.likes = Math.max(0, (item.likes || 0) + (already ? -1 : 1));
      if (already) liked.delete(item.id);
      else liked.add(item.id);
      saveLikedSet(liked);
      if (!isCloud) saveLocalThreadComments(threadKey, comments);
      renderList();
    });

    const replyBtn = document.createElement("button");
    replyBtn.type = "button";
    replyBtn.className = "momotalk-act-btn";
    replyBtn.textContent = "↩ 回复";
    replyBtn.addEventListener("click", () => {
      replyParentId = item.parent_id || item.id;
      if (replyBanner && replyText) {
        replyText.textContent = `正在回复 @${item.nickname}`;
        replyBanner.hidden = false;
      }
      contentInput?.focus();
    });

    actions.append(likeBtn, replyBtn);

    // Self-delete (only if cryptographic fingerprint matches current user!) OR Owner Moderation Suite
    const isOwnComment =
      session.role !== "guest" &&
      Boolean(item.fingerprint) &&
      item.fingerprint === session.fingerprint &&
      item.id !== "seed-arona-welcome";

    if (isOwner && item.id !== "seed-arona-welcome") {
      if (item.status === "pending" || item.status === "hidden") {
        const approveBtn = document.createElement("button");
        approveBtn.type = "button";
        approveBtn.className = "momotalk-act-btn";
        approveBtn.style.color = "#0d6838";
        approveBtn.textContent = "✓ 批准公开";
        approveBtn.addEventListener("click", () => {
          item.status = "approved";
          saveLocalThreadComments(threadKey, comments);
          recordAuditLog("info", "审核放行留言", `放行 @${item.nickname} 的留言 (${item.id})`);
          renderList();
          showToast("已批准并公开该留言 ✓");
        });
        actions.appendChild(approveBtn);
      } else {
        const hideBtn = document.createElement("button");
        hideBtn.type = "button";
        hideBtn.className = "momotalk-act-btn";
        hideBtn.textContent = "👁 隐藏";
        hideBtn.addEventListener("click", () => {
          item.status = "hidden";
          saveLocalThreadComments(threadKey, comments);
          recordAuditLog("warn", "隐藏留言", `已折叠隐藏 @${item.nickname} 的留言`);
          renderList();
          showToast("已隐藏该留言");
        });
        actions.appendChild(hideBtn);
      }

      if (item.fingerprint && !item.is_author && item.fingerprint !== "SYSTEM") {
        const banBtn = document.createElement("button");
        banBtn.type = "button";
        banBtn.className = "momotalk-act-btn";
        banBtn.style.color = "#b91c1c";
        banBtn.textContent = "🚫 封禁ID";
        banBtn.addEventListener("click", () => {
          const pol = loadSecurityPolicy();
          if (!pol.bannedFingerprints.includes(item.fingerprint!)) {
            pol.bannedFingerprints.push(item.fingerprint!);
            saveSecurityPolicy(pol);
          }
          recordAuditLog("block", "封禁通行证", `拉黑通行证 ${item.fingerprint} (@${item.nickname})`);
          showToast(`已封禁通行证 ${item.fingerprint}`);
        });
        actions.appendChild(banBtn);
      }
    }

    if (isOwner || isOwnComment) {
      if (item.id !== "seed-arona-welcome") {
        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "momotalk-act-btn";
        delBtn.textContent = "🗑 删除";
        delBtn.addEventListener("click", () => {
          comments = comments.filter((c) => c.id !== item.id && c.parent_id !== item.id);
          saveLocalThreadComments(threadKey, comments);
          recordAuditLog("warn", "删除留言", `删除 @${item.nickname} 的留言 (${item.id})`);
          renderList();
          showToast("留言已删除");
        });
        actions.appendChild(delBtn);
      }
    }

    card.append(meta, text, actions);

    const kids = childrenMap.get(item.id) || [];
    if (kids.length > 0) {
      const childBox = document.createElement("div");
      childBox.className = "momotalk-children";
      kids.forEach((child) => childBox.appendChild(createCommentNode(child, childrenMap)));
      card.appendChild(childBox);
    }

    row.append(avatar, card);
    return row;
  }

  function renderList() {
    if (!listEl) return;
    const session = getCurrentSession();
    const isOwner = session.role === "owner";
    const policy = loadSecurityPolicy();

    // Filter out hidden/quarantined/banned comments for normal visitors
    const visibleComments = comments.filter((c) => {
      if (isOwner) return true;
      if (c.fingerprint && policy.bannedFingerprints.includes(c.fingerprint)) return false;
      if (c.status === "hidden") return false;
      if (c.status === "pending") {
        return session.role !== "guest" && c.fingerprint === session.fingerprint;
      }
      return true;
    });

    if (countPill) countPill.textContent = `${visibleComments.length} 条通讯`;

    const topLevel: MomoComment[] = [];
    const childrenMap = new Map<string, MomoComment[]>();

    for (const c of visibleComments) {
      if (c.parent_id) {
        const arr = childrenMap.get(c.parent_id) || [];
        arr.push(c);
        childrenMap.set(c.parent_id, arr);
      } else {
        topLevel.push(c);
      }
    }

    const orderedRoot = [...topLevel].reverse();
    listEl.replaceChildren(...orderedRoot.map((item) => createCommentNode(item, childrenMap)));
  }

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const session = getCurrentSession();
    const nickname =
      session.role !== "guest" ? session.nickname : (nicknameInput?.value || "").trim();
    const qq = (qqInput?.value || "").trim();
    const content = (contentInput?.value || "").trim();
    const honeypot = honeypotInput?.value || "";

    if (submitBtn) submitBtn.disabled = true;
    try {
      // Run 6-Layer Security Gate Check!
      const gate = await evaluateCommentSecurityGate({ nickname, content, honeypot });
      if (!gate.allowed) {
        showToast(gate.reason || "留言未通过安全闸门");
        return;
      }

      const id = `mm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const createdAt = new Date().toISOString();

      let signature: string | undefined;
      let publicKeyJwk: JsonWebKey | undefined;
      let fingerprint = session.fingerprint;

      if (session.role !== "guest") {
        const signed = await signCommentPayload(
          canonicalizeForSig({ id, thread_key: threadKey, nickname, content, created_at: createdAt })
        );
        signature = signed.signature;
        publicKeyJwk = signed.publicKeyJwk;
        if (session.role === "visitor" && !fingerprint.startsWith("GH:")) {
          fingerprint = signed.fingerprint;
        }
      }

      const newItem: MomoComment = {
        id,
        thread_key: threadKey,
        parent_id: replyParentId,
        nickname,
        qq: /^\d{5,12}$/.test(qq) ? qq : "",
        avatar_icon: session.role === "owner" ? "👑" : selectedIcon,
        avatar_bg: session.role === "owner" ? "#fff3c4" : selectedBg,
        mood: selectedMood,
        content,
        likes: 0,
        is_author: session.role === "owner",
        status: gate.quarantine ? "pending" : "approved",
        fingerprint,
        signature,
        public_key_jwk: publicKeyJwk,
        created_at: createdAt,
      };

      const saved = await insertComment(newItem);
      if (signature) verifiedSigIds.add(saved.id);
      comments.push(saved);

      if (contentInput) contentInput.value = "";
      replyParentId = null;
      if (replyBanner) replyBanner.hidden = true;
      renderList();

      recordAuditLog(
        "info",
        gate.quarantine ? "新留言进入待审区" : "发布安全签名留言",
        `${nickname} 在 ${threadKey} 发送了一条留言`
      );
      showToast(
        gate.quarantine
          ? "⏳ 留言已提交，站长审核通过后将公开展示！"
          : "🛡️ 安全校验通过，MomoTalk 讯息已发送 ♪"
      );
    } catch {
      showToast("发送失败，请稍后重试");
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  fetchComments().then(async (rows) => {
    comments = rows;
    await verifyAllSignatures(comments);
    renderList();
  });
}
