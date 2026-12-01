'use client';

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mail, Lock, User, Shield, ArrowRight, Activity, Hash, Calendar, ChevronDown, PlayCircle, KeyRound, RefreshCcw, CheckCircle, BrainCircuit, Camera, Sun, Moon, ArrowLeft, Globe } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { AuthProvider, useAuth } from '@/lib/auth';
import { useTheme } from 'next-themes';
import { useLanguage, LanguageProvider } from '@/lib/i18n/LanguageContext';
import { format } from '@/lib/i18n/translations';

// Demo-specific imports
import { HARCore } from '@/lib/pose/HARCore';
import { PoseLandmarker, FilesetResolver, DrawingUtils } from '@mediapipe/tasks-vision';

// 'too many' and 'expired' added so rate-limit / session errors render in red
const ERROR_HINTS = ['failed', 'denied', 'invalid', 'error', 'suspended', 'required', 'incorrect', 'too many', 'expired'];
const isErrorStatus = (s: string) => ERROR_HINTS.some((h) => s.toLowerCase().includes(h));

// --- GIF URL HELPERS ---
const normalizeExerciseKey = (key: string): string => {
  if (!key) return 'bicep_curl';
  return key.toLowerCase().trim().replace(/\s+/g, '_');
};

const getGifUrl = (exerciseKey: string): string => {
  const normalized = normalizeExerciseKey(exerciseKey);
  const safeKey = normalized ? normalized.replace(/[^a-z0-9_]/g, '') : 'bicep_curl';
  return `/gif/${safeKey}.gif`;
};

// --- SCORING HELPERS ---
const getFeedbackPenalty = (feedback: string): number => {
  const text = String(feedback || '').toLowerCase();
  if (!text) return 0;
  if (/face the camera|turn sideways|not visible/.test(text)) return 55;
  if (/start |move to start|rack position|widen|stance/.test(text)) return 40;
  if (/stand straight|keep |bend |do not|don't|stop at|fix form|symmetrical|alternate|together/.test(text)) return 30;
  return 0;
};

const getSafeScores = (scores: any, feedback: string = '') => {
  const feedbackPenalty = getFeedbackPenalty(feedback);
  const deviationMae = Number.isFinite(scores?.deviation_mae) ? Number(scores.deviation_mae) : 0;
  const maePenalty = Math.min(100, Math.round(deviationMae * 2));
  const rawDeductions = Number.isFinite(scores?.deductions) ? Number(scores.deductions) : Math.max(maePenalty, feedbackPenalty);
  const deductions = Math.min(100, Math.max(0, Math.round(rawDeductions)));
  const overall = Number.isFinite(scores?.overall) ? Math.max(0, Math.min(100, Math.round(Number(scores.overall)))) : Math.max(0, 100 - deductions);
  const accuracy = Number.isFinite(scores?.accuracy) ? Math.max(0, Math.min(100, Math.round(Number(scores.accuracy)))) : overall;
  return {
    overall,
    isPending: Boolean(scores?.isPending),
    accuracy,
    deductions,
    isDeviating: Boolean(scores?.isDeviating) || deductions > 0,
    details: Array.isArray(scores?.details) ? scores.details : [],
    deviation_mae: deviationMae
  };
};

const pageAnim = {
  initial: { opacity: 0, scale: 0.95, y: 15 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.95, y: -15 },
  transition: { duration: 0.4, ease: "easeInOut" as const }
};

export default function LandingPageWrap() {
  return (
    <AuthProvider>
      <LanguageProvider>
        <LandingPage />
      </LanguageProvider>
    </AuthProvider>
  );
}

function LandingPage() {
  const router = useRouter();
  const { login, loginDetailed } = useAuth();
  const { theme, setTheme } = useTheme();
  const { language, setLanguage, t } = useLanguage();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const [showAuth, setShowAuth] = useState(false);
  const [showDemo, setShowDemo] = useState(false);
  
  const [isRegistering, setIsRegistering] = useState(false);
  // NOTE: regStep 'qr' is kept as the internal name for the "enter emailed code" step
  const [regStep, setRegStep] = useState<'form' | 'qr'>('form');
  const [showForgot, setShowForgot] = useState(false);
  const [forgotStep, setForgotStep] = useState<'email' | 'totp' | 'reset'>('email');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [gender, setGender] = useState('');
  const [customId, setCustomId] = useState('');
  const [role, setRole] = useState<'COACH' | 'CLIENT'>('CLIENT');
  const [totpCode, setTotpCode] = useState('');

  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotTotpCode, setForgotTotpCode] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [updateToken, setUpdateToken] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [status, setStatus] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const routeUser = (userData: any) => {
    const userRole = userData?.role?.toUpperCase();
    if (userRole === 'ADMIN') {
      router.push('/admin/dashboard');
    } else if (userRole === 'COACH') {
      router.push('/coach/dashboard');
    } else {
      router.push('/client');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;
    setIsLoading(true);
    setStatus(t.landing?.authenticating || 'Authenticating...');
    const { user: userData, error } = await loginDetailed(email, password);
    if (userData) {
      setStatus(t.landing?.accessGranted || 'Access granted.');
      setTimeout(() => routeUser(userData), 500);
    } else {
      setStatus(error || t.landing?.invalidCredentials || 'Invalid credentials.');
      setIsLoading(false);
    }
  };

  // Step 1 of registration: validate form, server emails a 6-digit code
  const handleRegisterInit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password || !name || !role) {
      setStatus(t.landing?.fillRequired || 'Please fill required fields.');
      return;
    }
    setIsLoading(true);
    setStatus((t.landing as any)?.sendingCode || 'Sending verification code...');
    try {
      const res = await fetch('/api/register/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, name, role, customId, birthDate, gender }),
      });
      const data = await res.json();
      if (res.ok) {
        setRegStep('qr');
        setStatus((t.landing as any)?.emailCodeSent || 'Verification code sent. Check your email (and spam folder).');
      } else {
        setStatus(data.error || t.landing?.registrationFailed || 'Registration failed.');
        if (res.status === 409) {
          setTimeout(() => {
            setIsRegistering(false);
            setStatus('');
          }, 2500);
        }
      }
    } catch (error) {
      setStatus(t.landing?.errorOccurred || 'An error occurred.');
    } finally {
      setIsLoading(false);
    }
  };

  // Re-sends a fresh email (re-runs init; the account is only created after verification)
  const handleResendCode = async () => {
    setTotpCode('');
    await handleRegisterInit({ preventDefault() {} } as React.FormEvent);
  };

  // Step 2 of registration: verify the emailed code, then log in
  const handleVerifyTotp = async () => {
    if (!totpCode) {
      setStatus((t.landing as any)?.enterEmailCodeRegister || 'Enter the 6-digit code from your email.');
      return;
    }
    setIsLoading(true);
    setStatus((t.landing as any)?.verifying || 'Verifying code...');
    try {
      const res = await fetch('/api/register/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, token: totpCode }),
      });
      const data = await res.json();
      if (res.ok) {
        setStatus(t.landing?.accountCreated || 'Account verified successfully.');
        // The server stores new emails in lowercase
        const userData = await login(email.trim().toLowerCase(), password);
        if (userData) routeUser(userData);
      } else {
        setStatus(data.error || t.landing?.invalidCode || 'Invalid code.');
      }
    } catch (error) {
      setStatus(t.landing?.verificationFailed || 'Verification failed.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail) {
      setStatus(t.landing?.enterEmail || 'Please enter your email.');
      return;
    }
    setIsLoading(true);
    setStatus((t.landing as any)?.checking || 'Checking account...');
    try {
      const res = await fetch('/api/auth/forgot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail }),
      });
      const data = await res.json();

      // Rate limit / validation errors must be shown, not treated as "sent"
      if (!res.ok) {
        setStatus(data.error || t.landing?.errorAn || 'An error occurred.');
      } else if (data.requiresTOTP) {
        setResetToken(data.resetToken);
        setForgotStep('totp');
        setStatus((t.landing as any)?.forgotCodeSent || 'If the account exists, a 6-digit code was sent to your email.');
      } else {
        setStatus(t.landing?.forgotGeneric || 'Instructions sent if account exists.');
        setTimeout(() => {
          setShowForgot(false);
          setForgotStep('email');
          setForgotEmail('');
          setStatus('');
        }, 2000);
      }
    } catch (error) {
      setStatus(t.landing?.errorAn || 'An error occurred.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendForgot = async () => {
    setForgotTotpCode('');
    await handleForgotRequest({ preventDefault() {} } as React.FormEvent);
  };

  const handleVerifyForgotTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotTotpCode) {
      setStatus(t.landing?.enterSixDigit || 'Enter 6-digit code.');
      return;
    }
    setIsLoading(true);
    setStatus((t.landing as any)?.verifying || 'Verifying code...');
    try {
      const res = await fetch('/api/auth/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail, token: forgotTotpCode, resetToken }),
      });
      const data = await res.json();
      if (res.ok) {
        setUpdateToken(data.updateToken);
        setForgotStep('reset');
        setStatus(t.landing?.mayResetPassword || 'Verified. You may now reset password.');
        setForgotTotpCode('');
      } else {
        setStatus(data.error || t.landing?.invalidCode || 'Invalid code.');
      }
    } catch (error) {
      setStatus(t.landing?.verificationFailed || 'Verification failed.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 6) {
      setStatus(t.landing?.passwordMin || 'Password must be at least 6 characters.');
      return;
    }
    setIsLoading(true);
    setStatus((t.landing as any)?.resetting || 'Resetting password...');
    try {
      const res = await fetch('/api/auth/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ updateToken, newPassword }),
      });
      if (res.ok) {
        setStatus(t.landing?.passwordResetSuccess || 'Password reset successfully.');
        setTimeout(() => {
          setShowForgot(false);
          setForgotStep('email');
          setForgotEmail('');
          setNewPassword('');
          setStatus('');
        }, 2000);
      } else {
        const data = await res.json();
        setStatus(data.error || t.landing?.resetFailed || 'Reset failed.');
      }
    } catch (error) {
      setStatus(t.landing?.errorAn || 'An error occurred.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isRegistering) handleLogin(e);
    else if (regStep === 'form' ) handleRegisterInit(e);
    else if (regStep === 'qr') handleVerifyTotp();
  };

  return (
    <div className="min-h-screen text-gray-900 dark:text-white flex flex-col justify-between p-4 selection:bg-blue-500/30 relative overflow-x-hidden transition-colors duration-300">
      <div className="absolute inset-0 z-0">
        <img src="/bgimage.png" alt="Background" className="w-full h-full object-cover opacity-60 animate-fade-in" />
        <div className="absolute inset-0 bg-black/75 backdrop-blur-[2px]" />
      </div>

      {/* TOP RIGHT CONTROLS: Grouped Language & Theme Toggles */}
      <div className="absolute top-6 right-6 z-20 flex items-center gap-3">
        <button
          onClick={() => setLanguage(language === 'en' ? 'id' : 'en')}
          className="px-3 py-2 h-10 bg-white/10 dark:bg-zinc-950/20 backdrop-blur-sm hover:bg-white/20 text-white rounded-full transition-colors border border-white/10 text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm"
          aria-label="Toggle Language"
        >
          <Globe className="w-4 h-4 text-blue-400" />
          <span>{language.toUpperCase()}</span>
        </button>

        <button 
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} 
          className="w-10 h-10 flex items-center justify-center bg-white/10 dark:bg-zinc-950/20 backdrop-blur-sm hover:bg-white/20 text-white rounded-full transition-colors border border-white/10 shadow-sm" 
          aria-label={t.common.toggleDarkMode}
        >
          {mounted && theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>

      <div className="relative z-10 mx-auto my-auto w-full max-w-7xl flex flex-col items-center justify-center py-6 flex-1">
        <AnimatePresence mode="wait">
          
          {!showDemo && !showAuth && (
            <motion.div key="welcome" {...pageAnim} className="w-full max-w-lg text-center flex flex-col items-center">
              <div className="flex justify-center mb-4"><Activity className="w-14 h-14 text-blue-500" /></div>
              <h1 className="text-5xl font-black tracking-tight mb-3 text-white drop-shadow-xl">{t.common.appName}</h1>
              <p className="text-zinc-300 tracking-[0.2em] text-xs uppercase mb-8 drop-shadow-md">{t.common.tagline}</p>

              <div className="bg-white/5 dark:bg-black/40 backdrop-blur-lg border border-white/10 p-8 md:p-10 rounded-3xl text-center w-full shadow-2xl relative overflow-hidden">
                <div className="flex justify-center mb-6">
                  <div className="w-14 h-14 rounded-2xl bg-blue-500/10 text-blue-500 flex items-center justify-center border border-blue-500/20 shadow-inner">
                    <PlayCircle className="w-7 h-7" />
                  </div>
                </div>
                <h2 className="text-xl font-bold tracking-[0.1em] uppercase text-white mb-3">{t.landing.welcome}</h2>
                <p className="text-zinc-400 mb-8 leading-relaxed text-sm max-w-sm mx-auto">
                  {t.landing.subtitle}
                </p>

                <div className="flex flex-col gap-3">
                  <button onClick={() => setShowAuth(true)} className="w-full bg-blue-600 hover:bg-blue-500 active:scale-98 text-white py-4 rounded-xl font-bold tracking-widest uppercase transition-all flex items-center justify-center gap-2 shadow-lg shadow-blue-500/20">
                    {t.landing.accessPlatform} <ArrowRight className="w-5 h-5" />
                  </button>
                  <button onClick={() => setShowDemo(true)} className="w-full bg-white/5 hover:bg-white/10 active:scale-98 text-white border border-white/10 py-4 rounded-xl font-bold tracking-widest uppercase transition-all flex items-center justify-center gap-2 shadow-inner">
                    {t.landing.tryDemo} <Camera className="w-5 h-5 text-blue-500" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {showAuth && (
            <motion.div key="auth" {...pageAnim} className="w-full max-w-md mx-auto">
              <div className="bg-white/80 dark:bg-zinc-950/80 backdrop-blur-md border border-gray-200 dark:border-zinc-800/80 p-8 rounded-[2rem] shadow-2xl relative">
                
                {/* Back Button (Only visible on main Login screen, hidden during registration/forgot password) */}
                {!isRegistering && !showForgot && (
                  <button 
                    onClick={() => { setShowAuth(false); setShowForgot(false); setIsRegistering(false); setRegStep('form'); setStatus(''); }} 
                    className="absolute top-6 left-6 z-50 p-2.5 bg-gray-100 dark:bg-zinc-900 hover:bg-gray-200 dark:hover:bg-zinc-800 rounded-full text-gray-700 dark:text-zinc-300 transition-all shadow-sm border border-gray-200 dark:border-zinc-800 hover:scale-105 active:scale-95"
                    aria-label={t.common.backToHome}
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                )}

                <div className="text-center mb-6 mt-4">
                  <div className="flex justify-center mb-3"><Activity className="w-10 h-10 text-blue-500" /></div>
                  <h1 className="text-3xl font-black text-gray-900 dark:text-white">{t.common.appName}</h1>
                </div>

                <AnimatePresence mode="wait">
                  {/* 1. LOGIN FORM */}
                  {!showForgot && !isRegistering && (
                    <motion.form key="login" onSubmit={handleSubmit} {...pageAnim} className="space-y-4">
                      <div className="text-center mb-4">
                        <div className="text-blue-500 font-black tracking-widest uppercase text-[10px] mb-2 flex items-center justify-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse"></span> {t.landing?.readyToTrain || 'Ready to Train'}
                        </div>
                        <h2 className="text-lg font-bold tracking-wider uppercase text-gray-950 dark:text-white">{t.landing?.systemLogin || 'System Login'}</h2>
                      </div>
                      <div className="relative">
                        <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500 dark:text-zinc-500" />
                        <input type="email" placeholder={t.landing?.emailPlaceholder || 'Email Address'} value={email} onChange={(e) => setEmail(e.target.value)} className="w-full bg-white dark:bg-zinc-900 border border-gray-300 dark:border-zinc-800 rounded-xl py-3 pl-12 pr-4 outline-none focus:border-blue-500/50 text-gray-900 dark:text-white" required />
                      </div>
                      <div className="relative">
                        <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500 dark:text-zinc-500" />
                        <input type="password" placeholder={t.landing?.passwordPlaceholder || 'Password'} value={password} onChange={(e) => setPassword(e.target.value)} className="w-full bg-white dark:bg-zinc-900 border border-gray-300 dark:border-zinc-800 rounded-xl py-3 pl-12 pr-4 outline-none focus:border-blue-500/50 text-gray-900 dark:text-white" required />
                      </div>

                      {status && <p className={`text-center text-xs font-medium ${isErrorStatus(status) ? 'text-red-500' : 'text-blue-500'}`}>{status}</p>}

                      <button type="submit" disabled={isLoading} className="w-full bg-blue-600 hover:bg-blue-500 text-white py-4 rounded-xl font-bold tracking-widest uppercase transition-all flex items-center justify-center gap-2 disabled:opacity-50 mt-2">
                        {isLoading ? (t.landing?.processing || 'Processing...') : (t.landing?.signIn || 'Sign In')} <ArrowRight className="w-4 h-4" />
                      </button>
                      
                      <div className="border-t border-gray-200 dark:border-zinc-800/50 mt-4 pt-4 text-center flex flex-col gap-2">
                        <button type="button" onClick={() => { setShowForgot(true); setForgotStep('email'); setStatus(''); }} className="text-gray-500 hover:text-gray-900 dark:hover:text-white text-xs font-bold uppercase tracking-widest">{t.landing?.forgotPassword || 'Forgot Password?'}</button>
                        <button type="button" onClick={() => { setIsRegistering(true); setRegStep('form'); setStatus(''); setTotpCode(''); }} className="text-gray-500 hover:text-gray-900 dark:hover:text-white text-xs font-bold uppercase tracking-widest mt-1">
                          {t.landing?.needAccount || 'Need an Account? Register'}
                        </button>
                      </div>
                    </motion.form>
                  )}

                  {/* 2. REGISTER FORM - STEP 1 */}
                  {isRegistering && regStep === 'form' && (
                    <motion.form key="register-form" onSubmit={handleRegisterInit} {...pageAnim} className="space-y-4">
                      <div className="text-center mb-6">
                        <h2 className="text-xl font-bold tracking-wider uppercase text-gray-950 dark:text-white">
                          {(t.landing as any)?.createAccount || 'CREATE ACCOUNT'}
                        </h2>
                      </div>

                      {/* Email */}
                      <div className="relative">
                        <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 dark:text-zinc-500" />
                        <input type="email" placeholder={t.landing?.emailPlaceholder ? `${t.landing.emailPlaceholder} *` : 'Email Address *'} value={email} onChange={(e) => setEmail(e.target.value)} className="w-full bg-white dark:bg-zinc-900 border border-gray-300 dark:border-zinc-800 rounded-xl py-3 pl-11 pr-4 text-sm outline-none focus:border-blue-500 text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-zinc-500" required />
                      </div>

                      {/* Password */}
                      <div className="relative">
                        <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 dark:text-zinc-500" />
                        <input type="password" placeholder={t.landing?.passwordPlaceholder ? `${t.landing.passwordPlaceholder} *` : 'Password *'} value={password} onChange={(e) => setPassword(e.target.value)} className="w-full bg-white dark:bg-zinc-900 border border-gray-300 dark:border-zinc-800 rounded-xl py-3 pl-11 pr-4 text-sm outline-none focus:border-blue-500 text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-zinc-500" required />
                      </div>

                      {/* Role Selector */}
                      <div className="flex gap-3 my-2">
                        <button
                          type="button"
                          onClick={() => setRole('COACH')}
                          className={`flex-1 py-3 rounded-xl font-bold text-xs uppercase tracking-wider border transition-all flex items-center justify-center gap-2 ${
                            role === 'COACH'
                              ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 border-blue-500'
                              : 'bg-white dark:bg-zinc-900 text-gray-500 dark:text-zinc-400 border-gray-300 dark:border-zinc-800 hover:border-gray-400 dark:hover:border-zinc-700'
                          }`}
                        >
                          <Shield className="w-4 h-4" /> {(t.landing as any)?.coach || 'Coach'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setRole('CLIENT')}
                          className={`flex-1 py-3 rounded-xl font-bold text-xs uppercase tracking-wider border transition-all flex items-center justify-center gap-2 ${
                            role === 'CLIENT'
                              ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 border-blue-500'
                              : 'bg-white dark:bg-zinc-900 text-gray-500 dark:text-zinc-400 border-gray-300 dark:border-zinc-800 hover:border-gray-400 dark:hover:border-zinc-700'
                          }`}
                        >
                          <User className="w-4 h-4" /> {(t.landing as any)?.client || 'Client'}
                        </button>
                      </div>

                      {/* Full Name */}
                      <div className="relative">
                        <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 dark:text-zinc-500" />
                        <input type="text" placeholder={(t.landing as any)?.fullNamePlaceholder ? `${(t.landing as any).fullNamePlaceholder} *` : 'Full Name *'} value={name} onChange={(e) => setName(e.target.value)} className="w-full bg-white dark:bg-zinc-900 border border-gray-300 dark:border-zinc-800 rounded-xl py-3 pl-11 pr-4 text-sm outline-none focus:border-blue-500 text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-zinc-500" required />
                      </div>

                      {/* Unique ID */}
                      <div className="relative">
                        <Hash className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 dark:text-zinc-500" />
                        <input type="text" placeholder={(t.landing as any)?.uniqueIdPlaceholder ? `${(t.landing as any).uniqueIdPlaceholder} *` : 'Unique ID *'} value={customId} onChange={(e) => setCustomId(e.target.value.replace(/\s+/g, '').toUpperCase())} className="w-full bg-white dark:bg-zinc-900 border border-gray-300 dark:border-zinc-800 rounded-xl py-3 pl-11 pr-4 text-sm outline-none focus:border-blue-500 text-gray-900 dark:text-white font-mono placeholder:font-sans placeholder:text-gray-400 dark:placeholder:text-zinc-500" required />
                      </div>

                      {/* Client Fields */}
                      <AnimatePresence initial={false}>
                        {role === 'CLIENT' && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.3, ease: 'easeInOut' }}
                            className="overflow-hidden"
                          >
                            <div className="grid grid-cols-2 gap-3 pt-1">
                              <div className="relative">
                                <Calendar className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 dark:text-zinc-500 pointer-events-none" />
                                <input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className="w-full bg-white dark:bg-zinc-900 border border-gray-300 dark:border-zinc-800 rounded-xl py-3 pl-4 pr-10 text-sm outline-none focus:border-blue-500 text-gray-900 dark:text-white [color-scheme:light] dark:[color-scheme:dark]" />
                              </div>
                              <div className="relative">
                                <select value={gender} onChange={(e) => setGender(e.target.value)} className="w-full bg-white dark:bg-zinc-900 border border-gray-300 dark:border-zinc-800 rounded-xl py-3 pl-4 pr-10 text-sm outline-none focus:border-blue-500 text-gray-900 dark:text-white appearance-none">
                                  <option value="" disabled className="text-gray-500 dark:text-zinc-500">{(t.landing as any)?.gender || 'Gender'}</option>
                                  <option value="male">{(t.landing as any)?.male || 'Male'}</option>
                                  <option value="female">{(t.landing as any)?.female || 'Female'}</option>
                                </select>
                                <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 dark:text-zinc-500 pointer-events-none" />
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      {status && <p className={`text-center text-xs font-medium ${isErrorStatus(status) ? 'text-red-500' : 'text-blue-500'}`}>{status}</p>}

                      <button type="submit" disabled={isLoading} className="w-full bg-blue-600 hover:bg-blue-500 text-white py-4 rounded-xl font-bold tracking-widest uppercase text-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50 mt-2">
                        {isLoading ? (t.landing?.processing || 'Processing...') : ((t.landing as any)?.continueToVerify || 'SEND VERIFICATION CODE')} <ArrowRight className="w-4 h-4" />
                      </button>

                      <div className="border-t border-gray-200 dark:border-zinc-800/50 mt-4 pt-4 text-center">
                        <button type="button" onClick={() => { setIsRegistering(false); setStatus(''); }} className="text-gray-500 hover:text-gray-900 dark:hover:text-white text-xs font-bold uppercase tracking-widest">
                          {(t.landing as any)?.alreadyHaveAccount || 'Already have an account? Sign in'}
                        </button>
                      </div>
                    </motion.form>
                  )}

                  {/* 3. REGISTER FORM - STEP 2 (EMAIL CODE) */}
                  {isRegistering && regStep === 'qr' && (
                    <motion.div key="register-code" {...pageAnim} className="space-y-4 text-center">
                      <div className="text-center mb-2">
                        <div className="text-blue-500 font-black tracking-widest uppercase text-[10px] mb-1">
                          {(t.landing as any)?.emailVerification || 'Email Verification'}
                        </div>
                        <h2 className="text-lg font-bold tracking-wider uppercase text-gray-950 dark:text-white">
                          {(t.landing as any)?.enterCode || 'Enter Code'}
                        </h2>
                        <p className="text-xs text-gray-500 dark:text-zinc-400 mt-2">
                          {(t.landing as any)?.codeSentTo || 'We sent a 6-digit code to'} <b className="break-all">{email}</b>
                        </p>
                      </div>

                      <div className="relative">
                        <KeyRound className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 dark:text-zinc-500" />
                        <input
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          placeholder={(t.landing as any)?.sixDigitPlaceholder || 'Enter 6-Digit Code'}
                          value={totpCode}
                          onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                          className="w-full bg-white dark:bg-zinc-900 border border-gray-300 dark:border-zinc-800 rounded-xl py-3 pl-11 pr-4 text-xs font-mono tracking-widest text-center outline-none focus:border-blue-500/50 text-gray-900 dark:text-white"
                          maxLength={6}
                          required
                        />
                      </div>

                      {status && <p className={`text-center text-xs font-medium ${isErrorStatus(status) ? 'text-red-500' : 'text-blue-500'}`}>{status}</p>}

                      <button type="button" onClick={handleVerifyTotp} disabled={isLoading} className="w-full bg-blue-600 hover:bg-blue-500 text-white py-3 rounded-xl font-bold tracking-widest uppercase text-xs transition-all flex items-center justify-center gap-2 disabled:opacity-50">
                        {isLoading ? ((t.landing as any)?.verifying || 'Verifying...') : ((t.landing as any)?.verifyAndComplete || 'Verify & Complete')} <CheckCircle className="w-4 h-4" />
                      </button>

                      <div className="flex items-center justify-center gap-6 pt-1">
                        <button type="button" onClick={handleResendCode} disabled={isLoading} className="text-gray-500 hover:text-gray-900 dark:hover:text-white text-xs font-bold uppercase tracking-widest disabled:opacity-50">
                          {(t.landing as any)?.resendCode || 'Resend Code'}
                        </button>
                        <button type="button" onClick={() => { setRegStep('form'); setTotpCode(''); setStatus(''); }} className="text-gray-500 hover:text-gray-900 dark:hover:text-white text-xs font-bold uppercase tracking-widest">
                          {(t.landing as any)?.changeEmail || 'Change Email'}
                        </button>
                      </div>
                    </motion.div>
                  )}

                  {/* 4. FORGOT PASSWORD - STEP 1 (EMAIL) */}
                  {showForgot && forgotStep === 'email' && (
                    <motion.form key="forgot-email" onSubmit={handleForgotRequest} {...pageAnim} className="space-y-4">
                      <div className="text-center mb-4">
                        <div className="text-blue-500 font-black tracking-widest uppercase text-[10px] mb-1">
                          {(t.landing as any)?.accountRecovery || 'Account Recovery'}
                        </div>
                        <h2 className="text-lg font-bold tracking-wider uppercase text-gray-950 dark:text-white">
                          {(t.landing as any)?.resetPassword || 'Reset Password'}
                        </h2>
                      </div>

                      <div className="relative">
                        <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500 dark:text-zinc-500" />
                        <input type="email" placeholder={(t.landing as any)?.enterAccountEmail || 'Enter your Account Email'} value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)} className="w-full bg-white dark:bg-zinc-900 border border-gray-300 dark:border-zinc-800 rounded-xl py-3 pl-12 pr-4 outline-none focus:border-blue-500/50 text-gray-900 dark:text-white" required />
                      </div>

                      {status && <p className={`text-center text-xs font-medium ${isErrorStatus(status) ? 'text-red-500' : 'text-blue-500'}`}>{status}</p>}

                      <button type="submit" disabled={isLoading} className="w-full bg-blue-600 hover:bg-blue-500 text-white py-4 rounded-xl font-bold tracking-widest uppercase transition-all flex items-center justify-center gap-2 disabled:opacity-50">
                        {isLoading ? ((t.landing as any)?.checking || 'Checking...') : ((t.landing as any)?.sendResetCode || 'Send Reset Code')} <ArrowRight className="w-4 h-4" />
                      </button>

                      <div className="border-t border-gray-200 dark:border-zinc-800/50 mt-4 pt-4 text-center">
                        <button type="button" onClick={() => { setShowForgot(false); setForgotStep('email'); setStatus(''); }} className="text-gray-500 hover:text-gray-900 dark:hover:text-white text-xs font-bold uppercase tracking-widest">
                          {(t.landing as any)?.backToSignIn || 'Back to Sign In'}
                        </button>
                      </div>
                    </motion.form>
                  )}

                  {/* 5. FORGOT PASSWORD - STEP 2 (EMAIL CODE VERIFICATION) */}
                  {showForgot && forgotStep === 'totp' && (
                    <motion.form key="forgot-totp" onSubmit={handleVerifyForgotTotp} {...pageAnim} className="space-y-4">
                      <div className="text-center mb-4">
                        <div className="text-blue-500 font-black tracking-widest uppercase text-[10px] mb-1">
                          {(t.landing as any)?.emailVerification || 'Email Verification'}
                        </div>
                        <h2 className="text-lg font-bold tracking-wider uppercase text-gray-950 dark:text-white">
                          {(t.landing as any)?.enterEmailCode || 'Enter Email Code'}
                        </h2>
                        <p className="text-xs text-gray-500 dark:text-zinc-400 mt-2">
                          {(t.landing as any)?.codeSentTo || 'We sent a 6-digit code to'} <b className="break-all">{forgotEmail}</b>
                        </p>
                      </div>

                      <div className="relative">
                        <KeyRound className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500 dark:text-zinc-500" />
                        <input
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          placeholder={(t.landing as any)?.sixDigitEmailPlaceholder || 'Enter 6-Digit Code from Email'}
                          value={forgotTotpCode}
                          onChange={(e) => setForgotTotpCode(e.target.value.replace(/\D/g, ''))}
                          className="w-full bg-white dark:bg-zinc-900 border border-gray-300 dark:border-zinc-800 rounded-xl py-3 pl-12 pr-4 outline-none focus:border-blue-500/50 text-gray-900 dark:text-white font-mono tracking-widest text-center"
                          maxLength={6}
                          required
                        />
                      </div>

                      {status && <p className={`text-center text-xs font-medium ${isErrorStatus(status) ? 'text-red-500' : 'text-blue-500'}`}>{status}</p>}

                      <button type="submit" disabled={isLoading} className="w-full bg-blue-600 hover:bg-blue-500 text-white py-4 rounded-xl font-bold tracking-widest uppercase transition-all flex items-center justify-center gap-2 disabled:opacity-50">
                        {isLoading ? ((t.landing as any)?.verifying || 'Verifying...') : ((t.landing as any)?.verifyCode || 'Verify Code')} <ArrowRight className="w-4 h-4" />
                      </button>

                      <div className="border-t border-gray-200 dark:border-zinc-800/50 mt-4 pt-4 flex items-center justify-center gap-6">
                        <button type="button" onClick={handleResendForgot} disabled={isLoading} className="text-gray-500 hover:text-gray-900 dark:hover:text-white text-xs font-bold uppercase tracking-widest disabled:opacity-50">
                          {(t.landing as any)?.resendCode || 'Resend Code'}
                        </button>
                        <button type="button" onClick={() => { setForgotStep('email'); setForgotTotpCode(''); setStatus(''); }} className="text-gray-500 hover:text-gray-900 dark:hover:text-white text-xs font-bold uppercase tracking-widest">
                          {(t.landing as any)?.changeEmail || 'Change Email'}
                        </button>
                      </div>
                    </motion.form>
                  )}

                  {/* 6. FORGOT PASSWORD - STEP 3 (NEW PASSWORD) */}
                  {showForgot && forgotStep === 'reset' && (
                    <motion.form key="forgot-reset" onSubmit={handleResetPassword} {...pageAnim} className="space-y-4">
                      <div className="text-center mb-4">
                        <div className="text-blue-500 font-black tracking-widest uppercase text-[10px] mb-1">
                          {(t.landing as any)?.setNewPassword || 'Set New Password'}
                        </div>
                        <h2 className="text-lg font-bold tracking-wider uppercase text-gray-950 dark:text-white">
                          {(t.landing as any)?.resetPassword || 'Reset Password'}
                        </h2>
                      </div>

                      <div className="relative">
                        <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500 dark:text-zinc-500" />
                        <input type="password" placeholder={(t.landing as any)?.newPasswordPlaceholder || 'New Password (min 6 chars)'} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full bg-white dark:bg-zinc-900 border border-gray-300 dark:border-zinc-800 rounded-xl py-3 pl-12 pr-4 outline-none focus:border-blue-500/50 text-gray-900 dark:text-white" required minLength={6} />
                      </div>

                      {status && <p className={`text-center text-xs font-medium ${isErrorStatus(status) ? 'text-red-500' : 'text-blue-500'}`}>{status}</p>}

                      <button type="submit" disabled={isLoading} className="w-full bg-blue-600 hover:bg-blue-500 text-white py-4 rounded-xl font-bold tracking-widest uppercase transition-all flex items-center justify-center gap-2 disabled:opacity-50">
                        {isLoading ? ((t.landing as any)?.resetting || 'Resetting...') : ((t.landing as any)?.saveNewPassword || 'Save New Password')} <CheckCircle className="w-4 h-4" />
                      </button>
                    </motion.form>
                  )}
                </AnimatePresence>

              </div>
            </motion.div>
          )}

          {showDemo && (
            <motion.div key="demo-container" {...pageAnim} className="w-full max-w-6xl mx-auto flex flex-col h-[70vh] min-h-[550px]">
              <LiveDemo 
                onCloseDemo={() => setShowDemo(false)} 
                onNavigateLogin={() => { setShowDemo(false); setShowAuth(true); }}
              />
            </motion.div>
          )}

        </AnimatePresence>
      </div>
      
      <footer className="w-full flex flex-col items-center justify-center text-center mt-6 pb-6 z-10 shrink-0">
          <div className="flex items-center justify-center gap-6 mb-4 flex-wrap bg-white/5 p-4 rounded-2xl backdrop-blur-sm border border-white/10 shadow-sm transition-colors duration-300">
            <img src="/logo/UNESA Logo.png" alt={format(t.common.logoAlt, { name: "UNESA" })} className="h-10 md:h-12 w-auto object-contain drop-shadow-sm dark:brightness-110" />
            <img src="/logo/PENS Logo.png" alt={format(t.common.logoAlt, { name: "PENS" })} className="h-10 md:h-12 w-auto object-contain drop-shadow-sm dark:brightness-110" />
            <img src="/logo/RSI Logo.png" alt={format(t.common.logoAlt, { name: "RSI" })} className="h-10 md:h-12 w-auto object-contain drop-shadow-sm dark:brightness-110" />
            <img src="/logo/Dikti Saintek Logo.png" alt={format(t.common.logoAlt, { name: "Dikti Saintek" })} className="h-10 md:h-12 w-auto object-contain drop-shadow-sm dark:brightness-110" />
            <img src="/logo/Hiliriset Logo.png" alt={format(t.common.logoAlt, { name: "Hiliriset" })} className="h-10 md:h-12 w-auto object-contain drop-shadow-sm rounded-md dark:brightness-110" />
          </div>
          <p className="text-[10px] text-gray-300 dark:text-zinc-500 mt-2 max-w-md">
              {t.common.copyright}
          </p>
      </footer>
    </div>
  );
}

// --- LIVE DEMO COMPONENT ---
interface LiveDemoProps {
  onCloseDemo?: () => void;
  onNavigateLogin?: () => void;
}

function LiveDemo({ onCloseDemo, onNavigateLogin }: LiveDemoProps) {
  const { t } = useLanguage();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  const [demoState, setDemoState] = useState<'idle' | 'loading' | 'active' | 'saving' | 'completed'>('idle');
  const demoStateRef = useRef<'idle' | 'loading' | 'active' | 'saving' | 'completed'>('idle');

  const demoExercises = [
    { name: 'bicep_curl', target: 5 },
    { name: 'lateral_raises', target: 5 }
  ];

  const updateDemoState = (newState: 'idle' | 'loading' | 'active' | 'saving' | 'completed') => {
    demoStateRef.current = newState;
    setDemoState(newState);
  };

  const [exIndex, setExIndex] = useState(0);
  const [currentReps, setCurrentReps] = useState(0);
  const [formScore, setFormScore] = useState(100);
  const [feedback, setFeedback] = useState(t.demo.stepIntoFrame);
  const [ratingCategory, setRatingCategory] = useState<'POOR' | 'MODERATE' | 'GOOD' | 'EXCELLENCE'>('EXCELLENCE');
  const [countdown, setCountdown] = useState(20);

  // Keep feedback text in sync if language changes while idle
  useEffect(() => {
    if (demoState === 'idle' && trackingStateRef.current === 'NO_PERSON') {
      setFeedback(t.demo.stepIntoFrame);
    }
  }, [t.demo.stepIntoFrame, demoState]);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (demoState === 'completed') {
      setCountdown(20);
      timer = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            startDemo();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [demoState]);

  const exIndexRef = useRef(0);
  const currentRepsRef = useRef(0);
  const trackingStateRef = useRef<'NO_PERSON' | 'WAITING_TO_START' | 'COUNTING'>('NO_PERSON');
  const waveCounterRef = useRef(0);
  const scoreRef = useRef(100); 

  const harRef = useRef<HARCore | null>(null);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const requestRef = useRef<number | null>(null);
  const lostFrames = useRef(0);

  const accumulatedResults = useRef<any[]>([]);
  const scoreBuffer = useRef<number[]>([]);
  const demoStartTime = useRef<number>(0);

  const syncExerciseIndex = (index: number) => {
    exIndexRef.current = index;
    setExIndex(index);
  };

  const syncCurrentReps = (reps: number) => {
    currentRepsRef.current = reps;
    setCurrentReps(reps);
  };

  const forceResetDemo = () => {
    updateDemoState('idle');
    if (requestRef.current) cancelAnimationFrame(requestRef.current);
    if (videoRef.current?.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach(t => t.stop());
    }
    trackingStateRef.current = 'NO_PERSON';
    syncExerciseIndex(0);
    syncCurrentReps(0);
    setFormScore(100);
    scoreRef.current = 100;
    setFeedback(t.demo.stepIntoFrame);
    harRef.current?.resetParams();
  };

  useEffect(() => {
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
      if (videoRef.current?.srcObject) {
        (videoRef.current.srcObject as MediaStream).getTracks().forEach(t => t.stop());
      }
    }
  }, []);

  const startDemo = async () => {
    updateDemoState('loading');
    syncExerciseIndex(0);
    syncCurrentReps(0);
    setFormScore(100);
    scoreRef.current = 100;
    trackingStateRef.current = 'NO_PERSON';
    waveCounterRef.current = 0;
    accumulatedResults.current = [];
    scoreBuffer.current = [];
    demoStartTime.current = Date.now();

    try {
      const core = new HARCore();
      core.setFilterMode('gpu');
      core.enablePostureNormalization(true);
      core.setExercise(demoExercises[0].name);
      harRef.current = core;

      const vision = await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
      const landmarker = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task`,
          delegate: "GPU"
        },
        runningMode: "VIDEO",
        numPoses: 1
      });
      landmarkerRef.current = landmarker;

      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720, facingMode: "user" } });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        updateDemoState('active');
        requestRef.current = requestAnimationFrame(predictWebcam);
      }
    } catch (e) {
      console.error(e);
      updateDemoState('idle');
      alert(t.demo.cameraFailed);
    }
  };

  const predictWebcam = async () => {
    if (!videoRef.current || !canvasRef.current || !landmarkerRef.current || !harRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const currentExIdx = exIndexRef.current;
    const targetReps = demoExercises[currentExIdx].target;

    if (video.videoWidth > 0 && video.videoHeight > 0) {
      if (canvas.width !== video.videoWidth) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }

      const result = landmarkerRef.current.detectForVideo(video, performance.now());
      const ctx = canvas.getContext('2d');

      if (ctx) {
        ctx.save();
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.scale(-1, 1);
        ctx.translate(-canvas.width, 0);

        if (result.landmarks && result.landmarks.length > 0) {
          lostFrames.current = 0;
          const lms = result.landmarks[0];
          const worldLms = (result.worldLandmarks && result.worldLandmarks.length > 0) ? result.worldLandmarks[0] : [];

          const drawingUtils = new DrawingUtils(ctx);
          drawingUtils.drawConnectors(lms, PoseLandmarker.POSE_CONNECTIONS, { color: '#00FFFF', lineWidth: 4 });
          drawingUtils.drawLandmarks(lms, { color: '#FFFFFF', radius: 4 });

          if (trackingStateRef.current === 'NO_PERSON') {
            trackingStateRef.current = 'WAITING_TO_START';
            setFeedback(t.demo.raiseRightHand);
          } 
          else if (trackingStateRef.current === 'WAITING_TO_START') {
            const rightWrist = lms[16];
            const nose = lms[0];
            
            if (rightWrist && nose && rightWrist.y < nose.y) {
              waveCounterRef.current++;
              if (waveCounterRef.current > 30) {
                trackingStateRef.current = 'COUNTING';
                const exNameLabel = (t.exerciseNames as any)[demoExercises[currentExIdx].name] || demoExercises[currentExIdx].name.replace('_', ' ');
                setFeedback(format(t.demo.tracking, { exercise: exNameLabel }));
                harRef.current.resetParams();
                syncCurrentReps(0);
                scoreBuffer.current = [];
              } else {
                setFeedback(t.demo.holdRightHand);
              }
            } else {
              waveCounterRef.current = 0;
              setFeedback(t.demo.raiseAboveHead);
            }
          } 
          else if (trackingStateRef.current === 'COUNTING') {
            const harRes = await harRef.current.process(lms as any, worldLms as any);
            
            if (harRes) {
              const anyRes = harRes as any;
              const displayFeedback = String(anyRes.orientationWarning || anyRes.feedback || '').trim();
              
              const scoresData = getSafeScores(anyRes.scores, displayFeedback);
              const currentScore = scoresData.overall;

              if (!scoresData.isPending) {
                 scoreBuffer.current.push(currentScore);
              }

              if (scoreRef.current !== currentScore) {
                scoreRef.current = currentScore;
                setFormScore(currentScore);
              }

              if (displayFeedback && !displayFeedback.includes("null")) {
                setFeedback(displayFeedback);
              }

              if (anyRes.reps > currentRepsRef.current) {
                syncCurrentReps(anyRes.reps);
                setFormScore(currentScore); 
                setFeedback(format(t.demo.goodRep, { reps: anyRes.reps, target: targetReps }));
                
                if (anyRes.reps >= targetReps) {
                  handleExerciseComplete();
                }
              }
            }
          }
        } else {
          lostFrames.current++;

          if (lostFrames.current === 5 && trackingStateRef.current !== 'NO_PERSON') {
            setFeedback(t.demo.outOfFrame);
          }
          
          if (lostFrames.current > 30) {
            if (trackingStateRef.current !== 'NO_PERSON') {
              trackingStateRef.current = 'NO_PERSON';
              waveCounterRef.current = 0;
              syncExerciseIndex(0);
              syncCurrentReps(0);
              setFormScore(100);
              scoreRef.current = 100;
              accumulatedResults.current = [];
              scoreBuffer.current = [];
              harRef.current.setExercise(demoExercises[0].name);
              harRef.current.resetParams();
              setFeedback(t.demo.subjectLost);
            }
          }

          ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
          ctx.setLineDash([5, 15]);
          ctx.lineWidth = 2;
          ctx.strokeRect(canvas.width * 0.2, canvas.height * 0.1, canvas.width * 0.6, canvas.height * 0.8);
        }
        ctx.restore();
      }
    }

    if (demoStateRef.current === 'active') {
      requestRef.current = requestAnimationFrame(predictWebcam);
    }
  };

  const handleExerciseComplete = () => {
    const avgScore = scoreBuffer.current.length > 0
      ? Math.round(scoreBuffer.current.reduce((a, b) => a + b, 0) / scoreBuffer.current.length)
      : 95;

    const currentExIdx = exIndexRef.current;

    accumulatedResults.current.push({
      exerciseName: demoExercises[currentExIdx].name,
      repsDone: demoExercises[currentExIdx].target,
      correctReps: demoExercises[currentExIdx].target,
      repsImprovement: 0,
      weight: 0,
      score: avgScore,
      ui_summary: { total_frames: scoreBuffer.current.length, duration_seconds: '30.0' },
      precalculatedMetrics: {
        avgScore: avgScore,
        avgAccuracy: avgScore,
        avgDeductions: 100 - avgScore,
        jointStats: []
      }
    });

    if (currentExIdx === 0) {
      syncExerciseIndex(1);
      syncCurrentReps(0);
      scoreBuffer.current = [];
      trackingStateRef.current = 'COUNTING';
      
      harRef.current?.setExercise(demoExercises[1].name);
      harRef.current?.resetParams();
      setFeedback(t.demo.switchingTo);
    } else {
      finishAndSaveDemo();
    }
  };

  const finishAndSaveDemo = async () => {
    if (!accumulatedResults.current || accumulatedResults.current.length === 0) {
      console.warn("Skipping DB save: User was not detected or no exercise reps were completed.");
      startDemo();
      return;
    }

    const totalScore = accumulatedResults.current.reduce((acc, res) => acc + (res.score || 0), 0);
    const avgScore = accumulatedResults.current.length > 0
      ? Math.round(totalScore / accumulatedResults.current.length)
      : 100;

    let category: 'POOR' | 'MODERATE' | 'GOOD' | 'EXCELLENCE' = 'EXCELLENCE';

    if (avgScore < 60) {
      category = 'POOR';
    } else if (avgScore < 75) {
      category = 'MODERATE';
    } else if (avgScore < 90) {
      category = 'GOOD';
    }

    setRatingCategory(category);
    updateDemoState('saving');

    if (requestRef.current) cancelAnimationFrame(requestRef.current);
    if (videoRef.current?.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach(t => t.stop());
    }

    // Hardcoded English summaries safely mapped strictly for backend DB storage
    const englishSummaries = {
      POOR: "Significant form deviations detected. Focus on stability, controlled movements, and avoiding momentum. Consider lowering the target reps or weight to prioritize proper mechanics.",
      MODERATE: "Fair execution, but notable inconsistencies in posture or range of motion. Pay attention to symmetrical alignment and full extension/flexion during the active phases.",
      GOOD: "Good overall form with minor deviations. You maintained control through most of the set. Continue focusing on steady breathing and keeping your core engaged.",
      EXCELLENCE: "Excellent biomechanical execution. Form was consistently stable with an optimal range of motion. Great control and symmetric alignment throughout the session."
    };

    try {
      const payload = {
        userId: 'DEMO-GUEST',
        menuId: null,
        sessionSummary: {
          completed: true,
          session_duration: Math.round((Date.now() - demoStartTime.current) / 1000),
          timestamp: new Date().toISOString(),
          exercises: accumulatedResults.current,
          ai_rating: category,
          ai_summary: englishSummaries[category]
        },
        rawPoseData: [], 
        hrSamples: [], 
        hrSummary: null
      };

      await fetch('/api/recap/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    } catch (e: any) {
      console.error("Failed to save session to DB:", e);
    } finally {
      updateDemoState('completed');
    }
  };

  const getFeedbackBoxStyle = () => {
    if (!feedback) return 'bg-gray-900/80 border-gray-500 text-white';
    if (feedback.includes('WARNING') || feedback.includes('lost') || feedback.includes('Step into') || feedback.includes('PERINGATAN') || feedback.includes('hilang') || feedback.includes('Masuk ke')) {
      return 'bg-red-900/80 border-red-500 animate-pulse text-white';
    }
    if (feedback.includes('Raise') || feedback.includes('Hold') || feedback.includes('Switching') || feedback.includes('Angkat') || feedback.includes('Tahan') || feedback.includes('Beralih')) {
      return 'bg-amber-900/80 border-amber-500 text-amber-100';
    }
    return 'bg-emerald-900/80 border-emerald-500 text-emerald-100';
  };

  return (
    <div className="bg-white/80 dark:bg-zinc-950/80 backdrop-blur-md border border-gray-200 dark:border-zinc-800/80 p-6 md:p-8 rounded-[2rem] flex flex-col h-full w-full shadow-2xl relative overflow-hidden">
      
      {demoState !== 'loading' && demoState !== 'active' && (
        <button 
          onClick={() => { forceResetDemo(); if(onCloseDemo) onCloseDemo(); }} 
          className="absolute top-6 left-6 z-50 p-2.5 bg-gray-100 dark:bg-zinc-900 hover:bg-gray-200 dark:hover:bg-zinc-800 rounded-full text-gray-700 dark:text-zinc-300 transition-all shadow-sm border border-gray-200 dark:border-zinc-800 hover:scale-105 active:scale-95"
          aria-label={t.common.backToHome}
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
      )}

      {demoState === 'idle' && (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center h-full">
          <div className="w-24 h-24 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-500 flex items-center justify-center mb-8">
             <Camera className="w-12 h-12" />
          </div>
          <h3 className="text-3xl font-black mb-3 text-gray-900 dark:text-white tracking-tight">{t.demo.title}</h3>
          <p className="text-base text-gray-600 dark:text-zinc-400 mb-10 max-w-md leading-relaxed">
            {t.demo.description}
          </p>
          <div className="flex gap-4 w-full justify-center">
            <button onClick={startDemo} className="bg-gray-900 dark:bg-white text-white dark:text-black px-10 py-4 rounded-xl font-bold uppercase tracking-widest text-sm shadow-xl hover:scale-105 transition-all w-full max-w-xs">
              {t.demo.startAssessment}
            </button>
          </div>
        </div>
      )}

      {(demoState === 'active' || demoState === 'loading') && (
        <div className="flex-1 flex flex-col md:flex-row gap-4 h-full relative min-h-0 overflow-hidden">
          
          <div className="flex-1 flex flex-col gap-3 h-full min-w-0">
            <div className="grid grid-cols-3 gap-3 shrink-0">
              <div className="bg-gray-100 dark:bg-zinc-900 rounded-xl p-2.5 flex flex-col justify-center items-center text-center border border-gray-200 dark:border-zinc-800">
                <span className="text-[10px] uppercase font-bold text-gray-500 tracking-wider">{t.common.exercise}</span>
                <span className="font-black text-sm md:text-base capitalize text-gray-900 dark:text-white truncate max-w-full mt-0.5">
                  {(t.exerciseNames as any)[demoExercises[exIndex].name] || demoExercises[exIndex].name.replace('_', ' ')}
                </span>
              </div>
              <div className="bg-gray-100 dark:bg-zinc-900 rounded-xl p-2.5 flex flex-col justify-center items-center text-center border border-gray-200 dark:border-zinc-800">
                <span className="text-[10px] uppercase font-bold text-gray-500 tracking-wider">{t.common.reps}</span>
                <span className="font-black text-xl md:text-2xl text-blue-500 leading-none flex items-baseline justify-center gap-1 mt-0.5">
                  {currentReps} <span className="text-xs text-gray-400 font-semibold">/ {demoExercises[exIndex].target}</span>
                </span>
              </div>
              <div className="bg-gray-100 dark:bg-zinc-900 rounded-xl p-2.5 flex flex-col justify-center items-center text-center border border-gray-200 dark:border-zinc-800">
                <span className="text-[10px] uppercase font-bold text-gray-500 tracking-wider">{t.common.score}</span>
                <span className={`font-black text-xl md:text-2xl leading-none mt-0.5 ${formScore >= 80 ? 'text-green-500' : 'text-yellow-500'}`}>
                  {formScore}
                </span>
              </div>
            </div>

            <div className="flex-1 bg-black rounded-3xl overflow-hidden relative shadow-inner border border-gray-200 dark:border-zinc-800 min-h-0 h-full">
              {demoState === 'loading' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center z-20 bg-black/80">
                  <RefreshCcw className="w-10 h-10 text-blue-500 animate-spin mb-4" />
                  <div className="text-white text-sm font-bold uppercase tracking-widest">{t.demo.initializingModels}</div>
                </div>
              )}

              <video ref={videoRef} className="absolute inset-0 w-full h-full object-contain -scale-x-100 opacity-70" playsInline muted />
              <canvas ref={canvasRef} className="absolute inset-0 w-full h-full object-contain" />
            </div>
          </div>

          <div className="w-full md:w-72 lg:w-80 flex flex-col gap-3 shrink-0 h-full">
            
            <button 
              onClick={forceResetDemo} 
              className="w-full bg-red-600 hover:bg-red-500 text-white py-3 rounded-xl text-xs font-black tracking-widest uppercase shadow-md border border-red-500 flex items-center justify-center gap-2 transition-transform active:scale-95 shrink-0"
            >
              <div className="w-2 h-2 rounded-full bg-white animate-pulse"></div> {t.demo.stopDemo}
            </button>

            <div className="bg-white/80 dark:bg-zinc-950/80 backdrop-blur-md rounded-3xl p-4 border border-gray-200 dark:border-zinc-800 shadow-sm flex flex-col flex-1 min-h-0 justify-between">
              
              <div className="flex flex-col items-center shrink-0">
                <div className="text-[10px] md:text-xs font-bold uppercase tracking-widest text-gray-500 dark:text-zinc-500 mb-2 text-center">
                  {t.demo.exerciseDemo}
                </div>

                <div className="w-full aspect-square rounded-2xl overflow-hidden bg-black flex items-center justify-center border border-gray-200 dark:border-zinc-800 p-2 relative max-h-[200px]">
                  <img
                    src={getGifUrl(demoExercises[exIndex].name)}
                    alt="Exercise demonstration"
                    className="w-full h-full object-contain rounded-xl"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = 'none';
                      const parent = (e.target as HTMLImageElement).parentElement;
                      if (parent && !parent.querySelector('.gif-fallback-inline')) {
                        const fallback = document.createElement('div');
                        fallback.className = 'gif-fallback-inline text-xs text-gray-500 dark:text-zinc-500 p-4 text-center';
                        fallback.innerText = t.demo.animationUnavailable;
                        parent.appendChild(fallback);
                      }
                    }}
                  />
                </div>

                <div className="text-xs md:text-sm font-black uppercase tracking-wider text-gray-800 dark:text-zinc-200 mt-2 text-center">
                  {(t.exerciseNames as any)[demoExercises[exIndex].name] || demoExercises[exIndex].name.replace('_', ' ')}
                </div>
              </div>

              <div className="flex-1 flex flex-col justify-center items-center my-auto py-2">
                <div className="text-[10px] md:text-xs font-bold uppercase tracking-widest text-gray-500 dark:text-zinc-500 mb-2 text-center">
                  {t.demo.liveGuidance}
                </div>
                <div className={`w-full p-3.5 rounded-2xl shadow-md text-center backdrop-blur-md border transition-colors duration-300 ${getFeedbackBoxStyle()}`}>
                  <span className="font-bold text-xs md:text-sm tracking-wide leading-snug block">{feedback}</span>
                </div>
              </div>

            </div>
          </div>

        </div>
      )}

      {demoState === 'saving' && (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center h-full">
          <BrainCircuit className="w-20 h-20 text-blue-500 animate-pulse mb-8" />
          <h3 className="text-2xl font-bold mb-6 text-gray-900 dark:text-white">{t.demo.savingPhase}</h3>
          
          <div className="w-full max-w-sm bg-gray-200 dark:bg-zinc-800 rounded-full h-3 mb-6 overflow-hidden relative">
            <motion.div 
              className="absolute left-0 top-0 bottom-0 bg-blue-500 rounded-full" 
              initial={{ width: "0%" }} 
              animate={{ width: "100%" }} 
              transition={{ duration: 0.6, ease: "easeOut" }}
            />
          </div>
          
          <p className="text-sm text-gray-500 dark:text-zinc-400 font-bold uppercase tracking-widest">
            {t.demo.processingAssessment}
          </p>
        </div>
      )}

      {demoState === 'completed' && (
        <div className="flex-1 flex flex-col h-full relative">
          <div className="flex items-center gap-4 mb-6">
            <CheckCircle className="w-10 h-10 text-green-500" />
            <h3 className="text-3xl font-black text-gray-900 dark:text-white">{t.demo.demoComplete}</h3>
          </div>

          <div className="space-y-3 mb-4">
            {accumulatedResults.current.map((res, i) => (
              <div key={i} className="flex justify-between items-center p-4 bg-gray-50 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-2xl">
                <span className="font-bold text-base capitalize text-gray-900 dark:text-white">
                  {(t.exerciseNames as any)[res.exerciseName] || res.exerciseName.replace('_', ' ')}
                </span>
                <div className="text-right">
                  <div className="text-[10px] text-gray-500 uppercase tracking-widest">{t.common.score}</div>
                  <div className="font-black text-lg text-gray-900 dark:text-white">{res.score}/100</div>
                </div>
              </div>
            ))}
          </div>

          <div className="flex-1 bg-blue-50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-900/30 rounded-2xl p-5 overflow-y-auto mb-6 flex flex-col justify-between gap-4">
            <div>
              <div className="text-sm uppercase tracking-widest text-blue-500 font-bold mb-3 flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <BrainCircuit className="w-5 h-5" /> {t.demo.aiClinicalAssessment}
                </span>
                <span className={`text-xs px-2.5 py-0.5 rounded-full font-black ${
                  ratingCategory === 'POOR' ? 'bg-red-500/20 text-red-500 border border-red-500/30' :
                  ratingCategory === 'MODERATE' ? 'bg-amber-500/20 text-amber-500 border border-amber-500/30' :
                  ratingCategory === 'GOOD' ? 'bg-blue-500/20 text-blue-500 border border-blue-500/30' :
                  'bg-emerald-500/20 text-emerald-500 border border-emerald-500/30'
                }`}>
                  {t.demo.rating[ratingCategory]}
                </span>
              </div>
              <p className="text-sm leading-relaxed text-gray-700 dark:text-zinc-300 font-medium">
                {t.demo.summary[ratingCategory]}
              </p>
            </div>

            <div className="border-t border-blue-200/60 dark:border-blue-800/40 pt-3 text-xs md:text-sm font-semibold text-blue-700 dark:text-blue-300">
              {t.demo.registerPrompt}
            </div>
          </div>

          <div className="flex gap-4">
            <button onClick={startDemo} className="flex-1 py-4 bg-gray-100 dark:bg-zinc-900 hover:bg-gray-200 dark:hover:bg-zinc-800 text-gray-900 dark:text-white rounded-xl font-bold uppercase tracking-widest text-xs transition-colors border border-gray-200 dark:border-zinc-800">
              {format(t.demo.restartDemo, { seconds: countdown })}
            </button>
            {onNavigateLogin && (
              <button onClick={() => { forceResetDemo(); onNavigateLogin(); }} className="flex-1 py-4 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold uppercase tracking-widest text-xs transition-all shadow-md shadow-blue-500/10">
                {t.demo.registerAccess}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}