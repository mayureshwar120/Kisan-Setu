-- Supabase PostgreSQL production security lockdown (defense-in-depth).
-- KisanSetu uses its own backend authentication and connects via PostgreSQL (postgres / app DB role),
-- NOT Supabase Auth or the Supabase Data API (PostgREST).
--
-- Safe & idempotent:
-- - Does NOT delete any tables, rows, users, or data.
-- - Preserves full backend access for the owner / BYPASSRLS database role (postgres).
-- - Guards Supabase-specific roles (`anon`, `authenticated`, `supabase_admin`) with pg_roles checks
--   and privilege exception handling so migrations remain portable to standard PostgreSQL.

-- 1. Enable Row Level Security (default-deny) on every table in the `public` schema.
--    No permissive policies are created for `anon` or `authenticated`.
DO $$
DECLARE
  tbl RECORD;
BEGIN
  FOR tbl IN
    SELECT c.relname AS table_name
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'p')
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl.table_name);
  END LOOP;
END $$;
--> statement-breakpoint

-- 2. Revoke all privileges on existing `public` tables, sequences, routines/functions,
--    and schema `public` from `PUBLIC`, `anon`, and `authenticated`.
DO $$
DECLARE
  rname TEXT;
BEGIN
  -- Revoke inappropriate PUBLIC grants on existing objects
  REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
  REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC;
  REVOKE ALL ON ALL ROUTINES IN SCHEMA public FROM PUBLIC;

  BEGIN
    REVOKE ALL ON SCHEMA public FROM PUBLIC;
  EXCEPTION
    WHEN insufficient_privilege THEN
      RAISE NOTICE 'Skipped REVOKE ALL ON SCHEMA public FROM PUBLIC due to insufficient_privilege for %', current_user;
  END;

  -- Revoke all grants from Supabase Data API roles (`anon`, `authenticated`) if they exist
  FOREACH rname IN ARRAY ARRAY['anon', 'authenticated']
  LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = rname) THEN
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I;', rname);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I;', rname);
      EXECUTE format('REVOKE ALL ON ALL ROUTINES IN SCHEMA public FROM %I;', rname);
      BEGIN
        EXECUTE format('REVOKE ALL ON SCHEMA public FROM %I;', rname);
      EXCEPTION
        WHEN insufficient_privilege THEN
          RAISE NOTICE 'Skipped REVOKE ALL ON SCHEMA public FROM % due to insufficient_privilege for %', rname, current_user;
      END;
    END IF;
  END LOOP;
END $$;
--> statement-breakpoint

-- 3. Lock down default privileges so future migrations (running as current_user / `postgres`)
--    and Supabase admin roles (`supabase_admin` when accessible) do NOT auto-grant
--    table, sequence, or function privileges to `PUBLIC`, `anon`, or `authenticated`.
DO $$
DECLARE
  creator_role TEXT;
  grantee_role TEXT;
  candidate_creators TEXT[];
BEGIN
  -- Always include the current migration role plus `postgres` and `supabase_admin`
  candidate_creators := ARRAY[current_user::TEXT, 'postgres', 'supabase_admin'];

  FOREACH creator_role IN ARRAY candidate_creators
  LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = creator_role) THEN
      CONTINUE;
    END IF;

    -- Skip duplicate execution when current_user is already `postgres`
    IF creator_role = 'postgres' AND current_user::TEXT = 'postgres' THEN
      -- Handled in the current_user iteration
      CONTINUE;
    END IF;

    BEGIN
      -- Revoke default privileges from PUBLIC
      EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public REVOKE ALL ON TABLES FROM PUBLIC;', creator_role);
      EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public REVOKE ALL ON SEQUENCES FROM PUBLIC;', creator_role);
      EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM PUBLIC;', creator_role);

      -- Revoke default privileges from Supabase roles (`anon`, `authenticated`)
      FOREACH grantee_role IN ARRAY ARRAY['anon', 'authenticated']
      LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = grantee_role) THEN
          EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public REVOKE ALL ON TABLES FROM %I;', creator_role, grantee_role);
          EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I;', creator_role, grantee_role);
          EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM %I;', creator_role, grantee_role);
        END IF;
      END LOOP;
    EXCEPTION
      WHEN insufficient_privilege THEN
        -- On managed Supabase, `postgres` is not a member of `supabase_admin`,
        -- so `supabase_admin` default ACLs cannot be modified by `postgres`.
        RAISE NOTICE 'Could not alter default privileges for role % as % (insufficient_privilege).', creator_role, current_user;
    END;
  END LOOP;
END $$;
