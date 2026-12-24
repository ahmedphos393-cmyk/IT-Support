import React, { useState } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from 'react-i18next';
import { Shield, Mail, Lock, Globe, Moon, Sun } from 'lucide-react';
import i18n from '../i18n';

export default function Login() {
  const { user, login } = useAuth();
  const { t } = useTranslation();
  const nav = useNavigate();
  const [email, setEmail] = useState('admin@phosphatemisr.com');
  const [password, setPassword] = useState('Admin@123');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      await login(email, password);
      nav('/');
    } catch (err) {
      setError(err?.response?.data?.error || 'Login failed');
    } finally { setLoading(false); }
  };

  const toggleLang = () => {
    const next = i18n.language === 'ar' ? 'en' : 'ar';
    i18n.changeLanguage(next);
    localStorage.setItem('lang', next);
    document.documentElement.dir = next === 'ar' ? 'rtl' : 'ltr';
  };
  const toggleTheme = () => {
    const next = document.documentElement.classList.contains('dark') ? 'light' : 'dark';
    document.documentElement.classList.toggle('dark', next === 'dark');
    localStorage.setItem('theme', next);
  };

  const demos = [
    { label: 'Admin', email: 'admin@phosphatemisr.com', pass: 'Admin@123' },
    { label: 'IT Manager', email: 'it.manager@phosphatemisr.com', pass: 'Manager@123' },
    { label: 'Support Lead', email: 'support.lead@phosphatemisr.com', pass: 'Support@123' },
    { label: 'Network', email: 'network1@phosphatemisr.com', pass: 'Network@123' },
    { label: 'SysAdmin', email: 'sys1@phosphatemisr.com', pass: 'Sysadmin@123' },
    { label: 'Employee', email: 'fatma.mostafa@phosphatemisr.com', pass: 'Employee@123' },
  ];

  return (
    <div className="min-h-screen flex">
      <div className="hidden lg:flex lg:w-1/2 bg-brand-900 text-white p-12 flex-col justify-between relative overflow-hidden">
        <div className="absolute inset-0 bg-cover bg-center opacity-60" style={{backgroundImage:"url('./photos/phosphate-vernal.jpg')"}} />
        <div className="absolute inset-0 bg-gradient-to-br from-brand-900/90 via-brand-800/75 to-brand-700/85" />
        <div className="absolute inset-0 opacity-10" style={{backgroundImage:'radial-gradient(circle at 1px 1px, white 1px, transparent 0)', backgroundSize:'28px 28px'}} />
        <div className="relative">
          <div className="flex items-center gap-4">
            <img src="./logo.png" alt="Phosphate Misr" className="w-16 h-16 object-contain bg-white/10 rounded-xl p-1" />
            <div>
              <div className="text-2xl font-bold">{t('company')}</div>
              <div className="text-brand-100 text-sm">Phosphate Misr Company</div>
            </div>
          </div>
        </div>
        <div className="relative">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 text-sm mb-6">
            <Shield size={16} /> Enterprise IT Service Management
          </div>
          <h1 className="text-4xl font-bold leading-tight mb-4">{t('appName')}</h1>
          <p className="text-brand-100 text-lg max-w-lg">
            Centralized IT support, ticketing, approvals, and asset management for all Phosphate Misr locations.
          </p>
          <div className="grid grid-cols-2 gap-4 mt-10 max-w-lg">
            {[
              ['Smart Routing', 'Automatic assignment to the right IT team'],
              ['SLA Tracking', 'Response and resolution monitoring'],
              ['Approvals', 'Manager workflow for IT requests'],
              ['Self Service', 'Knowledge base and ticket tracking'],
            ].map(([title, desc]) => (
              <div key={title} className="bg-white/10 rounded-xl p-4">
                <div className="font-semibold">{title}</div>
                <div className="text-sm text-brand-100 mt-1">{desc}</div>
              </div>
            ))}
          </div>
        </div>
        <div>
          <div className="relative text-sm text-brand-100">© {new Date().getFullYear()} Phosphate Misr. Internal IT System.</div>
          <div className="relative text-[11px] text-brand-200/70 mt-1">Phosphate site photography via Wikimedia Commons (credits in README).</div>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="flex justify-end gap-2 mb-6">
            <button onClick={toggleLang} className="btn-secondary !px-3 !py-2 text-sm"><Globe size={16} />{i18n.language === 'ar' ? 'EN' : 'AR'}</button>
            <button onClick={toggleTheme} className="btn-secondary !px-3 !py-2">{document.documentElement.classList.contains('dark') ? <Sun size={16}/> : <Moon size={16}/>}</button>
          </div>
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <img src="./logo.png" alt="Logo" className="w-12 h-12 object-contain" />
            <div>
              <div className="font-bold text-lg text-brand-800 dark:text-brand-200">{t('company')}</div>
              <div className="text-sm text-[var(--muted)]">{t('appName')}</div>
            </div>
          </div>
          <div className="card p-8">
            <h2 className="text-2xl font-bold text-[var(--text)]">{t('login')}</h2>
            <p className="text-[var(--muted)] mt-1 mb-6">{t('signInToContinue')}</p>
            {error && <div className="mb-4 p-3 rounded-lg bg-red-50 text-red-700 text-sm border border-red-100">{error}</div>}
            <form onSubmit={submit} className="space-y-4">
              <div>
                <label className="label">{t('email')}</label>
                <div className="relative">
                  <Mail size={16} className="absolute top-3.5 left-3 text-gray-400" />
                  <input className="input !pl-10" type="email" value={email} onChange={e=>setEmail(e.target.value)} required />
                </div>
              </div>
              <div>
                <label className="label">{t('password')}</label>
                <div className="relative">
                  <Lock size={16} className="absolute top-3.5 left-3 text-gray-400" />
                  <input className="input !pl-10" type="password" value={password} onChange={e=>setPassword(e.target.value)} required />
                </div>
              </div>
              <button type="submit" disabled={loading} className="btn-primary w-full justify-center !py-3">
                {loading ? 'Signing in...' : t('login')}
              </button>
            </form>
          </div>
          <div className="mt-6 card p-4">
            <div className="text-xs font-semibold text-[var(--muted)] uppercase tracking-wide mb-3">Demo Accounts (click to fill)</div>
            <div className="grid grid-cols-2 gap-2">
              {demos.map(d => (
                <button key={d.email} onClick={() => { setEmail(d.email); setPassword(d.pass); }}
                  className="text-left px-3 py-2 rounded-lg border border-[var(--border)] hover:bg-gray-50 dark:hover:bg-[#1a2924]">
                  <div className="text-sm font-medium">{d.label}</div>
                  <div className="text-[11px] text-[var(--muted)] truncate">{d.email}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
