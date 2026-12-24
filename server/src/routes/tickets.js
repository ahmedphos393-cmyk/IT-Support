import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import db, { nextTicketNumber, addHistory, addNotification, computeSlaDue, audit, nowIso, getSetting } from '../db.js';
import { authRequired, canManageTickets, canSeeAllTickets } from '../auth.js';
import { resolveAssignment, pickEngineerForTeam } from '../routing.js';
import { notifyUser, notifyUsers, getTeamMemberIds, getTeamLeaderId, getItManagerIds } from '../notify.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadDir = path.join(__dirname, '..', '..', 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const safe = Date.now() + '-' + Math.round(Math.random()*1e9) + path.extname(file.originalname || '');
    cb(null, safe);
  }
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } }); // 10MB

const router = express.Router();
router.use(authRequired);

function ticketScopeWhere(user) {
  if (canSeeAllTickets(user)) return { where: '1=1', params: [] };
  if (user.role === 'team_leader' || user.role === 'technician') {
    // see team tickets or assigned to me
    return { where: '(t.assigned_team_id = ? OR t.assigned_engineer_id = ?)', params: [user.team_id, user.id] };
  }
  // employee
  return { where: 't.requester_id = ?', params: [user.id] };
}

function getTicketById(id) {
  return db.prepare(`
    SELECT t.*,
      c.name as category_name, c.name_ar as category_name_ar, c.is_request as category_is_request,
      sc.name as subcategory_name,
      req.name as requester_name, req.email as requester_email, req.employee_id as requester_employee_id,
      dept.name as department_name, loc.name as location_name,
      team.name as assigned_team_name, eng.name as assigned_engineer_name
    FROM tickets t
    LEFT JOIN categories c ON c.id=t.category_id
    LEFT JOIN subcategories sc ON sc.id=t.subcategory_id
    LEFT JOIN users req ON req.id=t.requester_id
    LEFT JOIN departments dept ON dept.id=t.department_id
    LEFT JOIN locations loc ON loc.id=t.location_id
    LEFT JOIN teams team ON team.id=t.assigned_team_id
    LEFT JOIN users eng ON eng.id=t.assigned_engineer_id
    WHERE t.id = ?
  `).get(id);
}

function canViewTicket(user, ticket) {
  if (canSeeAllTickets(user)) return true;
  if (user.role === 'employee') return ticket.requester_id === user.id;
  if (user.role === 'technician' || user.role === 'team_leader') return ticket.assigned_team_id === user.team_id || ticket.assigned_engineer_id === user.id;
  return false;
}

router.get('/meta/form', (req, res) => {
  const categories = db.prepare('SELECT * FROM categories WHERE is_active=1 ORDER BY sort_order, name').all();
  const subcategories = db.prepare('SELECT * FROM subcategories WHERE is_active=1 ORDER BY name').all();
  const locations = db.prepare('SELECT * FROM locations WHERE is_active=1 ORDER BY name').all();
  const departments = db.prepare('SELECT * FROM departments WHERE is_active=1 ORDER BY name').all();
  const teams = db.prepare("SELECT id,name,type FROM teams WHERE is_active=1 ORDER BY name").all();
  const myAssets = db.prepare('SELECT id, asset_tag, asset_type, manufacturer, model FROM assets WHERE assigned_to = ? ORDER BY asset_tag').all(req.user.id);
  const sla = db.prepare('SELECT * FROM sla_policies ORDER BY response_minutes').all();
  res.json({ categories, subcategories, locations, departments, teams, myAssets, sla, currentUser: req.user });
});

router.post('/', upload.array('attachments', 5), async (req, res) => {
  try {
    const b = req.body || {};
    const title = (b.title || '').trim();
    const description = (b.description || '').trim();
    const category_id = parseInt(b.category_id, 10);
    const subcategory_id = parseInt(b.subcategory_id, 10);
    if (!title || !description || !category_id || !subcategory_id) {
      return res.status(400).json({ error: 'Title, description, category, and subcategory are required' });
    }
    const cat = db.prepare('SELECT * FROM categories WHERE id=?').get(category_id);
    const sub = db.prepare('SELECT * FROM subcategories WHERE id=? AND category_id=?').get(subcategory_id, category_id);
    if (!cat || !sub) return res.status(400).json({ error: 'Invalid category or subcategory' });

    const requester = db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id);
    const isRequest = cat.is_request ? 1 : 0;
    const priority = b.priority || sub.default_priority || 'Medium';

    // Routing
    const assignment = resolveAssignment({ category_id, subcategory_id });
    let assigned_team_id = assignment.team_id || sub.default_team_id;
    let assigned_engineer_id = assignment.engineer_id || null;
    // auto-pick engineer by workload for non-request incidents? keep null for manager approval, else optional
    if (!isRequest && assigned_team_id && !assigned_engineer_id) {
      // leave unassigned within team for team leader to assign, but team is assigned. (meets "never leave without responsible team")
      assigned_engineer_id = null;
    }
    // For procurement requests, assign to management team and IT manager queue
    if (isRequest) {
      const mgmt = db.prepare("SELECT id FROM teams WHERE type='management' AND is_active=1 ORDER BY id LIMIT 1").get();
      assigned_team_id = mgmt?.id || assigned_team_id;
      assigned_engineer_id = null;
    }

    const status = isRequest ? 'Pending IT Manager Approval' : (assigned_engineer_id ? 'Assigned' : 'Assigned');
    // if team assigned but no engineer, status Assigned (to team) is acceptable; use 'New' only if no team - but we avoid that.
    const finalStatus = assigned_team_id ? (isRequest ? 'Pending IT Manager Approval' : 'Assigned') : 'New';

    const ticketNumber = nextTicketNumber();
    const createdAt = nowIso();
    const { responseDue, resolutionDue } = computeSlaDue(priority, createdAt);

    const info = db.prepare(`
      INSERT INTO tickets (
        ticket_number,title,description,category_id,subcategory_id,requester_id,assigned_team_id,assigned_engineer_id,
        priority,status,location_id,department_id,building,floor,office_number,computer_name,asset_tag,contact_phone,
        is_request,requested_item,quantity,business_justification,required_date,procurement_status,
        response_due_at,resolution_due_at,created_at,updated_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    `).run(
      ticketNumber, title, description, category_id, subcategory_id, requester.id, assigned_team_id, assigned_engineer_id,
      priority, finalStatus,
      b.location_id ? parseInt(b.location_id,10) : requester.location_id,
      b.department_id ? parseInt(b.department_id,10) : requester.department_id,
      b.building || null, b.floor || null, b.office_number || null, b.computer_name || null, b.asset_tag || null,
      b.contact_phone || requester.phone || null,
      isRequest,
      isRequest ? (b.requested_item || null) : null,
      isRequest && b.quantity ? parseInt(b.quantity,10) : null,
      isRequest ? (b.business_justification || null) : null,
      isRequest ? (b.required_date || null) : null,
      isRequest ? 'Pending Approval' : null,
      responseDue, resolutionDue, createdAt, createdAt
    );
    const ticketId = info.lastInsertRowid;

    // attachments
    for (const file of (req.files || [])) {
      db.prepare(`INSERT INTO ticket_attachments(ticket_id,uploaded_by,original_name,stored_name,mime_type,size) VALUES(?,?,?,?,?,?)`)
        .run(ticketId, requester.id, file.originalname, file.filename, file.mimetype, file.size);
    }

    addHistory(ticketId, requester.id, 'created', 'status', null, finalStatus, `Ticket created by ${requester.name}`);
    addHistory(ticketId, null, 'auto_routed', 'assigned_team_id', null, String(assigned_team_id || ''), `Routing source: ${assignment.source}`);
    if (assigned_engineer_id) addHistory(ticketId, null, 'auto_assigned', 'assigned_engineer_id', null, String(assigned_engineer_id), 'Auto-assigned by workload');

    // Approval record for requests
    if (isRequest) {
      db.prepare(`INSERT INTO approvals(ticket_id,stage,status) VALUES(?,?,?)`).run(ticketId, 'manager_approval', 'Pending');
      addHistory(ticketId, requester.id, 'approval_requested', 'approval', null, 'Pending', 'IT Manager approval requested');
    }

    // Notifications
    await notifyUser(requester.id, ticketId, 'Ticket created', `Your ticket ${ticketNumber} was created successfully.`, 'ticket');
    const teamMemberIds = getTeamMemberIds(assigned_team_id);
    await notifyUsers(teamMemberIds, ticketId, 'New ticket assigned to your team', `Ticket ${ticketNumber} (${priority}) was assigned to your team: ${title}`, 'assignment');
    const leaderId = getTeamLeaderId(assigned_team_id);
    if (leaderId) await notifyUser(leaderId, ticketId, 'New ticket for your team', `Ticket ${ticketNumber} (${priority}) requires attention: ${title}`, 'assignment');
    if (isRequest) {
      const managers = getItManagerIds();
      await notifyUsers(managers, ticketId, 'Approval required', `Ticket ${ticketNumber} requires IT Manager approval: ${title}`, 'approval');
    }

    audit(req.user.id, 'create_ticket', 'ticket', ticketId, `Created ${ticketNumber}`, req.ip);

    const ticket = getTicketById(ticketId);
    res.status(201).json({ ticket });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message || 'Failed to create ticket' });
  }
});

router.get('/', (req, res) => {
  const user = req.user;
  const { status, priority, category_id, team_id, assigned_engineer_id, mine, q, requester_id, date_from, date_to, overdue, unassigned } = req.query;
  const scope = ticketScopeWhere(user);
  const where = [scope.where];
  const params = [...scope.params];

  if (mine === '1') { where.push('t.requester_id = ?'); params.push(user.id); }
  if (status) { where.push('t.status = ?'); params.push(status); }
  if (priority) { where.push('t.priority = ?'); params.push(priority); }
  if (category_id) { where.push('t.category_id = ?'); params.push(category_id); }
  if (team_id) { where.push('t.assigned_team_id = ?'); params.push(team_id); }
  if (assigned_engineer_id) { where.push('t.assigned_engineer_id = ?'); params.push(assigned_engineer_id); }
  if (requester_id && canSeeAllTickets(user)) { where.push('t.requester_id = ?'); params.push(requester_id); }
  if (date_from) { where.push('date(t.created_at) >= date(?)'); params.push(date_from); }
  if (date_to) { where.push('date(t.created_at) <= date(?)'); params.push(date_to); }
  if (overdue === '1') { where.push("t.status NOT IN ('Resolved','Closed','Rejected') AND t.resolution_due_at < datetime('now')"); }
  if (unassigned === '1') { where.push('t.assigned_engineer_id IS NULL'); }
  if (q) {
    where.push(`(t.ticket_number LIKE ? OR t.title LIKE ? OR t.description LIKE ? OR req.name LIKE ? OR req.employee_id LIKE ?)`);
    const like = `%${q}%`;
    params.push(like, like, like, like, like);
  }

  const sql = `
    SELECT t.id, t.ticket_number, t.title, t.priority, t.status, t.created_at, t.updated_at, t.resolution_due_at,
           t.sla_response_breached, t.sla_resolution_breached, t.is_request, t.procurement_status,
           c.name as category_name, sc.name as subcategory_name,
           req.name as requester_name, req.employee_id as requester_employee_id,
           dept.name as department_name, loc.name as location_name,
           team.name as assigned_team_name, eng.name as assigned_engineer_name,
           t.assigned_team_id, t.assigned_engineer_id, t.requester_id
    FROM tickets t
    LEFT JOIN categories c ON c.id=t.category_id
    LEFT JOIN subcategories sc ON sc.id=t.subcategory_id
    LEFT JOIN users req ON req.id=t.requester_id
    LEFT JOIN departments dept ON dept.id=t.department_id
    LEFT JOIN locations loc ON loc.id=t.location_id
    LEFT JOIN teams team ON team.id=t.assigned_team_id
    LEFT JOIN users eng ON eng.id=t.assigned_engineer_id
    WHERE ${where.join(' AND ')}
    ORDER BY CASE t.priority WHEN 'Critical' THEN 1 WHEN 'High' THEN 2 WHEN 'Medium' THEN 3 ELSE 4 END, t.updated_at DESC
    LIMIT 500
  `;
  const tickets = db.prepare(sql).all(...params);
  res.json({ tickets });
});

router.get('/:id', (req, res) => {
  const ticket = getTicketById(req.params.id);
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
  if (!canViewTicket(req.user, ticket)) return res.status(403).json({ error: 'Forbidden' });
  const comments = db.prepare(`
    SELECT tc.*, u.name as user_name, u.role as user_role
    FROM ticket_comments tc JOIN users u ON u.id=tc.user_id
    WHERE tc.ticket_id = ? ORDER BY tc.created_at ASC
  `).all(ticket.id);
  // hide internal notes from employees
  const filteredComments = (req.user.role === 'employee')
    ? comments.filter(c => !c.is_internal)
    : comments;
  const attachments = db.prepare(`SELECT a.*, u.name as uploaded_by_name FROM ticket_attachments a LEFT JOIN users u ON u.id=a.uploaded_by WHERE a.ticket_id=? ORDER BY a.created_at DESC`).all(ticket.id);
  const history = db.prepare(`SELECT h.*, u.name as user_name FROM ticket_history h LEFT JOIN users u ON u.id=h.user_id WHERE h.ticket_id=? ORDER BY h.created_at DESC`).all(ticket.id);
  const approvals = db.prepare(`SELECT a.*, u.name as approver_name FROM approvals a LEFT JOIN users u ON u.id=a.approver_id WHERE a.ticket_id=? ORDER BY a.created_at ASC`).all(ticket.id);
  const requester = db.prepare('SELECT id,name,email,employee_id,phone,department_id,location_id FROM users WHERE id=?').get(ticket.requester_id);
  res.json({ ticket, comments: filteredComments, attachments, history, approvals, requester });
});

router.post('/:id/comments', upload.array('attachments', 3), async (req, res) => {
  const ticket = getTicketById(req.params.id);
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
  if (!canViewTicket(req.user, ticket)) return res.status(403).json({ error: 'Forbidden' });
  const comment = (req.body.comment || '').trim();
  if (!comment) return res.status(400).json({ error: 'Comment is required' });
  const isInternal = (req.user.role !== 'employee' && (req.body.is_internal === '1' || req.body.is_internal === 'true')) ? 1 : 0;
  const info = db.prepare('INSERT INTO ticket_comments(ticket_id,user_id,comment,is_internal) VALUES(?,?,?,?)').run(ticket.id, req.user.id, comment, isInternal);
  const commentId = info.lastInsertRowid;
  for (const file of (req.files || [])) {
    db.prepare(`INSERT INTO ticket_attachments(ticket_id,comment_id,uploaded_by,original_name,stored_name,mime_type,size) VALUES(?,?,?,?,?,?,?)`)
      .run(ticket.id, commentId, req.user.id, file.originalname, file.filename, file.mimetype, file.size);
  }
  const now = nowIso();
  db.prepare('UPDATE tickets SET updated_at=? WHERE id=?').run(now, ticket.id);
  // first response tracking
  if (canManageTickets(req.user) && !ticket.first_response_at && req.user.id !== ticket.requester_id) {
    db.prepare('UPDATE tickets SET first_response_at=?, updated_at=? WHERE id=?').run(now, now, ticket.id);
    addHistory(ticket.id, req.user.id, 'first_response', 'first_response_at', null, now, 'First response recorded');
  }
  addHistory(ticket.id, req.user.id, isInternal ? 'internal_note' : 'comment', null, null, null, isInternal ? 'Internal note added' : 'Comment added');

  // notify other party
  if (req.user.id === ticket.requester_id) {
    // notify assignee/team
    const targets = [ticket.assigned_engineer_id, getTeamLeaderId(ticket.assigned_team_id)].filter(Boolean);
    await notifyUsers(targets, ticket.id, 'Employee replied', `Ticket ${ticket.ticket_number} has a new reply from the requester.`, 'comment');
  } else if (!isInternal) {
    await notifyUser(ticket.requester_id, ticket.id, 'New reply on your ticket', `Ticket ${ticket.ticket_number} has a new update from IT.`, 'comment');
  }

  res.status(201).json({ ok: true, id: commentId });
});

function ensureManager(user, res) {
  if (!['admin','it_manager','team_leader'].includes(user.role)) { res.status(403).json({ error: 'Forbidden' }); return false; }
  return true;
}

router.patch('/:id', async (req, res) => {
  const ticket = getTicketById(req.params.id);
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
  if (!canViewTicket(req.user, ticket)) return res.status(403).json({ error: 'Forbidden' });
  const user = req.user;
  const { status, priority, assigned_team_id, assigned_engineer_id, note } = req.body || {};
  const now = nowIso();

  if ((assigned_team_id !== undefined || assigned_engineer_id !== undefined) && !['admin','it_manager','team_leader'].includes(user.role)) {
    return res.status(403).json({ error: 'Only managers/team leaders can assign tickets' });
  }

  const updates = [];
  const params = [];
  const set = (field, val) => { updates.push(`${field}=?`); params.push(val); };

  if (priority && ['Low','Medium','High','Critical'].includes(priority) && priority !== ticket.priority) {
    if (!canManageTickets(user)) return res.status(403).json({ error: 'Forbidden' });
    set('priority', priority);
    const sla = computeSlaDue(priority, ticket.created_at);
    if (sla.responseDue) set('response_due_at', sla.responseDue);
    if (sla.resolutionDue) set('resolution_due_at', sla.resolutionDue);
    addHistory(ticket.id, user.id, 'priority_changed', 'priority', ticket.priority, priority, note || null);
  }

  if (assigned_team_id !== undefined) {
    const newTeam = assigned_team_id ? parseInt(assigned_team_id,10) : null;
    if (newTeam !== ticket.assigned_team_id) {
      set('assigned_team_id', newTeam);
      addHistory(ticket.id, user.id, 'reassigned_team', 'assigned_team_id', ticket.assigned_team_id, newTeam, note || 'Team reassigned');
      if (newTeam) {
        const members = getTeamMemberIds(newTeam);
        await notifyUsers(members, ticket.id, 'Ticket assigned to your team', `Ticket ${ticket.ticket_number} was assigned to your team.`, 'assignment');
        const leader = getTeamLeaderId(newTeam);
        if (leader) await notifyUser(leader, ticket.id, 'Ticket assigned to your team', `Ticket ${ticket.ticket_number} was assigned to your team.`, 'assignment');
      }
    }
  }

  if (assigned_engineer_id !== undefined) {
    const newEng = assigned_engineer_id ? parseInt(assigned_engineer_id,10) : null;
    if (newEng !== ticket.assigned_engineer_id) {
      // validate engineer belongs to assigned team (if any)
      if (newEng) {
        const eng = db.prepare('SELECT * FROM users WHERE id=? AND is_active=1').get(newEng);
        if (!eng) return res.status(400).json({ error: 'Engineer not found' });
        if (ticket.assigned_team_id && eng.team_id !== ticket.assigned_team_id && !['admin','it_manager'].includes(user.role)) {
          return res.status(400).json({ error: 'Engineer must belong to the assigned team' });
        }
      }
      set('assigned_engineer_id', newEng);
      if (!ticket.first_response_at && newEng) { /* no-op */ }
      addHistory(ticket.id, user.id, 'assigned_engineer', 'assigned_engineer_id', ticket.assigned_engineer_id, newEng, note || 'Engineer assignment changed');
      if (newEng) await notifyUser(newEng, ticket.id, 'Ticket assigned to you', `Ticket ${ticket.ticket_number} has been assigned to you.`, 'assignment');
    }
  }

  if (status && status !== ticket.status) {
    const allowed = ['New','Assigned','In Progress','Pending Employee Response','Pending IT Manager Approval','Pending Procurement','Pending External Vendor','On Hold','Resolved','Closed','Reopened','Rejected'];
    if (!allowed.includes(status)) return res.status(400).json({ error: 'Invalid status' });

    // permission checks
    if (['Resolved','Closed','Rejected'].includes(status) && !canManageTickets(user)) return res.status(403).json({ error: 'Forbidden' });
    if (status === 'Closed' && user.role === 'employee' && ticket.requester_id !== user.id) return res.status(403).json({ error: 'Forbidden' });
    if (status === 'Reopened' && !(user.role === 'employee' && ticket.requester_id === user.id) && !canSeeAllTickets(user)) {
      // allow requester or managers
      if (!(user.role === 'employee' && ticket.requester_id === user.id)) return res.status(403).json({ error: 'Only requester or manager can reopen' });
    }

    // employee can only confirm close / reopen their own
    if (user.role === 'employee' && !['Closed','Reopened'].includes(status)) {
      return res.status(403).json({ error: 'Employees can only confirm or reopen tickets' });
    }

    set('status', status);
    if (status === 'In Progress' && !ticket.first_response_at) set('first_response_at', now);
    if (status === 'Resolved') { set('resolved_at', now); }
    if (status === 'Closed') { set('closed_at', now); }
    if (status === 'Reopened') { set('resolved_at', null); set('closed_at', null); set('reopened_count', (ticket.reopened_count || 0) + 1); }
    addHistory(ticket.id, user.id, 'status_changed', 'status', ticket.status, status, note || null);

    // notifications for status change
    if (status === 'Resolved') {
      await notifyUser(ticket.requester_id, ticket.id, 'Ticket resolved', `Ticket ${ticket.ticket_number} has been resolved. Please confirm if the issue is fixed.`, 'status');
    } else if (status === 'Closed') {
      await notifyUser(ticket.requester_id, ticket.id, 'Ticket closed', `Ticket ${ticket.ticket_number} has been closed.`, 'status');
    } else if (status === 'Reopened') {
      const targets = [ticket.assigned_engineer_id, getTeamLeaderId(ticket.assigned_team_id)].filter(Boolean);
      await notifyUsers(targets, ticket.id, 'Ticket reopened', `Ticket ${ticket.ticket_number} was reopened by the requester.`, 'status');
    } else {
      await notifyUser(ticket.requester_id, ticket.id, 'Ticket status updated', `Ticket ${ticket.ticket_number} status changed to ${status}.`, 'status');
    }
  }

  if (updates.length === 0) return res.json({ ok: true, ticket: getTicketById(ticket.id) });
  set('updated_at', now);
  params.push(ticket.id);
  db.prepare(`UPDATE tickets SET ${updates.join(', ')} WHERE id=?`).run(...params);
  audit(user.id, 'update_ticket', 'ticket', ticket.id, `Updated ticket ${ticket.ticket_number}`, req.ip);
  res.json({ ticket: getTicketById(ticket.id) });
});

router.post('/:id/approve', async (req, res) => {
  const ticket = getTicketById(req.params.id);
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
  if (!['admin','it_manager'].includes(req.user.role)) return res.status(403).json({ error: 'Only IT Manager/Admin can approve' });
  const { comments, next_stage } = req.body || {};
  const now = nowIso();
  const pending = db.prepare("SELECT * FROM approvals WHERE ticket_id=? AND status='Pending' ORDER BY id DESC LIMIT 1").get(ticket.id);
  if (pending) {
    db.prepare("UPDATE approvals SET status='Approved', approver_id=?, comments=?, decided_at=? WHERE id=?").run(req.user.id, comments || null, now, pending.id);
  } else {
    db.prepare("INSERT INTO approvals(ticket_id,approver_id,stage,status,comments,decided_at) VALUES(?,?,?,?,?,?)").run(ticket.id, req.user.id, 'manager_approval', 'Approved', comments || null, now);
  }
  // move to procurement or assigned for fulfillment
  const newStatus = next_stage === 'procurement' ? 'Pending Procurement' : 'Assigned';
  db.prepare('UPDATE tickets SET status=?, procurement_status=?, updated_at=? WHERE id=?')
    .run(newStatus, next_stage === 'procurement' ? 'Approved - Procurement' : 'Approved', now, ticket.id);
  addHistory(ticket.id, req.user.id, 'approved', 'approval', 'Pending', 'Approved', comments || 'Request approved');
  addHistory(ticket.id, req.user.id, 'status_changed', 'status', ticket.status, newStatus, 'Moved after approval');
  await notifyUser(ticket.requester_id, ticket.id, 'Request approved', `Your request ${ticket.ticket_number} was approved by IT Manager.`, 'approval');
  audit(req.user.id, 'approve_ticket', 'ticket', ticket.id, `Approved ${ticket.ticket_number}`, req.ip);
  res.json({ ticket: getTicketById(ticket.id) });
});

router.post('/:id/reject', async (req, res) => {
  const ticket = getTicketById(req.params.id);
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
  if (!['admin','it_manager'].includes(req.user.role)) return res.status(403).json({ error: 'Only IT Manager/Admin can reject' });
  const { comments } = req.body || {};
  const now = nowIso();
  const pending = db.prepare("SELECT * FROM approvals WHERE ticket_id=? AND status='Pending' ORDER BY id DESC LIMIT 1").get(ticket.id);
  if (pending) {
    db.prepare("UPDATE approvals SET status='Rejected', approver_id=?, comments=?, decided_at=? WHERE id=?").run(req.user.id, comments || null, now, pending.id);
  } else {
    db.prepare("INSERT INTO approvals(ticket_id,approver_id,stage,status,comments,decided_at) VALUES(?,?,?,?,?,?)").run(ticket.id, req.user.id, 'manager_approval', 'Rejected', comments || null, now);
  }
  db.prepare("UPDATE tickets SET status='Rejected', procurement_status='Rejected', updated_at=?, closed_at=? WHERE id=?").run(now, now, ticket.id);
  addHistory(ticket.id, req.user.id, 'rejected', 'approval', 'Pending', 'Rejected', comments || 'Request rejected');
  await notifyUser(ticket.requester_id, ticket.id, 'Request rejected', `Your request ${ticket.ticket_number} was rejected. Reason: ${comments || 'No reason provided'}`, 'approval');
  audit(req.user.id, 'reject_ticket', 'ticket', ticket.id, `Rejected ${ticket.ticket_number}`, req.ip);
  res.json({ ticket: getTicketById(ticket.id) });
});

router.post('/:id/procurement', async (req, res) => {
  const ticket = getTicketById(req.params.id);
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
  if (!['admin','it_manager'].includes(req.user.role)) return res.status(403).json({ error: 'Forbidden' });
  const { procurement_status, note } = req.body || {};
  const now = nowIso();
  db.prepare('UPDATE tickets SET procurement_status=?, updated_at=? WHERE id=?').run(procurement_status || null, now, ticket.id);
  addHistory(ticket.id, req.user.id, 'procurement_updated', 'procurement_status', ticket.procurement_status, procurement_status, note || null);
  await notifyUser(ticket.requester_id, ticket.id, 'Procurement update', `Ticket ${ticket.ticket_number} procurement status: ${procurement_status}`, 'procurement');
  res.json({ ticket: getTicketById(ticket.id) });
});

router.get('/:id/activities/export', (req, res) => {
  // simple CSV export for a ticket history
  const ticket = getTicketById(req.params.id);
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
  if (!canViewTicket(req.user, ticket)) return res.status(403).json({ error: 'Forbidden' });
  const rows = db.prepare(`SELECT h.created_at, u.name as user_name, h.action, h.field, h.old_value, h.new_value, h.note FROM ticket_history h LEFT JOIN users u ON u.id=h.user_id WHERE h.ticket_id=? ORDER BY h.created_at ASC`).all(ticket.id);
  const header = 'Time,User,Action,Field,Old Value,New Value,Note';
  const escape = (v) => '"' + String(v ?? '').replace(/"/g,'""') + '"';
  const csv = [header, ...rows.map(r => [r.created_at,r.user_name,r.action,r.field,r.old_value,r.new_value,r.note].map(escape).join(','))].join('\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${ticket.ticket_number}-history.csv"`);
  res.send(csv);
});

export default router;


