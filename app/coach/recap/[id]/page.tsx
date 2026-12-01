'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { 
  ArrowLeft, Calendar, User, Clock, CheckCircle, Download, 
  Loader2, Sparkles, Activity, Heart, Sun, Moon, LineChart, Eye, EyeOff,
  ZoomIn, ZoomOut, RotateCcw, Globe
} from 'lucide-react';
import Link from 'next/link';
import { useTheme } from 'next-themes';
import { useLanguage, LanguageProvider } from '@/lib/i18n/LanguageContext';
import { format } from '@/lib/i18n/translations';

// --- EXERCISE CONFIGURATIONS & MAPPINGS (used only by the graphs) ---
type ExerciseCategory = 'upper_body' | 'lower_body' | 'full_body';

interface ExerciseConfig {
  name: string;
  category: ExerciseCategory;
  phase_type: 'start_down' | 'start_up';
  dynamic_angles: { [key: string]: [number, number] };
}

const EXERCISE_CONFIGS: { [key: string]: ExerciseConfig } = {
  bicep_curl: { name: "Bicep Curl", category: 'upper_body', phase_type: 'start_down', dynamic_angles: { 'elbow_down': [140, 180], 'elbow_up': [0, 85], 'shoulder_down': [0, 30], 'shoulder_up': [0, 60] } },
  hammer_curl: { name: "Hammer Curl", category: 'upper_body', phase_type: 'start_down', dynamic_angles: { elbow_down: [140, 180], elbow_up: [0, 85], shoulder_down: [0, 30], shoulder_up: [0, 60] } },
  overhead_press: { name: "Overhead Press", category: 'upper_body', phase_type: 'start_down', dynamic_angles: { elbow_down: [70, 130], shoulder_down: [0, 90], elbow_up: [135, 180], shoulder_up: [150, 180] } },
  lateral_raises: { name: "Lateral Raises", category: 'upper_body', phase_type: 'start_down', dynamic_angles: { shoulder_down: [0, 90], elbow_down: [160, 180], shoulder_up: [75, 105], elbow_up: [160, 180] } },
  front_raise: { name: "Front Raise", category: 'upper_body', phase_type: 'start_down', dynamic_angles: { shoulder_down: [0, 40], shoulder_up: [50, 100], elbow_down: [130, 180], elbow_up: [130, 180] } },
  up_right: { name: "Up Right", category: 'upper_body', phase_type: 'start_down', dynamic_angles: { elbow_down: [130, 180], elbow_up: [75, 115], shoulder_down: [0, 45], shoulder_up: [66, 150] } },
  high_pull: { name: "High Pull", category: 'full_body', phase_type: 'start_down', dynamic_angles: { elbow_down: [125, 180], elbow_up: [15, 100], shoulder_down: [40, 80], hip_down: [130, 165], hip_up: [150, 180] } },
  squat: { name: "Squat", category: 'lower_body', phase_type: 'start_up', dynamic_angles: { hip_up: [120, 180], hip_down: [60, 120], knee_up: [120, 180], knee_down: [60, 120] } },
  sumo_squat: { name: "Sumo Squat", category: 'lower_body', phase_type: 'start_up', dynamic_angles: { hip_up: [145, 180], hip_down: [65, 110], knee_up: [145, 180], knee_down: [75, 115], shoulder_up: [10, 40], shoulder_down: [10, 40] } },
  deadlift: { name: "Deadlift", category: 'full_body', phase_type: 'start_up', dynamic_angles: { hip_down: [35, 65], hip_up: [150, 180], knee_down: [50, 135], knee_up: [150, 180] } },
  sumo_deadlift: { name: "Sumo Deadlift", category: 'full_body', phase_type: 'start_down', dynamic_angles: { hip_down: [70, 120], hip_up: [145, 180], knee_down: [125, 170], knee_up: [150, 180], shoulder_down: [0, 70], shoulder_up: [0, 70] } },
  lunges: { name: "Lunges", category: 'lower_body', phase_type: 'start_up', dynamic_angles: { knee_up: [150, 180], knee_down: [60, 120], hip_up: [150, 180], hip_down: [60, 120] } },
  side_lunges: { name: "Side Lunges", category: 'lower_body', phase_type: 'start_up', dynamic_angles: { knee_up: [140, 180], knee_down: [90, 140], hip_up: [150, 180], hip_down: [90, 150] } },
  dumbbell_thruster: { name: "Dumbbell Thruster", category: 'full_body', phase_type: 'start_up', dynamic_angles: { hip_down: [70, 120], knee_down: [70, 120], hip_up: [150, 180], knee_up: [150, 180], elbow_down: [0, 85], elbow_up: [140, 180], shoulder_down: [0, 60], shoulder_up: [100, 180] } },
  dumbbell_push_clean_jerk: { name: "Dumbbell Push Clean and Jerk", category: 'full_body', phase_type: 'start_down', dynamic_angles: { 'clean_elbow_down': [140, 180], 'clean_elbow_up': [50, 110], 'clean_knee_down': [140, 180], 'clean_knee_up': [110, 150], 'jerk_elbow_down': [50, 110], 'jerk_elbow_up': [140, 180], 'jerk_knee_down': [130, 170], 'jerk_knee_up': [150, 180], 'hip_down': [140, 180], 'hip_up': [150, 180] } },
  dumbbell_push_jerk: { name: "Dumbbell Push Jerk", category: 'full_body', phase_type: 'start_down', dynamic_angles: { elbow_down: [45, 145], knee_down: [110, 160], elbow_up: [125, 180], knee_up: [140, 180] } }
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

// Convert DB/display variants to canonical translation key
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

export default function RecapDetailPage() {
  return (
    <LanguageProvider>
      <RecapDetailPageInner />
    </LanguageProvider>
  );
}

function RecapDetailPageInner() {
  const params = useParams();
  const router = useRouter();
  const [recap, setRecap] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const { language, setLanguage, t } = useLanguage();
  const [isDownloading, setIsDownloading] = useState(false);
  const [isGeneratingLLM, setIsGeneratingLLM] = useState(false);
  const [aiSummary, setAiSummary] = useState<string | null>(null);

  // Graphic & Telemetry states
  const [showGraphic, setShowGraphic] = useState(false);
  const [telemetryData, setTelemetryData] = useState<any>(null);
  const [isLoadingTelemetry, setIsLoadingTelemetry] = useState(false);

  // Zoom state: one independent zoom level per graph (keyed like "hr-bicep_curl" / "angle-bicep_curl")
  const [zoomLevels, setZoomLevels] = useState<Record<string, number>>({});
  const getZoom = (graphId: string) => zoomLevels[graphId] ?? 1;
  const setZoom = (graphId: string, value: number) =>
    setZoomLevels(prev => ({ ...prev, [graphId]: Math.min(4, Math.max(1, value)) }));

  // Zoom toolbar rendered separately for every graph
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

  // Theme setup
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const formatExerciseName = (key: string) => {
    if (!key) return t.common.unknown;
    const canonical = normalizeExerciseKey(key);
    if ((t.exerciseNames as any)[canonical]) return (t.exerciseNames as any)[canonical];
    return key.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  };

  useEffect(() => {
    if (!params.id) return;
    async function fetchRecap() {
      try {
        const res = await fetch(`/api/recap/${params.id}`);
        if (!res.ok) throw new Error('Failed to fetch');
        const data = await res.json();
        setRecap(data);
        const feedback = data.sessionSummary?.llmOverallFeedback || data.summary?.llmOverallFeedback;
        if (feedback) setAiSummary(feedback);
      } catch (err) {
        console.error(err);
      } finally {
        setIsLoading(false);
      }
    }
    fetchRecap();
  }, [params.id]);

  const toggleGraphicView = async () => {
    if (!showGraphic && !telemetryData) {
      setIsLoadingTelemetry(true);
      try {
        const res = await fetch(`/api/recap/${params.id}?telemetry=true`);
        if (!res.ok) throw new Error('Failed to fetch telemetry graphics');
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
    if (!recap) return;
    setIsGeneratingLLM(true);
    try {
      const res = await fetch('/api/recap/llm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recapId: recap.id })
      });
      if (!res.ok) throw new Error(format(t.recap.serverError, { status: res.status }));
      const data = await res.json();
      if (data.success) setAiSummary(data.summary);
      else alert(data.error || t.training.aiSummaryFailed);
    } catch (e: any) {
      console.error(e);
      alert(e.message);
    } finally {
      setIsGeneratingLLM(false);
    }
  };

  // Note: the exported TXT file keeps its internal English schema intentionally
  // (clinical/CSV data) — we only translate the visible UI in this page.
  const downloadReport = async () => {
    if (!recap) return;
    setIsDownloading(true);
    try {
      const res = await fetch(`/api/recap/${recap.id}?telemetry=true`);
      const fullData = await res.json();
      
      const exercisesList = fullData.exerciseSummary || fullData.sessionSummary?.exercises || fullData.summary?.exercises || [];
      const mongoData = fullData.exercise_data || fullData.details || [];
      const hrSamples = fullData.heart_rate_samples || fullData.heartRateSamples || fullData.hr_samples || [];
      const gaitData = fullData.gaitData || fullData.gait_data || null;
      const romData = fullData.romData || fullData.rom_data || null;
      
      const gaitSummary = fullData.gaitSummary || fullData.gait_summary || null;
      const romSummary = fullData.romSummary || fullData.rom_summary || null;
      const hrSummary = fullData.heart_rate_summary || fullData.heartRateSummary;

      const date = new Date(recap.completedAt || new Date()).toLocaleString();

      let reportContent = `=================================================================================\n`;
      reportContent += `                         ${t.recap.report.title}\n`;
      reportContent += `=================================================================================\n`;
      reportContent += `${t.recap.report.patientId} : ${recap.userId || t.common.unknown}\n`;
      reportContent += `${t.recap.report.sessionDate}    : ${date}\n`;
      reportContent += `${t.recap.report.sessionId}      : ${recap.id}\n`;
      reportContent += `---------------------------------------------------------------------------------\n\n`;

      // 1. AI SESSION ANALYSIS
      if (aiSummary) {
        reportContent += `${t.recap.report.aiSection}\n`;
        reportContent += `---------------------------------------------------------------------------------\n`;
        reportContent += `${aiSummary}\n\n`;
      }

      // 2. COMPLETE SUMMARIZED DATA
      if (hrSummary || gaitSummary || romSummary || (exercisesList && exercisesList.length > 0)) {
        reportContent += `${t.recap.report.summarySection}\n`;
        reportContent += `---------------------------------------------------------------------------------\n`;
        
        if (hrSummary) {
          reportContent += `${t.recap.report.hrSummary}\n`;
          reportContent += `  * ${t.recap.report.avgBpm} : ${hrSummary.avg || 'N/A'}\n`;
          reportContent += `  * ${t.recap.report.maxBpm} : ${hrSummary.max || 'N/A'}\n`;
          reportContent += `  * ${t.recap.report.minBpm} : ${hrSummary.min || 'N/A'}\n`;
          reportContent += `  * ${t.recap.report.sampleCount}: ${hrSummary.sampleCount || 'N/A'}\n`;
          
          if (hrSummary.zoneAnalysis && hrSummary.zoneAnalysis.length > 0) {
            reportContent += `  * ${t.recap.report.hrZones}\n`;
            hrSummary.zoneAnalysis.forEach((zone: any) => {
              reportContent += `    - ${zone.name}: ${zone.durationMinutes} min\n`;
            });
          }
          if (hrSummary.sensorWarning) {
            reportContent += `  * ${t.recap.report.sensorWarning}\n`;
          }
          reportContent += `\n`;
        }

        if (gaitSummary) {
          reportContent += `${t.recap.report.gaitSummary}\n`;
          reportContent += `  * ${t.recap.report.cadence}        : ${gaitSummary.cadence || 'N/A'} steps/min\n`;
          reportContent += `  * ${t.recap.report.strideLength}  : ${gaitSummary.stride_length || 'N/A'} cm\n`;
          reportContent += `  * ${t.recap.report.symmetryIndex} : ${gaitSummary.symmetry_index || 'N/A'}%\n\n`;
        }

        if (romSummary) {
          reportContent += `${t.recap.report.romSummary}\n`;
          reportContent += `  * ${t.recap.report.primaryJoint}  : ${romSummary.primary_joint || 'N/A'}\n`;
          reportContent += `  * ${t.recap.report.maxExtension}  : ${romSummary.max_extension || 'N/A'}°\n`;
          reportContent += `  * ${t.recap.report.maxFlexion}    : ${romSummary.max_flexion || 'N/A'}°\n\n`;
        }

        if (exercisesList && exercisesList.length > 0) {
          reportContent += `${t.recap.report.exercisesLog}\n`;
          reportContent += `SET | EXERCISE | REPS | CORRECT | IMPROVE | WEIGHT | SCORE | FRAMES | DURATION\n`;
          reportContent += `---------------------------------------------------------------------------------\n`;
          exercisesList.forEach((ex: any) => {
            const rawName = ex.name || ex.exerciseName || 'UNKNOWN';
            const exerciseName = formatExerciseName(rawName);
            const framesCount = ex.ui_summary?.total_frames || ex.total_frames || 0;
            const estDuration = ex.ui_summary?.duration_seconds || (framesCount / 10).toFixed(1);
            const repsDone = (ex.repsDone !== undefined || ex.reps !== undefined) ? (ex.repsDone || ex.reps) : 'N/A';
            const correctReps = ex.correctReps !== undefined ? ex.correctReps : 'N/A';
            const repsImprovement = ex.repsImprovement || 0;
            reportContent += `${ex.set || ex.set_index || 1} | ${exerciseName.toUpperCase()} | ${repsDone} | ${correctReps} | ${repsImprovement} | ${ex.weight || 0}kg | ${Number(ex.score || 0).toFixed(1)}/100 | ${framesCount} | ${estDuration}s\n`;
          });
          reportContent += `\n`;
        }
      }

      // 3. ASCII / TEXT GRAPHIC REPRESENTATION
      if (hrSamples && hrSamples.length > 0) {
        reportContent += `${t.recap.report.graphicSection}\n`;
        reportContent += `---------------------------------------------------------------------------------\n`;
        reportContent += `${t.recap.report.sparkline}\n`;
        const bpmValues = hrSamples.map((s: any) => s.bpm || s.hr || 0);
        const minBpm = Math.min(...bpmValues);
        const maxBpm = Math.max(...bpmValues);
        const sparkChars = [' ', '▂', '▃', '▄', '▅', '▆', '▇', '█'];
        
        const step = Math.max(1, Math.floor(bpmValues.length / 40));
        let sparkline = '';
        for (let i = 0; i < bpmValues.length; i += step) {
          const val = bpmValues[i];
          const norm = maxBpm === minBpm ? 0 : (val - minBpm) / (maxBpm - minBpm);
          const charIdx = Math.min(sparkChars.length - 1, Math.floor(norm * sparkChars.length));
          sparkline += sparkChars[charIdx];
        }
        reportContent += `[Min: ${minBpm} BPM] ${sparkline} [Max: ${maxBpm} BPM]\n\n`;
      }

      // 4. RAW TELEMETRY DATA STREAMS
      reportContent += `=================================================================================\n`;
      reportContent += `${t.recap.report.rawSection}\n`;
      reportContent += `${t.recap.report.rawHint}\n`;
      reportContent += `=================================================================================\n\n`;

      if (mongoData && mongoData.length > 0) {
        reportContent += `--- A. SPATIAL POSE KEYPOINTS TELEMETRY ---\n`;
        reportContent += `Exercise,Set,Rep,Timestamp_Sec,Joint_Name,Angle_Degrees,Position_X,Position_Y,Position_Z\n`;
        
        mongoData.forEach((ex: any) => {
          const rawExName = ex.name || ex.exerciseName || 'Unknown';
          const exName = formatExerciseName(rawExName).replace(/,/g, '');
          const setNum = ex.set || ex.set_index || 1;

          if (ex.repetitions) {
            ex.repetitions.forEach((rep: any) => {
              const repNum = rep.repNumber || 1;
              if (rep.frames) {
                rep.frames.forEach((frame: any) => {
                  if (frame.keypoints) {
                    frame.keypoints.forEach((kp: any) => {

                      const angle = kp.angle !== null && kp.angle !== undefined ? kp.angle : '';
                      const px = kp.position?.x !== null && kp.position?.x !== undefined ? kp.position.x : '';
                      const py = kp.position?.y !== null && kp.position?.y !== undefined ? kp.position.y : '';
                      const pz = kp.position?.z !== null && kp.position?.z !== undefined ? kp.position.z : '';
                      reportContent += `${exName},${setNum},${repNum},${frame.timestamp},${kp.name},${angle},${px},${py},${pz}\n`;
                    });
                  }
                });
              }
            });
          } else if (ex.repDetails) {
            ex.repDetails.forEach((frame: any) => {
              const joints = Array.from(new Set([...Object.keys(frame.positions || {}), ...Object.keys(frame.angles || {})]));
              joints.forEach(joint => {

                const angle = frame.angles?.[joint] ?? '';
                const pos = frame.positions?.[joint] || { x: '', y: '', z: '' };
                reportContent += `${exName},${setNum},1,${frame.timestamp},${joint},${angle},${pos.x},${pos.y},${pos.z}\n`;
              });
            });
          }
        });
        reportContent += `\n`;
      }

      if (hrSamples && hrSamples.length > 0) {
        reportContent += `--- B. RAW HEART RATE TELEMETRY SAMPLES ---\n`;
        reportContent += `Timestamp,BPM\n`;
        hrSamples.forEach((sample: any) => {
          reportContent += `${sample.timestamp || sample.time || ''},${sample.bpm || sample.hr || ''}\n`;
        });
        reportContent += `\n`;
      }

      if (gaitData && Array.isArray(gaitData) && gaitData.length > 0) {
        reportContent += `--- C. RAW GAIT TELEMETRY ---\n`;
        reportContent += `Timestamp,Left_Step_Time,Right_Step_Time,Foot_Clearance\n`;
        gaitData.forEach((g: any) => {
          reportContent += `${g.timestamp || ''},${g.left_step_time || ''},${g.right_step_time || ''},${g.foot_clearance || ''}\n`;
        });
        reportContent += `\n`;
      }

      if (romData && Array.isArray(romData) && romData.length > 0) {
        reportContent += `--- D. RAW ROM TELEMETRY ---\n`;
        reportContent += `Timestamp,Joint,Angle_Deg\n`;
        romData.forEach((r: any) => {
          reportContent += `${r.timestamp || ''},${r.joint || ''},${r.angle || ''}\n`;
        });
        reportContent += `\n`;
      }

      const blob = new Blob([reportContent], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const safeDateISO = new Date(recap.completedAt || new Date()).toISOString().split('T')[0];
      link.href = url;
      link.download = format(t.recap.report.fileName, { date: safeDateISO });
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error(e);
      alert(t.recap.downloadFailed);
    } finally {
      setIsDownloading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-white dark:bg-black flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  if (!recap) {
    return (
      <div className="min-h-screen bg-white dark:bg-black flex flex-col items-center justify-center text-gray-500 dark:text-zinc-500">
        <p className="mb-4">{t.recap.notFound}</p>
        <Link href="/coach/dashboard" className="text-blue-500 hover:underline">{t.common.returnToDashboard}</Link>
      </div>
    );
  }

  const { summary, sessionSummary, menu } = recap;
  const exercises = recap.exerciseSummary || sessionSummary?.exercises || summary?.exercises || [];
  const hrSummary = recap.heart_rate_summary || recap.heartRateSummary;
  const isCompleted = sessionSummary?.completed ?? recap.isCompleted ?? true;
  const durationSecs = sessionSummary?.session_duration ?? recap.sessionDuration ?? 0;
  const durationMins = Math.floor(durationSecs / 60);
  const durationRemainder = durationSecs % 60;
  const durationDisplay = durationMins > 0 ? `${durationMins}m ${durationRemainder}s` : `${durationRemainder}s`;

  // --- GROUP TELEMETRY DATA BY EXERCISE TYPE (for the graphs) ---
  const rawExercises = telemetryData?.exercise_data || telemetryData?.details || [];
  const rawHrSamples = telemetryData?.heart_rate_samples || telemetryData?.hr_samples || [];

  const exercisesGrouped = rawExercises.reduce((acc: any, ex: any) => {
    const rawName = ex.exerciseName || ex.name || 'unknown';
    if (!acc[rawName]) acc[rawName] = { name: rawName, frames: [], startTime: Infinity, endTime: 0 };
    
    const frames = ex.repetitions ? ex.repetitions.flatMap((r: any) => r.frames || []) : (ex.frames || []);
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
              <h1 className="text-4xl font-light text-gray-900 dark:text-white tracking-tight mb-2">
                {t.recap.sessionReport} <span className="text-blue-500 font-bold">#{recap.id.substring(0,6).toUpperCase()}</span>
              </h1>
              <div className="flex items-center flex-wrap gap-4 text-sm text-gray-500 dark:text-zinc-500 font-medium">
                <span className="flex items-center gap-1"><Calendar className="w-4 h-4" />{new Date(recap.completedAt || recap.created_at || new Date()).toLocaleDateString()}</span>
                <span className="flex items-center gap-1 text-gray-900 dark:text-white bg-gray-100 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 px-3 py-1 rounded-full"><User className="w-4 h-4 text-blue-500" />{menu ? menu.name : format(t.recap.menuNumber, { id: recap.menuId || t.recap.freeMode })}</span>
                <span className="flex items-center gap-1"><Clock className="w-4 h-4" />{new Date(recap.completedAt || recap.created_at || new Date()).toLocaleTimeString()}</span>
                <span className="flex items-center gap-1"><Activity className="w-4 h-4" />{durationDisplay}</span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                className="p-3 bg-gray-100 dark:bg-zinc-900 hover:bg-gray-200 dark:hover:bg-zinc-800 rounded-full transition-colors border border-gray-200 dark:border-zinc-800 text-gray-600 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white"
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

        <main className="max-w-4xl mx-auto space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm p-6 rounded-2xl shadow-xl border border-gray-200 dark:border-zinc-800">
              <h2 className="text-gray-500 dark:text-zinc-500 text-[10px] font-bold uppercase tracking-widest mb-4">{t.recap.completionStatus}</h2>
              <div className="flex items-center gap-3">
                {isCompleted ? (
                  <>
                    <CheckCircle className="w-10 h-10 text-green-500" />
                    <div><div className="text-2xl font-bold text-gray-900 dark:text-white tracking-tight">{t.recap.completed}</div><div className="text-sm text-green-600 dark:text-green-500/80 font-medium">{t.recap.allFinished}</div></div>
                  </>
                ) : (
                  <>
                    <Activity className="w-10 h-10 text-orange-500" />
                    <div><div className="text-2xl font-bold text-gray-900 dark:text-white tracking-tight">{t.recap.incomplete}</div><div className="text-sm text-orange-600 dark:text-orange-500/80 font-medium">{t.recap.endedEarly}</div></div>
                  </>
                )}
              </div>
            </div>

            {/* SHOW GRAPHIC BUTTON */}
            <button 
              onClick={toggleGraphicView} 
              disabled={isLoadingTelemetry}
              className="bg-purple-50 dark:bg-purple-600/10 hover:bg-purple-100 dark:hover:bg-purple-600/20 backdrop-blur-sm p-6 rounded-2xl shadow-xl border border-purple-200 dark:border-purple-500/30 flex items-center justify-between group transition-all text-left disabled:opacity-50"
            >
              <div>
                <h2 className="text-purple-500 dark:text-purple-400 text-[10px] font-bold uppercase tracking-widest mb-1">{t.recap.visualization}</h2>
                <div className="text-xl font-bold text-gray-900 dark:text-white tracking-tight group-hover:text-purple-500 dark:group-hover:text-purple-400 transition-colors">
                  {showGraphic ? t.recap.hideGraphic : t.recap.showGraphic}
                </div>
                <div className="text-sm text-gray-600 dark:text-zinc-400 font-medium">{t.recap.plotDesc}</div>
              </div>
              <div className="w-12 h-12 rounded-full bg-purple-500/20 flex items-center justify-center border border-purple-500/50 group-hover:scale-110 transition-transform">
                {isLoadingTelemetry ? <Loader2 className="w-6 h-6 text-purple-500 dark:text-purple-400 animate-spin" /> : (showGraphic ? <EyeOff className="w-6 h-6 text-purple-500 dark:text-purple-400" /> : <Eye className="w-6 h-6 text-purple-500 dark:text-purple-400" />)}
              </div>
            </button>

            {/* EXPORT DATA BUTTON */}
            <button 
              onClick={downloadReport} 
              disabled={isDownloading} 
              className="bg-blue-50 dark:bg-blue-600/10 hover:bg-blue-100 dark:hover:bg-blue-600/20 backdrop-blur-sm p-6 rounded-2xl shadow-xl border border-blue-200 dark:border-blue-500/30 flex items-center justify-between group transition-all text-left disabled:opacity-50"
            >
              <div>
                <h2 className="text-blue-500 dark:text-blue-400 text-[10px] font-bold uppercase tracking-widest mb-1">{t.recap.exportData}</h2>
                <div className="text-xl font-bold text-gray-900 dark:text-white tracking-tight group-hover:text-blue-500 dark:group-hover:text-blue-400 transition-colors">
                  {isDownloading ? t.recap.exporting : t.recap.downloadTxt}
                </div>
                <div className="text-sm text-gray-600 dark:text-zinc-400 font-medium">{t.recap.exportDesc}</div>
              </div>
              <div className="w-12 h-12 rounded-full bg-blue-500/20 flex items-center justify-center border border-blue-500/50 group-hover:scale-110 transition-transform">
                {isDownloading ? <Loader2 className="w-6 h-6 text-blue-500 dark:text-blue-400 animate-spin" /> : <Download className="w-6 h-6 text-blue-500 dark:text-blue-400" />}
              </div>
            </button>
          </div>

          {/* TELEMETRY GRAPHIC SECTION: EXERCISE-SPECIFIC LINE GRAPHS */}
          {showGraphic && (
            <div className="bg-zinc-900/90 text-white border border-purple-500/30 p-6 rounded-[24px] shadow-2xl backdrop-blur-sm space-y-8">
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
                    
                    {/* 1. HEART RATE LINE GRAPH FOR THIS EXERCISE */}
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

          {/* AI SECTION */}
          <div className="bg-blue-50 dark:bg-blue-950/10 border border-blue-200 dark:border-blue-900/30 p-6 rounded-2xl shadow-xl flex flex-col gap-4 backdrop-blur-sm">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-2"><Sparkles className="w-5 h-5 text-blue-500" /><h2 className="text-blue-500 dark:text-blue-400 text-[12px] font-bold uppercase tracking-widest">{t.recap.aiAnalysis}</h2></div>
              {!aiSummary && (
                <button onClick={generateAISummary} disabled={isGeneratingLLM} className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-widest disabled:opacity-50 transition-all flex items-center justify-center gap-2 shadow-lg">
                  {isGeneratingLLM ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  {isGeneratingLLM ? t.recap.analyzingTelemetry : t.recap.generateAiReport}
                </button>
              )}
            </div>
            <div className="text-gray-700 dark:text-zinc-300 text-sm leading-relaxed">
              {aiSummary ? (
                <div className="p-4 bg-white dark:bg-zinc-950/50 rounded-xl border border-blue-200 dark:border-blue-900/20 whitespace-pre-wrap">{aiSummary}</div>
              ) : (
                <p className="text-gray-500 dark:text-zinc-500 italic">{t.recap.aiPlaceholder}</p>
              )}
            </div>
          </div>

          {/* HEART RATE SECTION */}
          {hrSummary && (
            <div className="bg-red-50 dark:bg-red-950/10 border border-red-200 dark:border-red-900/30 p-6 rounded-2xl shadow-xl flex flex-col gap-4 backdrop-blur-sm">
              <div className="flex items-center gap-2">
                <Heart className="w-5 h-5 text-red-500" />
                <h2 className="text-red-500 dark:text-red-400 text-[12px] font-bold uppercase tracking-widest">{t.training.recap.hrAnalysis}</h2>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div className="bg-white dark:bg-zinc-950/50 rounded-xl p-4 text-center border border-red-200 dark:border-red-900/20">
                  <div className="text-[10px] uppercase tracking-widest text-red-500/70">{t.training.recap.avgBpm}</div>
                  <div className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{hrSummary.avg || '—'}</div>
                </div>
                <div className="bg-white dark:bg-zinc-950/50 rounded-xl p-4 text-center border border-red-200 dark:border-red-900/20">
                  <div className="text-[10px] uppercase tracking-widest text-red-500/70">{t.training.recap.maxBpm}</div>
                  <div className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{hrSummary.max || '—'}</div>
                </div>
                <div className="bg-white dark:bg-zinc-950/50 rounded-xl p-4 text-center border border-red-200 dark:border-red-900/20">
                  <div className="text-[10px] uppercase tracking-widest text-red-500/70">{t.training.recap.minBpm}</div>
                  <div className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{hrSummary.min || '—'}</div>
                </div>
              </div>
              {hrSummary.sampleCount && (
                <div className="text-center text-xs text-gray-500 dark:text-zinc-500">{format(t.recap.hrBasedOn, { count: hrSummary.sampleCount })}</div>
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

              {/* Zone Analysis */}
              {hrSummary.zoneAnalysis && hrSummary.zoneAnalysis.length > 0 && (
                <div className="bg-white dark:bg-zinc-950/50 rounded-xl p-4 border border-red-200 dark:border-red-900/20 mt-2">
                  <h3 className="text-xs font-bold text-red-500 dark:text-red-400 uppercase tracking-widest mb-2">{t.recap.hrZones}</h3>
                  <div className="space-y-1">
                    {hrSummary.zoneAnalysis.map((zone: any, idx: number) => (
                      <div key={idx} className="flex justify-between text-sm">
                        <span className="text-gray-600 dark:text-zinc-400">{zone.name}</span>
                        <span className="font-mono text-gray-900 dark:text-white">{format(t.recap.minutes, { value: zone.durationMinutes })}</span>
                      </div>
                    ))}
                  </div>
                  {hrSummary.sensorWarning && (
                    <p className="text-xs text-yellow-600 dark:text-yellow-500 mt-3">{t.recap.sensorWarning}</p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* EXERCISE LOG */}
          <div className="bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm rounded-2xl shadow-xl border border-gray-200 dark:border-zinc-800 overflow-hidden">
            <div className="p-6 border-b border-gray-200 dark:border-zinc-800 bg-gray-50 dark:bg-zinc-900/50"><h2 className="font-bold text-gray-500 dark:text-zinc-400 uppercase text-[10px] tracking-widest">{t.recap.detailedLog}</h2></div>
            <div className="divide-y divide-gray-200 dark:divide-zinc-800/50">
              {exercises.map((ex: any, idx: number) => {
                const rawName = ex.name || ex.exerciseName || 'Unknown Exercise';
                const exerciseName = formatExerciseName(rawName);
                const jointStats = ex.precalculatedMetrics?.jointStats || [];
                const estDuration = ex.ui_summary?.duration_seconds || "0.0";
                const frameCount = ex.ui_summary?.total_frames || 0;
                const displayScore = Number(ex.score || ex.precalculatedMetrics?.avgScore || 0).toFixed(1);
                const displayWeight = ex.weight || 0;
                const repsDone = ex.repsDone || ex.reps || 0;
                const correctReps = ex.correctReps || 0;
                const repsImprovement = ex.repsImprovement || 0;
                return (
                  <div key={idx} className="p-6 flex flex-col gap-4 group hover:bg-gray-50 dark:hover:bg-zinc-900/50 transition-colors">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex items-start gap-4">
                        <div className="w-8 h-8 rounded-full bg-gray-100 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 text-gray-500 dark:text-zinc-400 flex items-center justify-center font-bold text-sm shrink-0">{idx + 1}</div>
                        <div>
                          <div className="flex items-center gap-2"><h3 className="text-lg font-bold text-gray-900 dark:text-white">{exerciseName}</h3><span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-900/50 uppercase tracking-wide">{t.common.set} {ex.set || ex.set_index || 1}</span></div>
                          <div className="flex gap-2 text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-zinc-500 mt-1"><span>{displayWeight} {t.common.kg.toLowerCase()}</span></div>
                        </div>
                      </div>
                      <div className="flex flex-col md:items-end gap-2"><span className="text-blue-500 dark:text-blue-400 text-sm font-bold bg-blue-50 dark:bg-blue-950/30 px-3 py-1 rounded-lg border border-blue-200 dark:border-blue-900/50">{format(t.recap.formScoreLabel, { score: displayScore })}</span></div>
                    </div>
                    <div className="ml-12 grid grid-cols-3 gap-3">
                      <div className="bg-gray-50 dark:bg-zinc-950 p-3 rounded-xl border border-gray-200 dark:border-zinc-800/50 flex flex-col items-center justify-center text-center"><span className="text-[10px] uppercase tracking-widest text-gray-500 dark:text-zinc-500 mb-1 flex items-center gap-1"><Activity className="w-3 h-3" /> {t.recap.totalReps}</span><span className="text-xl font-bold text-gray-900 dark:text-white">{repsDone}</span></div>
                      <div className="bg-green-50 dark:bg-green-950/10 p-3 rounded-xl border border-green-200 dark:border-green-900/30 flex flex-col items-center justify-center text-center"><span className="text-[10px] uppercase tracking-widest text-green-600 dark:text-green-500/70 mb-1">{t.recap.correct}</span><span className="text-xl font-bold text-green-600 dark:text-green-500">{correctReps}</span></div>
                      <div className="bg-orange-50 dark:bg-orange-950/10 p-3 rounded-xl border border-orange-200 dark:border-orange-900/30 flex flex-col items-center justify-center text-center"><span className="text-[10px] uppercase tracking-widest text-orange-600 dark:text-orange-500/70 mb-1">{t.recap.toImprove}</span><span className="text-xl font-bold text-orange-600 dark:text-orange-500">{repsImprovement}</span></div>
                    </div>
                    {jointStats.length > 0 ? (
                      <div className="ml-12 mt-2"><div className="text-[10px] uppercase tracking-widest text-gray-500 dark:text-zinc-500 font-bold mb-3 border-b border-gray-200 dark:border-zinc-800/50 pb-2">{t.recap.jointKinematics}</div><div className="grid grid-cols-1 sm:grid-cols-2 gap-4">{jointStats.map((js: any, jIdx: number) => (<div key={jIdx} className="bg-gray-50 dark:bg-zinc-950 p-3 rounded-xl border border-gray-200 dark:border-zinc-800/50"><div className="text-[11px] font-bold text-blue-500 dark:text-blue-400 mb-2">{js.name}</div><div className="grid grid-cols-4 gap-2"><div className="text-center"><div className="text-[9px] uppercase tracking-widest text-gray-500 dark:text-zinc-500 mb-1">{t.common.min}</div><div className="text-xs font-mono text-gray-700 dark:text-zinc-300">{js.min}°</div></div><div className="text-center border-l border-gray-200 dark:border-zinc-800/50"><div className="text-[9px] uppercase tracking-widest text-gray-500 dark:text-zinc-500 mb-1">{t.common.max}</div><div className="text-xs font-mono text-gray-700 dark:text-zinc-300">{js.max}°</div></div><div className="text-center border-l border-gray-200 dark:border-zinc-800/50"><div className="text-[9px] uppercase tracking-widest text-gray-500 dark:text-zinc-500 mb-1">{t.recap.avgUp}</div><div className="text-xs font-mono text-gray-700 dark:text-zinc-300">{js.avgUp}°</div></div><div className="text-center border-l border-gray-200 dark:border-zinc-800/50"><div className="text-[9px] uppercase tracking-widest text-gray-500 dark:text-zinc-500 mb-1">{t.recap.avgDn}</div><div className="text-xs font-mono text-gray-700 dark:text-zinc-300">{js.avgDown}°</div></div></div></div>))}</div></div>
                    ) : <div className="ml-12 mt-2 p-4 bg-gray-50 dark:bg-zinc-950/50 rounded-xl border border-gray-200 dark:border-zinc-800/50 text-center"><span className="text-xs text-gray-500 dark:text-zinc-500 italic">{t.recap.kinematicsUnavailable}</span></div>}
                    <div className="ml-12 mt-2 bg-blue-50 dark:bg-blue-950/10 border border-blue-200 dark:border-blue-900/30 p-3 rounded-lg"><div className="text-[10px] uppercase tracking-widest text-blue-500 font-bold mb-1">{t.recap.telemetrySummary}</div><div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-2"><div className="bg-white dark:bg-zinc-950 p-2 rounded flex flex-col items-center border border-gray-200 dark:border-zinc-800/30"><span className="text-[9px] uppercase tracking-wider text-gray-500 dark:text-zinc-500">{t.recap.duration}</span><span className="font-mono text-blue-500 dark:text-blue-400 mt-1">{estDuration}s</span></div><div className="bg-white dark:bg-zinc-950 p-2 rounded flex flex-col items-center border border-gray-200 dark:border-zinc-800/30"><span className="text-[9px] uppercase tracking-wider text-gray-500 dark:text-zinc-500">{t.recap.captureRate}</span><span className="font-mono text-blue-500 dark:text-blue-400 mt-1">10 FPS</span></div><div className="bg-white dark:bg-zinc-950 p-2 rounded flex flex-col items-center border border-gray-200 dark:border-zinc-800/30"><span className="text-[9px] uppercase tracking-wider text-gray-500 dark:text-zinc-500">{t.recap.spatialData}</span><span className="font-mono text-blue-500 dark:text-blue-400 mt-1">{format(t.recap.frames, { count: frameCount })}</span></div><div className="bg-white dark:bg-zinc-950 p-2 rounded flex flex-col items-center border border-gray-200 dark:border-zinc-800/30"><span className="text-[9px] uppercase tracking-wider text-gray-500 dark:text-zinc-500">{t.recap.llmAnalysis}</span><span className="font-mono text-blue-500 dark:text-blue-400 mt-1">{aiSummary ? t.recap.generated : t.recap.pending}</span></div></div></div>
                  </div>
                );
              })}
              {exercises.length === 0 && <div className="p-8 text-center text-gray-500 dark:text-zinc-500 italic">{t.recap.noExerciseDetails}</div>}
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