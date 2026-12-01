'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { Activity, User, Clock, ShieldAlert, Plus, Users, UserPlus, LogOut, Trash2, ChevronLeft, ChevronRight, Sun, Moon, MessageSquarePlus, Star, X, Loader2, Globe } from 'lucide-react';
import Link from 'next/link';
import { useTheme } from 'next-themes';
import { useLanguage, LanguageProvider } from '@/lib/i18n/LanguageContext';
import { format } from '@/lib/i18n/translations';

import { AuthProvider, useAuth } from '@/lib/auth';

export default function DashboardPageWrap() {
    return (
        <AuthProvider>
            <LanguageProvider>
                <DashboardPage />
            </LanguageProvider>
        </AuthProvider>
    );
}

function DashboardPage() {
    const { user, logout } = useAuth();
    const router = useRouter();
    const [greetingKey, setGreetingKey] = useState<'morning' | 'afternoon' | 'evening'>('morning');
    const [isAuthLoading, setIsAuthLoading] = useState(true);
    const { language, setLanguage, t } = useLanguage();
    const [stats, setStats] = useState({
        totalMenus: 0,
        totalSessions: 0, 
        sessionsToday: 0,
        recentMenus: [] as any[],
        recentRecaps: [] as any[],
        linkedClients: [] as any[]
    });

    const [isAddingClient, setIsAddingClient] = useState(false);
    const [clientIdToAdd, setClientIdToAdd] = useState('');
    const [addClientStatus, setAddClientStatus] = useState('');

    // Feedback Modal States
    const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
    const [ratings, setRatings] = useState({
        overall: 5,
        posture: 5,
        repetitions: 5,
        report: 5
    });
    const [commentary, setCommentary] = useState('');
    const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);
    const [feedbackSuccessMessage, setFeedbackSuccessMessage] = useState('');

    // Pagination states
    const [menuPage, setMenuPage] = useState(0);
    const [recapPage, setRecapPage] = useState(0);
    const ITEMS_PER_PAGE = 5;

    // Theme setup
    const { theme, setTheme } = useTheme();
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
    }, []);

    useEffect(() => {
        if (user) {
            setIsAuthLoading(false);
        } else {
            const timer = setTimeout(() => {
                if (!user) router.replace('/');
            }, 800);
            return () => clearTimeout(timer);
        }
    }, [user, router]);

    const loadData = React.useCallback(async () => {
        if (!user) return;
        
        if (user.role !== 'COACH') {
            window.location.href = '/'; 
            return;
        }

        try {
            const headers = { 'x-user-id': user.id };
            const resRecaps = await fetch('/api/recap', { headers });
            const recaps = await resRecaps.json();
            const resMenus = await fetch('/api/menus', { headers });
            const menus = await resMenus.json();
            const resClients = await fetch(`/api/users?coachId=${user.id}`);
            const clients = await resClients.json();
            
            if (Array.isArray(recaps) && Array.isArray(menus)) {
                const today = new Date().toDateString();
                const todaysRecaps = recaps.filter((r: any) => new Date(r.completedAt).toDateString() === today);
                
                const validClients = Array.isArray(clients) ? clients : [];

                const pendingMenus = menus.filter((m: any) => {
                    if (m.clientId) {
                        const isCompleted = recaps.some((r: any) => r.menuId === m.id && r.userId === m.clientId);
                        return !isCompleted; 
                    } else {
                        if (validClients.length === 0) return true; 
                        const allCompleted = validClients.every((c: any) => 
                            recaps.some((r: any) => r.menuId === m.id && r.userId === c.id)
                        );
                        return !allCompleted;
                    }
                });
                
                setStats({
                    totalMenus: menus.length, 
                    totalSessions: recaps.length,
                    sessionsToday: todaysRecaps.length,
                    recentMenus: pendingMenus.sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
                    recentRecaps: recaps.sort((a: any, b: any) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()),
                    linkedClients: validClients
                });
            }
        } catch (e) {
            console.error("Failed to load dashboard stats", e);
        }
    }, [user]);

    useEffect(() => {
        const hour = new Date().getHours();
        if (hour < 12) setGreetingKey('morning');
        else if (hour < 18) setGreetingKey('afternoon');
        else setGreetingKey('evening');
        
        loadData();
    }, [user, loadData]);

    // Fetch existing feedback if user opens modal
    useEffect(() => {
        if (isFeedbackOpen && user) {
            fetch(`/api/feedback?userId=${user.id}`)
                .then(res => res.json())
                .then(resData => {
                    if (resData.success && resData.data && resData.data.commentary) {
                        try {
                            const parsed = JSON.parse(resData.data.commentary);
                            if (parsed.ratingsBreakdown) {
                                setRatings(parsed.ratingsBreakdown);
                            }
                            if (parsed.textCommentary) {
                                setCommentary(parsed.textCommentary);
                            }
                        } catch (err) {
                            setCommentary(resData.data.commentary);
                        }
                    }
                })
                .catch(err => console.error("Failed to load user feedback", err));
        }
    }, [isFeedbackOpen, user]);

    const handleAddClient = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!user || !clientIdToAdd) return;
        setAddClientStatus(t.coach.linking);

        try {
            const res = await fetch('/api/coach/link-client', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ coachId: user.id, clientId: clientIdToAdd })
            });
            const data = await res.json();
            if (res.ok) {
                setAddClientStatus(t.coach.clientLinked);
                setClientIdToAdd('');
                setIsAddingClient(false);
                await loadData();
            } else {
                setAddClientStatus(data.error || t.coach.failedToLink);
            }
        } catch (e) {
            setAddClientStatus(t.coach.errorLinking);
        }
    };

    const handleUnlinkClient = async (clientId: string) => {
        if (!confirm(t.coach.confirmUnbind)) return;

        try {
            const res = await fetch('/api/coach/unlink-client', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ coachId: user?.id, clientId })
            });

            const data = await res.json();
            if (res.ok) {
                await loadData(); 
            } else {
                alert(data.error || t.coach.failedUnlink);
            }
        } catch (e) {
            console.error("Failed to unlink client", e);
            alert(t.coach.networkUnlinkError);
        }
    };

    const handleFeedbackSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!user) return;
        setIsSubmittingFeedback(true);
        setFeedbackSuccessMessage('');

        try {
            const res = await fetch('/api/feedback', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    userId: user.id,
                    ratings,
                    commentary
                })
            });
            const data = await res.json();
            if (res.ok && data.success) {
                setFeedbackSuccessMessage(t.feedback.success);
                setTimeout(() => {
                    setIsFeedbackOpen(false);
                    setFeedbackSuccessMessage('');
                }, 1500);
            } else {
                alert(data.error || t.feedback.failed);
            }
        } catch (err) {
            console.error('Error submitting feedback:', err);
            alert(t.feedback.errorOccurred);
        } finally {
            setIsSubmittingFeedback(false);
        }
    };

    const handleLogout = () => {
        logout();
        router.replace('/');
    };

    const container = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.1 } } };
    const item = { hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0 } };
    
    const handleDeleteMenu = async (id: string) => {
        if (!window.confirm(t.coach.confirmDeleteProgram)) return;
        try {
            await fetch(`/api/menus?id=${id}`, { method: 'DELETE' });
            await loadData();
            if (menuPage > 0 && (stats.recentMenus.length - 1) <= menuPage * ITEMS_PER_PAGE) {
                setMenuPage(Math.max(0, menuPage - 1));
            }
        } catch (e) {
            console.error('Failed to delete menu', e);
        }
    };

    const handleDeleteRecap = async (id: string) => {
        if (!window.confirm(t.coach.confirmDeleteReport)) return;
        try {
            await fetch(`/api/recap?id=${id}`, { method: 'DELETE' });
            await loadData();
            if (recapPage > 0 && (stats.recentRecaps.length - 1) <= recapPage * ITEMS_PER_PAGE) {
                setRecapPage(Math.max(0, recapPage - 1));
            }
        } catch (e) {
            console.error('Failed to delete recap', e);
        }
    };

    if (isAuthLoading || !user) {
        return (
            <div className="min-h-screen bg-white dark:bg-black flex flex-col items-center justify-center">
                <div className="w-10 h-10 border-4 border-gray-300 dark:border-zinc-800 border-t-blue-500 rounded-full animate-spin mb-4"></div>
                <div className="text-gray-500 dark:text-zinc-500 text-xs font-bold uppercase tracking-widest animate-pulse">{t.common.authenticating}</div>
            </div>
        );
    }

    const currentMenus = stats.recentMenus.slice(menuPage * ITEMS_PER_PAGE, (menuPage + 1) * ITEMS_PER_PAGE);
    const currentRecaps = stats.recentRecaps.slice(recapPage * ITEMS_PER_PAGE, (recapPage + 1) * ITEMS_PER_PAGE);

    return (
        <div className="min-h-screen bg-white dark:bg-black text-gray-900 dark:text-white p-10 font-sans selection:bg-blue-500/30 flex flex-col justify-between relative overflow-x-hidden transition-colors duration-300">
            <div className="absolute inset-0 z-0 pointer-events-none opacity-20" style={{ backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(37, 99, 235, 0.08) 10px, rgba(37, 99, 235, 0.08) 20px)' }} />
            
            {/* Top Toolbar Actions */}
            <div className="absolute top-8 left-8 z-50 flex items-center gap-2">
                <button 
                    onClick={handleLogout} 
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

            <div className="relative z-10 max-w-7xl mx-auto pl-16 w-full flex-1">
                <header className="mb-16 border-b border-gray-200 dark:border-zinc-800 pb-8 flex flex-col md:flex-row justify-between items-end gap-6">
                    <div>
                        <h1 className="text-5xl font-light tracking-tight text-gray-900 dark:text-white mb-2">
                            {t.coach.greeting[greetingKey]}, <span className="font-bold text-blue-500">{user?.name || t.coach.defaultName}</span>.
                        </h1>
                        <p className="text-gray-500 dark:text-zinc-400 text-sm tracking-wide mt-2 flex items-center gap-3">
                            <span className="w-2 h-2 rounded-full bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.5)]"></span>
                            {t.coach.systemActive}
                        </p>
                    </div>
                    <div className="flex items-center gap-4">
                        <button
                            onClick={() => setIsFeedbackOpen(true)}
                            className="flex items-center gap-2 px-4 py-3 bg-blue-50 dark:bg-blue-900/20 hover:bg-blue-100 dark:hover:bg-blue-900/40 text-blue-600 dark:text-blue-400 rounded-full transition-colors border border-blue-200 dark:border-blue-900/30 shadow-sm text-xs font-bold tracking-wide uppercase"
                            title={t.feedback.title}
                        >
                            <MessageSquarePlus className="w-4 h-4" /> {t.feedback.title}
                        </button>
                        <Link href="/coach/menu/new" className="bg-blue-600 hover:bg-blue-500 text-white px-8 py-3 rounded-full font-bold transition-all hover:scale-105 shadow-[0_0_20px_-5px_rgba(37,99,235,0.5)] flex items-center gap-2 text-sm tracking-wide">
                                <Plus className="w-4 h-4" /> {t.coach.newProgram}
                        </Link>
                    </div>
                </header>

                <motion.div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" variants={container} initial="hidden" animate="show">
                    <StatsCard title={t.coach.stats.totalMenus} value={stats.totalMenus.toString()} icon={<Activity className="text-blue-500/20" />} variant={item} />
                    <StatsCard title={t.coach.stats.totalSessions} value={stats.totalSessions.toString()} icon={<User className="text-purple-500/20" />} variant={item} />
                    <StatsCard title={t.coach.stats.sessionsToday} value={stats.sessionsToday.toString()} icon={<ShieldAlert className="text-green-500/20" />} variant={item} />
                </motion.div>

                <motion.div className="mt-12 bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm border border-gray-200 dark:border-zinc-800 rounded-xl p-6 shadow-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }}>
                    <h2 className="text-xl font-bold mb-4 text-gray-900 dark:text-white">{t.coach.liveFeed}</h2>
                    <div className="space-y-4">
                        <div className="flex items-center gap-4 text-sm text-gray-500 dark:text-zinc-500">
                            <span className="w-16">{t.coach.now}</span>
                            <span className="text-gray-700 dark:text-zinc-300">{t.coach.monitoringActive}</span>
                        </div>
                    </div>
                </motion.div>

                <motion.div className="mt-6 bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm border border-gray-200 dark:border-zinc-800 rounded-xl p-6 shadow-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.55 }}>
                    <div className="flex justify-between items-center mb-4">
                        <h2 className="text-xl font-bold text-gray-900 dark:text-white">{t.coach.myClients}</h2>
                        <button onClick={() => setIsAddingClient(!isAddingClient)} className="text-blue-500 dark:text-blue-400 hover:text-blue-600 dark:hover:text-blue-300 text-sm font-bold flex items-center gap-1 bg-blue-50 dark:bg-blue-900/20 px-3 py-1 rounded-full transition-colors border border-blue-200 dark:border-blue-900/30">
                            <UserPlus className="w-4 h-4" /> {t.coach.addClient}
                        </button>
                    </div>

                    {isAddingClient && (
                        <form onSubmit={handleAddClient} className="mb-6 bg-gray-50 dark:bg-zinc-900/50 p-4 rounded-xl border border-gray-200 dark:border-zinc-800 animate-in fade-in slide-in-from-top-2 flex items-center gap-4">
                            <input type="text" placeholder={t.coach.enterClientId} value={clientIdToAdd} onChange={(e) => setClientIdToAdd(e.target.value)} className="bg-white dark:bg-zinc-950 border border-gray-300 dark:border-zinc-800 rounded-lg px-4 py-2 text-sm w-48 font-mono text-gray-900 dark:text-white focus:border-blue-500/50 outline-none" />
                            <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-bold hover:bg-blue-500">{t.common.link}</button>
                            {addClientStatus && <span className="text-xs font-bold text-blue-500 dark:text-blue-400">{addClientStatus}</span>}
                        </form>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {stats.linkedClients.map((client: any) => (
                            <div key={client.id} className="p-4 rounded-xl border border-gray-200 dark:border-zinc-800/80 bg-gray-50 dark:bg-zinc-900/50 flex items-center gap-4">
                                <div className="w-10 h-10 rounded-full bg-blue-900/30 flex items-center justify-center text-blue-500 dark:text-blue-400 font-bold border border-blue-900/50">
                                    {client.name.charAt(0)}
                                </div>
                                <div>
                                    <div className="font-bold text-gray-900 dark:text-white">{client.name}</div>
                                    <div className="text-xs text-gray-500 dark:text-zinc-500">{t.client.id}: {client.id}</div>
                                </div>
                                <button 
                                    onClick={() => handleUnlinkClient(client.id)}
                                    className="text-xs font-bold px-3 py-1.5 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-500 dark:text-red-400 hover:bg-red-500 hover:text-white transition-colors border border-red-200 dark:border-red-900/30 ml-auto"
                                >
                                    {t.coach.unbind}
                                </button>
                            </div>
                        ))}
                        {stats.linkedClients.length === 0 && <div className="col-span-3 text-center py-8 text-gray-500 dark:text-zinc-500 italic">{t.coach.noClients}</div>}
                    </div>
                </motion.div>

                <motion.div className="mt-6 bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm border border-gray-200 dark:border-zinc-800 rounded-xl p-6 shadow-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }}>
                    <div className="flex justify-between items-center mb-4">
                        <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-3">
                            {t.coach.activePending}
                            {stats.recentMenus.length > ITEMS_PER_PAGE && (
                                <span className="text-xs font-normal text-gray-500 dark:text-zinc-500 bg-gray-100 dark:bg-zinc-900 px-2 py-0.5 rounded-full border border-gray-200 dark:border-zinc-800">
                                    {stats.recentMenus.length} {t.common.total}
                                </span>
                            )}
                        </h2>
                        {stats.recentMenus.length > ITEMS_PER_PAGE && (
                            <div className="flex items-center gap-2">
                                <button 
                                    onClick={() => setMenuPage(Math.max(0, menuPage - 1))} 
                                    disabled={menuPage === 0}
                                    className="p-1.5 bg-gray-100 dark:bg-zinc-900 hover:bg-gray-200 dark:hover:bg-zinc-800 text-gray-600 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white rounded-lg transition-colors border border-gray-200 dark:border-zinc-800 disabled:opacity-30 disabled:cursor-not-allowed"
                                >
                                    <ChevronLeft className="w-4 h-4" />
                                </button>
                                <button 
                                    onClick={() => setMenuPage(menuPage + 1)} 
                                    disabled={(menuPage + 1) * ITEMS_PER_PAGE >= stats.recentMenus.length}
                                    className="p-1.5 bg-gray-100 dark:bg-zinc-900 hover:bg-gray-200 dark:hover:bg-zinc-800 text-gray-600 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white rounded-lg transition-colors border border-gray-200 dark:border-zinc-800 disabled:opacity-30 disabled:cursor-not-allowed"
                                >
                                    <ChevronRight className="w-4 h-4" />
                                </button>
                            </div>
                        )}
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead>
                                <tr className="border-b border-gray-200 dark:border-zinc-800 text-gray-500 dark:text-zinc-500 text-sm uppercase tracking-wider">
                                    <th className="pb-3 font-medium">{t.coach.colProgramName}</th>
                                    <th className="pb-3 font-medium">{t.coach.colClientAccess}</th>
                                    <th className="pb-3 font-medium">{t.coach.colCreatedAt}</th>
                                    <th className="pb-3 font-medium">{t.coach.colExercises}</th>
                                    <th className="pb-3 font-medium">{t.common.action}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200 dark:divide-zinc-800/50">
                                {currentMenus.map((menu: any) => (
                                    <tr key={menu.id} className="group hover:bg-gray-50 dark:hover:bg-zinc-900/50 transition-colors">
                                        <td className="py-4 font-medium text-gray-800 dark:text-zinc-200">{menu.name || format(t.coach.programNumber, { id: menu.id.substring(0,6).toUpperCase() })}</td>
                                        <td className="py-4 text-gray-600 dark:text-zinc-400 font-medium">
                                            {menu.clientId ? (
                                                <span className="bg-blue-50 dark:bg-blue-900/20 text-blue-500 dark:text-blue-400 px-2 py-1 rounded-md text-xs border border-blue-200 dark:border-blue-900/30">
                                                    {format(t.coach.clientBadge, { id: menu.clientId.substring(0, 6).toUpperCase() })}
                                                </span>
                                            ) : (
                                                <span className="bg-purple-50 dark:bg-purple-900/20 text-purple-500 dark:text-purple-400 px-2 py-1 rounded-md text-xs border border-purple-200 dark:border-purple-900/30">
                                                    {t.coach.availableToAll}
                                                </span>
                                            )}
                                        </td>
                                        <td className="py-4 text-gray-500 dark:text-zinc-500 text-sm">{new Date(menu.createdAt).toLocaleDateString()}</td>
                                        <td className="py-4 text-gray-500 dark:text-zinc-500 text-sm">{format(t.coach.exercisesCount, { count: (() => { if (!menu.exerciseList) return 0; if (Array.isArray(menu.exerciseList)) return menu.exerciseList.length; try { return JSON.parse(menu.exerciseList as string).length; } catch { return 0; } })() })}</td>
                                        <td className="py-4">
                                            <div className="flex items-center gap-3">
                                                <Link href={`/coach/menu/${menu.id}`} className="text-blue-500 dark:text-blue-400 hover:text-blue-600 dark:hover:text-blue-300 text-sm font-bold">
                                                    {t.common.viewDetails}
                                                </Link>
                                                <button
                                                    onClick={() => handleDeleteMenu(menu.id)}
                                                    className="text-gray-400 dark:text-zinc-600 hover:text-red-500 dark:hover:text-red-400 transition-colors p-1 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20"
                                                    title={t.coach.deleteProgram}
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                                {stats.recentMenus.length === 0 && <tr><td colSpan={5} className="py-8 text-center text-gray-500 dark:text-zinc-500 italic">{t.coach.allCompleted}</td></tr>}
                            </tbody>
                        </table>
                    </div>
                </motion.div>

                <motion.div className="mt-6 bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm border border-gray-200 dark:border-zinc-800 rounded-xl p-6 shadow-sm mb-16" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7 }}>
                    <div className="flex justify-between items-center mb-4">
                        <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-3">
                            {t.coach.recentReports}
                            {stats.recentRecaps.length > ITEMS_PER_PAGE && (
                                <span className="text-xs font-normal text-gray-500 dark:text-zinc-500 bg-gray-100 dark:bg-zinc-900 px-2 py-0.5 rounded-full border border-gray-200 dark:border-zinc-800">
                                    {stats.recentRecaps.length} {t.common.total}
                                </span>
                            )}
                        </h2>
                        {stats.recentRecaps.length > ITEMS_PER_PAGE && (
                            <div className="flex items-center gap-2">
                                <button 
                                    onClick={() => setRecapPage(Math.max(0, recapPage - 1))} 
                                    disabled={recapPage === 0}
                                    className="p-1.5 bg-gray-100 dark:bg-zinc-900 hover:bg-gray-200 dark:hover:bg-zinc-800 text-gray-600 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white rounded-lg transition-colors border border-gray-200 dark:border-zinc-800 disabled:opacity-30 disabled:cursor-not-allowed"
                                >
                                    <ChevronLeft className="w-4 h-4" />
                                </button>
                                <button 
                                    onClick={() => setRecapPage(recapPage + 1)} 
                                    disabled={(recapPage + 1) * ITEMS_PER_PAGE >= stats.recentRecaps.length}
                                    className="p-1.5 bg-gray-100 dark:bg-zinc-900 hover:bg-gray-200 dark:hover:bg-zinc-800 text-gray-600 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white rounded-lg transition-colors border border-gray-200 dark:border-zinc-800 disabled:opacity-30 disabled:cursor-not-allowed"
                                >
                                    <ChevronRight className="w-4 h-4" />
                                </button>
                            </div>
                        )}
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead>
                                <tr className="border-b border-gray-200 dark:border-zinc-800 text-gray-500 dark:text-zinc-500 text-sm uppercase tracking-wider">
                                    <th className="pb-3 font-medium">{t.common.date}</th>
                                    <th className="pb-3 font-medium">{t.common.client}</th>
                                    <th className="pb-3 font-medium">{t.common.program}</th>
                                    <th className="pb-3 font-medium">{t.common.status}</th>
                                    <th className="pb-3 font-medium">{t.common.action}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200 dark:divide-zinc-800/50">
                                {currentRecaps.map((recap: any) => (
                                    <tr key={recap.id} className="group hover:bg-gray-50 dark:hover:bg-zinc-900/50 transition-colors">
                                        <td className="py-4 text-gray-500 dark:text-zinc-500 text-sm">{new Date(recap.completedAt).toLocaleString()}</td>
                                        <td className="py-4 font-medium text-gray-900 dark:text-white">
                                            <div className="flex items-center gap-2">
                                                <div className="w-6 h-6 rounded-full bg-blue-900/30 flex items-center justify-center text-blue-500 dark:text-blue-400 text-xs font-bold border border-blue-900/50">
                                                    {recap.user?.name ? recap.user.name[0] : '?'}
                                                </div>
                                                {recap.user?.name || t.coach.unknownClient}
                                            </div>
                                        </td>
                                        <td className="py-4 text-gray-600 dark:text-zinc-400 text-sm">{format(t.coach.programNumber, { id: recap.menuId ? recap.menuId.substring(0,6).toUpperCase() : t.common.custom })}</td>
                                        <td className="py-4">
                                            <span className="bg-green-50 dark:bg-green-900/20 text-green-500 dark:text-green-400 px-3 py-1 rounded-full text-xs font-bold border border-green-200 dark:border-green-900/30">{t.common.completed}</span>
                                        </td>
                                        <td className="py-4">
                                            <div className="flex items-center gap-3">
                                                <Link href={`/coach/recap/${recap.id}`} className="text-blue-500 dark:text-blue-400 hover:text-blue-600 dark:hover:text-blue-300 text-sm font-bold">
                                                    {t.common.viewReport}
                                                </Link>
                                                <button
                                                    onClick={() => handleDeleteRecap(recap.id)}
                                                    className="text-gray-400 dark:text-zinc-600 hover:text-red-500 dark:hover:text-red-400 transition-colors p-1 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20"
                                                    title={t.coach.deleteReport}
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                                {stats.recentRecaps.length === 0 && <tr><td colSpan={5} className="py-8 text-center text-gray-500 dark:text-zinc-500 italic">{t.coach.noActivity}</td></tr>}
                            </tbody>
                        </table>
                    </div>
                </motion.div>
            </div>

            {/* System Feedback Modal Dialog */}
            <AnimatePresence>
                {isFeedbackOpen && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                        <motion.div 
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="bg-white dark:bg-zinc-950 border border-gray-200 dark:border-zinc-800 rounded-3xl p-6 md:p-8 max-w-lg w-full shadow-2xl relative overflow-hidden"
                        >
                            <div className="flex items-center justify-between pb-4 mb-6 border-b border-gray-200 dark:border-zinc-800">
                                <div>
                                    <h3 className="text-xl font-bold text-gray-900 dark:text-white">{t.feedback.title}</h3>
                                    <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5">{t.feedback.subtitleHub}</p>
                                </div>
                                <button 
                                    onClick={() => setIsFeedbackOpen(false)}
                                    className="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-zinc-900 text-gray-500 dark:text-zinc-400 transition-colors"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            <form onSubmit={handleFeedbackSubmit} className="space-y-6">
                                <RatingRow 
                                    label={t.feedback.overall} 
                                    value={ratings.overall} 
                                    onChange={(val) => setRatings(prev => ({ ...prev, overall: val }))} 
                                />

                                <RatingRow 
                                    label={t.feedback.posture} 
                                    value={ratings.posture} 
                                    onChange={(val) => setRatings(prev => ({ ...prev, posture: val }))} 
                                />

                                <RatingRow 
                                    label={t.feedback.repetitions} 
                                    value={ratings.repetitions} 
                                    onChange={(val) => setRatings(prev => ({ ...prev, repetitions: val }))} 
                                />

                                <RatingRow 
                                    label={t.feedback.report} 
                                    value={ratings.report} 
                                    onChange={(val) => setRatings(prev => ({ ...prev, report: val }))} 
                                />

                                <div className="space-y-2">
                                    <label className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-zinc-300">{t.feedback.comment}</label>
                                    <textarea 
                                        rows={3}
                                        value={commentary}
                                        onChange={(e) => setCommentary(e.target.value)}
                                        placeholder={t.feedback.commentPlaceholder}
                                        className="w-full bg-gray-50 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-2xl p-3 text-sm text-gray-900 dark:text-white outline-none focus:border-blue-500/50 transition-colors resize-none font-mono"
                                    />
                                </div>

                                {feedbackSuccessMessage && (
                                    <div className="p-3 bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-900/50 text-green-600 dark:text-green-400 text-xs font-bold rounded-xl text-center">
                                        {feedbackSuccessMessage}
                                    </div>
                                )}

                                <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-200 dark:border-zinc-800">
                                    <button 
                                        type="button" 
                                        onClick={() => setIsFeedbackOpen(false)}
                                        className="px-5 py-2.5 rounded-xl border border-gray-200 dark:border-zinc-700 text-sm font-bold text-gray-700 dark:text-zinc-300 hover:bg-gray-100 dark:hover:bg-zinc-900 transition-colors"
                                    >
                                        {t.common.cancel}
                                    </button>
                                    <button 
                                        type="submit" 
                                        disabled={isSubmittingFeedback}
                                        className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold shadow-lg transition-all flex items-center gap-2 disabled:opacity-50"
                                    >
                                        {isSubmittingFeedback && <Loader2 className="w-4 h-4 animate-spin" />}
                                        {t.feedback.submit}
                                    </button>
                                </div>
                            </form>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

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

function RatingRow({ label, value, onChange }: { label: string; value: number; onChange: (val: number) => void }) {
    const [hoverVal, setHoverVal] = useState(0);

    return (
        <div className="space-y-1.5">
            <div className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-zinc-300">{label}:</div>
            <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => {
                    const active = (hoverVal || value) >= star;
                    return (
                        <button
                            type="button"
                            key={star}
                            onClick={() => onChange(star)}
                            onMouseEnter={() => setHoverVal(star)}
                            onMouseLeave={() => setHoverVal(0)}
                            className="p-1 focus:outline-none transition-transform hover:scale-110"
                        >
                            <Star 
                                className={`w-6 h-6 transition-colors ${
                                    active 
                                        ? 'text-amber-400 fill-amber-400 drop-shadow-[0_0_6px_rgba(251,191,36,0.5)]' 
                                        : 'text-gray-300 dark:text-zinc-700'
                                }`} 
                            />
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

function StatsCard({ title, value, icon, variant }: any) {
    return (
        <motion.div variants={variant} className="p-8 rounded-3xl bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm border border-gray-200 dark:border-zinc-800 hover:border-blue-500/50 transition-all group relative overflow-hidden shadow-sm hover:shadow-md">
            <div className="absolute top-0 right-0 p-8 opacity-50 group-hover:opacity-100 group-hover:scale-110 transition-all duration-500 grayscale group-hover:grayscale-0">{icon}</div>
            <div className="relative z-10">
                <h3 className="text-gray-500 dark:text-zinc-400 text-xs font-bold uppercase tracking-[0.2em] mb-3">{title}</h3>
                <div className="text-5xl font-light text-gray-900 dark:text-white tracking-tighter">{value}</div>
            </div>
        </motion.div>
    );
}