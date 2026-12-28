import { Router } from 'express';
import { createRoomSchema, joinRoomSchema, roomActionSchema } from '@boardconnect/shared';
import { requireAuth } from '../middleware/auth.js';
import { createRoom, deleteRoomForEveryone, getRoomSnapshot, hideRoom, joinRoomByCode, leaveRoom, listMyRooms, updateRoomSettings } from '../services/roomService.js';
import { loadSavedMatch, startGame } from '../services/gameService.js';
import { advanceBots, publishPlayerGameStates } from '../services/botService.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try { res.json({ rooms: await listMyRooms(req.session.userId) }); }
  catch (error) { next(error); }
});

router.post('/', async (req, res, next) => {
  try {
    const input = createRoomSchema.parse(req.body);
    const room = await createRoom({ id: req.session.userId, username: req.session.username }, input);
    req.app.get('io')?.to(`room:${room.id}`).emit('room:changed', room);
    res.status(201).json({ room });
  } catch (error) { next(error); }
});

router.post('/join', async (req, res, next) => {
  try {
    const { code } = joinRoomSchema.parse(req.body);
    const user = { id: req.session.userId, username: req.session.username };
    const room = await joinRoomByCode(user, code);
    req.app.get('io')?.to(`room:${room.id}`).emit('room:changed', room);
    res.json({ room });
  } catch (error) { next(error); }
});

router.get('/:roomId', async (req, res, next) => {
  try {
    const room = await getRoomSnapshot(req.params.roomId, req.session.userId);
    if (!room) return res.status(404).json({ message: 'Room not found.' });
    const match = await loadSavedMatch(req.session.userId, room.id);
    res.json({ room, match });
  } catch (error) { next(error); }
});

router.post('/:roomId/leave', async (req, res, next) => {
  try {
    roomActionSchema.parse({ roomId: req.params.roomId });
    await leaveRoom(req.session.userId, req.params.roomId);
    req.app.get('io')?.to(`room:${req.params.roomId}`).emit('room:member-left', { userId: req.session.userId });
    res.json({ ok: true });
  } catch (error) { next(error); }
});

router.delete('/:roomId/my-list', async (req, res, next) => {
  try {
    roomActionSchema.parse({ roomId: req.params.roomId });
    await hideRoom(req.session.userId, req.params.roomId);
    res.json({ ok: true });
  } catch (error) { next(error); }
});

router.delete('/:roomId/everyone', async (req, res, next) => {
  try {
    roomActionSchema.parse({ roomId: req.params.roomId });
    const result = await deleteRoomForEveryone(req.session.userId, req.params.roomId);
    req.app.get('io')?.to(`room:${result.id}`).emit('room:deleted', { roomId: result.id, codeReusableAt: result.code_reusable_at });
    res.json({ ok: true, codeReusableAt: result.code_reusable_at });
  } catch (error) { next(error); }
});

router.patch('/:roomId/settings', async (req, res, next) => {
  try {
    roomActionSchema.parse({ roomId: req.params.roomId });
    const result = await updateRoomSettings(req.session.userId, req.params.roomId, req.body?.settings ?? {});
    req.app.get('io')?.to(`room:${req.params.roomId}`).emit('room:changed', result);
    res.json({ room: result });
  } catch (error) { next(error); }
});

router.post('/:roomId/start', async (req, res, next) => {
  try {
    roomActionSchema.parse({ roomId: req.params.roomId });
    const result = await startGame(req.session.userId, req.params.roomId);
    req.app.get('io')?.to(`room:${req.params.roomId}`).emit('game:started', { roomId: req.params.roomId, gameId: result.gameId, stateVersion: result.stateVersion });
    await publishPlayerGameStates(req.app.get('io'), req.params.roomId);
    res.json(result);
    void advanceBots(req.app.get('io'), req.params.roomId);
  } catch (error) { next(error); }
});

export default router;
