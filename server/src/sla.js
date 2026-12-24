import db, { getSetting, addHistory } from './db.js';
import { notifyUser, notifyUsers, getTeamLeaderId, getItManagerIds } from './notify.js';

let started = false;
export function startSlaMonitor() {
  if (started) return;
  started = true;
  const run = async () => {
    try {
      const now = new Date();
      const nowIso = now.toISOString();
      // SLA response breach
      const respBreaches = db.prepare(`
        SELECT t.id, t.ticket_number, t.assigned_team_id, t.assigned_engineer_id, t.requester_id
        FROM tickets t
        WHERE t.first_response_at IS NULL
          AND t.sla_response_breached = 0
          AND t.response_due_at IS NOT NULL
          AND t.response_due_at < ?
          AND t.status NOT IN ('Resolved','Closed','Rejected')
      `).all(nowIso);
      for (const t of respBreaches) {
        db.prepare('UPDATE tickets SET sla_response_breached=1, updated_at=? WHERE id=?').run(nowIso, t.id);
        addHistory(t.id, null, 'sla_breach', 'sla_response', null, 'breached', 'Response SLA breached');
        const targets = [t.assigned_engineer_id, getTeamLeaderId(t.assigned_team_id), ...getItManagerIds()].filter(Boolean);
        await notifyUsers(targets, t.id, 'SLA response breached', `Ticket ${t.ticket_number} has breached its response SLA.`, 'sla');
      }

      // SLA resolution breach
      const resBreaches = db.prepare(`
        SELECT t.id, t.ticket_number, t.assigned_team_id, t.assigned_engineer_id, t.requester_id
        FROM tickets t
        WHERE t.resolved_at IS NULL
          AND t.sla_resolution_breached = 0
          AND t.resolution_due_at IS NOT NULL
          AND t.resolution_due_at < ?
          AND t.status NOT IN ('Resolved','Closed','Rejected')
      `).all(nowIso);
      for (const t of resBreaches) {
        db.prepare('UPDATE tickets SET sla_resolution_breached=1, updated_at=? WHERE id=?').run(nowIso, t.id);
        addHistory(t.id, null, 'sla_breach', 'sla_resolution', null, 'breached', 'Resolution SLA breached');
        const targets = [t.assigned_engineer_id, getTeamLeaderId(t.assigned_team_id), ...getItManagerIds()].filter(Boolean);
        await notifyUsers(targets, t.id, 'SLA resolution breached', `Ticket ${t.ticket_number} has breached its resolution SLA. Escalation required.`, 'sla');
      }

      // Auto-close resolved tickets after configured hours
      const autoCloseHours = parseInt(getSetting('auto_close_resolved_hours', '48'), 10);
      if (autoCloseHours > 0) {
        const cutoff = new Date(now.getTime() - autoCloseHours * 3600000).toISOString();
        const toClose = db.prepare(`
          SELECT id, ticket_number, requester_id FROM tickets
          WHERE status = 'Resolved' AND resolved_at IS NOT NULL AND resolved_at < ?
        `).all(cutoff);
        for (const t of toClose) {
          db.prepare("UPDATE tickets SET status='Closed', closed_at=?, updated_at=? WHERE id=?").run(nowIso, nowIso, t.id);
          addHistory(t.id, null, 'auto_closed', 'status', 'Resolved', 'Closed', `Auto-closed after ${autoCloseHours}h without employee response`);
          await notifyUser(t.requester_id, t.id, 'Ticket auto-closed', `Ticket ${t.ticket_number} was automatically closed after resolution confirmation window.`, 'status');
        }
      }
    } catch (e) {
      console.error('SLA monitor error:', e.message);
    }
  };
  run();
  setInterval(run, 60 * 1000);
}
