'use client';

import React, { useEffect, useRef, useState, Suspense } from 'react';
import { HARCore } from '@/lib/pose/HARCore';
import { calculateAngle } from '@/lib/pose/MathUtils';
import { PoseLandmarker, FilesetResolver, DrawingUtils } from '@mediapipe/tasks-vision';
import { 
  RefreshCcw, ArrowLeft, PlayCircle, ChevronDown, ChevronUp, ActivityIcon, AlertTriangle, 
  Heart, Sparkles, Loader2, Sun, Moon, Star, X, BarChart2, LineChart, ZoomIn, ZoomOut, 
  RotateCcw, Activity, Globe
} from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useTheme } from 'next-themes';
import { useLanguage, LanguageProvider } from '@/lib/i18n/LanguageContext';
import { format } from '@/lib/i18n/translations';

import { AuthProvider, useAuth } from '@/lib/auth';
import { EXERCISE_CONFIGS } from '@/lib/pose/ExerciseRules';
import { XGBoostPredictor } from '@/lib/pose/XGBoostPredictor';

// --- CONSTANTS & UTILITIES ---
const JOINT_COLORS: Record<string, string> = {
  'elbow_r': '#3b82f6',
  'elbow_l': '#60a5fa',
  'shoulder_r': '#a855f7',
  'shoulder_l': '#c084fc',
  'hip_r': '#f97316',
  'hip_l': '#fb923c',
  'knee_r': '#22c55e',
  'knee_l': '#4ade80',
};

const STORE_ALL_POSITIONS = true;

// Helper to normalize joint names for filtering (NOT exported: Next.js pages may only export reserved fields)
const toJointKey = (name: string) => name ? name.toLowerCase().replace(/\s+/g, '_') : '';

export default function TrainingPageWrap() {
  return (
    <AuthProvider>
      <Suspense fallback={<div className="min-h-screen bg-white dark:bg-black flex items-center justify-center text-gray-900 dark:text-white">Loading...</div>}>
        <LanguageProvider>
          <TrainingPage />
        </LanguageProvider>
      </Suspense>
    </AuthProvider>
  );
}

function TrainingPage() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const mode = searchParams.get('mode');
  const { language, setLanguage, t } = useLanguage();

  // Keep a live ref so rAF loop / canvas writes always read the latest language
  const tRef = useRef(t);
  tRef.current = t;

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isStarted, setIsStarted] = useState(false);
  const [isHrConnected, setIsHrConnected] = useState(false);

  const [menu, setMenu] = useState<any>(null);
  const [currentExerciseIndex, setCurrentExerciseIndex] = useState(0);
  const [repsOffset, setRepsOffset] = useState(0);

  // NOTE: This is the `stats` state. Avoid naming local variables `stats` further down!
  const [stats, setStats] = useState({
    exercise: '',
    reps: 0,
    status: 'Idle',
    feedback: '',
    score: 100,
    isPending: true,
    accuracy: 100,
    deductions: 0
  });

  const [isWorkoutComplete, setIsWorkoutComplete] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string>("");
  const [isWarning, setIsWarning] = useState<boolean>(false);
  const [expandedSet, setExpandedSet] = useState<number | null>(null);
  const [availableMenus, setAvailableMenus] = useState<any[]>([]);
  const [selectedMenuId, setSelectedMenuId] = useState<string | null>(null);
  const [showMenuPicker, setShowMenuPicker] = useState(false);
  const [results, setResults] = useState<any[]>([]);
  const allCompletedSetsRef = useRef<any[]>([]);
  const processingCompletionRef = useRef(false);

  const [finalHrSummary, setFinalHrSummary] = useState<any>(null);
  
  const [zoomLevels, setZoomLevels] = useState<Record<string, number>>({});
  const getZoom = (graphId: string) => zoomLevels[graphId] ?? 1;
  const setZoom = (graphId: string, value: number) =>
    setZoomLevels(prev => ({ ...prev, [graphId]: Math.min(4, Math.max(1, value)) }));

  const renderZoomControls = (graphId: string, accent: string) => {
    const zoom = getZoom(graphId);
    return (
      <div className="flex items-center gap-2 bg-black px-3 py-1.5 rounded-lg text-xs border border-zinc-700 self-start">
        <span className="text-zinc-400 font-mono text-[10px]">{format(t.training.recap.zoom, { zoom })}</span>
        <button onClick={() => setZoom(graphId, zoom - 0.5)} disabled={zoom <= 1} className="p-1 hover:bg-zinc-800 rounded disabled:opacity-30"><ZoomOut className="w-3.5 h-3.5 text-zinc-300" /></button>
        <button onClick={() => setZoom(graphId, zoom + 0.5)} disabled={zoom >= 4} className="p-1 hover:bg-zinc-800 rounded disabled:opacity-30"><ZoomIn className="w-3.5 h-3.5 text-zinc-300" /></button>
        {zoom > 1 && (
          <button onClick={() => setZoom(graphId, 1)} className={`p-1 hover:bg-zinc-800 rounded ${accent}`}><RotateCcw className="w-3.5 h-3.5" /></button>
        )}
      </div>
    );
  };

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

  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const [postureMode, setPostureMode] = useState<'auto' | 'standing' | 'sitting'>('auto');

  useEffect(() => {
    harRef.current?.setPostureMode(postureMode);
  }, [postureMode, isLoading]);

  const scoreBuffer = useRef<number[]>([]);
  const accuracyBuffer = useRef<number[]>([]);
  const deductionsBuffer = useRef<number[]>([]);
  const repFeedbackBuffer = useRef<string[]>([]);
  const lastRepCount = useRef(0);

  const currentSetReps = useRef<{
    timestamp: number;
    rep: number;
    angles: Record<string, number>;
    positions: Record<string, { x: number, y: number, z: number }>;
    classification: string;
  }[]>([]);

  const lastCaptureTime = useRef(0);
  const [isResting, setIsResting] = useState(false);
  const [restTimer, setRestTimer] = useState(0);
  
  const harRef = useRef<HARCore | null>(null);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const requestRef = useRef<number | null>(null);
  const isRestingRef = useRef(false);
  const isStartedRef = useRef(false);
  const sessionStartTime = useRef(Date.now());
  const exerciseStartTimeRef = useRef(Date.now());
  
  const [savedRecapId, setSavedRecapId] = useState<string | null>(null);
  const [isGeneratingLLM, setIsGeneratingLLM] = useState(false);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const relevantJointsRef = useRef<string[]>([]);

  const xgbPredictorRef = useRef<any>(null);
  const liveClassificationRef = useRef<string>('Monitoring...');

  const [heartRate, setHeartRate] = useState<number>(0);
  const hrSamplesRawRef = useRef<{ timestamp: number; timestamp_exercise: number; bpm: number; exercise_type: string }[]>([]);
  const hrIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const hrDeviceRef = useRef<any>(null);
  const currentRecapIdRef = useRef<string | null>(null);

  useEffect(() => { isRestingRef.current = isResting; }, [isResting]);
  useEffect(() => { isStartedRef.current = isStarted; }, [isStarted]);

  const API_BASE = process.env.NEXT_PUBLIC_API_URL || '';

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

  const formatExerciseName = (key: string) => {
    const normalized = normalizeExerciseKey(key);
    if (!normalized) return t.common.unknown;
    return (t.exerciseNames as any)[normalized]
      || normalized.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  };

  const formatPredictionOutput = (pred: any, tt: typeof t): string => {
    if (pred === null || pred === undefined) return tt.training.classification.monitoring;

    const classKeys = ['sitting', 'standing', 'moving', 'active', 'idle'] as const;
    const cls = tt.training.classification;

    if (typeof pred === 'string') {
      const key = pred.toLowerCase().trim() as keyof typeof cls;
      if (cls[key]) return cls[key];
      return pred.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
    }

    if (typeof pred === 'number') {
      const key = classKeys[pred];
      return key ? cls[key] : `Class ${pred}`;
    }

    if (Array.isArray(pred)) {
      if (pred.length === 0) return cls.monitoring;
      let maxIdx = 0;
      let maxVal = Number(pred[0]) || 0;
      for (let i = 1; i < pred.length; i++) {
        const val = Number(pred[i]) || 0;
        if (val > maxVal) {
          maxVal = val;
          maxIdx = i;
        }
      }
      const key = classKeys[maxIdx];
      return key ? cls[key] : `Motion ${maxIdx}`;
    }

    if (typeof pred === 'object') {
      let bestKey = 'monitoring';
      let highestVal = -1;
      for (const [k, val] of Object.entries(pred)) {
        const num = Number(val);
        if (!isNaN(num) && num > highestVal) {
          highestVal = num;
          bestKey = k.toLowerCase();
        }
      }
      if ((cls as any)[bestKey]) return (cls as any)[bestKey];
      return bestKey.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
    }

    return String(pred);
  };

  const getHRZone = (bpm: number): string => {
    if (!bpm || bpm === 0) return "—";
    if (bpm < 100) return t.training.hrZone.resting;
    if (bpm < 120) return t.training.hrZone.warmUp;
    if (bpm < 140) return t.training.hrZone.fatBurn;
    if (bpm < 160) return t.training.hrZone.cardio;
    return t.training.hrZone.peak;
  };

  const getGrade = (score: number) => {
    if (score >= 90) return { letter: 'S', color: 'text-purple-400', label: t.training.grade.elite };
    if (score >= 75) return { letter: 'A', color: 'text-green-400', label: t.training.grade.good };
    if (score >= 60) return { letter: 'B', color: 'text-yellow-400', label: t.training.grade.fair };
    return { letter: 'C', color: 'text-red-400', label: t.training.grade.needsWork };
  };

  const getExerciseCategoryKey = (exerciseKey: string): 'upper_body' | 'lower_body' | 'full_body' | 'general' => {
    const configKey = normalizeExerciseKey(exerciseKey);
    const config = EXERCISE_CONFIGS[configKey];
    if (!config) return 'general';
    return config.category;
  };

  const getExerciseCategory = (exerciseKey: string): string => {
    const key = getExerciseCategoryKey(exerciseKey);
    return (t.categories as any)[key] || t.categories.general;
  };

  const getImportantJointsLocal = (exerciseKey: string): string[] => {
    const catKey = getExerciseCategoryKey(exerciseKey);
    if (catKey === 'upper_body') return ['shoulder_l', 'shoulder_r', 'elbow_l', 'elbow_r'];
    if (catKey === 'lower_body') return ['hip_l', 'hip_r', 'knee_l', 'knee_r'];
    return ['shoulder_r', 'elbow_r', 'hip_r', 'knee_r'];
  };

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

  const isWarningFeedback = (feedback: string, scores?: any): boolean => {
    const text = String(feedback || '').toLowerCase();
    if (scores?.isDeviating || scores?.deductions > 0) return true;
    return /face the camera|turn sideways|start |move to start|rack position|widen|stance|stand straight|keep |bend |do not|don't|stop at|fix form|not visible|symmetrical|alternate|together/.test(text);
  };

  const generateAISummary = async () => {
    if (!savedRecapId) return;
    setIsGeneratingLLM(true);
    try {
      const res = await fetch('/api/recap/llm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recapId: savedRecapId })
      });
      const data = await res.json();
      if (data.success) setAiSummary(data.summary);
      else alert(data.error || t.training.aiSummaryFailed);
    } catch (e) {
      console.error("Failed to generate AI summary", e);
    } finally {
      setIsGeneratingLLM(false);
    }
  };

  const fetchMenu = async () => {
    if (mode === 'free') {
      const local = localStorage.getItem('straps_free_mode_menu');
      if (local) {
        const menuData = JSON.parse(local);
        setMenu(menuData);
        setCurrentExerciseIndex(0);
        setRepsOffset(0);
        return;
      }
    }
    if (!user) return;
    const headers = { 'x-user-id': user.id.toString() };
    try {
      const res = await fetch(`${API_BASE}/api/menus`, { headers });
      const data = await res.json();
      if (data && data.length > 0) {
        const normalized = data.map((m: any) => {
          let exercises = m.exerciseList;
          if (typeof exercises === 'string') exercises = JSON.parse(exercises);
          return { ...m, exercises };
        });
        const completedMenus = JSON.parse(localStorage.getItem('straps_completed_menus') || '[]');
        const filteredMenus = normalized.filter((m: any) => !completedMenus.includes(m.id));
        setAvailableMenus(filteredMenus);
        if (filteredMenus.length > 0) setShowMenuPicker(true);
        else setMenu(null);
      }
    } catch (err) {
      console.error("Failed to fetch menu:", err);
    }
  };

  const selectMenu = (menuId: string) => {
    const chosen = availableMenus.find(m => m.id === menuId);
    if (chosen) {
      setMenu(chosen);
      setSelectedMenuId(menuId);
      setShowMenuPicker(false);
      setCurrentExerciseIndex(0);
      setRepsOffset(0);
      allCompletedSetsRef.current = [];
      setResults([]);
    }
  };

  const connectHeartRateMonitor = async () => {
    if (!(navigator as any).bluetooth) {
      alert(t.training.btUnsupported);
      return;
    }
    try {
      const device = await (navigator as any).bluetooth.requestDevice({
        filters: [{ services: ['heart_rate'] }],
        optionalServices: ['heart_rate']
      });
      hrDeviceRef.current = device;
      const server = await device.gatt?.connect();
      const service = await server?.getPrimaryService('heart_rate');
      const characteristic = await service?.getCharacteristic('heart_rate_measurement');
      if (!characteristic) throw new Error('Heart rate characteristic not found');
      await characteristic.startNotifications();
      characteristic.addEventListener('characteristicvaluechanged', (event: any) => {
        const value = event.target.value;
        const bpm = value.getUint8(1);
        setHeartRate(bpm);
      });
      alert(t.training.hrConnected);
      setIsHrConnected(true);
    } catch (err) {
      console.error('Bluetooth HR error:', err);
      alert(t.training.hrConnectFailed);
    }
  };

  const stopHrMonitoring = () => {
    if (hrIntervalRef.current) clearInterval(hrIntervalRef.current);
    setHeartRate(0);
    if (hrDeviceRef.current?.gatt?.disconnect) hrDeviceRef.current.gatt.disconnect();
  };

  useEffect(() => {
    if (isStarted && !isResting) {
      exerciseStartTimeRef.current = Date.now();
    }
  }, [currentExerciseIndex, isStarted, isResting]);

  useEffect(() => {
    if (isStartedRef.current && !isRestingRef.current && heartRate > 0) {
      if (hrIntervalRef.current) clearInterval(hrIntervalRef.current);
      hrIntervalRef.current = setInterval(() => {
        if (heartRate > 0) {
          const currentTimestamp = Date.now();
          const elapsedSeconds = parseFloat(((currentTimestamp - sessionStartTime.current) / 1000).toFixed(1));
          const exerciseElapsedSeconds = parseFloat(((currentTimestamp - exerciseStartTimeRef.current) / 1000).toFixed(1));
          
          let activeExerciseName = 'idle';
          if (menu && menu.exercises && menu.exercises[currentExerciseIndex]) {
            activeExerciseName = normalizeExerciseKey(menu.exercises[currentExerciseIndex].name);
          }

          hrSamplesRawRef.current.push({
            timestamp: elapsedSeconds,
            timestamp_exercise: exerciseElapsedSeconds,
            bpm: heartRate,
            exercise_type: activeExerciseName
          });
        }
      }, 1000);
    } else if (hrIntervalRef.current) {
      clearInterval(hrIntervalRef.current);
      hrIntervalRef.current = null;
    }
    return () => {
      if (hrIntervalRef.current) clearInterval(hrIntervalRef.current);
    };
  }, [isStarted, isResting, heartRate, menu, currentExerciseIndex]);

  const getGifUrl = (exerciseKey: string): string => {
    const normalized = normalizeExerciseKey(exerciseKey);
    const safeKey = normalized ? normalized.replace(/[^a-z0-9_]/g, '') : 'bicep_curl';
    return `/gif/${safeKey}.gif`;
  };

  useEffect(() => {
    let isMounted = true;
    async function init() {
      try {
        await fetchMenu();
        
        try {
          xgbPredictorRef.current = new XGBoostPredictor();
        } catch(e) {
          console.warn("XGBoost Predictor initialization skipped or failed", e);
        }

        const core = new HARCore();
        core.setFilterMode('gpu');
        core.enablePostureNormalization(true);
        harRef.current = core;
        
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
        );
        if (!isMounted) return;
        const landmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task`,
            delegate: "GPU"
          },
          runningMode: "VIDEO",
          numPoses: 1
        });
        landmarkerRef.current = landmarker;
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 1920 }, height: { ideal: 1080 }, facingMode: "user" }
          });
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            try { await videoRef.current.play(); } catch (err) { }
            setIsLoading(false);
            requestRef.current = requestAnimationFrame(predictWebcam);
          }
        }
      } catch (e) {
        console.error("Init Error:", e);
        setIsLoading(false);
      }
    }
    init();
    return () => {
      isMounted = false;
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
      if (videoRef.current && videoRef.current.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach(t => t.stop());
        videoRef.current.srcObject = null;
      }
      stopHrMonitoring();
    };
  }, [user, mode]);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isResting && restTimer > 0) {
      interval = setInterval(() => setRestTimer((prev) => prev - 1), 1000);
    } else if (isResting && restTimer <= 0) {
      setIsResting(false);
    }
    return () => clearInterval(interval);
  }, [isResting, restTimer]);

  useEffect(() => {
    if (menu && harRef.current) {
      const range = menu.exercises?.[currentExerciseIndex];
      if (range) {
        const currentExerciseKey = normalizeExerciseKey(range.name);
        harRef.current.setExercise(currentExerciseKey);
        const config = EXERCISE_CONFIGS[currentExerciseKey];
        if (config) {
          switch (config.category) {
            case 'upper_body':
              relevantJointsRef.current = ['shoulder_l', 'shoulder_r', 'elbow_l', 'elbow_r', 'wrist_l', 'wrist_r'];
              break;
            case 'lower_body':
              relevantJointsRef.current = ['hip_l', 'hip_r', 'knee_l', 'knee_r', 'ankle_l', 'ankle_r'];
              break;
            default:
              relevantJointsRef.current = ['shoulder_l', 'shoulder_r', 'elbow_l', 'elbow_r', 'wrist_l', 'wrist_r', 'hip_l', 'hip_r', 'knee_l', 'knee_r', 'ankle_l', 'ankle_r'];
          }
        } else {
          relevantJointsRef.current = ['shoulder_l', 'shoulder_r', 'elbow_l', 'elbow_r', 'wrist_l', 'wrist_r', 'hip_l', 'hip_r', 'knee_l', 'knee_r', 'ankle_l', 'ankle_r'];
        }
      }
    }
  }, [menu, currentExerciseIndex]);

  const lastVideoTimeRef = useRef(-1);

  const predictWebcam = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const landmarker = landmarkerRef.current;
    const har = harRef.current;

    if (video && canvas && landmarker && har) {
      let startTimeMs = performance.now();

      if (lastVideoTimeRef.current !== video.currentTime && video.videoWidth > 0 && video.videoHeight > 0) {
        lastVideoTimeRef.current = video.currentTime;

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
            const drawingUtils = new DrawingUtils(ctx);
            for (const lm of result.landmarks) {
              const connectors = PoseLandmarker.POSE_CONNECTIONS;
              ctx.lineCap = 'round';
              ctx.lineJoin = 'round';

              for (const { start, end } of connectors) {
                const p1 = lm[start];
                const p2 = lm[end];
                if (!p1 || !p2 || (p1.visibility && p1.visibility < 0.5) || (p2.visibility && p2.visibility < 0.5)) continue;

                ctx.beginPath();
                ctx.moveTo(p1.x * canvas.width, p1.y * canvas.height);
                ctx.lineTo(p2.x * canvas.width, p2.y * canvas.height);
                ctx.shadowColor = '#00FFFF';
                ctx.shadowBlur = 15;
                ctx.strokeStyle = '#00FFFF';
                ctx.lineWidth = 4;
                ctx.stroke();
              }

              for (let i = 0; i < lm.length; i++) {
                const p = lm[i];
                if (p.visibility && p.visibility < 0.5) continue;
                if (i < 11 && i !== 0) continue;

                ctx.beginPath();
                ctx.arc(p.x * canvas.width, p.y * canvas.height, 5, 0, 2 * Math.PI);
                ctx.fillStyle = '#FFFFFF';
                ctx.shadowColor = '#00FFFF';
                ctx.shadowBlur = 20;
                ctx.fill();
              }
              ctx.shadowBlur = 0;
            }
            
            ctx.restore();
          } else {
            ctx.restore();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
            ctx.setLineDash([5, 15]);
            ctx.lineWidth = 2;
            ctx.strokeRect(canvas.width * 0.2, canvas.height * 0.1, canvas.width * 0.6, canvas.height * 0.8);
            ctx.setLineDash([]);
            
            ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
            ctx.font = '16px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(tRef.current.training.scanning, canvas.width / 2, canvas.height * 0.1 - 10);
            ctx.textAlign = 'left'; 
          }
        }

        if (isStartedRef.current && !isRestingRef.current && result.landmarks && result.landmarks.length > 0) {
          const res = await har.process(
            result.landmarks[0] as any,
            result.worldLandmarks && result.worldLandmarks.length > 0 ? result.worldLandmarks[0] as any : []
          );

          if (res) {
            const currentTimestampMs = Date.now();

            if (currentTimestampMs - lastCaptureTime.current >= 100) {
              lastCaptureTime.current = currentTimestampMs;
              const lms = result.landmarks[0];

              const safeAngle = (val: number) => isNaN(val) ? 0 : val;

              const allAngles = {
                shoulder_l: safeAngle(Math.round(calculateAngle(lms[23], lms[11], lms[13]))),
                shoulder_r: safeAngle(Math.round(calculateAngle(lms[24], lms[12], lms[14]))),
                elbow_l: safeAngle(Math.round(calculateAngle(lms[11], lms[13], lms[15]))),
                elbow_r: safeAngle(Math.round(calculateAngle(lms[12], lms[14], lms[16]))),
                wrist_l: safeAngle(Math.round(calculateAngle(lms[13], lms[15], lms[17]))),
                wrist_r: safeAngle(Math.round(calculateAngle(lms[14], lms[16], lms[18]))),
                hip_l: safeAngle(Math.round(calculateAngle(lms[11], lms[23], lms[25]))),
                hip_r: safeAngle(Math.round(calculateAngle(lms[12], lms[24], lms[26]))),
                knee_l: safeAngle(Math.round(calculateAngle(lms[23], lms[25], lms[27]))),
                knee_r: safeAngle(Math.round(calculateAngle(lms[24], lms[26], lms[28]))),
                ankle_l: safeAngle(Math.round(calculateAngle(lms[25], lms[27], lms[29]))),
                ankle_r: safeAngle(Math.round(calculateAngle(lms[26], lms[28], lms[30])))
              };

              // Optimized payload rounding function
              const r4 = (n: number) => Math.round(n * 10000) / 10000;
              const pos = (i: number) => ({ x: r4(lms[i].x), y: r4(lms[i].y), z: r4(lms[i].z) });

              const allPositions = {
                shoulder_l: pos(11), shoulder_r: pos(12),
                elbow_l: pos(13),    elbow_r: pos(14),
                wrist_l: pos(15),    wrist_r: pos(16),
                hip_l: pos(23),      hip_r: pos(24),
                knee_l: pos(25),     knee_r: pos(26),
                ankle_l: pos(27),    ankle_r: pos(28)
              };

              // Angles: always store every joint. Positions: all joints unless STORE_ALL_POSITIONS is false.
              const positionsOut = STORE_ALL_POSITIONS
                ? allPositions
                : Object.fromEntries(
                    Object.entries(allPositions).filter(([key]) => relevantJointsRef.current.includes(key))
                  );

              if (xgbPredictorRef.current) {
                Promise.resolve().then(async () => {
                  try {
                    const rawPrediction = await xgbPredictorRef.current.predict(allAngles);
                    const formatted = formatPredictionOutput(rawPrediction, tRef.current);
                    if (formatted) liveClassificationRef.current = formatted;
                  } catch (e) {
                    console.error("XGBoost prediction error:", e);
                  }
                });
              }

              const elapsedSeconds = parseFloat(((currentTimestampMs - sessionStartTime.current) / 1000).toFixed(1));
              const repForFrame = Math.max(0, res.reps || 0) + 1;
              
              currentSetReps.current.push({
                timestamp: elapsedSeconds,
                rep: repForFrame,
                angles: allAngles,          // was filteredAngles
                positions: positionsOut,    // was filteredPositions
                classification: liveClassificationRef.current
              });
            }

            const displayFeedback = String((res as any).orientationWarning || res.feedback || '').trim();
            const scoresData = getSafeScores((res as any).scores, displayFeedback);
            const warningFeedback = isWarningFeedback(displayFeedback, scoresData);

            if (!scoresData.isPending) {
              scoreBuffer.current.push(scoresData.overall);
              accuracyBuffer.current.push(scoresData.accuracy);
              if (scoresData.deductions > 0) {
                deductionsBuffer.current.push(scoresData.deductions);
              }
            }

            if (displayFeedback && !displayFeedback.includes("null")) {
              repFeedbackBuffer.current.push(displayFeedback);
            }

            if (res.reps > lastRepCount.current) {
              lastRepCount.current = res.reps;
            }

            setStats({
              status: res.status,
              exercise: res.exercise || tRef.current.common.unknown,
              reps: res.reps,
              feedback: displayFeedback,
              score: scoresData.overall,
              isPending: scoresData.isPending,
              accuracy: scoresData.accuracy,
              deductions: scoresData.deductions
            });

            if (displayFeedback) {
              setFeedbackMsg(displayFeedback);
              setIsWarning(warningFeedback);
            } else {
              setFeedbackMsg("");
              setIsWarning(false);
            }
          }
        }
      }
    }
    requestRef.current = requestAnimationFrame(predictWebcam);
  };

  useEffect(() => {
    if (!menu || isWorkoutComplete) return;
    if (processingCompletionRef.current) return;
    const currentTarget = menu.exercises[currentExerciseIndex];
    if (!currentTarget) {
      finishWorkout();
      return;
    }
    const currentRepsInSet = Math.max(0, stats.reps - repsOffset);
    const isMatchingExercise = normalizeExerciseKey(stats.exercise) === normalizeExerciseKey(currentTarget.name);
    if (isMatchingExercise && currentRepsInSet >= currentTarget.reps) {
      processingCompletionRef.current = true;
      const validScores = scoreBuffer.current.filter(s => s >= 0);
      const avgScore = validScores.length > 0 ? Math.round(validScores.reduce((a, b) => a + b, 0) / validScores.length) : 100;
      const validAcc = accuracyBuffer.current;
      const avgAccuracy = validAcc.length > 0 ? Math.round(validAcc.reduce((a, b) => a + b, 0) / validAcc.length) : 100;
      const validDed = deductionsBuffer.current;
      const avgDeductions = validDed.length > 0 ? Math.round(validDed.reduce((a, b) => a + b, 0) / validDed.length) : 0;
      const frameCount = currentSetReps.current.length;
      const duration = frameCount > 0 ? currentSetReps.current[frameCount - 1].timestamp - currentSetReps.current[0].timestamp : 0;
      const nextExIdx = currentExerciseIndex + 1;
      const restTime = (currentTarget as any).rest_time_seconds || 0;

      const completedSet = {
        name: currentTarget.name,
        set: currentTarget.set_index || 1,
        reps: currentRepsInSet,
        weight: currentTarget.weight,
        score: avgScore,
        scoringDetails: { accuracy: avgAccuracy, deductions: avgDeductions },
        ui_summary: { total_frames: frameCount, duration_seconds: duration.toFixed(1) },
        repDetails: [...currentSetReps.current]
      };

      setResults(prev => [...prev, completedSet]);
      allCompletedSetsRef.current.push(completedSet);

      scoreBuffer.current = [];
      accuracyBuffer.current = [];
      deductionsBuffer.current = [];
      repFeedbackBuffer.current = [];
      currentSetReps.current = [];
      lastRepCount.current = 0;

      if (nextExIdx >= menu.exercises.length) {
        finishWorkout();
      } else {
        setRepsOffset(0);
        setCurrentExerciseIndex(nextExIdx);
        if (harRef.current) harRef.current.resetParams();
        if (restTime > 0) {
          setIsResting(true);
          setRestTimer(restTime);
        }
      }
      setTimeout(() => { processingCompletionRef.current = false; }, 500);
    }
  }, [stats.reps, stats.exercise, menu, currentExerciseIndex, repsOffset]);

  const saveRecap = async (summary: any, poseStreamData: any[], hrSamples?: any[], hrSummary?: any) => {
    if (!user) return null;
    try {
      const response = await fetch(`${API_BASE}/api/recap/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          menuId: menu?.id || null,
          sessionSummary: summary,
          rawPoseData: poseStreamData,
          hrSamples: hrSamples || [],
          hrSummary: hrSummary || null
        })
      });
      const data = await response.json();
      if (data.recapId) currentRecapIdRef.current = data.recapId;
      return data;
    } catch (e) {
      console.error("Network Error during fetch:", e);
      return null;
    }
  };

  const finishWorkout = async () => {
    if (isWorkoutComplete) return;
    processingCompletionRef.current = false;
    setIsWorkoutComplete(true);
    setIsSaving(true);
    stopHrMonitoring();

    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(t => t.stop());
      videoRef.current.srcObject = null;
    }

    const totalSessionTime = (Date.now() - sessionStartTime.current) / 1000;
    let finalResults = [...allCompletedSetsRef.current];
    const currentRepsInSet = Math.max(0, stats.reps - repsOffset);

    if (menu && menu.exercises && menu.exercises[currentExerciseIndex] && currentRepsInSet > 0) {
      const currentTarget = menu.exercises[currentExerciseIndex];
      const alreadyCompleted = allCompletedSetsRef.current.some(
        set => normalizeExerciseKey(set.name) === normalizeExerciseKey(currentTarget.name) && set.set === (currentTarget.set_index || 1)
      );
      if (!alreadyCompleted) {
        const validScores = scoreBuffer.current.filter(s => s >= 0);
        const avgScore = validScores.length > 0 ? Math.round(validScores.reduce((a, b) => a + b, 0) / validScores.length) : 100;
        const validAcc = accuracyBuffer.current;
        const avgAccuracy = validAcc.length > 0 ? Math.round(validAcc.reduce((a, b) => a + b, 0) / validAcc.length) : 100;
        const validDed = deductionsBuffer.current;
        const avgDeductions = validDed.length > 0 ? Math.round(validDed.reduce((a, b) => a + b, 0) / validDed.length) : 0;
        const frameCount = currentSetReps.current.length;
        const duration = frameCount > 0 ? currentSetReps.current[frameCount - 1].timestamp - currentSetReps.current[0].timestamp : 0;
        const partialSet = {
          name: currentTarget.name,
          set: currentTarget.set_index || 1,
          reps: currentRepsInSet,
          weight: currentTarget.weight,
          score: avgScore,
          scoringDetails: { accuracy: avgAccuracy, deductions: avgDeductions },
          ui_summary: { total_frames: frameCount, duration_seconds: duration.toFixed(1) },
          repDetails: [...currentSetReps.current]
        };
        finalResults.push(partialSet);
        setResults(prev => [...prev, partialSet]);
      }
    }

    const lightweightSummaryExercises = finalResults.map(ex => {
      const correctCount = Math.round((ex.score / 100) * ex.reps);
      const improveCount = Math.max(0, ex.reps - correctCount);
      const jointHistory: Record<string, number[]> = {};
      const classificationCounts: Record<string, number> = {};

      if (ex.repDetails) {
        ex.repDetails.forEach((frame: any) => {
          if (frame.angles) {
            Object.entries(frame.angles).forEach(([joint, angle]) => {
              const val = Number(angle);
              if (!isNaN(val) && val > 0) {
                if (!jointHistory[joint]) jointHistory[joint] = [];
                jointHistory[joint].push(val);
              }
            });
          }
          
          const cls = frame.classification || 'unknown';
          classificationCounts[cls] = (classificationCounts[cls] || 0) + 1;
        });
      }

      let dominantMotion = 'unknown';
      let maxCount = 0;
      Object.entries(classificationCounts).forEach(([cls, count]) => {
        if (count > maxCount) {
          maxCount = count;
          dominantMotion = cls;
        }
      });

      const jointStats: any[] = [];
      Object.entries(jointHistory).forEach(([joint, activeAngles]) => {
        if (activeAngles.length === 0) return;

        const minAngle = Math.round(Math.min(...activeAngles));
        const maxAngle = Math.round(Math.max(...activeAngles));
        const mean = Math.round(activeAngles.reduce((a, b) => a + b, 0) / activeAngles.length);

        let avgUpAngle = mean;
        let avgDownAngle = mean;
        if (maxAngle - minAngle > 5) {
          const midPoint = minAngle + (maxAngle - minAngle) / 2;
          const upAngles = activeAngles.filter(a => a >= midPoint);
          const downAngles = activeAngles.filter(a => a < midPoint);
          avgUpAngle = upAngles.length > 0 ? Math.round(upAngles.reduce((a, b) => a + b, 0) / upAngles.length) : maxAngle;
          avgDownAngle = downAngles.length > 0 ? Math.round(downAngles.reduce((a, b) => a + b, 0) / downAngles.length) : minAngle;
        }

        const parts = joint.split('_');
        const side = parts[1] === 'l' ? 'Left' : parts[1] === 'r' ? 'Right' : '';
        const prettyName = `${side} ${parts[0].charAt(0).toUpperCase() + parts[0].slice(1)}`.trim();
        jointStats.push({
          key: joint,
          name: prettyName,
          min: minAngle, max: maxAngle, avgUp: avgUpAngle, avgDown: avgDownAngle
        });
      });
      
      return {
        exerciseName: ex.name,
        repsDone: ex.reps,
        correctReps: correctCount,
        repsImprovement: improveCount,
        weight: ex.weight,
        score: ex.score,
        ui_summary: ex.ui_summary,
        detectedMotions: classificationCounts,
        dominantMotion: dominantMotion,
        precalculatedMetrics: {
          avgScore: ex.score,
          avgAccuracy: ex.scoringDetails?.accuracy || ex.score,
          avgDeductions: ex.scoringDetails?.deductions || 0,
          jointStats: jointStats
        }
      };
    });

    const formattedRawPoseData = finalResults.map(ex => {
      const maxRep = Math.max(1, ex.reps || 1);
      const byRep = new Map<number, any[]>();

      (ex.repDetails || []).forEach((frame: any) => {
        const allJointNames = Array.from(new Set([...Object.keys(frame.positions || {}), ...Object.keys(frame.angles || {})]));
        const keypointsArray = allJointNames.map(joint => ({
          name: joint,
          angle: frame.angles?.[joint] !== undefined ? frame.angles[joint] : null,
          position: frame.positions?.[joint] || { x: null, y: null, z: null }
        }));

        const repNumber = Math.min(maxRep, Math.max(1, frame.rep ?? 1));
        if (!byRep.has(repNumber)) byRep.set(repNumber, []);
        byRep.get(repNumber)!.push({
          timestamp: frame.timestamp,
          classification: frame.classification,
          keypoints: keypointsArray
        });
      });

      const repetitions = Array.from(byRep.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([repNumber, frames]) => ({ repNumber, frames }));

      return {
        exerciseName: ex.name,
        setNumber: ex.set || 1,
        repetitions
      };
    });

    let hrSummary: any = null;
    let hrSamples: { timestamp: number; timestamp_exercise: number; bpm: number; exercise_type: string }[] = [];

    if (hrSamplesRawRef.current.length > 0) {
      hrSamples = hrSamplesRawRef.current;
      const bpmList = hrSamples.map(s => s.bpm);
      
      const avg = Math.round(bpmList.reduce((a, b) => a + b, 0) / bpmList.length);
      const max = Math.max(...bpmList);
      const min = Math.min(...bpmList);

      const byExercise: Record<string, { avg: number; max: number; min: number; sampleCount: number }> = {};
      const groupedSamples: Record<string, number[]> = {};

      hrSamples.forEach(sample => {
        if (!groupedSamples[sample.exercise_type]) groupedSamples[sample.exercise_type] = [];
        groupedSamples[sample.exercise_type].push(sample.bpm);
      });

      Object.keys(groupedSamples).forEach(exType => {
        const exBpmList = groupedSamples[exType];
        byExercise[exType] = {
          avg: Math.round(exBpmList.reduce((a, b) => a + b, 0) / exBpmList.length),
          max: Math.max(...exBpmList),
          min: Math.min(...exBpmList),
          sampleCount: exBpmList.length
        };
      });

      hrSummary = { avg, max, min, sampleCount: bpmList.length, byExercise };
      setFinalHrSummary(hrSummary); 
    }

    try {
      const roundedSessionTime = Math.round(totalSessionTime);
      const savedSession = await saveRecap({
        completed: true,
        session_duration: roundedSessionTime,
        exercises: lightweightSummaryExercises,
        timestamp: new Date().toISOString()
      }, formattedRawPoseData, hrSamples, hrSummary);

      if (savedSession && savedSession.recapId) {
        setSavedRecapId(savedSession.recapId);
        currentRecapIdRef.current = savedSession.recapId;
        if (menu?.id && menu.id !== 'free-mode') {
          const completedMenus = JSON.parse(localStorage.getItem('straps_completed_menus') || '[]');
          if (!completedMenus.includes(menu.id)) {
            completedMenus.push(menu.id);
            localStorage.setItem('straps_completed_menus', JSON.stringify(completedMenus));
          }
        }
        localStorage.removeItem('straps_free_mode_menu');
      }

      if (user) {
        try {
          const fbRes = await fetch(`/api/feedback?userId=${user.id}`);
          const fbData = await fbRes.json();
          if (!fbData.success || !fbData.data || !fbData.data.commentary) {
            setIsFeedbackOpen(true);
          }
        } catch (e) {
          setIsFeedbackOpen(true);
        }
      }
    } catch (e) {
      console.error("Critical Error saving session:", e);
    } finally {
      setIsSaving(false);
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

  if (isWorkoutComplete) {
    const exercisesGrouped = results.reduce((acc: any, ex: any) => {
      const rawName = ex.name || 'unknown';
      if (!acc[rawName]) acc[rawName] = { name: rawName, frames: [] };
      if (ex.repDetails && ex.repDetails.length > 0) {
        acc[rawName].frames = acc[rawName].frames.concat(ex.repDetails);
      }
      return acc;
    }, {});
    const groupedExerciseKeys = Object.keys(exercisesGrouped);

    return (
      <div className="min-h-screen bg-white dark:bg-black text-gray-900 dark:text-white flex flex-col items-center justify-between p-4 font-sans relative overflow-x-hidden transition-colors duration-300">
        <div className="absolute inset-0 z-0 pointer-events-none opacity-20" style={{ backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(37, 99, 235, 0.08) 10px, rgba(37, 99, 235, 0.08) 20px)' }} />
        <div className="max-w-2xl w-full bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm rounded-3xl border border-gray-200 dark:border-zinc-800 p-8 shadow-2xl relative overflow-hidden z-10 my-12">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-600 via-blue-500 to-blue-400"></div>
          <div className="text-center mb-8">
            <div className="inline-block px-4 py-1 rounded-full bg-green-500/10 text-green-500 dark:text-green-400 text-xs font-bold tracking-widest uppercase mb-4 border border-green-500/20">{t.training.recap.sessionComplete}</div>
            <h1 className="text-4xl font-black text-gray-900 dark:text-white tracking-tight mb-2">{t.training.recap.title}</h1>
            <p className="text-gray-500 dark:text-zinc-500 text-sm">{t.training.recap.subtitle}</p>
          </div>
          <div className="grid grid-cols-2 gap-4 mb-8">
            <div className="bg-gray-50 dark:bg-zinc-900/50 p-6 rounded-2xl border border-gray-200 dark:border-zinc-800 text-center">
              <div className="text-3xl font-black text-gray-900 dark:text-white">{results.length}</div>
              <div className="text-xs font-bold text-gray-500 dark:text-zinc-500 uppercase tracking-widest mt-1">{t.training.recap.setsCompleted}</div>
            </div>
            <div className="bg-gray-50 dark:bg-zinc-900/50 p-6 rounded-2xl border border-gray-200 dark:border-zinc-800 text-center">
              <div className="text-3xl font-black text-blue-500">{results.reduce((a, b) => a + b.reps, 0)}</div>
              <div className="text-xs font-bold text-gray-500 dark:text-zinc-500 uppercase tracking-widest mt-1">{t.training.recap.totalReps}</div>
            </div>
          </div>

          {groupedExerciseKeys.length > 0 && (
            <div className="mb-8 bg-zinc-900/90 text-white border border-purple-500/30 p-6 rounded-[24px] shadow-2xl backdrop-blur-sm space-y-8">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <LineChart className="w-5 h-5 text-purple-400" />
                  <h2 className="text-purple-400 text-xs font-bold uppercase tracking-widest">{t.training.recap.telemetryTitle}</h2>
                </div>
              </div>

              {groupedExerciseKeys.map(key => {
                const exData = exercisesGrouped[key];
                const importantJoints = getImportantJointsLocal(key);
                const important = new Set(importantJoints);
                
                const exHrStats = finalHrSummary?.byExercise?.[normalizeExerciseKey(key)] || null;
                const exHrAvg = exHrStats?.avg || 0;
                const exHrMin = exHrStats?.min || 0;
                const exHrMax = exHrStats?.max || 0;
                const exHrZone = getHRZone(exHrAvg);

                const chartHrMin = exHrMin > 0 ? exHrMin - 5 : 60;
                const chartHrMax = exHrMax > 0 ? exHrMax + 5 : 180;
                
                const hrPoints = hrSamplesRawRef.current
                  .filter((s: any) => s.exercise_type === normalizeExerciseKey(key))
                  .map((s: any, idx: number) => ({ x: idx, y: Number(s.bpm || 0) }))
                  .filter((p: any) => p.y > 0);

                return (
                  <div key={key} className="p-5 bg-black/60 rounded-xl border border-zinc-800 space-y-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800 pb-3">
                      <h3 className="text-base font-bold text-white uppercase tracking-wider flex items-center gap-2">
                        <Activity className="w-4 h-4 text-purple-400" /> {formatExerciseName(key)}
                      </h3>
                    </div>
                    
                    <div className="space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <h4 className="text-[11px] text-red-400 font-bold uppercase tracking-wider flex items-center gap-1.5">
                          <Heart className="w-3.5 h-3.5" /> {t.training.recap.hrTrajectory}
                        </h4>
                        {hrPoints.length > 0 && renderZoomControls(`hr-${key}`, 'text-red-400')}
                      </div>

                      {hrPoints.length > 0 ? (
                        <>
                          <div className="flex flex-wrap gap-3 mb-3">
                            <div className="bg-red-950/20 px-3 py-1.5 rounded-lg border border-red-900/30 flex items-center gap-2">
                              <span className="text-[10px] text-red-500/80 uppercase tracking-widest">{t.common.avg}</span>
                              <span className="text-white font-mono text-sm">{exHrAvg}</span>
                            </div>
                            <div className="bg-red-950/20 px-3 py-1.5 rounded-lg border border-red-900/30 flex items-center gap-2">
                              <span className="text-[10px] text-red-500/80 uppercase tracking-widest">{t.common.min}</span>
                              <span className="text-white font-mono text-sm">{exHrMin}</span>
                            </div>
                            <div className="bg-red-950/20 px-3 py-1.5 rounded-lg border border-red-900/30 flex items-center gap-2">
                              <span className="text-[10px] text-red-500/80 uppercase tracking-widest">{t.common.max}</span>
                              <span className="text-white font-mono text-sm">{exHrMax}</span>
                            </div>
                            <div className="bg-red-950/20 px-3 py-1.5 rounded-lg border border-red-900/30 flex items-center gap-2">
                              <span className="text-[10px] text-red-500/80 uppercase tracking-widest">{t.common.zone}</span>
                              <span className="text-white font-mono text-sm">{exHrZone}</span>
                            </div>
                          </div>

                          <div className="relative pl-8 pb-4 pt-1 pr-2">
                            <div className="absolute left-0 top-1 bottom-4 w-7 flex flex-col justify-between text-[9px] font-mono text-zinc-400 text-right pr-1 select-none">
                              <span>{chartHrMax}</span>
                              <span>{Math.round((chartHrMin + chartHrMax)/2)}</span>
                              <span>{chartHrMin}</span>
                            </div>
                            <div className="w-full overflow-x-auto border-l border-b border-zinc-700/80 scrollbar-thin">
                              <div className="h-28 relative" style={{ width: `${getZoom(`hr-${key}`) * 100}%` }}>
                                <svg className="w-full h-full overflow-visible" viewBox={`0 0 ${Math.max(hrPoints.length - 1, 1)} 100`} preserveAspectRatio="none">
                                  <polyline
                                    fill="none"
                                    stroke="#ef4444"
                                    strokeWidth="2"
                                    vectorEffect="non-scaling-stroke"
                                    points={hrPoints.map((p: any) => `${p.x},${100 - (((p.y - chartHrMin) / (chartHrMax - chartHrMin || 1)) * 100)}`).join(' ')}
                                  />
                                </svg>
                              </div>
                            </div>
                          </div>
                        </>
                      ) : (
                        <p className="text-xs text-zinc-500 italic py-2">{t.training.recap.noHrSamples}</p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <h4 className="text-[11px] text-purple-400 font-bold uppercase tracking-wider">
                          {t.training.recap.keypointAngles}
                        </h4>
                        {exData.frames.length > 0 && renderZoomControls(`angle-${key}`, 'text-purple-400')}
                      </div>

                      <div className="flex flex-wrap gap-2.5">
                        {importantJoints.map((joint: string) => (
                          <div key={joint} className="flex items-center gap-1.5 text-[10px] text-zinc-300 uppercase font-mono">
                            <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: JOINT_COLORS[joint] || '#fff' }}></div>
                            {joint.replace('_', ' ')}
                          </div>
                        ))}
                      </div>

                      {exData.frames.length > 0 ? (
                        <div className="relative pl-8 pb-4 pt-1 pr-2">
                          <div className="absolute left-0 top-1 bottom-4 w-7 flex flex-col justify-between text-[9px] font-mono text-zinc-400 text-right pr-1 select-none">
                            <span>180°</span>
                            <span>90°</span>
                            <span>0°</span>
                          </div>
                          <div className="w-full overflow-x-auto border-l border-b border-zinc-700/80 scrollbar-thin">
                            <div className="h-36 relative" style={{ width: `${getZoom(`angle-${key}`) * 100}%` }}>
                              <svg className="w-full h-full overflow-visible" viewBox={`0 0 ${Math.max(exData.frames.length - 1, 1)} 100`} preserveAspectRatio="none">
                                {importantJoints.map((joint: string) => {
                                  const points = exData.frames.map((f: any, idx: number) => {
                                    let angle = 0;
                                    if (f.angles && f.angles[joint] !== undefined) angle = f.angles[joint];
                                    else if (f.keypoints) {
                                      const kp = f.keypoints.find((k: any) => k.name === joint);
                                      if (kp && kp.angle !== undefined) angle = kp.angle;
                                    }
                                    return `${idx},${Math.max(0, Math.min(100, 100 - ((angle / 180) * 100)))}`;
                                  });
                                  
                                  return (
                                    <polyline
                                      key={joint}
                                      fill="none"
                                      stroke={JOINT_COLORS[joint] || '#ffffff'}
                                      strokeWidth="2"
                                      vectorEffect="non-scaling-stroke"
                                      points={points.join(' ')}
                                      opacity="0.9"
                                    />
                                  );
                                })}
                              </svg>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-zinc-500 italic py-2">{t.training.recap.noKeypointFrames}</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {savedRecapId && (
            <div className="bg-white dark:bg-zinc-950 border border-gray-200 dark:border-zinc-800 p-6 rounded-[24px] relative overflow-hidden shadow-lg mb-8 transition-colors">
              <div className="absolute inset-0 pointer-events-none opacity-5 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-blue-500/20 via-transparent to-transparent"></div>
              
              <div className="relative z-10 flex flex-col gap-5">
                <div>
                  <div className="text-xs uppercase tracking-[0.15em] text-blue-500 dark:text-blue-400 font-bold flex items-center gap-2 mb-3">
                    <Sparkles className="w-4 h-4" />
                    {t.training.recap.aiAnalysis}
                  </div>
                  <div className="text-sm text-gray-600 dark:text-zinc-400/90 italic leading-relaxed whitespace-pre-wrap">
                    {aiSummary || t.training.recap.aiPlaceholder}
                  </div>
                </div>

                <div className="flex flex-row gap-3 pt-2">
                  {!aiSummary && (
                    <button 
                      onClick={generateAISummary} 
                      disabled={isGeneratingLLM} 
                      className="flex-1 bg-blue-600 hover:bg-blue-500 text-white px-5 py-3 rounded-xl text-xs font-bold uppercase tracking-wide disabled:opacity-50 transition-all flex items-center justify-center gap-2 text-center"
                    >
                      {isGeneratingLLM ? <Loader2 className="w-4 h-4 animate-spin"/> : null}
                      {isGeneratingLLM ? t.training.recap.generatingAnalysis : t.training.recap.generateAiReport}
                    </button>
                  )}
                  <Link 
                    href={`/client/recap?id=${savedRecapId}`} 
                    className="flex-1 bg-gray-100 dark:bg-zinc-900 hover:bg-gray-200 dark:hover:bg-zinc-800 border border-gray-300 dark:border-zinc-700 text-gray-900 dark:text-white px-5 py-3 rounded-xl text-xs font-bold uppercase tracking-wide flex items-center justify-center transition-all text-center"
                  >
                    {t.training.recap.viewFullReport}
                  </Link>
                </div>
              </div>
            </div>
          )}

          {finalHrSummary && (
            <div className="bg-red-50 dark:bg-red-950/10 border border-red-100 dark:border-red-900/30 p-6 rounded-[24px] shadow-sm flex flex-col gap-4 mb-8 transition-colors">
              <div className="flex items-center gap-2">
                <Heart className="w-5 h-5 text-red-500" />
                <h2 className="text-red-600 dark:text-red-400 text-[12px] font-bold uppercase tracking-widest">{t.training.recap.hrAnalysis}</h2>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div className="bg-white dark:bg-zinc-950/50 rounded-xl p-4 text-center border border-red-100 dark:border-red-900/20">
                  <div className="text-[10px] uppercase tracking-widest text-red-500/80 dark:text-red-500/70">{t.training.recap.avgBpm}</div>
                  <div className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{finalHrSummary.avg || '—'}</div>
                </div>
                <div className="bg-white dark:bg-zinc-950/50 rounded-xl p-4 text-center border border-red-100 dark:border-red-900/20">
                  <div className="text-[10px] uppercase tracking-widest text-red-500/80 dark:text-red-500/70">{t.training.recap.maxBpm}</div>
                  <div className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{finalHrSummary.max || '—'}</div>
                </div>
                <div className="bg-white dark:bg-zinc-950/50 rounded-xl p-4 text-center border border-red-100 dark:border-red-900/20">
                  <div className="text-[10px] uppercase tracking-widest text-red-500/80 dark:text-red-500/70">{t.training.recap.minBpm}</div>
                  <div className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{finalHrSummary.min || '—'}</div>
                </div>
              </div>

              {finalHrSummary.byExercise && Object.keys(finalHrSummary.byExercise).length > 0 && (
                <div className="mt-2">
                  <div className="text-[10px] font-bold uppercase tracking-widest text-red-500/80 dark:text-red-500/70 mb-3">{t.training.recap.hrByExercise}</div>
                  <div className="grid grid-cols-1 gap-3">
                    {Object.entries(finalHrSummary.byExercise).map(([exName, s]: [string, any]) => (
                      <div key={exName} className="bg-white dark:bg-zinc-950/50 rounded-xl p-4 border border-red-100 dark:border-red-900/20">
                        <div className="flex items-center justify-between mb-3">
                          <span className="font-bold text-sm text-gray-900 dark:text-white">{formatExerciseName(exName)}</span>
                          <span className="text-[10px] text-gray-500 dark:text-zinc-500 font-mono">{format(t.training.recap.samples, { count: s?.sampleCount ?? 0 })}</span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-center">
                          <div>
                            <div className="text-[9px] uppercase tracking-widest text-red-500/80 dark:text-red-500/70">{t.common.avg}</div>
                            <div className="text-lg font-bold text-gray-900 dark:text-white">{s?.avg ?? '—'}</div>
                          </div>
                          <div className="border-l border-red-100 dark:border-red-900/20">
                            <div className="text-[9px] uppercase tracking-widest text-red-500/80 dark:text-red-500/70">{t.common.max}</div>
                            <div className="text-lg font-bold text-gray-900 dark:text-white">{s?.max ?? '—'}</div>
                          </div>
                          <div className="border-l border-red-100 dark:border-red-900/20">
                            <div className="text-[9px] uppercase tracking-widest text-red-500/80 dark:text-red-500/70">{t.common.min}</div>
                            <div className="text-lg font-bold text-gray-900 dark:text-white">{s?.min ?? '—'}</div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="bg-gray-50 dark:bg-zinc-900/30 rounded-2xl border border-gray-200 dark:border-zinc-800 overflow-hidden mb-8 max-h-[40vh] overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-100 dark:bg-zinc-900 border-b border-gray-200 dark:border-zinc-800">
                <tr>
                  <th className="px-4 py-3 text-left font-bold text-gray-500 dark:text-zinc-500 uppercase tracking-wider text-[10px]">{t.training.recap.colExercise}</th>
                  <th className="px-4 py-3 text-center font-bold text-gray-500 dark:text-zinc-500 uppercase tracking-wider text-[10px]">{t.training.recap.colSet}</th>
                  <th className="px-4 py-3 text-center font-bold text-gray-500 dark:text-zinc-500 uppercase tracking-wider text-[10px]">{t.training.recap.colLoad}</th>
                  <th className="px-4 py-3 text-right font-bold text-gray-500 dark:text-zinc-500 uppercase tracking-wider text-[10px]">{t.training.recap.colFormScore}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-zinc-800">
                {results.map((res, i) => {
                  const grade = getGrade(res.score);
                  const isExpanded = expandedSet === i;
                  return (
                    <React.Fragment key={i}>
                      <tr onClick={() => setExpandedSet(isExpanded ? null : i)} className="hover:bg-gray-50 dark:hover:bg-zinc-800/50 transition-colors cursor-pointer group">
                        <td className="px-4 py-3 font-medium text-gray-900 dark:text-white flex items-center gap-2">
                          {isExpanded ? <ChevronUp size={14} className="text-gray-500 dark:text-zinc-500" /> : <ChevronDown size={14} className="text-gray-500 dark:text-zinc-500" />}
                          {formatExerciseName(res.name)}
                          <span className="text-[8px] bg-gray-200 dark:bg-zinc-800 px-1.5 py-0.5 rounded-full text-gray-600 dark:text-zinc-400">{getExerciseCategory(res.name)}</span>
                        </td>
                        <td className="px-4 py-3 text-center text-gray-600 dark:text-zinc-400 font-mono">#{res.set}</td>
                        <td className="px-4 py-3 text-center text-gray-600 dark:text-zinc-400">{res.reps}x <span className="text-gray-400 dark:text-zinc-600">@</span> {res.weight}kg</td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex flex-col items-end gap-1">
                            <div className="flex items-center gap-2">
                              <span className={`font-black ${grade.color}`}>{grade.label}</span>
                              <span className="text-[10px] text-gray-400 dark:text-zinc-600 font-mono">Avg: {res.score.toFixed(1)}</span>
                            </div>
                          </div>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-gray-50 dark:bg-zinc-900/50">
                          <td colSpan={4} className="px-4 py-4">
                            <div className="bg-white dark:bg-zinc-950 border border-gray-200 dark:border-zinc-800 rounded-xl p-6 text-center flex flex-col items-center justify-center gap-3">
                              <ActivityIcon className="w-6 h-6 text-blue-500 mb-1" />
                              <div className="text-sm font-bold text-gray-900 dark:text-white tracking-wide">{t.training.recap.spatioTemporal}</div>
                              <div className="text-xs text-gray-500 dark:text-zinc-500 font-mono">{format(t.training.recap.framesRecorded, { count: res.ui_summary?.total_frames || res.repDetails?.length || 0 })}</div>
                              
                              {savedRecapId && (
                                <Link 
                                  href={`/client/recap?id=${savedRecapId}`} 
                                  className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-50 dark:bg-blue-900/20 hover:bg-blue-100 dark:hover:bg-blue-900/40 text-blue-600 dark:text-blue-400 text-xs font-bold uppercase tracking-wider border border-blue-200 dark:border-blue-900/30 transition-colors"
                                >
                                  <BarChart2 className="w-4 h-4" /> {t.training.recap.showGraph}
                                </Link>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex gap-4">
            <Link href="/client" className="flex-1 px-6 py-4 bg-blue-600 text-white font-bold uppercase tracking-widest rounded-xl hover:bg-blue-500 transition-colors text-center text-sm shadow-lg">{t.training.recap.backToDashboard}</Link>
          </div>
        </div>

        {isFeedbackOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="bg-white dark:bg-zinc-950 border border-gray-200 dark:border-zinc-800 rounded-3xl p-6 md:p-8 max-w-lg w-full shadow-2xl relative overflow-hidden">
              <div className="flex items-center justify-between pb-4 mb-6 border-b border-gray-200 dark:border-zinc-800">
                <div>
                  <h3 className="text-xl font-bold text-gray-900 dark:text-white">{t.feedback.title}</h3>
                  <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5">{t.feedback.subtitleAfterSession}</p>
                </div>
                <button 
                  onClick={() => setIsFeedbackOpen(false)}
                  className="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-zinc-900 text-gray-500 dark:text-zinc-400 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleFeedbackSubmit} className="space-y-5">
                <RatingRow label={t.feedback.overall} value={ratings.overall} onChange={(val) => setRatings(p => ({ ...p, overall: val }))} />
                <RatingRow label={t.feedback.posture} value={ratings.posture} onChange={(val) => setRatings(p => ({ ...p, posture: val }))} />
                <RatingRow label={t.feedback.repetitions} value={ratings.repetitions} onChange={(val) => setRatings(p => ({ ...p, repetitions: val }))} />
                <RatingRow label={t.feedback.report} value={ratings.report} onChange={(val) => setRatings(p => ({ ...p, report: val }))} />

                <div className="space-y-1.5">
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
                    {t.common.skip}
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
            </div>
          </div>
        )}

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

  const currentTarget = menu?.exercises?.[currentExerciseIndex];

  return (
    <div className="min-h-screen w-full bg-white dark:bg-black text-gray-900 dark:text-white p-4 md:p-6 font-sans grid grid-cols-1 lg:grid-cols-[1fr_320px] xl:grid-cols-[320px_1fr_320px] grid-rows-none lg:grid-rows-[minmax(0,1fr)_300px] xl:grid-rows-1 gap-4 lg:gap-6 relative overflow-hidden selection:bg-blue-500/30 transition-colors duration-300">
      <div className="absolute inset-0 z-0 pointer-events-none opacity-20" style={{ backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(37, 99, 235, 0.08) 10px, rgba(37, 99, 235, 0.08) 20px)' }} />

      {/* Left Panel – Exercise list */}
      <div className="order-3 lg:order-2 xl:order-1 lg:col-start-1 lg:col-end-2 lg:row-start-2 lg:row-end-3 xl:col-start-1 xl:col-end-2 xl:row-start-1 xl:row-end-2 bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm rounded-3xl border border-gray-200 dark:border-zinc-800 shadow-sm p-4 md:p-6 flex flex-col h-[350px] lg:h-[300px] xl:h-[calc(100vh-3rem)] overflow-hidden relative z-10">
        <div className="flex items-center gap-3 mb-6 md:mb-8 shrink-0">
          <Link href="/client" className="p-2 bg-gray-100 dark:bg-zinc-900 rounded-full hover:bg-gray-200 dark:hover:bg-zinc-800 transition-colors border border-gray-200 dark:border-zinc-800">
            <ArrowLeft className="w-5 h-5 text-gray-500 dark:text-zinc-400" />
          </Link>
          <div>
            <h2 className="font-bold text-lg text-gray-900 dark:text-white">{t.training.todaysProtocol}</h2>
            <div className="text-xs text-gray-500 dark:text-zinc-500 font-medium">{menu ? t.training.sessionActive : t.training.selectProgram}</div>
          </div>
          <button
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="ml-auto p-2 bg-gray-100 dark:bg-zinc-900 hover:bg-gray-200 dark:hover:bg-zinc-800 rounded-full transition-colors border border-gray-200 dark:border-zinc-800"
            aria-label={t.common.toggleDarkMode}
          >
            {mounted && theme === 'dark' ? (
              <Sun className="w-5 h-5 text-zinc-400" />
            ) : (
              <Moon className="w-5 h-5 text-gray-500" />
            )}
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

        <div className="flex-1 overflow-y-auto pr-2 space-y-3 custom-scrollbar">
          {showMenuPicker && !menu ? (
            <div className="space-y-3">
              <div className="text-[10px] font-bold uppercase tracking-widest text-gray-500 dark:text-zinc-500 mb-2">{t.training.assignedPrograms}</div>
              {availableMenus.length === 0 ? (
                <div className="text-center py-8 text-gray-500 dark:text-zinc-500 italic text-xs">{t.training.noPrograms}</div>
              ) : (
                availableMenus.map((m: any) => (
                  <button key={m.id} onClick={() => selectMenu(m.id)} className="w-full p-4 bg-gray-100 dark:bg-zinc-900 hover:bg-blue-50 dark:hover:bg-blue-900/30 border border-gray-200 dark:border-zinc-800 hover:border-blue-500 rounded-2xl text-left transition-all group">
                    <div className="font-bold text-gray-900 dark:text-white group-hover:text-blue-500 dark:group-hover:text-blue-400 transition-colors text-sm">{m.name || format(t.training.programNumber, { id: m.id.substring(0, 6).toUpperCase() })}</div>
                    <div className="text-[10px] text-gray-500 dark:text-zinc-500 uppercase tracking-widest mt-1">{format(t.training.exercisesCount, { count: m.exercises?.length || 0 })}</div>
                  </button>
                ))
              )}
            </div>
          ) : (
            menu?.exercises?.map((ex: any, idx: number) => {
              const isCurrent = idx === currentExerciseIndex;
              const isCompleted = idx < currentExerciseIndex;
              return (
                <div key={idx} className={`p-4 rounded-2xl border transition-all ${isCurrent ? 'bg-blue-600 border-blue-500 shadow-lg scale-100 text-white' : isCompleted ? 'bg-gray-50 dark:bg-zinc-900/50 border-gray-200 dark:border-zinc-800 opacity-50' : 'bg-gray-100 dark:bg-zinc-900 border-gray-200 dark:border-zinc-800 text-gray-600 dark:text-zinc-400'}`}>
                  <div className="flex justify-between items-start">
                    <div className="flex-1">
                      <div className="text-xs font-bold uppercase tracking-widest mb-1 opacity-80">{format(t.training.setNumber, { n: ex.set_index || 1 })}</div>
                      <div className="font-bold text-base md:text-lg mb-2 leading-tight flex items-center gap-2">
                        {formatExerciseName(ex.name)}
                        <span className="text-[8px] bg-gray-200 dark:bg-zinc-800/50 px-1.5 py-0.5 rounded-full text-gray-600 dark:text-zinc-300">{getExerciseCategory(ex.name)}</span>
                      </div>
                      <div className="flex justify-between items-center text-sm font-medium">
                        <span className={isCurrent ? "text-blue-100" : "text-gray-500 dark:text-zinc-500"}>{format(t.training.target, { reps: ex.reps })}</span>
                        <span className={isCurrent ? "text-blue-100" : "text-gray-500 dark:text-zinc-500"}>{ex.weight} {t.common.kg.toLowerCase()}</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Center Panel – Video Feed */}
      <div className="order-1 lg:order-1 xl:order-2 lg:col-start-1 lg:col-end-2 lg:row-start-1 lg:row-end-2 xl:col-start-2 xl:col-end-3 xl:row-start-1 xl:row-end-2 flex-1 bg-white dark:bg-zinc-950 border border-gray-200 dark:border-zinc-800 rounded-3xl overflow-hidden relative shadow-2xl flex flex-col z-10 min-h-[400px] lg:min-h-0">
        <div className="absolute top-4 left-4 right-4 flex flex-wrap items-start justify-between gap-2 z-10">
          <div className="bg-white/80 dark:bg-black/60 backdrop-blur-md px-3 py-1.5 md:px-4 md:py-2 rounded-xl border border-gray-200 dark:border-zinc-800 text-gray-900 dark:text-white">
            <div className="text-[8px] md:text-[10px] font-bold uppercase tracking-widest text-gray-500 dark:text-zinc-400 mb-0.5">{t.training.activeMovement}</div>
            <div className="font-bold tracking-wide flex items-center gap-2 text-sm md:text-base">
              {formatExerciseName(stats.exercise)}
              {stats.exercise && <span className="text-[8px] bg-gray-200 dark:bg-zinc-800 px-2 py-0.5 rounded-full text-gray-600 dark:text-zinc-300">{getExerciseCategory(stats.exercise)}</span>}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={postureMode}
              onChange={(e) => {
                const mode = e.target.value as 'auto' | 'standing' | 'sitting';
                setPostureMode(mode);
                if (harRef.current) {
                  harRef.current.setPostureMode(mode);
                }
              }}
              className="bg-white/80 dark:bg-black/60 backdrop-blur-md border border-gray-200 dark:border-zinc-800 text-gray-900 dark:text-white text-[10px] md:text-xs font-bold uppercase tracking-widest rounded-full px-3 py-1.5 md:px-4 md:py-2 h-10 outline-none cursor-pointer hover:bg-gray-50 dark:hover:bg-zinc-900 transition-colors"
              aria-label="Posture Mode"
            >
              <option value="auto">Posture: Auto</option>
              <option value="standing">Standing</option>
              <option value="sitting">Sitting</option>
            </select>
            {heartRate > 0 && (
              <div className="bg-white/80 dark:bg-black/60 backdrop-blur-md px-3 py-2 md:px-4 md:py-3 h-10 rounded-xl border border-red-500 flex items-center gap-2 md:gap-3">
                <Heart className="w-5 h-5 md:w-7 md:h-7 text-red-500 animate-pulse" />
                <span className="font-mono font-black text-gray-900 dark:text-white text-2xl md:text-3xl leading-none">{heartRate}</span>
                <span className="text-xs md:text-sm font-bold text-red-500 dark:text-red-300 hidden sm:inline uppercase tracking-widest mt-1">{t.training.bpm}</span>
              </div>
            )}
            {!isHrConnected && heartRate === 0 && (
              <button onClick={connectHeartRateMonitor} className="bg-green-700 hover:bg-green-600 text-white px-3 py-1.5 md:px-4 md:py-2 h-10 rounded-full text-[10px] md:text-xs font-bold uppercase tracking-widest flex items-center gap-1 md:gap-2 transition-colors">
                <Heart className="w-4 h-4" /> <span className="hidden sm:inline">{t.training.connectHr}</span>
              </button>
            )}
            {!isStarted && !isLoading && menu && (
              <button onClick={() => { setIsStarted(true); sessionStartTime.current = Date.now(); }} className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-1.5 md:px-8 md:py-3 h-10 rounded-full font-bold uppercase tracking-widest text-xs md:text-sm flex items-center gap-2 shadow-xl hover:scale-105 transition-all">
                <PlayCircle className="w-4 h-4 md:w-5 md:h-5" /> <span className="hidden sm:inline">{t.training.startTracking}</span>
              </button>
            )}
          </div>
        </div>

        {isResting && (
          <div className="absolute inset-0 z-20 bg-black/80 backdrop-blur-md flex flex-col items-center justify-center text-white">
            <div className="text-sm font-bold uppercase tracking-widest text-blue-500 mb-4">{t.training.restPeriod}</div>
            <div className="text-6xl md:text-8xl font-black tabular-nums tracking-tighter mb-8">{restTimer}s</div>
            <button onClick={() => setIsResting(false)} className="px-6 py-3 bg-zinc-800 hover:bg-zinc-700 rounded-full text-sm font-bold uppercase tracking-widest transition-colors">{t.training.skipRest}</button>
          </div>
        )}

        {feedbackMsg && isStarted && !isResting && (
          <div className="absolute bottom-10 left-1/2 -translate-x-1/2 z-20 w-[90%] max-w-md">
            <div className={`p-3 md:p-4 rounded-2xl shadow-2xl border backdrop-blur-md flex items-center justify-center text-center ${isWarning ? 'bg-red-900/80 border-red-500 text-white' : 'bg-green-900/80 border-green-500 text-white'}`}>
              <span className="font-bold text-sm md:text-lg">{feedbackMsg}</span>
            </div>
          </div>
        )}

        <div className="flex-1 relative bg-black">
          {isLoading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center z-10">
              <RefreshCcw className="w-8 h-8 text-blue-500 animate-spin mb-4" />
              <div className="text-zinc-500 text-xs md:text-sm font-bold uppercase tracking-widest">{t.training.warmingUp}</div>
            </div>
          )}
          <video ref={videoRef} className="absolute inset-0 w-full h-full object-contain -scale-x-100 opacity-60" playsInline muted />
          <canvas ref={canvasRef} className="absolute inset-0 w-full h-full object-contain" />
        </div>
      </div>

      {/* Right Panel */}
      <div className="order-2 lg:order-3 xl:order-3 lg:col-start-2 lg:col-end-3 lg:row-start-1 lg:row-end-3 xl:col-start-3 xl:col-end-4 xl:row-start-1 xl:row-end-2 w-full flex flex-col gap-4 relative z-10 h-auto lg:h-[calc(100vh-3rem)]">
        <div className="bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm rounded-3xl p-4 md:p-6 border border-gray-200 dark:border-zinc-800 shadow-sm text-center flex flex-col justify-center shrink-0">
          <div className="text-[10px] md:text-xs font-bold uppercase tracking-widest text-gray-500 dark:text-zinc-500 mb-2">{t.training.currentReps}</div>
          <div className="text-5xl md:text-7xl font-black text-blue-500 tracking-tighter leading-none mb-2">{Math.max(0, stats.reps - repsOffset)}</div>
          {currentTarget && <div className="text-gray-500 dark:text-zinc-400 font-bold uppercase tracking-widest text-xs md:text-sm">{format(t.training.targetSlash, { reps: currentTarget.reps })}</div>}
        </div>

        {currentTarget && (
          <div className="bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm rounded-3xl p-3 md:p-4 border border-gray-200 dark:border-zinc-800 shadow-sm text-center flex flex-col items-center justify-center shrink-0">
            <div className="text-[10px] md:text-xs font-bold uppercase tracking-widest text-gray-500 dark:text-zinc-500 mb-2">{t.training.exerciseDemo}</div>
            <div className="w-full h-48 md:h-64 relative rounded-2xl overflow-hidden bg-black flex items-center justify-center border border-gray-200 dark:border-zinc-800">
              <img
                src={getGifUrl(currentTarget.name)}
                alt="Exercise demonstration"
                className="max-h-full max-w-full object-contain rounded-xl"
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = 'none';
                  const parent = (e.target as HTMLImageElement).parentElement;
                  if (parent && !parent.querySelector('.gif-fallback-inline')) {
                    const fallback = document.createElement('div');
                    fallback.className = 'gif-fallback-inline text-xs text-gray-500 dark:text-zinc-500 p-4 text-center';
                    fallback.innerText = t.training.animationUnavailable;
                    parent.appendChild(fallback);
                  }
                }}
              />
            </div>
          </div>
        )}

        <div className="bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm rounded-3xl p-4 md:p-6 border border-gray-200 dark:border-zinc-800 shadow-sm flex-1 flex flex-col min-h-[250px]">
          <div className="text-[10px] md:text-xs font-bold uppercase tracking-widest text-gray-500 dark:text-zinc-500 mb-4 text-center">
            Current Activity
          </div>
          
          <div className="flex-1 flex flex-col items-center justify-center min-h-0">
            <div className="relative flex items-center justify-center mb-6">
              <div className={`w-20 h-20 md:w-24 md:h-24 rounded-full absolute animate-ping opacity-20 ${stats.status?.toLowerCase().includes('sit') ? 'bg-purple-500' : 'bg-blue-500'}`}></div>
              <div className={`w-14 h-14 md:w-16 md:h-16 rounded-full border-4 flex items-center justify-center z-10 bg-gray-200 dark:bg-zinc-900 shadow-xl transition-colors ${stats.status?.toLowerCase().includes('sit') ? 'border-purple-500 text-purple-500' : 'border-blue-500 text-blue-500'}`}>
                <ActivityIcon className="w-6 h-6 md:w-8 md:h-8" />
              </div>
            </div>
            
            <div className={`text-2xl md:text-3xl font-black uppercase tracking-widest text-center transition-colors ${stats.status?.toLowerCase().includes('sit') ? 'text-purple-500 dark:text-purple-400' : 'text-blue-500 dark:text-blue-400'}`}>
              {stats.status || 'Monitoring...'}
            </div>

            {stats.feedback && (
              <div className="text-gray-500 dark:text-zinc-500 text-[10px] md:text-xs mt-4 uppercase tracking-widest text-center px-4 font-bold">
                {stats.feedback}
              </div>
            )}
          </div>
        </div>

        {isStarted && (
          <button onClick={() => { if (window.confirm(t.training.confirmFinish)) finishWorkout(); }} disabled={isSaving} className="w-full shrink-0 group px-4 py-3 md:px-6 md:py-4 bg-white/80 dark:bg-zinc-950/80 hover:bg-red-50 dark:hover:bg-red-900/40 border border-gray-200 dark:border-zinc-800 hover:border-red-500 rounded-3xl transition-all flex items-center justify-between backdrop-blur-sm shadow-sm disabled:opacity-50">
            <div className="text-left">
              <p className="text-[10px] font-bold text-gray-500 dark:text-zinc-500 group-hover:text-red-500 dark:group-hover:text-red-300 uppercase tracking-widest">{t.training.endSession}</p>
              <p className="text-xs md:text-sm font-black text-gray-900 dark:text-white group-hover:text-red-600 dark:group-hover:text-red-100">{t.training.finishWorkout}</p>
            </div>
            <div className="w-8 h-8 md:w-10 md:h-10 rounded-xl bg-gray-100 dark:bg-zinc-900 group-hover:bg-red-500 flex items-center justify-center transition-colors">
              <RefreshCcw size={16} className="text-gray-500 dark:text-zinc-500 group-hover:text-white md:w-[18px] md:h-[18px]" />
            </div>
          </button>
        )}
      </div>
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