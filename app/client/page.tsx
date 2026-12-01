'use client';

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { PlayCircle, Eye, ArrowRight, Activity as ActivityIcon, LogOut, X, UserCheck, UserPlus, Calendar, User, Activity, Sun, Moon, MessageSquarePlus, Star, Loader2, ChevronLeft, ChevronRight, FileText, Globe } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth, AuthProvider } from '@/lib/auth';
import { useTheme } from 'next-themes';
import { useLanguage, LanguageProvider } from '@/lib/i18n/LanguageContext';
import { format } from '@/lib/i18n/translations';

export default function ClientHubWrap() {
    return (
        <AuthProvider>
            <LanguageProvider>
                <ClientHub />
            </LanguageProvider>
        </AuthProvider>
    );
}

function ClientHub() {
    const { user, logout } = useAuth();
    const router = useRouter();
    const [isAuthLoading, setIsAuthLoading] = useState(true);
    const { language, setLanguage, t } = useLanguage();

    // Theme setup
    const { theme, setTheme } = useTheme();
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
    }, []);

    // Coach linking/unlinking states
    const [coachIdInput, setCoachIdInput] = useState('');
    const [isLinking, setIsLinking] = useState(false);
    const [isUnlinking, setIsUnlinking] = useState(false);
    const [linkError, setLinkError] = useState('');

    // Local coach status
    const [isLinked, setIsLinked] = useState(false);
    const [coachName, setCoachName] = useState('');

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

    useEffect(() => {
        if (user) {
            setIsAuthLoading(false);
            const activeCoachId = (user as any).coachId || (user as any).coach_id || (user as any).coach?.id;
            setIsLinked(!!activeCoachId);
            if (activeCoachId) {
                setCoachName((user as any).coach?.name || `ID: ${activeCoachId.substring(0, 8)}...`);
            }
        } else {
            const timer = setTimeout(() => {
                if (!user) router.replace('/');
            }, 800);
            return () => clearTimeout(timer);
        }
    }, [user, router]);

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

    const handleLogout = () => {
        logout();
        router.replace('/');
    };

    const handleLinkCoach = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!user || !coachIdInput) return;
        
        setIsLinking(true);
        setLinkError('');

        try {
            const res = await fetch('/api/coach/link-client', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ coachId: coachIdInput, clientId: user.id })
            });
            const data = await res.json();
            
            if (res.ok) {
                setIsLinked(true);
                setCoachName(`ID: ${coachIdInput.substring(0, 8)}...`);
                setCoachIdInput('');
            } else {
                setLinkError(data.error || t.client.failedLinkCoach);
            }
        } catch (err) {
            setLinkError(t.common.networkError);
        } finally {
            setIsLinking(false);
        }
    };

    const handleUnlinkCoach = async () => {
        if (!user) return;
        if (!confirm(t.client.confirmDisconnect)) return;
        setIsUnlinking(true);

        try {
            const res = await fetch('/api/coach/unlink-client', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ clientId: user.id })
            });

            const data = await res.json();
            if (res.ok) {
                setIsLinked(false);
                setCoachName('');
                alert(t.client.coachDisconnected);
            } else {
                alert(data.error || t.client.failedUnlinkCoach);
            }
        } catch (err) {
            console.error(err);
            alert(t.client.networkUnlinkError);
        } finally {
            setIsUnlinking(false);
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

    if (isAuthLoading || !user) {
        return (
            <div className="min-h-screen bg-white dark:bg-black flex flex-col items-center justify-center">
                <div className="w-10 h-10 border-4 border-gray-300 dark:border-zinc-800 border-t-blue-500 rounded-full animate-spin mb-4"></div>
                <div className="text-gray-500 dark:text-zinc-500 text-xs font-bold uppercase tracking-widest animate-pulse">{t.common.authenticating}</div>
            </div>
        );
    }

    const isConnectedToCoach = isLinked;
    const displayCoachName = coachName || (user.coach?.name || `ID: ${(user as any).coachId?.substring(0, 8)}...`);

    return (
        <div className="min-h-screen bg-white dark:bg-black text-gray-900 dark:text-white p-4 md:p-8 font-sans selection:bg-blue-500/30 flex flex-col items-center justify-between relative overflow-x-hidden transition-colors duration-300">
            
            <div 
                className="fixed inset-0 z-0 pointer-events-none opacity-20" 
                style={{ backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(37, 99, 235, 0.08) 10px, rgba(37, 99, 235, 0.08) 20px)' }}
            />
            
            {/* Top Toolbar */}
            <div className="absolute top-8 left-4 md:left-8 z-50 flex items-center gap-2">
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
                <button
                    onClick={() => setIsFeedbackOpen(true)}
                    className="flex items-center gap-2 px-4 py-3 bg-blue-50 dark:bg-blue-900/20 hover:bg-blue-100 dark:hover:bg-blue-900/40 text-blue-600 dark:text-blue-400 rounded-full transition-colors border border-blue-200 dark:border-blue-900/30 shadow-sm text-xs font-bold tracking-wide uppercase"
                    title={t.client.systemFeedback}
                >
                    <MessageSquarePlus className="w-4 h-4" /> {t.client.systemFeedback}
                </button>
            </div>

            <div className="absolute top-8 right-4 md:right-8 z-50 flex flex-col items-end gap-2">
                {isConnectedToCoach ? (
                    <div className="bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md border border-gray-200 dark:border-blue-900/50 p-3 rounded-2xl shadow-xl flex items-center gap-4 transition-all">
                        <div className="flex items-center gap-3 hidden md:flex">
                            <div className="w-10 h-10 rounded-xl bg-blue-900/30 flex items-center justify-center text-blue-400 font-bold border border-blue-500/30 shadow-inner">
                                <UserCheck className="w-5 h-5" />
                            </div>
                            <div className="text-left pr-2">
                                <p className="text-[9px] text-blue-500 font-bold uppercase tracking-widest mb-0.5">{t.client.connectedCoach}</p>
                                <p className="text-sm font-bold text-gray-900 dark:text-white leading-tight">{displayCoachName}</p>
                            </div>
                        </div>
                        <div className="w-px h-8 bg-gray-200 dark:bg-zinc-800 mx-1 hidden md:block"></div>
                        <button 
                            onClick={handleUnlinkCoach} 
                            disabled={isUnlinking} 
                            className="p-2 hover:bg-gray-100 dark:hover:bg-red-900/20 text-gray-500 dark:text-zinc-500 hover:text-red-500 dark:hover:text-red-400 rounded-xl transition-colors group flex items-center gap-2" 
                            title={t.client.disconnectCoachTitle}
                        >
                            <span className="text-[10px] uppercase font-bold text-gray-500 dark:text-zinc-500 group-hover:text-red-500 dark:group-hover:text-red-400 md:hidden">{t.client.disconnect}</span>
                            {isUnlinking ? <div className="w-4 h-4 border-2 border-gray-300 dark:border-zinc-600 border-t-red-500 rounded-full animate-spin"></div> : <X size={18} className="group-hover:scale-110 transition-transform" />}
                        </button>
                    </div>
                ) : (
                    <form onSubmit={handleLinkCoach} className="bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm border border-gray-200 dark:border-zinc-800 p-4 rounded-2xl shadow-sm flex flex-col gap-3 items-end w-64">
                        <div className="w-full flex items-center gap-2 mb-1">
                            <UserPlus className="w-4 h-4 text-gray-500 dark:text-zinc-500" />
                            <p className="text-[10px] text-gray-600 dark:text-zinc-400 font-bold uppercase tracking-widest">{t.client.noCoach}</p>
                        </div>
                        <div className="flex items-center gap-2 w-full">
                            <input 
                                type="text" 
                                placeholder={t.client.enterCoachId}
                                value={coachIdInput}
                                onChange={(e) => setCoachIdInput(e.target.value)}
                                className="bg-white dark:bg-zinc-900 border border-gray-300 dark:border-zinc-700 rounded-lg px-3 py-2 text-xs text-gray-900 dark:text-white focus:outline-none focus:border-blue-500/80 w-full transition-colors font-mono"
                            />
                            <button 
                                type="submit" 
                                disabled={isLinking || !coachIdInput} 
                                className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg text-xs font-bold transition-all disabled:opacity-50 disabled:hover:bg-blue-600 shrink-0 shadow-[0_0_15px_-3px_rgba(37,99,235,0.4)]"
                            >
                                {isLinking ? '...' : t.common.link}
                            </button>
                        </div>
                        {linkError && <span className="text-[10px] text-red-400 font-medium w-full text-left">{linkError}</span>}
                    </form>
                )}
            </div>

            <div className="max-w-5xl w-full relative z-10 py-24 md:py-16">
                <header className="mb-16 text-center mt-12 md:mt-0">
                    <div className="flex flex-col items-center gap-2 mb-4">
                        <h1 className="text-4xl md:text-5xl font-light tracking-widest text-gray-900 dark:text-zinc-100">
                            {format(t.client.hello, { name: user?.name || t.client.defaultName })}
                        </h1>
                        <div className="flex items-center gap-4 text-sm text-gray-600 dark:text-zinc-400 mt-2 bg-white/80 dark:bg-zinc-900/80 backdrop-blur-sm px-4 py-2 rounded-full border border-gray-200 dark:border-zinc-800">
                            <span>{t.client.id}: <strong className="text-gray-800 dark:text-zinc-200">{user?.id}</strong></span>
                            {isConnectedToCoach && (
                                <>
                                    <span className="w-1 h-1 bg-gray-400 dark:bg-zinc-600 rounded-full"></span>
                                    <span className="flex items-center gap-1">{t.common.status}: <span className="text-green-500 dark:text-green-400 font-bold flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span> {t.client.managed}</span></span>
                                </>
                            )}
                        </div>
                     </div>
                     <p className="text-gray-500 dark:text-zinc-400 text-base md:text-lg">{t.client.focusQuestion}</p>
                </header>

                {/* 2x2 Grid Layout */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <Link href="/client/training" className="group">
                        <motion.div whileHover={{ y: -5 }} className="bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm p-8 md:p-10 rounded-[2rem] border border-gray-200 dark:border-zinc-800 shadow-xl group-hover:border-blue-500/50 transition-all h-full flex flex-col items-start relative overflow-hidden group-hover:shadow-[0_0_30px_-5px_rgba(37,99,235,0.15)]">
                            <div className="absolute top-0 right-0 p-8 opacity-20 group-hover:opacity-40 transition-opacity duration-500"><PlayCircle className="w-32 h-32 text-blue-500" /></div>
                            <div className="w-16 h-16 rounded-2xl bg-blue-900/20 text-blue-500 flex items-center justify-center mb-8 group-hover:scale-110 transition-transform shadow-inner border border-blue-500/20 relative z-10">
                                <PlayCircle className="w-8 h-8" />
                            </div>
                            <h2 className="text-2xl md:text-3xl font-bold text-gray-900 dark:text-white mb-2 relative z-10">{t.client.cards.training.title}</h2>
                            <p className="text-gray-600 dark:text-zinc-400 mb-8 flex-1 relative z-10 text-sm md:text-base">{t.client.cards.training.desc}</p>
                            <div className="flex items-center gap-2 text-blue-500 font-bold uppercase tracking-widest text-sm group-hover:gap-4 transition-all relative z-10">
                                {t.client.cards.training.cta} <ArrowRight className="w-4 h-4" />
                            </div>
                        </motion.div>
                    </Link>

                    <Link href="/client/free" className="group">
                        <motion.div whileHover={{ y: -5 }} className="bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm p-8 md:p-10 rounded-[2rem] border border-gray-200 dark:border-zinc-800 shadow-xl group-hover:border-purple-500/50 transition-all h-full flex flex-col items-start relative overflow-hidden group-hover:shadow-[0_0_30px_-5px_rgba(168,85,247,0.15)]">
                            <div className="absolute top-0 right-0 p-8 opacity-20 group-hover:opacity-40 transition-opacity duration-500"><ActivityIcon className="w-32 h-32 text-purple-500" /></div>
                            <div className="w-16 h-16 rounded-2xl bg-purple-900/20 text-purple-400 flex items-center justify-center mb-8 group-hover:scale-110 transition-transform shadow-inner border border-purple-500/20 relative z-10">
                                <ActivityIcon className="w-8 h-8" />
                            </div>
                            <h2 className="text-2xl md:text-3xl font-bold text-gray-900 dark:text-white mb-2 relative z-10">{t.client.cards.free.title}</h2>
                            <p className="text-gray-600 dark:text-zinc-400 mb-8 flex-1 relative z-10 text-sm md:text-base">{t.client.cards.free.desc}</p>
                            <div className="flex items-center gap-2 text-purple-400 font-bold uppercase tracking-widest text-sm group-hover:gap-4 transition-all relative z-10">
                                {t.client.cards.free.cta} <ArrowRight className="w-4 h-4" />
                            </div>
                        </motion.div>
                    </Link>

                    <Link href="/client/rehab" className="group">
                        <motion.div whileHover={{ y: -5 }} className="bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm p-8 md:p-10 rounded-[2rem] border border-gray-200 dark:border-zinc-800 shadow-xl group-hover:border-yellow-500/50 transition-all h-full flex flex-col items-start relative overflow-hidden group-hover:shadow-[0_0_30px_-5px_rgba(234,179,8,0.15)]">
                            <div className="absolute top-0 right-0 p-8 opacity-20 group-hover:opacity-40 transition-opacity duration-500"><Activity className="w-32 h-32 text-yellow-500" /></div>
                            <div className="w-16 h-16 rounded-2xl bg-yellow-900/20 text-yellow-400 flex items-center justify-center mb-8 group-hover:scale-110 transition-transform shadow-inner border border-yellow-500/20 relative z-10">
                                <Activity className="w-8 h-8" />
                            </div>
                            <h2 className="text-2xl md:text-3xl font-bold text-gray-900 dark:text-white mb-2 relative z-10">{t.client.cards.rehab.title}</h2>
                            <p className="text-gray-600 dark:text-zinc-400 mb-8 flex-1 relative z-10 text-sm md:text-base">{t.client.cards.rehab.desc}</p>
                            <div className="flex items-center gap-2 text-yellow-400 font-bold uppercase tracking-widest text-sm group-hover:gap-4 transition-all relative z-10">
                                {t.client.cards.rehab.cta} <ArrowRight className="w-4 h-4" />
                            </div>
                        </motion.div>
                    </Link>

                    <Link href="/client/monitor" className="group">
                        <motion.div whileHover={{ y: -5 }} className="bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm p-8 md:p-10 rounded-[2rem] border border-gray-200 dark:border-zinc-800 shadow-xl group-hover:border-green-500/50 transition-all h-full flex flex-col items-start relative overflow-hidden group-hover:shadow-[0_0_30px_-5px_rgba(34,197,94,0.15)]">
                            <div className="absolute top-0 right-0 p-8 opacity-20 group-hover:opacity-40 transition-opacity duration-500"><Eye className="w-32 h-32 text-green-500" /></div>
                            <div className="w-16 h-16 rounded-2xl bg-green-900/20 text-green-400 flex items-center justify-center mb-8 group-hover:scale-110 transition-transform shadow-inner border border-green-500/20 relative z-10">
                                <Eye className="w-8 h-8" />
                            </div>
                            <h2 className="text-2xl md:text-3xl font-bold text-gray-900 dark:text-white mb-2 relative z-10">{t.client.cards.monitor.title}</h2>
                            <p className="text-gray-600 dark:text-zinc-400 mb-8 flex-1 relative z-10 text-sm md:text-base">{t.client.cards.monitor.desc}</p>
                            <div className="flex items-center gap-2 text-green-400 font-bold uppercase tracking-widest text-sm group-hover:gap-4 transition-all relative z-10">
                                {t.client.cards.monitor.cta} <ArrowRight className="w-4 h-4" />
                            </div>
                        </motion.div>
                    </Link>
                </div>

                {/* Workout History & Reports Section with Paginated Table Navigation */}
                <div className="mt-16 bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm p-6 md:p-8 rounded-[2rem] border border-gray-200 dark:border-zinc-800 shadow-sm">
                    <ActivityList />
                </div>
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

function ActivityList() {
    const { user } = useAuth();
    const router = useRouter();
    const { t } = useLanguage();
    const [sessions, setSessions] = useState<any[]>([]);
    const [recapPage, setRecapPage] = useState(0);
    const ITEMS_PER_PAGE = 5;

    const loadSessions = React.useCallback(async () => {
        if (!user) return;
        try {
            const res = await fetch('/api/recap', { headers: { 'x-user-id': user.id } });
            const data = await res.json();
            if (Array.isArray(data)) {
                setSessions(data.sort((a: any, b: any) => new Date(b.completedAt || b.created_at).getTime() - new Date(a.completedAt || a.created_at).getTime()));
            }
        } catch (err) {
            console.error("Failed to fetch history", err);
        }
    }, [user]);

    useEffect(() => {
        loadSessions();
    }, [user, loadSessions]);

    const currentRecaps = sessions.slice(recapPage * ITEMS_PER_PAGE, (recapPage + 1) * ITEMS_PER_PAGE);

    return (
        <div>
            <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-3">
                    <ActivityIcon className="w-5 h-5 text-blue-500" />
                    {t.client.history.title}
                    {sessions.length > ITEMS_PER_PAGE && (
                        <span className="text-xs font-normal text-gray-500 dark:text-zinc-500 bg-gray-100 dark:bg-zinc-900 px-2 py-0.5 rounded-full border border-gray-200 dark:border-zinc-800">
                            {format(t.client.history.totalCount, { count: sessions.length })}
                        </span>
                    )}
                </h3>
                {sessions.length > ITEMS_PER_PAGE && (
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
                            disabled={(recapPage + 1) * ITEMS_PER_PAGE >= sessions.length}
                            className="p-1.5 bg-gray-100 dark:bg-zinc-900 hover:bg-gray-200 dark:hover:bg-zinc-800 text-gray-600 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white rounded-lg transition-colors border border-gray-200 dark:border-zinc-800 disabled:opacity-30 disabled:cursor-not-allowed"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </button>
                    </div>
                )}
            </div>

            {sessions.length === 0 ? (
                <div className="text-gray-500 dark:text-zinc-500 italic py-8 text-center">{t.client.history.empty}</div>
            ) : (
                <div className="overflow-x-auto pb-2">
                    <table className="w-full text-left min-w-[600px]">
                        <thead>
                            <tr className="border-b border-gray-200 dark:border-zinc-800 text-gray-500 dark:text-zinc-500 text-sm uppercase tracking-wider">
                                <th className="pb-3 font-medium">{t.common.date}</th>
                                <th className="pb-3 font-medium">{t.common.program}</th>
                                <th className="pb-3 font-medium">{t.common.status}</th>
                                <th className="pb-3 font-medium">{t.common.action}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200 dark:divide-zinc-800/50">
                            {currentRecaps.map((session, i) => (
                                <tr 
                                    key={session.id || i} 
                                    className="group hover:bg-gray-50 dark:hover:bg-zinc-900/50 transition-colors cursor-pointer"
                                    onClick={() => router.push(`/client/recap?id=${session.id}`)}
                                >
                                    <td className="py-4 text-gray-700 dark:text-zinc-300 text-sm">
                                        <div className="flex items-center gap-2">
                                            <Calendar className="w-4 h-4 text-gray-400 dark:text-zinc-600 group-hover:text-blue-500 transition-colors" />
                                            {new Date(session.completedAt || session.created_at || new Date()).toLocaleString()}
                                        </div>
                                    </td>
                                    <td className="py-4 text-gray-600 dark:text-zinc-400 text-sm font-medium">
                                        <div className="flex items-center gap-2">
                                            <FileText className="w-4 h-4 text-gray-400 dark:text-zinc-600 group-hover:text-blue-500 transition-colors" />
                                            {session.menu?.name || format(t.client.history.programNumber, { id: session.menuId ? session.menuId.substring(0,6).toUpperCase() : t.common.custom })}
                                        </div>
                                    </td>
                                    <td className="py-4">
                                        <span className="bg-green-50 dark:bg-green-900/20 text-green-500 dark:text-green-400 px-3 py-1 rounded-full text-xs font-bold border border-green-200 dark:border-green-900/30">
                                            {t.common.completed}
                                        </span>
                                    </td>
                                    <td className="py-4">
                                        <button className="text-blue-500 dark:text-blue-400 hover:text-blue-600 dark:hover:text-blue-300 text-sm font-bold flex items-center gap-1">
                                            {t.common.viewReport} <ArrowRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}