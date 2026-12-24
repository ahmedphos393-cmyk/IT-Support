import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import api from '../api';
import { PageHeader, EmptyState, Modal } from '../components/UI';
import { Plus, Search } from 'lucide-react';

export default function Assets() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [assets, setAssets] = useState([]);
  const [q, setQ] = useState('');
  const [show, setShow] = useState(false);
  const [form, setForm] = useState({ asset_tag:'', asset_type:'Laptop', manufacturer:'', model:'', serial_number:'', assigned_to:'', department_id:'', location_id:'', purchase_date:'', warranty_expiry:'', status:'In Use', notes:'' });
  const [lookups, setLookups] = useState({ users: [], departments: [], locations: [] });
  const canManage = ['admin','it_manager'].includes(user.role);

  const load = async () => {
    const res = await api.get('/assets', { params: { q: q || undefined } });
    setAssets(res.data.assets || []);
  };
  useEffect(() => { load(); }, []);
  useEffect(() => { if (canManage) api.get('/admin/users').then(r=>setLookups(l=>({...l, users:r.data.users||[]}))).catch(()=>{}); api.get('/tickets/meta/form').then(r=>setLookups(l=>({...l, departments:r.data.departments||[], locations:r.data.locations||[]}))).catch(()=>{}); }, [canManage]);

  const save = async (e) => {
    e.preventDefault();
    const payload = { ...form };
    ['assigned_to','department_id','location_id'].forEach(k => { if (payload[k] === '') payload[k] = null; });
    await api.post('/assets', payload);
    setShow(false);
    setForm({ asset_tag:'', asset_type:'Laptop', manufacturer:'', model:'', serial_number:'', assigned_to:'', department_id:'', location_id:'', purchase_date:'', warranty_expiry:'', status:'In Use', notes:'' });
    load();
  };

  return (
    <div>
      <PageHeader title={t('assets')} subtitle="Track company IT assets and link them to tickets." action={canManage ? <button className="btn-primary" onClick={()=>setShow(true)}><Plus size={16}/>{t('newAsset')}</button> : null} />
      <div className="card p-4 mb-4 flex gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute top-3 left-3 text-gray-400" />
          <input className="input !pl-9" placeholder="Search asset tag, type, model, serial, assignee..." value={q} onChange={e=>setQ(e.target.value)} onKeyDown={e=>e.key==='Enter'&&load()} />
        </div>
        <button className="btn-secondary" onClick={load}>{t('search')}</button>
      </div>
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 dark:bg-[#13201b] text-[var(--muted)]">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Asset Tag</th>
                <th className="text-left px-4 py-3 font-medium">Type</th>
                <th className="text-left px-4 py-3 font-medium">Model</th>
                <th className="text-left px-4 py-3 font-medium">Serial</th>
                <th className="text-left px-4 py-3 font-medium">Assigned To</th>
                <th className="text-left px-4 py-3 font-medium">Department</th>
                <th className="text-left px-4 py-3 font-medium">Location</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {assets.map(a => (
                <tr key={a.id} className="border-t border-[var(--border)] hover:bg-gray-50/70 dark:hover:bg-[#1a2924]">
                  <td className="px-4 py-3 font-medium text-brand-700">{a.asset_tag}</td>
                  <td className="px-4 py-3">{a.asset_type}</td>
                  <td className="px-4 py-3 text-[var(--muted)]">{[a.manufacturer, a.model].filter(Boolean).join(' ') || '-'}</td>
                  <td className="px-4 py-3 text-[var(--muted)]">{a.serial_number || '-'}</td>
                  <td className="px-4 py-3">{a.assigned_to_name || '-'}</td>
                  <td className="px-4 py-3 text-[var(--muted)]">{a.department_name || '-'}</td>
                  <td className="px-4 py-3 text-[var(--muted)]">{a.location_name || '-'}</td>
                  <td className="px-4 py-3"><span className={`badge ${a.status==='In Use'?'bg-emerald-100 text-emerald-700':'bg-gray-100 text-gray-700'}`}>{a.status}</span></td>
                </tr>
              ))}
              {assets.length === 0 && <tr><td colSpan={8}><EmptyState title="No assets found" /></td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={show} title={t('newAsset')} onClose={()=>setShow(false)} wide>
        <form onSubmit={save} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div><label className="label">Asset Tag *</label><input className="input" value={form.asset_tag} onChange={e=>setForm({...form,asset_tag:e.target.value})} required /></div>
          <div><label className="label">Type *</label><select className="input" value={form.asset_type} onChange={e=>setForm({...form,asset_type:e.target.value})}>{['Laptop','Desktop','Monitor','Printer','Scanner','UPS','Phone','Network Switch','Router','Firewall','Server','Other'].map(x=><option key={x}>{x}</option>)}</select></div>
          <div><label className="label">Manufacturer</label><input className="input" value={form.manufacturer} onChange={e=>setForm({...form,manufacturer:e.target.value})} /></div>
          <div><label className="label">Model</label><input className="input" value={form.model} onChange={e=>setForm({...form,model:e.target.value})} /></div>
          <div><label className="label">Serial Number</label><input className="input" value={form.serial_number} onChange={e=>setForm({...form,serial_number:e.target.value})} /></div>
          <div><label className="label">Assigned To</label><select className="input" value={form.assigned_to} onChange={e=>setForm({...form,assigned_to:e.target.value})}><option value="">Unassigned</option>{lookups.users.map(u=><option key={u.id} value={u.id}>{u.name} ({u.employee_id||u.email})</option>)}</select></div>
          <div><label className="label">Department</label><select className="input" value={form.department_id} onChange={e=>setForm({...form,department_id:e.target.value})}><option value="">-</option>{lookups.departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
          <div><label className="label">Location</label><select className="input" value={form.location_id} onChange={e=>setForm({...form,location_id:e.target.value})}><option value="">-</option>{lookups.locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></div>
          <div><label className="label">Purchase Date</label><input className="input" type="date" value={form.purchase_date} onChange={e=>setForm({...form,purchase_date:e.target.value})} /></div>
          <div><label className="label">Warranty Expiry</label><input className="input" type="date" value={form.warranty_expiry} onChange={e=>setForm({...form,warranty_expiry:e.target.value})} /></div>
          <div><label className="label">Status</label><select className="input" value={form.status} onChange={e=>setForm({...form,status:e.target.value})}>{['In Use','In Stock','Under Repair','Retired','Lost'].map(s=><option key={s}>{s}</option>)}</select></div>
          <div className="md:col-span-2"><label className="label">Notes</label><textarea className="input" value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} /></div>
          <div className="md:col-span-2 flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={()=>setShow(false)}>{t('cancel')}</button><button type="submit" className="btn-primary">{t('save')}</button></div>
        </form>
      </Modal>
    </div>
  );
}
