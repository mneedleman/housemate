#!/usr/bin/env bash
# Sends task reminders and overdue notices (in the app and as push notifications) to everyone
# whose chosen hour has come. Installed as an hourly cron job by setup-server.sh.
set -euo pipefail

BASE=/opt/housemate
cd "$BASE/app"

docker compose -f docker-compose.prod.yml --env-file ../.env exec -T api bin/rails reminders:send
