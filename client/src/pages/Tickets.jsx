import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import api from '../api';
import { PageHeader, StatusBadge, PriorityBadge, formatDate, EmptyState } from '../components/UI';
import { PlusCircle, Search, Download } from 'lucide-react';

export default function Tickets() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tickets, setTickets] = useState([]);
  const [meta, setMeta] = useState({ categories: [], teams: [] });
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState(searchParams.get('q') || '');
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [priority, setPriority] = useState(searchParams.get('priority') || '');
  const [categoryId, setCategoryId] = useState(searchParams.get('category_id') || '');
  const [mine, setMine] = useState(searchParams.get('mine') || '');

  const isManager = ['admin','it_manager'].includes(user.role);
  const isTech = ['technician','team_leader','admin','it_manager'].includes(user.role);

  const load = async () => {
    setLoading(true);
    try {
      const params = {};
      if (q) params.q = q;
      if (status) params.status = status;
      if (priority) params.priority = priority;
      if (categoryId) params.category_id = categoryId;
      if (mine) params.mine = mine;
      const res = await api.get('/tickets', { params });
      setTickets(res.data.tickets || []);
    } finally { setLoading(false); }
  };

  useEffect(() => { api.get('/tickets/meta/form').then(r=>setMeta(r.data)).catch(()=>{}); }, []);
  useEffect(() => { load(); }, [status, priority, categoryId, mine]);

  const onSearch = (e) => { e.preventDefault(); load(); };

  const exportCsv = () => {
    const header = ['Ticket Number','Title','Category','Subcategory','Requester','Department','Location','Team','Engineer','Priority','Status','Created At'];
    const rows = tickets.map(t => [t.ticket_number,t.title,t.category_name,t.subcategory_name,t.requester_name,t.department_name,t.location_name,t.assigned_team_name,t.assigned_engineer_name,t.priority,t.status,t.created_at]);
    const esc = v => '"' + String(v ?? '').replace(/"/g,'""') + '"';
    const csv = [header.join(','), ...rows.map(r=>r.map(esc).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'tickets.csv';
    a.click();
  };

  const statuses = ['','New','Assigned','In Progress','Pending Employee Response','Pending IT Manager Approval','Pending Procurement','On Hold','Resolved','Closed','Reopened','Rejected'];

  return (
    <div>
      <PageHeader
        title={isTech ? t('tickets') : t('myTickets')}
        subtitle={`${tickets.length} ticket(s)`}
        action={<div className="flex gap-2"><button onClick={exportCsv} className="btn-secondary"><Download size={16}/>{t('export')}</button><Link to="/tickets/new" className="btn-primary"><PlusCircle size={16}/>{t('newTicket')}</Link></div>}
      />

      <div className="card p-4 mb-4">
        <form onSubmit={onSearch} className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-3">
          <div className="xl:col-span-2 relative">
            <Search size={16} className="absolute top-3 left-3 text-gray-400" />
            <input className="input !pl-9" placeholder="Search ticket #, title, employee..." value={q} onChange={e=>setQ(e.target.value)} />
          </div>
          <select className="input" value={status} onChange={e=>setStatus(e.target.value)}>
            {statuses.map(s => <option key={s} value={s}>{s || 'All Statuses'}</option>)}
          </select>
          <select className="input" value={priority} onChange={e=>setPriority(e.target.value)}>
            <option value="">All Priorities</option>
            {['Critical','High','Medium','Low'].map(p=><option key={p} value={p}>{p}</option>)}
          </select>
          <select className="input" value={categoryId} onChange={e=>setCategoryId(e.target.value)}>
            <option value="">All Categories</option>
            {(meta.categories||[]).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <div className="flex gap-2">
            {isTech && <select className="input" value={mine} onChange={e=>setMine(e.target.value)}>
              <option value="">All Tickets</option>
              <option value="1">My Requests</option>
            </select>}
            <button type="submit" className="btn-primary">{t('search')}</button>
          </div>
        </form>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 dark:bg-[#13201b] text-[var(--muted)]">
              <tr>
                <th className="text-left px-4 py-3 font-medium">{t('ticketNumber')}</th>
                <th className="text-left px-4 py-3 font-medium">{t('title')}</th>
                <th className="text-left px-4 py-3 font-medium">{t('category')}</th>
                {isTech && <th className="text-left px-4 py-3 font-medium">{t('requester')}</th>}
                {isTech && <th className="text-left px-4 py-3 font-medium">{t('team')}</th>}
                <th className="text-left px-4 py-3 font-medium">{t('priority')}</th>
                <th className="text-left px-4 py-3 font-medium">{t('status')}</th>
                <th className="text-left px-4 py-3 font-medium">{t('createdAt')}</th>
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={8} className="px-4 py-10 text-center text-[var(--muted)]">Loading...</td></tr>}
              {!loading && tickets.length === 0 && <tr><td colSpan={8}><EmptyState title={t('noData')} subtitle="Try adjusting filters or create a new ticket." /></td></tr>}
              {!loading && tickets.map(ticket => (
                <tr key={ticket.id} className="border-t border-[var(--border)] hover:bg-gray-50/70 dark:hover:bg-[#1a2924]">
                  <td className="px-4 py-3"><Link to={`/tickets/${ticket.id}`} className="text-brand-700 font-medium hover:underline whitespace-nowrap">{ticket.ticket_number}</Link></td>
                  <td className="px-4 py-3 min-w-[220px]">
                    <Link to={`/tickets/${ticket.id}`} className="hover:underline">{ticket.title}</Link>
                    <div className="text-xs text-[var(--muted)] mt-0.5">{ticket.subcategory_name || ''}</div>
                  </td>
                  <td className="px-4 py-3 text-[var(--muted)]">{ticket.category_name || '-'}</td>
                  {isTech && <td className="px-4 py-3 text-[var(--muted)] whitespace-nowrap">{ticket.requester_name}</td>}
                  {isTech && <td className="px-4 py-3 text-[var(--muted)]">{ticket.assigned_team_name || <span className="text-amber-600">Unassigned</span>}</td>}
                  <td className="px-4 py-3"><PriorityBadge priority={ticket.priority} /></td>
                  <td className="px-4 py-3"><StatusBadge status={ticket.status} /></td>
                  <td className="px-4 py-3 text-[var(--muted)] whitespace-nowrap">{formatDate(ticket.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
