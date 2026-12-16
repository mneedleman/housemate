#!/usr/bin/env bash
# One-time move of an existing server's API off the postgres superuser, onto its own role that owns
# only the app's database (new servers get it from deploy/db-init/01-app-role.sh).
# Run on the server, then redeploy (or restart the api container) so it connects as the new role:
#   bash /opt/housemate/app/deploy/create-app-db-role.sh
# Safe to run again: it reuses the role and password already in /opt/housemate/.env.
set -euo pipefail

BASE=/opt/housemate
ENV_FILE="$BASE/.env"
DB=housemate_production
cd "$BASE/app"
compose="docker compose -f docker-compose.prod.yml --env-file $ENV_FILE"

app_user=$(grep -E '^APP_DB_USER=' "$ENV_FILE" | cut -d= -f2- || true)
app_password=$(grep -E '^APP_DB_PASSWORD=' "$ENV_FILE" | cut -d= -f2- || true)
app_user="${app_user:-housemate}"
if [[ -z "$app_password" ]]; then
  app_password=$(openssl rand -hex 24)
  new_password=1
fi
[[ "$app_user" =~ ^[a-z_][a-z0-9_]*$ ]] || { echo "invalid APP_DB_USER: $app_user" >&2; exit 1; }
[[ "$app_password" =~ ^[A-Za-z0-9]+$ ]] || { echo "APP_DB_PASSWORD must be letters and digits only" >&2; exit 1; }

echo "==> Creating role $app_user and giving it $DB"
# One transaction: the role is made, and owns the database and every table, sequence and view in
# it, or nothing changes. Sequences that belong to a table move with it.
$compose exec -T db psql -U postgres -X -q -v ON_ERROR_STOP=1 -d "$DB" <<SQL
BEGIN;
DO \$\$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = '$app_user') THEN
    ALTER ROLE "$app_user" LOGIN PASSWORD '$app_password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
  ELSE
    CREATE ROLE "$app_user" LOGIN PASSWORD '$app_password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
  END IF;
END
\$\$;
ALTER DATABASE "$DB" OWNER TO "$app_user";
DO \$\$
DECLARE obj record;
BEGIN
  FOR obj IN
    SELECT c.relname, c.relkind FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm', 'S')
      AND NOT (c.relkind = 'S' AND EXISTS (
        SELECT FROM pg_depend d WHERE d.objid = c.oid AND d.deptype IN ('a', 'i')))
  LOOP
    EXECUTE format('ALTER %s public.%I OWNER TO "$app_user"',
      CASE obj.relkind WHEN 'v' THEN 'VIEW' WHEN 'm' THEN 'MATERIALIZED VIEW' WHEN 'S' THEN 'SEQUENCE' ELSE 'TABLE' END,
      obj.relname);
  END LOOP;
END
\$\$;
COMMIT;
SQL

# Both are needed: docker-compose.prod.yml connects as the superuser until APP_DB_USER is set
echo "==> Saving APP_DB_USER and APP_DB_PASSWORD to $ENV_FILE"
grep -qE '^APP_DB_USER=' "$ENV_FILE" || echo "APP_DB_USER=$app_user" >> "$ENV_FILE"
if [[ "${new_password:-}" == 1 ]]; then echo "APP_DB_PASSWORD=$app_password" >> "$ENV_FILE"; fi

echo "==> Restarting the api so it connects as $app_user"
$compose up -d --wait api
$compose exec -T db psql -U postgres -X -A -t -d "$DB" \
  -c "SELECT 'api connections as $app_user: ' || count(*) FROM pg_stat_activity WHERE usename = '$app_user'"
echo "Done. Back up $ENV_FILE again: it now holds APP_DB_PASSWORD."
