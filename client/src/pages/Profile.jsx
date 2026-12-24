import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from 'react-i18next';
import api from '../api';
import { PageHeader } from '../components/UI';

export default function Profile() {
  const { user, refreshUser } = useAuth();
  const { t, i18n } = useTranslation();
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [language, setLanguage] = useState(user?.language || i18n.language || 'en');
  const [theme, setTheme] = useState(user?.theme || localStorage.getItem('theme') || 'light');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [msg, setMsg] = useState('');

  const save = async (e) => {
    e.preventDefault();
    await api.put('/auth/profile', { name, phone, language, theme });
    localStorage.setItem('lang', language);
    localStorage.setItem('theme', theme);
    await refreshUser();
    setMsg('Profile saved.');
  };

  const changePw = async (e) => {
    e.preventDefault();
    try {
      await api.post('/auth/change-password', { currentPassword, newPassword });
      setCurrentPassword(''); setNewPassword(''); setMsg('Password changed.');
    } catch (err) {
      setMsg(err?.response?.data?.error || 'Failed to change password');
    }
  };

  return (
    <div>
      <PageHeader title="Profile" subtitle="Manage your account preferences." />
      {msg && <div className="mb-4 p-3 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-100 text-sm">{msg}</div>}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <form onSubmit={save} className="card p-5 space-y-4">
          <h3 className="font-semibold">Account</h3>
          <div><label className="label">Name</label><input className="input" value={name} onChange={e=>setName(e.target.value)} /></div>
          <div><label className="label">Email</label><input className="input" value={user?.email || ''} disabled /></div>
          <div><label className="label">Phone</label><input className="input" value={phone} onChange={e=>setPhone(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-4">
            <div><label className="label">{t('language')}</label><select className="input" value={language} onChange={e=>setLanguage(e.target.value)}><option value="en">English</option><option value="ar">العربية</option></select></div>
            <div><label className="label">Theme</label><select className="input" value={theme} onChange={e=>setTheme(e.target.value)}><option value="light">Light</option><option value="dark">Dark</option></select></div>
          </div>
          <button className="btn-primary" type="submit">{t('save')}</button>
        </form>
        <form onSubmit={changePw} className="card p-5 space-y-4">
          <h3 className="font-semibold">Change Password</h3>
          <div><label className="label">Current Password</label><input className="input" type="password" value={currentPassword} onChange={e=>setCurrentPassword(e.target.value)} /></div>
          <div><label className="label">New Password</label><input className="input" type="password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} /></div>
          <button className="btn-primary" type="submit">Update Password</button>
        </form>
      </div>
    </div>
  );
}
