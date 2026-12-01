// ============================================
// 1. IMPORTS
// ============================================

// Exercise Rules
import { Landmark, EXERCISE_CONFIGS, Posture } from './ExerciseRules';

// RehabFSM - Core Components
import { 
    computeFeatures, 
    RepFSM, 
    Vec3, 
    PoseFeatures,
    isSitting,
    isStanding
} from './RehabFSM';

// RehabFSM - Exercise Counters
import { 
    BicepCurlCounter, 
    HammerCurlCounter, 
    OverheadPressCounter, 
    LateralRaiseCounter, 
    SquatCounter, 
    DeadliftCounter, 
    LungeCounter,
    FrontRaiseCounter, 
    SumoDeadliftCounter,
    SideLungesCounter, 
    UpRightCounter, 
    SumoSquatCounter, 
    HighPullCounter,
    DumbbellThrusterCounter, 
    DumbbellPushCleanJerkCounter,
    DumbbellPushJerkCounter
} from './RehabFSM';

// MathUtils - HANYA FUNGSI MATEMATIS
// SEMUA isValid*Orientation DIHAPUS
import { 
    calculateRangeDeviation, 
    computeMAE, 
    detectStanceWidth
} from './MathUtils';

// ============================================
// 2. UTILITY FUNCTIONS
// ============================================

const normalizeExerciseName = (input: string): string => {
    if (!input) return '';
    const clean = input.toLowerCase().trim().replace(/\s+/g, '_');
    
    if (clean.includes('sumo_squat') || clean.includes('sumo squat')) { 
        return 'sumo_squat'; 
    }
    if (clean.includes('push_clean') || clean.includes('clean_jerk')) {
        return 'dumbbell_push_clean_jerk';
    }
    if (clean.includes('side_lunges') || clean.includes('side lunges')) {
        return 'side_lunges';
    }
    if (clean.includes('push_jerk')) {
        return 'dumbbell_push_jerk';
    }
    if (clean.includes('front_raise') || clean.includes('front raise')) {
        return 'front_raise';
    }
    if (clean.includes('sumo_deadlift') || clean.includes('sumo deadlift')) {
        return 'sumo_deadlift';
    }
    if (clean.includes('bicep')) {
        return 'bicep_curl';
    }
    if (clean.includes('hammer')) {
        return 'hammer_curl';
    }
    if (clean.includes('overhead') || clean.includes('overhead_press')) {
        return 'overhead_press';
    }
    if (clean.includes('lateral')) {
        return 'lateral_raises';
    }
    if (clean.includes('squat')) {
        return 'squat';
    }
    if (clean.includes('deadlift')) {
        return 'deadlift';
    }
    if (clean.includes('lunge')) {
        return 'lunges';
    }
    if (clean.includes('up_right') || clean.includes('up right') || clean.includes('up-right')) {
        return 'up_right';
    }
    if (clean.includes('high_pull') || clean.includes('high pull')) {
        return 'high_pull';
    }
    if (clean.includes('thruster') || clean.includes('dumbbell_thruster')) {
        return 'dumbbell_thruster';
    }
    
    return clean;
};

// ============================================
// 3. COUNTER MAP
// ============================================

const COUNTER_MAP: { [key: string]: () => RepFSM[] } = {
    'bicep_curl': () => [new BicepCurlCounter('left'), new BicepCurlCounter('right')],
    'hammer_curl': () => [new HammerCurlCounter('left'), new HammerCurlCounter('right')],
    'overhead_press': () => [new OverheadPressCounter()],
    'lateral_raises': () => [new LateralRaiseCounter()],
    'front_raise': () => [new FrontRaiseCounter()],
    'squat': () => [new SquatCounter()],
    'sumo_squat': () => [new SumoSquatCounter()],
    'deadlift': () => [new DeadliftCounter()],
    'sumo_deadlift': () => [new SumoDeadliftCounter()],
    'lunges': () => [new LungeCounter()],
    'side_lunges': () => [new SideLungesCounter()],
    'up_right': () => [new UpRightCounter()],
    'high_pull': () => [new HighPullCounter()],
    'dumbbell_thruster': () => [new DumbbellThrusterCounter()],
    'dumbbell_push_clean_jerk': () => [new DumbbellPushCleanJerkCounter()],
    'dumbbell_push_jerk': () => [new DumbbellPushJerkCounter()]
};

// ============================================
// 4. MAIN CLASS - RehabCore
// ============================================

export class RehabCore {
    private counters: { [key: string]: RepFSM[] } = {};
    private readonly DEVIATION_THRESHOLD = 15.0;

    constructor() {}

    // ---- Scoring tunables ----
    private readonly STATIC_TOL = 5;
    private readonly STATIC_FALLOFF = 20;
    private readonly WARN_BELOW = 85;     // below this the user sees a form warning (Moderate/Poor form)

    // ---- Posture ----
    private postureMode: 'auto' | Posture = 'auto';
    private postureVotes: Posture[] = [];
    private currentPosture: Posture = 'standing';

    public setPostureMode(mode: 'auto' | Posture) {
        this.postureMode = mode;
        this.postureVotes = [];
        if (mode !== 'auto') this.currentPosture = mode;
    }

    public reset() {
        this.counters = {};
        this.postureVotes = [];
        console.log("RehabCore: Counters reset");
    }

    // Majority vote over the last 15 frames so posture can't flip mid-rep.
    private resolvePosture(f: PoseFeatures): Posture {
        if (this.postureMode !== 'auto') return this.postureMode;
        if (f.visLegs >= 0.5) {
            let vote: Posture | null = null;
            if (isSitting(f)) vote = 'sitting';
            else if (isStanding(f)) vote = 'standing';
            if (vote) {
                this.postureVotes.push(vote);
                if (this.postureVotes.length > 15) this.postureVotes.shift();
                const sitting = this.postureVotes.filter(v => v === 'sitting').length;
                this.currentPosture = sitting > this.postureVotes.length / 2 ? 'sitting' : 'standing';
            }
        }
        return this.currentPosture;
    }

    // 100 inside the range (plus tolerance), linear to 0 over `falloff` degrees beyond that
    private rangeScore(value: number, range: [number, number], tolerance: number, falloff: number): number {
        const [min, max] = range;
        const dev = value < min ? min - value : value > max ? value - max : 0;
        if (dev <= tolerance) return 100;
        return Math.round(Math.max(0, 100 * (1 - (dev - tolerance) / falloff)));
    }

    public process(exerciseName: string, landmarks: Landmark[], worldLandmarks: Landmark[] = [], frameTime: number = 0) {
        let configKey = normalizeExerciseName(exerciseName);

        console.log(`[RehabCore] 🔴 INPUT: "${exerciseName}" → OUTPUT: "${configKey}"`);
        
        if (!this.counters[configKey]) {
            const factory = COUNTER_MAP[configKey];
            if (factory) {
                console.log(`[RehabCore] Initialized counter for ${configKey}`);
                this.counters[configKey] = factory();
            } else {
                console.log(`[RehabCore] No factory found for exercise "${configKey}"`);
                return null;
            }
        }

        const activeCounters = this.counters[configKey];
        if (!activeCounters) return null;

        const vecLandmarks: Vec3[] = landmarks.map(l => ({ x: l.x, y: l.y, z: l.z || 0, visibility: l.visibility }));
        const vecWorld: Vec3[] = (worldLandmarks && worldLandmarks.length > 0) 
            ? worldLandmarks.map(l => ({ x: l.x, y: l.y, z: l.z || 0, visibility: l.visibility }))
            : vecLandmarks;
        
        const features = computeFeatures(vecLandmarks, vecWorld, frameTime || Date.now());

        const wrongExerciseWarning = this.validateExerciseType(configKey, features, landmarks);

        if (wrongExerciseWarning) {
            const reps = this.getReps(exerciseName);
            const feedback = `⚠️ ${wrongExerciseWarning}`;
            console.log(`[RehabCore] 🔴 BLOCKED: ${wrongExerciseWarning}`);
            return {
                left: { stage: 'REST', reps, angle: 0 },
                right: { stage: 'REST', reps, angle: 0 },
                feedback: feedback.trim(),
                scores: { 
                    deviation_mae: 0,
                    formQuality: "Poor Form",
                    formPercentage: 0,
                    isDeviating: true,
                    details: [wrongExerciseWarning]
                }
            };
        }

        const results = activeCounters.map(c => c.update(features));

        const mainCounter = this.counters[configKey]?.[0];
        const fsmState = mainCounter ? mainCounter.state : "LOW";

        console.log(`[process] fsmState=${fsmState}, mainCounter.state=${mainCounter?.state}`);
        
        const posture = this.resolvePosture(features);

        const deviationAnalysis = this.calculateDeviation(configKey, features, fsmState, posture);
        let leftRes = { stage: 'REST', reps: 0, angle: 0 };
        let rightRes = { stage: 'REST', reps: 0, angle: 0 };
        
        // Mapping hasil counter ke left/right
        if (configKey === 'bicep_curl' || configKey === 'hammer_curl') {
            const lCounter = activeCounters[0];
            const rCounter = activeCounters[1];
            leftRes = { 
                stage: lCounter.state === 'HIGH' ? 'UP' : 'DOWN', 
                reps: lCounter.reps, 
                angle: features.leftElbow 
            };
            rightRes = { 
                stage: rCounter.state === 'HIGH' ? 'UP' : 'DOWN', 
                reps: rCounter.reps, 
                angle: features.rightElbow 
            };
        } else if (configKey === 'up_right') {
            const main = activeCounters[0];
            const stage = main.state === 'HIGH' ? 'UP' : 'DOWN';
            const reps = main.reps;
            leftRes = { stage, reps, angle: features.leftElbow };
            rightRes = { stage, reps, angle: features.rightElbow };
        } else if (configKey === 'lateral_raises' || configKey === 'front_raise') {
            const main = activeCounters[0];
            const stage = main.state === 'HIGH' ? 'UP' : 'DOWN';
            const reps = main.reps;
            const shoulderLAngle = Math.max(0, Math.min(90, (0.5 - features.leftShoulderY) * 180));
            const shoulderRAngle = Math.max(0, Math.min(90, (0.5 - features.rightShoulderY) * 180));
            leftRes = { stage, reps, angle: shoulderLAngle };
            rightRes = { stage, reps, angle: shoulderRAngle };
        } else if (configKey === 'side_lunges') {
            const main = activeCounters[0];
            const stage = main.state === 'HIGH' ? 'LUNGE' : 'STAND';
            const reps = main.reps;
            leftRes = { stage, reps, angle: features.leftKnee };
            rightRes = { stage, reps, angle: features.rightKnee };
        } else if (configKey === 'sumo_squat') {
            const main = activeCounters[0];
            const stage = main.state === 'HIGH' ? 'DOWN' : 'STAND';
            const reps = main.reps;
            leftRes = { stage, reps, angle: features.leftKnee };
            rightRes = { stage, reps, angle: features.rightKnee };
        } else if (configKey === 'sumo_deadlift') {
            const main = activeCounters[0];
            const stage = main.state === 'HIGH' ? 'DOWN' : 'STAND';
            const reps = main.reps;
            leftRes = { stage, reps, angle: features.leftKnee };
            rightRes = { stage, reps, angle: features.rightKnee };
        } else if (configKey === 'dumbbell_push_clean_jerk') {
            const main = activeCounters[0];
            const kneeAngle = Math.min(features.leftKnee, features.rightKnee);
            const elbowAngle = Math.min(features.leftElbow, features.rightElbow);
            const hipAngle = Math.min(features.leftHip, features.rightHip);
            let stage = 'START';
            if (kneeAngle >= 150 && elbowAngle >= 150 && hipAngle >= 150) {
                stage = 'START';
            } else if (kneeAngle >= 120 && kneeAngle <= 140 && elbowAngle >= 150) {
                stage = 'CLEAN DIP';
            } else if (kneeAngle >= 150 && elbowAngle >= 60 && elbowAngle <= 100) {
                stage = 'CLEAN';
            } else if (kneeAngle >= 140 && kneeAngle <= 160 && elbowAngle >= 60 && elbowAngle <= 100) {
                stage = 'JERK DIP';
            } else if (kneeAngle >= 160 && elbowAngle >= 150) {
                stage = 'OVERHEAD';
            } else {
                stage = main.state === 'HIGH' ? 'OVERHEAD' : 'START';
            }
            const reps = main.reps;
            leftRes = { stage, reps, angle: features.leftElbow };
            rightRes = { stage, reps, angle: features.rightElbow };
        } else if (configKey === 'dumbbell_push_jerk') {
            const main = activeCounters[0];
            const kneeAngle = Math.min(features.leftKnee, features.rightKnee);
            let stage = 'RACK';
            if (kneeAngle > 150) {
                stage = 'DIP';
            } else if (kneeAngle >= 120 && kneeAngle <= 150) {
                stage = 'RACK';
            }
            const reps = main.reps;
            leftRes = { stage, reps, angle: features.leftKnee };
            rightRes = { stage, reps, angle: features.rightKnee };
        } else if (configKey === 'squat' || configKey === 'lunges') {
            const main = activeCounters[0];
            const stage = main.state === 'HIGH' ? 'DOWN' : 'UP';
            const reps = main.reps;
            leftRes = { stage, reps, angle: features.leftKnee };
            rightRes = { stage, reps, angle: features.rightKnee };
        } else {
            const main = activeCounters[0];
            const stage = main.state === 'HIGH' ? 'UP' : 'DOWN';
            const reps = main.reps;
            leftRes = { stage, reps, angle: 0 };
            rightRes = { stage, reps, angle: 0 };
            if (configKey === 'overhead_press') { 
                leftRes.angle = features.leftElbow; 
                rightRes.angle = features.rightElbow; 
            }
            if (configKey === 'deadlift') {
                leftRes.angle = features.leftHip;
                rightRes.angle = features.rightHip;
            }
        }

        const reps = this.getReps(exerciseName);
        let feedback = "";
        let systemAdvice = "";

        const formScore = deviationAnalysis.formScore || 100;

        const isSittingPosition = isSitting(features);
        const isStandingPosition = isStanding(features);

        let positionText = "";
        if (isSittingPosition) {
            positionText = " (Sitting)";
        } else if (isStandingPosition) {
            positionText = " (Standing)";
        }

        // ============================================
        // FORM QUALITY BUCKETS
        // ============================================
        let formQuality = "Great Form";
        if (formScore >= 80) {
            formQuality = "Great Form";
        } else if (formScore >= 50) {
            formQuality = "Moderate Form";
        } else {
            formQuality = "Poor Form";
        }

        // ============================================
        // VALIDASI ORIENTASI - HANYA UNTUK GERAKAN TERTENTU
        // ============================================
        const orientationError = this.validateOrientation(configKey, landmarks);

        if (orientationError) {
            feedback = `⚠️ ${orientationError}`;
            systemAdvice = orientationError;
        } else if (deviationAnalysis.isDeviating && deviationAnalysis.details.length > 0) {
            if (formScore < 50) {
                feedback = "⚠️ Check your movement!";
                systemAdvice = `Form Score: ${formScore}/100${positionText} - Please follow the guide ⚠️`;
            } else {
                feedback = "📐 Adjust your form";
                systemAdvice = `Form Score: ${formScore}/100${positionText} - Try to improve: ${deviationAnalysis.details.join(', ')}`;
            }
        } else {
            feedback = "";
            if (formScore >= 80) {
                systemAdvice = `Form Score: ${formScore}/100${positionText} - Great form! Keep it up! 💪`;
            } else if (formScore >= 50) {
                systemAdvice = `Form Score: ${formScore}/100${positionText} - Moderate form! Keep going`;
            } else {
                systemAdvice = `Form Score: ${formScore}/100${positionText} - Poor form! Please follow the guide ⚠️`;
            }
        }

        const formPercentage = formScore;
        console.log(`[FormQuality] Score: ${formScore}% → ${formQuality}`);

        return {
            left: leftRes,
            right: rightRes,
            feedback: feedback.trim(),
            scores: {
                overall: formScore,
                accuracy: formScore,
                deductions: Math.max(0, 100 - formScore),
                isPending: false,
                deviation_mae: deviationAnalysis.mae,
                formQuality: formQuality,
                formPercentage: formPercentage,
                isDeviating: deviationAnalysis.isDeviating,
                details: deviationAnalysis.details,
                formScore: deviationAnalysis.formScore,
                deviationPerJoint: deviationAnalysis.deviationPerJoint,
                dynamicScore: deviationAnalysis.dynamicScore,
                staticScore: deviationAnalysis.staticScore,
                posture
            }
        };
    }

    public getReps(exName: string) {
        const configKey = normalizeExerciseName(exName);
        const counters = this.counters[configKey];
        if (!counters || counters.length === 0) return 0;

        if (configKey === 'hammer_curl') {
            return counters[0].reps;
        }
        
        return Math.max(...counters.map(c => c.reps));
    }

    // ============================================
    // 4.2 PRIVATE METHODS - Validation
    // ============================================

    private validateOrientation(configKey: string, landmarks: Landmark[]): string | null {
        if (configKey === 'lateral_raises') {
            const isFrontView = this.isFrontView(landmarks);
            if (!isFrontView) {
                const msg = "🔄 Please face the camera for Lateral Raises!";
                console.log(`[RehabCore] 🔴 ORIENTATION BLOCKED: ${msg}`);
                return msg;
            }
            return null;
        }

        if (configKey === 'lunges') {
            const isSideView = this.isSideView(landmarks);
            if (!isSideView) {
                const msg = "🔄 Please turn sideways for Lunges!";
                console.log(`[RehabCore] 🔴 ORIENTATION BLOCKED: ${msg}`);
                return msg;
            }
            return null;
        }

        return null;
    }

    private isFrontView(landmarks: Landmark[]): boolean {
        const leftShoulder = landmarks[11];
        const rightShoulder = landmarks[12];
        const leftHip = landmarks[23];
        const rightHip = landmarks[24];

        if (!leftShoulder || !rightShoulder || !leftHip || !rightHip) {
            return true; 
        }

        const shoulderWidth = Math.abs(rightShoulder.x - leftShoulder.x);
        const hipY = (leftHip.y + rightHip.y) / 2;
        const shoulderY = (leftShoulder.y + rightShoulder.y) / 2;
        const torsoHeight = Math.abs(shoulderY - hipY);

        if (torsoHeight < 0.001) return true;

        const ratio = shoulderWidth / torsoHeight;
        return ratio > 0.35;
    }

    private isSideView(landmarks: Landmark[]): boolean {
        const leftShoulder = landmarks[11];
        const rightShoulder = landmarks[12];
        const leftHip = landmarks[23];
        const rightHip = landmarks[24];

        if (!leftShoulder || !rightShoulder || !leftHip || !rightHip) {
            return true; 
        }

        const shoulderWidth = Math.abs(rightShoulder.x - leftShoulder.x);
        const hipY = (leftHip.y + rightHip.y) / 2;
        const shoulderY = (leftShoulder.y + rightShoulder.y) / 2;
        const torsoHeight = Math.abs(shoulderY - hipY);

        if (torsoHeight < 0.001) return true;

        const ratio = shoulderWidth / torsoHeight;
        return ratio < 0.30;
    }

    private validateExerciseType(configKey: string, features: PoseFeatures, landmarks: Landmark[]): string | null {
        const stanceWidth = detectStanceWidth(landmarks);
        const minKneeAngle = Math.min(features.leftKnee, features.rightKnee);
        const isLegsBent = minKneeAngle < 130;
        const minElbowAngle = Math.min(features.leftElbow, features.rightElbow);
        const isElbowsBent = minElbowAngle < 110;
        const isArmsStraight = minElbowAngle > 140;
        const isHandsOverhead = (features.leftWristY < features.noseY) || (features.rightWristY < features.noseY);
        const isHandsLow = (features.leftWristY > features.leftShoulderY) && (features.rightWristY > features.rightShoulderY);
        const diffElbow = Math.abs(features.leftElbow - features.rightElbow);
        const isAlternating = diffElbow > 40;

        const orientationError = this.validateOrientation(configKey, landmarks);
        if (orientationError) {
            return orientationError;
        }

        if (configKey === 'bicep_curl') {
            if (isHandsOverhead) return "Keep arms down! Don't press overhead!";
            if (isArmsStraight && !isHandsLow) return "Bend your elbows to curl!";
            if (isAlternating) return "Move both arms together!";
            return null;
        }

        if (configKey === 'hammer_curl') {
            if (isHandsOverhead) return "Keep arms down!";
            if (isArmsStraight && !isHandsLow) return "Bend your elbows!";
            return null;
        }

        if (configKey === 'overhead_press') {
            if (isHandsLow && isElbowsBent) return "Push weight UP, not curl!";
            return null;
        }

        if (configKey === 'lateral_raises') {
            if (isHandsOverhead) return "Stop at shoulder height!";
            if (isElbowsBent) return "Keep arms straight (T-pose)!";
            return null;
        }

        if (configKey === 'front_raise') {
            const leftAngle = (0.5 - features.leftWristY) * 180;
            const rightAngle = (0.5 - features.rightWristY) * 180;
            const avgAngle = (leftAngle + rightAngle) / 2;
            if (avgAngle > 110) {
                return "❌ Too high! Lift only to shoulder height";
            }
            if (avgAngle > 40 && avgAngle < 60) {
                return "⬆️ Lift higher! Arms must be at shoulder height";
            }
            return null;
        }

        if (configKey === 'up_right') {
            if (isHandsOverhead) return "Keep arms down!";
            if (isArmsStraight && !isHandsLow) return "Bend your elbows!";
            if (isAlternating) return "Move both arms together!";
            return null;
        }

        if (configKey === 'squat') {
            const diffKnee = Math.abs(features.leftKnee - features.rightKnee);
            if (isLegsBent && diffKnee > 30) {
                return "Keep knees symmetrical!";
            }
            return null;
        }

        if (configKey === 'sumo_squat') {
            const sWidth = features.shoulderWidth > 0 ? features.shoulderWidth : 0.20;
            const sumoStanceRatio = stanceWidth / sWidth;
            if (sumoStanceRatio < 1.3) {
                return `🦵 Widen your stance for Sumo Squat!`;
            }
            return null;
        }

        if (configKey === 'deadlift') {
            return null;
        }

        if (configKey === 'sumo_deadlift') {
            const sWidth = features.shoulderWidth > 0 ? features.shoulderWidth : 0.20;
            const sumoStanceRatio = stanceWidth / sWidth;
            if (sumoStanceRatio < 1.2) {
                return `🦵 Widen your stance wider than shoulders for Sumo Deadlift!`;
            }
            return null;
        }

        if (configKey === 'dumbbell_thruster') {
            return null;
        }

        if (configKey === 'dumbbell_push_jerk') {
            const elbowAngle = Math.min(features.leftElbow, features.rightElbow);
            const kneeAngle = Math.min(features.leftKnee, features.rightKnee);
            const isRackPosition = (elbowAngle >= 50 && elbowAngle <= 135) && (kneeAngle > 120);
            if (!isRackPosition && this.getReps(configKey) === 0) {
                console.log("[PushJerk] 💡 Start with dumbbells at shoulders (rack position)");
            }
            return null;
        }

        if (configKey === 'high_pull') {
            return null;
        }

        if (configKey === 'lunges') {
            const diffKnee = Math.abs(features.leftKnee - features.rightKnee);
            const bothKneesStraight = features.leftKnee > 150 && features.rightKnee > 150;
            if (isLegsBent && diffKnee < 15 && !bothKneesStraight) {
                console.log("[Lunges] 💡 Step one foot forward/back for Lunge!");
            }
            return null;
        }

        if (configKey === 'dumbbell_push_clean_jerk') {
            return null;
        }

        if (configKey === 'side_lunges') {
            const leftKnee = features.leftKnee;
            const rightKnee = features.rightKnee;
            const kneeDiff = Math.abs(leftKnee - rightKnee);
            const sWidth = features.shoulderWidth > 0 ? features.shoulderWidth : 0.20;
            const stanceRatio = stanceWidth / sWidth;
            
            if (stanceRatio < 0.8) {
                return `🦵 Widen your stance!`;
            }
            if (kneeDiff < 15 && (leftKnee < 130 || rightKnee < 130)) {
                return `⚠️ Bend ONE knee to the side, not both!`;
            }
            if ((leftKnee < 140 || rightKnee < 140) && kneeDiff < 20) {
                return `🦶 Bend ONE knee to the side`;
            }
            return null;
        }

        return null;
    }

    // ============================================
    // 4.3 PRIVATE METHODS - Form Analysis (STATIC ONLY)
    // ============================================

    private calculateDeviation(
        configKey: string,
        f: PoseFeatures,
        fsmState: "LOW" | "HIGH",
        posture: Posture
    ): {
        mae: number;
        isDeviating: boolean;
        details: string[];
        formScore: number;
        deviationPerJoint: { [key: string]: number };
        dynamicScore: number;
        staticScore: number | null;
    } {
        const config = EXERCISE_CONFIGS[configKey];
        if (!config) {
            return { mae: 0, isDeviating: false, details: [], formScore: 100, deviationPerJoint: {}, dynamicScore: 100, staticScore: null };
        }

        const staticTargets = config.static_targets || {};
        const errors: number[] = [];
        const details: string[] = [];
        const deviationPerJoint: { [key: string]: number } = {};

        const pair = (base: string): [number, number] | null => {
            switch (base) {
                case 'elbow': return [f.leftElbow, f.rightElbow];
                case 'shoulder': return [f.leftShoulderJoint, f.rightShoulderJoint];
                case 'hip': return [f.leftHip, f.rightHip];
                case 'knee': return [f.leftKnee, f.rightKnee];
                default: return null;
            }
        };

        // Don't score a joint whose limb isn't reliably visible
        const visible = (base: string) =>
            (base === 'elbow' || base === 'shoulder') ? f.visArms >= 0.5 : f.visLegs >= 0.5;

        // ---- Static joints scoring ----
        let statSum = 0, statW = 0;
        Object.entries(staticTargets).forEach(([base, ranges]) => {
            const range = ranges[posture];
            if (!range) return;            // no target defined for this posture
            if (!visible(base)) return;
            const vals = pair(base);
            if (!vals) return;

            const [l, r] = vals;
            const ls = this.rangeScore(l, range, this.STATIC_TOL, this.STATIC_FALLOFF);
            const rs = this.rangeScore(r, range, this.STATIC_TOL, this.STATIC_FALLOFF);
            statSum += (ls + rs) / 2;
            statW += 1;

            const ld = calculateRangeDeviation(l, range);
            const rd = calculateRangeDeviation(r, range);
            errors.push(ld, rd);
            
            if (ld > 0) { 
                details.push(`Left ${base}: ${ld.toFixed(1)}° off`); 
                deviationPerJoint[`left_${base}_static`] = ld; 
            }
            if (rd > 0) { 
                details.push(`Right ${base}: ${rd.toFixed(1)}° off`); 
                deviationPerJoint[`right_${base}_static`] = rd; 
            }
        });

        // Use strictly static metrics for overall scoring
        const staticScore = statW > 0 ? statSum / statW : 100;
        const formScore = Math.min(100, Math.max(0, Math.round(staticScore)));
        const mae = errors.length > 0 ? computeMAE(errors) : 0;
        
        if (details.length === 0) details.push(`Great form! (${posture})`);

        return {
            mae,
            isDeviating: formScore < this.WARN_BELOW,
            details,
            formScore,
            deviationPerJoint,
            dynamicScore: 100, // Kept to satisfy interface requirements but unused in logic
            staticScore: Math.round(staticScore)
        };
    }

    // ============================================
    // 4.4 PRIVATE METHODS - Feedback Generation
    // ============================================

    private generateStageFeedback(configKey: string, fsmState: "LOW" | "HIGH", reps: number): string {
        let feedback = "";
        switch (configKey) {
            case 'bicep_curl':
            case 'hammer_curl':
                feedback = fsmState === 'HIGH' ? "💪 CURL UP! Squeeze biceps" : "⬇️ LOWER DOWN! Control movement";
                break;
            case 'overhead_press':
                feedback = fsmState === 'HIGH' ? "⬆️ PRESS UP! Lock out elbows" : "⬇️ LOWER DOWN! To shoulders";
                break;
            case 'lateral_raises':
                feedback = fsmState === 'HIGH' ? "🦅 RAISE! Arms at shoulder height" : "⬇️ LOWER! Control descent";
                break;
            case 'front_raise':
                feedback = fsmState === 'HIGH' ? "⬆️ FRONT RAISE! Lift to shoulder height" : "⬇️ LOWER DOWN! Return arms to sides";
                break;
            case 'squat':
                feedback = fsmState === 'HIGH' ? "⬇️ SQUAT DOWN! Chest up" : "⬆️ STAND UP! Drive through heels";
                break;
            case 'sumo_squat':
                feedback = fsmState === 'HIGH' ? "⬇️ SUMO SQUAT DOWN! Wide stance" : "⬆️ STAND UP! Squeeze glutes";
                break;
            case 'deadlift':
                feedback = fsmState === 'HIGH' ? "⬆️ STAND UP! Hinge at hips" : "⬇️ LOWER DOWN! Keep back straight";
                break;
            case 'sumo_deadlift':
                feedback = fsmState === 'HIGH' ? "⬇️ SUMO DEADLIFT DOWN! Wide stance" : "⬆️ STAND UP! Squeeze glutes";
                break;
            case 'lunges':
                feedback = fsmState === 'HIGH' ? "⬇️ LUNGE DOWN! Front knee 90°" : "⬆️ PUSH UP! Drive through heel";
                break;
            case 'side_lunges':
                feedback = fsmState === 'HIGH' ? "⬆️ PUSH UP! Return to center" : "⬇️ SIDE LUNGE DOWN! Bend one knee";
                break;
            case 'up_right':
                feedback = fsmState === 'HIGH' ? "⬆️ UP RIGHT! Pull elbows high" : "⬇️ LOWER! Return to start";
                break;
            case 'high_pull':
                feedback = fsmState === 'HIGH' ? "⬆️ HIGH PULL! Elbows out" : "⬇️ LOWER! Return to start";
                break;
            case 'dumbbell_thruster':
                feedback = fsmState === 'HIGH' ? "🔄 THRUSTER! Squat then Press" : "⬇️ LOWER! Prepare next rep";
                break;
            case 'dumbbell_push_clean_jerk':
                feedback = fsmState === 'LOW' 
                    ? "⬇️ POSITION: Lower hips, bend knees slightly, arms straight!" 
                    : "⬆️ CLEAN & JERK: Pull to shoulders then press overhead!";
                break;
            case 'dumbbell_push_jerk':
                feedback = fsmState === 'HIGH' ? "⬆️ JERK! Drive overhead" : "🔽 RACK position! Dumbbell at shoulder";
                break;
            default:
                feedback = fsmState === 'HIGH' ? "⬆️ UP!" : "⬇️ DOWN!";
                break;
        }
        if (reps > 0) {
            feedback = `${feedback} (${reps} reps)`;
        }
        return feedback;
    }
}