import { Pool } from 'pg';
import { env } from '../../config/env';

/**
 * Pool de conexiones a PostgreSQL.
 * Se exporta como singleton del módulo (no variable global del proceso).
 * Toda la infraestructura de datos lo importa para ejecutar consultas.
 */
export const pool = new Pool({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.database,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

pool.on('error', (err) => {
  console.error('[DB] Error inesperado en cliente inactivo del pool:', err);
  process.exit(-1);
});
