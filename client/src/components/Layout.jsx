import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from 'react-i18next';
import api from '../api';
import {
  LayoutDashboard, Ticket, PlusCircle, BookOpen, Monitor, Settings, Bell, LogOut, Menu, X, Moon, Sun, Globe, ChevronDown, Shield, ClipboardList
} from 'lucide-react';

export default function Layout() {
  const { user, logout } = useAuth();
  const { t, i18n } = useTranslation();
  const nav = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifs, setNotifs] = useState([]);
  const [unread, setUnread] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenu, setUserMenu] = useState(false);

  const loadNotifs = async () => {
    try {
      const res = await api.get('/notifications');
      setNotifs(res.data.notifications || []);
      setUnread(res.data.unread || 0);
    } catch {}
  };
  useEffect(() => { loadNotifs(); const id = setInterval(loadNotifs, 30000); return () => clearInterval(id); }, []);

  const markAllRead = async () => {
    await api.post('/notifications/read-all');
    loadNotifs();
  };

  const toggleLang = async () => {
    const next = i18n.language === 'ar' ? 'en' : 'ar';
    i18n.changeLanguage(next);
    localStorage.setItem('lang', next);
    document.documentElement.dir = next === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = next;
    try { await api.put('/auth/profile', { language: next }); } catch {}
  };
  const toggleTheme = async () => {
    const next = document.documentElement.classList.contains('dark') ? 'light' : 'dark';
    document.documentElement.classList.toggle('dark', next === 'dark');
    localStorage.setItem('theme', next);
    try { await api.put('/auth/profile', { theme: next }); } catch {}
  };

  const isManager = ['admin', 'it_manager'].includes(user?.role);
  const isTech = ['technician', 'team_leader', 'it_manager', 'admin'].includes(user?.role);

  const links = [
    { to: '/', icon: LayoutDashboard, label: t('dashboard') },
    { to: '/tickets', icon: Ticket, label: isTech ? t('tickets') : t('myTickets') },
    { to: '/tickets/new', icon: PlusCircle, label: t('newTicket') },
    { to: '/knowledge', icon: BookOpen, label: t('knowledgeBase') },
    { to: '/assets', icon: Monitor, label: t('assets') },
    ...(isManager ? [{ to: '/admin', icon: Settings, label: t('admin') }] : []),
  ];

  const roleLabel = {
    employee: 'Employee', technician: 'IT Technician', team_leader: 'Team Leader', it_manager: 'IT Manager', admin: 'System Admin'
  }[user?.role] || user?.role;

  return (
    <div className="min-h-screen text-[var(--text)] flex">
      {/* sidebar */}
      <aside className={`fixed inset-y-0 ${i18n.language === 'ar' ? 'right-0' : 'left-0'} z-40 w-72 bg-white dark:bg-[#121c18] border-r border-l-0 dark:border-[#22332d] border-[var(--border)] transform transition-transform duration-200 lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : (i18n.language === 'ar' ? 'translate-x-full lg:translate-x-0' : '-translate-x-full lg:translate-x-0')}`}>
        <div className="h-full flex flex-col">
          <div className="px-5 py-5 border-b border-[var(--border)] flex items-center gap-3">
            <img src="./logo.png" alt="Logo" className="w-11 h-11 object-contain rounded" />
            <div className="min-w-0">
              <div className="font-bold text-brand-800 dark:text-brand-200 leading-tight">{t('company')}</div>
              <div className="text-xs text-[var(--muted)] truncate">{t('appName')}</div>
            </div>
          </div>
          <div className="p-3">
            <div className="h-28 rounded-xl overflow-hidden relative bg-brand-900">
              <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: "url('./photos/phosphate-panorama.jpg')" }} />
              <div className="absolute inset-0 bg-gradient-to-t from-brand-900/85 via-brand-900/25 to-transparent" />
              <div className="absolute bottom-2 left-3 right-3 text-white text-xs font-semibold tracking-wide drop-shadow">Phosphate Misr · Mining Operations</div>
            </div>
          </div>
          <nav className="flex-1 p-3 pt-0 space-y-1 overflow-y-auto">
            {links.map(link => (
              <NavLink key={link.to} to={link.to} end={link.to === '/'}
                onClick={() => setSidebarOpen(false)}
                className={({isActive}) => `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${isActive ? 'bg-brand-50 text-brand-800 dark:bg-brand-900/30 dark:text-brand-200' : 'text-[var(--muted)] hover:bg-gray-50 dark:hover:bg-[#1a2924] hover:text-[var(--text)]'}`}>
                <link.icon size={18} />
                <span>{link.label}</span>
              </NavLink>
            ))}
          </nav>
          <div className="p-4 border-t border-[var(--border)]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-brand-700 text-white flex items-center justify-center font-semibold">
                {(user?.name || 'U').split(' ').map(p=>p[0]).slice(0,2).join('')}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-medium truncate">{user?.name}</div>
                <div className="text-xs text-[var(--muted)] truncate">{roleLabel}</div>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {sidebarOpen && <div className="fixed inset-0 bg-black/30 z-30 lg:hidden" onClick={()=>setSidebarOpen(false)} />}

      {/* main */}
      <div className={`flex-1 min-w-0 ${i18n.language === 'ar' ? 'lg:mr-72' : 'lg:ml-72'}`}>
        <header className="sticky top-0 z-20 bg-white/90 dark:bg-[#121c18]/90 backdrop-blur border-b border-[var(--border)]">
          <div className="px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button className="lg:hidden p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-[#1a2924]" onClick={()=>setSidebarOpen(v=>!v)}>
                {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
              </button>
              <div className="hidden sm:block">
                <div className="text-sm text-[var(--muted)]">{t('welcome')}</div>
                <div className="font-semibold text-[var(--text)]">{user?.name}</div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={toggleLang} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-[#1a2924] text-[var(--muted)]" title={t('language')}>
                <div className="flex items-center gap-1 text-xs font-semibold"><Globe size={18} /><span>{i18n.language === 'ar' ? 'EN' : 'AR'}</span></div>
              </button>
              <button onClick={toggleTheme} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-[#1a2924] text-[var(--muted)]" title="Theme">
                {document.documentElement.classList.contains('dark') ? <Sun size={18} /> : <Moon size={18} />}
              </button>
              <div className="relative">
                <button onClick={() => { setNotifOpen(v=>!v); setUserMenu(false); }} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-[#1a2924] text-[var(--muted)] relative">
                  <Bell size={18} />
                  {unread > 0 && <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] flex items-center justify-center">{unread > 9 ? '9+' : unread}</span>}
                </button>
                {notifOpen && (
                  <div className={`absolute top-11 ${i18n.language === 'ar' ? 'left-0' : 'right-0'} w-96 max-w-[90vw] card p-0 overflow-hidden z-30`}>
                    <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)]">
                      <span className="font-semibold text-sm">{t('notifications')}</span>
                      <button onClick={markAllRead} className="text-xs text-brand-700 hover:underline">Mark all read</button>
                    </div>
                    <div className="max-h-96 overflow-auto">
                      {notifs.length === 0 && <div className="p-4 text-sm text-[var(--muted)]">No notifications</div>}
                      {notifs.slice(0,12).map(n => (
                        <button key={n.id} onClick={async ()=>{ await api.post(`/notifications/${n.id}/read`); setNotifOpen(false); loadNotifs(); if(n.ticket_id) nav(`/tickets/${n.ticket_id}`); }}
                          className={`w-full text-left px-4 py-3 border-b border-[var(--border)] hover:bg-gray-50 dark:hover:bg-[#1a2924] ${!n.is_read ? 'bg-brand-50/40 dark:bg-brand-900/10' : ''}`}>
                          <div className="text-sm font-medium text-[var(--text)]">{n.title}</div>
                          <div className="text-xs text-[var(--muted)] mt-0.5 line-clamp-2">{n.message}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <div className="relative">
                <button onClick={() => { setUserMenu(v=>!v); setNotifOpen(false); }} className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-[#1a2924]">
                  <div className="w-8 h-8 rounded-full bg-brand-700 text-white flex items-center justify-center text-xs font-semibold">
                    {(user?.name || 'U').split(' ').map(p=>p[0]).slice(0,2).join('')}
                  </div>
                  <ChevronDown size={14} className="text-[var(--muted)]" />
                </button>
                {userMenu && (
                  <div className={`absolute top-11 ${i18n.language === 'ar' ? 'left-0' : 'right-0'} w-56 card p-1 z-30`}>
                    <div className="px-3 py-2 border-b border-[var(--border)] mb-1">
                      <div className="text-sm font-medium truncate">{user?.name}</div>
                      <div className="text-xs text-[var(--muted)] truncate">{user?.email}</div>
                    </div>
                    <button onClick={() => { setUserMenu(false); nav('/profile'); }} className="w-full text-left px-3 py-2 rounded-md text-sm hover:bg-gray-50 dark:hover:bg-[#1a2924]">Profile</button>
                    <button onClick={logout} className="w-full text-left px-3 py-2 rounded-md text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 flex items-center gap-2"><LogOut size={14} />{t('logout')}</button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>
        <main className="p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
