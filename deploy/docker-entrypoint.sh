#!/bin/sh
set -e

# Compose passes raw passwords so PostgreSQL and Redis use the same credentials
# as their clients. Encode them only when assembling the connection URLs.
if [ -z "${DATABASE_URL:-}" ]; then
  DATABASE_URL="$(node -p 'const { POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB } = process.env; "postgresql://" + [POSTGRES_USER, POSTGRES_PASSWORD].map(encodeURIComponent).join(":") + "@postgres:5432/" + encodeURIComponent(POSTGRES_DB) + "?schema=public"')"
  export DATABASE_URL
fi
if [ -z "${REDIS_URL:-}" ] && [ -n "${REDIS_PASSWORD:-}" ]; then
  REDIS_URL="$(node -p '"redis://:" + encodeURIComponent(process.env.REDIS_PASSWORD) + "@redis:6379/0"')"
  export REDIS_URL
fi

echo "[FirePatrol] Running database migrations..."
./node_modules/.bin/prisma migrate deploy

echo "[FirePatrol] Migrations applied. Starting API & Web server on port ${PORT:-3001}..."
exec node dist/main.js
