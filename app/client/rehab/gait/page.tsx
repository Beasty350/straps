'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PoseLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { ArrowLeft, Activity, Camera, RefreshCcw, Heart, Sun, Moon, Globe } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { GaitAnalyzer, ViewType, GaitMetrics } from '@/lib/rehab/gaitAnalyzer';
import { useTheme } from 'next-themes';
import { useLanguage, LanguageProvider } from '@/lib/i18n/LanguageContext';
import { format } from '@/lib/i18n/translations';

export default function GaitAnalysisPageWrap() {
  return (
    <LanguageProvider>
      <GaitAnalysisPage />
    </LanguageProvider>
  );
}

function GaitAnalysisPage() {
  const router = useRouter();
  const { user } = useAuth(); // get authenticated user
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [viewType, setViewType] = useState<ViewType>('side');
  const [metrics, setMetrics] = useState<GaitMetrics | null>(null);
  const [fps, setFps] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  
  // Theme & Language State
  const { theme, setTheme } = useTheme();
  const { language, setLanguage, t } = useLanguage();
  const [mounted, setMounted] = useState(false);
  
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const requestRef = useRef<number | null>(null);
  const analyzerRef = useRef<GaitAnalyzer>(new GaitAnalyzer('side', 170));
  const lastFrameTimeRef = useRef(0);
  const frameCountRef = useRef(0);

  // Prevent hydration mismatch
  useEffect(() => setMounted(true), []);
  
  useEffect(() => {
    let isMounted = true;
    async function init() {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
        );
        const landmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task",
            delegate: "GPU"
          },
          runningMode: "VIDEO",
          numPoses: 1
        });
        landmarkerRef.current = landmarker;
        
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" }
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setIsLoading(false);
          requestRef.current = requestAnimationFrame(predictWebcam);
        }
      } catch (err) {
        console.error("Init error:", err);
        setIsLoading(false);
      }
    }
    init();
    return () => {
      isMounted = false;
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
      if (videoRef.current?.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach(t => t.stop());
      }
    };
  }, []);
  
  useEffect(() => {
    if (analyzerRef.current) {
      analyzerRef.current.setViewType(viewType);
      analyzerRef.current.reset();
    }
  }, [viewType]);
  
  const predictWebcam = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const landmarker = landmarkerRef.current;
    const analyzer = analyzerRef.current;
    
    if (video && canvas && landmarker && analyzer) {
      const startTimeMs = performance.now();
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
        }
        
        const result = landmarker.detectForVideo(video, startTimeMs);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.scale(-1, 1);
          ctx.translate(-canvas.width, 0);
          
          if (result.landmarks && result.landmarks.length > 0) {
            const landmarks = result.landmarks[0];
            for (const conn of PoseLandmarker.POSE_CONNECTIONS) {
              const p1 = landmarks[conn.start];
              const p2 = landmarks[conn.end];
              if (p1 && p2 && p1.visibility > 0.5 && p2.visibility > 0.5) {
                ctx.beginPath();
                ctx.moveTo(p1.x * canvas.width, p1.y * canvas.height);
                ctx.lineTo(p2.x * canvas.width, p2.y * canvas.height);
                ctx.strokeStyle = '#00FFFF';
                ctx.lineWidth = 3;
                ctx.stroke();
              }
            }
            
            const now = performance.now();
            const gaitMetrics = analyzer.update(landmarks, canvas.width, canvas.height, now);
            (gaitMetrics as any).dgiGaitScore = analyzer.getDgiScore();
            setMetrics(gaitMetrics);
            
            frameCountRef.current++;
            if (now - lastFrameTimeRef.current >= 1000) {
              setFps(frameCountRef.current);
              frameCountRef.current = 0;
              lastFrameTimeRef.current = now;
            }
          }
          ctx.restore();
        }
      }
    }
    requestRef.current = requestAnimationFrame(predictWebcam);
  };
  
  const startRecording = () => {
    setIsRecording(true);
    analyzerRef.current.reset();
  };
  
  const stopRecording = async () => {
    if (!isRecording) return;
    setIsRecording(false);
    if (!metrics || !user?.id) {
      alert(t.gait.missingData);
      return;
    }
    try {
      const gaitSummary = {
        stepCount: metrics.stepCount,
        leftSteps: metrics.leftSteps,
        rightSteps: metrics.rightSteps,
        cadence: metrics.cadence,
        stepLengthCm: metrics.stepLengthCm,
        velocityMs: metrics.velocityMs,
        totalDistanceM: metrics.distanceM,
        symmetryIndex: metrics.symmetryIndex,
        stabilityScore: metrics.stabilityScore,
        dgiGaitScore: (metrics as any).dgiGaitScore,
        viewType: viewType
      };
      
      const res = await fetch('/api/recap/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          gaitData: metrics,
          gaitSummary: gaitSummary 
        }),
      });
      const data = await res.json();
      if (data.success) {
        alert(t.gait.saved);
      } else {
        alert(format(t.gait.saveFailed, { error: data.error || t.gait.unknownError }));
      }
    } catch (err) {
      console.error('Save failed', err);
      alert(t.gait.networkSaveError);
    }
  };
  
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-black text-gray-900 dark:text-white p-6 font-sans selection:bg-blue-500/30 transition-colors duration-300">
      <div className="fixed inset-0 z-0 pointer-events-none opacity-20" style={{ backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(37, 99, 235, 0.08) 10px, rgba(37, 99, 235, 0.08) 20px)' }} />
      
      <div className="max-w-7xl mx-auto relative z-10 min-h-[calc(100vh-3rem)] flex flex-col">
        <div className="mb-6 flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-4">
            <button
              onClick={() => router.back()}
              aria-label={t.common.back}
              className="p-2 bg-white dark:bg-zinc-900 rounded-full hover:bg-gray-100 dark:hover:bg-zinc-800 transition-colors border border-gray-200 dark:border-zinc-800 shadow-sm"
            >
              <ArrowLeft className="w-5 h-5 text-gray-500 dark:text-zinc-400" />
            </button>
            <div>
              <h1 className="text-2xl font-bold flex items-center gap-2 text-gray-900 dark:text-white">
                <Activity className="w-6 h-6 text-blue-600 dark:text-blue-500" />
                {t.gait.title}
              </h1>
              <p className="text-gray-500 dark:text-zinc-400 text-sm">{t.gait.subtitle}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setViewType('side')}
              className={`px-4 py-2 rounded-lg font-bold transition-all border ${
                viewType === 'side' 
                  ? 'bg-blue-600 text-white border-blue-600' 
                  : 'bg-white dark:bg-zinc-800 text-gray-500 dark:text-zinc-400 hover:bg-gray-100 dark:hover:bg-zinc-700 border-gray-200 dark:border-zinc-800'
              }`}
            >
              {t.gait.sideView}
            </button>
            <button
              onClick={() => setViewType('rear')}
              className={`px-4 py-2 rounded-lg font-bold transition-all border ${
                viewType === 'rear' 
                  ? 'bg-blue-600 text-white border-blue-600' 
                  : 'bg-white dark:bg-zinc-800 text-gray-500 dark:text-zinc-400 hover:bg-gray-100 dark:hover:bg-zinc-700 border-gray-200 dark:border-zinc-800'
              }`}
            >
              {t.gait.rearView}
            </button>

            {/* Language Toggle Button */}
            <button
              onClick={() => setLanguage(language === 'en' ? 'id' : 'en')}
              className="px-3 py-2 h-10 bg-white dark:bg-zinc-800 hover:bg-gray-100 dark:hover:bg-zinc-700 text-gray-700 dark:text-white rounded-lg transition-colors border border-gray-200 dark:border-zinc-700 text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm"
              aria-label="Toggle Language"
            >
              <Globe className="w-4 h-4 text-blue-500" />
              <span>{language.toUpperCase()}</span>
            </button>
            
            {/* Theme Toggle Button */}
            <button
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="p-2 bg-white dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 hover:bg-gray-100 dark:hover:bg-zinc-700 rounded-lg transition-all shadow-sm h-10 w-10 flex items-center justify-center"
              aria-label={t.common.toggleDarkMode}
            >
              {mounted && theme === 'dark' ? (
                <Sun className="w-5 h-5 text-zinc-400" />
              ) : (
                <Moon className="w-5 h-5 text-gray-500" />
              )}
            </button>

            {!isRecording ? (
              <button onClick={startRecording} className="px-4 py-2 bg-green-600 hover:bg-green-500 text-white rounded-lg font-bold shadow-sm transition-colors ml-2">
                {t.gait.startRecording}
              </button>
            ) : (
              <button onClick={stopRecording} className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg font-bold shadow-sm transition-colors ml-2 animate-pulse">
                {t.gait.stopSave}
              </button>
            )}
          </div>
        </div>
        
        <div className="grid lg:grid-cols-3 gap-6 flex-1">
          <div className="lg:col-span-2 bg-white dark:bg-zinc-950 rounded-2xl border border-gray-200 dark:border-zinc-800 overflow-hidden relative shadow-md">
            {isLoading && (
              <div className="absolute inset-0 flex items-center justify-center bg-white/90 dark:bg-black/80 z-10 transition-colors duration-300">
                <RefreshCcw className="w-8 h-8 text-blue-600 dark:text-blue-500 animate-spin" />
              </div>
            )}
            <video ref={videoRef} className="w-full h-auto -scale-x-100" playsInline muted />
            <canvas ref={canvasRef} className="absolute top-0 left-0 w-full h-full -scale-x-100" />
            <div className="absolute bottom-4 left-4 bg-white/80 dark:bg-black/60 backdrop-blur px-2 py-1 rounded text-xs font-medium text-gray-700 dark:text-zinc-400 shadow-sm transition-colors duration-300">
              {format(t.gait.fps, { fps })}
            </div>
          </div>
          
          <div className="bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm rounded-2xl border border-gray-200 dark:border-zinc-800 p-5 space-y-4 max-h-[600px] overflow-y-auto shadow-sm transition-colors duration-300">
            <h3 className="text-lg font-bold flex items-center gap-2 text-gray-900 dark:text-white transition-colors duration-300">
              <Camera className="w-5 h-5 text-blue-600 dark:text-blue-500" />
              {t.gait.liveMetrics}
            </h3>
            {metrics ? (
              <div className="space-y-4">
                {viewType === 'side' ? (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <MetricCard label={t.gait.stepCount} value={metrics.stepCount?.toString() || '0'} />
                      <MetricCard label={t.gait.cadence} value={metrics.cadence?.toFixed(1) + ' spm' || '-'} />
                      <MetricCard label={t.gait.stepLength} value={metrics.stepLengthCm?.toFixed(1) + ' cm' || '-'} />
                      <MetricCard label={t.gait.velocity} value={metrics.velocityMs?.toFixed(2) + ' m/s' || '-'} />
                      <MetricCard label={t.gait.distance} value={metrics.distanceM?.toFixed(2) + ' m' || '-'} />
                      <MetricCard label={t.gait.lrSteps} value={`${metrics.leftSteps || 0} / ${metrics.rightSteps || 0}`} />
                    </div>
                    <div className="bg-gray-50 dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800/50 p-3 rounded-xl text-center transition-colors duration-300">
                      <p className="text-xs text-gray-500 dark:text-zinc-500 mb-1 uppercase tracking-widest font-medium transition-colors duration-300">{t.gait.kneeAngles}</p>
                      <p className="text-lg font-mono text-gray-900 dark:text-blue-400 font-bold transition-colors duration-300">
                        {metrics.kneeAngleL?.toFixed(0) || '—'}° / {metrics.kneeAngleR?.toFixed(0) || '—'}°
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <MetricCard label={t.gait.stepWidth} value={metrics.stepWidthCm?.toFixed(1) + ' cm' || '-'} />
                      <MetricCard label={t.gait.normBase} value={metrics.normalizedBaseSupport?.toFixed(3) || '-'} />
                      <MetricCard label={t.gait.symmetry} value={metrics.symmetryIndex?.toFixed(1) + '%' || '-'} />
                      <MetricCard label={t.gait.lateralSway} value={metrics.lateralSwayCm?.toFixed(2) + ' cm' || '-'} />
                      <MetricCard label={t.gait.trunkSway} value={metrics.trunkSwayCm?.toFixed(2) + ' cm' || '-'} />
                      <MetricCard label={t.gait.stability} value={metrics.stabilityScore?.toFixed(0) + '/100' || '-'} />
                    </div>
                    <div className="bg-gray-50 dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800/50 p-3 rounded-xl text-center transition-colors duration-300">
                      <p className="text-xs text-gray-500 dark:text-zinc-500 mb-1 uppercase tracking-widest font-medium transition-colors duration-300">{t.gait.shoulderPelvic}</p>
                      <p className="text-sm font-mono text-gray-900 dark:text-white font-bold transition-colors duration-300">
                        {metrics.shoulderAlignmentDeg?.toFixed(1) || '—'}° / {metrics.pelvicObliquityDeg?.toFixed(1) || '—'}°
                      </p>
                    </div>
                  </>
                )}
                <div className="bg-blue-50 dark:bg-gradient-to-r dark:from-blue-900/30 dark:to-cyan-900/30 rounded-xl p-3 border border-blue-200 dark:border-blue-500/30 text-center transition-colors duration-300">
                  <p className="text-xs font-bold text-blue-600/80 dark:text-zinc-400 uppercase tracking-widest transition-colors duration-300">{t.gait.dgiScore}</p>
                  <p className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1 transition-colors duration-300">
                    {(metrics as any).dgiGaitScore?.toFixed(1) || '—'} <span className="text-sm text-blue-400 dark:text-zinc-500">/ 3</span>
                  </p>
                </div>
              </div>
            ) : (
              <div className="text-center text-gray-500 dark:text-zinc-500 py-12 transition-colors duration-300">{t.gait.waiting}</div>
            )}
          </div>
        </div>
        
        <div className="mt-6 text-center text-xs text-gray-500 dark:text-zinc-600 flex items-center justify-center gap-1 transition-colors duration-300">
          <Heart className="w-3 h-3 text-blue-600 dark:text-blue-500" />
          <span>{t.gait.privacyNote}</span>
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

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-gray-50 dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800/50 rounded-xl p-3 text-center transition-colors duration-300">
      <p className="text-[10px] text-gray-500 dark:text-zinc-500 uppercase tracking-wider font-semibold transition-colors duration-300">{label}</p>
      <p className="text-sm font-bold text-gray-900 dark:text-white mt-1 transition-colors duration-300">{value}</p>
    </div>
  );
}