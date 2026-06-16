#!/bin/sh
set -e

echo "[Entrypoint] Corriendo migración de base de datos..."
node dist/infrastructure/db/migrate.js

echo "[Entrypoint] Corriendo seed de datos..."
node dist/infrastructure/db/seed.js

echo "[Entrypoint] Iniciando servidor..."
exec node dist/index.js
