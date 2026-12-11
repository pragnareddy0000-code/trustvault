-- 0001_audit_append_only.sql: Tamper-evident hash chain and append-only enforcement

-- Drop mutation-blocking trigger temporarily during migration only so any
-- pre-existing legacy/unlinked rows can be linked cleanly into the hash chain.
DROP TRIGGER IF EXISTS trg_audit_log_no_update_delete ON audit_log;
DROP TRIGGER IF EXISTS trg_audit_log_no_truncate ON audit_log;

DO $$
DECLARE
  r RECORD;
  v_prev_hash TEXT := repeat('0', 64);
  v_created_at_utc TEXT;
  v_payload TEXT;
  v_entry_hash TEXT;
  v_meta JSONB;
  v_ts TIMESTAMPTZ;
BEGIN
  FOR r IN
    SELECT seq, actor_id, actor_email, action, document_id, share_id, metadata, created_at, prev_hash, entry_hash
      FROM audit_log
     ORDER BY seq ASC
  LOOP
    v_meta := COALESCE(r.metadata, '{}'::jsonb);
    v_ts := COALESCE(r.created_at, now());
    v_created_at_utc := to_char(
      v_ts AT TIME ZONE 'UTC',
      'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'
    );
    v_payload := concat_ws(
      '|',
      r.seq::text,
      v_prev_hash,
      COALESCE(r.actor_id, ''),
      COALESCE(r.actor_email, ''),
      r.action,
      COALESCE(r.document_id::text, ''),
      COALESCE(r.share_id::text, ''),
      v_meta::text,
      v_created_at_utc
    );
    v_entry_hash := encode(sha256(convert_to(v_payload, 'UTF8')), 'hex');

    IF r.prev_hash IS DISTINCT FROM v_prev_hash
       OR r.entry_hash IS DISTINCT FROM v_entry_hash
       OR r.metadata IS NULL
       OR r.created_at IS NULL THEN
      UPDATE audit_log
         SET prev_hash = v_prev_hash,
             entry_hash = v_entry_hash,
             metadata = v_meta,
             created_at = v_ts
       WHERE seq = r.seq;
    END IF;

    v_prev_hash := v_entry_hash;
  END LOOP;
END
$$;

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
  -- Serialize sequence assignment and hash-chain linking across concurrent transactions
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

CREATE OR REPLACE FUNCTION trustvault_audit_block_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only: % is forbidden', TG_OP
    USING ERRCODE = '42501';
END;
$$;

CREATE TRIGGER trg_audit_log_no_update_delete
  BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW
  EXECUTE FUNCTION trustvault_audit_block_mutation();

CREATE TRIGGER trg_audit_log_no_truncate
  BEFORE TRUNCATE ON audit_log
  FOR EACH STATEMENT
  EXECUTE FUNCTION trustvault_audit_block_mutation();
