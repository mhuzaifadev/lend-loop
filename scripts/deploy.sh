#!/usr/bin/env bash
# Pull origin/main and rebuild LendLoop on the VPS.
set -euo pipefail

APP_DIR="/var/www/lend-loop"
LOCK_FILE="/var/lock/lendloop-deploy.lock"
BRANCH="main"

exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  echo "Deploy already running."
  exit 0
fi

cd "$APP_DIR"

if [[ ! -f .env.local ]]; then
  echo "Missing $APP_DIR/.env.local" >&2
  exit 1
fi

git fetch origin "$BRANCH"
local_sha="$(git rev-parse HEAD)"
remote_sha="$(git rev-parse "origin/$BRANCH")"

if [[ "$local_sha" == "$remote_sha" && "${1:-}" != "--force" ]]; then
  echo "Already at $local_sha"
  exit 0
fi

echo "Deploying $remote_sha"
git reset --hard "origin/$BRANCH"

corepack enable >/dev/null 2>&1 || true
pnpm install --frozen-lockfile
pnpm build
systemctl restart lendloop.service
systemctl is-active --quiet lendloop.service

echo "Deployed $(git rev-parse --short HEAD)"
