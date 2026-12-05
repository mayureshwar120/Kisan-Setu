-- Enforce immutability of published scheme_versions at the PostgreSQL level.
-- Once is_immutable = TRUE, only verification_state transitions (e.g. VERIFIED -> STALE / WITHDRAWN) are permitted.

CREATE OR REPLACE FUNCTION prevent_immutable_scheme_version_edit()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.is_immutable = TRUE THEN
    IF NEW.scheme_id IS DISTINCT FROM OLD.scheme_id
       OR NEW.version_no IS DISTINCT FROM OLD.version_no
       OR NEW.effective_from IS DISTINCT FROM OLD.effective_from
       OR NEW.change_note IS DISTINCT FROM OLD.change_note
       OR NEW.content IS DISTINCT FROM OLD.content
       OR NEW.primary_source_id IS DISTINCT FROM OLD.primary_source_id
       OR NEW.created_by IS DISTINCT FROM OLD.created_by
       OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by
       OR NEW.verified_at IS DISTINCT FROM OLD.verified_at
       OR NEW.expires_at IS DISTINCT FROM OLD.expires_at
       OR NEW.is_immutable IS DISTINCT FROM OLD.is_immutable THEN
      RAISE EXCEPTION 'IMMUTABLE_SCHEME_VERSION: Published scheme version % cannot be modified. Create a new scheme_versions row instead.', OLD.version_no;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS trg_prevent_immutable_scheme_version_edit ON scheme_versions;
--> statement-breakpoint
CREATE TRIGGER trg_prevent_immutable_scheme_version_edit
BEFORE UPDATE ON scheme_versions
FOR EACH ROW
EXECUTE FUNCTION prevent_immutable_scheme_version_edit();
