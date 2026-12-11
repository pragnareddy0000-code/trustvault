import type { AuditDashboardTab } from "@/lib/audit/summary";
import type {
  AuditEntryItem,
  ExpiredShareItem,
  SessionAuditItem,
  UnifiedAuditRow,
} from "./AuditTable";

export interface UserSessionHistory {
  scoped: SessionAuditItem[];
  latestLogin: SessionAuditItem | null;
  previousLogin: SessionAuditItem | null;
  latestLogout: SessionAuditItem | null;
  previousLogout: SessionAuditItem | null;
}

const SENSITIVE_METADATA_KEYS =
  /token|password|secret|credential|cookie|authorization|private|key/i;

export function sanitizeAuditMetadata(
  metadata?: Record<string, unknown> | null
): Record<string, unknown> {
  if (!metadata || typeof metadata !== "object") return {};
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(metadata)) {
    if (SENSITIVE_METADATA_KEYS.test(k)) continue;
    clean[k] = v;
  }
  return clean;
}

export function formatSessionSource(
  metadata: Record<string, unknown>,
  action: string
): string {
  const source = typeof metadata?.source === "string" ? metadata.source : null;
  if (action === "login") {
    if (source === "auth_api_signup") return "Account registration";
    if (source === "auth_api_signin") return "Email sign-in";
    return "Session verified";
  }
  if (action === "logout") {
    if (source === "dashboard_signout") return "Dashboard sign-out";
    if (source === "auth_api_signout") return "Session sign-out";
    return "Signed out";
  }
  return "Account session";
}

export function formatLocalTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString();
}

const ALLOWED_ACTIONS = new Set([
  "view",
  "download",
  "upload",
  "share",
  "revoke",
  "login",
  "logout",
  "password_changed",
  "sessions_revoked",
  "audit_repaired",
  "delete",
]);

function formatActionLabel(row: AuditEntryItem): string {
  switch (row.action) {
    case "upload":
      return "Document Upload";
    case "view":
      return row.metadata?.viewOnceConsumed
        ? "Document Preview (View Once)"
        : "Document Preview";
    case "download":
      return "Document Download";
    case "share":
      return row.metadata?.change === "updated"
        ? "Share Updated"
        : "Document Share";
    case "revoke":
      return "Access Revoked";
    case "delete":
      return "Document Deletion";
    case "access_denied":
      return "Access Denied";
    case "login":
      return "Login";
    case "logout":
      return "Logout";
    case "login_failed":
      return "Failed Login";
    case "password_changed":
      return "Password Change";
    case "sessions_revoked":
      return "Sessions Revoked";
    case "audit_repaired":
      return "Audit Chain Repaired";
    default:
      return row.action;
  }
}

function formatAccountItemLabel(row: AuditEntryItem): string {
  switch (row.action) {
    case "login":
      return `Account session (${formatSessionSource(row.metadata, "login")})`;
    case "logout":
      return `Account session (${formatSessionSource(row.metadata, "logout")})`;
    case "login_failed":
      return "Failed authentication";
    case "password_changed":
      return "Account password";
    case "audit_repaired":
      return "Integrity checkpoint";
    case "sessions_revoked":
      return "Device sessions";
    default:
      return "Account event";
  }
}

export function buildUnifiedAuditRows(params: {
  entries: AuditEntryItem[];
  expiredShares: ExpiredShareItem[];
  activeTab: AuditDashboardTab | "all";
  query: string;
  eventFilter?: string;
  statusFilter?: string;
}): UnifiedAuditRow[] {
  const {
    entries,
    expiredShares,
    activeTab,
    query,
    eventFilter = "all",
    statusFilter = "all",
  } = params;

  const auditRows: UnifiedAuditRow[] = entries.map((row) => {
    const isDenied =
      row.action === "access_denied" || row.action === "login_failed";
    return {
      key: `audit-${row.seq}`,
      seq: row.seq,
      timestamp: row.createdAt,
      status: isDenied ? "Denied" : "Allowed",
      actionCode: row.action,
      actionLabel: formatActionLabel(row),
      item: row.documentTitle
        ? row.documentTitle
        : row.documentId
          ? "(deleted document)"
          : formatAccountItemLabel(row),
      user: row.actorEmail || row.actorId || "System",
      entryHash: row.entryHash,
      documentId: row.documentId,
      metadata: sanitizeAuditMetadata(row.metadata),
    };
  });

  const expiredRows: UnifiedAuditRow[] =
    activeTab === "protected" || activeTab === "all"
      ? expiredShares.map((s) => ({
          key: `expired-${s.id}-${s.expiresAt}`,
          seq: null,
          timestamp: s.expiresAt,
          status: "Expired",
          actionCode: "expired",
          actionLabel: "Share Expired",
          item: s.documentTitle || "(deleted document)",
          user: s.granteeEmail,
          entryHash: null,
          documentId: s.documentId,
          metadata: {
            permission: s.permission,
            expiredAt: s.expiresAt,
          },
        }))
      : [];

  let combined = [...auditRows, ...expiredRows].sort((a, b) => {
    const diff =
      new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
    return diff !== 0 ? diff : (b.seq ?? 0) - (a.seq ?? 0);
  });

  if (activeTab === "authorized") {
    combined = combined.filter((r) => ALLOWED_ACTIONS.has(r.actionCode));
  } else if (activeTab === "protected") {
    combined = combined.filter(
      (r) =>
        r.actionCode === "share" ||
        r.actionCode === "revoke" ||
        r.actionCode === "upload" ||
        r.actionCode === "expired"
    );
  } else if (activeTab === "alerts") {
    combined = combined.filter(
      (r) => r.actionCode === "access_denied" || r.actionCode === "login_failed"
    );
  }

  if (eventFilter !== "all") {
    combined = combined.filter((r) => r.actionCode === eventFilter);
  }

  if (statusFilter !== "all") {
    combined = combined.filter((r) => r.status === statusFilter);
  }

  const q = query.trim().toLowerCase();
  if (q) {
    combined = combined.filter(
      (r) =>
        r.item.toLowerCase().includes(q) ||
        r.user.toLowerCase().includes(q) ||
        r.actionLabel.toLowerCase().includes(q) ||
        (r.seq !== null && `#${r.seq}`.includes(q))
    );
  }

  return combined;
}

export function computeUserSessionHistory(
  sessionEvents: SessionAuditItem[],
  isAdmin: boolean,
  activeSessionEmail: string
): UserSessionHistory {
  const scoped =
    isAdmin && activeSessionEmail
      ? sessionEvents.filter(
          (ev) =>
            (ev.actorEmail || "").toLowerCase() ===
            activeSessionEmail.toLowerCase()
        )
      : sessionEvents;
  const logins = scoped.filter((ev) => ev.action === "login");
  const logouts = scoped.filter((ev) => ev.action === "logout");
  return {
    scoped,
    latestLogin: logins[0] ?? null,
    previousLogin: logins[1] ?? null,
    latestLogout: logouts[0] ?? null,
    previousLogout: logouts[1] ?? null,
  };
}
