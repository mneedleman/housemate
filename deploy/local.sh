#!/usr/bin/env bash
# The same commands as deploy/prod.sh, run against the local Docker Compose dev stack
# (start it first with `docker compose up`).
#
#   deploy/local.sh                    # shell in the api container
#   deploy/local.sh console            # Rails console
#   deploy/local.sh console --sandbox  # Rails console that rolls back every change on exit
#   deploy/local.sh logs [service]     # follow container logs (default: api)
#   deploy/local.sh report             # usage stats: users, households, tasks (deploy/report.sql)
set -euo pipefail

cd "$(dirname "$0")/.."
compose="docker compose"

die() { echo "local.sh: $*" >&2; exit 1; }

case "${1:-shell}" in
  shell)
    $compose exec api bash
    ;;
  console)
    shift
    if [[ "${1:-}" == "--sandbox" ]]; then
      $compose exec api bin/rails console --sandbox
    elif [[ -n "${1:-}" ]]; then
      die "unknown console option: $1"
    else
      $compose exec api bin/rails console
    fi
    ;;
  logs)
    $compose logs -f --tail 200 "${2:-api}"
    ;;
  report)
    $compose exec -T db psql -U postgres -X -q -v ON_ERROR_STOP=1 api_development < deploy/report.sql
    ;;
  -h|--help|help)
    sed -n '2,9p' "$0" | sed 's/^# \{0,1\}//'
    ;;
  *)
    die "unknown command: $1 (try: shell, console, logs, report)"
    ;;
esac
