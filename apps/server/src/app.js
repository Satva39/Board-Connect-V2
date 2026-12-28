import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import pinoHttp from 'pino-http';
import { ZodError } from 'zod';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { sessionMiddleware } from './middleware/session.js';
import { csrfProtection } from './middleware/auth.js';
import authRoutes from './routes/authRoutes.js';
import roomRoutes from './routes/roomRoutes.js';
import gameRoutes from './routes/gameRoutes.js';
import { listGameEngineStatus } from './games/registry.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.NODE_ENV === 'production' ? 1 : false);
  app.use(helmet({ crossOriginEmbedderPolicy: false }));
  app.use(cors({ origin: env.WEB_ORIGIN, credentials: true, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'], allowedHeaders: ['Content-Type', 'X-CSRF-Token'] }));
  app.use(express.json({ limit: '64kb' }));
  app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === '/api/health' } }));
  app.use(sessionMiddleware);
  app.use('/api', csrfProtection);
  app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 40, standardHeaders: 'draft-8', legacyHeaders: false }), authRoutes);
  app.use('/api/rooms', rateLimit({ windowMs: 60 * 1000, limit: 90, standardHeaders: 'draft-8', legacyHeaders: false }), roomRoutes);

  // The game catalogue is public and must be registered before the authenticated game router.
  app.get('/api/games/catalog', rateLimit({ windowMs: 60 * 1000, limit: 180, standardHeaders: 'draft-8', legacyHeaders: false }), (_req, res) => res.json({ games: listGameEngineStatus() }));
  app.use('/api/games', rateLimit({ windowMs: 60 * 1000, limit: 180, standardHeaders: 'draft-8', legacyHeaders: false }), gameRoutes);

  app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'boardconnect-api' }));
  app.get('/', (_req, res) => res.json({ name: 'BoardConnect API', version: '1.0.0', health: '/api/health' }));

  app.use((req, res) => res.status(404).json({ error: 'NOT_FOUND', message: `No route for ${req.method} ${req.path}` }));
  app.use((error, req, res, _next) => {
    if (error instanceof ZodError) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Please check the submitted information.', details: error.issues.map((item) => ({ field: item.path.join('.'), message: item.message })) });
    }
    const status = Number.isInteger(error.status) ? error.status : 500;
    if (status >= 500) logger.error({ err: error, requestId: req.id }, 'Request failed');
    res.status(status).json({ error: error.code || 'REQUEST_FAILED', message: status >= 500 && env.NODE_ENV === 'production' ? 'Something went wrong. Please try again.' : error.message });
  });
  return app;
}
