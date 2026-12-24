import nodemailer from 'nodemailer';
import db, { addNotification, getSetting } from './db.js';

function getTransporter() {
  const host = getSetting('smtp_host', '');
  if (!host) return null;
  const port = parseInt(getSetting('smtp_port', '587'), 10);
  const secure = getSetting('smtp_secure', 'false') === 'true';
  const user = getSetting('smtp_user', '');
  const pass = getSetting('smtp_pass', '');
  return nodemailer.createTransport({
    host, port, secure,
    auth: user ? { user, pass } : undefined,
    tls: { rejectUnauthorized: false }
  });
}

export async function sendEmail(to, subject, text) {
  const transporter = getTransporter();
  if (!transporter || !to) return { sent: false, reason: 'smtp_not_configured_or_no_recipient' };
  const from = getSetting('smtp_from', 'it-support@phosphatemisr.com');
  try {
    await transporter.sendMail({ from, to, subject, text });
    return { sent: true };
  } catch (e) {
    console.error('Email send failed:', e.message);
    return { sent: false, reason: e.message };
  }
}

export async function notifyUser(userId, ticketId, title, message, type = 'info', emailSubject = null) {
  addNotification(userId, ticketId, title, message, type);
  const user = db.prepare('SELECT email, name FROM users WHERE id = ?').get(userId);
  if (user?.email) {
    const subject = emailSubject || `[IT Support] ${title}`;
    const body = `Hello ${user.name},\n\n${message}\n\nPlease log in to the IT Support Portal for details.\n\nPhosphate Misr IT Department`;
    // fire-and-forget
    sendEmail(user.email, subject, body).catch(() => {});
  }
}

export async function notifyUsers(userIds, ticketId, title, message, type='info') {
  const unique = [...new Set(userIds.filter(Boolean))];
  for (const uid of unique) await notifyUser(uid, ticketId, title, message, type);
}

export function getTeamMemberIds(teamId) {
  if (!teamId) return [];
  return db.prepare("SELECT id FROM users WHERE team_id = ? AND is_active = 1 AND role IN ('technician','team_leader')").all(teamId).map(r => r.id);
}

export function getTeamLeaderId(teamId) {
  const team = db.prepare('SELECT leader_id FROM teams WHERE id = ?').get(teamId);
  return team?.leader_id || null;
}

export function getItManagerIds() {
  return db.prepare("SELECT id FROM users WHERE role IN ('it_manager','admin') AND is_active = 1").all().map(r => r.id);
}
