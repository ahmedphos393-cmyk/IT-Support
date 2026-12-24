import express from 'express';
import db, { audit } from '../db.js';
import { authRequired } from '../auth.js';

const router = express.Router();
router.use(authRequired);

router.get('/', (req, res) => {
  const { q, status, assigned_to } = req.query;
  const isManager = ['admin','it_manager','team_leader','technician'].includes(req.user.role);
  let where = '1=1';
  const params = [];
  if (!isManager) { where += ' AND a.assigned_to = ?'; params.push(req.user.id); }
  if (q) { where += ' AND (a.asset_tag LIKE ? OR a.asset_type LIKE ? OR a.model LIKE ? OR a.serial_number LIKE ? OR u.name LIKE ?)'; const like=`%${q}%`; params.push(like,like,like,like,like); }
  if (status) { where += ' AND a.status = ?'; params.push(status); }
  if (assigned_to && isManager) { where += ' AND a.assigned_to = ?'; params.push(assigned_to); }
  const assets = db.prepare(`
    SELECT a.*, u.name as assigned_to_name, d.name as department_name, l.name as location_name
    FROM assets a
    LEFT JOIN users u ON u.id=a.assigned_to
    LEFT JOIN departments d ON d.id=a.department_id
    LEFT JOIN locations l ON l.id=a.location_id
    WHERE ${where}
    ORDER BY a.created_at DESC LIMIT 500
  `).all(...params);
  res.json({ assets });
});

router.post('/', (req, res) => {
  if (!['admin','it_manager'].includes(req.user.role)) return res.status(403).json({ error: 'Forbidden' });
  const b = req.body || {};
  if (!b.asset_tag || !b.asset_type) return res.status(400).json({ error: 'asset_tag and asset_type required' });
  try {
    const info = db.prepare(`INSERT INTO assets(asset_tag,asset_type,manufacturer,model,serial_number,assigned_to,department_id,location_id,purchase_date,warranty_expiry,status,notes)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).run(b.asset_tag,b.asset_type,b.manufacturer||null,b.model||null,b.serial_number||null,b.assigned_to||null,b.department_id||null,b.location_id||null,b.purchase_date||null,b.warranty_expiry||null,b.status||'In Use',b.notes||null);
    audit(req.user.id,'create_asset','asset',info.lastInsertRowid,b.asset_tag,req.ip);
    res.status(201).json({ id: info.lastInsertRowid });
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return res.status(400).json({ error: 'Asset tag already exists' });
    throw e;
  }
});

router.put('/:id', (req, res) => {
  if (!['admin','it_manager'].includes(req.user.role)) return res.status(403).json({ error: 'Forbidden' });
  const b = req.body || {};
  const existing = db.prepare('SELECT * FROM assets WHERE id=?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Not found' });
  db.prepare(`UPDATE assets SET asset_tag=COALESCE(?,asset_tag), asset_type=COALESCE(?,asset_type), manufacturer=COALESCE(?,manufacturer), model=COALESCE(?,model), serial_number=COALESCE(?,serial_number), assigned_to=?, department_id=?, location_id=?, purchase_date=COALESCE(?,purchase_date), warranty_expiry=COALESCE(?,warranty_expiry), status=COALESCE(?,status), notes=COALESCE(?,notes) WHERE id=?`)
    .run(b.asset_tag||null,b.asset_type||null,b.manufacturer??null,b.model??null,b.serial_number??null,b.assigned_to ?? existing.assigned_to, b.department_id ?? existing.department_id, b.location_id ?? existing.location_id, b.purchase_date??null,b.warranty_expiry??null,b.status||null,b.notes??null, req.params.id);
  res.json({ ok: true });
});

router.get('/:id/tickets', (req, res) => {
  const asset = db.prepare('SELECT * FROM assets WHERE id=?').get(req.params.id);
  if (!asset) return res.status(404).json({ error: 'Not found' });
  const tickets = db.prepare(`SELECT id,ticket_number,title,status,priority,created_at FROM tickets WHERE asset_tag=? ORDER BY created_at DESC`).all(asset.asset_tag);
  res.json({ tickets });
});

export default router;
