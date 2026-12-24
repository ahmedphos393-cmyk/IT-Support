import express from 'express';
import db from '../db.js';
import { authRequired, canSeeAllTickets } from '../auth.js';

const router = express.Router();
router.use(authRequired);

router.get('/summary', (req, res) => {
  const user = req.user;
  const now = new Date().toISOString();
  const isManager = canSeeAllTickets(user);
  const isTeam = user.role === 'technician' || user.role === 'team_leader';

  let scopeWhere = '1=1';
  let scopeParams = [];
  if (user.role === 'employee') { scopeWhere = 't.requester_id = ?'; scopeParams = [user.id]; }
  else if (isTeam) { scopeWhere = '(t.assigned_team_id = ? OR t.assigned_engineer_id = ?)'; scopeParams = [user.team_id, user.id]; }

  const count = (where, params=[]) => db.prepare(`SELECT COUNT(*) as c FROM tickets t WHERE ${scopeWhere} AND ${where}`).get(...scopeParams, ...params).c;

  const summary = {
    total: count('1=1'),
    open: count("t.status NOT IN ('Resolved','Closed','Rejected')"),
    new: count("t.status = 'New'"),
    assigned: count("t.status = 'Assigned'"),
    inProgress: count("t.status = 'In Progress'"),
    pendingEmployee: count("t.status = 'Pending Employee Response'"),
    pendingApproval: count("t.status = 'Pending IT Manager Approval'"),
    pendingProcurement: count("t.status = 'Pending Procurement'"),
    resolved: count("t.status = 'Resolved'"),
    closed: count("t.status = 'Closed'"),
    overdue: count("t.status NOT IN ('Resolved','Closed','Rejected') AND t.resolution_due_at < ?", [now]),
    critical: count("t.priority = 'Critical' AND t.status NOT IN ('Resolved','Closed','Rejected')"),
    unassigned: count("t.assigned_engineer_id IS NULL AND t.status NOT IN ('Resolved','Closed','Rejected')"),
    resolvedToday: count("date(t.resolved_at) = date('now')"),
    createdToday: count("date(t.created_at) = date('now')"),
    breached: count("(t.sla_response_breached=1 OR t.sla_resolution_breached=1)"),
  };

  // Recent tickets
  const recent = db.prepare(`
    SELECT t.id,t.ticket_number,t.title,t.status,t.priority,t.created_at,t.updated_at,
           c.name as category_name, req.name as requester_name, team.name as assigned_team_name
    FROM tickets t
    LEFT JOIN categories c ON c.id=t.category_id
    LEFT JOIN users req ON req.id=t.requester_id
    LEFT JOIN teams team ON team.id=t.assigned_team_id
    WHERE ${scopeWhere}
    ORDER BY t.updated_at DESC LIMIT 8
  `).all(...scopeParams);

  // Charts data for manager/team
  let byStatus = [];
  let byPriority = [];
  let byCategory = [];
  let byTeam = [];
  let byDepartment = [];
  let byLocation = [];
  let trend = [];
  let engineerWorkload = [];

  if (isManager || isTeam) {
    const chartScope = isManager ? '1=1' : scopeWhere;
    const chartParams = isManager ? [] : scopeParams;
    byStatus = db.prepare(`SELECT status as name, COUNT(*) as value FROM tickets t WHERE ${chartScope} GROUP BY status`).all(...chartParams);
    byPriority = db.prepare(`SELECT priority as name, COUNT(*) as value FROM tickets t WHERE ${chartScope} GROUP BY priority`).all(...chartParams);
    byCategory = db.prepare(`SELECT c.name as name, COUNT(*) as value FROM tickets t LEFT JOIN categories c ON c.id=t.category_id WHERE ${chartScope} GROUP BY t.category_id ORDER BY value DESC LIMIT 10`).all(...chartParams);
    byTeam = db.prepare(`SELECT COALESCE(tm.name,'Unassigned') as name, COUNT(*) as value FROM tickets t LEFT JOIN teams tm ON tm.id=t.assigned_team_id WHERE ${chartScope} GROUP BY t.assigned_team_id ORDER BY value DESC`).all(...chartParams);
    byDepartment = db.prepare(`SELECT COALESCE(d.name,'Unknown') as name, COUNT(*) as value FROM tickets t LEFT JOIN departments d ON d.id=t.department_id WHERE ${chartScope} GROUP BY t.department_id ORDER BY value DESC LIMIT 10`).all(...chartParams);
    byLocation = db.prepare(`SELECT COALESCE(l.name,'Unknown') as name, COUNT(*) as value FROM tickets t LEFT JOIN locations l ON l.id=t.location_id WHERE ${chartScope} GROUP BY t.location_id ORDER BY value DESC`).all(...chartParams);
    trend = db.prepare(`
      SELECT strftime('%Y-%m', t.created_at) as month,
        COUNT(*) as total,
        SUM(CASE WHEN t.status IN ('Resolved','Closed') THEN 1 ELSE 0 END) as resolved
      FROM tickets t WHERE ${chartScope}
      GROUP BY strftime('%Y-%m', t.created_at)
      ORDER BY month DESC LIMIT 12
    `).all(...chartParams).reverse();
    engineerWorkload = db.prepare(`
      SELECT u.name as name,
        SUM(CASE WHEN t.status NOT IN ('Resolved','Closed','Rejected') THEN 1 ELSE 0 END) as open,
        SUM(CASE WHEN t.status IN ('Resolved','Closed') THEN 1 ELSE 0 END) as closed
      FROM users u
      LEFT JOIN tickets t ON t.assigned_engineer_id = u.id
      WHERE u.is_active=1 AND u.role IN ('technician','team_leader') ${isManager ? '' : 'AND u.team_id = ?'}
      GROUP BY u.id ORDER BY open DESC
    `).all(...(isManager ? [] : [user.team_id]));
  }

  // SLA metrics (manager)
  let sla = null;
  if (isManager) {
    const totals = db.prepare(`SELECT COUNT(*) as total,
      SUM(CASE WHEN sla_response_breached=0 AND first_response_at IS NOT NULL THEN 1 ELSE 0 END) as response_met,
      SUM(CASE WHEN first_response_at IS NOT NULL THEN 1 ELSE 0 END) as responded,
      SUM(CASE WHEN sla_resolution_breached=0 AND resolved_at IS NOT NULL THEN 1 ELSE 0 END) as resolution_met,
      SUM(CASE WHEN resolved_at IS NOT NULL THEN 1 ELSE 0 END) as resolved_count,
      AVG(CASE WHEN first_response_at IS NOT NULL THEN (julianday(first_response_at)-julianday(created_at))*24*60 END) as avg_response_min,
      AVG(CASE WHEN resolved_at IS NOT NULL THEN (julianday(resolved_at)-julianday(created_at))*24*60 END) as avg_resolution_min
      FROM tickets`).get();
    sla = {
      responseCompliance: totals.responded ? Math.round((totals.response_met / totals.responded) * 100) : 100,
      resolutionCompliance: totals.resolved_count ? Math.round((totals.resolution_met / totals.resolved_count) * 100) : 100,
      avgResponseMinutes: Math.round(totals.avg_response_min || 0),
      avgResolutionMinutes: Math.round(totals.avg_resolution_min || 0),
    };
  }

  res.json({ summary, recent, charts: { byStatus, byPriority, byCategory, byTeam, byDepartment, byLocation, trend, engineerWorkload }, sla });
});

export default router;
