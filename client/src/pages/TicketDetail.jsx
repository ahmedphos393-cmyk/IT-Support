import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import api from '../api';
import { assetUrl } from '../config';
import { StatusBadge, PriorityBadge, formatDate, Modal } from '../components/UI';
import { Send, Paperclip, ShieldCheck, XCircle, ArrowLeft, Download } from 'lucide-react';

export default function TicketDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { t } = useTranslation();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [comment, setComment] = useState('');
  const [isInternal, setIsInternal] = useState(false);
  const [files, setFiles] = useState([]);
  const [saving, setSaving] = useState(false);
  const [meta, setMeta] = useState({ teams: [], engineers: [] });
  const [assignTeam, setAssignTeam] = useState('');
  const [assignEngineer, setAssignEngineer] = useState('');
  const [statusModal, setStatusModal] = useState(null);
  const [statusNote, setStatusNote] = useState('');
  const [approvalModal, setApprovalModal] = useState(null);
  const [approvalComment, setApprovalComment] = useState('');
  const [procStatus, setProcStatus] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/tickets/${id}`);
      setData(res.data);
      setAssignTeam(res.data.ticket.assigned_team_id || '');
      setAssignEngineer(res.data.ticket.assigned_engineer_id || '');
      setProcStatus(res.data.ticket.procurement_status || '');
    } finally {
      setLoading(false);
    }
  };
  const loadMeta = async () => {
    try {
      const r = await api.get('/admin/lookups');
      setMeta({ teams: r.data.teams || [], engineers: r.data.engineers || [] });
    } catch {}
  };
  useEffect(() => { load(); loadMeta(); }, [id]);

  if (loading) return <div className="p-8 text-[var(--muted)]">Loading ticket...</div>;
  if (!data) return <div className="p-8 text-red-600">Ticket not found.</div>;

  const { ticket, comments, attachments, history, approvals } = data;
  const isManager = ['admin', 'it_manager'].includes(user.role);
  const isLeader = user.role === 'team_leader';
  const isTech = ['technician', 'team_leader', 'admin', 'it_manager'].includes(user.role);
  const isOwner = ticket.requester_id === user.id;
  const canManage = isManager || isLeader || (user.role === 'technician' && (ticket.assigned_engineer_id === user.id || ticket.assigned_team_id === user.team_id));

  const updateTicket = async (payload) => {
    setSaving(true);
    try {
      await api.patch(`/tickets/${id}`, payload);
      await load();
    } catch (e) {
      alert(e?.response?.data?.error || 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  const submitComment = async (e) => {
    e.preventDefault();
    if (!comment.trim()) return;
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('comment', comment);
      fd.append('is_internal', isInternal ? '1' : '0');
      for (const f of files) fd.append('attachments', f);
      await api.post(`/tickets/${id}/comments`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setComment('');
      setIsInternal(false);
      setFiles([]);
      await load();
    } catch (err) {
      alert(err?.response?.data?.error || 'Failed to add comment');
    } finally {
      setSaving(false);
    }
  };

  const doAssign = async () => {
    await updateTicket({ assigned_team_id: assignTeam || null, assigned_engineer_id: assignEngineer || null, note: 'Assignment updated from ticket detail' });
  };

  const changeStatus = async (status) => {
    await updateTicket({ status, note: statusNote || null });
    setStatusModal(null);
    setStatusNote('');
  };

  const doApprove = async () => {
    setSaving(true);
    try {
      await api.post(`/tickets/${id}/approve`, { comments: approvalComment, next_stage: ticket.is_request ? 'procurement' : null });
      setApprovalModal(null);
      setApprovalComment('');
      await load();
    } catch (e) {
      alert(e?.response?.data?.error || 'Failed');
    } finally {
      setSaving(false);
    }
  };

  const doReject = async () => {
    setSaving(true);
    try {
      await api.post(`/tickets/${id}/reject`, { comments: approvalComment });
      setApprovalModal(null);
      setApprovalComment('');
      await load();
    } catch (e) {
      alert(e?.response?.data?.error || 'Failed');
    } finally {
      setSaving(false);
    }
  };

  const updateProcurement = async () => {
    setSaving(true);
    try {
      await api.post(`/tickets/${id}/procurement`, { procurement_status: procStatus, note: 'Procurement updated' });
      await load();
    } catch (e) {
      alert(e?.response?.data?.error || 'Failed');
    } finally {
      setSaving(false);
    }
  };

  const downloadHistory = async () => {
    const r = await fetch(`/api/tickets/${ticket.id}/activities/export`, { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
    const b = await r.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = `${ticket.ticket_number}-history.csv`;
    a.click();
  };

  const teamEngineers = (meta.engineers || []).filter((e) => !assignTeam || String(e.team_id) === String(assignTeam));
  const statusActions = [];
  if (canManage) {
    if (['New', 'Assigned', 'Reopened'].includes(ticket.status)) statusActions.push({ label: t('markInProgress'), status: 'In Progress', tone: 'btn-primary' });
    if (['In Progress', 'Assigned', 'Reopened'].includes(ticket.status)) statusActions.push({ label: 'Pending Employee', status: 'Pending Employee Response', tone: 'btn-secondary' });
    if (!['Resolved', 'Closed', 'Rejected'].includes(ticket.status)) statusActions.push({ label: t('resolve'), status: 'Resolved', tone: 'btn-primary' });
    if (isManager && ticket.status !== 'Closed') statusActions.push({ label: 'Close', status: 'Closed', tone: 'btn-secondary' });
  }
  if (isOwner && ticket.status === 'Resolved') statusActions.push({ label: t('confirmClose'), status: 'Closed', tone: 'btn-primary' });
  if (isOwner && ['Resolved', 'Closed'].includes(ticket.status)) statusActions.push({ label: t('reopen'), status: 'Reopened', tone: 'btn-danger' });

  return (
    <div>
      <div className="mb-4">
        <button onClick={() => nav('/tickets')} className="text-sm text-[var(--muted)] hover:text-[var(--text)] inline-flex items-center gap-1"><ArrowLeft size={16} /> Back to tickets</button>
      </div>
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold text-[var(--text)]">{ticket.ticket_number}</h1>
            <StatusBadge status={ticket.status} />
            <PriorityBadge priority={ticket.priority} />
            {ticket.is_request ? <span className="badge bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300">Service Request</span> : null}
            {(ticket.sla_response_breached || ticket.sla_resolution_breached) ? <span className="badge bg-red-100 text-red-700">SLA Breached</span> : null}
          </div>
          <p className="text-lg text-[var(--text)] mt-2">{ticket.title}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {statusActions.map((a) => (
            <button key={a.status} className={a.tone} disabled={saving} onClick={() => setStatusModal(a.status)}>{a.label}</button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
          <div className="card p-5">
            <h3 className="font-semibold mb-3">{t('details')}</h3>
            <p className="text-sm whitespace-pre-wrap text-[var(--text)] leading-6">{ticket.description}</p>
            {ticket.is_request === 1 && (
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm border-t border-[var(--border)] pt-4">
                <div><span className="text-[var(--muted)]">{t('requestedItem')}:</span> <span className="font-medium">{ticket.requested_item || '-'}</span></div>
                <div><span className="text-[var(--muted)]">{t('quantity')}:</span> <span className="font-medium">{ticket.quantity || '-'}</span></div>
                <div><span className="text-[var(--muted)]">{t('requiredDate')}:</span> <span className="font-medium">{ticket.required_date || '-'}</span></div>
                <div><span className="text-[var(--muted)]">{t('procurementStatus')}:</span> <span className="font-medium">{ticket.procurement_status || '-'}</span></div>
                <div className="sm:col-span-2"><span className="text-[var(--muted)]">{t('businessJustification')}:</span> <p className="mt-1">{ticket.business_justification || '-'}</p></div>
              </div>
            )}
          </div>

          {attachments.length > 0 && (
            <div className="card p-5">
              <h3 className="font-semibold mb-3">{t('attachments')}</h3>
              <div className="space-y-2">
                {attachments.map((a) => (
                  <a key={a.id} href={assetUrl(`/uploads/${a.stored_name}`)} target="_blank" rel="noreferrer" className="flex items-center justify-between p-3 rounded-lg border border-[var(--border)] hover:bg-gray-50 dark:hover:bg-[#1a2924]">
                    <div className="flex items-center gap-3 min-w-0">
                      <Paperclip size={16} className="text-gray-400" />
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{a.original_name}</div>
                        <div className="text-xs text-[var(--muted)]">{a.uploaded_by_name || ''} • {formatDate(a.created_at)}</div>
                      </div>
                    </div>
                    <span className="text-xs text-[var(--muted)]">{a.size ? Math.round(a.size / 1024) + ' KB' : ''}</span>
                  </a>
                ))}
              </div>
            </div>
          )}

          <div className="card p-5">
            <h3 className="font-semibold mb-4">{t('comments')}</h3>
            <div className="space-y-4 mb-5">
              {comments.length === 0 && <p className="text-sm text-[var(--muted)]">No comments yet.</p>}
              {comments.map((c) => (
                <div key={c.id} className={`p-4 rounded-xl border ${c.is_internal ? 'bg-amber-50/60 border-amber-200 dark:bg-amber-900/10 dark:border-amber-900/30' : 'bg-gray-50 dark:bg-[#13201b] border-[var(--border)]'}`}>
                  <div className="flex items-center justify-between gap-3 mb-2">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-full bg-brand-100 text-brand-800 flex items-center justify-center text-xs font-semibold">{(c.user_name || 'U').split(' ').map((p) => p[0]).slice(0, 2).join('')}</div>
                      <div>
                        <div className="text-sm font-medium">{c.user_name} <span className="text-[var(--muted)] font-normal">({c.user_role})</span></div>
                        <div className="text-xs text-[var(--muted)]">{formatDate(c.created_at)}</div>
                      </div>
                    </div>
                    {c.is_internal ? <span className="badge bg-amber-100 text-amber-800">Internal</span> : null}
                  </div>
                  <p className="text-sm whitespace-pre-wrap">{c.comment}</p>
                </div>
              ))}
            </div>
            <form onSubmit={submitComment} className="border-t border-[var(--border)] pt-4">
              <textarea className="input min-h-[110px]" value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t('addComment')} />
              <div className="flex flex-wrap items-center justify-between gap-3 mt-3">
                <div className="flex items-center gap-4">
                  {isTech && (
                    <label className="inline-flex items-center gap-2 text-sm text-[var(--muted)]">
                      <input type="checkbox" checked={isInternal} onChange={(e) => setIsInternal(e.target.checked)} />
                      {t('internalNote')}
                    </label>
                  )}
                  <label className="inline-flex items-center gap-2 text-sm text-[var(--muted)] cursor-pointer">
                    <Paperclip size={15} />
                    <span>Attach</span>
                    <input type="file" multiple className="hidden" onChange={(e) => setFiles(Array.from(e.target.files || []))} />
                  </label>
                  {files.length > 0 && <span className="text-xs text-[var(--muted)]">{files.length} file(s)</span>}
                </div>
                <button className="btn-primary" disabled={saving || !comment.trim()}><Send size={15} />{t('send')}</button>
              </div>
            </form>
          </div>

          <div className="card p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold">{t('history')}</h3>
              <button onClick={downloadHistory} className="text-sm text-brand-700 hover:underline inline-flex items-center gap-1"><Download size={14} />{t('export')}</button>
            </div>
            <div className="space-y-3 max-h-[420px] overflow-auto pr-1">
              {history.map((h) => (
                <div key={h.id} className="flex gap-3 text-sm">
                  <div className="w-2 h-2 rounded-full bg-brand-500 mt-2 flex-shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[var(--text)]"><span className="font-medium">{h.user_name || 'System'}</span> <span className="text-[var(--muted)]">— {h.action.replace(/_/g, ' ')}</span></div>
                    <div className="text-xs text-[var(--muted)] mt-0.5">
                      {h.field ? `${h.field}: ${h.old_value || '-'} → ${h.new_value || '-'} ` : ''}
                      {h.note ? `• ${h.note}` : ''}
                    </div>
                    <div className="text-xs text-[var(--muted)]">{formatDate(h.created_at)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="card p-5">
            <h3 className="font-semibold mb-4">Ticket Info</h3>
            <dl className="space-y-3 text-sm">
              {[
                [t('requester'), ticket.requester_name],
                ['Employee ID', ticket.requester_employee_id],
                [t('department'), ticket.department_name],
                [t('location'), ticket.location_name],
                [t('category'), ticket.category_name],
                [t('subcategory'), ticket.subcategory_name],
                [t('assignedTeam'), ticket.assigned_team_name || 'Unassigned'],
                [t('assignedEngineer'), ticket.assigned_engineer_name || 'Unassigned'],
                [t('phone'), ticket.contact_phone],
                [t('computerName'), ticket.computer_name],
                [t('assetTag'), ticket.asset_tag],
                [t('createdAt'), formatDate(ticket.created_at)],
                [t('updatedAt'), formatDate(ticket.updated_at)],
                ['Response Due', formatDate(ticket.response_due_at)],
                ['Resolution Due', formatDate(ticket.resolution_due_at)],
                ['Resolved At', formatDate(ticket.resolved_at)],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4">
                  <dt className="text-[var(--muted)]">{k}</dt>
                  <dd className="text-[var(--text)] font-medium text-right break-words">{v || '-'}</dd>
                </div>
              ))}
            </dl>
          </div>

          {canManage && (
            <div className="card p-5">
              <h3 className="font-semibold mb-4">{t('assign')}</h3>
              <div className="space-y-3">
                <div>
                  <label className="label">{t('assignedTeam')}</label>
                  <select className="input" value={assignTeam} onChange={(e) => { setAssignTeam(e.target.value); setAssignEngineer(''); }}>
                    <option value="">Unassigned</option>
                    {(meta.teams || []).map((tm) => <option key={tm.id} value={tm.id}>{tm.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">{t('assignedEngineer')}</label>
                  <select className="input" value={assignEngineer} onChange={(e) => setAssignEngineer(e.target.value)}>
                    <option value="">Unassigned</option>
                    {teamEngineers.map((en) => <option key={en.id} value={en.id}>{en.name} ({en.role})</option>)}
                  </select>
                </div>
                <button className="btn-primary w-full justify-center" onClick={doAssign} disabled={saving}>Save Assignment</button>
              </div>
            </div>
          )}

          {isManager && ticket.is_request === 1 && (
            <div className="card p-5">
              <h3 className="font-semibold mb-4">{t('managerApproval')}</h3>
              <div className="space-y-3 mb-4">
                {approvals.map((a) => (
                  <div key={a.id} className="text-sm p-3 rounded-lg bg-gray-50 dark:bg-[#13201b] border border-[var(--border)]">
                    <div className="flex justify-between"><span className="font-medium">{a.stage}</span><span className={`font-semibold ${a.status === 'Approved' ? 'text-emerald-600' : a.status === 'Rejected' ? 'text-red-600' : 'text-amber-600'}`}>{a.status}</span></div>
                    <div className="text-[var(--muted)] mt-1">{a.approver_name || 'Pending'} {a.decided_at ? `• ${formatDate(a.decided_at)}` : ''}</div>
                    {a.comments && <div className="mt-1">{a.comments}</div>}
                  </div>
                ))}
                {approvals.length === 0 && <p className="text-sm text-[var(--muted)]">No approval records.</p>}
              </div>
              {ticket.status === 'Pending IT Manager Approval' && (
                <div className="flex gap-2">
                  <button className="btn-primary flex-1 justify-center" onClick={() => setApprovalModal('approve')}><ShieldCheck size={15} />{t('approve')}</button>
                  <button className="btn-danger flex-1 justify-center" onClick={() => setApprovalModal('reject')}><XCircle size={15} />{t('reject')}</button>
                </div>
              )}
              {(ticket.status === 'Pending Procurement' || ticket.procurement_status) && (
                <div className="mt-4 pt-4 border-t border-[var(--border)]">
                  <label className="label">{t('procurementStatus')}</label>
                  <div className="flex gap-2">
                    <select className="input" value={procStatus} onChange={(e) => setProcStatus(e.target.value)}>
                      <option value="">Select...</option>
                      {['Approved - Procurement', 'RFQ Sent', 'PO Issued', 'Vendor Confirmed', 'Delivered to IT', 'In Configuration', 'Ready for Delivery', 'Delivered to User', 'Cancelled'].map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <button className="btn-secondary" onClick={updateProcurement}>{t('update')}</button>
                  </div>
                </div>
              )}
            </div>
          )}

          {ticket.is_request === 1 && !isManager && (
            <div className="card p-5">
              <h3 className="font-semibold mb-3">{t('approval')}</h3>
              {approvals.map((a) => (
                <div key={a.id} className="text-sm p-3 rounded-lg bg-gray-50 dark:bg-[#13201b] border border-[var(--border)] mb-2">
                  <div className="flex justify-between"><span>{a.stage}</span><span className={`font-semibold ${a.status === 'Approved' ? 'text-emerald-600' : a.status === 'Rejected' ? 'text-red-600' : 'text-amber-600'}`}>{a.status}</span></div>
                  {a.comments && <div className="text-[var(--muted)] mt-1">{a.comments}</div>}
                </div>
              ))}
              {approvals.length === 0 && <p className="text-sm text-[var(--muted)]">No approval records.</p>}
            </div>
          )}
        </div>
      </div>

      <Modal open={!!statusModal} title={`Update Status: ${statusModal}`} onClose={() => setStatusModal(null)}>
        <p className="text-sm text-[var(--muted)] mb-4">Change ticket status from <b>{ticket.status}</b> to <b>{statusModal}</b>.</p>
        <label className="label">Note (optional)</label>
        <textarea className="input min-h-[100px]" value={statusNote} onChange={(e) => setStatusNote(e.target.value)} placeholder="Add a note about this status change..." />
        <div className="flex gap-2 mt-4 justify-end">
          <button className="btn-secondary" onClick={() => setStatusModal(null)}>{t('cancel')}</button>
          <button className="btn-primary" onClick={() => changeStatus(statusModal)} disabled={saving}>Confirm</button>
        </div>
      </Modal>

      <Modal open={!!approvalModal} title={approvalModal === 'approve' ? t('approveRequest') : t('rejectRequest')} onClose={() => setApprovalModal(null)}>
        <label className="label">{t('reason')}</label>
        <textarea className="input min-h-[120px]" value={approvalComment} onChange={(e) => setApprovalComment(e.target.value)} placeholder="Add approval comments or rejection reason..." />
        {approvalModal === 'approve' && ticket.is_request === 1 && <p className="text-xs text-[var(--muted)] mt-2">Approving will move the ticket to Procurement stage.</p>}
        <div className="flex gap-2 mt-4 justify-end">
          <button className="btn-secondary" onClick={() => setApprovalModal(null)}>{t('cancel')}</button>
          {approvalModal === 'approve'
            ? <button className="btn-primary" onClick={doApprove} disabled={saving}>{t('approve')}</button>
            : <button className="btn-danger" onClick={doReject} disabled={saving}>{t('reject')}</button>}
        </div>
      </Modal>
    </div>
  );
}
