#!/usr/bin/env bash
set -euo pipefail

# Seed local development database with 32 rich hosts and realistic telemetry
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${DIR}/.." && pwd)"
DB_ID="89d4d080-3f18-4a40-a118-9f97c5cce2ae"

echo "==> Applying local D1 migrations..."
cd "${ROOT_DIR}/packages/worker"
CI=1 "${ROOT_DIR}/node_modules/.bin/cf" d1 migrations apply "${DB_ID}" --local --dir migrations < /dev/null

echo "==> Seeding rich dataset (32+ hosts, metrics, tier2, webhooks, events)..."
"${ROOT_DIR}/node_modules/.bin/cf" d1 query "${DB_ID}" --local --sql "$(cat "${ROOT_DIR}/scripts/seed-32-hosts.sql")"

echo "==> Done! Local D1 database populated successfully."
