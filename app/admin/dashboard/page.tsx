'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Users, Activity, Server, MessageSquare, Shield,
  Trash2, RefreshCcw, CheckCircle2, AlertTriangle,
  Sun, Moon, LogOut, UserPlus, X, Edit3, KeyRound, Star, Check, Globe
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { useLanguage, LanguageProvider } from '@/lib/i18n/LanguageContext';
import { format } from '@/lib/i18n/translations';
import { useRouter } from 'next/navigation';

// The login screen lives at the site root (same destination the client page uses on logout)
const LOGIN_ROUTE = '/';
const POLL_INTERVAL_MS = 5000;
const HISTORY_POINTS = 24;

// Role picker options — label translated at render time via t.admin.roles[value]
const ROLE_OPTIONS = [
  { value: 'CLIENT', style: 'text-gray-700 dark:text-zinc-300' },
  { value: 'COACH', style: 'text-blue-600 dark:text-blue-400' },
  { value: 'ADMIN', style: 'text-purple-600 dark:text-purple-400' },
] as const;

// Feedback category keys — label translated at render time via t.feedback[key]
const CATEGORY_KEYS = ['posture', 'repetitions', 'report'] as const;

/**
 * Feedback is stored as a JSON string inside `commentary`:
 * { ratingsBreakdown: { overall, posture, repetitions, report }, textCommentary }
 * Older rows may hold plain text, so fall back gracefully.
 * Returns category KEYS (not labels) so the caller can translate them.
 */
function parseFeedback(fb: any) {
  let text = '';
  let breakdown: Record<string, number> | null = null;
  const raw = fb?.commentary;

  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        breakdown = parsed.ratingsBreakdown ?? null;
        text = typeof parsed.textCommentary === 'string' ? parsed.textCommentary : '';
      } else {
        text = raw;
      }
    } catch {
      text = raw;
    }
  }

  const overall: number | null = breakdown?.overall ?? fb?.rating ?? null;
  const categories = CATEGORY_KEYS
    .filter((key) => typeof breakdown?.[key] === 'number')
    .map((key) => ({ key, value: breakdown![key] }));

  return { overall, categories, text: text.trim() };
}

function Stars({ value, size = 12, ariaLabel }: { value: number; size?: number; ariaLabel: string }) {
  return (
    <div className="flex items-center gap-0.5" role="img" aria-label={ariaLabel}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          size={size}
          className={n <= value ? 'text-amber-400 fill-amber-400' : 'text-gray-300 dark:text-zinc-700'}
        />
      ))}
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <LanguageProvider>
      <AdminDashboardPageInner />
    </LanguageProvider>
  );
}

function AdminDashboardPageInner() {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const { language, setLanguage, t } = useLanguage();
  const [mounted, setMounted] = useState(false);

  const [data, setData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Live telemetry state
  const [cpuHistory, setCpuHistory] = useState<number[]>([]);
  const [isLive, setIsLive] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const inFlight = useRef(false);

  // New User Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<'ADMIN' | 'COACH' | 'CLIENT'>('CLIENT');
  const [isCreatingUser, setIsCreatingUser] = useState(false);

  // Security Credentials Modal State
  const [selectedSecurityUser, setSelectedSecurityUser] = useState<any>(null);
  const [adminResetPassword, setAdminResetPassword] = useState('');
  const [isResetting, setIsResetting] = useState(false);

  // Role picker popover (fixed-position so the table's scroll area can't clip it)
  const [roleMenu, setRoleMenu] = useState<{
    userId: string; role: string; top: number; left: number; flip: boolean;
  } | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Close the role picker on Escape or window resize
  useEffect(() => {
    if (!roleMenu) return;
    const close = () => setRoleMenu(null);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', close);
    };
  }, [roleMenu]);

  const goToLogin = useCallback(() => {
    fetch('/api/login', { method: 'DELETE' }).catch(() => {});
    localStorage.clear();
    sessionStorage.clear();
    router.replace(LOGIN_ROUTE);
  }, [router]);

  const fetchAdminData = useCallback(async (silent = false) => {
    if (inFlight.current) return;
    inFlight.current = true;

    if (!silent) {
      setIsRefreshing(true);
      setError(null);
    }

    try {
      const res = await fetch('/api/admin/track', { cache: 'no-store' });
      const json = await res.json();

      if (res.status === 401) {
        goToLogin();
        return;
      }
      if (res.status === 403 || (res.ok && json.success === false)) {
        router.replace('/client');
        return;
      }

      if (res.ok && json.success) {
        setData(json);
        setError(null);
        setIsLive(true);
        setLastUpdated(new Date());
        setCpuHistory((prev) =>
          [...prev, Number(json.systemTelemetry?.cpuLoad1m ?? 0)].slice(-HISTORY_POINTS)
        );
      } else {
        setIsLive(false);
        if (!silent) setError(json.error || t.admin.fetchFailed);
      }
    } catch (err: any) {
      console.error(err);
      setIsLive(false);
      if (!silent) setError(t.admin.networkOrServer);
    } finally {
      inFlight.current = false;
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [router, goToLogin, t.admin.fetchFailed, t.admin.networkOrServer]);

  // Real-time polling: initial load, then every POLL_INTERVAL_MS while the tab is visible.
  // Also refreshes immediately when the tab becomes visible again.
  useEffect(() => {
    fetchAdminData();

    const tick = () => {
      if (document.visibilityState === 'visible') fetchAdminData(true);
    };
    const interval = setInterval(tick, POLL_INTERVAL_MS);
    document.addEventListener('visibilitychange', tick);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [fetchAdminData]);

  const handleUserStatusChange = async (userId: string, currentStatus: string) => {
    const newStatus = currentStatus === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED';
    setActionLoading(userId);
    try {
      const res = await fetch('/api/admin/userrole', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: userId, status: newStatus }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setData((prev: any) => ({
          ...prev,
          users: prev.users.map((u: any) => u.id === userId ? { ...u, status: newStatus } : u)
        }));
      } else {
        alert(json.error || t.admin.updateStatusFailed);
      }
    } catch (err) {
      console.error(err);
      alert(t.admin.updateStatusError);
    } finally {
      setActionLoading(null);
    }
  };

  const openRoleMenu = (e: React.MouseEvent<HTMLButtonElement>, userId: string, role: string) => {
    const r = e.currentTarget.getBoundingClientRect();
    const flip = r.bottom + 150 > window.innerHeight; // open upwards near the bottom edge
    setRoleMenu({
      userId,
      role,
      top: flip ? r.top - 4 : r.bottom + 4,
      left: Math.min(r.left, window.innerWidth - 172),
      flip,
    });
  };

  const handleRoleChange = async (userId: string, currentRole: string, nextRole: string) => {
    setRoleMenu(null);
    if (nextRole === currentRole) return;

    setActionLoading(userId);
    try {
      const res = await fetch('/api/admin/userrole', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: userId, role: nextRole }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setData((prev: any) => ({
          ...prev,
          users: prev.users.map((u: any) => u.id === userId ? { ...u, role: nextRole } : u)
        }));
      } else {
        alert(json.error || t.admin.updateRoleFailed);
      }
    } catch (err) {
      console.error(err);
      alert(t.admin.updateRoleError);
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteUser = async (userId: string) => {
    if (!window.confirm(t.admin.confirmDeleteUser)) return;
    setActionLoading(userId);
    try {
      const res = await fetch('/api/admin/userrole', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: userId }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setData((prev: any) => ({
          ...prev,
          users: prev.users.filter((u: any) => u.id !== userId)
        }));
      } else {
        alert(json.error || t.admin.deleteFailed);
      }
    } catch (err) {
      console.error(err);
      alert(t.admin.deleteError);
    } finally {
      setActionLoading(null);
    }
  };

  const handleOpenSecurity = (user: any) => {
    setSelectedSecurityUser(user);
    setAdminResetPassword('');
  };

  const handleForcePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminResetPassword || adminResetPassword.length < 6) {
      alert(t.landing?.passwordMin || "Password must be at least 6 characters.");
      return;
    }
    
    setIsResetting(true);
    try {
      // Assuming you use PATCH /api/admin/userrole to update users. 
      // Ensure your backend accepts the "password" field in this endpoint!
      const res = await fetch('/api/admin/userrole', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: selectedSecurityUser.id, password: adminResetPassword }),
      });
      const json = await res.json();
      
      if (res.ok && json.success) {
        alert("Password successfully reset.");
        setSelectedSecurityUser(null);
      } else {
        alert(json.error || "Failed to reset password.");
      }
    } catch (err) {
      console.error(err);
      alert("An error occurred while resetting the password.");
    } finally {
      setIsResetting(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail || !newPassword || !newName) {
      alert(t.admin.fillRequired);
      return;
    }
    setIsCreatingUser(true);
    try {
      const res = await fetch('/api/admin/userrole', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName,
          email: newEmail,
          password: newPassword,
          role: newRole,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setShowAddModal(false);
        setNewName('');
        setNewEmail('');
        setNewPassword('');
        setNewRole('CLIENT');
        fetchAdminData(true);
      } else {
        alert(json.error || t.admin.createFailed);
      }
    } catch (err) {
      console.error(err);
      alert(t.admin.createError);
    } finally {
      setIsCreatingUser(false);
    }
  };

  if (isLoading && !data) {
    return (
      <div className="min-h-screen bg-white dark:bg-black flex flex-col items-center justify-center">
        <div className="w-10 h-10 border-4 border-gray-300 dark:border-zinc-800 border-t-blue-500 rounded-full animate-spin mb-4"></div>
        <div className="text-gray-500 dark:text-zinc-500 text-xs font-bold uppercase tracking-widest animate-pulse">{t.admin.loadingCenter}</div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="min-h-screen bg-white dark:bg-black flex flex-col items-center justify-center text-gray-900 dark:text-white p-4">
        <AlertTriangle className="w-10 h-10 text-red-500 mb-2" />
        <p className="text-sm font-bold text-red-500 mb-4">{error}</p>
        <button onClick={() => fetchAdminData()} className="px-4 py-2 bg-gray-100 dark:bg-zinc-800 rounded-xl text-xs font-bold uppercase tracking-wider">{t.common.retry}</button>
      </div>
    );
  }

  const { metrics, systemTelemetry, users, feedbackList } = data || {};

  // Pad history on the left so the sparkline always has a fixed number of slots
  const sparkMax = Math.max(1, ...cpuHistory);
  const offset = HISTORY_POINTS - cpuHistory.length;
  const sparkSlots: (number | null)[] = Array.from({ length: HISTORY_POINTS }, (_, i) =>
    i < offset ? null : cpuHistory[i - offset]
  );

  return (
    <div className="min-h-screen bg-white dark:bg-black text-gray-900 dark:text-white p-4 md:p-8 font-sans selection:bg-blue-500/30 flex flex-col items-center justify-between relative overflow-x-hidden transition-colors duration-300">

      {/* Background Pattern */}
      <div
        className="fixed inset-0 z-0 pointer-events-none opacity-20"
        style={{ backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(37, 99, 235, 0.08) 10px, rgba(37, 99, 235, 0.08) 20px)' }}
      />

      {/* Top Toolbar */}
      <div className="absolute top-8 left-4 md:left-8 z-50 flex items-center gap-2">
        <button
          onClick={goToLogin}
          className="p-3 bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm hover:bg-gray-100 dark:hover:bg-red-900/20 text-gray-600 dark:text-zinc-400 hover:text-red-500 dark:hover:text-red-400 rounded-full transition-colors border border-gray-200 dark:border-zinc-800 shadow-sm"
          title={t.common.logout}
        >
          <LogOut className="w-5 h-5" />
        </button>
        <button
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          className="p-3 bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-600 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white rounded-full transition-colors border border-gray-200 dark:border-zinc-800 shadow-sm"
          aria-label={t.common.toggleDarkMode}
        >
          {mounted && theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </button>
        <button
          onClick={() => setLanguage(language === 'en' ? 'id' : 'en')}
          className="px-3 py-2 h-10 bg-white dark:bg-zinc-900 hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-700 dark:text-white rounded-xl transition-colors border border-gray-200 dark:border-zinc-700 text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm"
          aria-label="Toggle Language"
        >
          <Globe className="w-4 h-4 text-blue-500" />
          <span>{language.toUpperCase()}</span>
        </button>
      </div>

      <div className="absolute top-8 right-4 md:right-8 z-50 flex items-center gap-2">
        <button
          onClick={() => setShowAddModal(true)}
          className="flex items-center gap-2 px-4 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-full transition-colors shadow-lg text-xs font-bold tracking-wide uppercase"
        >
          <UserPlus className="w-4 h-4" /> {t.admin.addUser}
        </button>
        <button
          onClick={() => fetchAdminData()}
          disabled={isRefreshing}
          className="flex items-center gap-2 px-4 py-3 bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-300 rounded-full transition-colors border border-gray-200 dark:border-zinc-800 shadow-sm text-xs font-bold tracking-wide uppercase disabled:opacity-60"
        >
          <RefreshCcw className={`w-4 h-4 text-blue-500 ${isRefreshing ? 'animate-spin' : ''}`} /> {t.admin.refreshNow}
        </button>
      </div>

      {/* Main Content Container */}
      <div className="max-w-7xl w-full relative z-10 py-24 md:py-16 space-y-8">

        <header className="mb-8 text-center mt-6 md:mt-0">
          <div className="flex flex-col items-center gap-2 mb-2">
            <h1 className="text-3xl md:text-4xl font-light tracking-widest text-gray-900 dark:text-zinc-100 flex items-center justify-center gap-3">
              <Shield className="w-8 h-8 text-blue-500" /> {t.admin.title}
            </h1>
            <p className="text-gray-500 dark:text-zinc-400 text-sm md:text-base font-mono">{t.admin.subtitle}</p>
          </div>
        </header>

        {/* Top KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm border border-gray-200 dark:border-zinc-800 p-5 rounded-2xl shadow-sm">
            <div className="flex items-center gap-2 text-gray-500 dark:text-zinc-500 text-[10px] font-bold uppercase tracking-widest mb-1"><Users size={14} /> {t.admin.kpi.totalUsers}</div>
            <div className="text-2xl font-black text-gray-900 dark:text-white">{metrics?.totalUsers ?? 0}</div>
          </div>
          <div className="bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm border border-gray-200 dark:border-zinc-800 p-5 rounded-2xl shadow-sm">
            <div className="flex items-center gap-2 text-gray-500 dark:text-zinc-500 text-[10px] font-bold uppercase tracking-widest mb-1"><Activity size={14} /> {t.admin.kpi.totalSessions}</div>
            <div className="text-2xl font-black text-blue-500">{metrics?.totalSessions ?? 0}</div>
          </div>
          <div className="bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm border border-gray-200 dark:border-zinc-800 p-5 rounded-2xl shadow-sm">
            <div className="flex items-center gap-2 text-gray-500 dark:text-zinc-500 text-[10px] font-bold uppercase tracking-widest mb-1"><CheckCircle2 size={14} /> {t.admin.kpi.newUsers24h}</div>
            <div className="text-2xl font-black text-green-500">{metrics?.newUsers24h ?? 0}</div>
          </div>
          <div className="bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm border border-gray-200 dark:border-zinc-800 p-5 rounded-2xl shadow-sm">
            <div className="flex items-center gap-2 text-gray-500 dark:text-zinc-500 text-[10px] font-bold uppercase tracking-widest mb-1"><Server size={14} /> {t.admin.kpi.cpuLoad}</div>
            <div className="text-2xl font-black font-mono text-gray-900 dark:text-white">{systemTelemetry?.cpuLoad1m ?? 0}</div>
          </div>
          <div className="bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm border border-gray-200 dark:border-zinc-800 p-5 rounded-2xl shadow-sm">
            <div className="flex items-center gap-2 text-gray-500 dark:text-zinc-500 text-[10px] font-bold uppercase tracking-widest mb-1"><Server size={14} /> {t.admin.kpi.memoryUsage}</div>
            <div className="text-2xl font-black font-mono text-purple-400">{systemTelemetry?.memoryUsagePercent ?? 0}%</div>
          </div>
        </div>

        {/* Main Section Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

          {/* User Management Table & Feedback Log (Spans 2 columns) */}
          <div className="lg:col-span-2 space-y-8">
            <div className="bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm border border-gray-200 dark:border-zinc-800 rounded-3xl p-6 flex flex-col shadow-sm">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-sm font-bold uppercase tracking-widest text-gray-700 dark:text-zinc-300 flex items-center gap-2">
                  <Users className="w-4 h-4 text-blue-500" /> {format(t.admin.userAccounts, { count: users?.length || 0 })}
                </h2>
              </div>

              <div className="overflow-x-auto flex-1 max-h-[500px] overflow-y-auto custom-scrollbar">
                <table className="w-full text-left text-sm border-collapse">
                  <thead className="bg-gray-100 dark:bg-zinc-900/50 sticky top-0 text-[10px] text-gray-500 dark:text-zinc-500 uppercase font-bold tracking-wider">
                    <tr>
                      <th className="p-3">{t.admin.colUser}</th>
                      <th className="p-3">{t.admin.colRole}</th>
                      <th className="p-3">{t.admin.colOrigin}</th>
                      <th className="p-3">{t.admin.colStatus}</th>
                      <th className="p-3 text-right">{t.admin.colActions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 dark:divide-zinc-900">
                    {users?.map((u: any) => (
                      <tr key={u.id} className="hover:bg-gray-50 dark:hover:bg-zinc-900/30 transition-colors">
                        <td className="p-3">
                          <div className="font-bold text-gray-900 dark:text-white">{u.name || t.common.unnamed}</div>
                          <div className="text-xs text-gray-500 dark:text-zinc-500 font-mono">{u.email}</div>
                        </td>
                        <td className="p-3">
                          <button
                            onClick={(e) => openRoleMenu(e, u.id, u.role)}
                            disabled={actionLoading === u.id}
                            className={`text-[10px] font-bold px-2.5 py-1 rounded-md uppercase tracking-wider border transition-all flex items-center gap-1.5 ${
                              u.role === 'ADMIN'
                                ? 'bg-purple-50 dark:bg-purple-950/45 text-purple-600 dark:text-purple-400 border-purple-200 dark:border-purple-900/50 hover:bg-purple-100'
                                : u.role === 'COACH'
                                ? 'bg-blue-50 dark:bg-blue-950/45 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-900/50 hover:bg-blue-100'
                                : 'bg-gray-100 dark:bg-zinc-900 text-gray-600 dark:text-zinc-400 hover:bg-gray-200'
                            }`}
                            title={t.admin.changeRole}
                            aria-haspopup="menu"
                          >
                            <Edit3 size={10} /> {(t.admin.roles as any)[u.role] || u.role}
                          </button>
                        </td>
                        <td className="p-3">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider ${
                            u.isAdminCreated
                              ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-500 border border-blue-500/30'
                              : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-400 border border-zinc-800'
                          }`}>
                            {u.isAdminCreated ? t.admin.adminProvisioned : t.admin.selfRegistered}
                          </span>
                        </td>
                        <td className="p-3">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider ${
                            u.status === 'SUSPENDED' ? 'bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/50' : 'bg-green-50 dark:bg-green-950/40 text-green-600 dark:text-green-400 border border-green-200 dark:border-green-900/50'
                          }`}>
                            {u.status === 'SUSPENDED' ? t.admin.statusSuspended : t.admin.statusActive}
                          </span>
                        </td>
                        <td className="p-3 text-right space-x-2">
                          <button
                            onClick={() => handleOpenSecurity(u.id)}
                            className="p-1.5 bg-blue-50 dark:bg-blue-950/20 hover:bg-blue-100 border border-blue-500/40 rounded-xl text-blue-500 transition-colors inline-flex items-center justify-center"
                            title={t.admin.viewSecurity}
                          >
                            <KeyRound size={14} />
                          </button>
                          <button
                            onClick={() => handleUserStatusChange(u.id, u.status || 'ACTIVE')}
                            disabled={actionLoading === u.id}
                            className={`px-3 py-1 rounded-xl text-[10px] font-bold uppercase tracking-wider border transition-colors disabled:opacity-50 ${
                              u.status === 'SUSPENDED'
                                ? 'bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-900/40 text-green-600 dark:text-green-400 hover:bg-green-100 dark:hover:bg-green-950/40'
                                : 'bg-yellow-50 dark:bg-yellow-950/20 border-yellow-200 dark:border-yellow-900/40 text-yellow-600 dark:text-yellow-400 hover:bg-yellow-100 dark:hover:bg-yellow-950/40'
                            }`}
                          >
                            {u.status === 'SUSPENDED' ? t.admin.activate : t.admin.suspend}
                          </button>
                          <button
                            onClick={() => handleDeleteUser(u.id)}
                            disabled={actionLoading === u.id}
                            className="p-1.5 bg-red-50 dark:bg-red-950/20 hover:bg-red-100 dark:hover:bg-red-950/40 border border-red-200 dark:border-red-900/40 rounded-xl text-red-600 dark:text-red-400 transition-colors disabled:opacity-50 inline-flex items-center justify-center"
                            title={t.admin.deleteAccount}
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* System Feedback Log */}
            <div className="bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm border border-gray-200 dark:border-zinc-800 rounded-3xl p-6 shadow-sm">
              <h2 className="text-sm font-bold uppercase tracking-widest text-gray-700 dark:text-zinc-300 flex items-center gap-2 mb-4">
                <MessageSquare className="w-4 h-4 text-green-400" /> {t.admin.feedbackLog}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto custom-scrollbar pr-1">
                {!feedbackList?.length ? (
                  <p className="text-xs text-gray-500 dark:text-zinc-600 italic">{t.feedback.none}</p>
                ) : (
                  feedbackList.map((fb: any, i: number) => {
                    const { overall, categories, text } = parseFeedback(fb);
                    return (
                      <div key={fb.id ?? i} className="bg-gray-50 dark:bg-zinc-900/40 border border-gray-200 dark:border-zinc-900 rounded-2xl p-4 text-xs space-y-3">
                        <div className="flex justify-between items-center text-[10px] text-gray-500 dark:text-zinc-500 font-mono">
                          <span className="font-bold text-gray-700 dark:text-zinc-300">{fb.user?.name || fb.user?.email || t.feedback.anonymous}</span>
                          <span>{new Date(fb.createdAt).toLocaleDateString()}</span>
                        </div>

                        {overall != null && (
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-gray-700 dark:text-zinc-300">{t.admin.overall}</span>
                            <Stars value={overall} size={14} ariaLabel={format(t.feedback.outOfFiveStars, { value: overall })} />
                          </div>
                        )}

                        {categories.length > 0 && (
                          <div className="space-y-1.5 border-t border-gray-200 dark:border-zinc-800 pt-2">
                            {categories.map((c) => (
                              <div key={c.key} className="flex items-center justify-between gap-2">
                                <span className="text-gray-500 dark:text-zinc-500">{(t.feedback as any)[c.key] || c.key}</span>
                                <Stars value={c.value} size={11} ariaLabel={format(t.feedback.outOfFiveStars, { value: c.value })} />
                              </div>
                            ))}
                          </div>
                        )}

                        <p className={`border-t border-gray-200 dark:border-zinc-800 pt-2 ${text ? 'text-gray-700 dark:text-zinc-300' : 'text-gray-400 dark:text-zinc-600 italic'}`}>
                          {text ? `“${text}”` : t.feedback.noComment}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* System Telemetry Side Column */}
          <div className="space-y-6">
            <div className="bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm border border-gray-200 dark:border-zinc-800 rounded-3xl p-6 shadow-sm">
              <h2 className="text-sm font-bold uppercase tracking-widest text-gray-700 dark:text-zinc-300 flex items-center gap-2 mb-4">
                <Server className="w-4 h-4 text-purple-400" /> {t.admin.telemetry}
              </h2>
              <div className="space-y-3 text-xs font-mono">
                <div className="flex justify-between bg-gray-50 dark:bg-zinc-900/50 p-3 rounded-xl border border-gray-200 dark:border-zinc-900">
                  <span className="text-gray-500 dark:text-zinc-500">{t.admin.platform}</span>
                  <span className="text-gray-900 dark:text-white uppercase">{systemTelemetry?.platform} ({systemTelemetry?.arch})</span>
                </div>
                <div className="flex justify-between bg-gray-50 dark:bg-zinc-900/50 p-3 rounded-xl border border-gray-200 dark:border-zinc-900">
                  <span className="text-gray-500 dark:text-zinc-500">{t.admin.vmUptime}</span>
                  <span className="text-gray-900 dark:text-white">{format(t.admin.uptimeHours, { hours: systemTelemetry?.vmUptimeHours })}</span>
                </div>
                <div className="flex justify-between bg-gray-50 dark:bg-zinc-900/50 p-3 rounded-xl border border-gray-200 dark:border-zinc-900">
                  <span className="text-gray-500 dark:text-zinc-500">{t.admin.cpuLoad5m15m}</span>
                  <span className="text-gray-900 dark:text-white">{systemTelemetry?.cpuLoad5m} / {systemTelemetry?.cpuLoad15m}</span>
                </div>

                {/* Live Sparkline (real samples, one per poll) */}
                <div className="pt-4">
                  <div className="text-[10px] uppercase font-bold text-gray-400 mb-2 flex justify-between">
                    <span>{t.admin.liveCpu}</span>
                    {isLive ? (
                      <span className="text-green-500 animate-pulse">{t.admin.live}</span>
                    ) : (
                      <span className="text-red-500">{t.admin.connectionLost}</span>
                    )}
                  </div>
                  <div className="h-16 w-full bg-gray-900 rounded-xl p-2 flex items-end gap-1 overflow-hidden border border-zinc-800">
                    {sparkSlots.map((val, idx) =>
                      val === null ? (
                        <div key={idx} style={{ height: '8%' }} className="flex-1 bg-zinc-800 rounded-t" />
                      ) : (
                        <div
                          key={idx}
                          style={{ height: `${Math.max(8, (val / sparkMax) * 100)}%` }}
                          className="flex-1 bg-blue-500 rounded-t transition-all duration-500"
                        />
                      )
                    )}
                  </div>
                  <div className="mt-2 text-[10px] text-gray-500 dark:text-zinc-500 flex justify-between">
                    <span>{format(t.admin.updatesEvery, { seconds: POLL_INTERVAL_MS / 1000 })}</span>
                    <span>{lastUpdated ? format(t.admin.lastUpdated, { time: lastUpdated.toLocaleTimeString() }) : '—'}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

        </div>

      </div>

      {/* Role Picker Popover */}
      {roleMenu && (
        <>
          <div
            className="fixed inset-0 z-[55]"
            onClick={() => setRoleMenu(null)}
            onWheel={() => setRoleMenu(null)}
          />
          <div
            role="menu"
            style={{
              top: roleMenu.top,
              left: roleMenu.left,
              transform: roleMenu.flip ? 'translateY(-100%)' : undefined,
            }}
            className="fixed z-[60] w-40 bg-white dark:bg-zinc-950 border border-gray-200 dark:border-zinc-800 rounded-2xl shadow-2xl p-1.5 space-y-1"
          >
            {ROLE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                role="menuitem"
                onClick={() => handleRoleChange(roleMenu.userId, roleMenu.role, opt.value)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[11px] font-bold uppercase tracking-wider transition-colors hover:bg-gray-100 dark:hover:bg-zinc-900 ${opt.style} ${
                  roleMenu.role === opt.value ? 'bg-gray-50 dark:bg-zinc-900/60' : ''
                }`}
              >
                {(t.admin.roles as any)[opt.value] || opt.value}
                {roleMenu.role === opt.value && <Check size={14} />}
              </button>
            ))}
          </div>
        </>
      )}

      {/* Security Credentials / Password Reset Modal */}
      {selectedSecurityUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-zinc-950 border border-gray-200 dark:border-zinc-800 w-full max-w-sm rounded-3xl p-6 shadow-2xl relative text-center">
            <button onClick={() => setSelectedSecurityUser(null)} className="absolute top-5 right-5 p-2 text-gray-400 hover:text-gray-900 dark:hover:text-white">
              <X size={20} />
            </button>
            
            <div className="flex justify-center mb-3">
              <div className="p-3 bg-blue-50 dark:bg-blue-950/30 rounded-full text-blue-500">
                <KeyRound size={24} />
              </div>
            </div>
            
            <h3 className="text-lg font-bold uppercase tracking-wider mb-1">Reset Password</h3>
            <p className="text-xs text-zinc-500 mb-6 font-mono">{selectedSecurityUser.email}</p>

            <form onSubmit={handleForcePasswordReset} className="space-y-4 text-left">
              <div>
                <label className="text-[10px] font-bold uppercase text-gray-500 tracking-wider">New Password</label>
                <input
                  type="password"
                  value={adminResetPassword}
                  onChange={(e) => setAdminResetPassword(e.target.value)}
                  placeholder="••••••••"
                  minLength={6}
                  className="w-full bg-gray-50 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-xl p-3 text-sm mt-1 outline-none focus:border-blue-500"
                  required
                />
              </div>
              
              <button
                type="submit"
                disabled={isResetting}
                className="w-full py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold uppercase tracking-widest text-xs transition-colors disabled:opacity-50 mt-2 shadow-lg"
              >
                {isResetting ? "Updating..." : "Force Password Reset"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add User Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-zinc-950 border border-gray-200 dark:border-zinc-800 w-full max-w-md rounded-3xl p-6 shadow-2xl relative">
            <button
              onClick={() => setShowAddModal(false)}
              className="absolute top-5 right-5 p-2 text-gray-400 hover:text-gray-900 dark:hover:text-white"
            >
              <X size={20} />
            </button>
            <h3 className="text-lg font-bold uppercase tracking-wider mb-4 flex items-center gap-2">
              <UserPlus className="text-blue-500" /> {t.admin.provisionNewUser}
            </h3>
            <form onSubmit={handleCreateUser} className="space-y-4">
              <div>
                <label className="text-[10px] font-bold uppercase text-gray-500 tracking-wider">{t.admin.fullName}</label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder={t.admin.fullNamePlaceholder}
                  className="w-full bg-gray-50 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-xl p-3 text-sm mt-1 outline-none focus:border-blue-500"
                  required
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-gray-500 tracking-wider">{t.admin.emailAddress}</label>
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="user@hint-lab.id"
                  className="w-full bg-gray-50 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-xl p-3 text-sm mt-1 outline-none focus:border-blue-500"
                  required
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-gray-500 tracking-wider">{t.admin.tempPassword}</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-gray-50 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-xl p-3 text-sm mt-1 outline-none focus:border-blue-500"
                  required
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-gray-500 tracking-wider">{t.admin.roleAssignment}</label>
                <select
                  value={newRole}
                  onChange={(e: any) => setNewRole(e.target.value)}
                  className="w-full bg-gray-50 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-xl p-3 text-sm mt-1 outline-none focus:border-blue-500 font-bold"
                >
                  <option value="CLIENT">{t.admin.roles.CLIENT}</option>
                  <option value="COACH">{t.admin.roles.COACH}</option>
                  <option value="ADMIN">{t.admin.roles.ADMIN}</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={isCreatingUser}
                className="w-full py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold uppercase tracking-widest text-xs transition-colors disabled:opacity-50 mt-4 shadow-lg"
              >
                {isCreatingUser ? t.admin.provisioning : t.admin.provisionUser}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Footer Section */}
      <footer className="w-full flex flex-col items-center justify-center text-center mt-12 pb-12 transition-colors duration-300 z-10">
        <div className="flex items-center justify-center gap-6 mb-4 flex-wrap bg-white/60 dark:bg-white/10 p-4 rounded-2xl backdrop-blur-sm border border-gray-200 dark:border-white/10 shadow-sm transition-colors duration-300">
          <img src="/logo/UNESA Logo.png" alt={format(t.common.logoAlt, { name: "UNESA" })} className="h-10 md:h-12 w-auto object-contain drop-shadow-sm transition-all duration-300 dark:brightness-110 dark:contrast-125" />
          <img src="/logo/PENS Logo.png" alt={format(t.common.logoAlt, { name: "PENS" })} className="h-10 md:h-12 w-auto object-contain drop-shadow-sm transition-all duration-300 dark:brightness-110 dark:contrast-125" />
          <img src="/logo/RSI Logo.png" alt={format(t.common.logoAlt, { name: "RSI" })} className="h-10 md:h-12 w-auto object-contain drop-shadow-sm transition-all duration-300 dark:brightness-110 dark:contrast-125" />
          <img src="/logo/Dikti Saintek Logo.png" alt={format(t.common.logoAlt, { name: "Dikti Saintek" })} className="h-10 md:h-12 w-auto object-contain drop-shadow-sm transition-all duration-300 dark:brightness-110 dark:contrast-125" />
          <img src="/logo/Hiliriset Logo.png" alt={format(t.common.logoAlt, { name: "Hiliriset" })} className="h-10 md:h-12 w-auto object-contain drop-shadow-sm rounded-md transition-all duration-300 dark:brightness-110 dark:contrast-125" />
        </div>
        <p className="text-[10px] text-gray-500 dark:text-zinc-500 mt-2 max-w-md transition-colors duration-300">
          {t.common.copyright}
        </p>
      </footer>
    </div>
  );
}