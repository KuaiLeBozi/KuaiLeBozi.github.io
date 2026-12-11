export type AuthRole = "guest" | "visitor" | "owner";

export interface AuthSession {
  role: AuthRole;
  nickname: string;
  fingerprint: string; // Cryptographic ID e.g. "#8A3F" or "GH:KuaiLeBozi"
  avatarIcon: string;
  avatarBg: string;
  githubLogin?: string;
  publicKeyJwk?: JsonWebKey;
  expiresAt: number;
}

export interface SecurityPolicy {
  commentAccess: "pass_required" | "open_guarded" | "lockdown";
  requireApproval: boolean;
  cooldownSeconds: number;
  maxLinksPerComment: number;
  idleLockMinutes: number;
  blockedKeywords: string[];
  bannedFingerprints: string[];
}

export interface AuditLogEntry {
  id: string;
  time: string;
  level: "info" | "warn" | "block";
  action: string;
  actor: string;
  detail: string;
}

const SESSION_KEY = "kb_sec_session_v1";
const VISITOR_KEYPAIR_KEY = "kb_sec_ecdsa_keypair_v1";
const OWNER_VAULT_KEY = "kb_sec_owner_vault_v1";
const POLICY_KEY = "kb_sec_policy_v1";
const AUDIT_LOG_KEY = "kb_sec_audit_v1";
const RATE_STATE_KEY = "kb_sec_ratelimit_v1";

// In-memory decrypted GitHub PAT (never persisted in plaintext to localStorage!)
let memoryOwnerGithubToken = "";

const RESERVED_ADMIN_NAMES = [
  "kuailebozi",
  "admin",
  "administrator",
  "owner",
  "root",
  "站长",
  "管理员",
  "博主",
  "阿罗娜",
  "arona",
  "schale",
  "schale os",
];

const DEFAULT_BLOCKED_KEYWORDS = [
  "博彩",
  "赌博",
  "代孕",
  "办证",
  "刷单",
  "裸聊",
  "外挂出售",
  "免费领钱",
  "telegram群",
  "casino",
  "viagra",
];

export function isLocalhostEnv(): boolean {
  if (typeof window === "undefined") return false;
  const h = window.location.hostname;
  return h === "127.0.0.1" || h === "localhost" || h === "::1";
}

/* ==========================================================================
   1. Security Audit Logger
   ========================================================================== */
export function loadAuditLogs(): AuditLogEntry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(AUDIT_LOG_KEY) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function recordAuditLog(
  level: AuditLogEntry["level"],
  action: string,
  detail: string,
  actor?: string
) {
  try {
    const cur = getCurrentSession();
    const list = loadAuditLogs();
    list.unshift({
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      time: new Date().toISOString(),
      level,
      action,
      actor: actor || (cur.role === "guest" ? "未登录访客" : `${cur.nickname} (${cur.fingerprint})`),
      detail,
    });
    localStorage.setItem(AUDIT_LOG_KEY, JSON.stringify(list.slice(0, 120)));
  } catch {
    // ignore quota issues
  }
}

export function clearAuditLogs() {
  localStorage.removeItem(AUDIT_LOG_KEY);
}

/* ==========================================================================
   2. Site Security Policy Configuration
   ========================================================================== */
export function loadSecurityPolicy(): SecurityPolicy {
  const defaults: SecurityPolicy = {
    commentAccess: "pass_required",
    requireApproval: false,
    cooldownSeconds: 15,
    maxLinksPerComment: 1,
    idleLockMinutes: 30,
    blockedKeywords: DEFAULT_BLOCKED_KEYWORDS,
    bannedFingerprints: [],
  };
  try {
    const raw = JSON.parse(localStorage.getItem(POLICY_KEY) || "null");
    if (!raw || typeof raw !== "object") return defaults;
    return {
      commentAccess:
        raw.commentAccess === "open_guarded" || raw.commentAccess === "lockdown"
          ? raw.commentAccess
          : "pass_required",
      requireApproval: Boolean(raw.requireApproval),
      cooldownSeconds: Number.isFinite(raw.cooldownSeconds)
        ? Math.max(0, Math.min(300, Number(raw.cooldownSeconds)))
        : 15,
      maxLinksPerComment: Number.isFinite(raw.maxLinksPerComment)
        ? Math.max(0, Math.min(5, Number(raw.maxLinksPerComment)))
        : 1,
      idleLockMinutes: Number.isFinite(raw.idleLockMinutes)
        ? Math.max(5, Math.min(240, Number(raw.idleLockMinutes)))
        : 30,
      blockedKeywords: Array.isArray(raw.blockedKeywords)
        ? raw.blockedKeywords.map(String).filter(Boolean)
        : DEFAULT_BLOCKED_KEYWORDS,
      bannedFingerprints: Array.isArray(raw.bannedFingerprints)
        ? raw.bannedFingerprints.map(String).filter(Boolean)
        : [],
    };
  } catch {
    return defaults;
  }
}

export function saveSecurityPolicy(policy: SecurityPolicy) {
  localStorage.setItem(POLICY_KEY, JSON.stringify(policy));
  recordAuditLog("info", "更新安全策略", `准入=${policy.commentAccess}, 先审后发=${policy.requireApproval}`);
  window.dispatchEvent(new CustomEvent("kb:security-updated"));
}

/* ==========================================================================
   3. Web Crypto Primitives (SHA-256, AES-256-GCM Token Vault, ECDSA P-256 Pass)
   ========================================================================== */
function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

export async function sha256Hex(text: string): Promise<string> {
  const buf = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return bytesToHex(new Uint8Array(digest));
}

async function deriveVaultAesKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt as unknown as BufferSource,
      iterations: 150000,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export function hasEncryptedOwnerVault(): boolean {
  try {
    return Boolean(localStorage.getItem(OWNER_VAULT_KEY));
  } catch {
    return false;
  }
}

export async function sealOwnerTokenInVault(token: string, passphrase: string): Promise<void> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveVaultAesKey(passphrase, salt);
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv as unknown as BufferSource },
    key,
    new TextEncoder().encode(token)
  );
  const payload = {
    v: 1,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(cipher)),
  };
  localStorage.setItem(OWNER_VAULT_KEY, JSON.stringify(payload));
  // Remove any legacy plaintext token from pre-security version
  localStorage.removeItem("kb_studio_gh_token");
}

export async function unlockOwnerTokenFromVault(passphrase: string): Promise<string> {
  const raw = localStorage.getItem(OWNER_VAULT_KEY);
  if (!raw) throw new Error("未找到加密保险箱，请先使用 GitHub Token 初始化登录");
  const payload = JSON.parse(raw) as { salt: string; iv: string; ct: string };
  const salt = base64ToBytes(payload.salt);
  const iv = base64ToBytes(payload.iv);
  const ct = base64ToBytes(payload.ct);
  const key = await deriveVaultAesKey(passphrase, salt);
  const plainBuf = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: iv as unknown as BufferSource },
    key,
    ct as unknown as BufferSource
  );
  return new TextDecoder().decode(plainBuf);
}

export function clearOwnerVault() {
  localStorage.removeItem(OWNER_VAULT_KEY);
  localStorage.removeItem("kb_studio_gh_token");
}

/**
 * ECDSA P-256 Keypair for Visitor Digital Pass (沙勒数字通行证)
 */
async function getOrCreateVisitorKeypair(): Promise<{
  publicKeyJwk: JsonWebKey;
  privateKeyJwk: JsonWebKey;
  fingerprint: string;
}> {
  try {
    const cached = JSON.parse(localStorage.getItem(VISITOR_KEYPAIR_KEY) || "null");
    if (cached?.publicKeyJwk && cached?.privateKeyJwk && cached?.fingerprint) {
      return cached;
    }
  } catch {
    // regenerate below
  }

  const kp = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"]
  );
  const publicKeyJwk = await crypto.subtle.exportKey("jwk", kp.publicKey);
  const privateKeyJwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
  const hash = await sha256Hex(`${publicKeyJwk.x || ""}:${publicKeyJwk.y || ""}`);
  const fingerprint = `#${hash.slice(0, 6).toUpperCase()}`;

  const bundle = { publicKeyJwk, privateKeyJwk, fingerprint };
  localStorage.setItem(VISITOR_KEYPAIR_KEY, JSON.stringify(bundle));
  return bundle;
}

export async function signCommentPayload(canonicalText: string): Promise<{
  signature: string;
  publicKeyJwk: JsonWebKey;
  fingerprint: string;
}> {
  const { publicKeyJwk, privateKeyJwk, fingerprint } = await getOrCreateVisitorKeypair();
  const privKey = await crypto.subtle.importKey(
    "jwk",
    privateKeyJwk,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"]
  );
  const sigBuf = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    privKey,
    new TextEncoder().encode(canonicalText)
  );
  return {
    signature: bytesToBase64(new Uint8Array(sigBuf)),
    publicKeyJwk,
    fingerprint,
  };
}

export async function verifyCommentSignature(
  canonicalText: string,
  signatureB64?: string,
  publicKeyJwk?: JsonWebKey
): Promise<boolean> {
  if (!signatureB64 || !publicKeyJwk) return false;
  try {
    const pubKey = await crypto.subtle.importKey(
      "jwk",
      publicKeyJwk,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"]
    );
    const sigBytes = base64ToBytes(signatureB64);
    return await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      pubKey,
      sigBytes as unknown as BufferSource,
      new TextEncoder().encode(canonicalText)
    );
  } catch {
    return false;
  }
}

/* ==========================================================================
   4. Session & RBAC Management
   ========================================================================== */
export function getOwnerGithubToken(): string {
  return memoryOwnerGithubToken;
}

export function getCurrentSession(): AuthSession {
  const guest: AuthSession = {
    role: "guest",
    nickname: "未登录访客",
    fingerprint: "GUEST",
    avatarIcon: "💠",
    avatarBg: "#dff3ff",
    expiresAt: 0,
  };
  try {
    const raw = JSON.parse(sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY) || "null");
    if (!raw || typeof raw !== "object" || !raw.role) return guest;
    if (raw.expiresAt && Date.now() > raw.expiresAt) {
      logoutSession(true);
      return guest;
    }
    // Production safety invariant: on non-localhost, owner role requires verified GitHub token in memory
    // or active sessionStorage owner grant
    if (raw.role === "owner" && !isLocalhostEnv() && !sessionStorage.getItem(SESSION_KEY)) {
      return guest;
    }
    return raw as AuthSession;
  } catch {
    return guest;
  }
}

function persistSession(session: AuthSession) {
  const serialized = JSON.stringify(session);
  sessionStorage.setItem(SESSION_KEY, serialized);
  if (session.role === "visitor") {
    localStorage.setItem(SESSION_KEY, serialized);
  } else {
    // Never leave persistent unlocked owner session in localStorage across browser restarts
    localStorage.removeItem(SESSION_KEY);
  }
  syncAuthDomAttributes();
  window.dispatchEvent(new CustomEvent("kb:auth-changed", { detail: session }));
}

export function touchSessionActivity() {
  const cur = getCurrentSession();
  if (cur.role === "owner") {
    const policy = loadSecurityPolicy();
    cur.expiresAt = Date.now() + policy.idleLockMinutes * 60 * 1000;
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(cur));
  }
}

export function logoutSession(silent = false) {
  const prev = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
  memoryOwnerGithubToken = "";
  sessionStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(SESSION_KEY);
  if (prev && !silent) {
    recordAuditLog("info", "退出登录", "会话已安全注销并清理内存凭证", "System");
  }
  syncAuthDomAttributes();
  window.dispatchEvent(new CustomEvent("kb:auth-changed"));
}

export function isReservedAdminNickname(name: string): boolean {
  const norm = name.trim().toLowerCase();
  return RESERVED_ADMIN_NAMES.some((r) => norm === r || norm.includes("kuailebozi") || norm.includes("站长"));
}

/**
 * Visitor Login: Issues/loads cryptographic ECDSA P-256 Visitor Pass
 */
export async function loginWithVisitorPass(
  nickname: string,
  avatarIcon = "💠",
  avatarBg = "#dff3ff"
): Promise<AuthSession> {
  const clean = nickname.trim();
  if (clean.length < 2 || clean.length > 24) {
    throw new Error("通行证昵称长度需在 2 ~ 24 个字符之间");
  }
  if (isReservedAdminNickname(clean)) {
    recordAuditLog("block", "昵称防冒充拦截", `试图注册受保护的管理员名称: ${clean}`, clean);
    throw new Error("该名称为站长保留标识，请换一个可爱的访客昵称～");
  }

  const { publicKeyJwk, fingerprint } = await getOrCreateVisitorKeypair();
  const policy = loadSecurityPolicy();
  if (policy.bannedFingerprints.includes(fingerprint)) {
    recordAuditLog("block", "黑名单拒绝登录", `被封禁指纹尝试激活通行证: ${fingerprint}`, clean);
    throw new Error(`通行证 ${fingerprint} 已被站长限制发言`);
  }

  const session: AuthSession = {
    role: "visitor",
    nickname: clean,
    fingerprint,
    avatarIcon,
    avatarBg,
    publicKeyJwk,
    expiresAt: Date.now() + 7 * 24 * 3600 * 1000,
  };
  persistSession(session);
  recordAuditLog("info", "签发访客通行证", `访客 ${clean} (${fingerprint}) 已激活 ECDSA 签名通行证`, clean);
  return session;
}

/**
 * Owner / GitHub Login: Verifies token against GitHub REST API & checks repository push rights
 */
export async function loginWithGithubToken(
  token: string,
  ownerRepo = "KuaiLeBozi/KuaiLeBozi.github.io",
  expectedOwner = "KuaiLeBozi",
  vaultPassphrase?: string
): Promise<AuthSession> {
  const cleanToken = token.trim();
  if (!cleanToken) throw new Error("请输入 GitHub Personal Access Token");

  const userRes = await fetch("https://api.github.com/user", {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${cleanToken}`,
    },
  });
  if (!userRes.ok) {
    recordAuditLog("warn", "GitHub 认证失败", `API 返回状态码 HTTP ${userRes.status}`, "Unknown");
    throw new Error("GitHub Token 无效或已过期");
  }

  const user = (await userRes.json()) as { login: string };
  const isOwnerMatch = user.login.toLowerCase() === expectedOwner.toLowerCase();

  let hasRepoPush = false;
  if (isOwnerMatch) {
    try {
      const repoRes = await fetch(`https://api.github.com/repos/${ownerRepo}`, {
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${cleanToken}`,
        },
      });
      if (repoRes.ok) {
        const repoData = (await repoRes.json()) as { permissions?: { push?: boolean; admin?: boolean } };
        hasRepoPush = Boolean(repoData.permissions?.push || repoData.permissions?.admin);
      }
    } catch {
      // network fallback
    }
  }

  const policy = loadSecurityPolicy();

  if (isOwnerMatch) {
    memoryOwnerGithubToken = cleanToken;
    if (vaultPassphrase && vaultPassphrase.length >= 4) {
      await sealOwnerTokenInVault(cleanToken, vaultPassphrase);
    }
    const session: AuthSession = {
      role: "owner",
      nickname: "KuaileBozi",
      fingerprint: `GH:${user.login}`,
      avatarIcon: "👑",
      avatarBg: "#fff3c4",
      githubLogin: user.login,
      expiresAt: Date.now() + policy.idleLockMinutes * 60 * 1000,
    };
    persistSession(session);
    recordAuditLog(
      "info",
      "站长认证登录",
      `通过 GitHub @${user.login} 认证 (仓库写权限: ${hasRepoPush ? "已确认" : "只读"})`,
      `KuaileBozi (GH:${user.login})`
    );
    return session;
  }

  // Verified non-owner GitHub user -> VISITOR role with verified GitHub badge
  const { publicKeyJwk } = await getOrCreateVisitorKeypair();
  const session: AuthSession = {
    role: "visitor",
    nickname: user.login,
    fingerprint: `GH:${user.login}`,
    avatarIcon: "🐙",
    avatarBg: "#e6f4ff",
    githubLogin: user.login,
    publicKeyJwk,
    expiresAt: Date.now() + 24 * 3600 * 1000,
  };
  persistSession(session);
  recordAuditLog("info", "GitHub 访客登录", `GitHub 用户 @${user.login} 登录为认证访客`, user.login);
  return session;
}

/**
 * Localhost-Only Development Owner Login (strictly disabled on production domain!)
 */
export function loginLocalhostDevOwner(): AuthSession {
  if (!isLocalhostEnv()) {
    recordAuditLog("block", "拒绝本地调试登录", "非 localhost 环境禁止使用本地调试权限");
    throw new Error("安全策略拦截：本地预览管理模式仅允许在 127.0.0.1 / localhost 使用！");
  }
  const policy = loadSecurityPolicy();
  const session: AuthSession = {
    role: "owner",
    nickname: "KuaileBozi",
    fingerprint: "LOCAL:OWNER",
    avatarIcon: "👑",
    avatarBg: "#fff3c4",
    expiresAt: Date.now() + policy.idleLockMinutes * 60 * 1000,
  };
  persistSession(session);
  recordAuditLog("info", "本地站长解锁", "在 127.0.0.1 本地环境激活站长管理权限", "KuaileBozi (LOCAL)");
  return session;
}

export function syncAuthDomAttributes() {
  if (typeof document === "undefined") return;
  const session = getCurrentSession();
  document.body.dataset.authRole = session.role;
}

/* ==========================================================================
   5. Multi-Layer Comment Security Gate (留言安全闸门: WAF + Rate Limit + Policy)
   ========================================================================== */
export interface GateCheckResult {
  allowed: boolean;
  quarantine: boolean;
  reason?: string;
}

export async function evaluateCommentSecurityGate(input: {
  nickname: string;
  content: string;
  honeypot?: string;
}): Promise<GateCheckResult> {
  const session = getCurrentSession();
  const policy = loadSecurityPolicy();

  // Layer 1: Invisible Honeypot Bot Trap
  if (input.honeypot && input.honeypot.trim() !== "") {
    recordAuditLog("block", "蜜罐捕获机器人", "隐藏诱饵字段被自动填充，已静默拦截");
    return { allowed: false, quarantine: false, reason: "安全闸门拦截：异常自动化提交请求" };
  }

  // Layer 2: Global Lockdown & Role Permission Check
  if (policy.commentAccess === "lockdown" && session.role !== "owner") {
    recordAuditLog("block", "禁言维护期拦截", "全站留言板当前处于维护只读状态");
    return { allowed: false, quarantine: false, reason: "留言安全闸门：当前处于站长维护禁言期，暂不接收新留言" };
  }

  if (policy.commentAccess === "pass_required" && session.role === "guest") {
    return {
      allowed: false,
      quarantine: false,
      reason: "留言安全闸门：请先点击右上角或下方「领取/登录沙勒通行证」后再发言～",
    };
  }

  // Layer 3: Ban List & Admin Handle Anti-Spoofing
  if (policy.bannedFingerprints.includes(session.fingerprint)) {
    recordAuditLog("block", "封禁名单拦截", `黑名单通行证 ${session.fingerprint} 尝试留言`);
    return { allowed: false, quarantine: false, reason: `安全闸门拦截：通行证 ${session.fingerprint} 已被限制发言` };
  }

  if (session.role !== "owner" && isReservedAdminNickname(input.nickname)) {
    recordAuditLog("block", "防冒充闸门拦截", `非站长尝试使用保留昵称: ${input.nickname}`);
    return { allowed: false, quarantine: false, reason: "安全闸门拦截：该昵称为站长保留标识，请更换昵称" };
  }

  // Layer 4: WAF Content Firewall (XSS / Injection / Link Spam / Blocked Keywords)
  const raw = input.content.trim();
  if (raw.length < 2 || raw.length > 1000) {
    return { allowed: false, quarantine: false, reason: "留言长度需在 2 ~ 1000 字之间" };
  }

  const dangerousPattern =
    /<\s*\/?\s*(?:script|iframe|object|embed|svg|form|meta|link|style|base)\b|javascript\s*:|vbscript\s*:|data\s*:\s*text\/html|\bon(?:error|load|click|mouseover|focus|toggle)\s*=/i;
  if (dangerousPattern.test(raw) || dangerousPattern.test(input.nickname)) {
    recordAuditLog("block", "WAF 注入攻击拦截", `检测到疑似 XSS/HTML 注入载荷: ${raw.slice(0, 60)}`);
    return { allowed: false, quarantine: false, reason: "留言安全闸门拦截：检测到危险脚本或 HTML 注入特征！" };
  }

  const urlMatches = raw.match(/https?:\/\/[^\s)]+/gi) || [];
  if (session.role !== "owner" && urlMatches.length > policy.maxLinksPerComment) {
    recordAuditLog("block", "外链防刷拦截", `单条留言包含 ${urlMatches.length} 个外链（上限 ${policy.maxLinksPerComment}）`);
    return {
      allowed: false,
      quarantine: false,
      reason: `留言安全闸门：为防止垃圾广告，单条留言最多允许包含 ${policy.maxLinksPerComment} 个外部链接`,
    };
  }

  const lowerContent = `${input.nickname} ${raw}`.toLowerCase();
  const hitWord = policy.blockedKeywords.find((w) => w && lowerContent.includes(w.toLowerCase()));
  if (session.role !== "owner" && hitWord) {
    recordAuditLog("block", "敏感词防火墙拦截", `命中屏蔽词规则: "${hitWord}"`);
    return { allowed: false, quarantine: false, reason: "留言安全闸门拦截：内容包含受限或垃圾广告词汇" };
  }

  // Layer 5: Sliding-Window Rate Limiter & Duplicate Hash Check (Owner exempt)
  if (session.role !== "owner") {
    const contentHash = await sha256Hex(raw.toLowerCase().replace(/\s+/g, ""));
    let rateState: { lastAt: number; recentTimestamps: number[]; lastHash: string } = {
      lastAt: 0,
      recentTimestamps: [],
      lastHash: "",
    };
    try {
      const parsed = JSON.parse(localStorage.getItem(RATE_STATE_KEY) || "null");
      if (parsed && typeof parsed === "object") rateState = parsed;
    } catch {
      // ignore
    }

    const now = Date.now();
    if (rateState.lastHash === contentHash && now - rateState.lastAt < 10 * 60 * 1000) {
      recordAuditLog("warn", "重复灌水拦截", "短时间内提交完全相同内容的留言");
      return { allowed: false, quarantine: false, reason: "留言安全闸门：请勿重复发送相同内容的留言～" };
    }

    const waitMs = policy.cooldownSeconds * 1000 - (now - rateState.lastAt);
    if (waitMs > 0) {
      return {
        allowed: false,
        quarantine: false,
        reason: `发言太快啦，请等待 ${Math.ceil(waitMs / 1000)} 秒冷却后再发送～`,
      };
    }

    const oneHourAgo = now - 3600 * 1000;
    const recent = (rateState.recentTimestamps || []).filter((t) => t > oneHourAgo);
    if (recent.length >= 12) {
      recordAuditLog("block", "频控洪峰拦截", "单小时留言次数超过上限 (12 条/小时)");
      return { allowed: false, quarantine: false, reason: "留言安全闸门：1 小时内发言次数已达上限，请稍后再试" };
    }

    recent.push(now);
    localStorage.setItem(
      RATE_STATE_KEY,
      JSON.stringify({ lastAt: now, recentTimestamps: recent, lastHash: contentHash })
    );
  }

  return {
    allowed: true,
    quarantine: session.role !== "owner" && policy.requireApproval,
  };
}

/* ==========================================================================
   6. Strict DOM Whitelist XSS Sanitizer for Rich Blog HTML
   ========================================================================== */
const ALLOWED_TAGS = new Set([
  "P", "H1", "H2", "H3", "H4", "STRONG", "B", "EM", "I", "U", "S", "DEL",
  "CODE", "PRE", "BLOCKQUOTE", "UL", "OL", "LI", "TABLE", "THEAD", "TBODY",
  "TR", "TH", "TD", "HR", "BR", "SPAN", "MARK", "FIGURE", "FIGCAPTION",
  "IMG", "A", "DIV", "DETAILS", "SUMMARY", "INPUT", "KBD", "SUB", "SUP",
  // KaTeX MathML & HTML rendering nodes
  "MATH", "SEMANTICS", "MROW", "MI", "MN", "MO", "MSUP", "MSUB", "MSUBSUP",
  "MFRAC", "MSQRT", "MROOT", "MOVER", "MUNDER", "MUNDEROVER", "MTABLE",
  "MTR", "MTD", "MTEXT", "MSPACE", "ANNOTATION", "SVG", "PATH", "LINE", "G", "RECT",
]);

const ALLOWED_ATTRS = new Set([
  "class", "style", "href", "src", "alt", "title", "target", "rel",
  "type", "checked", "disabled", "open", "colspan", "rowspan",
  "aria-hidden", "xmlns", "viewbox", "width", "height", "d",
  "x1", "x2", "y1", "y2", "fill", "stroke", "stroke-width", "encoding",
]);

function isSafeUrl(raw: string, allowDataImage = false): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/") || trimmed.startsWith("#") || trimmed.startsWith("./")) {
    return !trimmed.startsWith("//");
  }
  if (allowDataImage && /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(trimmed)) {
    return true;
  }
  try {
    const u = new URL(trimmed, window.location.origin);
    return u.protocol === "https:" || u.protocol === "http:" || u.protocol === "mailto:";
  } catch {
    return false;
  }
}

export function sanitizeRichHtml(dirtyHtml: string): string {
  if (typeof DOMParser === "undefined") return dirtyHtml;
  const doc = new DOMParser().parseFromString(`<div>${dirtyHtml}</div>`, "text/html");
  const root = doc.body.firstElementChild;
  if (!root) return "";

  function cleanNode(node: Node) {
    const children = Array.from(node.childNodes);
    for (const child of children) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as Element;
        if (!ALLOWED_TAGS.has(el.tagName.toUpperCase())) {
          el.remove();
          continue;
        }

        // Restrict <input> strictly to disabled checkboxes for Markdown task lists
        if (el.tagName.toUpperCase() === "INPUT") {
          if (el.getAttribute("type") !== "checkbox") {
            el.remove();
            continue;
          }
          el.setAttribute("disabled", "");
        }

        for (const attr of Array.from(el.attributes)) {
          const name = attr.name.toLowerCase();
          const val = attr.value;
          if (name.startsWith("on") || !ALLOWED_ATTRS.has(name)) {
            el.removeAttribute(attr.name);
            continue;
          }
          if (name === "href" && !isSafeUrl(val, false)) {
            el.removeAttribute(attr.name);
            continue;
          }
          if (name === "src" && !isSafeUrl(val, el.tagName.toUpperCase() === "IMG")) {
            el.removeAttribute(attr.name);
            continue;
          }
          if (name === "style" && /(?:expression\s*\(|javascript\s*:|url\s*\()/i.test(val)) {
            el.removeAttribute(attr.name);
          }
        }

        if (el.tagName.toUpperCase() === "A") {
          el.setAttribute("rel", "noopener noreferrer ugc");
        }

        cleanNode(el);
      } else if (child.nodeType === Node.COMMENT_NODE) {
        child.remove();
      }
    }
  }

  cleanNode(root);
  return root.innerHTML;
}
