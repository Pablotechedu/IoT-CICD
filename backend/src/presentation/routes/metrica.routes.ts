import { Router } from 'express';
import { MetricaLogController } from '../controllers/MetricaLogController';
import { MetricaLogService } from '../../application/services/MetricaLogService';
import { PostgresMetricaLogRepository } from '../../infrastructure/repositories/PostgresMetricaLogRepository';
import { checkJwt } from '../../infrastructure/middleware/auth.middleware';

/**
 * Rutas de Métricas.
 * Composición de dependencias (Poor Man's DI):
 *   PostgresMetricaLogRepository → MetricaLogService → MetricaLogController
 *
 * El endpoint POST /metricas es el más crítico: recibe datos del simulador IoT,
 * los persiste y luego el controlador emite los eventos de Socket.io.
 */
const router = Router();

// Composición de dependencias
const metricaRepository = new PostgresMetricaLogRepository();
const metricaService = new MetricaLogService(metricaRepository);
const metricaController = new MetricaLogController(metricaService);

// Aplicar middleware JWT a todas las rutas
router.use(checkJwt);

// Recibir nueva métrica de un nodo (el simulador llama este endpoint cada 5s)
router.post('/', metricaController.create);

// Obtener logs con filtros avanzados (tabla de logs del dashboard)
router.get('/', metricaController.getLogs);

// Obtener métricas recientes de un nodo (últimos 5 min — gráfica de línea)
router.get('/recientes/:nodo_id', metricaController.getRecientes);

// Obtener generación agregada por día o mes (gráfica de barras)
router.get('/agregada', metricaController.getGeneracionAgregada);

// Obtener distribución de estado de nodos (gráfica de dona)
router.get('/estado-nodos', metricaController.getEstadoNodos);

export default router;
