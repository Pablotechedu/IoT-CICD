import http from 'http';
import { Server as SocketServer } from 'socket.io';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { createApp } from './app';
import { env } from './config/env';

/**
 * ============================================================
 *  PUNTO DE ENTRADA DEL SERVIDOR — index.ts
 * ============================================================
 *
 * Este archivo es el "director de orquesta" del backend.
 * Su trabajo es levantar todos los servicios en el orden correcto:
 *   1. Crear la aplicación Express (rutas, controladores, middlewares).
 *   2. Crear el servidor HTTP que envuelve a Express.
 *   3. Crear Socket.io y conectarlo al mismo servidor HTTP.
 *   4. Configurar la seguridad del WebSocket (validar el JWT de Auth0).
 *   5. Poner a escuchar el servidor en el puerto configurado.
 *
 * ---------------------------------------------------------------
 * ¿POR QUÉ NO USAMOS UNA VARIABLE GLOBAL PARA SOCKET.IO?
 * ---------------------------------------------------------------
 * La forma "fácil" (pero incorrecta) sería hacer:
 *   export const io = new SocketServer(...)  // ← Variable global ❌
 *
 * El problema: los módulos que importen `io` crearían una dependencia
 * directa y rígida. Si quisiéramos tener múltiples instancias del servidor
 * (escalabilidad horizontal), o correr tests, habría conflictos.
 *
 * La forma correcta es inyectar `io` en Express con `app.set('io', io)`.
 * Así, cualquier controlador puede recuperarlo con `req.app.get('io')`
 * dentro del ciclo de vida de cada petición HTTP. Es limpio, testeable
 * y escalable.
 *
 * ---------------------------------------------------------------
 * ¿CÓMO ASEGURAMOS EL WEBSOCKET CON AUTH0? (Zero Trust)
 * ---------------------------------------------------------------
 * Cuando un navegador intenta conectarse via WebSocket, primero hace
 * un "handshake" (apretón de manos). En ese momento exacto, nuestro
 * middleware valida el JWT que el frontend envió.
 *
 * Si el token es inválido → la conexión se rechaza. El cliente nunca
 * llega a recibir eventos del socket.
 *
 * Este es el mismo principio que un guardia de seguridad en la entrada:
 * revisa tu credencial ANTES de dejarte pasar, no después.
 */

async function bootstrap(): Promise<void> {
  // Paso 1: Crear la aplicación Express con todas sus rutas y middlewares
  const app = createApp();

  // Paso 2: Envolver Express en un servidor HTTP nativo de Node.js.
  // Socket.io necesita este servidor HTTP para funcionar, ya que comparte
  // el mismo puerto que Express (no necesitamos abrir un puerto separado).
  const httpServer = http.createServer(app);

  // Paso 3: Preparar la validación de tokens de Auth0.
  // Auth0 expone sus llaves públicas en una URL especial (JWKS = JSON Web Key Set).
  // Las usamos para verificar que un JWT fue firmado realmente por Auth0.
  // Es como verificar el sello oficial de un documento.
  const JWKS = createRemoteJWKSet(
    new URL(`https://${env.auth0.domain}/.well-known/jwks.json`)
  );

  // Paso 4: Instanciar Socket.io adjunto al servidor HTTP.
  // CORS permite que el frontend (http://localhost:5173) se conecte.
  const io = new SocketServer(httpServer, {
    cors: {
      origin: process.env.FRONTEND_URL || 'http://localhost:5173',
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  // Paso 5: INYECCIÓN EN EXPRESS
  // Guardamos la instancia de `io` dentro del objeto `app` de Express.
  // Así los controladores pueden obtenerla con req.app.get('io')
  // sin necesidad de importarla como variable global.
  app.set('io', io);

  // Paso 6: MIDDLEWARE DE SEGURIDAD DEL WEBSOCKET
  // Este middleware se ejecuta ANTES de que cualquier cliente se conecte.
  // Si el JWT es inválido o está ausente, rechazamos la conexión.
  //
  // Nota para desarrollo: Si SKIP_AUTH=true en el .env, se omite la
  // verificación para facilitar las pruebas locales sin Auth0 configurado.
  io.use(async (socket, next) => {
    if (process.env.SKIP_AUTH === 'true') {
      console.warn('[Socket.io] ⚠️  SKIP_AUTH=true — handshake JWT omitido (solo desarrollo)');
      return next();
    }

    try {
      // El frontend envía el token en socket.handshake.auth.token
      // (ver frontend/src/hooks/useSocket.ts)
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.replace('Bearer ', '');

      if (!token) {
        // Sin token → rechazamos la conexión inmediatamente
        return next(new Error('Autenticación requerida: token no proporcionado.'));
      }

      // Verificamos que:
      // 1. La firma del JWT sea válida (firmado por Auth0, no falsificado)
      // 2. El audience sea nuestra API
      // 3. El issuer sea nuestro tenant de Auth0
      await jwtVerify(token, JWKS, {
        audience: env.auth0.audience,
        issuer: `https://${env.auth0.domain}/`,
      });

      // Token válido → permitir la conexión
      next();
    } catch (err) {
      console.error('[Socket.io Handshake] Token inválido:', err);
      next(new Error('Autenticación inválida: token rechazado.'));
    }
  });

  // Paso 7: Manejar conexiones establecidas exitosamente
  io.on('connection', (socket) => {
    console.log(`[Socket.io] Cliente conectado: ${socket.id}`);

    socket.on('disconnect', (reason) => {
      console.log(`[Socket.io] Cliente desconectado: ${socket.id} — ${reason}`);
    });
  });

  // Paso 8: Poner el servidor a escuchar peticiones
  httpServer.listen(env.port, () => {
    console.log(`\n🚀 Servidor IoT Dashboard corriendo en http://localhost:${env.port}`);
    console.log(`📡 Socket.io escuchando en el mismo puerto`);
    console.log(`🔒 Autenticación delegada a Auth0: ${env.auth0.domain}\n`);
  });
}

// Ejecutar el servidor. Si algo falla al iniciar, mostramos el error y salimos.
bootstrap().catch((err) => {
  console.error('[Bootstrap] Error fatal al iniciar el servidor:', err);
  process.exit(1);
});
