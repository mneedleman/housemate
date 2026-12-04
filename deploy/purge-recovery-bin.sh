#!/usr/bin/env bash
# Deletes for good the tasks and leftovers that have been in the recovery bin over 30 days
# (RecoveryBin::KEEP_FOR). Installed as a daily cron job by setup-server.sh.
set -euo pipefail

BASE=/opt/housemate
cd "$BASE/app"

docker compose -f docker-compose.prod.yml --env-file ../.env exec -T api bin/rails recovery_bin:purge
