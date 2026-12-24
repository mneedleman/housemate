#!/usr/bin/env bash
# Deletes accounts whose email was never confirmed, 30 days after they were made, if they're in no
# household and have no tasks or anything else (User::UNCONFIRMED_KEEP_FOR). Signups only make an
# account once its link is opened, so these are left from before, mostly bots'.
# Installed as a daily cron job by setup-server.sh.
set -euo pipefail

BASE=/opt/housemate
cd "$BASE/app"

docker compose -f docker-compose.prod.yml --env-file ../.env exec -T api bin/rails users:purge_unconfirmed
