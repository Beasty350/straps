'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Calendar, Dumbbell, Clock, Repeat, Sun, Moon, Globe } from 'lucide-react';
import Link from 'next/link';
import { useTheme } from 'next-themes';
import { useLanguage, LanguageProvider } from '@/lib/i18n/LanguageContext';
import { format } from '@/lib/i18n/translations';

export default function MenuDetailPageWrap() {
    return (
        <LanguageProvider>
            <MenuDetailPage />
        </LanguageProvider>
    );
}

function MenuDetailPage() {
    const params = useParams();
    const router = useRouter();
    const [menu, setMenu] = useState<any>(null);
    const [isLoading, setIsLoading] = useState(true);
    const { language, setLanguage, t } = useLanguage();

    // Theme setup
    const { theme, setTheme } = useTheme();
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
    }, []);

    useEffect(() => {
        if (!params.id) return;

        async function fetchMenu() {
            try {
                const res = await fetch(`/api/menus/${params.id}`);
                if (!res.ok) throw new Error('Failed to fetch');
                const data = await res.json();
                
                // ✅ FIXED: Look for exerciseList instead of exercises
                if (typeof data.exerciseList === 'string') {
                    data.exerciseList = JSON.parse(data.exerciseList);
                }
                setMenu(data);
            } catch (err) {
                console.error(err);
            } finally {
                setIsLoading(false);
            }
        }

        fetchMenu();
    }, [params.id]);

    // Convert any name variant to the canonical exercise key used by translations
    const normalizeExerciseKey = (input: string): string => {
        if (!input) return '';
        const clean = input.toLowerCase().trim().replace(/[\s-]+/g, '_');
        if (clean.includes('side_lunges') || clean.includes('side_lunge') || clean.includes('cossack')) return 'side_lunges';
        if (clean.includes('push_clean') || clean.includes('clean_jerk') || (clean.includes('clean') && clean.includes('jerk'))) return 'dumbbell_push_clean_jerk';
        if (clean.includes('push_jerk') || clean.includes('jerk')) return 'dumbbell_push_jerk';
        if (clean.includes('front_raise')) return 'front_raise';
        if (clean.includes('sumo_deadlift')) return 'sumo_deadlift';
        if (clean.includes('sumo_squat')) return 'sumo_squat';
        if (clean.includes('bicep')) return 'bicep_curl';
        if (clean.includes('hammer')) return 'hammer_curl';
        if (clean.includes('overhead') || clean.includes('shoulder_press')) return 'overhead_press';
        if (clean.includes('lateral')) return 'lateral_raises';
        if (clean.includes('up_right') || clean.includes('upright')) return 'up_right';
        if (clean.includes('high_pull')) return 'high_pull';
        if (clean.includes('thruster')) return 'dumbbell_thruster';
        if (clean.includes('deadlift')) return 'deadlift';
        if (clean.includes('lunge')) return 'lunges';
        if (clean.includes('squat')) return 'squat';
        return clean;
    };

    const getExerciseDisplayName = (name: string) => {
        const key = normalizeExerciseKey(name);
        return (t.exerciseNames as any)[key] || name;
    };

    if (isLoading) {
        return (
            <div className="min-h-screen bg-white dark:bg-black flex items-center justify-center">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
            </div>
        );
    }

    if (!menu) {
        return (
            <div className="min-h-screen bg-white dark:bg-black flex flex-col items-center justify-center text-gray-500 dark:text-zinc-500">
                <p className="mb-4">{t.menuDetail.notFound}</p>
                <Link href="/coach/dashboard" className="text-blue-500 hover:underline">{t.common.returnToDashboard}</Link>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-white dark:bg-black text-gray-900 dark:text-white p-8 font-sans selection:bg-blue-500/30 flex flex-col justify-between relative overflow-x-hidden transition-colors duration-300">
            <div className="absolute inset-0 z-0 pointer-events-none opacity-20" style={{ backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(37, 99, 235, 0.08) 10px, rgba(37, 99, 235, 0.08) 20px)' }} />
            
            <div className="relative z-10 max-w-4xl mx-auto w-full flex-1">
                <header className="mb-10">
                    <Link href="/coach/dashboard" className="inline-flex items-center gap-2 text-gray-500 dark:text-zinc-500 hover:text-gray-900 dark:hover:text-white transition-colors mb-6 group text-sm uppercase tracking-widest font-bold">
                        <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
                        {t.common.backToDashboard}
                    </Link>
                    
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div>
                            {/* ✅ FIXED: Generate Title dynamically since 'name' is gone */}
                            <h1 className="text-4xl font-light text-gray-900 dark:text-white tracking-tight mb-2">
                            {menu.name || format(t.coach.programNumber, { id: menu.id.substring(0,6).toUpperCase() })}
                            </h1>
                            <div className="flex items-center gap-4 text-sm text-gray-500 dark:text-zinc-500 font-medium">
                                {/* ✅ FIXED: changed created_at to createdAt */}
                                <span className="flex items-center gap-1"><Calendar className="w-4 h-4" />{new Date(menu.createdAt).toLocaleDateString()}</span>
                                {/* ✅ FIXED: changed exercises.length to exerciseList.length */}
                                <span className="flex items-center gap-1"><Dumbbell className="w-4 h-4 text-blue-500" />{format(t.menuDetail.exercisesCount, { count: menu.exerciseList?.length || 0 })}</span>
                            </div>
                        </div>
                        <div className="flex items-center gap-3">
                            <button onClick={() => window.print()} className="px-6 py-2 bg-gray-100 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 text-gray-600 dark:text-zinc-300 rounded-xl hover:bg-gray-200 dark:hover:bg-zinc-800 text-sm font-bold shadow-sm transition-all uppercase tracking-widest">
                                {t.menuDetail.printProgram}
                            </button>
                            <button
                                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                                className="p-2 bg-gray-100 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 text-gray-600 dark:text-zinc-300 rounded-xl hover:bg-gray-200 dark:hover:bg-zinc-800 transition-colors"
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
                    </div>
                </header>

                <main className="max-w-4xl mx-auto">
                    <div className="bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm rounded-2xl shadow-xl border border-gray-200 dark:border-zinc-800 overflow-hidden">
                        <div className="p-6 border-b border-gray-200 dark:border-zinc-800 bg-gray-50 dark:bg-zinc-900/50 flex justify-between items-center">
                            <h2 className="font-bold text-gray-500 dark:text-zinc-400 uppercase text-xs tracking-widest">{t.menuDetail.exerciseSchedule}</h2>
                            <span className="bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400 border border-green-200 dark:border-green-900/50 px-3 py-1 rounded-full text-xs font-bold tracking-widest uppercase">{t.common.active}</span>
                        </div>
                        
                        <div className="divide-y divide-gray-200 dark:divide-zinc-800/50">
                            {/* ✅ FIXED: Mapping over exerciseList instead of exercises */}
                            {menu.exerciseList?.map((ex: any, idx: number) => (
                                <div key={idx} className="p-6 hover:bg-gray-50 dark:hover:bg-zinc-900/50 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4">
                                    <div className="flex items-start gap-4">
                                        <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 border border-blue-300 dark:border-blue-900/50 flex items-center justify-center font-bold text-lg shrink-0">{idx + 1}</div>
                                        <div>
                                            <h3 className="text-lg font-bold text-gray-900 dark:text-white">{getExerciseDisplayName(ex.name)}</h3>
                                            <p className="text-sm text-gray-500 dark:text-zinc-500 mt-1 uppercase tracking-wider text-[10px] font-bold">{t.menuDetail.targetMuscles}</p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-8 text-sm">
                                        <div className="flex flex-col items-center"><span className="text-gray-500 dark:text-zinc-500 text-[10px] uppercase tracking-wider font-bold mb-1">{t.common.sets}</span><span className="text-xl font-light text-gray-700 dark:text-zinc-300">{ex.sets || ex.total_sets || 1}</span></div>
                                        <div className="flex flex-col items-center"><span className="text-gray-500 dark:text-zinc-500 text-[10px] uppercase tracking-wider font-bold mb-1">{t.common.reps}</span><span className="text-xl font-light text-gray-700 dark:text-zinc-300">{ex.reps}</span></div>
                                        <div className="flex flex-col items-center"><span className="text-gray-500 dark:text-zinc-500 text-[10px] uppercase tracking-wider font-bold mb-1">{t.common.load}</span><span className="text-xl font-light text-gray-700 dark:text-zinc-300">{ex.weight}{t.common.kg.toLowerCase()}</span></div>
                                        <div className="flex flex-col items-center w-20"><span className="text-gray-500 dark:text-zinc-500 text-[10px] uppercase tracking-wider font-bold mb-1 flex items-center gap-1"><Clock className="w-3 h-3"/> {t.common.rest}</span><span className="text-xl font-light text-blue-500 dark:text-blue-400">{ex.rest_time_seconds || ex.rest || 0}s</span></div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </main>
            </div>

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