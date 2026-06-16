import { Request, Response, NextFunction } from 'express';
import { Server as SocketServer } from 'socket.io';
import { MetricaLogService } from '../../application/services/MetricaLogService';
import { CreateMetricaLogDto, MetricaLogFilters, Criticidad } from '../../domain/entities/MetricaLog';

/**
 * Controlador de Métricas — Capa de Presentación.
 * Recibe el MetricaLogService por INYECCIÓN DE DEPENDENCIAS en el constructor.
 *
 * REGLA ARQUITECTÓNICA SOCKET.IO:
 * La instancia de Socket.io se recupera con `req.app.get('io')` — NUNCA de una variable global.
 * Esto garantiza que `io` vive en el ciclo de vida de la aplicación Express (app.set),
 * siendo escalable y testeable.
 *
 * ORDEN DE EVENTOS GARANTIZADO:
 * 1. El Servicio persiste en BD.
 * 2. Si la persistencia fue exitosa, el Controlador emite el evento de socket.
 * 3. Nunca se emite un evento si la BD falló (consistencia de datos).
 */
export class MetricaLogController {
  constructor(private readonly metricaLogService: MetricaLogService) {
    this.create = this.create.bind(this);
    this.getLogs = this.getLogs.bind(this);
    this.getRecientes = this.getRecientes.bind(this);
    this.getGeneracionAgregada = this.getGeneracionAgregada.bind(this);
    this.getEstadoNodos = this.getEstadoNodos.bind(this);
  }

  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const dto: CreateMetricaLogDto = {
        nodo_id: req.body.nodo_id,
        vatios_generados: Number(req.body.vatios_generados),
        voltaje: Number(req.body.voltaje),
        status_code: Number(req.body.status_code),
        criticidad: req.body.criticidad as Criticidad,
        mensaje: req.body.mensaje,
      };

      // 1. Persistir (el servicio devuelve el resultado + flag de alerta)
      const { metrica, esAlertaCritica } = await this.metricaLogService.createMetrica(dto);

      // 2. Solo después de la persistencia exitosa, emitir eventos de socket
      // Se recupera la instancia de io desde el ciclo de vida de Express (NO variable global)
      const io: SocketServer = req.app.get('io');

      // Emitir "nueva_metrica" a todos los clientes conectados
      io.emit('nueva_metrica', metrica);

      // Si es alerta crítica, emitir evento adicional
      if (esAlertaCritica) {
        io.emit('alerta_critica', {
          nodo_id: metrica.nodo_id,
          status_code: metrica.status_code,
          criticidad: metrica.criticidad,
          mensaje: metrica.mensaje,
          timestamp: metrica.timestamp,
        });
      }

      res.status(201).json({ data: metrica });
    } catch (error) {
      next(error);
    }
  }

  async getLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const filters: MetricaLogFilters = {};

      if (req.query.nodo_id) filters.nodo_id = req.query.nodo_id as string;
      if (req.query.ubicacion) filters.ubicacion = req.query.ubicacion as string;
      if (req.query.criticidad) filters.criticidad = req.query.criticidad as Criticidad;
      if (req.query.limit) filters.limit = parseInt(req.query.limit as string, 10);
      if (req.query.offset) filters.offset = parseInt(req.query.offset as string, 10);

      // Filtros de rango de fechas
      if (req.query.rango) {
        const now = new Date();
        switch (req.query.rango) {
          case 'hoy':
            filters.fechaDesde = new Date(now.setHours(0, 0, 0, 0));
            filters.fechaHasta = new Date();
            break;
          case 'ayer': {
            const ayer = new Date();
            ayer.setDate(ayer.getDate() - 1);
            filters.fechaDesde = new Date(ayer.setHours(0, 0, 0, 0));
            filters.fechaHasta = new Date(ayer.setHours(23, 59, 59, 999));
            break;
          }
          case 'ultimo_mes':
            filters.fechaDesde = new Date(now.setMonth(now.getMonth() - 1));
            filters.fechaHasta = new Date();
            break;
        }
      }

      if (req.query.fechaDesde) filters.fechaDesde = new Date(req.query.fechaDesde as string);
      if (req.query.fechaHasta) filters.fechaHasta = new Date(req.query.fechaHasta as string);

      const logs = await this.metricaLogService.getLogs(filters);
      res.status(200).json({ data: logs });
    } catch (error) {
      next(error);
    }
  }

  async getRecientes(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { nodo_id } = req.params;
      const metricas = await this.metricaLogService.getMetricasRecientes(nodo_id);
      res.status(200).json({ data: metricas });
    } catch (error) {
      next(error);
    }
  }

  async getGeneracionAgregada(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const agrupacion = (req.query.agrupacion as 'day' | 'month') ?? 'day';
      const data = await this.metricaLogService.getGeneracionAgregada(agrupacion);
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  }

  async getEstadoNodos(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const estado = await this.metricaLogService.getEstadoNodos();
      res.status(200).json({ data: estado });
    } catch (error) {
      next(error);
    }
  }
}
