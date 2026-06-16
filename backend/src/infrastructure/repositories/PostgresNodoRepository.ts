import { pool } from '../db/pool';
import { INodoRepository } from '../../domain/repositories/INodoRepository';
import { Nodo, CreateNodoDto } from '../../domain/entities/Nodo';

/**
 * Implementación concreta del repositorio de Nodos usando PostgreSQL.
 * Implementa el contrato INodoRepository — la única clase que conoce SQL en esta entidad.
 * Los Servicios (Application layer) reciben INodoRepository por inyección de dependencias,
 * garantizando que nunca estén acoplados a esta implementación concreta.
 */
export class PostgresNodoRepository implements INodoRepository {
  async findAll(): Promise<Nodo[]> {
    const result = await pool.query<Nodo>(
      'SELECT id, nombre, ubicacion, version_fw FROM nodos ORDER BY nombre ASC'
    );
    return result.rows;
  }

  async findById(id: string): Promise<Nodo | null> {
    const result = await pool.query<Nodo>(
      'SELECT id, nombre, ubicacion, version_fw FROM nodos WHERE id = $1',
      [id]
    );
    return result.rows[0] ?? null;
  }

  async create(data: CreateNodoDto): Promise<Nodo> {
    const result = await pool.query<Nodo>(
      `INSERT INTO nodos (nombre, ubicacion, version_fw)
       VALUES ($1, $2, $3)
       RETURNING id, nombre, ubicacion, version_fw`,
      [data.nombre, data.ubicacion, data.version_fw]
    );
    return result.rows[0];
  }

  async delete(id: string): Promise<void> {
    await pool.query('DELETE FROM nodos WHERE id = $1', [id]);
  }
}
