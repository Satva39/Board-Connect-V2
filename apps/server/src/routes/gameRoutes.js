import { Router } from 'express';
import { gameActionSchema } from '@boardconnect/shared';
import { requireAuth } from '../middleware/auth.js';
import { applyGameAction, loadSavedMatch } from '../services/gameService.js';
import { advanceBots, publishPlayerGameStates } from '../services/botService.js';

const router = Router();
router.use(requireAuth);

router.get('/:roomId/state', async (req, res, next) => {
  try {
    const match = await loadSavedMatch(req.session.userId, req.params.roomId);
    if (!match) return res.status(404).json({ message: 'No saved match is available for this room.' });
    res.json({ match: { ...match, state_version: Number(match.state_version) } });
  } catch (error) { next(error); }
});

router.post('/:roomId/actions', async (req, res, next) => {
  try {
    const payload = gameActionSchema.parse({ ...req.body, roomId: req.params.roomId });
    const result = await applyGameAction(req.session.userId, payload);
    await publishPlayerGameStates(req.app.get('io'), req.params.roomId);
    res.json(result);
    void advanceBots(req.app.get('io'), req.params.roomId);
  } catch (error) {
    if (error.code === 'STATE_VERSION_CONFLICT') {
      return res.status(409).json({ error: error.code, message: error.message, latestVersion: error.latestVersion, publicState: error.latestPublicState });
    }
    next(error);
  }
});

export default router;
