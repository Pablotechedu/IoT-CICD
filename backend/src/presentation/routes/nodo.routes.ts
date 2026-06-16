import { Router } from 'express';
import { NodoController } from '../controllers/NodoController';
import { NodoService } from '../../application/services/NodoService';
import { PostgresNodoRepository } from '../../infrastructure/repositories/PostgresNodoRepository';
import { checkJwt } from '../../infrastructure/middleware/auth.middleware';

/**
 * ============================================================
 *  RUTAS DE NODOS — nodo.routes.ts
 * ============================================================
 *
 * Este archivo hace DOS cosas importantes:
 *
 * 1. INYECCIÓN DE DEPENDENCIAS ("Composición de objetos")
 *    -------------------------------------------------------
 *    Aquí es donde armamos la cadena de dependencias, de adentro
 *    hacia afuera, como piezas de LEGO:
 *
 *      [PostgresNodoRepository]  ← sabe hablar con PostgreSQL
 *              ↓  se inyecta en
 *      [NodoService]             ← contiene la lógica de negocio
 *              ↓  se inyecta en
 *      [NodoController]          ← maneja las peticiones HTTP
 *
 *    ¿Por qué se hace aquí y no dentro del propio servicio?
 *    Porque si el servicio creara su propio repositorio internamente,
 *    quedaría acoplado a PostgreSQL para siempre. Al recibir el
 *    repositorio como parámetro (inyección), el servicio solo conoce
 *    la interfaz INodoRepository y no sabe si hay PostgreSQL, MongoDB
 *    o cualquier otra base de datos detrás.
 *
 *    EJEMPLO: Si mañana queremos usar MongoDB, solo cambiamos una línea:
 *      const nodoRepository = new MongoNodoRepository();  ← cambio aquí
 *    Y el NodoService y NodoController no cambian absolutamente nada.
 *
 * 2. DEFINICIÓN DE RUTAS con protección JWT
 *    -------------------------------------------------------
 *    Todas las rutas pasan primero por `checkJwt`, el middleware de
 *    Auth0 que verifica que la petición lleve un token válido en el
 *    header: Authorization: Bearer <token>
 *
 *    Si no hay token o es inválido → responde 401 Unauthorized.
 *    Si el token es válido → continúa al controlador.
 */

const router = Router();

// ─── Composición de dependencias (Poor Man's DI) ─────────────────────────────
// Se instancian en este orden para cumplir la Regla de Dependencia:
// la capa exterior (Repositorio) se inyecta en la capa interior (Servicio).
const nodoRepository = new PostgresNodoRepository(); // Capa de infraestructura (acceso a datos)
const nodoService    = new NodoService(nodoRepository); // Capa de aplicación (lógica de negocio)
const nodoController = new NodoController(nodoService); // Capa de presentación (HTTP)

// ─── Middleware de autenticación ──────────────────────────────────────────────
// Aplica checkJwt a TODAS las rutas de este router.
// Ningún endpoint puede accederse sin un JWT válido de Auth0.
router.use(checkJwt);

// ─── Endpoints ────────────────────────────────────────────────────────────────
router.get('/',    nodoController.getAll);   // GET  /api/nodos         → Lista todos los nodos
router.get('/:id', nodoController.getById);  // GET  /api/nodos/:id     → Busca nodo por UUID
router.post('/',   nodoController.create);   // POST /api/nodos         → Crea un nuevo nodo
router.delete('/:id', nodoController.remove); // DELETE /api/nodos/:id  → Elimina un nodo

export default router;
