#!/usr/bin/env bash
# Deletes invitations that were never accepted, 30 days after they expired or were canceled
# (Invitation::KEEP_CLOSED_FOR), so invited people's email addresses aren't kept for good.
# Installed as a daily cron job by setup-server.sh.
set -euo pipefail

BASE=/opt/housemate
cd "$BASE/app"

docker compose -f docker-compose.prod.yml --env-file ../.env exec -T api bin/rails invitations:purge
