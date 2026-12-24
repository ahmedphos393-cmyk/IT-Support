import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
const dbPath = process.env.DB_PATH || path.join(dataDir, 'itsm.sqlite');
const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

export function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS locations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      name_ar TEXT,
      address TEXT,
      is_active INTEGER DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      name_ar TEXT,
      location_id INTEGER REFERENCES locations(id),
      is_active INTEGER DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS teams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      name_ar TEXT,
      type TEXT NOT NULL,
      description TEXT,
      leader_id INTEGER,
      is_active INTEGER DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id TEXT UNIQUE,
      name TEXT NOT NULL,
      name_ar TEXT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'employee',
      team_id INTEGER REFERENCES teams(id),
      department_id INTEGER REFERENCES departments(id),
      location_id INTEGER REFERENCES locations(id),
      phone TEXT,
      title TEXT,
      is_active INTEGER DEFAULT 1,
      avatar TEXT,
      language TEXT DEFAULT 'en',
      theme TEXT DEFAULT 'light',
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      name_ar TEXT,
      description TEXT,
      icon TEXT,
      is_request INTEGER DEFAULT 0,
      sort_order INTEGER DEFAULT 0,
      is_active INTEGER DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS subcategories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      name_ar TEXT,
      default_team_id INTEGER REFERENCES teams(id),
      default_priority TEXT DEFAULT 'Medium',
      is_active INTEGER DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS assignment_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER REFERENCES categories(id) ON DELETE CASCADE,
      subcategory_id INTEGER REFERENCES subcategories(id) ON DELETE CASCADE,
      team_id INTEGER NOT NULL REFERENCES teams(id),
      engineer_id INTEGER REFERENCES users(id),
      priority_override TEXT,
      is_active INTEGER DEFAULT 1,
      note TEXT
    );
    CREATE TABLE IF NOT EXISTS sla_policies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      priority TEXT NOT NULL UNIQUE,
      response_minutes INTEGER NOT NULL,
      resolution_minutes INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );
    CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_number TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category_id INTEGER REFERENCES categories(id),
      subcategory_id INTEGER REFERENCES subcategories(id),
      requester_id INTEGER NOT NULL REFERENCES users(id),
      assigned_team_id INTEGER REFERENCES teams(id),
      assigned_engineer_id INTEGER REFERENCES users(id),
      priority TEXT NOT NULL DEFAULT 'Medium',
      status TEXT NOT NULL DEFAULT 'New',
      impact TEXT,
      urgency TEXT,
      location_id INTEGER REFERENCES locations(id),
      department_id INTEGER REFERENCES departments(id),
      building TEXT,
      floor TEXT,
      office_number TEXT,
      computer_name TEXT,
      asset_tag TEXT,
      contact_phone TEXT,
      is_request INTEGER DEFAULT 0,
      requested_item TEXT,
      quantity INTEGER,
      business_justification TEXT,
      required_date TEXT,
      procurement_status TEXT,
      response_due_at TEXT,
      resolution_due_at TEXT,
      first_response_at TEXT,
      resolved_at TEXT,
      closed_at TEXT,
      reopened_count INTEGER DEFAULT 0,
      sla_response_breached INTEGER DEFAULT 0,
      sla_resolution_breached INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS ticket_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id),
      comment TEXT NOT NULL,
      is_internal INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS ticket_attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
      comment_id INTEGER REFERENCES ticket_comments(id),
      uploaded_by INTEGER REFERENCES users(id),
      original_name TEXT NOT NULL,
      stored_name TEXT NOT NULL,
      mime_type TEXT,
      size INTEGER,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS ticket_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id),
      action TEXT NOT NULL,
      field TEXT,
      old_value TEXT,
      new_value TEXT,
      note TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS approvals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
      approver_id INTEGER REFERENCES users(id),
      stage TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending',
      comments TEXT,
      decided_at TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      ticket_id INTEGER REFERENCES tickets(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER DEFAULT 0,
      type TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS knowledge_articles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      title_ar TEXT,
      category_id INTEGER REFERENCES categories(id),
      content TEXT NOT NULL,
      content_ar TEXT,
      tags TEXT,
      author_id INTEGER REFERENCES users(id),
      is_published INTEGER DEFAULT 1,
      views INTEGER DEFAULT 0,
      helpful_count INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS assets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      asset_tag TEXT UNIQUE NOT NULL,
      asset_type TEXT NOT NULL,
      manufacturer TEXT,
      model TEXT,
      serial_number TEXT,
      assigned_to INTEGER REFERENCES users(id),
      department_id INTEGER REFERENCES departments(id),
      location_id INTEGER REFERENCES locations(id),
      purchase_date TEXT,
      warranty_expiry TEXT,
      status TEXT DEFAULT 'In Use',
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id),
      action TEXT NOT NULL,
      entity_type TEXT,
      entity_id TEXT,
      details TEXT,
      ip_address TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS ticket_counters (
      year INTEGER PRIMARY KEY,
      last_seq INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_tickets_requester ON tickets(requester_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_assigned_team ON tickets(assigned_team_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_assigned_engineer ON tickets(assigned_engineer_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
    CREATE INDEX IF NOT EXISTS idx_history_ticket ON ticket_history(ticket_id);
  `);
}
export default db;

export function getSetting(key, fallback = null) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : fallback;
}
export function setSetting(key, value) {
  db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, String(value));
}

export function nextTicketNumber() {
  const year = new Date().getFullYear();
  const row = db.prepare('INSERT INTO ticket_counters(year,last_seq) VALUES(?,1) ON CONFLICT(year) DO UPDATE SET last_seq=last_seq+1 RETURNING last_seq').get(year);
  const seq = String(row.last_seq).padStart(6, '0');
  return `IT-${year}-${seq}`;
}

export function nowIso() { return new Date().toISOString(); }

export function addHistory(ticketId, userId, action, field=null, oldValue=null, newValue=null, note=null) {
  db.prepare(`INSERT INTO ticket_history(ticket_id,user_id,action,field,old_value,new_value,note) VALUES(?,?,?,?,?,?,?)`)
    .run(ticketId, userId || null, action, field, oldValue == null ? null : String(oldValue), newValue == null ? null : String(newValue), note);
}

export function addNotification(userId, ticketId, title, message, type='info') {
  db.prepare(`INSERT INTO notifications(user_id,ticket_id,title,message,type) VALUES(?,?,?,?,?)`)
    .run(userId, ticketId || null, title, message, type);
}

export function audit(userId, action, entityType, entityId, details, ip) {
  db.prepare(`INSERT INTO audit_logs(user_id,action,entity_type,entity_id,details,ip_address) VALUES(?,?,?,?,?,?)`)
    .run(userId || null, action, entityType || null, entityId == null ? null : String(entityId), details || null, ip || null);
}

export function computeSlaDue(priority, createdAtIso) {
  const policy = db.prepare('SELECT * FROM sla_policies WHERE priority = ?').get(priority);
  if (!policy) return { responseDue: null, resolutionDue: null };
  // Simple calendar-minutes SLA (configurable business hours can be layered; stored as minutes)
  const base = new Date(createdAtIso || Date.now());
  const responseDue = new Date(base.getTime() + policy.response_minutes * 60000).toISOString();
  const resolutionDue = new Date(base.getTime() + policy.resolution_minutes * 60000).toISOString();
  return { responseDue, resolutionDue };
}

function hash(pw) { return bcrypt.hashSync(pw, 10); }

export function seedIfEmpty() {
  const userCount = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
  if (userCount > 0) return;

  const insertLoc = db.prepare('INSERT INTO locations(name,name_ar,address) VALUES(?,?,?)');
  const hq = insertLoc.run('Head Office', 'ط§ظ„ظ…ظ‚ط± ط§ظ„ط±ط¦ظٹط³ظٹ', 'Cairo').lastInsertRowid;
  const branch = insertLoc.run('Alexandria Branch', 'ظپط±ط¹ ط§ظ„ط¥ط³ظƒظ†ط¯ط±ظٹط©', 'Alexandria').lastInsertRowid;
  const plant = insertLoc.run('Assiut Plant', 'ظ…طµظ†ط¹ ط£ط³ظٹظˆط·', 'Assiut').lastInsertRowid;

  const insertDept = db.prepare('INSERT INTO departments(name,name_ar,location_id) VALUES(?,?,?)');
  const depts = {
    it: insertDept.run('Information Technology', 'طھظƒظ†ظˆظ„ظˆط¬ظٹط§ ط§ظ„ظ…ط¹ظ„ظˆظ…ط§طھ', hq).lastInsertRowid,
    hr: insertDept.run('Human Resources', 'ط§ظ„ظ…ظˆط§ط±ط¯ ط§ظ„ط¨ط´ط±ظٹط©', hq).lastInsertRowid,
    finance: insertDept.run('Finance', 'ط§ظ„ظ…ط§ظ„ظٹط©', hq).lastInsertRowid,
    ops: insertDept.run('Operations', 'ط§ظ„ط¹ظ…ظ„ظٹط§طھ', hq).lastInsertRowid,
    sales: insertDept.run('Sales', 'ط§ظ„ظ…ط¨ظٹط¹ط§طھ', branch).lastInsertRowid,
    prod: insertDept.run('Production', 'ط§ظ„ط¥ظ†طھط§ط¬', plant).lastInsertRowid,
  };

  const insertTeam = db.prepare('INSERT INTO teams(name,name_ar,type,description) VALUES(?,?,?,?)');
  const supportTeam = insertTeam.run('IT Support Team', 'ظپط±ظٹظ‚ ط§ظ„ط¯ط¹ظ… ط§ظ„ظپظ†ظٹ', 'support', 'Desktop, hardware, printers, software, end-user support').lastInsertRowid;
  const networkTeam = insertTeam.run('Network Team', 'ظپط±ظٹظ‚ ط§ظ„ط´ط¨ظƒط§طھ', 'network', 'LAN/WAN, Wi-Fi, VPN, firewall, connectivity').lastInsertRowid;
  const sysTeam = insertTeam.run('System Administration Team', 'ظپط±ظٹظ‚ ط¥ط¯ط§ط±ط© ط§ظ„ط£ظ†ط¸ظ…ط©', 'sysadmin', 'AD, Exchange, servers, backups, file servers').lastInsertRowid;
  const secTeam = insertTeam.run('Information Security Team', 'ظپط±ظٹظ‚ ط£ظ…ظ† ط§ظ„ظ…ط¹ظ„ظˆظ…ط§طھ', 'security', 'Security incidents and access control').lastInsertRowid;
  const mgmtTeam = insertTeam.run('IT Management', 'ط¥ط¯ط§ط±ط© طھظƒظ†ظˆظ„ظˆط¬ظٹط§ ط§ظ„ظ…ط¹ظ„ظˆظ…ط§طھ', 'management', 'Approvals, procurement, oversight').lastInsertRowid;

  const insUser = db.prepare(`INSERT INTO users(employee_id,name,name_ar,email,password_hash,role,team_id,department_id,location_id,phone,title)
    VALUES(?,?,?,?,?,?,?,?,?,?,?)`);
  const admin = insUser.run('EMP-0001','System Admin','ظ…ط¯ظٹط± ط§ظ„ظ†ط¸ط§ظ…','admin@phosphatemisr.com',hash('Admin@123'),'admin',mgmtTeam,depts.it,hq,'01000000001','Application Administrator').lastInsertRowid;
  const manager = insUser.run('EMP-0002','Ahmed Hassan','ط£ط­ظ…ط¯ ط­ط³ظ†','it.manager@phosphatemisr.com',hash('Manager@123'),'it_manager',mgmtTeam,depts.it,hq,'01000000002','IT Manager').lastInsertRowid;
  const leadSupport = insUser.run('EMP-0003','Mohamed Ali','ظ…ط­ظ…ط¯ ط¹ظ„ظٹ','support.lead@phosphatemisr.com',hash('Support@123'),'team_leader',supportTeam,depts.it,hq,'01000000003','IT Support Team Leader').lastInsertRowid;
  const eng1 = insUser.run('EMP-0004','Omar Khaled','ط¹ظ…ط± ط®ط§ظ„ط¯','support1@phosphatemisr.com',hash('Support@123'),'technician',supportTeam,depts.it,hq,'01000000004','IT Support Engineer').lastInsertRowid;
  const eng2 = insUser.run('EMP-0005','Sara Ibrahim','ط³ط§ط±ط© ط¥ط¨ط±ط§ظ‡ظٹظ…','support2@phosphatemisr.com',hash('Support@123'),'technician',supportTeam,depts.it,hq,'01000000005','IT Support Engineer').lastInsertRowid;
  const leadNet = insUser.run('EMP-0006','Youssef Nabil','ظٹظˆط³ظپ ظ†ط¨ظٹظ„','network.lead@phosphatemisr.com',hash('Network@123'),'team_leader',networkTeam,depts.it,hq,'01000000006','Network Team Leader').lastInsertRowid;
  const net1 = insUser.run('EMP-0007','Hassan Tarek','ط­ط³ظ† ط·ط§ط±ظ‚','network1@phosphatemisr.com',hash('Network@123'),'technician',networkTeam,depts.it,hq,'01000000007','Network Engineer').lastInsertRowid;
  const leadSys = insUser.run('EMP-0008','Mona Adel','ظ…ظ†ظ‰ ط¹ط§ط¯ظ„','sys.lead@phosphatemisr.com',hash('Sysadmin@123'),'team_leader',sysTeam,depts.it,hq,'01000000008','System Administration Lead').lastInsertRowid;
  const sys1 = insUser.run('EMP-0009','Karim Fathy','ظƒط±ظٹظ… ظپطھط­ظٹ','sys1@phosphatemisr.com',hash('Sysadmin@123'),'technician',sysTeam,depts.it,hq,'01000000009','System Administrator').lastInsertRowid;
  const sec1 = insUser.run('EMP-0010','Nour Samir','ظ†ظˆط± ط³ظ…ظٹط±','security@phosphatemisr.com',hash('Security@123'),'technician',secTeam,depts.it,hq,'01000000010','Security Specialist').lastInsertRowid;
  // employees
  const emp1 = insUser.run('EMP-0101','Fatma Mostafa','ظپط§ط·ظ…ط© ظ…طµط·ظپظ‰','fatma.mostafa@phosphatemisr.com',hash('Employee@123'),'employee',null,depts.hr,hq,'01000000101','HR Specialist').lastInsertRowid;
  const emp2 = insUser.run('EMP-0102','Mahmoud Salah','ظ…ط­ظ…ظˆط¯ طµظ„ط§ط­','mahmoud.salah@phosphatemisr.com',hash('Employee@123'),'employee',null,depts.finance,hq,'01000000102','Accountant').lastInsertRowid;
  const emp3 = insUser.run('EMP-0103','Ali Rezk','ط¹ظ„ظٹ ط±ط²ظ‚','ali.rezk@phosphatemisr.com',hash('Employee@123'),'employee',null,depts.ops,branch,'01000000103','Operations Officer').lastInsertRowid;
  const emp4 = insUser.run('EMP-0104','Heba Gomaa','ظ‡ط¨ط© ط¬ظ…ط¹ط©','heba.gomaa@phosphatemisr.com',hash('Employee@123'),'employee',null,depts.prod,plant,'01000000104','Production Engineer').lastInsertRowid;

  db.prepare('UPDATE teams SET leader_id=? WHERE id=?').run(leadSupport, supportTeam);
  db.prepare('UPDATE teams SET leader_id=? WHERE id=?').run(leadNet, networkTeam);
  db.prepare('UPDATE teams SET leader_id=? WHERE id=?').run(leadSys, sysTeam);
  db.prepare('UPDATE teams SET leader_id=? WHERE id=?').run(manager, mgmtTeam);
  db.prepare('UPDATE teams SET leader_id=? WHERE id=?').run(sec1, secTeam);

  // SLA
  const insSla = db.prepare('INSERT INTO sla_policies(priority,response_minutes,resolution_minutes) VALUES(?,?,?)');
  insSla.run('Critical', 15, 240);
  insSla.run('High', 30, 480);
  insSla.run('Medium', 120, 2880); // 2 business days ~ 48h
  insSla.run('Low', 240, 7200); // 5 business days ~ 120h

  // Settings
  setSetting('company_name', 'Phosphate Misr');
  setSetting('company_name_ar', 'ظپظˆط³ظپط§طھ ظ…طµط±');
  setSetting('working_hours_start', '08:00');
  setSetting('working_hours_end', '16:00');
  setSetting('working_days', 'Sun,Mon,Tue,Wed,Thu');
  setSetting('auto_close_resolved_hours', '48');
  setSetting('smtp_host', '');
  setSetting('smtp_port', '587');
  setSetting('smtp_user', '');
  setSetting('smtp_pass', '');
  setSetting('smtp_from', 'it-support@phosphatemisr.com');
  setSetting('smtp_secure', 'false');

  // Categories & subcategories
  const insCat = db.prepare('INSERT INTO categories(name,name_ar,icon,is_request,sort_order) VALUES(?,?,?,?,?)');
  const insSub = db.prepare('INSERT INTO subcategories(category_id,name,name_ar,default_team_id,default_priority) VALUES(?,?,?,?,?)');

  const catHw = insCat.run('Computer & Hardware Issues','ظ…ط´ط§ظƒظ„ ط§ظ„ظƒظ…ط¨ظٹظˆطھط± ظˆط§ظ„ط£ط¬ظ‡ط²ط©','laptop',0,1).lastInsertRowid;
  ['Computer not turning on','Laptop not turning on','Computer running slowly','Computer freezing or hanging','Blue Screen of Death (BSOD)','Unexpected computer restart','Computer overheating','Hard disk failure','SSD problems','RAM problems','CPU performance issues','Monitor not working','Screen flickering','Keyboard not working','Mouse not working','USB ports not working','Webcam not working','Headset or microphone problems','Docking station problems','Laptop battery problems','Laptop charging problems','Computer hardware upgrade','Computer replacement request','Computer relocation'].forEach(n=>insSub.run(catHw,n,null,supportTeam,'Medium'));

  const catPrint = insCat.run('Printers & Scanners','ط§ظ„ط·ط§ط¨ط¹ط§طھ ظˆط§ظ„ظ…ط§ط³ط­ط§طھ','printer',0,2).lastInsertRowid;
  ['Printer not printing','Printer offline','Printer not detected','Printer paper jam','Printer toner or cartridge problem','Poor print quality','Printer driver installation','Network printer connectivity','Printer IP address problem','Scanner not working','Scanner driver installation','Scan to email problem','Scan to shared folder problem','Add a new printer','Printer relocation','Printer maintenance'].forEach(n=>insSub.run(catPrint,n,null,supportTeam,'Medium'));

  const catSoft = insCat.run('Software & Applications','ط§ظ„ط¨ط±ط§ظ…ط¬ ظˆط§ظ„طھط·ط¨ظٹظ‚ط§طھ','app-window',0,3).lastInsertRowid;
  ['Software installation request','Software not opening','Software crashing','Software freezing','Software license activation','Software update request','Software compatibility problem','Windows activation problem','Microsoft Office problems','Outlook problems','PDF reader problems','Browser problems','ERP application problems','Business application problems','Application access request','Software removal request'].forEach(n=>insSub.run(catSoft,n,null,supportTeam,'Medium'));

  const catNet = insCat.run('Network & Internet','ط§ظ„ط´ط¨ظƒط§طھ ظˆط§ظ„ط¥ظ†طھط±ظ†طھ','wifi',0,4).lastInsertRowid;
  ['No internet connection','Slow internet','LAN connectivity problem','Wi-Fi connectivity problem','Network cable problem','Network port not working','Network switch problem','IP address conflict','DHCP problem','DNS resolution problem','VPN connection problem','Firewall access request','Website blocked','Network folder inaccessible','Network disconnection','New network point request','Network point relocation','Internet access permission request'].forEach(n=>insSub.run(catNet,n,null,networkTeam,'High'));

  const catEmail = insCat.run('Email & Microsoft Exchange','ط§ظ„ط¨ط±ظٹط¯ ط§ظ„ط¥ظ„ظƒطھط±ظˆظ†ظٹ ظˆExchange','mail',0,5).lastInsertRowid;
  ['Cannot send emails','Cannot receive emails','Outlook not opening','Outlook synchronization problem','Email stuck in Outbox','Mailbox full','Cannot access mailbox','Password or authentication issue','Email account creation','New mailbox request','Shared mailbox request','Mailbox permission request','Distribution group creation','Add/remove distribution group member','Email forwarding request','Email signature configuration','Email migration request','Spam or phishing email report','Email delivery problem','Email account deactivation'].forEach(n=>insSub.run(catEmail,n,null,sysTeam,'Medium'));

  const catAD = insCat.run('Active Directory & User Accounts','Active Directory ظˆط­ط³ط§ط¨ط§طھ ط§ظ„ظ…ط³طھط®ط¯ظ…ظٹظ†','user-cog',0,6).lastInsertRowid;
  ['Password reset','Account locked','Account disabled','Cannot log in to Windows','Domain joining problem','Computer account problem','User account creation','User account modification','User account deactivation','Security group membership request','Shared folder permissions','Access denied','Group Policy problem','New employee IT account setup','Employee department transfer','Employee departure / account termination'].forEach(n=>insSub.run(catAD,n,null,sysTeam,'Medium'));
  // password reset is common/high urgency
  db.prepare("UPDATE subcategories SET default_priority='High' WHERE category_id=? AND name='Password reset'").run(catAD);

  const catFiles = insCat.run('Shared Folders & File Servers','ط§ظ„ظ…ط¬ظ„ط¯ط§طھ ط§ظ„ظ…ط´طھط±ظƒط© ظˆط®ظˆط§ط¯ظ… ط§ظ„ظ…ظ„ظپط§طھ','folder',0,7).lastInsertRowid;
  ['Cannot access shared folder','Missing network drive','Network drive mapping problem','Permission denied','Request access to a shared folder','Create a new shared folder','Modify folder permissions','File server unavailable','File recovery request','Deleted file recovery','Storage space problem'].forEach(n=>insSub.run(catFiles,n,null,sysTeam,'Medium'));

  const catInfra = insCat.run('IT Systems & Infrastructure','ط§ظ„ط£ظ†ط¸ظ…ط© ظˆط§ظ„ط¨ظ†ظٹط© ط§ظ„طھط­طھظٹط©','server',0,8).lastInsertRowid;
  ['Server unavailable','Server performance issue','Virtual machine problem','Application server problem','Database connectivity problem','Backup failure','File server problem','DNS server problem','DHCP server problem','Domain Controller problem','Storage problem','Virtualization platform problem','System monitoring alert','Infrastructure maintenance request'].forEach(n=>insSub.run(catInfra,n,null,sysTeam,'High'));

  const catMeet = insCat.run('Meeting Rooms & Communication','ط؛ط±ظپ ط§ظ„ط§ط¬طھظ…ط§ط¹ط§طھ ظˆط§ظ„ط§طھطµط§ظ„ط§طھ','presentation',0,9).lastInsertRowid;
  ['Meeting room computer problem','Projector not working','Display or TV problem','Video conferencing problem','Microphone problem','Speaker problem','Logitech Rally problem','Microsoft Teams meeting problem','Video conference equipment request','Meeting room equipment installation'].forEach(n=>insSub.run(catMeet,n,null,supportTeam,'Medium'));

  const catPhone = insCat.run('Telephone & PBX','ط§ظ„ظ‡ظˆط§طھظپ ظˆط§ظ„ط³ظ†طھط±ط§ظ„','phone',0,10).lastInsertRowid;
  ['Telephone not working','No dial tone','Cannot make outgoing calls','Cannot receive incoming calls','Extension configuration','New telephone extension request','Extension relocation','Call forwarding configuration','PBX problem','IP Phone configuration'].forEach(n=>insSub.run(catPhone,n,null,supportTeam,'Medium'));

  const catSec = insCat.run('Information Security','ط£ظ…ظ† ط§ظ„ظ…ط¹ظ„ظˆظ…ط§طھ','shield',0,11).lastInsertRowid;
  ['Suspicious email','Phishing attempt','Malware or virus alert','Antivirus problem','Suspicious computer activity','Unauthorized access report','Lost or stolen company device','USB security restriction','Security policy issue','Security incident report'].forEach(n=>insSub.run(catSec,n,null,secTeam,'High'));
  db.prepare("UPDATE subcategories SET default_priority='Critical' WHERE category_id=? AND name IN ('Malware or virus alert','Security incident report','Unauthorized access report','Lost or stolen company device')").run(catSec);

  const catReq = insCat.run('IT Service & Procurement Requests','ط·ظ„ط¨ط§طھ ط®ط¯ظ…ط§طھ ظˆظ…ط´طھط±ظٹط§طھ طھظƒظ†ظˆظ„ظˆط¬ظٹط§ ط§ظ„ظ…ط¹ظ„ظˆظ…ط§طھ','shopping-cart',1,12).lastInsertRowid;
  ['New desktop computer request','New laptop request','New monitor request','New printer request','New scanner request','New keyboard or mouse','New UPS request','New telephone request','New software request','New software license request','Additional network point','New employee IT equipment','Hardware replacement request','Hardware upgrade request','IT equipment relocation','IT equipment transfer between departments','IT equipment disposal','New IT project request','IT infrastructure upgrade request','Special IT requirements'].forEach(n=>insSub.run(catReq,n,null,mgmtTeam,'Low'));

  // Assignment rules (category-level defaults mirror subcategory defaults; rules table used for overrides / admin)
  const insRule = db.prepare('INSERT INTO assignment_rules(category_id,subcategory_id,team_id,priority_override,note) VALUES(?,?,?,?,?)');
  insRule.run(catHw, null, supportTeam, null, 'Default: Hardware to Support');
  insRule.run(catPrint, null, supportTeam, null, 'Default: Printers to Support');
  insRule.run(catSoft, null, supportTeam, null, 'Default: Software to Support');
  insRule.run(catNet, null, networkTeam, null, 'Default: Network to Network Team');
  insRule.run(catEmail, null, sysTeam, null, 'Default: Email/Exchange to SysAdmin');
  insRule.run(catAD, null, sysTeam, null, 'Default: AD/Accounts to SysAdmin');
  insRule.run(catFiles, null, sysTeam, null, 'Default: File Servers to SysAdmin');
  insRule.run(catInfra, null, sysTeam, null, 'Default: Infrastructure to SysAdmin');
  insRule.run(catMeet, null, supportTeam, null, 'Default: Meeting rooms to Support');
  insRule.run(catPhone, null, supportTeam, null, 'Default: Telephony to Support');
  insRule.run(catSec, null, secTeam, null, 'Default: Security to Security Team');
  insRule.run(catReq, null, mgmtTeam, null, 'Default: Procurement/Requests to IT Manager');

  // Knowledge articles
  const insArt = db.prepare('INSERT INTO knowledge_articles(title,title_ar,category_id,content,content_ar,tags,author_id,is_published) VALUES(?,?,?,?,?,?,?,?)');
  insArt.run('How to connect to company Wi-Fi','ظƒظٹظپظٹط© ط§ظ„ط§طھطµط§ظ„ ط¨ط´ط¨ظƒط© ظˆط§ظٹ ظپط§ظٹ ط§ظ„ط´ط±ظƒط©',catNet,
    '1. Select the corporate SSID "PhosphateMisr-Corp".\n2. Enter your domain username and password.\n3. Accept the security certificate if prompted.\n4. If connection fails, forget the network and retry.\n5. Contact Network Team if the issue persists.',
    '1. ط§ط®طھط± ط´ط¨ظƒط© "PhosphateMisr-Corp".\n2. ط£ط¯ط®ظ„ ط§ط³ظ… ط§ظ„ظ…ط³طھط®ط¯ظ… ظˆظƒظ„ظ…ط© ط§ظ„ظ…ط±ظˆط±.\n3. ظˆط§ظپظ‚ ط¹ظ„ظ‰ ط´ظ‡ط§ط¯ط© ط§ظ„ط£ظ…ط§ظ† ط¹ظ†ط¯ ط§ظ„ط·ظ„ط¨.\n4. ط¥ط°ط§ ظپط´ظ„ ط§ظ„ط§طھطµط§ظ„ ط§ظ…ط³ط­ ط§ظ„ط´ط¨ظƒط© ظˆط£ط¹ط¯ ط§ظ„ظ…ط­ط§ظˆظ„ط©.\n5. طھظˆط§طµظ„ ظ…ط¹ ظپط±ظٹظ‚ ط§ظ„ط´ط¨ظƒط§طھ ط¥ط°ط§ ط§ط³طھظ…ط±طھ ط§ظ„ظ…ط´ظƒظ„ط©.',
    'wifi,network,connection', admin, 1);
  insArt.run('How to configure Outlook','ظƒظٹظپظٹط© ط¥ط¹ط¯ط§ط¯ Outlook',catEmail,
    '1. Open Outlook and go to File > Add Account.\n2. Enter your company email address.\n3. Sign in with your domain password.\n4. Restart Outlook after setup completes.\n5. If mailbox does not sync, contact System Administration.',
    '1. ط§ظپطھط­ Outlook ط«ظ… ظ…ظ„ظپ > ط¥ط¶ط§ظپط© ط­ط³ط§ط¨.\n2. ط£ط¯ط®ظ„ ط¨ط±ظٹط¯ ط§ظ„ط´ط±ظƒط©.\n3. ط³ط¬ظ„ ط§ظ„ط¯ط®ظˆظ„ ط¨ظƒظ„ظ…ط© ظ…ط±ظˆط± ط§ظ„ط¯ظˆظ…ظٹظ†.\n4. ط£ط¹ط¯ طھط´ط؛ظٹظ„ Outlook.\n5. ط¥ط°ط§ ظ„ظ… طھطھط²ط§ظ…ظ† ط§ظ„ط±ط³ط§ط¦ظ„ طھظˆط§طµظ„ ظ…ط¹ ط¥ط¯ط§ط±ط© ط§ظ„ط£ظ†ط¸ظ…ط©.',
    'outlook,email,exchange', admin, 1);
  insArt.run('How to reset your password','ظƒظٹظپظٹط© ط¥ط¹ط§ط¯ط© طھط¹ظٹظٹظ† ظƒظ„ظ…ط© ط§ظ„ظ…ط±ظˆط±',catAD,
    '1. If you can still log in, press Ctrl+Alt+Del and choose Change a password.\n2. If locked out, submit a Password Reset ticket.\n3. Provide your employee ID and contact number.\n4. The System Administration Team will verify your identity and reset the password.',
    '1. ط¥ط°ط§ ظƒظ†طھ طھط³طھط·ظٹط¹ ط§ظ„ط¯ط®ظˆظ„ ط§ط¶ط؛ط· Ctrl+Alt+Del ظˆط§ط®طھط± طھط؛ظٹظٹط± ظƒظ„ظ…ط© ط§ظ„ظ…ط±ظˆط±.\n2. ط¥ط°ط§ ظƒط§ظ† ط§ظ„ط­ط³ط§ط¨ ظ…ظ‚ظپظ„ط§ظ‹ ظ‚ط¯ظ… طھط°ظƒط±ط© ط¥ط¹ط§ط¯ط© طھط¹ظٹظٹظ† ظƒظ„ظ…ط© ط§ظ„ظ…ط±ظˆط±.\n3. ط§ط°ظƒط± ط±ظ‚ظ… ط§ظ„ظ…ظˆط¸ظپ ظˆط±ظ‚ظ… ط§ظ„طھظˆط§طµظ„.\n4. ط³ظٹظ‚ظˆظ… ظپط±ظٹظ‚ ط¥ط¯ط§ط±ط© ط§ظ„ط£ظ†ط¸ظ…ط© ط¨ط§ظ„طھط­ظ‚ظ‚ ظˆط¥ط¹ط§ط¯ط© ط§ظ„طھط¹ظٹظٹظ†.',
    'password,active directory,login', admin, 1);
  insArt.run('How to access shared folders','ظƒظٹظپظٹط© ط§ظ„ظˆطµظˆظ„ ط¥ظ„ظ‰ ط§ظ„ظ…ط¬ظ„ط¯ط§طھ ط§ظ„ظ…ط´طھط±ظƒط©',catFiles,
    '1. Open File Explorer and go to This PC.\n2. Click Map network drive.\n3. Enter the path provided by IT (e.g. \\\\fileserver\\dept).\n4. Use your domain credentials if prompted.\n5. If access is denied, submit an access request ticket.',
    '1. ط§ظپطھط­ ظ…ط³طھظƒط´ظپ ط§ظ„ظ…ظ„ظپط§طھ.\n2. ط§ط®طھط± ط±ط¨ط· ظ…ط­ط±ظƒ ط´ط¨ظƒط©.\n3. ط£ط¯ط®ظ„ ط§ظ„ظ…ط³ط§ط± ط§ظ„ط°ظٹ ظ‚ط¯ظ…ظ‡ ظ‚ط³ظ… IT.\n4. ط§ط³طھط®ط¯ظ… ط¨ظٹط§ظ†ط§طھ ط§ظ„ط¯ظˆظ…ظٹظ†.\n5. ط¥ط°ط§ ط±ظڈظپط¶ ط§ظ„ظˆطµظˆظ„ ظ‚ط¯ظ… طھط°ظƒط±ط© ط·ظ„ط¨ طµظ„ط§ط­ظٹط©.',
    'shared folder,files,permissions', admin, 1);
  insArt.run('VPN configuration instructions','طھط¹ظ„ظٹظ…ط§طھ ط¥ط¹ط¯ط§ط¯ VPN',catNet,
    '1. Install the approved VPN client from the IT portal.\n2. Enter the VPN gateway address provided by IT.\n3. Sign in with your domain credentials and MFA.\n4. Verify you can reach internal resources.\n5. For connection errors, attach a screenshot to your ticket.',
    '1. ط«ط¨طھ ط¹ظ…ظٹظ„ VPN ط§ظ„ظ…ط¹طھظ…ط¯.\n2. ط£ط¯ط®ظ„ ط¹ظ†ظˆط§ظ† ط§ظ„ط¨ظˆط§ط¨ط©.\n3. ط³ط¬ظ„ ط§ظ„ط¯ط®ظˆظ„ ط¨ط¨ظٹط§ظ†ط§طھ ط§ظ„ط¯ظˆظ…ظٹظ†.\n4. طھط£ظƒط¯ ظ…ظ† ط§ظ„ظˆطµظˆظ„ ظ„ظ„ظ…ظˆط§ط±ط¯ ط§ظ„ط¯ط§ط®ظ„ظٹط©.\n5. ط¹ظ†ط¯ ط­ط¯ظˆط« ط®ط·ط£ ط£ط±ظپظ‚ طµظˆط±ط© ط¨ط§ظ„طھط°ظƒط±ط©.',
    'vpn,remote,network', admin, 1);

  // Sample assets
  const insAsset = db.prepare('INSERT INTO assets(asset_tag,asset_type,manufacturer,model,serial_number,assigned_to,department_id,location_id,purchase_date,warranty_expiry,status) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
  insAsset.run('AST-1001','Laptop','Dell','Latitude 5540','DL-5540-001',emp1,depts.hr,hq,'2024-03-10','2027-03-10','In Use');
  insAsset.run('AST-1002','Laptop','HP','ProBook 450 G10','HP-450-002',emp2,depts.finance,hq,'2024-05-15','2027-05-15','In Use');
  insAsset.run('AST-1003','Desktop','Lenovo','ThinkCentre M70s','LN-M70-003',emp3,depts.ops,branch,'2023-11-01','2026-11-01','In Use');
  insAsset.run('AST-1004','Printer','HP','LaserJet Pro M404','HP-LJ-004',null,depts.hr,hq,'2023-08-20','2026-08-20','In Use');
  insAsset.run('AST-1005','Laptop','Dell','Latitude 7440','DL-7440-005',emp4,depts.prod,plant,'2025-01-12','2028-01-12','In Use');

  // Sample tickets to make dashboards real
  function createSampleTicket(data) {
    const now = new Date();
    const created = new Date(now.getTime() - data.ageHours * 3600000).toISOString();
    const { responseDue, resolutionDue } = computeSlaDue(data.priority, created);
    const ticketNumber = nextTicketNumber();
    const info = db.prepare(`INSERT INTO tickets(ticket_number,title,description,category_id,subcategory_id,requester_id,assigned_team_id,assigned_engineer_id,priority,status,location_id,department_id,building,contact_phone,is_request,requested_item,quantity,business_justification,required_date,procurement_status,response_due_at,resolution_due_at,created_at,updated_at,first_response_at,resolved_at,closed_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      ticketNumber, data.title, data.description, data.category_id, data.subcategory_id, data.requester_id, data.assigned_team_id, data.assigned_engineer_id || null,
      data.priority, data.status, data.location_id, data.department_id, data.building || null, data.contact_phone || null, data.is_request?1:0,
      data.requested_item||null, data.quantity||null, data.business_justification||null, data.required_date||null, data.procurement_status||null,
      responseDue, resolutionDue, created, created, data.first_response_at||null, data.resolved_at||null, data.closed_at||null
    );
    const tid = info.lastInsertRowid;
    addHistory(tid, data.requester_id, 'created', 'status', null, 'New', 'Ticket created');
    addHistory(tid, null, 'auto_assigned', 'assigned_team_id', null, String(data.assigned_team_id), 'Auto-assigned by routing rules');
    if (data.assigned_engineer_id) addHistory(tid, data.assigned_engineer_id, 'assigned', 'assigned_engineer_id', null, String(data.assigned_engineer_id), 'Assigned to engineer');
    if (data.status !== 'New' && data.status !== 'Assigned') addHistory(tid, data.assigned_engineer_id || data.requester_id, 'status_changed', 'status', 'New', data.status, 'Sample status');
    return tid;
  }

  const sub = (catId, name) => db.prepare('SELECT id FROM subcategories WHERE category_id=? AND name=?').get(catId, name).id;
  const t1 = createSampleTicket({ ageHours: 2, title:'Printer not printing in HR', description:'HP LaserJet in HR office shows offline and does not print.', category_id:catPrint, subcategory_id:sub(catPrint,'Printer not printing'), requester_id:emp1, assigned_team_id:supportTeam, assigned_engineer_id:eng1, priority:'Medium', status:'In Progress', location_id:hq, department_id:depts.hr, building:'HQ-A', contact_phone:'01000000101'});
  const t2 = createSampleTicket({ ageHours: 26, title:'Cannot connect to Wi-Fi', description:'Laptop cannot connect to corporate Wi-Fi since morning.', category_id:catNet, subcategory_id:sub(catNet,'Wi-Fi connectivity problem'), requester_id:emp2, assigned_team_id:networkTeam, assigned_engineer_id:net1, priority:'High', status:'Assigned', location_id:hq, department_id:depts.finance, building:'HQ-B', contact_phone:'01000000102'});
  const t3 = createSampleTicket({ ageHours: 72, title:'Outlook cannot send emails', description:'Outlook shows messages stuck in outbox.', category_id:catEmail, subcategory_id:sub(catEmail,'Email stuck in Outbox'), requester_id:emp3, assigned_team_id:sysTeam, assigned_engineer_id:sys1, priority:'High', status:'Pending Employee Response', location_id:branch, department_id:depts.ops, contact_phone:'01000000103', first_response_at:new Date(Date.now()-70*3600000).toISOString()});
  const t4 = createSampleTicket({ ageHours: 5, title:'Password reset request', description:'User account locked after multiple attempts.', category_id:catAD, subcategory_id:sub(catAD,'Password reset'), requester_id:emp4, assigned_team_id:sysTeam, assigned_engineer_id:sys1, priority:'High', status:'Resolved', location_id:plant, department_id:depts.prod, contact_phone:'01000000104', first_response_at:new Date(Date.now()-4.5*3600000).toISOString(), resolved_at:new Date(Date.now()-1*3600000).toISOString()});
  const t5 = createSampleTicket({ ageHours: 1, title:'New laptop request for new hire', description:'New finance employee needs a laptop.', category_id:catReq, subcategory_id:sub(catReq,'New laptop request'), requester_id:emp2, assigned_team_id:mgmtTeam, assigned_engineer_id:null, priority:'Low', status:'Pending IT Manager Approval', location_id:hq, department_id:depts.finance, contact_phone:'01000000102', is_request:true, requested_item:'Laptop Dell Latitude', quantity:1, business_justification:'New hire onboarding', required_date:'2026-01-05', procurement_status:'Pending Approval'});
  db.prepare('INSERT INTO approvals(ticket_id,approver_id,stage,status,comments) VALUES(?,?,?,?,?)').run(t5, null, 'manager_approval', 'Pending', null);
  const t6 = createSampleTicket({ ageHours: 48, title:'Monitor flickering', description:'External monitor flickers intermittently.', category_id:catHw, subcategory_id:sub(catHw,'Screen flickering'), requester_id:emp1, assigned_team_id:supportTeam, assigned_engineer_id:eng2, priority:'Low', status:'Closed', location_id:hq, department_id:depts.hr, contact_phone:'01000000101', first_response_at:new Date(Date.now()-46*3600000).toISOString(), resolved_at:new Date(Date.now()-30*3600000).toISOString(), closed_at:new Date(Date.now()-24*3600000).toISOString()});
  const t7 = createSampleTicket({ ageHours: 0.5, title:'VPN not connecting', description:'VPN client fails with authentication error.', category_id:catNet, subcategory_id:sub(catNet,'VPN connection problem'), requester_id:emp3, assigned_team_id:networkTeam, assigned_engineer_id:null, priority:'High', status:'New', location_id:branch, department_id:depts.ops, contact_phone:'01000000103'});

  // notify sample
  addNotification(eng1, t1, 'Ticket assigned to you', `Ticket ${db.prepare('SELECT ticket_number FROM tickets WHERE id=?').get(t1).ticket_number} has been assigned to you.`, 'assignment');
  addNotification(manager, t5, 'Approval required', `Ticket ${db.prepare('SELECT ticket_number FROM tickets WHERE id=?').get(t5).ticket_number} requires IT Manager approval.`, 'approval');

  console.log('Database seeded with sample data.');
  console.log('Login accounts: admin@phosphatemisr.com / Admin@123 | it.manager@phosphatemisr.com / Manager@123 | support.lead@phosphatemisr.com / Support@123 | fatma.mostafa@phosphatemisr.com / Employee@123');
}




