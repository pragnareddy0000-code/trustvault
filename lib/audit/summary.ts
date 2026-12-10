import { sql } from "drizzle-orm";
import { db } from "@/db/client";
import type { AuthenticatedUser } from "@/lib/auth/current-user";

export type AuditSummaryRange = "7d" | "30d" | "90d";
export type AuditDashboardTab = "authorized" | "protected" | "alerts";

export interface AuditDailyPoint {
  date: string;
  allowed: number;
  denied: number;
}

export interface AuditEventTypeBreakdown {
  view: number;
  download: number;
  share: number;
  revoke: number;
  upload: number;
  login: number;
  denied: number;
}

export interface AuditSummaryResult {
  range: AuditSummaryRange;
  scope: "global" | "owner";
  totals: {
    allowed: number;
    denied: number;
    protectedDocuments: number;
    activeShares: number;
  };
  dailySeries: AuditDailyPoint[];
  byType: AuditEventTypeBreakdown;
}

export async function getAuditSummary(
  user: AuthenticatedUser,
  options: {
    range: AuditSummaryRange;
    documentId?: string;
  }
): Promise<AuditSummaryResult> {
  const isAdmin = user.role === "admin";
  const rangeDays =
    options.range === "7d" ? 7 : options.range === "90d" ? 90 : 30;
  const docId = options.documentId ?? null;

  // Scope filter: admins read global audit_log; non-admins read only events for documents they own.
  const auditScopeCondition = isAdmin
    ? docId
      ? sql`a.document_id = ${docId}::uuid`
      : sql`true`
    : docId
      ? sql`d.owner_id = ${user.id} AND a.document_id = ${docId}::uuid`
      : sql`d.owner_id = ${user.id}`;

  const docScopeCondition = isAdmin
    ? docId
      ? sql`d.id = ${docId}::uuid`
      : sql`true`
    : docId
      ? sql`d.owner_id = ${user.id} AND d.id = ${docId}::uuid`
      : sql`d.owner_id = ${user.id}`;

  const [totalsRow, protectedRow, activeSharesRow, seriesRes] =
    await Promise.all([
      db.execute<{
        allowed: string | number;
        denied: string | number;
        view_cnt: string | number;
        download_cnt: string | number;
        share_cnt: string | number;
        revoke_cnt: string | number;
        upload_cnt: string | number;
        login_cnt: string | number;
      }>(sql`
        SELECT
          COUNT(*) FILTER (
            WHERE a.action IN ('view', 'download', 'upload', 'share', 'revoke', 'login', 'logout')
          ) AS allowed,
          COUNT(*) FILTER (WHERE a.action = 'access_denied') AS denied,
          COUNT(*) FILTER (WHERE a.action = 'view') AS view_cnt,
          COUNT(*) FILTER (WHERE a.action = 'download') AS download_cnt,
          COUNT(*) FILTER (WHERE a.action = 'share') AS share_cnt,
          COUNT(*) FILTER (WHERE a.action = 'revoke') AS revoke_cnt,
          COUNT(*) FILTER (WHERE a.action = 'upload') AS upload_cnt,
          COUNT(*) FILTER (WHERE a.action = 'login') AS login_cnt
        FROM audit_log a
        LEFT JOIN documents d ON a.document_id = d.id
        WHERE a.created_at >= (date_trunc('day', now() AT TIME ZONE 'UTC') - make_interval(days => ${rangeDays - 1})) AT TIME ZONE 'UTC'
          AND ${auditScopeCondition}
      `),

      db.execute<{ cnt: string | number }>(sql`
        SELECT COUNT(*) AS cnt
        FROM documents d
        WHERE d.deleted_at IS NULL
          AND ${docScopeCondition}
      `),

      db.execute<{ cnt: string | number }>(sql`
        SELECT COUNT(*) AS cnt
        FROM shares s
        INNER JOIN documents d ON s.document_id = d.id
        WHERE d.deleted_at IS NULL
          AND s.revoked_at IS NULL
          AND (s.expires_at IS NULL OR s.expires_at > now())
          AND ${docScopeCondition}
      `),

      db.execute<{
        day: string;
        allowed: string | number;
        denied: string | number;
      }>(sql`
        WITH days AS (
          SELECT generate_series(
            date_trunc('day', now() AT TIME ZONE 'UTC') - make_interval(days => ${rangeDays - 1}),
            date_trunc('day', now() AT TIME ZONE 'UTC'),
            interval '1 day'
          ) AS day_utc
        ),
        counts AS (
          SELECT
            date_trunc('day', a.created_at AT TIME ZONE 'UTC') AS day_utc,
            COUNT(*) FILTER (
              WHERE a.action IN ('view', 'download', 'upload', 'share', 'revoke', 'login', 'logout')
            ) AS allowed,
            COUNT(*) FILTER (WHERE a.action = 'access_denied') AS denied
          FROM audit_log a
          LEFT JOIN documents d ON a.document_id = d.id
          WHERE a.created_at >= (date_trunc('day', now() AT TIME ZONE 'UTC') - make_interval(days => ${rangeDays - 1})) AT TIME ZONE 'UTC'
            AND ${auditScopeCondition}
          GROUP BY 1
        )
        SELECT
          to_char(days.day_utc, 'YYYY-MM-DD') AS day,
          COALESCE(counts.allowed, 0) AS allowed,
          COALESCE(counts.denied, 0) AS denied
        FROM days
        LEFT JOIN counts ON counts.day_utc = days.day_utc
        ORDER BY days.day_utc ASC
      `),
    ]);

  const agg = totalsRow.rows[0];
  const protectedCount = Number(protectedRow.rows[0]?.cnt ?? 0);
  const activeSharesCount = Number(activeSharesRow.rows[0]?.cnt ?? 0);

  return {
    range: options.range,
    scope: isAdmin ? "global" : "owner",
    totals: {
      allowed: Number(agg?.allowed ?? 0),
      denied: Number(agg?.denied ?? 0),
      protectedDocuments: protectedCount,
      activeShares: activeSharesCount,
    },
    dailySeries: seriesRes.rows.map((r) => ({
      date: r.day,
      allowed: Number(r.allowed ?? 0),
      denied: Number(r.denied ?? 0),
    })),
    byType: {
      view: Number(agg?.view_cnt ?? 0),
      download: Number(agg?.download_cnt ?? 0),
      share: Number(agg?.share_cnt ?? 0),
      revoke: Number(agg?.revoke_cnt ?? 0),
      upload: Number(agg?.upload_cnt ?? 0),
      login: Number(agg?.login_cnt ?? 0),
      denied: Number(agg?.denied ?? 0),
    },
  };
}
