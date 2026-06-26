/**
 * ============================================================
 *  INTERFAZ DEL REPOSITORIO DE NODOS — INodoRepository.ts
 * ============================================================
 *
 * ¿QUÉ ES ESTO Y POR QUÉ ES TAN IMPORTANTE?
 *
 * Esta interfaz (contrato) es el corazón del "Patrón Repositorio".
 * Define QUÉ operaciones existen sobre los nodos, pero NO DICE CÓMO
 * se implementan. Eso es intencional y es la clave del patrón.
 *
 * ANALOGÍA: Piensa en un contrato de arrendamiento. El contrato dice
 * "el arrendatario pagará $X por mes". No importa si paga en efectivo,
 * transferencia o cheque — el contrato solo define el compromiso.
 * Esta interfaz es ese contrato para la base de datos.
 *
 * ---------------------------------------------------------------
 * ¿POR QUÉ NO HACEMOS EL SELECT DIRECTAMENTE EN EL SERVICIO?
 * ---------------------------------------------------------------
 * Si el NodoService hiciera:
 *   const result = await pool.query('SELECT * FROM nodos')  // ❌
 *
 * El servicio quedaría ATADO a PostgreSQL para siempre. Si mañana
 * queremos cambiar a MongoDB, tendríamos que reescribir el servicio
 * completo, arriesgando romper la lógica de negocio.
 *
 * Con la interfaz + repositorio:
 *   - NodoService solo conoce INodoRepository (el contrato) ✅
 *   - PostgresNodoRepository implementa el contrato con SQL ✅
 *   - Si mañana cambiamos a MongoDB, creamos MongoNodoRepository ✅
 *   - NodoService NO cambia ni una sola línea ✅
 *
 * Esta es la razón por la que el catedrático pide el Patrón Repositorio.
 */

import { Nodo, CreateNodoDto } from '../entities/Nodo';

export interface INodoRepository {
  /** Retorna todos los nodos registrados en el sistema */
  findAll(): Promise<Nodo[]>;

  /** Busca un nodo por su UUID. Retorna null si no existe. */
  findById(id: string): Promise<Nodo | null>;

  /** Crea y persiste un nuevo nodo. Retorna el nodo creado con su ID generado. */
  create(data: CreateNodoDto): Promise<Nodo>;

  /** Elimina un nodo por su UUID. */
  delete(id: string): Promise<void>;
}
