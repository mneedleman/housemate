#!/usr/bin/env bash
# One-time setup for a fresh Ubuntu 24.04 Lightsail instance.
# Usage (on the server):  sudo bash setup-server.sh housemate.example.com
set -euo pipefail

APP_DOMAIN="${1:?usage: sudo bash setup-server.sh <your-domain>}"
APP_USER="${SUDO_USER:-ubuntu}"
BASE=/opt/housemate

echo "==> Installing Docker"
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sh
fi
usermod -aG docker "$APP_USER"
apt-get install -y rsync

echo "==> Adding 2G swap (Rails + Postgres + image builds on a 2GB box)"
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "==> Enabling automatic security updates"
apt-get install -y unattended-upgrades
dpkg-reconfigure -f noninteractive unattended-upgrades

echo "==> Creating $BASE"
mkdir -p "$BASE/app" "$BASE/backups"
chown -R "$APP_USER:$APP_USER" "$BASE"
# Database dumps: readable by the app user only
chmod 700 "$BASE/backups"

if [ ! -f "$BASE/.env" ]; then
  echo "==> Generating secrets in $BASE/.env"
  cat > "$BASE/.env" <<EOF
APP_DOMAIN=$APP_DOMAIN
POSTGRES_PASSWORD=$(openssl rand -hex 24)
# The API connects as its own role, not the superuser (deploy/db-init creates it)
APP_DB_USER=housemate
APP_DB_PASSWORD=$(openssl rand -hex 24)
SECRET_KEY_BASE=$(openssl rand -hex 64)
# Email (Amazon SES): fill these in before deploying; see "Set up email" in deploy/README.md
# MAIL_FROM=No Butler <no-reply@your-domain>
# SMTP_USERNAME=
# SMTP_PASSWORD=
EOF
  chown "$APP_USER:$APP_USER" "$BASE/.env"
  chmod 600 "$BASE/.env"
else
  echo "==> $BASE/.env already exists, leaving it alone"
fi

echo "==> Installing weekly database backup (Sundays 03:00, keeps 4 weeks)"
cat > /etc/cron.d/housemate-backup <<EOF
0 3 * * 0 $APP_USER bash $BASE/app/deploy/backup.sh >> $BASE/backups/backup.log 2>&1
EOF

echo "==> Installing daily recovery bin cleanup (04:00, deletes items binned over 30 days ago)"
cat > /etc/cron.d/housemate-recovery-bin <<EOF
0 4 * * * $APP_USER bash $BASE/app/deploy/purge-recovery-bin.sh >> $BASE/recovery-bin.log 2>&1
EOF

echo "==> Installing daily invitation cleanup (04:15, deletes unaccepted ones 30 days after they expired or were canceled)"
cat > /etc/cron.d/housemate-invitations <<EOF
15 4 * * * $APP_USER bash $BASE/app/deploy/purge-invitations.sh >> $BASE/invitations.log 2>&1
EOF

echo "==> Installing daily cleanup of unconfirmed accounts (04:30, deletes ones made over 30 days ago with nothing in them)"
cat > /etc/cron.d/housemate-unconfirmed-users <<EOF
30 4 * * * $APP_USER bash $BASE/app/deploy/purge-unconfirmed-users.sh >> $BASE/unconfirmed-users.log 2>&1
EOF

echo "==> Installing hourly task reminders (each person gets theirs at the hour they chose)"
cat > /etc/cron.d/housemate-reminders <<EOF
0 * * * * $APP_USER bash $BASE/app/deploy/send-reminders.sh >> $BASE/reminders.log 2>&1
EOF

echo "==> Installing weekly suggestions (Mondays 06:00 UTC)"
cat > /etc/cron.d/housemate-suggestions <<EOF
0 6 * * 1 $APP_USER bash $BASE/app/deploy/generate-suggestions.sh >> $BASE/suggestions.log 2>&1
EOF

echo "==> Rotating the cron jobs' logs (weekly, keeps 4 weeks)"
# Container logs are rotated by Docker instead (logging in docker-compose.prod.yml)
cat > /etc/logrotate.d/housemate <<EOF
$BASE/*.log $BASE/backups/backup.log {
  weekly
  rotate 4
  compress
  delaycompress
  missingok
  notifempty
  su $APP_USER $APP_USER
  create 0644 $APP_USER $APP_USER
}
EOF

echo
echo "Done. Next: set up email (MAIL_FROM, SMTP_USERNAME, SMTP_PASSWORD in $BASE/.env) and add the"
echo "GitHub Actions deploy key to /home/$APP_USER/.ssh/authorized_keys"
echo "(both in deploy/README.md), then push to master."
