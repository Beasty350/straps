'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Activity, Move, ChevronRight, Sun, Moon, Globe } from 'lucide-react';
import { motion } from 'framer-motion';
import { useTheme } from 'next-themes';
import { useLanguage, LanguageProvider } from '@/lib/i18n/LanguageContext';
import { format } from '@/lib/i18n/translations';

export default function RehabHubPageWrap() {
  return (
    <LanguageProvider>
      <RehabHubPage />
    </LanguageProvider>
  );
}

function RehabHubPage() {
  const { theme, setTheme } = useTheme();
  const { language, setLanguage, t } = useLanguage();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-black text-gray-900 dark:text-white p-6 font-sans selection:bg-blue-500/30 transition-colors duration-300">
      {/* Background pattern */}
      <div
        className="fixed inset-0 z-0 pointer-events-none opacity-20 transition-opacity duration-300"
        style={{
          backgroundImage:
            'repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(37, 99, 235, 0.08) 10px, rgba(37, 99, 235, 0.08) 20px)',
        }}
      />

      <div className="max-w-5xl mx-auto relative z-10 w-full flex flex-col flex-1">
        {/* Header */}
        <div className="mb-10 flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-4">
            <Link
              href="/client"
              aria-label={t.common.back}
              className="p-2 bg-white dark:bg-zinc-900 rounded-full hover:bg-gray-100 dark:hover:bg-zinc-800 transition-colors border border-gray-200 dark:border-zinc-800 shadow-sm"
            >
              <ArrowLeft className="w-5 h-5 text-gray-500 dark:text-zinc-400 transition-colors duration-300" />
            </Link>
            <div>
              <h1 className="text-3xl font-bold flex items-center gap-3 text-gray-900 dark:text-white transition-colors duration-300">
                <Activity className="w-8 h-8 text-blue-600 dark:text-blue-500 transition-colors duration-300" />
                {t.rehabHub.title}
              </h1>
              <p className="text-gray-500 dark:text-zinc-400 mt-1 transition-colors duration-300">
                {t.rehabHub.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Language Toggle Button */}
            <button
              onClick={() => setLanguage(language === 'en' ? 'id' : 'en')}
              className="px-3 py-2 h-10 bg-white dark:bg-zinc-900 hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-700 dark:text-white rounded-full transition-colors border border-gray-200 dark:border-zinc-800 text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm"
              aria-label="Toggle Language"
            >
              <Globe className="w-4 h-4 text-blue-500" />
              <span>{language.toUpperCase()}</span>
            </button>

            {/* Theme Toggle Button */}
            <button
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="p-2.5 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 hover:bg-gray-100 dark:hover:bg-zinc-800 rounded-full transition-all shadow-sm flex items-center justify-center"
              aria-label={t.common.toggleDarkMode}
            >
              {mounted && theme === 'dark' ? (
                <Sun className="w-5 h-5 text-zinc-400" />
              ) : (
                <Moon className="w-5 h-5 text-gray-600" />
              )}
            </button>
          </div>
        </div>

        {/* Two main cards */}
        <div className="grid md:grid-cols-2 gap-8 flex-1 content-start">
          {/* Gait Analysis Card */}
          <motion.div
            whileHover={{ scale: 1.02, y: -4 }}
            transition={{ type: 'spring', stiffness: 300 }}
            className="group relative bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm rounded-2xl border border-gray-200 dark:border-zinc-800 overflow-hidden hover:border-blue-500/50 transition-all shadow-sm"
          >
            <Link href="/client/rehab/gait" className="block p-8">
              <div className="flex items-center justify-between mb-4">
                <div className="w-14 h-14 rounded-xl bg-blue-50 dark:bg-blue-500/10 flex items-center justify-center text-blue-600 dark:text-blue-400 border border-blue-100 dark:border-transparent transition-colors duration-300">
                  <Activity className="w-7 h-7" />
                </div>
                <ChevronRight className="w-5 h-5 text-gray-400 dark:text-zinc-600 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors duration-300" />
              </div>
              <h2 className="text-2xl font-bold mb-2 text-gray-900 dark:text-white transition-colors duration-300">
                {t.rehabHub.gait.title}
              </h2>
              <p className="text-gray-600 dark:text-zinc-400 text-sm leading-relaxed transition-colors duration-300">
                {t.rehabHub.gait.desc}
              </p>
              <div className="mt-6 flex gap-2 text-xs text-blue-600 dark:text-blue-400">
                <span className="px-2 py-1 bg-blue-50 dark:bg-blue-500/10 border border-blue-100 dark:border-transparent rounded-full transition-colors duration-300">
                  {t.rehabHub.gait.tagSide}
                </span>
                <span className="px-2 py-1 bg-blue-50 dark:bg-blue-500/10 border border-blue-100 dark:border-transparent rounded-full transition-colors duration-300">
                  {t.rehabHub.gait.tagRear}
                </span>
                <span className="px-2 py-1 bg-blue-50 dark:bg-blue-500/10 border border-blue-100 dark:border-transparent rounded-full transition-colors duration-300">
                  {t.rehabHub.gait.tagMetrics}
                </span>
              </div>
            </Link>
          </motion.div>

          {/* ROM Analysis Card */}
          <motion.div
            whileHover={{ scale: 1.02, y: -4 }}
            transition={{ type: 'spring', stiffness: 300 }}
            className="group relative bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm rounded-2xl border border-gray-200 dark:border-zinc-800 overflow-hidden hover:border-green-500/50 transition-all shadow-sm"
          >
            <Link href="/client/rehab/rom" className="block p-8">
              <div className="flex items-center justify-between mb-4">
                <div className="w-14 h-14 rounded-xl bg-green-50 dark:bg-green-500/10 flex items-center justify-center text-green-600 dark:text-green-400 border border-green-100 dark:border-transparent transition-colors duration-300">
                  <Move className="w-7 h-7" />
                </div>
                <ChevronRight className="w-5 h-5 text-gray-400 dark:text-zinc-600 group-hover:text-green-600 dark:group-hover:text-green-400 transition-colors duration-300" />
              </div>
              <h2 className="text-2xl font-bold mb-2 text-gray-900 dark:text-white transition-colors duration-300">
                {t.rehabHub.rom.title}
              </h2>
              <p className="text-gray-600 dark:text-zinc-400 text-sm leading-relaxed transition-colors duration-300">
                {t.rehabHub.rom.desc}
              </p>
              <div className="mt-6 flex gap-2 text-xs text-green-600 dark:text-green-400">
                <span className="px-2 py-1 bg-green-50 dark:bg-green-500/10 border border-green-100 dark:border-transparent rounded-full transition-colors duration-300">
                  {t.rehabHub.rom.tagUpper}
                </span>
                <span className="px-2 py-1 bg-green-50 dark:bg-green-500/10 border border-green-100 dark:border-transparent rounded-full transition-colors duration-300">
                  {t.rehabHub.rom.tagLower}
                </span>
                <span className="px-2 py-1 bg-green-50 dark:bg-green-500/10 border border-green-100 dark:border-transparent rounded-full transition-colors duration-300">
                  {t.rehabHub.rom.tagJoint}
                </span>
              </div>
            </Link>
          </motion.div>
        </div>

        {/* Footer Section */}
        <footer className="w-full flex flex-col items-center justify-center text-center mt-12 pb-12 transition-colors duration-300">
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
    </div>
  );
}