'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Plus, Trash2, ArrowLeft, Copy, ChevronDown, Sun, Moon, Globe } from 'lucide-react';
import Link from 'next/link';
import { useAuth, AuthProvider } from '@/lib/auth';
import { useTheme } from 'next-themes';
import { useLanguage, LanguageProvider } from '@/lib/i18n/LanguageContext';
import { format } from '@/lib/i18n/translations';

interface ExerciseItem {
    id: string;
    name: string;
    categoryFilter: 'all' | 'upper_body' | 'lower_body' | 'full_body';
    reps: number;
    weight: number;
    rest_time_seconds: number;
}

interface RoundData {
    id: string;
    exercises: ExerciseItem[];
}

const EXERCISE_OPTIONS_ALL = [
    // Upper body
    { value: "Bicep Curl", category: "upper_body" },
    { value: "Hammer Curl", category: "upper_body" },
    { value: "Overhead Press", category: "upper_body" },
    { value: "Lateral Raises", category: "upper_body" },
    { value: "Front Raise", category: "upper_body" },
    { value: "Up Right", category: "upper_body" },
    { value: "High Pull", category: "upper_body" },
    // Lower body
    { value: "Squat", category: "lower_body" },
    { value: "Sumo Squat", category: "lower_body" },
    { value: "Lunges", category: "lower_body" },
    { value: "Side Lunges", category: "lower_body" },
    // Full body
    { value: "Deadlift", category: "full_body" },
    { value: "Sumo Deadlift", category: "full_body" },
    { value: "Dumbbell Thruster", category: "full_body" },
    { value: "Dumbbell Push Clean and Jerk", category: "full_body" },
    { value: "Dumbbell Push Jerk", category: "full_body" }
];

// Convert label / snake_case to a canonical translation key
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

export default function CreateMenuPageWrap() {
    return (
        <AuthProvider>
            <LanguageProvider>
                <CreateMenuPage />
            </LanguageProvider>
        </AuthProvider>
    );
}

function CreateMenuPage() {
    const router = useRouter();
    const { user } = useAuth();
    const { language, setLanguage, t } = useLanguage();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [menuName, setMenuName] = useState('');
    const [rounds, setRounds] = useState<RoundData[]>([{
        id: 'round-1',
        exercises: [{ id: 'ex-1', name: 'Squat', categoryFilter: 'all', reps: 10, weight: 20, rest_time_seconds: 30 }]
    }]);
    const [clients, setClients] = useState<any[]>([]);
    const [selectedClient, setSelectedClient] = useState('');

    // Theme setup
    const { theme, setTheme } = useTheme();
    const [mounted, setMounted] = useState(false);

    // Localized category filter labels
    const CATEGORY_FILTERS = [
        { id: 'all', label: t.categories.all },
        { id: 'upper_body', label: t.categories.upper },
        { id: 'lower_body', label: t.categories.lower },
        { id: 'full_body', label: t.categories.full }
    ];

    useEffect(() => {
        setMounted(true);
    }, []);

    useEffect(() => {
        if (user) {
            fetch(`/api/users?coachId=${encodeURIComponent(user.id)}`).then(res => res.json()).then(data => { if (Array.isArray(data)) setClients(data); });
        }
    }, [user]);

    const addRound = () => setRounds([...rounds, { id: Math.random().toString(36).substr(2, 9), exercises: [] }]);
    const duplicateRound = (sourceIndex: number) => {
        const source = rounds[sourceIndex];
        const newExercises = source.exercises.map(ex => ({ ...ex, id: Math.random().toString(36).substr(2, 9) }));
        setRounds([...rounds, { id: Math.random().toString(36).substr(2, 9), exercises: newExercises }]);
    };
    const removeRound = (index: number) => setRounds(rounds.filter((_, i) => i !== index));
    const addExerciseToRound = (roundIndex: number) => {
        const newRounds = [...rounds];
        newRounds[roundIndex].exercises.push({
            id: Math.random().toString(36).substr(2, 9),
            name: 'Squat',
            categoryFilter: 'all',
            reps: 10,
            weight: 10,
            rest_time_seconds: 30
        });
        setRounds(newRounds);
    };
    const removeExerciseFromRound = (roundIndex: number, exIndex: number) => {
        const newRounds = [...rounds];
        newRounds[roundIndex].exercises = newRounds[roundIndex].exercises.filter((_, i) => i !== exIndex);
        setRounds(newRounds);
    };
    const updateExercise = (roundIndex: number, exIndex: number, field: keyof ExerciseItem, value: any) => {
        const newRounds = [...rounds];
        newRounds[roundIndex].exercises[exIndex] = { ...newRounds[roundIndex].exercises[exIndex], [field]: value };
        setRounds(newRounds);
    };

    const getFilteredOptions = (filter: string) => {
        if (filter === 'all') return EXERCISE_OPTIONS_ALL;
        return EXERCISE_OPTIONS_ALL.filter(opt => opt.category === filter);
    };

    const getExerciseDisplay = (value: string) => {
        const key = normalizeExerciseKey(value);
        return (t.exerciseNames as any)[key] || value;
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSubmitting(true);
        try {
            const flatList: any[] = [];
            const counts: Record<string, number> = {};
            const totals: Record<string, number> = {};
            rounds.forEach(round => round.exercises.forEach(ex => totals[ex.name] = (totals[ex.name] || 0) + 1));
            rounds.forEach((round, roundIndex) => {
                round.exercises.forEach(ex => {
                    counts[ex.name] = (counts[ex.name] || 0) + 1;
                    flatList.push({ name: ex.name, reps: ex.reps, weight: ex.weight, rest_time_seconds: ex.rest_time_seconds, set_index: counts[ex.name], total_sets: totals[ex.name] });
                });
            });

            const res = await fetch('/api/menus', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-user-id': user?.id || '' },
                body: JSON.stringify({ name: menuName, exerciseList: flatList, clientId: selectedClient })
            });
            if (!res.ok) throw new Error('Failed');
            router.push('/coach/dashboard');
        } catch (error) {
            alert(t.menuNew.createError);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="min-h-screen bg-white dark:bg-black text-gray-900 dark:text-white p-8 font-sans pb-48 relative overflow-x-hidden selection:bg-blue-500/30 transition-colors duration-300">
            <div className="absolute inset-0 z-0 pointer-events-none opacity-20" style={{ backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(37, 99, 235, 0.08) 10px, rgba(37, 99, 235, 0.08) 20px)' }} />

            <div className="relative z-10">
                <header className="max-w-4xl mx-auto mb-10 flex items-center gap-6">
                    <Link href="/coach/dashboard" className="p-3 bg-gray-100 dark:bg-zinc-900 hover:bg-gray-200 dark:hover:bg-zinc-800 rounded-full transition-colors border border-gray-200 dark:border-zinc-800 shadow-sm" aria-label={t.common.back}><ArrowLeft className="w-5 h-5 text-gray-500 dark:text-zinc-400" /></Link>
                    <div><h1 className="text-3xl font-light text-gray-900 dark:text-white tracking-wide">{t.menuNew.titleLight} <span className="font-bold text-blue-500">{t.menuNew.titleBold}</span></h1></div>
                    <button
                        onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                        className="ml-auto p-3 bg-gray-100 dark:bg-zinc-900 hover:bg-gray-200 dark:hover:bg-zinc-800 rounded-full transition-colors border border-gray-200 dark:border-zinc-800 text-gray-600 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white"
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
                </header>

                <form onSubmit={handleSubmit} className="max-w-4xl mx-auto space-y-8">
                    <div className="bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm p-6 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-end">
                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 dark:text-zinc-500 uppercase tracking-widest mb-2">{t.menuNew.programName}</label>
                                <input type="text" placeholder={t.menuNew.programNamePlaceholder} value={menuName} onChange={(e) => setMenuName(e.target.value)} className="w-full text-xl font-bold bg-transparent border-b-2 border-gray-300 dark:border-zinc-800 focus:border-blue-500 outline-none py-3 transition-colors placeholder:text-gray-400 dark:placeholder:text-zinc-700 text-gray-900 dark:text-white" />
                            </div>

                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 dark:text-zinc-500 uppercase tracking-widest mb-2">{t.menuNew.assignToClient}</label>
                                <div className="relative">
                                    <select
                                        value={selectedClient}
                                        onChange={(e) => setSelectedClient(e.target.value)}
                                        className="w-full text-lg bg-blue-500 border border-transparent rounded-lg py-3 px-4 outline-none focus:ring-2 focus:ring-blue-400 transition-colors appearance-none text-black font-bold shadow-md cursor-pointer"
                                    >
                                        <option value="" disabled className="bg-white dark:bg-zinc-900 text-gray-900 dark:text-white font-medium">{t.menuNew.selectClient}</option>
                                        {clients.map(c => <option key={c.id} value={c.id} className="bg-white dark:bg-zinc-900 text-gray-900 dark:text-white font-medium">{c.name}</option>)}
                                    </select>
                                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4">
                                        <ChevronDown className="w-5 h-5 text-black" />
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-6">
                        {rounds.map((round, roundIndex) => (
                            <motion.div key={round.id} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm border border-gray-200 dark:border-zinc-800 rounded-3xl p-6 md:p-8 relative shadow-sm">
                                <div className="flex justify-between items-center mb-6">
                                    <h3 className="text-xl font-black text-gray-500 dark:text-zinc-500 uppercase tracking-tighter flex items-center gap-2"><span className="text-4xl text-gray-900 dark:text-white">#{ (roundIndex + 1).toString().padStart(2, '0') }</span> {t.menuNew.set}</h3>
                                    <div className="flex items-center gap-2">
                                        <button type="button" onClick={() => duplicateRound(roundIndex)} className="p-2 text-gray-500 dark:text-zinc-500 hover:text-blue-500 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-xl transition-all"><Copy className="w-5 h-5" /></button>
                                        <button type="button" onClick={() => removeRound(roundIndex)} disabled={rounds.length === 1} className="p-2 text-gray-500 dark:text-zinc-500 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-xl transition-all disabled:opacity-0"><Trash2 className="w-5 h-5" /></button>
                                    </div>
                                </div>
                                <div className="space-y-3">
                                    {round.exercises.map((ex, exIndex) => {
                                        const filteredOptions = getFilteredOptions(ex.categoryFilter);
                                        return (
                                            <div key={ex.id} className="bg-gray-50 dark:bg-zinc-900 p-4 rounded-xl shadow-sm border border-gray-200 dark:border-zinc-800 flex flex-col md:flex-row gap-4 items-center">
                                                {/* Per‑row category filter buttons */}
                                                <div className="flex flex-wrap gap-1">
                                                    {CATEGORY_FILTERS.map(cat => (
                                                        <button
                                                            key={cat.id}
                                                            type="button"
                                                            onClick={() => updateExercise(roundIndex, exIndex, 'categoryFilter', cat.id)}
                                                            className={`px-2 py-1 text-[10px] font-bold uppercase rounded transition-all ${
                                                                ex.categoryFilter === cat.id
                                                                    ? 'bg-blue-600 text-white'
                                                                    : 'bg-gray-200 dark:bg-zinc-800 text-gray-600 dark:text-zinc-400 hover:bg-gray-300 dark:hover:bg-zinc-700'
                                                            }`}
                                                        >
                                                            {cat.label}
                                                        </button>
                                                    ))}
                                                </div>

                                                <div className="flex-1 w-full">
                                                    <label className="block text-[10px] font-bold text-gray-500 dark:text-zinc-500 uppercase mb-1 md:hidden">{t.common.exercise}</label>
                                                    <div className="relative">
                                                        <select
                                                            value={ex.name}
                                                            onChange={(e) => updateExercise(roundIndex, exIndex, 'name', e.target.value)}
                                                            className="w-full bg-blue-500 border border-transparent rounded-lg py-3 px-4 font-bold text-black focus:outline-none cursor-pointer appearance-none shadow-md"
                                                        >
                                                            {filteredOptions.map(opt => (
                                                                <option key={opt.value} value={opt.value} className="bg-white dark:bg-zinc-900 text-gray-900 dark:text-white font-medium">{getExerciseDisplay(opt.value)}</option>
                                                            ))}
                                                        </select>
                                                        <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4">
                                                            <ChevronDown className="w-4 h-4 text-black" />
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="flex gap-2 w-full md:w-auto">
                                                    <div><label className="block text-[10px] font-bold text-gray-500 dark:text-zinc-500 uppercase mb-1 text-center">{t.common.reps}</label><input type="number" value={isNaN(ex.reps) ? '' : ex.reps} onChange={(e) => updateExercise(roundIndex, exIndex, 'reps', parseInt(e.target.value))} className="w-full md:w-16 bg-white dark:bg-black border border-gray-300 dark:border-zinc-800 rounded-lg px-2 py-2.5 text-center font-mono text-sm focus:border-blue-500 outline-none text-gray-900 dark:text-white" /></div>
                                                    <div><label className="block text-[10px] font-bold text-gray-500 dark:text-zinc-500 uppercase mb-1 text-center">{t.common.kg}</label><input type="number" value={isNaN(ex.weight) ? '' : ex.weight} onChange={(e) => updateExercise(roundIndex, exIndex, 'weight', parseFloat(e.target.value))} className="w-full md:w-16 bg-white dark:bg-black border border-gray-300 dark:border-zinc-800 rounded-lg px-2 py-2.5 text-center font-mono text-sm focus:border-blue-500 outline-none text-gray-900 dark:text-white" /></div>
                                                    <div><label className="block text-[10px] font-bold text-gray-500 dark:text-zinc-500 uppercase mb-1 text-center">{t.common.rest}</label><input type="number" value={isNaN(ex.rest_time_seconds) ? '' : ex.rest_time_seconds} onChange={(e) => updateExercise(roundIndex, exIndex, 'rest_time_seconds', parseFloat(e.target.value))} className="w-full md:w-16 bg-white dark:bg-black border border-gray-300 dark:border-zinc-800 rounded-lg px-2 py-2.5 text-center font-mono text-sm focus:border-blue-500 outline-none text-blue-600 dark:text-blue-400" /></div>
                                                </div>
                                                <button type="button" onClick={() => removeExerciseFromRound(roundIndex, exIndex)} className="p-2 text-gray-400 dark:text-zinc-600 hover:text-red-500 dark:hover:text-red-400 transition-colors mt-4 md:mt-0"><Trash2 className="w-5 h-5 md:w-4 md:h-4" /></button>
                                            </div>
                                        );
                                    })}
                                    <button type="button" onClick={() => addExerciseToRound(roundIndex)} className="w-full py-4 border-2 border-dashed border-gray-300 dark:border-zinc-800 rounded-xl text-gray-500 dark:text-zinc-500 hover:text-blue-500 dark:hover:text-blue-400 hover:border-blue-500/50 hover:bg-blue-50 dark:hover:bg-blue-900/10 transition-all font-bold text-xs uppercase tracking-widest flex items-center justify-center gap-2"><Plus className="w-4 h-4" /> {t.menuNew.addExercise}</button>
                                </div>
                            </motion.div>
                        ))}
                    </div>

                    <div className="flex justify-center py-6">
                        <button type="button" onClick={addRound} className="bg-gray-100 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 hover:bg-gray-200 dark:hover:bg-zinc-800 text-gray-900 dark:text-white px-8 py-3 rounded-full font-bold shadow-sm hover:scale-105 transition-all flex items-center gap-2 tracking-widest text-sm uppercase">
                            <Plus className="w-5 h-5 text-blue-500" /> {t.menuNew.addNewSet}
                        </button>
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

                    <div className="fixed bottom-0 left-0 right-0 p-6 bg-white/80 dark:bg-black/80 backdrop-blur-lg border-t border-gray-200 dark:border-zinc-800 flex justify-center z-50">
                         <button type="submit" disabled={isSubmitting} className="w-full max-w-md bg-blue-600 hover:bg-blue-500 text-white font-black uppercase tracking-widest py-4 rounded-2xl shadow-[0_0_30px_-5px_rgba(37,99,235,0.5)] transform transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-3">
                            {isSubmitting ? t.menuNew.saving : t.menuNew.deploy}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}