import express from 'express';
import bcrypt from 'bcryptjs';
import db, { audit, getSetting, setSetting } from '../db.js';
import { authRequired, requireRole } from '../auth.js';

const router = express.Router();
router.use(authRequired);

const adminOnly = requireRole('admin');
const managerOrAdmin = requireRole('admin', 'it_manager');

// Lookups (any authenticated user can read for forms)
router.get('/lookups', (req, res) => {
  const locations = db.prepare('SELECT * FROM locations ORDER BY name').all();
  const departments = db.prepare('SELECT d.*, l.name as location_name FROM departments d LEFT JOIN locations l ON l.id=d.location_id ORDER BY d.name').all();
  const teams = db.prepare(`SELECT t.*, u.name as leader_name FROM teams t LEFT JOIN users u ON u.id=t.leader_id ORDER BY t.name`).all();
  const categories = db.prepare('SELECT * FROM categories ORDER BY sort_order, name').all();
  const subcategories = db.prepare(`SELECT s.*, c.name as category_name, t.name as default_team_name FROM subcategories s LEFT JOIN categories c ON c.id=s.category_id LEFT JOIN teams t ON t.id=s.default_team_id ORDER BY c.sort_order, c.name, s.name`).all();
  const engineers = db.prepare(`SELECT u.id, u.name, u.email, u.role, u.team_id, t.name as team_name FROM users u LEFT JOIN teams t ON t.id=u.team_id WHERE u.role IN ('technician','team_leader','it_manager','admin') AND u.is_active=1 ORDER BY u.name`).all();
  const sla = db.prepare('SELECT * FROM sla_policies ORDER BY response_minutes').all();
  res.json({ locations, departments, teams, categories, subcategories, engineers, sla });
});

// Users
router.get('/users', managerOrAdmin, (req, res) => {
  const users = db.prepare(`SELECT u.id,u.employee_id,u.name,u.name_ar,u.email,u.role,u.team_id,u.department_id,u.location_id,u.phone,u.title,u.is_active,u.language,
    d.name as department_name, l.name as location_name, t.name as team_name
    FROM users u LEFT JOIN departments d ON d.id=u.department_id LEFT JOIN locations l ON l.id=u.location_id LEFT JOIN teams t ON t.id=u.team_id ORDER BY u.name`).all();
  res.json({ users });
});

router.post('/users', adminOnly, (req, res) => {
  const b = req.body || {};
  if (!b.name || !b.email || !b.password || !b.role) return res.status(400).json({ error: 'name, email, password, role are required' });
  try {
    const hash = bcrypt.hashSync(b.password, 10);
    const info = db.prepare(`INSERT INTO users(employee_id,name,name_ar,email,password_hash,role,team_id,department_id,location_id,phone,title,is_active)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).run(b.employee_id||null,b.name,b.name_ar||null,b.email.toLowerCase(),hash,b.role,b.team_id||null,b.department_id||null,b.location_id||null,b.phone||null,b.title||null,b.is_active===0?0:1);
    audit(req.user.id,'create_user','user',info.lastInsertRowid,`Created user ${b.email}`,req.ip);
    res.status(201).json({ id: info.lastInsertRowid });
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return res.status(400).json({ error: 'Email or employee ID already exists' });
    throw e;
  }
});

router.put('/users/:id', adminOnly, (req, res) => {
  const b = req.body || {};
  const existing = db.prepare('SELECT * FROM users WHERE id=?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'User not found' });
  const fields = ['employee_id','name','name_ar','email','role','team_id','department_id','location_id','phone','title','is_active'];
  const sets = []; const params = [];
  for (const f of fields) {
    if (b[f] !== undefined) { sets.push(`${f}=?`); params.push(b[f] === '' ? null : b[f]); }
  }
  if (b.password) { sets.push('password_hash=?'); params.push(bcrypt.hashSync(b.password, 10)); }
  if (sets.length === 0) return res.json({ ok: true });
  params.push(req.params.id);
  db.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id=?`).run(...params);
  audit(req.user.id,'update_user','user',req.params.id,`Updated user ${existing.email}`,req.ip);
  res.json({ ok: true });
});

// Locations
router.post('/locations', adminOnly, (req, res) => {
  const { name, name_ar, address } = req.body || {};
  if (!name) return res.status(400).json({ error: 'Name required' });
  const info = db.prepare('INSERT INTO locations(name,name_ar,address) VALUES(?,?,?)').run(name, name_ar||null, address||null);
  res.status(201).json({ id: info.lastInsertRowid });
});
router.put('/locations/:id', adminOnly, (req, res) => {
  const { name, name_ar, address, is_active } = req.body || {};
  db.prepare('UPDATE locations SET name=COALESCE(?,name), name_ar=COALESCE(?,name_ar), address=COALESCE(?,address), is_active=COALESCE(?,is_active) WHERE id=?')
    .run(name||null, name_ar??null, address??null, is_active ?? null, req.params.id);
  res.json({ ok: true });
});

// Departments
router.post('/departments', adminOnly, (req, res) => {
  const { name, name_ar, location_id } = req.body || {};
  if (!name) return res.status(400).json({ error: 'Name required' });
  const info = db.prepare('INSERT INTO departments(name,name_ar,location_id) VALUES(?,?,?)').run(name, name_ar||null, location_id||null);
  res.status(201).json({ id: info.lastInsertRowid });
});
router.put('/departments/:id', adminOnly, (req, res) => {
  const { name, name_ar, location_id, is_active } = req.body || {};
  db.prepare('UPDATE departments SET name=COALESCE(?,name), name_ar=COALESCE(?,name_ar), location_id=COALESCE(?,location_id), is_active=COALESCE(?,is_active) WHERE id=?')
    .run(name||null, name_ar??null, location_id||null, is_active ?? null, req.params.id);
  res.json({ ok: true });
});

// Teams
router.post('/teams', adminOnly, (req, res) => {
  const { name, name_ar, type, description, leader_id } = req.body || {};
  if (!name || !type) return res.status(400).json({ error: 'Name and type required' });
  const info = db.prepare('INSERT INTO teams(name,name_ar,type,description,leader_id) VALUES(?,?,?,?,?)').run(name,name_ar||null,type,description||null,leader_id||null);
  res.status(201).json({ id: info.lastInsertRowid });
});
router.put('/teams/:id', adminOnly, (req, res) => {
  const { name, name_ar, type, description, leader_id, is_active } = req.body || {};
  db.prepare('UPDATE teams SET name=COALESCE(?,name), name_ar=COALESCE(?,name_ar), type=COALESCE(?,type), description=COALESCE(?,description), leader_id=COALESCE(?,leader_id), is_active=COALESCE(?,is_active) WHERE id=?')
    .run(name||null,name_ar??null,type||null,description??null,leader_id||null,is_active ?? null, req.params.id);
  res.json({ ok: true });
});

// Categories & subcategories
router.post('/categories', adminOnly, (req, res) => {
  const { name, name_ar, icon, is_request, sort_order } = req.body || {};
  if (!name) return res.status(400).json({ error: 'Name required' });
  const info = db.prepare('INSERT INTO categories(name,name_ar,icon,is_request,sort_order) VALUES(?,?,?,?,?)').run(name,name_ar||null,icon||'folder',is_request?1:0,sort_order||0);
  res.status(201).json({ id: info.lastInsertRowid });
});
router.put('/categories/:id', adminOnly, (req, res) => {
  const { name, name_ar, icon, is_request, sort_order, is_active } = req.body || {};
  db.prepare('UPDATE categories SET name=COALESCE(?,name), name_ar=COALESCE(?,name_ar), icon=COALESCE(?,icon), is_request=COALESCE(?,is_request), sort_order=COALESCE(?,sort_order), is_active=COALESCE(?,is_active) WHERE id=?')
    .run(name||null,name_ar??null,icon||null, is_request===undefined?null:(is_request?1:0), sort_order ?? null, is_active ?? null, req.params.id);
  res.json({ ok: true });
});
router.post('/subcategories', adminOnly, (req, res) => {
  const { category_id, name, name_ar, default_team_id, default_priority } = req.body || {};
  if (!category_id || !name) return res.status(400).json({ error: 'category_id and name required' });
  const info = db.prepare('INSERT INTO subcategories(category_id,name,name_ar,default_team_id,default_priority) VALUES(?,?,?,?,?)')
    .run(category_id,name,name_ar||null,default_team_id||null,default_priority||'Medium');
  res.status(201).json({ id: info.lastInsertRowid });
});
router.put('/subcategories/:id', adminOnly, (req, res) => {
  const { name, name_ar, default_team_id, default_priority, is_active } = req.body || {};
  db.prepare('UPDATE subcategories SET name=COALESCE(?,name), name_ar=COALESCE(?,name_ar), default_team_id=COALESCE(?,default_team_id), default_priority=COALESCE(?,default_priority), is_active=COALESCE(?,is_active) WHERE id=?')
    .run(name||null,name_ar??null,default_team_id||null,default_priority||null,is_active ?? null, req.params.id);
  res.json({ ok: true });
});

// Assignment rules
router.get('/rules', managerOrAdmin, (req, res) => {
  const rules = db.prepare(`
    SELECT r.*, c.name as category_name, sc.name as subcategory_name, t.name as team_name, u.name as engineer_name
    FROM assignment_rules r
    LEFT JOIN categories c ON c.id=r.category_id
    LEFT JOIN subcategories sc ON sc.id=r.subcategory_id
    LEFT JOIN teams t ON t.id=r.team_id
    LEFT JOIN users u ON u.id=r.engineer_id
    ORDER BY c.name, sc.name
  `).all();
  res.json({ rules });
});
router.post('/rules', adminOnly, (req, res) => {
  const { category_id, subcategory_id, team_id, engineer_id, priority_override, note, is_active } = req.body || {};
  if (!team_id) return res.status(400).json({ error: 'team_id required' });
  const info = db.prepare('INSERT INTO assignment_rules(category_id,subcategory_id,team_id,engineer_id,priority_override,note,is_active) VALUES(?,?,?,?,?,?,?)')
    .run(category_id||null, subcategory_id||null, team_id, engineer_id||null, priority_override||null, note||null, is_active===0?0:1);
  res.status(201).json({ id: info.lastInsertRowid });
});
router.put('/rules/:id', adminOnly, (req, res) => {
  const { category_id, subcategory_id, team_id, engineer_id, priority_override, note, is_active } = req.body || {};
  db.prepare(`UPDATE assignment_rules SET category_id=?, subcategory_id=?, team_id=COALESCE(?,team_id), engineer_id=?, priority_override=?, note=?, is_active=COALESCE(?,is_active) WHERE id=?`)
    .run(category_id||null, subcategory_id||null, team_id||null, engineer_id||null, priority_override||null, note||null, is_active ?? null, req.params.id);
  res.json({ ok: true });
});
router.delete('/rules/:id', adminOnly, (req, res) => {
  db.prepare('DELETE FROM assignment_rules WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

// SLA
router.get('/sla', managerOrAdmin, (req, res) => {
  res.json({ sla: db.prepare('SELECT * FROM sla_policies ORDER BY response_minutes').all() });
});
router.put('/sla/:priority', adminOnly, (req, res) => {
  const { response_minutes, resolution_minutes } = req.body || {};
  db.prepare('UPDATE sla_policies SET response_minutes=COALESCE(?,response_minutes), resolution_minutes=COALESCE(?,resolution_minutes) WHERE priority=?')
    .run(response_minutes ?? null, resolution_minutes ?? null, req.params.priority);
  res.json({ ok: true });
});

// Settings
router.get('/settings', managerOrAdmin, (req, res) => {
  const rows = db.prepare('SELECT * FROM settings').all();
  const obj = {};
  for (const r of rows) obj[r.key] = r.value;
  if (obj.smtp_pass) obj.smtp_pass = '********';
  res.json({ settings: obj });
});
router.put('/settings', adminOnly, (req, res) => {
  const body = req.body || {};
  for (const [k,v] of Object.entries(body)) {
    if (k === 'smtp_pass' && v === '********') continue;
    setSetting(k, v);
  }
  audit(req.user.id,'update_settings','settings',null,'Settings updated',req.ip);
  res.json({ ok: true });
});

// Audit logs
router.get('/audit', managerOrAdmin, (req, res) => {
  const logs = db.prepare(`SELECT a.*, u.name as user_name, u.email as user_email FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.created_at DESC LIMIT 500`).all();
  res.json({ logs });
});

export default router;
