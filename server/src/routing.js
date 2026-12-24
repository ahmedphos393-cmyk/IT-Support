import db from './db.js';

export function resolveAssignment({ category_id, subcategory_id }) {
  // subcategory-specific rule
  const subRule = db.prepare(`SELECT * FROM assignment_rules WHERE is_active=1 AND subcategory_id = ? ORDER BY id DESC LIMIT 1`).get(subcategory_id);
  if (subRule) return { team_id: subRule.team_id, engineer_id: subRule.engineer_id, priority_override: subRule.priority_override, rule_id: subRule.id, source: 'subcategory_rule' };

  // category rule
  const catRule = db.prepare(`SELECT * FROM assignment_rules WHERE is_active=1 AND category_id = ? AND subcategory_id IS NULL ORDER BY id DESC LIMIT 1`).get(category_id);
  if (catRule) return { team_id: catRule.team_id, engineer_id: catRule.engineer_id, priority_override: catRule.priority_override, rule_id: catRule.id, source: 'category_rule' };

  // fallback to subcategory default
  const sub = db.prepare('SELECT default_team_id, default_priority FROM subcategories WHERE id = ?').get(subcategory_id);
  if (sub?.default_team_id) return { team_id: sub.default_team_id, engineer_id: null, priority_override: null, rule_id: null, source: 'subcategory_default' };

  // last resort: IT management team
  const mgmt = db.prepare("SELECT id FROM teams WHERE type='management' AND is_active=1 ORDER BY id LIMIT 1").get();
  return { team_id: mgmt?.id || null, engineer_id: null, priority_override: null, rule_id: null, source: 'fallback' };
}

export function pickEngineerForTeam(teamId) {
  if (!teamId) return null;
  // least loaded active technician/team_leader in team
  const row = db.prepare(`
    SELECT u.id, COUNT(t.id) as open_count
    FROM users u
    LEFT JOIN tickets t ON t.assigned_engineer_id = u.id AND t.status NOT IN ('Resolved','Closed','Rejected')
    WHERE u.team_id = ? AND u.is_active = 1 AND u.role IN ('technician','team_leader')
    GROUP BY u.id
    ORDER BY open_count ASC, u.id ASC
    LIMIT 1
  `).get(teamId);
  return row?.id || null;
}
