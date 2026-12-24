import express from 'express';
import db, { audit } from '../db.js';
import { authRequired } from '../auth.js';

const router = express.Router();
router.use(authRequired);

router.get('/', (req, res) => {
  const { q, category_id } = req.query;
  let where = '1=1';
  const params = [];
  if (q) { where += ' AND (title LIKE ? OR content LIKE ? OR tags LIKE ?)'; const like = `%${q}%`; params.push(like,like,like); }
  if (category_id) { where += ' AND category_id = ?'; params.push(category_id); }
  // employees see only published
  if (req.user.role === 'employee') where += ' AND is_published = 1';
  const articles = db.prepare(`
    SELECT a.*, c.name as category_name, u.name as author_name
    FROM knowledge_articles a
    LEFT JOIN categories c ON c.id=a.category_id
    LEFT JOIN users u ON u.id=a.author_id
    WHERE ${where}
    ORDER BY a.updated_at DESC LIMIT 200
  `).all(...params);
  res.json({ articles });
});

router.get('/:id', (req, res) => {
  const article = db.prepare(`SELECT a.*, c.name as category_name, u.name as author_name FROM knowledge_articles a LEFT JOIN categories c ON c.id=a.category_id LEFT JOIN users u ON u.id=a.author_id WHERE a.id=?`).get(req.params.id);
  if (!article) return res.status(404).json({ error: 'Not found' });
  if (req.user.role === 'employee' && !article.is_published) return res.status(404).json({ error: 'Not found' });
  db.prepare('UPDATE knowledge_articles SET views = views + 1 WHERE id=?').run(req.params.id);
  res.json({ article });
});

router.post('/', (req, res) => {
  if (!['admin','it_manager','team_leader','technician'].includes(req.user.role)) return res.status(403).json({ error: 'Forbidden' });
  const { title, title_ar, category_id, content, content_ar, tags, is_published } = req.body || {};
  if (!title || !content) return res.status(400).json({ error: 'Title and content required' });
  const info = db.prepare(`INSERT INTO knowledge_articles(title,title_ar,category_id,content,content_ar,tags,author_id,is_published) VALUES(?,?,?,?,?,?,?,?)`)
    .run(title, title_ar||null, category_id||null, content, content_ar||null, tags||null, req.user.id, is_published===0?0:1);
  audit(req.user.id,'create_article','knowledge_article',info.lastInsertRowid,title,req.ip);
  res.status(201).json({ id: info.lastInsertRowid });
});

router.put('/:id', (req, res) => {
  if (!['admin','it_manager','team_leader','technician'].includes(req.user.role)) return res.status(403).json({ error: 'Forbidden' });
  const { title, title_ar, category_id, content, content_ar, tags, is_published } = req.body || {};
  db.prepare(`UPDATE knowledge_articles SET title=COALESCE(?,title), title_ar=COALESCE(?,title_ar), category_id=COALESCE(?,category_id), content=COALESCE(?,content), content_ar=COALESCE(?,content_ar), tags=COALESCE(?,tags), is_published=COALESCE(?,is_published), updated_at=datetime('now') WHERE id=?`)
    .run(title||null,title_ar??null,category_id||null,content||null,content_ar??null,tags??null,is_published ?? null, req.params.id);
  res.json({ ok: true });
});

router.post('/:id/helpful', (req, res) => {
  db.prepare('UPDATE knowledge_articles SET helpful_count = helpful_count + 1 WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

router.delete('/:id', (req, res) => {
  if (!['admin','it_manager'].includes(req.user.role)) return res.status(403).json({ error: 'Forbidden' });
  db.prepare('DELETE FROM knowledge_articles WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

export default router;
