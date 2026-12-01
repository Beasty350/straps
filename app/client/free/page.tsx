'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Trash2, PlayCircle, ArrowLeft, Copy, Sun, Moon, Globe } from 'lucide-react';
import Link from 'next/link';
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
    { value: "bicep_curl", label: "Bicep Curl", category: "upper_body" },
    { value: "hammer_curl", label: "Hammer Curl", category: "upper_body" },
    { value: "overhead_press", label: "Overhead Press", category: "upper_body" },
    { value: "lateral_raises", label: "Lateral Raises", category: "upper_body" },
    { value: "front_raise", label: "Front Raise", category: "upper_body" },
    { value: "up_right", label: "Up Right", category: "upper_body" },
    { value: "high_pull", label: "High Pull", category: "upper_body" },
    { value: "squat", label: "Squat", category: "lower_body" },
    { value: "sumo_squat", label: "Sumo Squat", category: "lower_body" },
    { value: "lunges", label: "Lunges", category: "lower_body" },
    { value: "side_lunges", label: "Side Lunges", category: "lower_body" },
    { value: "deadlift", label: "Deadlift", category: "full_body" },
    { value: "sumo_deadlift", label: "Sumo Deadlift", category: "full_body" },
    { value: "dumbbell_thruster", label: "Dumbbell Thruster", category: "full_body" },
    { value: "dumbbell_push_clean_jerk", label: "Dumbbell Push Clean and Jerk", category: "full_body" },
    { value: "dumbbell_push_jerk", label: "Dumbbell Push Jerk", category: "full_body" }
];

/**
 * Mirrors the landing page pattern:
 *   <LanguageProvider> ... </LanguageProvider>
 * so the toggle always operates on a provider that this page is directly
 * connected to — never a stale outer provider from the root layout.
 */
export default function FreeModeBuilderWrap() {
    return (
        <LanguageProvider>
            <FreeModeBuilder />
        </LanguageProvider>
    );
}

function FreeModeBuilder() {
    const router = useRouter();
    
    // Theme & Language setup
    const { theme, setTheme } = useTheme();
    const { language, setLanguage, t } = useLanguage();
    const [mounted, setMounted] = useState(false);

    const CATEGORY_FILTERS = [
        { id: 'all', label: t.categories.all },
        { id: 'upper_body', label: t.categories.upper },
        { id: 'lower_body', label: t.categories.lower },
        { id: 'full_body', label: t.categories.full }
    ];

    const [rounds, setRounds] = useState<RoundData[]>([
        {
            id: 'round-1',
            exercises: [
                { id: 'ex-1', name: 'squat', categoryFilter: 'all', reps: 10, weight: 20, rest_time_seconds: 30 }
            ]
        }
    ]);

    useEffect(() => {
        setMounted(true);
    }, []);

    const addRound = () => {
        setRounds([...rounds, {
            id: Math.random().toString(36).substr(2, 9),
            exercises: []
        }]);
    };

    const duplicateRound = (sourceIndex: number) => {
        const source = rounds[sourceIndex];
        const newExercises = source.exercises.map(ex => ({
            ...ex,
            id: Math.random().toString(36).substr(2, 9)
        }));
        const newRounds = [...rounds];
        newRounds.splice(sourceIndex + 1, 0, {
            id: Math.random().toString(36).substr(2, 9),
            exercises: newExercises
        });
        setRounds(newRounds);
    };

    const removeRound = (index: number) => {
        setRounds(rounds.filter((_, i) => i !== index));
    };

    const addExerciseToRound = (roundIndex: number) => {
        const newRounds = [...rounds];
        newRounds[roundIndex].exercises.push({
            id: Math.random().toString(36).substr(2, 9),
            name: 'squat',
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
        newRounds[roundIndex].exercises[exIndex] = {
            ...newRounds[roundIndex].exercises[exIndex],
            [field]: value
        };
        setRounds(newRounds);
    };

    const startTraining = () => {
        if (rounds.length === 0) return;
        if (rounds.every(r => r.exercises.length === 0)) return;

        const flatList: any[] = [];
        const counts: Record<string, number> = {};
        const totals: Record<string, number> = {};

        rounds.forEach(round => {
            round.exercises.forEach(ex => {
                totals[ex.name] = (totals[ex.name] || 0) + 1;
            });
        });

        rounds.forEach((round) => {
            round.exercises.forEach(ex => {
                counts[ex.name] = (counts[ex.name] || 0) + 1;
                flatList.push({
                    name: ex.name,
                    reps: ex.reps,
                    weight: ex.weight,
                    rest_time_seconds: ex.rest_time_seconds,
                    set_index: counts[ex.name],
                    total_sets: totals[ex.name]
                });
            });
        });

        const freeMenu = {
            id: 'free-mode',
            name: 'Free Session',
            exercises: flatList
        };
        localStorage.setItem('straps_free_mode_menu', JSON.stringify(freeMenu));
        router.push('/client/training?mode=free');
    };

    const getFilteredOptions = (filter: string) => {
        if (filter === 'all') return EXERCISE_OPTIONS_ALL;
        return EXERCISE_OPTIONS_ALL.filter(opt => opt.category === filter);
    };

    return (
        <div className="min-h-screen bg-gray-50 dark:bg-black text-gray-900 dark:text-white p-4 md:p-8 font-sans pb-32 relative selection:bg-blue-500/30 transition-colors duration-300">
            <div
                className="absolute inset-0 z-0 pointer-events-none opacity-20"
                style={{ backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(37, 99, 235, 0.08) 10px, rgba(37, 99, 235, 0.08) 20px)' }}
            />

            <div className="relative z-10">
                <header className="max-w-3xl mx-auto mb-10 flex items-center gap-4">
                    <Link
                        href="/client"
                        className="p-3 bg-white dark:bg-zinc-900 hover:bg-gray-100 dark:hover:bg-zinc-800 rounded-full transition-colors border border-gray-200 dark:border-zinc-800 shadow-sm"
                        aria-label={t.common.back}
                    >
                        <ArrowLeft className="w-5 h-5 text-gray-500 dark:text-zinc-400" />
                    </Link>
                    
                    <div className="flex-1">
                        <h1 className="text-2xl md:text-3xl font-light text-gray-900 dark:text-white tracking-wide transition-colors duration-300">
                            {t.free.titleLight} <span className="font-bold text-blue-500">{t.free.titleBold}</span>
                        </h1>
                        <p className="text-gray-500 dark:text-zinc-500 text-sm mt-1 uppercase tracking-widest font-bold transition-colors duration-300">
                            {t.free.subtitle}
                        </p>
                    </div>

                    <div className="flex items-center gap-3 ml-auto">
                        <button
                            onClick={() => setLanguage(language === 'en' ? 'id' : 'en')}
                            className="px-3 py-2 h-10 bg-white dark:bg-zinc-900 hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-700 dark:text-white rounded-full transition-colors border border-gray-200 dark:border-zinc-800 text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm"
                            aria-label="Toggle Language"
                        >
                            <Globe className="w-4 h-4 text-blue-500" />
                            <span>{language.toUpperCase()}</span>
                        </button>

                        <button
                            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                            className="w-10 h-10 bg-white dark:bg-zinc-900 hover:bg-gray-100 dark:hover:bg-zinc-800 rounded-full transition-colors border border-gray-200 dark:border-zinc-800 shadow-sm flex items-center justify-center"
                            aria-label={t.common.toggleDarkMode}
                        >
                            {mounted && theme === 'dark' ? (
                                <Sun className="w-5 h-5 text-zinc-400" />
                            ) : (
                                <Moon className="w-5 h-5 text-gray-500" />
                            )}
                        </button>
                    </div>
                </header>

                <div className="max-w-3xl mx-auto space-y-6">
                    <AnimatePresence mode="popLayout">
                        {rounds.map((round, roundIndex) => (
                            <motion.div
                                key={round.id}
                                layout
                                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.9, height: 0, marginBottom: 0 }}
                                transition={{ duration: 0.3, ease: "easeInOut" }}
                                className="bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm border border-gray-200 dark:border-zinc-800 rounded-3xl p-6 md:p-8 relative shadow-sm group/round transition-colors duration-300"
                            >
                                <div className="flex justify-between items-center mb-6">
                                    <h3 className="text-xl font-black text-gray-400 dark:text-zinc-500 uppercase tracking-tighter flex items-center gap-2 transition-colors duration-300">
                                        <span className="text-4xl text-gray-900 dark:text-white transition-colors duration-300">
                                            #{(roundIndex + 1).toString().padStart(2, '0')}
                                        </span>
                                        {t.free.setGroup}
                                    </h3>

                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => duplicateRound(roundIndex)}
                                            className="p-2 text-gray-400 dark:text-zinc-500 hover:text-blue-500 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-xl transition-all"
                                            title={t.free.duplicateRound}
                                        >
                                            <Copy className="w-5 h-5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => removeRound(roundIndex)}
                                            disabled={rounds.length === 1}
                                            className="p-2 text-gray-400 dark:text-zinc-500 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-xl transition-all disabled:opacity-0"
                                            title={t.free.removeRound}
                                        >
                                            <Trash2 className="w-5 h-5" />
                                        </button>
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    <AnimatePresence mode="popLayout">
                                        {round.exercises.map((ex, exIndex) => {
                                            const filteredOptions = getFilteredOptions(ex.categoryFilter);
                                            return (
                                                <motion.div
                                                    key={ex.id}
                                                    layout
                                                    initial={{ opacity: 0, height: 0 }}
                                                    animate={{ opacity: 1, height: 'auto' }}
                                                    exit={{ opacity: 0, height: 0, scale: 0.95 }}
                                                    transition={{ duration: 0.2 }}
                                                    className="bg-gray-50 dark:bg-zinc-900 p-4 rounded-xl shadow-sm border border-gray-200 dark:border-zinc-800 flex flex-col md:flex-row gap-4 items-center group/ex relative overflow-hidden transition-colors duration-300"
                                                >
                                                    <div className="flex flex-wrap gap-1">
                                                        {CATEGORY_FILTERS.map(cat => (
                                                            <button
                                                                key={cat.id}
                                                                type="button"
                                                                onClick={() => updateExercise(roundIndex, exIndex, 'categoryFilter', cat.id)}
                                                                className={`px-3 py-1.5 text-xs font-bold uppercase rounded-full transition-all ${
                                                                    ex.categoryFilter === cat.id
                                                                        ? 'bg-blue-600 text-white'
                                                                        : 'bg-gray-200 dark:bg-zinc-800 text-gray-600 dark:text-zinc-400 hover:bg-gray-300 dark:hover:bg-zinc-700'
                                                                }`}
                                                            >
                                                                {cat.label}
                                                            </button>
                                                        ))}
                                                    </div>

                                                    <div className="flex-1 w-full md:w-auto">
                                                        <label className="block text-[10px] font-bold text-gray-500 dark:text-zinc-500 uppercase mb-1 md:hidden">
                                                            {t.common.exercise}
                                                        </label>
                                                        <div className="relative">
                                                            <select
                                                                value={ex.name}
                                                                onChange={(e) => updateExercise(roundIndex, exIndex, 'name', e.target.value)}
                                                                className="w-full bg-blue-500 border border-transparent rounded-lg py-4 px-6 text-lg outline-none focus:ring-2 focus:ring-blue-400 transition-colors appearance-none text-white dark:text-black font-bold shadow-md cursor-pointer"
                                                            >
                                                                {filteredOptions.map(opt => (
                                                                    <option key={opt.value} value={opt.value}>
                                                                        {(t.exerciseNames as any)[opt.value] || opt.label}
                                                                    </option>
                                                                ))}
                                                            </select>
                                                        </div>
                                                    </div>

                                                    <div className="flex gap-2 w-full md:w-auto">
                                                        <div>
                                                            <label className="block text-[10px] font-bold text-gray-500 dark:text-zinc-500 uppercase mb-1 text-center transition-colors duration-300">
                                                                {t.common.reps}
                                                            </label>
                                                            <input
                                                                type="number"
                                                                value={isNaN(ex.reps) ? '' : ex.reps}
                                                                onChange={(e) => updateExercise(roundIndex, exIndex, 'reps', parseInt(e.target.value))}
                                                                className="w-full md:w-16 bg-white dark:bg-black border border-gray-300 dark:border-zinc-800 rounded-lg px-2 py-1.5 text-center font-mono text-sm focus:border-blue-500 outline-none text-gray-900 dark:text-white transition-colors duration-300"
                                                            />
                                                        </div>
                                                        <div>
                                                            <label className="block text-[10px] font-bold text-gray-500 dark:text-zinc-500 uppercase mb-1 text-center transition-colors duration-300">
                                                                {t.common.kg}
                                                            </label>
                                                            <input
                                                                type="number"
                                                                value={isNaN(ex.weight) ? '' : ex.weight}
                                                                onChange={(e) => updateExercise(roundIndex, exIndex, 'weight', parseFloat(e.target.value))}
                                                                className="w-full md:w-16 bg-white dark:bg-black border border-gray-300 dark:border-zinc-800 rounded-lg px-2 py-1.5 text-center font-mono text-sm focus:border-blue-500 outline-none text-gray-900 dark:text-white transition-colors duration-300"
                                                            />
                                                        </div>
                                                        <div>
                                                            <label className="block text-[10px] font-bold text-gray-500 dark:text-zinc-500 uppercase mb-1 text-center transition-colors duration-300">
                                                                {t.common.restSeconds}
                                                            </label>
                                                            <input
                                                                type="number"
                                                                value={isNaN(ex.rest_time_seconds) ? '' : ex.rest_time_seconds}
                                                                onChange={(e) => updateExercise(roundIndex, exIndex, 'rest_time_seconds', parseFloat(e.target.value))}
                                                                className="w-full md:w-16 bg-white dark:bg-black border border-gray-300 dark:border-zinc-800 rounded-lg px-2 py-1.5 text-center font-mono text-sm focus:border-blue-500 outline-none text-blue-600 dark:text-blue-400 transition-colors duration-300"
                                                            />
                                                        </div>
                                                    </div>

                                                    <button
                                                        type="button"
                                                        onClick={() => removeExerciseFromRound(roundIndex, exIndex)}
                                                        className="absolute top-2 right-2 p-2 md:relative md:top-auto md:right-auto md:p-2 text-gray-400 hover:text-red-500 dark:text-zinc-600 dark:hover:text-red-400 transition-colors"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </motion.div>
                                            );
                                        })}
                                    </AnimatePresence>

                                    <motion.button
                                        layout
                                        type="button"
                                        onClick={() => addExerciseToRound(roundIndex)}
                                        className="w-full py-3 border-2 border-dashed border-gray-300 dark:border-zinc-800 rounded-xl text-gray-500 dark:text-zinc-500 hover:text-blue-500 dark:hover:text-blue-400 hover:border-blue-500/50 hover:bg-blue-50 dark:hover:bg-blue-900/10 transition-all font-bold text-xs uppercase tracking-widest flex items-center justify-center gap-2"
                                    >
                                        <Plus className="w-4 h-4" /> {t.free.addExercise}
                                    </motion.button>
                                </div>
                            </motion.div>
                        ))}
                    </AnimatePresence>

                    <div className="flex justify-center pt-2 pb-6">
                        <button
                            type="button"
                            onClick={addRound}
                            className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 hover:bg-gray-50 dark:hover:bg-zinc-800 text-gray-900 dark:text-white px-8 py-3 rounded-full font-bold shadow-sm hover:scale-105 transition-all flex items-center gap-2 tracking-widest text-sm uppercase"
                        >
                            <Plus className="w-5 h-5 text-blue-500" /> {t.free.addNewSet}
                        </button>
                    </div>

                    <footer className="w-full flex flex-col items-center justify-center text-center mt-12 pb-32 transition-colors duration-300">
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

                <div className="fixed bottom-0 left-0 right-0 p-6 bg-white/80 dark:bg-black/80 backdrop-blur-lg border-t border-gray-200 dark:border-zinc-800 flex justify-center z-50 transition-colors duration-300">
                    <button
                        type="button"
                        onClick={startTraining}
                        disabled={rounds.length === 0}
                        className="w-full max-w-md bg-blue-600 hover:bg-blue-500 text-white font-black uppercase tracking-widest py-4 rounded-2xl shadow-[0_0_30px_-5px_rgba(37,99,235,0.5)] transform transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-3"
                    >
                        <PlayCircle className="w-6 h-6" /> {t.free.startSession}
                    </button>
                </div>
            </div>
        </div>
    );
}