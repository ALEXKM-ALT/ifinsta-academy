const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET || 'ifinsta-academy-secret-key-2024';

function getAuth(req) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  try {
    return jwt.verify(header.split(' ')[1], JWT_SECRET);
  } catch {
    return null;
  }
}

function requireAuth(req, res, next) {
  const auth = getAuth(req);
  if (!auth) return res.status(401).json({ error: 'Authentication required' });
  req.auth = auth;
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    const auth = getAuth(req);
    if (!auth) return res.status(401).json({ error: 'Authentication required' });
    if (!roles.includes(auth.role)) return res.status(403).json({ error: 'Not authorized' });
    req.auth = auth;
    next();
  };
}

module.exports = { getAuth, requireAuth, requireRole, JWT_SECRET };
