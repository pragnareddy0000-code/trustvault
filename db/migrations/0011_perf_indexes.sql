-- 0011_perf_indexes.sql: Covering indexes for fast audit trail, activity feed, and share queries

CREATE INDEX IF NOT EXISTS audit_log_actor_seq_idx
  ON audit_log (actor_id, seq DESC);

CREATE INDEX IF NOT EXISTS audit_log_created_at_idx
  ON audit_log (created_at DESC);

CREATE INDEX IF NOT EXISTS shares_doc_revoked_created_idx
  ON shares (document_id, revoked_at, created_at DESC);
