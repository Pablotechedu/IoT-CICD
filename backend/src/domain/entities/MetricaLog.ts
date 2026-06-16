/**
 * Entidad de Dominio: MetricaLog
 * Representa una métrica registrada por un nodo solar.
 * El enum Criticidad es parte del dominio, no de la infraestructura.
 */
export type Criticidad = 'info' | 'warning' | 'error';

export interface MetricaLog {
  id: number;
  timestamp: Date;
  nodo_id: string;
  vatios_generados: number;
  voltaje: number;
  status_code: number;
  criticidad: Criticidad;
  mensaje: string;
}

export type CreateMetricaLogDto = Omit<MetricaLog, 'id' | 'timestamp'>;

// Filtros para la tabla de logs avanzada
export interface MetricaLogFilters {
  nodo_id?: string;
  ubicacion?: string;
  criticidad?: Criticidad;
  fechaDesde?: Date;
  fechaHasta?: Date;
  limit?: number;
  offset?: number;
}

// DTO para la agregación histórica (gráfica de barras)
export interface GeneracionAgregada {
  periodo: string; // 'YYYY-MM-DD' o 'YYYY-MM'
  total_vatios: number;
}

// DTO para el estado de los nodos (gráfica de dona)
export interface EstadoNodos {
  online: number;
  offline: number;
  alerta: number;
}
