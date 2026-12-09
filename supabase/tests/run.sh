#!/usr/bin/env bash
# Applies every migration to a throwaway local database and runs the checks.
# Proves tenant isolation and role enforcement without touching a real project.
#
#   ./supabase/tests/run.sh
#
# Needs a local Postgres 15+ on the default socket.

set -euo pipefail
cd "$(dirname "$0")/../.."

DB="farmos_check_$$_${RANDOM}"
createdb "$DB"
trap 'dropdb --if-exists "$DB"' EXIT

# Supabase supplies auth.users and auth.uid(); stub them locally.
psql -d "$DB" -q -v ON_ERROR_STOP=1 <<'SQL'
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE auth.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text,
  email_confirmed_at timestamptz,
  phone text,
  phone_confirmed_at timestamptz,
  raw_user_meta_data jsonb
);
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;
DO $$ BEGIN CREATE ROLE anon; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE authenticated; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
GRANT USAGE ON SCHEMA auth TO authenticated;
SQL

for f in supabase/migrations/*.sql; do
  echo "applying $(basename "$f")"
  psql -X -d "$DB" -q -v ON_ERROR_STOP=1 -f "$f"
done

for f in supabase/tests/*.sql; do
  echo
  echo "################ $(basename "$f") ################"
  psql -X -d "$DB" -v ON_ERROR_STOP=1 -f "$f"
done
