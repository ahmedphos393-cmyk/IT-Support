import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from 'react-i18next';
import api from '../api';
import { Link } from 'react-router-dom';
import { StatCard, StatusBadge, PriorityBadge, PageHeader, formatDate } from '../components/UI';
import { Ticket, Clock, CheckCircle2, AlertTriangle, PlusCircle, Users, TrendingUp, Inbox, TimerReset, ShieldAlert } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line, Legend } from 'recharts';

const COLORS = ['#2d6f50','#3f8a65','#65a883','#c9a227','#e07a5f','#6c8ebf','#8e6cbf','#b86c8e','#7a9e7e','#d4a373'];

export default function Dashboard() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/dashboard/summary').then(r => setData(r.data)).catch(console.error).finally(()=>setLoading(false));
  }, []);

  if (loading) return <div className="p-8 text-[var(--muted)]">Loading dashboard...</div>;
  if (!data) return <div className="p-8 text-red-600">Failed to load dashboard.</div>;

  const { summary: s, recent, charts, sla } = data;
  const isManager = ['admin','it_manager'].includes(user.role);
  const isTeam = ['technician','team_leader'].includes(user.role);
  const isEmployee = user.role === 'employee';

  return (
    <div>
      <PageHeader
        title={t('dashboard')}
        subtitle={isEmployee ? t('welcomeMsg') : `${t('company')} IT Service Management Overview`}
        action={<Link to="/tickets/new" className="btn-primary"><PlusCircle size={16} />{t('newTicket')}</Link>}
      />

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        {isEmployee ? (
          <>
            <StatCard icon={Ticket} label={t('myTickets')} value={s.total} tone="brand" />
            <StatCard icon={Inbox} label={t('open')} value={s.open} tone="blue" />
            <StatCard icon={Clock} label={t('inProgress')} value={s.inProgress + s.assigned} tone="amber" />
            <StatCard icon={CheckCircle2} label={t('resolved')} value={s.resolved + s.closed} tone="green" />
          </>
        ) : (
          <>
            <StatCard icon={Ticket} label={t('total') + ' ' + t('tickets')} value={s.total} tone="brand" sub={`${s.createdToday} created today`} />
            <StatCard icon={Inbox} label={t('open')} value={s.open} tone="blue" sub={`${s.new} new / ${s.assigned} assigned`} />
            <StatCard icon={Clock} label={t('inProgress')} value={s.inProgress} tone="amber" sub={`${s.pendingEmployee} pending employee`} />
            <StatCard icon={AlertTriangle} label={t('overdue')} value={s.overdue} tone="red" sub={`${s.critical} critical open`} />
          </>
        )}
      </div>

      {(isManager || isTeam) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
          <StatCard icon={CheckCircle2} label={t('resolved')} value={s.resolved} tone="green" sub={`${s.resolvedToday} resolved today`} />
          <StatCard icon={Users} label={t('unassignedTickets')} value={s.unassigned} tone="purple" />
          <StatCard icon={ShieldAlert} label={t('pendingApprovals')} value={s.pendingApproval} tone="amber" />
          <StatCard icon={TimerReset} label="SLA Breached" value={s.breached} tone="red" />
        </div>
      )}

      {isManager && sla && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <div className="card p-5">
            <div className="text-sm text-[var(--muted)]">{t('avgResponse')}</div>
            <div className="text-2xl font-bold mt-2">{sla.avgResponseMinutes} <span className="text-sm font-normal text-[var(--muted)]">{t('minutes')}</span></div>
          </div>
          <div className="card p-5">
            <div className="text-sm text-[var(--muted)]">{t('avgResolution')}</div>
            <div className="text-2xl font-bold mt-2">{Math.round((sla.avgResolutionMinutes||0)/60)} <span className="text-sm font-normal text-[var(--muted)]">{t('hours')}</span></div>
          </div>
          <div className="card p-5">
            <div className="text-sm text-[var(--muted)]">{t('responseSla')}</div>
            <div className="text-2xl font-bold mt-2 text-emerald-700">{sla.responseCompliance}%</div>
            <div className="mt-2 h-2 bg-gray-100 dark:bg-gray-800 rounded-full"><div className="h-2 bg-emerald-500 rounded-full" style={{width:`${sla.responseCompliance}%`}} /></div>
          </div>
          <div className="card p-5">
            <div className="text-sm text-[var(--muted)]">{t('resolutionSla')}</div>
            <div className="text-2xl font-bold mt-2 text-emerald-700">{sla.resolutionCompliance}%</div>
            <div className="mt-2 h-2 bg-gray-100 dark:bg-gray-800 rounded-full"><div className="h-2 bg-emerald-500 rounded-full" style={{width:`${sla.resolutionCompliance}%`}} /></div>
          </div>
        </div>
      )}

      {/* Charts */}
      {(isManager || isTeam) && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-6">
          <div className="card p-5">
            <h3 className="font-semibold mb-4">{t('monthlyTrend')}</h3>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={charts.trend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="month" tick={{fontSize:12}} />
                  <YAxis tick={{fontSize:12}} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="total" stroke="#2d6f50" strokeWidth={2} name="Total" />
                  <Line type="monotone" dataKey="resolved" stroke="#c9a227" strokeWidth={2} name="Resolved" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="card p-5">
            <h3 className="font-semibold mb-4">{t('ticketsByCategory')}</h3>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.byCategory.slice(0,6)} layout="vertical" margin={{left:20}}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis type="number" tick={{fontSize:12}} />
                  <YAxis type="category" dataKey="name" width={140} tick={{fontSize:11}} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#2d6f50" radius={[0,6,6,0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="card p-5">
            <h3 className="font-semibold mb-4">{t('ticketsByStatus')}</h3>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={charts.byStatus} dataKey="value" nameKey="name" outerRadius={100} label={({name,value}) => `${name}: ${value}`}>
                    {charts.byStatus.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="card p-5">
            <h3 className="font-semibold mb-4">{isManager ? t('ticketsByTeam') : t('engineerWorkload')}</h3>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                {isManager ? (
                  <BarChart data={charts.byTeam}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="name" tick={{fontSize:11}} interval={0} angle={-15} textAnchor="end" height={60} />
                    <YAxis tick={{fontSize:12}} />
                    <Tooltip />
                    <Bar dataKey="value" fill="#3f8a65" radius={[6,6,0,0]} />
                  </BarChart>
                ) : (
                  <BarChart data={charts.engineerWorkload}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="name" tick={{fontSize:11}} />
                    <YAxis tick={{fontSize:12}} />
                    <Tooltip /><Legend />
                    <Bar dataKey="open" fill="#e07a5f" name="Open" radius={[4,4,0,0]} />
                    <Bar dataKey="closed" fill="#2d6f50" name="Closed" radius={[4,4,0,0]} />
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Recent tickets */}
      <div className="card">
        <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between">
          <h3 className="font-semibold">{t('recentTickets')}</h3>
          <Link to="/tickets" className="text-sm text-brand-700 hover:underline">View all</Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 dark:bg-[#13201b] text-[var(--muted)]">
              <tr>
                <th className="text-left px-5 py-3 font-medium">{t('ticketNumber')}</th>
                <th className="text-left px-5 py-3 font-medium">{t('title')}</th>
                <th className="text-left px-5 py-3 font-medium">{t('category')}</th>
                {!isEmployee && <th className="text-left px-5 py-3 font-medium">{t('requester')}</th>}
                <th className="text-left px-5 py-3 font-medium">{t('priority')}</th>
                <th className="text-left px-5 py-3 font-medium">{t('status')}</th>
                <th className="text-left px-5 py-3 font-medium">{t('createdAt')}</th>
              </tr>
            </thead>
            <tbody>
              {recent.map(ticket => (
                <tr key={ticket.id} className="border-t border-[var(--border)] hover:bg-gray-50/70 dark:hover:bg-[#1a2924]">
                  <td className="px-5 py-3"><Link to={`/tickets/${ticket.id}`} className="text-brand-700 font-medium hover:underline">{ticket.ticket_number}</Link></td>
                  <td className="px-5 py-3 max-w-[280px] truncate">{ticket.title}</td>
                  <td className="px-5 py-3 text-[var(--muted)]">{ticket.category_name || '-'}</td>
                  {!isEmployee && <td className="px-5 py-3 text-[var(--muted)]">{ticket.requester_name}</td>}
                  <td className="px-5 py-3"><PriorityBadge priority={ticket.priority} /></td>
                  <td className="px-5 py-3"><StatusBadge status={ticket.status} /></td>
                  <td className="px-5 py-3 text-[var(--muted)] whitespace-nowrap">{formatDate(ticket.created_at)}</td>
                </tr>
              ))}
              {recent.length === 0 && <tr><td colSpan={7} className="px-5 py-10 text-center text-[var(--muted)]">{t('noData')}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
