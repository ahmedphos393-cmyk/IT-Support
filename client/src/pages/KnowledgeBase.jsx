import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import api from '../api';
import { PageHeader, EmptyState, Modal, formatDate } from '../components/UI';
import { BookOpen, Plus, Search, Eye, ThumbsUp, ArrowLeft } from 'lucide-react';

export function KnowledgeArticle() {
  const { id } = useParams();
  const nav = useNavigate();
  const [article, setArticle] = useState(null);
  useEffect(() => { api.get(`/knowledge/${id}`).then(r => setArticle(r.data.article)); }, [id]);
  if (!article) return <div className="p-8 text-[var(--muted)]">Loading...</div>;
  return (
    <div>
      <button onClick={() => nav('/knowledge')} className="text-sm text-[var(--muted)] hover:text-[var(--text)] inline-flex items-center gap-1 mb-4"><ArrowLeft size={16} /> Back to Knowledge Base</button>
      <div className="card p-6 max-w-4xl">
        <div className="text-xs text-brand-700 font-semibold uppercase tracking-wide mb-2">{article.category_name || 'General'}</div>
        <h1 className="text-2xl font-bold mb-2">{article.title}</h1>
        <div className="text-sm text-[var(--muted)] mb-6">By {article.author_name || 'IT'} • Updated {formatDate(article.updated_at)} • {article.views} views</div>
        <div className="prose prose-sm max-w-none whitespace-pre-wrap text-[var(--text)] leading-7">{article.content}</div>
        <div className="mt-8 pt-4 border-t border-[var(--border)]">
          <button className="btn-secondary" onClick={async ()=>{ await api.post(`/knowledge/${article.id}/helpful`); setArticle({...article, helpful_count: (article.helpful_count||0)+1}); }}>
            <ThumbsUp size={16}/> Helpful ({article.helpful_count || 0})
          </button>
        </div>
      </div>
    </div>
  );
}

export default function KnowledgeBase() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const nav = useNavigate();
  const [articles, setArticles] = useState([]);
  const [q, setQ] = useState('');
  const [categories, setCategories] = useState([]);
  const [categoryId, setCategoryId] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({ title: '', category_id: '', content: '', tags: '', is_published: 1 });
  const canEdit = ['admin','it_manager','team_leader','technician'].includes(user.role);

  const load = async () => {
    const res = await api.get('/knowledge', { params: { q: q || undefined, category_id: categoryId || undefined } });
    setArticles(res.data.articles || []);
  };
  useEffect(() => { api.get('/tickets/meta/form').then(r=>setCategories(r.data.categories||[])); }, []);
  useEffect(() => { load(); }, [categoryId]);

  const save = async (e) => {
    e.preventDefault();
    await api.post('/knowledge', { ...form, category_id: form.category_id || null });
    setShowNew(false);
    setForm({ title: '', category_id: '', content: '', tags: '', is_published: 1 });
    load();
  };

  return (
    <div>
      <PageHeader title={t('knowledgeBase')} subtitle="Guides and solutions for common IT issues." action={canEdit ? <button className="btn-primary" onClick={()=>setShowNew(true)}><Plus size={16}/>{t('createArticle')}</button> : null} />
      <div className="card p-4 mb-4">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search size={16} className="absolute top-3 left-3 text-gray-400" />
            <input className="input !pl-9" placeholder="Search articles..." value={q} onChange={e=>setQ(e.target.value)} onKeyDown={e=>e.key==='Enter' && load()} />
          </div>
          <select className="input md:w-72" value={categoryId} onChange={e=>setCategoryId(e.target.value)}>
            <option value="">All Categories</option>
            {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <button className="btn-secondary" onClick={load}>{t('search')}</button>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {articles.map(a => (
          <button key={a.id} onClick={() => nav(`/knowledge/${a.id}`)} className="card p-5 text-left hover:shadow-md transition-shadow">
            <div className="flex items-start justify-between gap-3">
              <div className="w-10 h-10 rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-900/20 flex items-center justify-center flex-shrink-0"><BookOpen size={18}/></div>
              {!a.is_published && <span className="badge bg-gray-100 text-gray-600">Draft</span>}
            </div>
            <div className="mt-4 font-semibold text-[var(--text)] line-clamp-2">{a.title}</div>
            <div className="text-sm text-[var(--muted)] mt-2 line-clamp-3">{a.content}</div>
            <div className="mt-4 flex items-center justify-between text-xs text-[var(--muted)]">
              <span>{a.category_name || 'General'}</span>
              <span className="inline-flex items-center gap-1"><Eye size={13}/>{a.views || 0}</span>
            </div>
          </button>
        ))}
      </div>
      {articles.length === 0 && <div className="card mt-4"><EmptyState title={t('noArticles')} subtitle="Try a different search or create a new article." /></div>}

      <Modal open={showNew} title={t('createArticle')} onClose={()=>setShowNew(false)} wide>
        <form onSubmit={save} className="space-y-4">
          <div>
            <label className="label">Title *</label>
            <input className="input" value={form.title} onChange={e=>setForm({...form, title:e.target.value})} required />
          </div>
          <div>
            <label className="label">Category</label>
            <select className="input" value={form.category_id} onChange={e=>setForm({...form, category_id:e.target.value})}>
              <option value="">General</option>
              {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Content *</label>
            <textarea className="input min-h-[220px]" value={form.content} onChange={e=>setForm({...form, content:e.target.value})} required />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Tags (comma separated)</label>
              <input className="input" value={form.tags} onChange={e=>setForm({...form, tags:e.target.value})} />
            </div>
            <div>
              <label className="label">Published</label>
              <select className="input" value={form.is_published} onChange={e=>setForm({...form, is_published: Number(e.target.value)})}>
                <option value={1}>Published</option>
                <option value={0}>Draft</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={()=>setShowNew(false)}>{t('cancel')}</button>
            <button type="submit" className="btn-primary">{t('save')}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
