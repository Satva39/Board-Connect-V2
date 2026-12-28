export function requireAuth(req, res, next) {
  if (!req.session?.userId) return res.status(401).json({ error: 'AUTH_REQUIRED', message: 'Please sign in to continue.' });
  next();
}

export function csrfProtection(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const expected = req.session?.csrfToken;
  const supplied = req.get('x-csrf-token');
  if (!expected || !supplied || expected !== supplied) {
    return res.status(403).json({ error: 'CSRF_INVALID', message: 'Your session expired. Refresh and try again.' });
  }
  next();
}
