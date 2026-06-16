import {
  MetricaLog,
  CreateMetricaLogDto,
  MetricaLogFilters,
  GeneracionAgregada,
  EstadoNodos,
} from '../entities/MetricaLog';

/**
 * Contrato / Interfaz del Repositorio de Métricas.
 * Define todas las operaciones de persistencia para MetricaLog.
 * La capa de Aplicación (Servicios) depende de este contrato, nunca de Postgres.
 */
export interface IMetricaLogRepository {
  /** Persiste una nueva métrica y retorna el registro completo con id y timestamp generados por la BD */
  create(data: CreateMetricaLogDto): Promise<MetricaLog>;

  /** Recupera métricas con filtros opcionales para la tabla de logs avanzada */
  findMany(filters: MetricaLogFilters): Promise<MetricaLog[]>;

  /** Obtiene las métricas de los últimos N minutos de un nodo específico (gráfica de línea) */
  findRecentByNodo(nodo_id: string, minutosAtras: number): Promise<MetricaLog[]>;

  /** Agrega vatios totales por día o mes para la gráfica de barras histórica */
  getGeneracionAgregada(agrupacion: 'day' | 'month'): Promise<GeneracionAgregada[]>;

  /** Calcula la distribución de estado actual de todos los nodos (gráfica de dona) */
  getEstadoNodos(): Promise<EstadoNodos>;
}
