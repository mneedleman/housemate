#!/usr/bin/env bash
# Offers people suggestions for tasks and settings that don't seem to fit (Suggestions::Generator).
# Installed as a weekly cron job by setup-server.sh. Whether anyone sees them depends on SUGGESTIONS
# in /opt/housemate/.env (see deploy/README.md).
set -euo pipefail

BASE=/opt/housemate
cd "$BASE/app"

docker compose -f docker-compose.prod.yml --env-file ../.env exec -T api bin/rails suggestions:generate
