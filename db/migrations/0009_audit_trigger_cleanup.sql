-- 0009_audit_trigger_cleanup.sql:
-- Ensure only the canonical BEFORE INSERT trigger (trg_audit_log_chain_insert)
-- runs on audit_log and assigns seq inside pg_advisory_xact_lock(948271625)
-- so concurrent writes and rolled-back transactions cannot break the hash chain.

CREATE OR REPLACE FUNCTION trustvault_audit_before_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_last_seq BIGINT;
  v_prev_hash TEXT;
  v_created_at_utc TEXT;
  v_payload TEXT;
BEGIN
  PERFORM pg_advisory_xact_lock(948271625);

  SELECT seq, entry_hash
    INTO v_last_seq, v_prev_hash
    FROM audit_log
   ORDER BY seq DESC
   LIMIT 1;

  IF v_prev_hash IS NULL OR v_prev_hash = '' THEN
    v_prev_hash := repeat('0', 64);
  END IF;

  NEW.seq := COALESCE(v_last_seq, 0) + 1;
  NEW.created_at := COALESCE(NEW.created_at, clock_timestamp());
  NEW.metadata := COALESCE(NEW.metadata, '{}'::jsonb);
  NEW.prev_hash := v_prev_hash;

  v_created_at_utc := to_char(
    NEW.created_at AT TIME ZONE 'UTC',
    'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'
  );

  v_payload := concat_ws(
    '|',
    NEW.seq::text,
    NEW.prev_hash,
    COALESCE(NEW.actor_id, ''),
    COALESCE(NEW.actor_email, ''),
    NEW.action,
    COALESCE(NEW.document_id::text, ''),
    COALESCE(NEW.share_id::text, ''),
    NEW.metadata::text,
    v_created_at_utc
  );

  NEW.entry_hash := encode(sha256(convert_to(v_payload, 'UTF8')), 'hex');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_log_hash_chain ON audit_log;
DROP FUNCTION IF EXISTS audit_log_hash_chain();
DROP TRIGGER IF EXISTS trg_audit_log_chain_insert ON audit_log;
CREATE TRIGGER trg_audit_log_chain_insert
  BEFORE INSERT ON audit_log
  FOR EACH ROW
  EXECUTE FUNCTION trustvault_audit_before_insert();
