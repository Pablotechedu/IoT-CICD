import express, { Application, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import nodoRoutes from './presentation/routes/nodo.routes';
import metricaRoutes from './presentation/routes/metrica.routes';

/**
 * Fábrica de la aplicación Express.
 * Configura middlewares globales y registra las rutas.
 * El servidor HTTP y Socket.io se inicializan en index.ts,
 * manteniendo la separación de responsabilidades.
 */
export function createApp(): Application {
  const app = express();

  // Middlewares globales
  app.use(cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
    credentials: true,
  }));
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Health check público (sin JWT) para monitoring
  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'OK', timestamp: new Date().toISOString() });
  });

  // Rutas protegidas por JWT de Auth0
  app.use('/api/nodos', nodoRoutes);
  app.use('/api/metricas', metricaRoutes);

  // Manejador de errores global (debe ser el último middleware)
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[Error Handler]', err.message);
    const status = (err as { status?: number }).status ?? 500;
    res.status(status).json({
      error: err.message || 'Error interno del servidor',
    });
  });

  return app;
}
