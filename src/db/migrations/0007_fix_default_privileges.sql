-- Fix default privileges for `postgres` (and any distinct current migration role) in schema `public`.
-- Migration 0006 locked down all 38 existing tables, sequences, routines, and schema `public`,
-- but skipped `ALTER DEFAULT PRIVILEGES FOR ROLE postgres` when `current_user` was `postgres`.
--
-- Safe, idempotent, and non-destructive:
-- - Preserves all existing tables, rows, RLS settings, and backend (`postgres`) access.
-- - Does not attempt privileged changes to `supabase_admin` that `postgres` cannot perform.
-- - Guards role existence (`postgres`, `anon`, `authenticated`) so standard PostgreSQL remains compatible.

DO $$
DECLARE
  grantee_role TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'postgres') THEN
    ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM PUBLIC;
    ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM PUBLIC;
    ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM PUBLIC;

    FOREACH grantee_role IN ARRAY ARRAY['anon', 'authenticated']
    LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = grantee_role) THEN
        EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM %I;', grantee_role);
        EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I;', grantee_role);
        EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM %I;', grantee_role);
      END IF;
    END LOOP;
  END IF;

  -- If migrations run under a non-`postgres` role, also lock down its default privileges in `public`.
  IF current_user::TEXT <> 'postgres' THEN
    EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public REVOKE ALL ON TABLES FROM PUBLIC;', current_user::TEXT);
    EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public REVOKE ALL ON SEQUENCES FROM PUBLIC;', current_user::TEXT);
    EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM PUBLIC;', current_user::TEXT);

    FOREACH grantee_role IN ARRAY ARRAY['anon', 'authenticated']
    LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = grantee_role) THEN
        EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public REVOKE ALL ON TABLES FROM %I;', current_user::TEXT, grantee_role);
        EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I;', current_user::TEXT, grantee_role);
        EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM %I;', current_user::TEXT, grantee_role);
      END IF;
    END LOOP;
  END IF;
END $$;
