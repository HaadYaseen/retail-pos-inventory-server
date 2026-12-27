#!/bin/bash
set -euo pipefail

APP_DIR="/var/www/bhatti-enterprises-server"
PM2_NAME="bhatti-api"
BRANCH="${DEPLOY_BRANCH:-main}"

cd "$APP_DIR"

echo "==> Backup production .env"
if [ -f .env ]; then cp .env /tmp/bhatti-api.env.bak; fi

echo "==> Sync latest code ($BRANCH)"
git fetch origin "$BRANCH"
git reset --hard "origin/$BRANCH"

echo "==> Restore production .env"
if [ -f /tmp/bhatti-api.env.bak ]; then mv /tmp/bhatti-api.env.bak .env; fi

echo "==> Install dependencies"
npm ci --omit=dev 2>/dev/null || npm install --omit=dev

echo "==> Ensure runtime dirs"
mkdir -p data/whatsapp-auth data/whatsapp-media

echo "==> Restart API"
pm2 restart "$PM2_NAME" --update-env
pm2 save

echo "==> Deploy finished"
pm2 status "$PM2_NAME"
