import {
  clearAuditLogs,
  getCurrentSession,
  loadAuditLogs,
  loadSecurityPolicy,
  logoutSession,
  saveSecurityPolicy,
} from "./security";
import {
  loadAllLocalCommentThreads,
  saveLocalThreadComments,
} from "./momotalk-comments";

export function initSecurityConsole(showToast: (msg: string) => void) {
  const root = document.querySelector<HTMLElement>("#blogShell [data-security-console-root]");
  if (!root || root.dataset.initialized === "1") return;
  root.dataset.initialized = "1";

  const lockBtn = document.getElementById("secLockSessionBtn") as HTMLButtonElement | null;
  const kpiIdentity = document.getElementById("secKpiIdentity");
  const kpiGateMode = document.getElementById("secKpiGateMode");
  const kpiPendingCount = document.getElementById("secKpiPendingCount");
  const kpiBlockedCount = document.getElementById("secKpiBlockedCount");

  const accessSelect = document.getElementById("secCommentAccess") as HTMLSelectElement | null;
  const approvalCheck = document.getElementById("secRequireApproval") as HTMLInputElement | null;
  const cooldownInput = document.getElementById("secCooldown") as HTMLInputElement | null;
  const maxLinksInput = document.getElementById("secMaxLinks") as HTMLInputElement | null;
  const idleLockInput = document.getElementById("secIdleLock") as HTMLInputElement | null;
  const blockedWordsInput = document.getElementById(
    "secBlockedWords"
  ) as HTMLTextAreaElement | null;
  const savePolicyBtn = document.getElementById("secSavePolicyBtn") as HTMLButtonElement | null;

  const quarantineList = document.getElementById("secQuarantineList");
  const banInput = document.getElementById("secBanInput") as HTMLInputElement | null;
  const addBanBtn = document.getElementById("secAddBanBtn") as HTMLButtonElement | null;
  const bannedChips = document.getElementById("secBannedChips");

  const auditList = document.getElementById("secAuditList");
  const exportAuditBtn = document.getElementById("secExportAuditBtn") as HTMLButtonElement | null;
  const clearAuditBtn = document.getElementById("secClearAuditBtn") as HTMLButtonElement | null;

  function renderConsole() {
    const session = getCurrentSession();
    const policy = loadSecurityPolicy();
    const logs = loadAuditLogs();
    const threads = loadAllLocalCommentThreads();

    if (kpiIdentity) {
      kpiIdentity.textContent =
        session.role === "owner" ? `👑 ${session.nickname} (${session.fingerprint})` : "未授权";
    }
    if (kpiGateMode) {
      kpiGateMode.textContent =
        policy.commentAccess === "lockdown"
          ? "🔒 全站禁言"
          : policy.commentAccess === "pass_required"
            ? "🛡️ 通行证准入"
            : "🌐 开放+WAF";
    }

    if (accessSelect) accessSelect.value = policy.commentAccess;
    if (approvalCheck) approvalCheck.checked = policy.requireApproval;
    if (cooldownInput) cooldownInput.value = String(policy.cooldownSeconds);
    if (maxLinksInput) maxLinksInput.value = String(policy.maxLinksPerComment);
    if (idleLockInput) idleLockInput.value = String(policy.idleLockMinutes);
    if (blockedWordsInput) blockedWordsInput.value = policy.blockedKeywords.join(", ");

    // Pending / Hidden Moderation Queue
    const pendingItems: Array<{
      threadKey: string;
      id: string;
      nickname: string;
      fingerprint?: string;
      status: string;
      content: string;
    }> = [];

    threads.forEach(({ threadKey, comments }) => {
      comments.forEach((c) => {
        if (c.status === "pending" || c.status === "hidden") {
          pendingItems.push({
            threadKey,
            id: c.id,
            nickname: c.nickname,
            fingerprint: c.fingerprint,
            status: c.status,
            content: c.content,
          });
        }
      });
    });

    if (kpiPendingCount) kpiPendingCount.textContent = `${pendingItems.length} 条`;
    if (kpiBlockedCount) {
      const blocks = logs.filter((l) => l.level === "block").length;
      kpiBlockedCount.textContent = `${blocks} 次`;
    }

    if (quarantineList) {
      if (pendingItems.length === 0) {
        const empty = document.createElement("span");
        empty.style.fontSize = "0.84rem";
        empty.style.color = "var(--muted)";
        empty.textContent = "当前没有待审核或被隐藏的隔离留言 ✓";
        quarantineList.replaceChildren(empty);
      } else {
        quarantineList.replaceChildren(
          ...pendingItems.map((item) => {
            const box = document.createElement("div");
            box.style.padding = "10px 12px";
            box.style.border = "1px solid var(--line)";
            box.style.borderRadius = "10px";
            box.style.background = "#fffdf7";
            box.style.display = "grid";
            box.style.gap = "6px";

            const top = document.createElement("div");
            top.style.display = "flex";
            top.style.justifyContent = "space-between";
            top.style.fontSize = "0.8rem";
            top.innerHTML = `<strong>@${item.nickname} (${item.fingerprint || "GUEST"})</strong><span>[${
              item.status === "pending" ? "待审核" : "已隐藏"
            }] · ${item.threadKey}</span>`;

            const body = document.createElement("p");
            body.style.margin = "0";
            body.style.fontSize = "0.86rem";
            body.textContent = item.content;

            const acts = document.createElement("div");
            acts.style.display = "flex";
            acts.style.gap = "8px";

            const okBtn = document.createElement("button");
            okBtn.type = "button";
            okBtn.className = "studio-tool-btn";
            okBtn.textContent = "✓ 批准公开";
            okBtn.addEventListener("click", () => {
              const th = threads.find((t) => t.threadKey === item.threadKey);
              if (!th) return;
              const target = th.comments.find((c) => c.id === item.id);
              if (target) target.status = "approved";
              saveLocalThreadComments(item.threadKey, th.comments);
              renderConsole();
              showToast("留言已批准公开 ✓");
            });

            const rmBtn = document.createElement("button");
            rmBtn.type = "button";
            rmBtn.className = "studio-tool-btn";
            rmBtn.style.color = "#b91c1c";
            rmBtn.textContent = "🗑 驳回删除";
            rmBtn.addEventListener("click", () => {
              const th = threads.find((t) => t.threadKey === item.threadKey);
              if (!th) return;
              const next = th.comments.filter((c) => c.id !== item.id);
              saveLocalThreadComments(item.threadKey, next);
              renderConsole();
              showToast("已永久移除该隔离留言");
            });

            acts.append(okBtn, rmBtn);
            box.append(top, body, acts);
            return box;
          })
        );
      }
    }

    // Banned Fingerprints Chips
    if (bannedChips) {
      if (policy.bannedFingerprints.length === 0) {
        const none = document.createElement("span");
        none.style.fontSize = "0.82rem";
        none.style.color = "var(--muted)";
        none.textContent = "暂无被封禁的通行证指纹";
        bannedChips.replaceChildren(none);
      } else {
        bannedChips.replaceChildren(
          ...policy.bannedFingerprints.map((fp) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "tag-chip";
            btn.style.background = "#fee2e2";
            btn.style.color = "#991b1b";
            btn.textContent = `🚫 ${fp} × 点击解封`;
            btn.addEventListener("click", () => {
              const p = loadSecurityPolicy();
              p.bannedFingerprints = p.bannedFingerprints.filter((x) => x !== fp);
              saveSecurityPolicy(p);
              renderConsole();
              showToast(`已解除对 ${fp} 的封禁`);
            });
            return btn;
          })
        );
      }
    }

    // Audit Logs
    if (auditList) {
      if (logs.length === 0) {
        const empty = document.createElement("div");
        empty.style.padding = "16px";
        empty.style.fontSize = "0.85rem";
        empty.style.color = "var(--muted)";
        empty.textContent = "暂无安全审计记录。";
        auditList.replaceChildren(empty);
      } else {
        auditList.replaceChildren(
          ...logs.map((log) => {
            const row = document.createElement("div");
            row.className = "audit-row";

            const time = document.createElement("span");
            time.style.color = "var(--muted)";
            time.textContent = new Date(log.time).toLocaleString("zh-CN", { hour12: false });

            const badge = document.createElement("span");
            badge.className = `audit-badge level-${log.level}`;
            badge.textContent =
              log.level === "block" ? "拦截 BLOCK" : log.level === "warn" ? "告警 WARN" : "正常 INFO";

            const act = document.createElement("strong");
            act.textContent = log.action;

            const det = document.createElement("span");
            det.textContent = `[${log.actor}] ${log.detail}`;

            row.append(time, badge, act, det);
            return row;
          })
        );
      }
    }
  }

  savePolicyBtn?.addEventListener("click", () => {
    const cur = loadSecurityPolicy();
    const words = (blockedWordsInput?.value || "")
      .split(/[,，\n]/)
      .map((s) => s.trim())
      .filter(Boolean);

    saveSecurityPolicy({
      ...cur,
      commentAccess:
        (accessSelect?.value as "pass_required" | "open_guarded" | "lockdown") || "pass_required",
      requireApproval: Boolean(approvalCheck?.checked),
      cooldownSeconds: Number(cooldownInput?.value || 15),
      maxLinksPerComment: Number(maxLinksInput?.value || 1),
      idleLockMinutes: Number(idleLockInput?.value || 30),
      blockedKeywords: words,
    });
    renderConsole();
    showToast("🛡️ 全站安全与留言闸门策略已更新生效！");
  });

  addBanBtn?.addEventListener("click", () => {
    const fp = (banInput?.value || "").trim().toUpperCase();
    if (!fp) return;
    const pol = loadSecurityPolicy();
    if (!pol.bannedFingerprints.includes(fp)) {
      pol.bannedFingerprints.push(fp);
      saveSecurityPolicy(pol);
    }
    if (banInput) banInput.value = "";
    renderConsole();
    showToast(`已将 ${fp} 加入封禁名单`);
  });

  lockBtn?.addEventListener("click", () => {
    logoutSession();
    showToast("🔒 站长管理会话已安全锁定");
  });

  exportAuditBtn?.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(loadAuditLogs(), null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `schale-security-audit-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });

  clearAuditBtn?.addEventListener("click", () => {
    clearAuditLogs();
    renderConsole();
    showToast("已清空安全审计日志");
  });

  window.addEventListener("kb:auth-changed", renderConsole);
  window.addEventListener("kb:security-updated", renderConsole);
  renderConsole();
}
