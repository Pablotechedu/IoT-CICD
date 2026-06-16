import { pool } from '../db/pool';
import { IMetricaLogRepository } from '../../domain/repositories/IMetricaLogRepository';
import {
  MetricaLog,
  CreateMetricaLogDto,
  MetricaLogFilters,
  GeneracionAgregada,
  EstadoNodos,
} from '../../domain/entities/MetricaLog';

/**
 * Implementación concreta del repositorio de Métricas usando PostgreSQL.
 * TODA la lógica SQL reside aquí. Los Servicios jamás verán estas consultas.
 * Patrón Repositorio aplicado: desacopla completamente la persistencia del negocio.
 */
export class PostgresMetricaLogRepository implements IMetricaLogRepository {
  async create(data: CreateMetricaLogDto): Promise<MetricaLog> {
    const result = await pool.query<MetricaLog>(
      `INSERT INTO metricas_log (nodo_id, vatios_generados, voltaje, status_code, criticidad, mensaje)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, timestamp, nodo_id, vatios_generados, voltaje, status_code, criticidad, mensaje`,
      [
        data.nodo_id,
        data.vatios_generados,
        data.voltaje,
        data.status_code,
        data.criticidad,
        data.mensaje,
      ]
    );
    return result.rows[0];
  }

  async findMany(filters: MetricaLogFilters): Promise<MetricaLog[]> {
    const conditions: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    // JOIN con nodos para filtrar por ubicacion
    let fromClause = 'FROM metricas_log ml JOIN nodos n ON ml.nodo_id = n.id';

    if (filters.nodo_id) {
      conditions.push(`ml.nodo_id = $${idx++}`);
      values.push(filters.nodo_id);
    }

    if (filters.ubicacion) {
      conditions.push(`n.ubicacion ILIKE $${idx++}`);
      values.push(`%${filters.ubicacion}%`);
    }

    if (filters.criticidad) {
      conditions.push(`ml.criticidad = $${idx++}`);
      values.push(filters.criticidad);
    }

    if (filters.fechaDesde) {
      conditions.push(`ml.timestamp >= $${idx++}`);
      values.push(filters.fechaDesde);
    }

    if (filters.fechaHasta) {
      conditions.push(`ml.timestamp <= $${idx++}`);
      values.push(filters.fechaHasta);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const limit = filters.limit ?? 100;
    const offset = filters.offset ?? 0;

    const query = `
      SELECT ml.id, ml.timestamp, ml.nodo_id, ml.vatios_generados, ml.voltaje,
             ml.status_code, ml.criticidad, ml.mensaje
      ${fromClause}
      ${whereClause}
      ORDER BY ml.timestamp DESC
      LIMIT $${idx++} OFFSET $${idx++}
    `;
    values.push(limit, offset);

    const result = await pool.query<MetricaLog>(query, values);
    return result.rows;
  }

  async findRecentByNodo(nodo_id: string, minutosAtras: number): Promise<MetricaLog[]> {
    const result = await pool.query<MetricaLog>(
      `SELECT id, timestamp, nodo_id, vatios_generados, voltaje, status_code, criticidad, mensaje
       FROM metricas_log
       WHERE nodo_id = $1
         AND timestamp >= NOW() - INTERVAL '${minutosAtras} minutes'
       ORDER BY timestamp ASC`,
      [nodo_id]
    );
    return result.rows;
  }

  async getGeneracionAgregada(agrupacion: 'day' | 'month'): Promise<GeneracionAgregada[]> {
    const formatStr = agrupacion === 'day' ? 'YYYY-MM-DD' : 'YYYY-MM';
    const result = await pool.query<{ periodo: string; total_vatios: string }>(
      `SELECT TO_CHAR(DATE_TRUNC($1, timestamp), $2) AS periodo,
              SUM(vatios_generados) AS total_vatios
       FROM metricas_log
       GROUP BY DATE_TRUNC($1, timestamp)
       ORDER BY DATE_TRUNC($1, timestamp) DESC
       LIMIT 30`,
      [agrupacion, formatStr]
    );
    return result.rows.map((row) => ({
      periodo: row.periodo,
      total_vatios: parseFloat(row.total_vatios),
    }));
  }

  async getEstadoNodos(): Promise<EstadoNodos> {
    /**
     * Lógica de estado:
     * - 'online':  último status_code = 200 (OK)
     * - 'alerta':  último status_code = 400 o criticidad = 'error'/'warning'
     * - 'offline': último status_code = 500 o sin métricas en los últimos 10 minutos
     */
    const result = await pool.query<{ estado: string; count: string }>(`
      WITH ultima_metrica AS (
        SELECT DISTINCT ON (nodo_id)
          nodo_id,
          status_code,
          criticidad,
          timestamp
        FROM metricas_log
        ORDER BY nodo_id, timestamp DESC
      )
      SELECT
        CASE
          WHEN timestamp < NOW() - INTERVAL '10 minutes' OR status_code = 500 THEN 'offline'
          WHEN status_code = 400 OR criticidad IN ('error', 'warning')         THEN 'alerta'
          ELSE 'online'
        END AS estado,
        COUNT(*) AS count
      FROM ultima_metrica
      GROUP BY estado
    `);

    const estado: EstadoNodos = { online: 0, offline: 0, alerta: 0 };
    for (const row of result.rows) {
      const key = row.estado as keyof EstadoNodos;
      estado[key] = parseInt(row.count, 10);
    }
    return estado;
  }
}
