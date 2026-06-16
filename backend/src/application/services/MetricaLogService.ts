import { IMetricaLogRepository } from '../../domain/repositories/IMetricaLogRepository';
import {
  MetricaLog,
  CreateMetricaLogDto,
  MetricaLogFilters,
  GeneracionAgregada,
  EstadoNodos,
} from '../../domain/entities/MetricaLog';

/**
 * Resultado enriquecido al crear una métrica.
 * El controlador usará `esAlertaCritica` para decidir qué evento emitir por Socket.io.
 */
export interface CreateMetricaResult {
  metrica: MetricaLog;
  esAlertaCritica: boolean;
}

/**
 * Servicio de Métricas — Capa de Aplicación.
 * REGLA ARQUITECTÓNICA: Cero SQL, cero imports de 'pg' o cualquier ORM.
 * Solo conoce la interfaz IMetricaLogRepository, inyectada por el constructor.
 *
 * La lógica de negocio de "Alerta Crítica" vive aquí:
 * Una métrica es crítica si status_code >= 400 o criticidad es 'error'.
 * Esta decisión se comunica al Controlador, quien emite el evento Socket.io
 * DESPUÉS de la persistencia exitosa (garantía de consistencia).
 */
export class MetricaLogService {
  constructor(private readonly metricaLogRepository: IMetricaLogRepository) {}

  async createMetrica(data: CreateMetricaLogDto): Promise<CreateMetricaResult> {
    // 1. Persistir en la base de datos (única fuente de verdad)
    const metrica = await this.metricaLogRepository.create(data);

    // 2. Evaluar si constituye una alerta crítica (lógica de negocio pura)
    const esAlertaCritica =
      metrica.status_code >= 400 || metrica.criticidad === 'error';

    return { metrica, esAlertaCritica };
  }

  async getLogs(filters: MetricaLogFilters): Promise<MetricaLog[]> {
    return this.metricaLogRepository.findMany(filters);
  }

  async getMetricasRecientes(nodo_id: string): Promise<MetricaLog[]> {
    // Últimos 5 minutos para la gráfica de línea en tiempo real
    return this.metricaLogRepository.findRecentByNodo(nodo_id, 5);
  }

  async getGeneracionAgregada(
    agrupacion: 'day' | 'month'
  ): Promise<GeneracionAgregada[]> {
    return this.metricaLogRepository.getGeneracionAgregada(agrupacion);
  }

  async getEstadoNodos(): Promise<EstadoNodos> {
    return this.metricaLogRepository.getEstadoNodos();
  }
}
