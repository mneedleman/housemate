#!/usr/bin/env bash
# Runs once, when the Postgres container starts on an empty data volume (a new server): creates the
# role the API connects as, and makes it the owner of the app's database. It isn't a superuser, so a
# bug in the app can't reach the server beyond its own database (e.g. COPY ... TO PROGRAM).
# docker-compose.prod.yml mounts this into /docker-entrypoint-initdb.d.
# An existing server's database was made before this existed: see deploy/create-app-db-role.sh.
set -euo pipefail

if [[ -z "${APP_DB_PASSWORD:-}" ]]; then
  echo "01-app-role: APP_DB_PASSWORD isn't set; the API will connect as ${POSTGRES_USER}" >&2
  exit 0
fi
[[ "$APP_DB_USER" =~ ^[a-z_][a-z0-9_]*$ ]] || { echo "01-app-role: invalid APP_DB_USER" >&2; exit 1; }

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v app_user="$APP_DB_USER" -v app_password="$APP_DB_PASSWORD" -v app_db="$POSTGRES_DB" <<'SQL'
CREATE ROLE :"app_user" LOGIN PASSWORD :'app_password'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
ALTER DATABASE :"app_db" OWNER TO :"app_user";
SQL
