import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { loginSchema, registerSchema } from '@boardconnect/shared';
import { authenticateUser, createUser, getPublicUser } from '../services/authService.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/csrf', (req, res) => {
  req.session.csrfToken ||= randomBytes(32).toString('hex');
  res.set('Cache-Control', 'no-store');
  res.json({ csrfToken: req.session.csrfToken });
});

router.get('/me', async (req, res, next) => {
  try {
    if (!req.session.userId) return res.json({ user: null });
    const user = await getPublicUser(req.session.userId);
    if (!user) {
      req.session.destroy(() => {});
      return res.json({ user: null });
    }
    res.json({ user });
  } catch (error) { next(error); }
});

router.post('/register', async (req, res, next) => {
  try {
    const input = registerSchema.parse(req.body);
    const user = await createUser(input);
    await new Promise((resolve, reject) => req.session.regenerate((error) => error ? reject(error) : resolve()));
    req.session.userId = user.id;
    req.session.username = user.username;
    req.session.csrfToken = randomBytes(32).toString('hex');
    res.status(201).json({ user, csrfToken: req.session.csrfToken });
  } catch (error) { next(error); }
});

router.post('/login', async (req, res, next) => {
  try {
    const input = loginSchema.parse(req.body);
    const user = await authenticateUser(input);
    if (!user) return res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' });
    await new Promise((resolve, reject) => req.session.regenerate((error) => error ? reject(error) : resolve()));
    req.session.userId = user.id;
    req.session.username = user.username;
    req.session.csrfToken = randomBytes(32).toString('hex');
    res.json({ user, csrfToken: req.session.csrfToken });
  } catch (error) { next(error); }
});

router.post('/logout', requireAuth, async (req, res, next) => {
  req.session.destroy((error) => {
    if (error) return next(error);
    res.clearCookie('boardconnect.sid', { httpOnly: true, sameSite: 'lax', secure: req.secure });
    res.json({ ok: true });
  });
});

router.get('/profile', requireAuth, async (req, res, next) => {
  try { res.json({ user: await getPublicUser(req.session.userId) }); }
  catch (error) { next(error); }
});

export default router;
