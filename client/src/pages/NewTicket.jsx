import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api from '../api';
import { PageHeader } from '../components/UI';
import { Send, Paperclip, Info, BookOpen } from 'lucide-react';

export default function NewTicket() {
  const { t } = useTranslation();
  const nav = useNavigate();
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [files, setFiles] = useState([]);
  const [kb, setKb] = useState([]);
  const [form, setForm] = useState({
    title: '', category_id: '', subcategory_id: '', description: '', priority: 'Medium',
    location_id: '', department_id: '', building: '', floor: '', office_number: '',
    computer_name: '', asset_tag: '', contact_phone: '',
    requested_item: '', quantity: 1, business_justification: '', required_date: ''
  });

  useEffect(() => {
    api.get('/tickets/meta/form').then(r => {
      setMeta(r.data);
      const u = r.data.currentUser;
      setForm(f => ({
        ...f,
        location_id: u.location_id || '',
        department_id: u.department_id || '',
        contact_phone: u.phone || ''
      }));
    }).finally(()=>setLoading(false));
  }, []);

  const selectedCategory = useMemo(() => (meta?.categories || []).find(c => String(c.id) === String(form.category_id)), [meta, form.category_id]);
  const subcategories = useMemo(() => (meta?.subcategories || []).filter(s => String(s.category_id) === String(form.category_id)), [meta, form.category_id]);
  const selectedSub = useMemo(() => subcategories.find(s => String(s.id) === String(form.subcategory_id)), [subcategories, form.subcategory_id]);
  const isRequest = !!selectedCategory?.is_request;

  useEffect(() => {
    if (selectedSub?.default_priority) setForm(f => ({ ...f, priority: selectedSub.default_priority }));
  }, [selectedSub?.id]);

  useEffect(() => {
    // load KB suggestions
    if (!form.category_id) { setKb([]); return; }
    api.get('/knowledge', { params: { category_id: form.category_id } }).then(r => setKb((r.data.articles || []).slice(0,3))).catch(()=>{});
  }, [form.category_id]);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.title || !form.category_id || !form.subcategory_id || !form.description) {
      setError('Please fill all required fields.'); return;
    }
    setSaving(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k,v]) => { if (v !== '' && v !== null && v !== undefined) fd.append(k, v); });
      for (const file of files) fd.append('attachments', file);
      const res = await api.post('/tickets', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      nav(`/tickets/${res.data.ticket.id}`, { state: { created: true } });
    } catch (err) {
      setError(err?.response?.data?.error || 'Failed to create ticket');
    } finally { setSaving(false); }
  };

  if (loading) return <div className="p-8 text-[var(--muted)]">Loading form...</div>;
  if (!meta) return <div className="p-8 text-red-600">Failed to load form.</div>;

  const routedTeamName = (() => {
    if (!selectedSub) return null;
    const team = (meta.teams || []).find(t => t.id === selectedSub.default_team_id);
    return team?.name;
  })();

  return (
    <div>
      <PageHeader title={t('newTicket')} subtitle="Submit an IT issue or service request. The system will route it automatically to the responsible team." />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <form onSubmit={submit} className="xl:col-span-2 space-y-6">
          {error && <div className="p-3 rounded-lg bg-red-50 text-red-700 text-sm border border-red-100">{error}</div>}

          <div className="card p-5">
            <h3 className="font-semibold mb-4">Request Details</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="label">{t('title')} *</label>
                <input className="input" value={form.title} onChange={e=>set('title', e.target.value)} placeholder="Brief summary of the issue or request" required />
              </div>
              <div>
                <label className="label">{t('category')} *</label>
                <select className="input" value={form.category_id} onChange={e=>{ set('category_id', e.target.value); set('subcategory_id',''); }} required>
                  <option value="">{t('select')}...</option>
                  {meta.categories.map(c => <option key={c.id} value={c.id}>{c.name}{c.is_request ? ' (Request)' : ''}</option>)}
                </select>
              </div>
              <div>
                <label className="label">{t('subcategory')} *</label>
                <select className="input" value={form.subcategory_id} onChange={e=>set('subcategory_id', e.target.value)} required disabled={!form.category_id}>
                  <option value="">{t('select')}...</option>
                  {subcategories.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div>
                <label className="label">{t('priority')} *</label>
                <select className="input" value={form.priority} onChange={e=>set('priority', e.target.value)}>
                  {['Low','Medium','High','Critical'].map(p=><option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div>
                <label className="label">{t('phone')}</label>
                <input className="input" value={form.contact_phone} onChange={e=>set('contact_phone', e.target.value)} placeholder="Extension or mobile number" />
              </div>
              <div className="md:col-span-2">
                <label className="label">{t('description')} *</label>
                <textarea className="input min-h-[140px]" value={form.description} onChange={e=>set('description', e.target.value)} placeholder="Describe the problem, what you expected, and any error message..." required />
              </div>
            </div>
            {routedTeamName && (
              <div className="mt-4 p-3 rounded-lg bg-brand-50 dark:bg-brand-900/20 border border-brand-100 dark:border-brand-900/40 text-sm flex items-start gap-2">
                <Info size={16} className="text-brand-700 mt-0.5" />
                <div><span className="font-medium text-brand-800 dark:text-brand-200">Automatic routing:</span> <span className="text-[var(--text)]">This ticket will be assigned to <b>{routedTeamName}</b>{isRequest ? ' and will require IT Manager approval.' : '.'}</span></div>
              </div>
            )}
          </div>

          <div className="card p-5">
            <h3 className="font-semibold mb-4">Location & Asset</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="label">{t('location')}</label>
                <select className="input" value={form.location_id} onChange={e=>set('location_id', e.target.value)}>
                  <option value="">{t('select')}...</option>
                  {meta.locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </div>
              <div>
                <label className="label">{t('department')}</label>
                <select className="input" value={form.department_id} onChange={e=>set('department_id', e.target.value)}>
                  <option value="">{t('select')}...</option>
                  {meta.departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div>
                <label className="label">{t('building')}</label>
                <input className="input" value={form.building} onChange={e=>set('building', e.target.value)} placeholder="Building / Floor / Office number" />
              </div>
              <div>
                <label className="label">{t('computerName')}</label>
                <input className="input" value={form.computer_name} onChange={e=>set('computer_name', e.target.value)} placeholder="e.g. PC-HR-01" />
              </div>
              <div>
                <label className="label">{t('assetTag')}</label>
                <select className="input" value={form.asset_tag} onChange={e=>set('asset_tag', e.target.value)}>
                  <option value="">{t('select')} (optional)...</option>
                  {(meta.myAssets||[]).map(a=><option key={a.id} value={a.asset_tag}>{a.asset_tag} - {a.asset_type} {a.model || ''}</option>)}
                </select>
              </div>
            </div>
          </div>

          {isRequest && (
            <div className="card p-5 border-l-4 border-l-amber-400">
              <h3 className="font-semibold mb-1">Service / Procurement Request Details</h3>
              <p className="text-sm text-[var(--muted)] mb-4">This request will be sent to the IT Manager for approval.</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="label">{t('requestedItem')} *</label>
                  <input className="input" value={form.requested_item} onChange={e=>set('requested_item', e.target.value)} placeholder="e.g. Dell Latitude Laptop" />
                </div>
                <div>
                  <label className="label">{t('quantity')}</label>
                  <input className="input" type="number" min="1" value={form.quantity} onChange={e=>set('quantity', e.target.value)} />
                </div>
                <div>
                  <label className="label">{t('requiredDate')}</label>
                  <input className="input" type="date" value={form.required_date} onChange={e=>set('required_date', e.target.value)} />
                </div>
                <div className="md:col-span-2">
                  <label className="label">{t('businessJustification')} *</label>
                  <textarea className="input min-h-[100px]" value={form.business_justification} onChange={e=>set('business_justification', e.target.value)} placeholder="Explain why this request is needed" />
                </div>
              </div>
            </div>
          )}

          <div className="card p-5">
            <h3 className="font-semibold mb-4">{t('attachments')}</h3>
            <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-[var(--border)] rounded-xl p-6 cursor-pointer hover:bg-gray-50 dark:hover:bg-[#1a2924]">
              <Paperclip className="text-gray-400" />
              <span className="text-sm font-medium">{t('uploadFiles')}</span>
              <span className="text-xs text-[var(--muted)]">{t('dragDrop')}</span>
              <input type="file" multiple className="hidden" onChange={e=>setFiles(Array.from(e.target.files || []))} />
            </label>
            {files.length > 0 && (
              <ul className="mt-3 space-y-1 text-sm">
                {files.map((f,i)=><li key={i} className="flex justify-between py-1 border-b border-[var(--border)]"><span>{f.name}</span><span className="text-[var(--muted)]">{Math.round(f.size/1024)} KB</span></li>)}
              </ul>
            )}
          </div>

          <div className="flex gap-3">
            <button type="submit" className="btn-primary" disabled={saving}><Send size={16}/>{saving ? 'Submitting...' : t('submit')}</button>
            <button type="button" className="btn-secondary" onClick={()=>nav(-1)}>{t('cancel')}</button>
          </div>
        </form>

        <div className="space-y-6">
          <div className="card p-5">
            <h3 className="font-semibold mb-3">Requester</h3>
            <div className="text-sm space-y-2 text-[var(--muted)]">
              <div><span className="text-[var(--text)] font-medium">{meta.currentUser.name}</span></div>
              <div>{meta.currentUser.email}</div>
              <div>Employee ID: {meta.currentUser.employee_id || '-'}</div>
            </div>
          </div>

          <div className="card p-5">
            <div className="flex items-center gap-2 mb-3">
              <BookOpen size={18} className="text-brand-700" />
              <h3 className="font-semibold">{t('helpfulArticles')}</h3>
            </div>
            {kb.length === 0 && <p className="text-sm text-[var(--muted)]">Select a category to see suggested articles.</p>}
            <div className="space-y-3">
              {kb.map(a => (
                <button key={a.id} type="button" onClick={()=>nav(`/knowledge/${a.id}`)} className="block w-full text-left p-3 rounded-lg border border-[var(--border)] hover:bg-gray-50 dark:hover:bg-[#1a2924]">
                  <div className="text-sm font-medium text-[var(--text)]">{a.title}</div>
                  <div className="text-xs text-[var(--muted)] mt-1 line-clamp-2">{a.content}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="card p-5 bg-brand-50/50 dark:bg-brand-900/10">
            <h3 className="font-semibold mb-2">Tips</h3>
            <ul className="text-sm text-[var(--muted)] space-y-2 list-disc pl-5">
              <li>Choose the most accurate category so the ticket reaches the right team automatically.</li>
              <li>Add screenshots or error messages to speed up resolution.</li>
              <li>For new equipment requests, include business justification and required date.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
