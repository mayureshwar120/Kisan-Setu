CREATE INDEX "citations_entity_idx" ON "citations" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE INDEX "scheme_versions_scheme_state_idx" ON "scheme_versions" USING btree ("scheme_id","verification_state");--> statement-breakpoint
CREATE INDEX "eligibility_history_user_created_idx" ON "eligibility_history" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "otp_challenges_lookup_idx" ON "otp_challenges" USING btree ("channel","purpose","target","created_at");--> statement-breakpoint
CREATE INDEX "tracked_applications_user_idx" ON "tracked_applications" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "user_reminders_user_idx" ON "user_reminders" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "user_sessions_user_idx" ON "user_sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "user_sessions_expires_idx" ON "user_sessions" USING btree ("expires_at");--> statement-breakpoint
-- Extend immutability trigger function to also guard columns added in 0002_hard_groot.sql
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
       OR NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason
       OR NEW.field_reviews IS DISTINCT FROM OLD.field_reviews
       OR NEW.previous_version_id IS DISTINCT FROM OLD.previous_version_id
       OR NEW.is_immutable IS DISTINCT FROM OLD.is_immutable THEN
      RAISE EXCEPTION 'IMMUTABLE_SCHEME_VERSION: Published scheme version % cannot be modified. Create a new scheme_versions row instead.', OLD.version_no;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
