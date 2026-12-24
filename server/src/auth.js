import jwt from 'jsonwebtoken';
import db from './db.js';

const JWT_SECRET = process.env.JWT_SECRET || 'phosphatemisr-itsm-dev-secret-change-me';

export function signToken(user) {
  return jwt.sign({ id: user.id, role: user.role, team_id: user.team_id, name: user.name }, JWT_SECRET, { expiresIn: '12h' });
}

export function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Authentication required' });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = db.prepare('SELECT id, employee_id, name, email, role, team_id, department_id, location_id, is_active, language, theme FROM users WHERE id = ?').get(payload.id);
    if (!user || !user.is_active) return res.status(401).json({ error: 'Invalid or inactive account' });
    req.user = user;
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    if (!roles.includes(req.user.role)) return res.status(403).json({ error: 'Forbidden' });
    next();
  };
}

export function canManageTickets(user) {
  return ['admin', 'it_manager', 'team_leader', 'technician'].includes(user.role);
}

export function canSeeAllTickets(user) {
  return ['admin', 'it_manager'].includes(user.role);
}
