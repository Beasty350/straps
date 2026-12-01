import { XGBoostPredictor } from './XGBoostPredictor';
import { Landmark, EXERCISE_CONFIGS } from './ExerciseRules';
import { RehabCore } from './RehabCore';
import {
    OneEuroFilterManager,
    normalizeLandmarks
} from './MathUtils';

const LABELS = ['Standing', 'Sitting', 'Fall Detected'];

export class HARCore {
    private predictor: XGBoostPredictor;
    private rehab: RehabCore;
    private currentExercise: string | null = null;

    // Pipeline: One Euro filter -> keypoint normalization (classifier only) -> EMA (inside RepFSM)
    private oneEuroFilter: OneEuroFilterManager;
    private lastTimestamp: number = 0;
    private useOneEuroFilter = true;
    private usePostureNormalization = true;

    constructor() {
        this.predictor = new XGBoostPredictor();
        this.rehab = new RehabCore();
        this.oneEuroFilter = new OneEuroFilterManager({ minCutoff: 0.8, beta: 0.7, dCutoff: 1.0 });
    }

    public setExercise(name: string) {
        if (!name) { 
            this.currentExercise = null; 
            return; 
        }
        
        const lower = name.toLowerCase().trim();
        
        // ✅ PRIORITAS 1: SUMO SQUAT (HARUS DULUAN SEBELUM SQUAT)
        if (lower.includes('sumo_squat') || lower.includes('sumo squat')) {
            this.currentExercise = 'sumo_squat';
            console.log(`[HARCore] Set exercise to: sumo_squat`);
            return;
        }
        
        // ✅ PRIORITAS 2: SUMO DEADLIFT (HARUS DULUAN SEBELUM DEADLIFT)
        if (lower.includes('sumo_deadlift') || lower.includes('sumo deadlift')) {
            this.currentExercise = 'sumo_deadlift';
            console.log(`[HARCore] Set exercise to: sumo_deadlift`);
            return;
        }
        
        // ✅ PRIORITAS 3: SIDE LUNGES (HARUS DULUAN SEBELUM LUNGE)
        if (lower.includes('side_lunges') || lower.includes('side lunges') || lower.includes('cossack')) {
            this.currentExercise = 'side_lunges';
            console.log(`[HARCore] Set exercise to: side_lunges`);
            return;
        }

        // ✅ PRIORITAS 4: DUMBBELL PUSH CLEAN AND JERK
        if (lower.includes('clean') && (lower.includes('jerk') || lower.includes('push'))) {
            this.currentExercise = 'dumbbell_push_clean_jerk';
            console.log(`[HARCore] Set exercise to: dumbbell_push_clean_jerk`);
            return;
        }

        // ✅ PRIORITAS 5: DUMBBELL PUSH JERK
        if (lower.includes('jerk') || lower.includes('push_jerk')) {
            this.currentExercise = 'dumbbell_push_jerk';
            console.log(`[HARCore] Set exercise to: dumbbell_push_jerk`);
            return;
        }
        
        // ✅ PRIORITAS 6: FRONT RAISE
        if (lower.includes('front_raise') || lower.includes('front raise')) {
            this.currentExercise = 'front_raise';
            console.log(`[HARCore] Set exercise to: front_raise`);
            return;
        }
        
        // ✅ PRIORITAS 7: UP RIGHT
        if (lower.includes('up_right') || lower.includes('up right') || lower.includes('up-right')) {
            this.currentExercise = 'up_right';
            console.log(`[HARCore] Set exercise to: up_right`);
            return;
        }

        // ✅ PRIORITAS 8: HIGH PULL
        if (lower.includes('high_pull') || lower.includes('high pull')) {
            this.currentExercise = 'high_pull';
            console.log(`[HARCore] Set exercise to: high_pull`);
            return;
        }

        // ✅ PRIORITAS 9: DUMBBELL THRUSTER
        if (lower.includes('thruster') || lower.includes('dumbbell_thruster')) {
            this.currentExercise = 'dumbbell_thruster';
            console.log(`[HARCore] Set exercise to: dumbbell_thruster`);
            return;
        }
        
        // ✅ UPPER BODY LAINNYA
        if (lower.includes('bicep')) {
            this.currentExercise = 'bicep_curl';
            console.log(`[HARCore] Set exercise to: bicep_curl`);
            return;
        }
        if (lower.includes('hammer')) {
            this.currentExercise = 'hammer_curl';
            console.log(`[HARCore] Set exercise to: hammer_curl`);
            return;
        }
        if (lower.includes('overhead') || lower.includes('overhead_press')) {
            this.currentExercise = 'overhead_press';
            console.log(`[HARCore] Set exercise to: overhead_press`);
            return;
        }
        if (lower.includes('lateral')) {
            this.currentExercise = 'lateral_raises';
            console.log(`[HARCore] Set exercise to: lateral_raises`);
            return;
        }
        
        // ✅ LOWER BODY - SETELAH SUMO CHECK
        if (lower.includes('squat')) {
            this.currentExercise = 'squat';
            console.log(`[HARCore] Set exercise to: squat`);
            return;
        }
        if (lower.includes('deadlift')) {
            this.currentExercise = 'deadlift';
            console.log(`[HARCore] Set exercise to: deadlift`);
            return;
        }
        if (lower.includes('lunge')) {
            this.currentExercise = 'lunges';
            console.log(`[HARCore] Set exercise to: lunges`);
            return;
        }
        
        // Fallback ke pencarian otomatis
        const key = Object.keys(EXERCISE_CONFIGS).find(k => {
            const cleanKey = k.replace(/_/g, ' ');
            return lower === cleanKey || lower.includes(cleanKey);
        });

        this.currentExercise = key || null;
        console.log(`[HARCore] Set exercise to: ${this.currentExercise}`);
    }

    public resetParams() {
        this.rehab.reset();
        this.oneEuroFilter.resetAll();
        this.lastTimestamp = 0;
    }

    // Smoothing: One Euro filter only
    private applySmoothing(landmarks: Landmark[], timestamp: number): Landmark[] {
        let result = landmarks;
        if (this.useOneEuroFilter && timestamp > this.lastTimestamp) {
            result = this.oneEuroFilter.filterLandmarks(result, timestamp);
        }
        this.lastTimestamp = timestamp;
        return result;
    }

    public resetFilters() {
        this.oneEuroFilter.resetAll();
        this.lastTimestamp = 0;
    }

    public setFilterMode(mode: 'cpu' | 'gpu') {
        this.oneEuroFilter.updateDefaultConfig({ beta: mode === 'cpu' ? 0.5 : 0.3 });
    }

    public enableOneEuroFilter(enable: boolean) { 
        this.useOneEuroFilter = enable; 
    }
    
    public enablePostureNormalization(enable: boolean) { 
        this.usePostureNormalization = enable; 
    }

    public setPostureMode(mode: 'auto' | 'standing' | 'sitting') {
        this.rehab.setPostureMode(mode);
    }

    public async process(rawLandmarks: Landmark[], worldLandmarks: Landmark[] = []) {
        if (!rawLandmarks?.length) return null;

        const timestamp = Date.now();
        const smoothed = this.applySmoothing(rawLandmarks, timestamp);
        const normLandmarks = this.usePostureNormalization ? normalizeLandmarks(smoothed) : smoothed;

        const features = this.extractFeatures(normLandmarks);
        const probs = this.predictor.predict(features);
        const maxIdx = probs.indexOf(Math.max(...probs));
        const status = LABELS[maxIdx];
        const confidence = probs[maxIdx];

        let reps = 0, feedback = "";
        let scores = null, debug = {};

        if (this.currentExercise) {
            const result = this.rehab.process(
                this.currentExercise,
                smoothed,
                worldLandmarks,
                timestamp
            );
            
            console.log(`[HARCore] Rehab result:`, JSON.stringify(result, null, 2));
            
            if (result) {
                reps = this.rehab.getReps(this.currentExercise);
                feedback = result.feedback || "Good Form";
                
                scores = result.scores || {
                    deviation_mae: 0,
                    formQuality: "Excellent",
                    formPercentage: 100,
                    isDeviating: false,
                    details: [],
                    formScore: 100,
                    deviationPerJoint: {}
                };
                
                debug = {
                    angles: { l: result.left?.angle, r: result.right?.angle },
                    stages: `${result.left?.stage}|${result.right?.stage}`,
                    scores: scores
                };
            } else {
                scores = {
                    deviation_mae: 0,
                    formQuality: "Excellent",
                    formPercentage: 100,
                    isDeviating: false,
                    details: [],
                    formScore: 100,
                    deviationPerJoint: {}
                };
            }
        } else {
            return {
                status, 
                confidence, 
                exercise: null, 
                reps: 0,
                feedback: "Select an exercise", 
                debug: {},
                scores: { isPending: true, overall: 0 }
            };
        }

        return {
            status, 
            confidence, 
            exercise: this.currentExercise, 
            reps, 
            feedback, 
            debug,
            scores
        };
    }

    private extractFeatures(landmarks: Landmark[]): number[] {
        const raw: number[] = [];
        landmarks.forEach(lm => raw.push(lm.x, lm.y, lm.z, lm.visibility || 0));
        const get = (idx: number) => landmarks[idx];
        const calcAng = (a: Landmark, b: Landmark, c: Landmark) => {
            const rad = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x);
            let ang = Math.abs(rad * 180 / Math.PI);
            if (ang > 180) ang = 360 - ang;
            return ang;
        };
        const derived = [
            calcAng(get(11), get(13), get(15)),
            calcAng(get(12), get(14), get(16)),
            calcAng(get(23), get(25), get(27)),
            calcAng(get(24), get(26), get(28)),
        ];
        return [...raw, ...derived];
    }
}