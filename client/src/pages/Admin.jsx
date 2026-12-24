import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../api';
import { PageHeader, Modal, formatDate } from '../components/UI';

const tabs = ['Users','Teams','Categories','Assignment Rules','SLA','Settings','Audit Log'];

export default function Admin() {
  const { t } = useTranslation();
  const [tab, setTab] = useState('Users');
  return (
    <div>
      <PageHeader title={t('admin')} subtitle="Configure users, teams, routing, SLA, and system settings." />
      <div className="card mb-4 p-2 flex flex-wrap gap-1">
        {tabs.map(tb => (
          <button key={tb} onClick={()=>setTab(tb)} className={`px-4 py-2 rounded-lg text-sm font-medium ${tab===tb ? 'bg-brand-700 text-white' : 'text-[var(--muted)] hover:bg-gray-50 dark:hover:bg-[#1a2924]'}`}>{tb}</button>
        ))}
      </div>
      {tab === 'Users' && <UsersTab />}
      {tab === 'Teams' && <TeamsTab />}
      {tab === 'Categories' && <CategoriesTab />}
      {tab === 'Assignment Rules' && <RulesTab />}
      {tab === 'SLA' && <SlaTab />}
      {tab === 'Settings' && <SettingsTab />}
      {tab === 'Audit Log' && <AuditTab />}
    </div>
  );
}

function UsersTab() {
  const [users, setUsers] = useState([]);
  const [lookups, setLookups] = useState({ teams:[], departments:[], locations:[] });
  const [show, setShow] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ employee_id:'', name:'', email:'', password:'', role:'employee', team_id:'', department_id:'', location_id:'', phone:'', title:'', is_active:1 });
  const load = async () => { const [u,l] = await Promise.all([api.get('/admin/users'), api.get('/admin/lookups')]); setUsers(u.data.users||[]); setLookups(l.data); };
  useEffect(()=>{ load(); }, []);
  const openNew = () => { setEditing(null); setForm({ employee_id:'', name:'', email:'', password:'', role:'employee', team_id:'', department_id:'', location_id:'', phone:'', title:'', is_active:1 }); setShow(true); };
  const openEdit = (u) => { setEditing(u); setForm({ employee_id:u.employee_id||'', name:u.name||'', email:u.email||'', password:'', role:u.role, team_id:u.team_id||'', department_id:u.department_id||'', location_id:u.location_id||'', phone:u.phone||'', title:u.title||'', is_active:u.is_active?1:0 }); setShow(true); };
  const save = async (e) => {
    e.preventDefault();
    const payload = { ...form };
    ['team_id','department_id','location_id','employee_id','phone','title'].forEach(k=>{ if(payload[k]==='') payload[k]=null; });
    if (!payload.password) delete payload.password;
    if (editing) await api.put(`/admin/users/${editing.id}`, payload);
    else await api.post('/admin/users', payload);
    setShow(false); load();
  };
  return <div className="card overflow-hidden">
    <div className="p-4 border-b border-[var(--border)] flex justify-between items-center"><h3 className="font-semibold">Users</h3><button className="btn-primary" onClick={openNew}>Create User</button></div>
    <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-gray-50 dark:bg-[#13201b] text-[var(--muted)]"><tr>
      <th className="text-left px-4 py-3">Name</th><th className="text-left px-4 py-3">Email</th><th className="text-left px-4 py-3">Role</th><th className="text-left px-4 py-3">Team</th><th className="text-left px-4 py-3">Department</th><th className="text-left px-4 py-3">Status</th><th className="px-4 py-3"></th>
    </tr></thead><tbody>
      {users.map(u => <tr key={u.id} className="border-t border-[var(--border)]"><td className="px-4 py-3 font-medium">{u.name}<div className="text-xs text-[var(--muted)]">{u.employee_id}</div></td><td className="px-4 py-3 text-[var(--muted)]">{u.email}</td><td className="px-4 py-3">{u.role}</td><td className="px-4 py-3 text-[var(--muted)]">{u.team_name||'-'}</td><td className="px-4 py-3 text-[var(--muted)]">{u.department_name||'-'}</td><td className="px-4 py-3">{u.is_active ? <span className="badge bg-emerald-100 text-emerald-700">Active</span> : <span className="badge bg-gray-100 text-gray-600">Inactive</span>}</td><td className="px-4 py-3 text-right"><button className="text-brand-700 hover:underline" onClick={()=>openEdit(u)}>Edit</button></td></tr>)}
    </tbody></table></div>
    <Modal open={show} title={editing?'Edit User':'Create User'} onClose={()=>setShow(false)} wide>
      <form onSubmit={save} className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div><label className="label">Employee ID</label><input className="input" value={form.employee_id} onChange={e=>setForm({...form,employee_id:e.target.value})} /></div>
        <div><label className="label">Name *</label><input className="input" value={form.name} onChange={e=>setForm({...form,name:e.target.value})} required /></div>
        <div><label className="label">Email *</label><input className="input" type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} required /></div>
        <div><label className="label">{editing?'New Password (leave blank to keep)':'Password *'}</label><input className="input" type="password" value={form.password} onChange={e=>setForm({...form,password:e.target.value})} {...(editing?{}:{required:true})} /></div>
        <div><label className="label">Role *</label><select className="input" value={form.role} onChange={e=>setForm({...form,role:e.target.value})}>{['employee','technician','team_leader','it_manager','admin'].map(r=><option key={r} value={r}>{r}</option>)}</select></div>
        <div><label className="label">Team</label><select className="input" value={form.team_id} onChange={e=>setForm({...form,team_id:e.target.value})}><option value="">None</option>{lookups.teams.map(tm=><option key={tm.id} value={tm.id}>{tm.name}</option>)}</select></div>
        <div><label className="label">Department</label><select className="input" value={form.department_id} onChange={e=>setForm({...form,department_id:e.target.value})}><option value="">None</option>{lookups.departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
        <div><label className="label">Location</label><select className="input" value={form.location_id} onChange={e=>setForm({...form,location_id:e.target.value})}><option value="">None</option>{lookups.locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></div>
        <div><label className="label">Phone</label><input className="input" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} /></div>
        <div><label className="label">Title</label><input className="input" value={form.title} onChange={e=>setForm({...form,title:e.target.value})} /></div>
        <div><label className="label">Status</label><select className="input" value={form.is_active} onChange={e=>setForm({...form,is_active:Number(e.target.value)})}><option value={1}>Active</option><option value={0}>Inactive</option></select></div>
        <div className="md:col-span-2 flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={()=>setShow(false)}>Cancel</button><button type="submit" className="btn-primary">Save</button></div>
      </form>
    </Modal>
  </div>;
}

function TeamsTab() {
  const [teams, setTeams] = useState([]);
  const [users, setUsers] = useState([]);
  const [show, setShow] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name:'', name_ar:'', type:'support', description:'', leader_id:'' });
  const load = async () => { const l = await api.get('/admin/lookups'); setTeams(l.data.teams||[]); const u = await api.get('/admin/users'); setUsers(u.data.users||[]); };
  useEffect(()=>{ load(); }, []);
  const openNew = ()=>{ setEditing(null); setForm({ name:'', name_ar:'', type:'support', description:'', leader_id:'' }); setShow(true); };
  const openEdit = (tm)=>{ setEditing(tm); setForm({ name:tm.name||'', name_ar:tm.name_ar||'', type:tm.type||'support', description:tm.description||'', leader_id:tm.leader_id||'' }); setShow(true); };
  const save = async (e)=>{ e.preventDefault(); const payload = {...form}; if(payload.leader_id==='') payload.leader_id=null; if(editing) await api.put(`/admin/teams/${editing.id}`, payload); else await api.post('/admin/teams', payload); setShow(false); load(); };
  return <div className="card overflow-hidden">
    <div className="p-4 border-b border-[var(--border)] flex justify-between items-center"><h3 className="font-semibold">IT Teams</h3><button className="btn-primary" onClick={openNew}>Add Team</button></div>
    <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-gray-50 dark:bg-[#13201b] text-[var(--muted)]"><tr><th className="text-left px-4 py-3">Name</th><th className="text-left px-4 py-3">Type</th><th className="text-left px-4 py-3">Leader</th><th className="text-left px-4 py-3">Description</th><th className="px-4 py-3"></th></tr></thead><tbody>
      {teams.map(tm => <tr key={tm.id} className="border-t border-[var(--border)]"><td className="px-4 py-3 font-medium">{tm.name}</td><td className="px-4 py-3">{tm.type}</td><td className="px-4 py-3 text-[var(--muted)]">{tm.leader_name||'-'}</td><td className="px-4 py-3 text-[var(--muted)]">{tm.description||'-'}</td><td className="px-4 py-3 text-right"><button className="text-brand-700 hover:underline" onClick={()=>openEdit(tm)}>Edit</button></td></tr>)}
    </tbody></table></div>
    <Modal open={show} title={editing?'Edit Team':'Add Team'} onClose={()=>setShow(false)}>
      <form onSubmit={save} className="space-y-4">
        <div><label className="label">Name *</label><input className="input" value={form.name} onChange={e=>setForm({...form,name:e.target.value})} required/></div>
        <div><label className="label">Type *</label><select className="input" value={form.type} onChange={e=>setForm({...form,type:e.target.value})}>{['support','network','sysadmin','security','management'].map(x=><option key={x} value={x}>{x}</option>)}</select></div>
        <div><label className="label">Leader</label><select className="input" value={form.leader_id} onChange={e=>setForm({...form,leader_id:e.target.value})}><option value="">None</option>{users.filter(u=>u.role!=='employee').map(u=><option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}</select></div>
        <div><label className="label">Description</label><textarea className="input" value={form.description} onChange={e=>setForm({...form,description:e.target.value})} /></div>
        <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={()=>setShow(false)}>Cancel</button><button className="btn-primary" type="submit">Save</button></div>
      </form>
    </Modal>
  </div>;
}

function CategoriesTab() {
  const [data, setData] = useState({ categories:[], subcategories:[], teams:[] });
  const load = async () => { const r = await api.get('/admin/lookups'); setData(r.data); };
  useEffect(()=>{ load(); }, []);
  return <div className="space-y-4">
    {data.categories.map(cat => (
      <div key={cat.id} className="card overflow-hidden">
        <div className="px-4 py-3 bg-gray-50 dark:bg-[#13201b] border-b border-[var(--border)] flex items-center justify-between">
          <div><span className="font-semibold">{cat.name}</span> {cat.is_request ? <span className="ml-2 badge bg-violet-100 text-violet-700">Request</span> : <span className="ml-2 badge bg-blue-100 text-blue-700">Incident</span>}</div>
          <span className="text-xs text-[var(--muted)]">{data.subcategories.filter(s=>s.category_id===cat.id).length} subcategories</span>
        </div>
        <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
          {data.subcategories.filter(s=>s.category_id===cat.id).map(s => (
            <div key={s.id} className="text-sm px-3 py-2 rounded-lg border border-[var(--border)] flex justify-between gap-2">
              <span>{s.name}</span>
              <span className="text-xs text-[var(--muted)] whitespace-nowrap">{s.default_team_name || ''}</span>
            </div>
          ))}
        </div>
      </div>
    ))}
  </div>;
}

function RulesTab() {
  const [rules, setRules] = useState([]);
  const [lookups, setLookups] = useState({ categories:[], subcategories:[], teams:[] });
  const [show, setShow] = useState(false);
  const [form, setForm] = useState({ category_id:'', subcategory_id:'', team_id:'', priority_override:'', note:'' });
  const load = async () => { const [r,l] = await Promise.all([api.get('/admin/rules'), api.get('/admin/lookups')]); setRules(r.data.rules||[]); setLookups(l.data); };
  useEffect(()=>{ load(); }, []);
  const save = async (e) => { e.preventDefault(); const payload = {...form}; ['category_id','subcategory_id','priority_override','note'].forEach(k=>{ if(payload[k]==='') payload[k]=null; }); await api.post('/admin/rules', payload); setShow(false); setForm({ category_id:'', subcategory_id:'', team_id:'', priority_override:'', note:'' }); load(); };
  const remove = async (id) => { if (!confirm('Delete this rule?')) return; await api.delete(`/admin/rules/${id}`); load(); };
  const subs = (lookups.subcategories||[]).filter(s => !form.category_id || String(s.category_id)===String(form.category_id));
  return <div className="card overflow-hidden">
    <div className="p-4 border-b border-[var(--border)] flex justify-between items-center"><div><h3 className="font-semibold">Automatic Assignment Rules</h3><p className="text-sm text-[var(--muted)]">Rules route tickets to the correct team. Subcategory rules override category rules.</p></div><button className="btn-primary" onClick={()=>setShow(true)}>Add Rule</button></div>
    <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-gray-50 dark:bg-[#13201b] text-[var(--muted)]"><tr><th className="text-left px-4 py-3">Category</th><th className="text-left px-4 py-3">Subcategory</th><th className="text-left px-4 py-3">Assign to Team</th><th className="text-left px-4 py-3">Priority Override</th><th className="text-left px-4 py-3">Note</th><th className="px-4 py-3"></th></tr></thead><tbody>
      {rules.map(r => <tr key={r.id} className="border-t border-[var(--border)]"><td className="px-4 py-3">{r.category_name||'-'}</td><td className="px-4 py-3 text-[var(--muted)]">{r.subcategory_name||'(all in category)'}</td><td className="px-4 py-3 font-medium text-brand-700">{r.team_name}</td><td className="px-4 py-3">{r.priority_override||'-'}</td><td className="px-4 py-3 text-[var(--muted)]">{r.note||'-'}</td><td className="px-4 py-3 text-right"><button className="text-red-600 hover:underline" onClick={()=>remove(r.id)}>Delete</button></td></tr>)}
    </tbody></table></div>
    <Modal open={show} title="Add Assignment Rule" onClose={()=>setShow(false)}>
      <form onSubmit={save} className="space-y-4">
        <div><label className="label">Category</label><select className="input" value={form.category_id} onChange={e=>setForm({...form,category_id:e.target.value, subcategory_id:''})}><option value="">(Any)</option>{(lookups.categories||[]).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        <div><label className="label">Subcategory (optional)</label><select className="input" value={form.subcategory_id} onChange={e=>setForm({...form,subcategory_id:e.target.value})}><option value="">(All in category)</option>{subs.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
        <div><label className="label">Assign to Team *</label><select className="input" value={form.team_id} onChange={e=>setForm({...form,team_id:e.target.value})} required><option value="">Select team...</option>{(lookups.teams||[]).map(tm=><option key={tm.id} value={tm.id}>{tm.name}</option>)}</select></div>
        <div><label className="label">Priority Override</label><select className="input" value={form.priority_override} onChange={e=>setForm({...form,priority_override:e.target.value})}><option value="">None</option>{['Low','Medium','High','Critical'].map(p=><option key={p}>{p}</option>)}</select></div>
        <div><label className="label">Note</label><input className="input" value={form.note} onChange={e=>setForm({...form,note:e.target.value})} /></div>
        <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={()=>setShow(false)}>Cancel</button><button className="btn-primary" type="submit">Save Rule</button></div>
      </form>
    </Modal>
  </div>;
}

function SlaTab() {
  const [sla, setSla] = useState([]);
  const [saving, setSaving] = useState(false);
  const load = async () => { const r = await api.get('/admin/sla'); setSla(r.data.sla||[]); };
  useEffect(()=>{ load(); }, []);
  const update = async (priority, field, value) => { setSla(sla.map(s => s.priority===priority ? {...s, [field]: value} : s)); };
  const save = async () => {
    setSaving(true);
    try { for (const row of sla) { await api.put(`/admin/sla/${row.priority}`, { response_minutes: Number(row.response_minutes), resolution_minutes: Number(row.resolution_minutes) }); } alert('SLA policies saved.'); }
    finally { setSaving(false); }
  };
  return <div className="card p-5">
    <div className="flex items-center justify-between mb-4"><div><h3 className="font-semibold">SLA Policies</h3><p className="text-sm text-[var(--muted)]">Define response and resolution targets (minutes).</p></div><button className="btn-primary" onClick={save} disabled={saving}>{saving?'Saving...':'Save SLA'}</button></div>
    <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-gray-50 dark:bg-[#13201b] text-[var(--muted)]"><tr><th className="text-left px-4 py-3">Priority</th><th className="text-left px-4 py-3">Response (minutes)</th><th className="text-left px-4 py-3">Resolution (minutes)</th><th className="text-left px-4 py-3">Resolution (hours)</th></tr></thead><tbody>
      {sla.map(row => <tr key={row.priority} className="border-t border-[var(--border)]"><td className="px-4 py-3 font-medium">{row.priority}</td>
        <td className="px-4 py-3"><input className="input max-w-[160px]" type="number" value={row.response_minutes} onChange={e=>update(row.priority,'response_minutes',e.target.value)} /></td>
        <td className="px-4 py-3"><input className="input max-w-[160px]" type="number" value={row.resolution_minutes} onChange={e=>update(row.priority,'resolution_minutes',e.target.value)} /></td>
        <td className="px-4 py-3 text-[var(--muted)]">{(Number(row.resolution_minutes)/60).toFixed(1)} h</td></tr>)}
    </tbody></table></div>
  </div>;
}

function SettingsTab() {
  const [settings, setSettings] = useState({});
  const [saving, setSaving] = useState(false);
  const load = async () => { const r = await api.get('/admin/settings'); setSettings(r.data.settings||{}); };
  useEffect(()=>{ load(); }, []);
  const set = (k,v) => setSettings(s=>({...s,[k]:v}));
  const save = async () => { setSaving(true); try { await api.put('/admin/settings', settings); alert('Settings saved.'); } finally { setSaving(false); } };
  const fields = [
    ['company_name','Company Name'],['company_name_ar','Company Name (Arabic)'],['working_hours_start','Working Hours Start'],['working_hours_end','Working Hours End'],['working_days','Working Days'],['auto_close_resolved_hours','Auto-close Resolved After (hours)'],
    ['smtp_host','SMTP Host'],['smtp_port','SMTP Port'],['smtp_user','SMTP User'],['smtp_pass','SMTP Password'],['smtp_from','SMTP From Address'],['smtp_secure','SMTP Secure (true/false)']
  ];
  return <div className="card p-5">
    <div className="flex items-center justify-between mb-4"><div><h3 className="font-semibold">System Settings</h3><p className="text-sm text-[var(--muted)]">Configure company, SLA behavior, and email (SMTP) settings.</p></div><button className="btn-primary" onClick={save} disabled={saving}>{saving?'Saving...':'Save Settings'}</button></div>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {fields.map(([k,label]) => <div key={k}><label className="label">{label}</label><input className="input" type={k==='smtp_pass'?'password':'text'} value={settings[k] ?? ''} onChange={e=>set(k,e.target.value)} /></div>)}
    </div>
  </div>;
}

function AuditTab() {
  const [logs, setLogs] = useState([]);
  useEffect(()=>{ api.get('/admin/audit').then(r=>setLogs(r.data.logs||[])); }, []);
  return <div className="card overflow-hidden">
    <div className="p-4 border-b border-[var(--border)]"><h3 className="font-semibold">Audit Log</h3><p className="text-sm text-[var(--muted)]">Recent system actions.</p></div>
    <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-gray-50 dark:bg-[#13201b] text-[var(--muted)]"><tr><th className="text-left px-4 py-3">Time</th><th className="text-left px-4 py-3">User</th><th className="text-left px-4 py-3">Action</th><th className="text-left px-4 py-3">Entity</th><th className="text-left px-4 py-3">Details</th></tr></thead><tbody>
      {logs.map(l => <tr key={l.id} className="border-t border-[var(--border)]"><td className="px-4 py-3 whitespace-nowrap text-[var(--muted)]">{formatDate(l.created_at)}</td><td className="px-4 py-3">{l.user_name || 'System'}</td><td className="px-4 py-3">{l.action}</td><td className="px-4 py-3 text-[var(--muted)]">{l.entity_type}{l.entity_id?` #${l.entity_id}`:''}</td><td className="px-4 py-3 text-[var(--muted)]">{l.details}</td></tr>)}
    </tbody></table></div>
  </div>;
}
