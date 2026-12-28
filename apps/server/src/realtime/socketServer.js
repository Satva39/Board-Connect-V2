import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/postgres-adapter';
import { directPool } from '../db/pool.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { sessionMiddleware } from '../middleware/session.js';
import { getRoomSnapshot } from '../services/roomService.js';
import { loadSavedMatch, applyGameAction } from '../services/gameService.js';
import { advanceBots, publishPlayerGameStates } from '../services/botService.js';
import { gameActionSchema } from '@boardconnect/shared';

export function attachSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: env.WEB_ORIGIN, credentials: true },
    transports: ['websocket', 'polling'],
    pingInterval: 25000,
    pingTimeout: 20000,
  });
  io.engine.use(sessionMiddleware);
  io.use((socket, next) => {
    if (!socket.request.session?.userId) return next(new Error('AUTH_REQUIRED'));
    next();
  });

  io.on('connection', (socket) => {
    const userId = socket.request.session.userId;
    socket.join(`user:${userId}`);
    socket.on('room:join', async (payload, acknowledge = () => {}) => {
      try {
        const roomId = String(payload?.roomId || '');
        const snapshot = await getRoomSnapshot(roomId, userId);
        if (!snapshot) return acknowledge({ ok: false, error: 'ROOM_ACCESS_DENIED' });
        await socket.join(`room:${roomId}`);
        const match = await loadSavedMatch(userId, roomId);
        acknowledge({ ok: true, room: snapshot, match });
        io.to(`room:${roomId}`).emit('room:member-presence', { roomId, userId, online: true });
        void advanceBots(io, roomId);
      } catch (error) {
        logger.warn({ err: error, userId }, 'Socket room join rejected');
        acknowledge({ ok: false, error: 'ROOM_JOIN_FAILED' });
      }
    });

    socket.on('game:action', async (rawPayload, acknowledge = () => {}) => {
      try {
        const payload = gameActionSchema.parse(rawPayload);
        const result = await applyGameAction(userId, payload);
        await publishPlayerGameStates(io, payload.roomId);
        acknowledge({ ok: true, result });
        void advanceBots(io, payload.roomId);
      } catch (error) {
        acknowledge({ ok: false, error: error.code || 'ACTION_REJECTED', message: error.message, latestVersion: error.latestVersion, publicState: error.latestPublicState });
      }
    });

    socket.on('disconnect', () => {
      logger.debug({ userId, socketId: socket.id }, 'Socket disconnected; persisted membership remains rejoinable');
    });
  });

  // Adapter shares packets between Render instances through Neon PostgreSQL LISTEN/NOTIFY.
  // Rejoining after reconnect is handled from persisted room and match data; adapter recovery is not assumed.
  io.adapter(createAdapter(directPool, { tableName: 'socket_io_attachments' }));
  return io;
}
