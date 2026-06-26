import { auth } from 'express-oauth2-jwt-bearer';
import { env } from '../../config/env';
import type { RequestHandler } from 'express';

/**
 * Middleware de validación JWT para rutas protegidas de Express.
 * Delega la seguridad completamente a Auth0 — no hay lógica de login propia.
 * Verifica la firma del token, la audiencia y el emisor en cada request.
 *
 * En modo desarrollo (SKIP_AUTH=true en .env), el middleware se omite para
 * permitir pruebas locales sin un tenant real de Auth0 configurado.
 *
 * Uso: router.use(checkJwt) antes de definir las rutas protegidas.
 */

const devBypass: RequestHandler = (_req, _res, next) => {
  console.warn('[Auth] ⚠️  SKIP_AUTH=true — JWT deshabilitado (solo desarrollo)');
  next();
};

export const checkJwt: RequestHandler =
  process.env.SKIP_AUTH === 'true'
    ? devBypass
    : auth({
        audience: env.auth0.audience,
        issuerBaseURL: `https://${env.auth0.domain}/`,
        tokenSigningAlg: 'RS256',
      });
