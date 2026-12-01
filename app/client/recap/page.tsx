'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { 
  Download, FileText, Sparkles, Clock, Dumbbell, Target, Loader2, ArrowLeft, 
  Activity as ActivityIcon, Heart, Sun, Moon, LineChart, Eye, EyeOff,
  ZoomIn, ZoomOut, RotateCcw, Activity, Globe
} from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import { useTheme } from 'next-themes';
import { useLanguage, LanguageProvider } from '@/lib/i18n/LanguageContext';
import { format } from '@/lib/i18n/translations';

// --- EXERCISE CONFIGURATIONS & MAPPINGS ---
type ExerciseCategory = 'upper_body' | 'lower_body' | 'full_body';

export interface ExerciseConfig {
  name: string;
  category: ExerciseCategory;
  phase_type: 'start_down' | 'start_up';
  dynamic_angles: { [key: string]: [number, number] };
  detection?: {
    shoulder_static?: [number, number];
    shoulder_down?: [number, number];
    hip_static?: [number, number];
  };
  static_angles?: { [key: string]: number };
  requires_full_body?: boolean;   
  requires_front_view?: boolean;  
  wrist_distance?: [number, number];
}

const EXERCISE_CONFIGS: { [key: string]: ExerciseConfig } = {
    // ========== UPPER BODY ==========
    bicep_curl: {
        name: "Bicep Curl",
        category: 'upper_body',
        phase_type: 'start_down',
        detection: { shoulder_static: [0, 30] },
        dynamic_angles: {
        'elbow_down': [140, 180],   
        'elbow_up': [0, 85],     
        'shoulder_down': [0, 30],   
        'shoulder_up': [0, 60]      
        },
        static_angles: { shoulder_r: 15, shoulder_l: 15 },
        requires_full_body: false,
        wrist_distance: [0, 0.3]
    },
    hammer_curl: {
        name: "Hammer Curl",
        category: 'upper_body',
        phase_type: 'start_down',
        detection: { shoulder_static: [0, 30] },
        dynamic_angles: {
            elbow_down: [140, 180],
            elbow_up: [0, 85],
            shoulder_down: [0, 30],
            shoulder_up: [0, 60]
        },
        static_angles: { shoulder_r: 15, shoulder_l: 15 },
        requires_full_body: false,
        wrist_distance: [0, 0.2]
    },
    overhead_press: {
        name: "Overhead Press",     
        category: 'upper_body',
        phase_type: 'start_down',
        detection: { shoulder_down: [50, 120] },
        dynamic_angles: {
        elbow_down: [70, 130],  
        shoulder_down: [0, 90],
        elbow_up: [135, 180],   
        shoulder_up: [150, 180]
        },
        static_angles: { hip_r: 165, hip_l: 165 },
        requires_full_body: false,
        wrist_distance: [0, 0.3]
    },
    lateral_raises: {
        name: "Lateral Raises",
        category: 'upper_body',
        phase_type: 'start_down',
        detection: { shoulder_static: [0, 30] },
        dynamic_angles: {
        shoulder_down: [0, 90],    
        elbow_down: [160, 180],
        shoulder_up: [75, 105],
        elbow_up: [160, 180]
        },
        static_angles: { elbow_r: 165, elbow_l: 165 },
        requires_full_body: false
    },
    front_raise: {
        name: "Front Raise",
        category: 'upper_body',
        phase_type: 'start_down',
        detection: {},
        dynamic_angles: {
            shoulder_down: [0, 40],
            shoulder_up: [50, 100],
            elbow_down: [130, 180],
            elbow_up: [130, 180]
        },
        static_angles: {},
        requires_full_body: false
    },
    up_right: {
        name: "Up Right",
        category: 'upper_body',
        phase_type: 'start_down',
        detection: { shoulder_static: [0, 30] },
        dynamic_angles: {
            elbow_down: [130, 180],
            elbow_up: [75, 115],
            shoulder_down: [0, 45],
            shoulder_up: [66, 150]
        },
        static_angles: { shoulder_r: 15, shoulder_l: 15 },
        requires_full_body: false,
        wrist_distance: [0, 0.3]
    },
    high_pull: {
        name: "High Pull",
        category: 'full_body', 
        phase_type: 'start_down',
        detection: { shoulder_static: [0, 30] },
        dynamic_angles: {
        elbow_down: [125, 180],   
        elbow_up: [15, 100],        
        shoulder_down: [40, 80],    
        hip_down: [130, 165],     
        hip_up: [150, 180]        
        },
        static_angles: { shoulder_r: 15, shoulder_l: 15 },
        requires_full_body: false,
        wrist_distance: [0, 0.3]
    },

    // ========== LOWER BODY / FULL BODY ==========
    squat: {
        name: "Squat",
        category: 'lower_body',
        phase_type: 'start_up',
        detection: {},
        dynamic_angles: {
        hip_up: [120, 180],
        hip_down: [60, 120],
        knee_up: [120, 180],
        knee_down: [60, 120]   
        },
        static_angles: { shoulder_r: 20, shoulder_l: 20 },
        requires_full_body: true
    },
    sumo_squat: {
        name: "Sumo Squat",
        category: 'lower_body',
        phase_type: 'start_up',
        detection: {},
        dynamic_angles: {
            hip_up: [145, 180],
            hip_down: [65, 110],
            knee_up: [145, 180],
            knee_down: [75, 115],
            shoulder_up: [10, 40],
            shoulder_down: [10, 40]
        },
        static_angles: { shoulder_r: 20, shoulder_l: 20 },
        requires_full_body: true,
        requires_front_view: true
    },
    deadlift: {
        name: "Deadlift",
        category: 'full_body',
        phase_type: 'start_up',   
        detection: {},
        dynamic_angles: {
        hip_down: [35, 65], 
        hip_up: [150, 180],
        knee_down: [50, 135],
        knee_up: [150, 180] 
        },
        static_angles: { elbow_r: 170, elbow_l: 170 },
        requires_full_body: true
    },
    sumo_deadlift: {
        name: "Sumo Deadlift",
        category: 'full_body',
        phase_type: 'start_down',
        detection: {},
        dynamic_angles: {
            hip_down: [70, 120],
            hip_up: [145, 180],
            knee_down: [125, 170],
            knee_up: [150, 180],
            shoulder_down: [0, 70],
            shoulder_up: [0, 70]
        },
        static_angles: { 
            shoulder_r: 20, 
            shoulder_l: 20, 
            elbow_r: 170, 
            elbow_l: 170 
        },
        requires_full_body: true
    },
    lunges: {
        name: "Lunges",
        category: 'lower_body',
        phase_type: 'start_up',
        detection: {},
        dynamic_angles: {
        knee_up: [150, 180],        
        knee_down: [60, 120],      
        hip_up: [150, 180],       
        hip_down: [60, 120]       
        },
        static_angles: {},
        requires_full_body: true
    },
    side_lunges: {
        name: "Side Lunges",
        category: 'lower_body',
        phase_type: 'start_up',
        detection: {},
        dynamic_angles: {
        knee_up: [140, 180],       
        knee_down: [90, 140],    
        hip_up: [150, 180],        
        hip_down: [90, 150]    
        },
        static_angles: { shoulder_r: 20, shoulder_l: 20 },
        requires_full_body: true
    },
    dumbbell_thruster: {
        name: "Dumbbell Thruster",
        category: 'full_body',
        phase_type: 'start_up',  
        detection: { shoulder_static: [20, 40] },
        dynamic_angles: {
            hip_down: [70, 120],
            knee_down: [70, 120],
            hip_up: [150, 180],
            knee_up: [150, 180],
            elbow_down: [0, 85],
            elbow_up: [140, 180],
            shoulder_down: [0, 60],
            shoulder_up: [100, 180]
        },
        static_angles: { shoulder_r: 15, shoulder_l: 15 },
        requires_full_body: true,
        wrist_distance: [0, 0.3]
    },
    dumbbell_push_clean_jerk: {
        name: "Dumbbell Push Clean and Jerk",
        category: 'full_body',
        phase_type: 'start_down',
        detection: {},
        dynamic_angles: {
        'clean_elbow_down': [140, 180], 
        'clean_elbow_up': [50, 110],      
        'clean_knee_down': [140, 180],  
        'clean_knee_up': [110, 150],    
        'jerk_elbow_down': [50, 110],     
        'jerk_elbow_up': [140, 180],      
        'jerk_knee_down': [130, 170],     
        'jerk_knee_up': [150, 180],      
        'hip_down': [140, 180],       
        'hip_up': [150, 180]          
        },
        static_angles: { shoulder_r: 15, shoulder_l: 15 },
        requires_full_body: true
    },
    dumbbell_push_jerk: {
        name: "Dumbbell Push Jerk",
        category: 'full_body',
        phase_type: 'start_down',
        detection: {},
        dynamic_angles: {
        elbow_down: [45, 145],    
        knee_down: [110, 160],     
        elbow_up: [125, 180],       
        knee_up: [140, 180]        
        },
        static_angles: { shoulder_r: 15, shoulder_l: 15 },
        requires_full_body: true
    }
};

const getImportantJoints = (exerciseKey: string): string[] => {
  const cleanKey = exerciseKey.toLowerCase().trim();
  const config = EXERCISE_CONFIGS[cleanKey];
  const joints = new Set<string>();
  if (config) {
    Object.keys(config.dynamic_angles).forEach(key => {
      if (key.includes('elbow')) { joints.add('elbow_r'); joints.add('elbow_l'); }
      if (key.includes('shoulder')) { joints.add('shoulder_r'); joints.add('shoulder_l'); }
      if (key.includes('hip')) { joints.add('hip_r'); joints.add('hip_l'); }
      if (key.includes('knee')) { joints.add('knee_r'); joints.add('knee_l'); }
    });
  }
  return joints.size > 0 ? Array.from(joints) : ['elbow_r', 'shoulder_r', 'hip_r', 'knee_r'];
};

const filterImportantKeypoints = (frames: any[], exerciseKey: string) => {
  const importantJoints = new Set(getImportantJoints(exerciseKey));
  
  return frames.map(frame => {
      // 1. Filter Keypoints array
      const filteredKeypoints = frame.keypoints?.filter((kp: any) => importantJoints.has(kp.name));
      
      // 2. Filter Angles object
      const filteredAngles: any = {};
      if (frame.angles) {
          Object.keys(frame.angles).forEach(key => {
              if (importantJoints.has(key)) filteredAngles[key] = frame.angles[key];
          });
      }

      // 3. Filter Positions object
      const filteredPositions: any = {};
      if (frame.positions) {
          Object.keys(frame.positions).forEach(key => {
              if (importantJoints.has(key)) filteredPositions[key] = frame.positions[key];
          });
      }

      return {
          ...frame,
          keypoints: filteredKeypoints,
          angles: Object.keys(filteredAngles).length > 0 ? filteredAngles : undefined,
          positions: Object.keys(filteredPositions).length > 0 ? filteredPositions : undefined
      };
  });
};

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

function ReportContent() {
  const searchParams = useSearchParams();
  const id = searchParams.get('id');
  const router = useRouter();
  const { user } = useAuth();
  const { language, setLanguage, t } = useLanguage();

  const [detailedSession, setDetailedSession] = useState<any | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(true);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isGeneratingLLM, setIsGeneratingLLM] = useState(false);
  const [llmSummary, setLlmSummary] = useState<string | null>(null);

  // Graphic & Telemetry states
  const [showGraphic, setShowGraphic] = useState(false);
  const [telemetryData, setTelemetryData] = useState<any>(null);
  const [isLoadingTelemetry, setIsLoadingTelemetry] = useState(false);

  // Zoom state: one independent zoom level per graph
  const [zoomLevels, setZoomLevels] = useState<Record<string, number>>({});
  const getZoom = (graphId: string) => zoomLevels[graphId] ?? 1;
  const setZoom = (graphId: string, value: number) =>
    setZoomLevels(prev => ({ ...prev, [graphId]: Math.min(4, Math.max(1, value)) }));

  // Zoom toolbar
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

  // Theme State
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const formatExerciseName = (key: string) => {
    if (!key) return t.common.unknown;
    const cleanKey = key.toLowerCase().trim();
    if ((t.exerciseNames as any)[cleanKey]) {
      return (t.exerciseNames as any)[cleanKey];
    }
    return key.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  };

  useEffect(() => {
    if (!id) {
      setIsLoadingDetail(false);
      return;
    }
    setIsLoadingDetail(true);
    fetch(`/api/recap/${id}`)
      .then(res => res.json())
      .then(data => {
        setDetailedSession(data);
        const feedback = data.sessionSummary?.llmOverallFeedback || data.summary?.llmOverallFeedback;
        if (feedback) setLlmSummary(feedback);
      })
      .catch(err => {
        console.error("Failed to fetch details:", err);
      })
      .finally(() => {
        setIsLoadingDetail(false);
      });
  }, [id]);

  const toggleGraphicView = async () => {
    if (!showGraphic && !telemetryData && id) {
      setIsLoadingTelemetry(true);
      try {
        const res = await fetch(`/api/recap/${id}?telemetry=true`);
        if (!res.ok) throw new Error(t.recap.telemetryLoadFailed);
        const data = await res.json();
        setTelemetryData(data);
      } catch (e) {
        console.error("Error loading telemetry graphics:", e);
        alert(t.recap.telemetryLoadFailed);
      } finally {
        setIsLoadingTelemetry(false);
      }
    }
    setShowGraphic(!showGraphic);
  };

  const generateAISummary = async () => {
    if (!id) return;
    setIsGeneratingLLM(true);
    try {
      const res = await fetch('/api/recap/llm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recapId: id })
      });
      if (!res.ok) throw new Error(format(t.recap.serverError, { status: res.status }));
      const data = await res.json();
      if (data.success) setLlmSummary(data.summary);
      else alert(data.error || t.training.aiSummaryFailed);
    } catch (e: any) {
      console.error(e);
      alert(e.message);
    } finally {
      setIsGeneratingLLM(false);
    }
  };

  const getSafeExercises = (session: any) => {
    if (!session) return [];
    if (session.exerciseSummary?.length > 0) return session.exerciseSummary;
    if (session.exercise_summary?.length > 0) return session.exercise_summary;
    if (session.sessionSummary?.exercises?.length > 0) return session.sessionSummary.exercises;
    if (session.summary?.exercises?.length > 0) return session.summary.exercises;
    if (session.exercise_data?.length > 0) return session.exercise_data;
    if (session.details?.length > 0) return session.details;
    return [];
  };

  const downloadReport = async () => {
    if (!detailedSession || !id) return;
    setIsDownloading(true);
    try {
      const res = await fetch(`/api/recap/${id}?telemetry=true`);
      const fullData = await res.json();

      const rawDate = fullData.completedAt || fullData.created_at || detailedSession.completedAt || detailedSession.created_at;
      const dateObj = rawDate ? new Date(rawDate) : new Date();
      const dateString = dateObj.toLocaleString();

      let reportContent = `=======================================\n`;
      reportContent += `       ${t.recap.report.title}\n`;
      reportContent += `=======================================\n`;
      reportContent += `${t.recap.report.patientId} : ${user?.id || t.common.unknown}\n`;
      reportContent += `${t.recap.report.sessionDate}    : ${dateString}\n`;
      reportContent += `${t.recap.report.sessionId}      : ${detailedSession.id || 'N/A'}\n`;
      reportContent += `---------------------------------------\n\n`;

      const finalAnalysis = llmSummary || fullData.sessionSummary?.llmOverallFeedback || fullData.summary?.llmOverallFeedback || fullData.sessionSummary?.llm_analysis;
      if (finalAnalysis) {
        reportContent += `${t.recap.report.aiSection}\n`;
        reportContent += `---------------------------------------\n`;
        reportContent += `${finalAnalysis}\n\n`;
      }

      const blob = new Blob([reportContent], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const safeDateISO = dateObj.toISOString().split('T')[0];
      link.href = url;
      link.download = format(t.recap.report.fileName, { date: safeDateISO });
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error("Export error:", e);
      alert(t.recap.downloadFailed);
    } finally {
      setIsDownloading(false);
    }
  };

  if (isLoadingDetail) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-black flex flex-col items-center justify-center transition-colors duration-300">
        <div className="w-12 h-12 border-4 border-gray-200 dark:border-zinc-800 border-t-blue-500 rounded-full animate-spin mb-4"></div>
        <div className="text-gray-500 dark:text-zinc-500 text-xs font-bold uppercase tracking-widest animate-pulse">{t.common.loading}</div>
      </div>
    );
  }

  if (!detailedSession) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-black flex flex-col items-center justify-center text-gray-900 dark:text-white transition-colors duration-300">
        <p className="text-gray-500 dark:text-zinc-400 mb-4">{t.recap.notFound}</p>
        <Link href="/client" className="text-blue-500 hover:text-blue-400 flex items-center gap-2">
          <ArrowLeft className="w-4 h-4" /> {t.common.backToDashboard}
        </Link>
      </div>
    );
  }

  const displayExercises = getSafeExercises(detailedSession);
  const displayLLM = llmSummary || detailedSession.sessionSummary?.llmOverallFeedback || detailedSession.summary?.llmOverallFeedback || detailedSession.sessionSummary?.llm_analysis;
  const hrSummary = detailedSession.heart_rate_summary || detailedSession.heartRateSummary;

  // --- GROUP TELEMETRY DATA BY EXERCISE TYPE FOR MULTI-LINE GRAPHS ---
  const rawExercises = telemetryData?.exercise_data || telemetryData?.details || [];
  const rawHrSamples = telemetryData?.heart_rate_samples || telemetryData?.hr_samples || [];

  const exercisesGrouped = rawExercises.reduce((acc: any, ex: any) => {
    const rawName = ex.exerciseName || ex.name || 'unknown';
    if (!acc[rawName]) acc[rawName] = { name: rawName, frames: [], startTime: Infinity, endTime: 0 };
    
    let frames = ex.repetitions ? ex.repetitions.flatMap((r: any) => r.frames || []) : (ex.frames || []);
    
    // Apply Filtering logic immediately when data is processed for rendering/storage
    frames = filterImportantKeypoints(frames, rawName);

    if (frames.length > 0) {
       acc[rawName].frames = acc[rawName].frames.concat(frames);
       const firstTime = frames[0].timestamp || 0;
       const lastTime = frames[frames.length - 1].timestamp || 0;
       if (firstTime < acc[rawName].startTime) acc[rawName].startTime = firstTime;
       if (lastTime > acc[rawName].endTime) acc[rawName].endTime = lastTime;
    }
    return acc;
  }, {});

  const groupedExerciseKeys = Object.keys(exercisesGrouped);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-[#0a0a0a] text-gray-900 dark:text-white p-4 md:p-8 font-sans pb-32 transition-colors duration-300">
      <div className="max-w-4xl mx-auto">
        {/* Header Section */}
        <div className="mb-8">
          <Link href="/client" className="inline-flex items-center gap-2 text-gray-500 dark:text-zinc-500 hover:text-gray-900 dark:hover:text-white transition-colors text-sm font-medium mb-6">
            <ArrowLeft className="w-4 h-4" /> {t.common.backToDashboard}
          </Link>
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 md:w-14 md:h-14 rounded-2xl bg-blue-100 dark:bg-blue-600/20 flex items-center justify-center text-blue-600 dark:text-blue-500 border border-blue-200 dark:border-blue-500/30 shadow-inner shrink-0">
                <FileText className="w-6 h-6 md:w-7 md:h-7" />
              </div>
              <div>
                <h1 className="text-2xl md:text-3xl font-bold tracking-tight">{t.recap.sessionReport}</h1>
                <p className="text-gray-500 dark:text-zinc-400 text-sm mt-1 flex items-center gap-1.5">
                  <Clock className="w-4 h-4" />
                  {new Date(detailedSession.completedAt || detailedSession.created_at || new Date()).toLocaleString()}
                </p>
              </div>
            </div>
            
            <div className="flex items-center gap-3 flex-wrap">
              <button 
                onClick={toggleGraphicView} 
                disabled={isLoadingTelemetry}
                className="bg-purple-50 dark:bg-purple-600/10 hover:bg-purple-100 dark:hover:bg-purple-600/20 border border-purple-200 dark:border-purple-500/30 text-purple-700 dark:text-purple-300 px-4 py-2.5 rounded-xl font-bold tracking-wide uppercase transition-all flex items-center justify-center gap-2 text-xs md:text-sm shadow-sm disabled:opacity-50"
              >
                {isLoadingTelemetry ? <Loader2 className="w-4 h-4 animate-spin" /> : (showGraphic ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />)}
                {showGraphic ? t.recap.hideGraphic : t.recap.showGraphic}
              </button>

              <button 
                onClick={downloadReport} 
                disabled={isDownloading} 
                className="bg-white dark:bg-zinc-900 hover:bg-gray-100 dark:hover:bg-zinc-800 border border-gray-200 dark:border-zinc-700 text-gray-900 dark:text-white px-5 py-2.5 rounded-xl font-bold tracking-widest uppercase transition-all flex items-center justify-center gap-2 text-xs md:text-sm shadow-sm disabled:opacity-50"
              >
                {isDownloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                {isDownloading ? t.recap.exporting : t.recap.downloadTxt}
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
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                className="w-10 h-10 bg-white dark:bg-zinc-900 hover:bg-gray-100 dark:hover:bg-zinc-800 border border-gray-200 dark:border-zinc-700 rounded-xl transition-all shadow-sm flex items-center justify-center"
                aria-label={t.common.toggleDarkMode}
              >
                {mounted && theme === 'dark' ? <Sun className="w-5 h-5 text-zinc-400" /> : <Moon className="w-5 h-5 text-gray-600" />}
              </button>
            </div>
          </div>
        </div>

        {/* TELEMETRY GRAPHIC SECTION: EXERCISE-SPECIFIC LINE GRAPHS */}
        {showGraphic && (
          <div className="mb-8 bg-zinc-900/90 text-white border border-purple-500/30 p-6 rounded-[24px] shadow-2xl backdrop-blur-sm space-y-8">
            <div className="flex items-center gap-2">
              <LineChart className="w-5 h-5 text-purple-400" />
              <h2 className="text-purple-400 text-xs font-bold uppercase tracking-widest">{t.training.recap.telemetryTitle}</h2>
            </div>

            {groupedExerciseKeys.map(key => {
              const exData = exercisesGrouped[key];
              const importantJoints = getImportantJoints(key);
              
              const hrPoints = rawHrSamples
                  .filter((s: any) => s.timestamp >= exData.startTime && s.timestamp <= exData.endTime)
                  .map((s: any, idx: number) => ({ x: idx, y: Number(s.bpm || s.hr || 0) }))
                  .filter((p: any) => p.y > 0);
              
              const hrMin = hrPoints.length ? Math.min(...hrPoints.map((p:any) => p.y)) - 5 : 60;
              const hrMax = hrPoints.length ? Math.max(...hrPoints.map((p:any) => p.y)) + 5 : 180;

              return (
                <div key={key} className="p-5 bg-black/60 rounded-xl border border-zinc-800 space-y-6">
                  <h3 className="text-base font-bold text-white uppercase tracking-wider flex items-center gap-2 border-b border-zinc-800 pb-3">
                    <Activity className="w-4 h-4 text-purple-400" /> {formatExerciseName(key)}
                  </h3>
                  
                  {/* 1. HEART RATE LINE GRAPH */}
                  <div className="space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <h4 className="text-[11px] text-red-400 font-bold uppercase tracking-wider flex items-center gap-1.5">
                        <Heart className="w-3.5 h-3.5" /> {t.training.recap.hrTrajectory}
                      </h4>
                      {hrPoints.length > 0 && renderZoomControls(`hr-${key}`, 'text-red-400')}
                    </div>
                    {hrPoints.length > 0 ? (
                      <div className="relative pl-8 pb-4 pt-1 pr-2">
                        <div className="absolute left-0 top-1 bottom-4 w-7 flex flex-col justify-between text-[9px] font-mono text-zinc-400 text-right pr-1 select-none">
                          <span>{hrMax}</span>
                          <span>{Math.round((hrMin + hrMax)/2)}</span>
                          <span>{hrMin}</span>
                        </div>
                        <div className="w-full overflow-x-auto border-l border-b border-zinc-700/80 scrollbar-thin">
                           <div className="h-28 relative" style={{ width: `${getZoom(`hr-${key}`) * 100}%` }}>
                               <svg className="w-full h-full overflow-visible" viewBox={`0 0 ${Math.max(hrPoints.length - 1, 1)} 100`} preserveAspectRatio="none">
                                  <polyline
                                    fill="none"
                                    stroke="#ef4444"
                                    strokeWidth="2"
                                    vectorEffect="non-scaling-stroke"
                                    points={hrPoints.map((p: any) => `${p.x},${100 - (((p.y - hrMin) / (hrMax - hrMin || 1)) * 100)}`).join(' ')}
                                  />
                               </svg>
                           </div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-zinc-500 italic py-2">{t.training.recap.noHrSamples}</p>
                    )}
                  </div>

                  {/* 2. IMPORTANT KEYPOINTS MOVEMENT LINE GRAPH */}
                  <div className="space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <h4 className="text-[11px] text-purple-400 font-bold uppercase tracking-wider">
                        {t.training.recap.keypointAngles}
                      </h4>
                      {exData.frames.length > 0 && renderZoomControls(`angle-${key}`, 'text-purple-400')}
                    </div>

                    {/* Legend */}
                    <div className="flex flex-wrap gap-2.5">
                       {importantJoints.map(joint => (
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
                                 {importantJoints.map(joint => {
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
            {groupedExerciseKeys.length === 0 && <p className="text-zinc-500 text-sm italic py-4">{t.recap.noTelemetry}</p>}
          </div>
        )}

        <div className="space-y-8">
          {/* AI SECTION */}
          <div className="bg-white dark:bg-zinc-950 border border-gray-200 dark:border-zinc-800 p-6 rounded-[24px] relative overflow-hidden shadow-lg transition-colors">
            <div className="absolute inset-0 pointer-events-none opacity-5 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-blue-500/20 via-transparent to-transparent"></div>
            <div className="relative z-10 flex flex-col md:flex-row md:items-start justify-between gap-6">
              <div className="flex-1">
                <div className="text-xs uppercase tracking-[0.15em] text-blue-600 dark:text-blue-400 font-bold flex items-center gap-2 mb-3">
                  <Sparkles className="w-4 h-4" />
                  {t.recap.aiAnalysis}
                </div>
                <div className="text-sm text-gray-600 dark:text-zinc-400/90 italic leading-relaxed whitespace-pre-wrap">
                  {displayLLM || t.recap.aiPlaceholder}
                </div>
              </div>
              {!displayLLM && (
                <button onClick={generateAISummary} disabled={isGeneratingLLM} className="shrink-0 bg-blue-600 hover:bg-blue-500 text-white px-5 py-3 rounded-xl text-xs font-bold uppercase tracking-wide disabled:opacity-50 transition-all flex items-center justify-center gap-2">
                  {isGeneratingLLM ? <Loader2 className="w-4 h-4 animate-spin"/> : null}
                  {isGeneratingLLM ? t.recap.analyzingTelemetry : t.recap.generateAiReport}
                </button>
              )}
            </div>
          </div>

          {/* HEART RATE SECTION */}
          {hrSummary && (
            <div className="bg-red-50 dark:bg-red-950/10 border border-red-100 dark:border-red-900/30 p-6 rounded-[24px] shadow-xl flex flex-col gap-4 backdrop-blur-sm transition-colors">
              <div className="flex items-center gap-2">
                <Heart className="w-5 h-5 text-red-500" />
                <h2 className="text-red-600 dark:text-red-400 text-[12px] font-bold uppercase tracking-widest">{t.training.recap.hrAnalysis}</h2>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div className="bg-white dark:bg-zinc-950/50 rounded-xl p-4 text-center border border-red-100 dark:border-red-900/20">
                  <div className="text-[10px] uppercase tracking-widest text-red-500/80 dark:text-red-500/70">{t.training.recap.avgBpm}</div>
                  <div className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{hrSummary.avg || '—'}</div>
                </div>
                <div className="bg-white dark:bg-zinc-950/50 rounded-xl p-4 text-center border border-red-100 dark:border-red-900/20">
                  <div className="text-[10px] uppercase tracking-widest text-red-500/80 dark:text-red-500/70">{t.training.recap.maxBpm}</div>
                  <div className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{hrSummary.max || '—'}</div>
                </div>
                <div className="bg-white dark:bg-zinc-950/50 rounded-xl p-4 text-center border border-red-100 dark:border-red-900/20">
                  <div className="text-[10px] uppercase tracking-widest text-red-500/80 dark:text-red-500/70">{t.training.recap.minBpm}</div>
                  <div className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{hrSummary.min || '—'}</div>
                </div>
              </div>
              {hrSummary.sampleCount && (
                <div className="text-center text-xs text-gray-500 dark:text-zinc-500">
                  {format(t.recap.hrBasedOn, { count: hrSummary.sampleCount })}
                </div>
              )}

              {/* Per-exercise heart rate */}
              {hrSummary.byExercise && Object.keys(hrSummary.byExercise).length > 0 && (
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-widest text-gray-500 dark:text-zinc-500 mb-3">{t.training.recap.hrByExercise}</div>
                  <div className="grid grid-cols-1 gap-4">
                    {Object.entries(hrSummary.byExercise).map(([exName, s]: [string, any]) => (
                      <div key={exName} className="bg-white dark:bg-zinc-950/50 rounded-xl p-4 border border-red-100 dark:border-red-900/20">
                        <div className="flex items-center justify-between mb-3">
                          <span className="font-bold text-sm text-gray-900 dark:text-white">{formatExerciseName(exName)}</span>
                          <span className="text-[10px] text-gray-500 dark:text-zinc-500 font-mono">
                            {format(t.training.recap.samples, { count: s?.sampleCount ?? 0 })}
                          </span>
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

              {/* Zone Analysis */}
              {hrSummary.zoneAnalysis && hrSummary.zoneAnalysis.length > 0 && (
                <div className="bg-white dark:bg-zinc-950/50 rounded-xl p-4 border border-red-100 dark:border-red-900/20">
                  <h3 className="text-xs font-bold text-red-500 dark:text-red-400 uppercase tracking-widest mb-2">{t.recap.hrZones}</h3>
                  <div className="space-y-1">
                    {hrSummary.zoneAnalysis.map((zone: any, idx: number) => (
                      <div key={idx} className="flex justify-between text-sm">
                        <span className="text-gray-600 dark:text-zinc-400">{zone.name}</span>
                        <span className="font-mono text-gray-900 dark:text-white">
                          {format(t.recap.minutes, { value: zone.durationMinutes })}
                        </span>
                      </div>
                    ))}
                  </div>
                  {hrSummary.sensorWarning && (
                    <p className="text-xs text-yellow-600 dark:text-yellow-500 mt-3">
                      {t.recap.sensorWarning}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* EXERCISE DETAILS */}
          <div>
            <div className="text-xs text-gray-500 dark:text-zinc-500 font-bold uppercase tracking-[0.15em] mb-4 px-1">
              {t.recap.detailedLog}
            </div>
            <div className="space-y-4">
              {displayExercises.map((ex: any, idx: number) => {
                const rawExerciseName = ex.exerciseName || ex.name || 'Unknown Exercise';
                const exerciseName = formatExerciseName(rawExerciseName);
                const repsDone = ex.repsDone || ex.reps || 0;
                const correctReps = ex.correctReps || 0;
                const repsImprovement = ex.repsImprovement || 0;
                const weight = ex.weight || 0;
                const score = Number(ex.score || ex.precalculatedMetrics?.avgScore || 0).toFixed(1);
                const frameCount = ex.ui_summary?.total_frames || (Array.isArray(ex.repetitions) ? ex.repetitions.flatMap((r: any) => r.frames || []).length : 0);
                const duration = ex.ui_summary?.duration_seconds || (frameCount > 0 ? (frameCount / 10).toFixed(1) : "0.0");
                
                return (
                  <div key={idx} className="bg-white dark:bg-zinc-950 rounded-[24px] p-5 md:p-6 border border-gray-200 dark:border-zinc-800/60 shadow-md relative overflow-hidden transition-all hover:border-gray-300 dark:hover:border-zinc-700/80">
                    <div className="flex items-center gap-4 mb-6">
                      <div className="w-10 h-10 rounded-full bg-gray-100 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 flex items-center justify-center text-gray-500 dark:text-zinc-400 text-sm font-bold shrink-0 shadow-inner">{idx + 1}</div>
                      <div className="flex items-center gap-3">
                        <h4 className="text-gray-900 dark:text-white font-bold text-xl">{exerciseName}</h4>
                        <span className="bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-900/60 text-[10px] font-bold px-2.5 py-1 rounded-md uppercase tracking-wider">
                          {t.common.set} {ex.set || ex.set_index || 1}
                        </span>
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-3 gap-3 md:gap-4 mb-3 md:mb-4">
                      <div className="bg-gray-50 dark:bg-[#0f0f0f] rounded-2xl p-4 border border-gray-200 dark:border-zinc-800/50 text-center flex flex-col items-center justify-center">
                        <div className="flex items-center gap-1 text-[10px] md:text-xs uppercase tracking-[0.1em] text-gray-500 dark:text-zinc-500 mb-1.5"><Clock className="w-3.5 h-3.5" /> {t.recap.duration}</div>
                        <div className="font-mono text-gray-900 dark:text-white text-lg md:text-xl">{duration}s</div>
                      </div>
                      <div className="bg-gray-50 dark:bg-[#0f0f0f] rounded-2xl p-4 border border-gray-200 dark:border-zinc-800/50 text-center flex flex-col items-center justify-center">
                        <div className="flex items-center gap-1 text-[10px] md:text-xs uppercase tracking-[0.1em] text-gray-500 dark:text-zinc-500 mb-1.5"><Dumbbell className="w-3.5 h-3.5" /> {t.common.load}</div>
                        <div className="font-mono text-gray-900 dark:text-white text-lg md:text-xl">{weight} <span className="text-xs text-gray-500 dark:text-zinc-500">{t.common.kg.toLowerCase()}</span></div>
                      </div>
                      <div className="bg-blue-50 dark:bg-blue-950/10 rounded-2xl p-4 border border-blue-200 dark:border-blue-900/30 text-center flex flex-col items-center justify-center">
                        <div className="flex items-center gap-1 text-[10px] md:text-xs uppercase tracking-[0.1em] text-blue-600 dark:text-blue-500/80 mb-1.5 font-medium"><Target className="w-3.5 h-3.5" /> {t.common.score}</div>
                        <div className="font-mono text-blue-600 dark:text-blue-400 text-lg md:text-xl font-bold">{score}</div>
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-3 gap-3 md:gap-4">
                      <div className="bg-gray-50 dark:bg-[#0f0f0f] rounded-2xl p-4 md:p-5 border border-gray-200 dark:border-zinc-800/50 text-center flex flex-col items-center justify-center">
                        <div className="flex items-center gap-1 text-[10px] md:text-xs uppercase tracking-[0.1em] text-gray-500 dark:text-zinc-500 mb-2"><ActivityIcon className="w-3.5 h-3.5" /> {t.recap.totalReps}</div>
                        <div className="font-bold text-gray-900 dark:text-white text-2xl md:text-3xl">{repsDone}</div>
                      </div>
                      <div className="bg-green-50 dark:bg-[#05130a] rounded-2xl p-4 md:p-5 border border-green-200 dark:border-[#0a2915] text-center flex flex-col items-center justify-center">
                        <div className="text-[10px] md:text-xs uppercase tracking-[0.1em] text-green-600 dark:text-[#22c55e] mb-2 font-medium">{t.recap.correct}</div>
                        <div className="font-bold text-green-600 dark:text-[#22c55e] text-2xl md:text-3xl">{correctReps}</div>
                      </div>
                      <div className="bg-orange-50 dark:bg-[#1a0c05] rounded-2xl p-4 md:p-5 border border-orange-200 dark:border-[#33180a] text-center flex flex-col items-center justify-center">
                        <div className="text-[10px] md:text-xs uppercase tracking-[0.1em] text-orange-600 dark:text-[#f97316] mb-2 font-medium">{t.recap.toImprove}</div>
                        <div className="font-bold text-orange-600 dark:text-[#f97316] text-2xl md:text-3xl">{repsImprovement}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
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

export default function ClientReportPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-gray-50 dark:bg-black flex flex-col items-center justify-center transition-colors duration-300">
        <div className="w-12 h-12 border-4 border-gray-200 dark:border-zinc-800 border-t-blue-500 rounded-full animate-spin mb-4"></div>
        <div className="text-gray-500 dark:text-zinc-500 text-xs font-bold uppercase tracking-widest animate-pulse">Loading Report...</div>
      </div>
    }>
      <LanguageProvider>
        <ReportContent />
      </LanguageProvider>
    </Suspense>
  );
}

export interface Landmark {
    x: number;
    y: number;
    z: number;
    visibility?: number;
}

export interface AnglesDict {
    [key: string]: number;
}

export type FormValidationResult = {
    valid: boolean;
    feedback: string[];
};