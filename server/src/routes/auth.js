import express from 'express';
import bcrypt from 'bcryptjs';
import db, { audit } from '../db.js';
import { authRequired, signToken } from '../auth.js';

const router = express.Router();

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });
  const user = db.prepare('SELECT * FROM users WHERE lower(email) = lower(?)').get(email);
  if (!user || !user.is_active) return res.status(401).json({ error: 'Invalid credentials' });
  if (!bcrypt.compareSync(password, user.password_hash)) return res.status(401).json({ error: 'Invalid credentials' });
  const token = signToken(user);
  audit(user.id, 'login', 'user', user.id, 'User logged in', req.ip);
  const safe = { ...user }; delete safe.password_hash;
  res.json({ token, user: safe });
});

router.get('/me', authRequired, (req, res) => {
  const user = db.prepare(`SELECT u.*, d.name as department_name, l.name as location_name, t.name as team_name
    FROM users u LEFT JOIN departments d ON d.id=u.department_id LEFT JOIN locations l ON l.id=u.location_id LEFT JOIN teams t ON t.id=u.team_id WHERE u.id=?`).get(req.user.id);
  if (!user) return res.status(404).json({ error: 'Not found' });
  delete user.password_hash;
  res.json({ user });
});

router.put('/profile', authRequired, (req, res) => {
  const { name, phone, language, theme } = req.body || {};
  db.prepare('UPDATE users SET name=COALESCE(?,name), phone=COALESCE(?,phone), language=COALESCE(?,language), theme=COALESCE(?,theme) WHERE id=?')
    .run(name || null, phone || null, language || null, theme || null, req.user.id);
  const user = db.prepare('SELECT id, employee_id, name, email, role, team_id, department_id, location_id, phone, language, theme FROM users WHERE id=?').get(req.user.id);
  res.json({ user });
});

router.post('/change-password', authRequired, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword) return res.status(400).json({ error: 'Current and new password are required' });
  if (String(newPassword).length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
  const user = db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id);
  if (!bcrypt.compareSync(currentPassword, user.password_hash)) return res.status(400).json({ error: 'Current password is incorrect' });
  db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(bcrypt.hashSync(newPassword, 10), user.id);
  audit(user.id, 'change_password', 'user', user.id, 'Password changed', req.ip);
  res.json({ ok: true });
});

export default router;
