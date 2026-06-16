import { pool } from './pool';

/**
 * Script de migración de base de datos.
 * Crea las tablas `nodos` y `metricas_log` si no existen.
 * Ejecutar con: npm run db:migrate
 */
async function migrate(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Habilitar extensión para UUID (necesaria en Postgres < 13)
    await client.query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto";`);

    // Tabla: nodos
    await client.query(`
      CREATE TABLE IF NOT EXISTS nodos (
        id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
        nombre      VARCHAR(255) NOT NULL,
        ubicacion   VARCHAR(255) NOT NULL,
        version_fw  VARCHAR(50)  NOT NULL,
        created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
      );
    `);

    // Tipo ENUM para criticidad (idempotente)
    await client.query(`
      DO $$ BEGIN
        CREATE TYPE criticidad_enum AS ENUM ('info', 'warning', 'error');
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END $$;
    `);

    // Tabla: metricas_log
    await client.query(`
      CREATE TABLE IF NOT EXISTS metricas_log (
        id                BIGSERIAL    PRIMARY KEY,
        timestamp         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
        nodo_id           UUID         NOT NULL REFERENCES nodos(id) ON DELETE CASCADE,
        vatios_generados  FLOAT        NOT NULL,
        voltaje           FLOAT        NOT NULL,
        status_code       INT          NOT NULL,
        criticidad        criticidad_enum NOT NULL,
        mensaje           TEXT         NOT NULL
      );
    `);

    // Índice para mejorar rendimiento en filtros por tiempo y nodo
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_metricas_timestamp ON metricas_log(timestamp DESC);
    `);
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_metricas_nodo_id ON metricas_log(nodo_id);
    `);
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_metricas_criticidad ON metricas_log(criticidad);
    `);

    await client.query('COMMIT');
    console.log('[Migrate] ✅ Tablas creadas/verificadas correctamente.');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('[Migrate] ❌ Error durante la migración:', error);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

migrate();
