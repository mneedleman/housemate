#!/usr/bin/env bash
# Connect to the production server without hardcoding its IP: the app's domain points at the
# Lightsail static IP, so this looks the IP up in DNS. The domain comes from the repo's
# APP_DOMAIN GitHub Actions variable (via `gh`), so it isn't stored here either.
#
#   deploy/prod.sh                    # shell on the server
#   deploy/prod.sh console            # Rails console
#   deploy/prod.sh console --sandbox  # Rails console that rolls back every change on exit
#   deploy/prod.sh logs [service]     # follow container logs (default: api)
#   deploy/prod.sh report             # usage stats: users, households, tasks (deploy/report.sql)
#   deploy/prod.sh ip                 # just print the server's IP
#
# Overrides (env vars):
#   HOUSEMATE_HOST     connect to this host/IP directly, skipping the lookup
#   HOUSEMATE_DOMAIN   look up this domain instead of asking GitHub
#   HOUSEMATE_SSH_KEY  private key (default: ~/.ssh/lightsail-housemate.pem)
#   HOUSEMATE_USER     SSH user (default: ubuntu)
set -euo pipefail

key="${HOUSEMATE_SSH_KEY:-$HOME/.ssh/lightsail-housemate.pem}"
user="${HOUSEMATE_USER:-ubuntu}"
app_dir="/opt/housemate/app"
compose="docker compose -f docker-compose.prod.yml --env-file ../.env"

die() { echo "prod.sh: $*" >&2; exit 1; }

resolve_host() {
  if [[ -n "${HOUSEMATE_HOST:-}" ]]; then
    echo "$HOUSEMATE_HOST"
    return
  fi

  local domain="${HOUSEMATE_DOMAIN:-}"
  if [[ -z "$domain" ]]; then
    command -v gh >/dev/null || die "install the GitHub CLI (gh), or set HOUSEMATE_DOMAIN or HOUSEMATE_HOST"
    domain=$(gh variable get APP_DOMAIN 2>/dev/null) ||
      die "couldn't read the APP_DOMAIN variable with gh (run 'gh auth login'), or set HOUSEMATE_DOMAIN"
  fi

  # First IPv4 address; skips CNAME lines if the domain is an alias
  local ip
  ip=$(dig +short A "$domain" | grep -E '^[0-9]+(\.[0-9]+){3}$' | head -n 1)
  [[ -n "$ip" ]] || die "no IPv4 address found for $domain"
  echo "$ip"
}

host=$(resolve_host)
[[ "${1:-}" == "ip" ]] && { echo "$host"; exit 0; }
[[ -f "$key" ]] || die "SSH key not found at $key (set HOUSEMATE_SSH_KEY)"

ssh_prod() { ssh -i "$key" "$@"; }

case "${1:-shell}" in
  shell)
    ssh_prod -t "$user@$host" "cd $app_dir && exec \$SHELL -l"
    ;;
  console)
    shift
    # Only --sandbox is passed through, so arguments can't inject commands on the server
    extra=""
    if [[ "${1:-}" == "--sandbox" ]]; then extra="-- --sandbox"; elif [[ -n "${1:-}" ]]; then die "unknown console option: $1"; fi
    ssh_prod -t "$user@$host" "cd $app_dir && $compose exec api bin/rails console $extra"
    ;;
  logs)
    service="${2:-api}"
    [[ "$service" =~ ^[a-z]+$ ]] || die "invalid service name: $service"
    ssh_prod -t "$user@$host" "cd $app_dir && $compose logs -f --tail 200 $service"
    ;;
  report)
    # The local copy of the SQL is sent over stdin, so it's always the latest without a deploy.
    # It runs in a read-only transaction (see report.sql).
    report_sql="$(dirname "$0")/report.sql"
    [[ -f "$report_sql" ]] || die "missing $report_sql"
    ssh_prod "$user@$host" "cd $app_dir && $compose exec -T db psql -U postgres -X -q -v ON_ERROR_STOP=1 housemate_production" < "$report_sql"
    ;;
  -h|--help|help)
    sed -n '2,17p' "$0" | sed 's/^# \{0,1\}//'
    ;;
  *)
    die "unknown command: $1 (try: shell, console, logs, report, ip)"
    ;;
esac
