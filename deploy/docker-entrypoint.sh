#!/bin/sh
set -e

echo "[FirePatrol] Waiting for PostgreSQL & running database migrations..."
ATTEMPTS=0
MAX_ATTEMPTS=30

until ./node_modules/.bin/prisma migrate deploy; do
  ATTEMPTS=$((ATTEMPTS + 1))
  if [ "$ATTEMPTS" -ge "$MAX_ATTEMPTS" ]; then
    echo "[FirePatrol] Prisma migrate deploy failed after $MAX_ATTEMPTS attempts, exiting."
    exit 1
  fi
  echo "[FirePatrol] PostgreSQL not ready yet ($ATTEMPTS/$MAX_ATTEMPTS), retrying in 2s..."
  sleep 2
done

echo "[FirePatrol] Migrations applied. Starting API & Web server on port ${PORT:-3001}..."
exec node dist/main.js
