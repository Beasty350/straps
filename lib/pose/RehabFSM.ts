export type Vec3 = { x: number; y: number; z: number; visibility?: number };

export const LM = {
    NOSE: 0,
    LEFT_SHOULDER: 11,
    RIGHT_SHOULDER: 12,
    LEFT_ELBOW: 13,
    RIGHT_ELBOW: 14,
    LEFT_WRIST: 15,
    RIGHT_WRIST: 16,
    LEFT_PINKY: 17,
    RIGHT_PINKY: 18,
    LEFT_INDEX: 19,
    RIGHT_INDEX: 20,
    LEFT_THUMB: 21,
    RIGHT_THUMB: 22,
    LEFT_HIP: 23,
    RIGHT_HIP: 24,
    LEFT_KNEE: 25,
    RIGHT_KNEE: 26,
    LEFT_ANKLE: 27,
    RIGHT_ANKLE: 28,
} as const;

// ============================================================
// 2. UTILITY FUNCTIONS
// ============================================================

function clamp(x: number, a: number, b: number) {
    return Math.max(a, Math.min(b, x));
}

function sub(a: Vec3, b: Vec3) {
    return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function dot(a: Vec3, b: Vec3) {
    return a.x * b.x + a.y * b.y + a.z * b.z;
}

function norm(a: Vec3) {
    return Math.sqrt(dot(a, a)) + 1e-8;
}

export function angleDeg(A: Vec3, B: Vec3, C: Vec3): number {
    const BA = sub(A, B);
    const BC = sub(C, B);
    const cos = clamp(dot(BA, BC) / (norm(BA) * norm(BC)), -1, 1);
    return Math.acos(cos) * 180 / Math.PI;
}

function ema(prev: number | null, x: number, alpha: number): number {
    return prev === null ? x : alpha * x + (1 - alpha) * prev;
}

function meanVisibility(lms: Vec3[], idxs: number[]): number {
    const v = idxs.map(i => lms[i]?.visibility ?? 1.0);
    return v.reduce((a, b) => a + b, 0) / v.length;
}

// ============================================================
// 3. POSE FEATURES TYPE
// ============================================================

export type PoseFeatures = {
    tMs: number;
    leftElbow: number;
    rightElbow: number;
    leftKnee: number;
    rightKnee: number;
    leftHip: number;
    rightHip: number;
    leftShoulderJoint: number;
    rightShoulderJoint: number;
    leftShoulderTorso: number;
    rightShoulderTorso: number;
    leftWristY: number;
    rightWristY: number;
    leftShoulderY: number;
    rightShoulderY: number;
    noseY: number;
    leftShoulderX: number;
    rightShoulderX: number;
    leftHipX: number;
    rightHipX: number;
    leftWristX: number;
    rightWristX: number;
    leftKneeX: number;
    rightKneeX: number;
    leftAnkleX: number;
    rightAnkleX: number;
    leftAnkleY: number;
    rightAnkleY: number;
    stanceWidth: number;
    bodyOrientation: 'front' | 'side' | 'unknown';
    visArms: number;
    visLegs: number;
    shoulderWidth: number;
    leftThumbY: number;
    leftPinkyY: number;
    rightThumbY: number;
    rightPinkyY: number;
    leftThumbX: number;
    leftPinkyX: number;
    rightThumbX: number;
    rightPinkyX: number;
    leftElbowX: number;
    rightElbowX: number;
};

// ============================================================
// 4. POSITION DETECTION FUNCTIONS
// ============================================================

/**
 * Deteksi apakah user dalam posisi duduk
 * Ciri: Knee angle < 110° (lutut menekuk) dan Hip angle < 130° (pinggul menekuk)
 */
export function isSitting(f: PoseFeatures): boolean {
    const avgKnee = (f.leftKnee + f.rightKnee) / 2;
    const avgHip = (f.leftHip + f.rightHip) / 2;
    return avgKnee < 110 && avgHip < 130;
}

/**
 * Deteksi apakah user dalam posisi berdiri
 * Ciri: Knee angle > 150° (lutut lurus) dan Hip angle > 150° (pinggul lurus)
 */
export function isStanding(f: PoseFeatures): boolean {
    const avgKnee = (f.leftKnee + f.rightKnee) / 2;
    const avgHip = (f.leftHip + f.rightHip) / 2;
    return avgKnee > 150 && avgHip > 150;
}

// ============================================================
// 5. COMPUTE FEATURES
// ============================================================

export function computeFeatures(
    normalized: Vec3[],
    world: Vec3[],
    tMs: number
): PoseFeatures {
    const A = (i: number) => world.length > i ? world[i] : normalized[i];
    const N = (i: number) => normalized[i];

    const leftElbow = angleDeg(A(LM.LEFT_SHOULDER), A(LM.LEFT_ELBOW), A(LM.LEFT_WRIST));
    const rightElbow = angleDeg(A(LM.RIGHT_SHOULDER), A(LM.RIGHT_ELBOW), A(LM.RIGHT_WRIST));
    const leftKnee = angleDeg(A(LM.LEFT_HIP), A(LM.LEFT_KNEE), A(LM.LEFT_ANKLE));
    const rightKnee = angleDeg(A(LM.RIGHT_HIP), A(LM.RIGHT_KNEE), A(LM.RIGHT_ANKLE));
    const leftHip = angleDeg(A(LM.LEFT_SHOULDER), A(LM.LEFT_HIP), A(LM.LEFT_KNEE));
    const rightHip = angleDeg(A(LM.RIGHT_SHOULDER), A(LM.RIGHT_HIP), A(LM.RIGHT_KNEE));
    const leftShoulderJoint = angleDeg(A(LM.LEFT_HIP), A(LM.LEFT_SHOULDER), A(LM.LEFT_ELBOW));
    const rightShoulderJoint = angleDeg(A(LM.RIGHT_HIP), A(LM.RIGHT_SHOULDER), A(LM.RIGHT_ELBOW));
    const leftShoulderTorso = angleDeg(A(LM.LEFT_ELBOW), A(LM.LEFT_SHOULDER), A(LM.LEFT_HIP));
    const rightShoulderTorso = angleDeg(A(LM.RIGHT_ELBOW), A(LM.RIGHT_SHOULDER), A(LM.RIGHT_HIP));

    const armsIdx = [
        LM.LEFT_SHOULDER,
        LM.LEFT_ELBOW,
        LM.LEFT_WRIST,
        LM.RIGHT_SHOULDER,
        LM.RIGHT_ELBOW,
        LM.RIGHT_WRIST
    ];
    const legsIdx = [
        LM.LEFT_HIP,
        LM.LEFT_KNEE,
        LM.LEFT_ANKLE,
        LM.RIGHT_HIP,
        LM.RIGHT_KNEE,
        LM.RIGHT_ANKLE
    ];

    const leftAnkleX = N(LM.LEFT_ANKLE)?.x ?? 0;
    const rightAnkleX = N(LM.RIGHT_ANKLE)?.x ?? 0;
    const leftAnkleY = N(LM.LEFT_ANKLE)?.y ?? 0;
    const rightAnkleY = N(LM.RIGHT_ANKLE)?.y ?? 0;
    const stanceWidth = Math.abs(leftAnkleX - rightAnkleX);

    const leftShoulder = N(LM.LEFT_SHOULDER);
    const rightShoulder = N(LM.RIGHT_SHOULDER);
    const leftHipPt = N(LM.LEFT_HIP);
    const rightHipPt = N(LM.RIGHT_HIP);
    let bodyOrientation: 'front' | 'side' | 'unknown' = 'unknown';
    let shoulderWidth = 0.2;

    if (leftShoulder && rightShoulder && leftHipPt && rightHipPt) {
        shoulderWidth = Math.abs(rightShoulder.x - leftShoulder.x);
        const hipWidth = Math.abs(rightHipPt.x - leftHipPt.x);
        const torsoHeight = Math.abs(
            0.5 * (leftShoulder.y + rightShoulder.y) -
            0.5 * (leftHipPt.y + rightHipPt.y)
        ) + 0.001;
        const shoToTorsoRatio = shoulderWidth / torsoHeight;

        if (shoToTorsoRatio > 0.45) {
            bodyOrientation = 'front';
        } else if (shoToTorsoRatio < 0.26) {
            bodyOrientation = 'side';
        } else {
            const shoulderHipRatio = shoulderWidth / (hipWidth + 0.001);
            bodyOrientation = shoulderHipRatio > 1.2 ? 'front' : 'side';
        }
    }

    return {
        tMs,
        leftElbow,
        rightElbow,
        leftKnee,
        rightKnee,
        leftHip,
        rightHip,
        leftShoulderJoint,
        rightShoulderJoint,
        leftShoulderTorso,
        rightShoulderTorso,
        leftWristY: N(LM.LEFT_WRIST).y,
        rightWristY: N(LM.RIGHT_WRIST).y,
        leftShoulderY: N(LM.LEFT_SHOULDER).y,
        rightShoulderY: N(LM.RIGHT_SHOULDER).y,
        noseY: N(LM.NOSE).y,
        leftShoulderX: N(LM.LEFT_SHOULDER).x,
        rightShoulderX: N(LM.RIGHT_SHOULDER).x,
        leftHipX: N(LM.LEFT_HIP).x,
        rightHipX: N(LM.RIGHT_HIP).x,
        leftWristX: N(LM.LEFT_WRIST).x,
        rightWristX: N(LM.RIGHT_WRIST).x,
        leftKneeX: N(LM.LEFT_KNEE).x,
        rightKneeX: N(LM.RIGHT_KNEE).x,
        leftAnkleX,
        rightAnkleX,
        leftAnkleY,
        rightAnkleY,
        stanceWidth,
        bodyOrientation,
        visArms: meanVisibility(normalized, armsIdx),
        visLegs: meanVisibility(normalized, legsIdx),
        shoulderWidth,
        leftThumbY: N(LM.LEFT_THUMB).y,
        leftPinkyY: N(LM.LEFT_PINKY).y,
        rightThumbY: N(LM.RIGHT_THUMB).y,
        rightPinkyY: N(LM.RIGHT_PINKY).y,
        leftThumbX: N(LM.LEFT_THUMB).x,
        leftPinkyX: N(LM.LEFT_PINKY).x,
        rightThumbX: N(LM.RIGHT_THUMB).x,
        rightPinkyX: N(LM.RIGHT_PINKY).x,
        leftElbowX: N(13).x,
        rightElbowX: N(14).x,
    };
}

// ============================================================
// 6. BASE FSM CLASS
// ============================================================

export class RepFSM {
    public state: "LOW" | "HIGH" = "LOW";
    public reps = 0;
    public feedback = "";

    private metricS: number | null = null;
    private metricPrev: number | null = null;
    private lastMotionT: number | null = null;
    private enteredHighT: number | null = null;
    private cycleStartT: number | null = null;
    private cycleMin: number | null = null;
    private cycleMax: number | null = null;

    constructor(
        public name: string,
        public minVis = 0.6,
        public emaAlpha = 0.25,
        public idleVelTh = 0.5,
        public idleMs = 1000,
        public highHoldMs = 110,
        public minRepMs = 500,
        public maxRepMs = 12000,
        public minRomDeg = 40
    ) { }

    visibilityOk(_f: PoseFeatures): boolean { return true; }
    metric(_f: PoseFeatures): number { throw new Error("not implemented"); }
    isLow(_m: number, _f: PoseFeatures): boolean { throw new Error("not implemented"); }
    isHigh(_m: number, _f: PoseFeatures): boolean { throw new Error("not implemented"); }
    extraValid(_f: PoseFeatures): boolean { return true; }
    evaluateFeedback(_m: number, _f: PoseFeatures): void { }

    private updateRom(m: number) {
        if (this.cycleMin === null) this.cycleMin = m;
        else this.cycleMin = Math.min(this.cycleMin, m);
        if (this.cycleMax === null) this.cycleMax = m;
        else this.cycleMax = Math.max(this.cycleMax, m);
    }

    update(f: PoseFeatures): { delta: number; debug: any } {
        if (!this.visibilityOk(f)) {
            this.feedback = "Not visible";
            return { delta: 0, debug: { name: this.name, state: this.state, note: "visibility_fail" } };
        }

        const t = f.tMs;
        const mRaw = this.metric(f);
        this.metricS = this.metricS === null
            ? mRaw
            : this.emaAlpha * mRaw + (1 - this.emaAlpha) * this.metricS;

        if (this.metricPrev === null) {
            this.metricPrev = this.metricS;
            this.lastMotionT = t;
            this.evaluateFeedback(this.metricS, f);
            return { delta: 0, debug: { name: this.name, state: this.state, m: this.metricS } };
        }

        const vel = Math.abs(this.metricS - this.metricPrev);
        this.metricPrev = this.metricS;
        if (vel >= this.idleVelTh) this.lastMotionT = t;

        if (this.lastMotionT !== null && (t - this.lastMotionT) > this.idleMs) {
            this.state = "LOW";
            this.enteredHighT = null;
            this.cycleStartT = null;
            this.cycleMin = this.cycleMax = null;
            this.evaluateFeedback(this.metricS, f);
            return { delta: 0, debug: { name: this.name, state: this.state, note: "idle" } };
        }

        this.updateRom(this.metricS);

        if (this.state === "LOW") {
            if (this.isHigh(this.metricS, f) && this.extraValid(f)) {
                this.state = "HIGH";
                this.enteredHighT = t;
                if (this.cycleStartT === null) this.cycleStartT = t;
            }
            this.evaluateFeedback(this.metricS, f);
            return { delta: 0, debug: { name: this.name, state: this.state, m: this.metricS } };
        }

        // state === "HIGH"
        if (this.enteredHighT !== null && (t - this.enteredHighT) < this.highHoldMs) {
            this.evaluateFeedback(this.metricS, f);
            return { delta: 0, debug: { name: this.name, state: this.state, m: this.metricS, note: "hold_high" } };
        }

        if (this.isLow(this.metricS, f)) {
            const dur = this.cycleStartT ? (t - this.cycleStartT) : 0;
            const rom = (this.cycleMax !== null && this.cycleMin !== null)
                ? (this.cycleMax - this.cycleMin)
                : 0;
            if (dur >= this.minRepMs && dur <= this.maxRepMs && rom >= this.minRomDeg) {
                this.reps++;
            }
            this.state = "LOW";
            this.enteredHighT = null;
            this.cycleStartT = null;
            this.cycleMin = this.cycleMax = null;
        }
        this.evaluateFeedback(this.metricS, f);
        return { delta: 0, debug: { name: this.name, state: this.state, m: this.metricS } };
    }
}

// ============================================================
// 7. WRIST ROTATION DETECTION (HAMMER CURL)
// ============================================================

/**
 * Deteksi rotasi pergelangan tangan untuk HAMMER CURL
 * Hammer Curl = posisi netral (telapak tangan saling berhadapan)
 * @returns true jika posisi pergelangan tangan benar untuk Hammer Curl
 */
export function isHammerCurlWristPosition(landmarks: Vec3[]): boolean {
    const leftWrist = landmarks[LM.LEFT_WRIST];
    const leftThumb = landmarks[LM.LEFT_THUMB];
    const leftPinky = landmarks[LM.LEFT_PINKY];
    const rightWrist = landmarks[LM.RIGHT_WRIST];
    const rightThumb = landmarks[LM.RIGHT_THUMB];
    const rightPinky = landmarks[LM.RIGHT_PINKY];

    if (!leftWrist || !leftThumb || !leftPinky || !rightWrist || !rightThumb || !rightPinky) {
        return true;
    }

    const leftThumbVec = { x: leftThumb.x - leftWrist.x, y: leftThumb.y - leftWrist.y };
    const leftPinkyVec = { x: leftPinky.x - leftWrist.x, y: leftPinky.y - leftWrist.y };
    const rightThumbVec = { x: rightThumb.x - rightWrist.x, y: rightThumb.y - rightWrist.y };
    const rightPinkyVec = { x: rightPinky.x - rightWrist.x, y: rightPinky.y - rightWrist.y };

    const leftAngle = Math.atan2(
        leftThumbVec.x * leftPinkyVec.y - leftThumbVec.y * leftPinkyVec.x,
        leftThumbVec.x * leftPinkyVec.x + leftThumbVec.y * leftPinkyVec.y
    ) * 180 / Math.PI;

    const rightAngle = Math.atan2(
        rightThumbVec.x * rightPinkyVec.y - rightThumbVec.y * rightPinkyVec.x,
        rightThumbVec.x * rightPinkyVec.x + rightThumbVec.y * rightPinkyVec.y
    ) * 180 / Math.PI;

    const isLeftNeutral = Math.abs(leftAngle) < 30;
    const isRightNeutral = Math.abs(rightAngle) < 30;

    return isLeftNeutral && isRightNeutral;
}

/**
 * Validasi posisi pergelangan tangan untuk Hammer Curl
 * @returns feedback jika posisi salah
 */
export function validateHammerCurlWrist(landmarks: Vec3[]): { valid: boolean; feedback: string } {
    if (!landmarks || landmarks.length < 23) {
        return { valid: true, feedback: "" };
    }

    const isHammer = isHammerCurlWristPosition(landmarks);

    if (!isHammer) {
        return {
            valid: false,
            feedback: "🔄 Rotate wrists! Palms facing EACH OTHER for Hammer Curl!"
        };
    }

    return { valid: true, feedback: "" };
}

// ============================================================
// 8. EXERCISE COUNTERS
// ============================================================

// ==================== 8.1 BICEP CURL ====================

export class BicepCurlCounter extends RepFSM {
    private side: 'left' | 'right';

    constructor(side: 'left' | 'right') {
        super("bicep_curl", 0.3, 0.25, 0.6, 1000, 80, 300, 12000, 50);
        this.side = side;
    }

    visibilityOk(f: PoseFeatures) { return f.visArms >= this.minVis; }
    metric(f: PoseFeatures) { return this.side === 'right' ? f.rightElbow : f.leftElbow; }
    isLow(m: number) { return m >= 120; }
    isHigh(m: number) { return m <= 95; }

    evaluateFeedback(m: number, _f: PoseFeatures) {
        if (this.state === "LOW" && m > 95 && m < 120) {
            this.feedback = "Curl higher";
        } else if (this.state === "HIGH" && m > 95 && m < 120) {
            this.feedback = "Arm straight";
        } else {
            this.feedback = "Good";
        }
    }

    extraValid(f: PoseFeatures) {
    return true; // Semua orientasi diizinkan
    }
    }

// ==================== 8.2 HAMMER CURL ====================

export class HammerCurlCounter extends RepFSM {
    private side: 'left' | 'right';
    private landmarks: Vec3[] = [];

    constructor(side: 'left' | 'right') {
        super("hammer_curl", 0.3, 0.25, 0.5, 1000, 80, 200, 12000, 10);
        this.side = side;
    }

    visibilityOk(f: PoseFeatures) { 
        return f.visArms >= this.minVis; 
    }

    metric(f: PoseFeatures): number {
        return this.side === 'left' ? f.leftElbow : f.rightElbow;
    }

    isLow(m: number): boolean {
        return m >= 120;
    }

    isHigh(m: number): boolean {
        return m <= 95;
    }

    setLandmarks(landmarks: Vec3[]) {
        this.landmarks = landmarks;
    }

    private checkWristRotation(): boolean {
        if (this.landmarks && this.landmarks.length > 0) {
            const wristCheck = validateHammerCurlWrist(this.landmarks);
            if (!wristCheck.valid) {
                this.feedback = wristCheck.feedback;
                return false;
            }
        }
        return true;
    }

    override update(f: PoseFeatures): { delta: number; debug: any } {
        if (!this.visibilityOk(f)) {
            this.feedback = "Not visible";
            return { delta: 0, debug: { name: this.name, state: this.state, note: "visibility_fail" } };
        }

        if (!this.checkWristRotation()) {
            return { delta: 0, debug: { name: this.name, state: this.state, note: "wrist_error" } };
        }

        return super.update(f);
    }

    override extraValid(f: PoseFeatures): boolean {
        return true;
    }

    override evaluateFeedback(m: number, _f: PoseFeatures): void {
        if (this.state === "LOW" && m > 95 && m < 120) {
            this.feedback = "Curl higher";
        } else if (this.state === "HIGH" && m > 95 && m < 120) {
            this.feedback = "Arm straight";
        } else {
            this.feedback = "Good";
        }
    }
}

// ==================== 8.3 OVERHEAD PRESS ====================

export class OverheadPressCounter extends RepFSM {
    constructor() {
        super("overhead_press", 0.3, 0.2, 0.3, 800, 80, 300, 12000, 30);
    }

    visibilityOk(f: PoseFeatures) { return f.visArms >= this.minVis; }
    metric(f: PoseFeatures) { return Math.min(f.leftElbow, f.rightElbow); }
    isLow(m: number) { return m <= 140; }
    isHigh(m: number) { return m >= 150; }

    extraValid(f: PoseFeatures) {
    const isHandsUpL = f.leftWristY < f.leftShoulderY;
    const isHandsUpR = f.rightWristY < f.rightShoulderY;
    return isHandsUpL && isHandsUpR; // Hapus validasi orientasi
    }

    evaluateFeedback(m: number, _f: PoseFeatures) {
        if (this.state === "LOW" && m < 150) {
            this.feedback = "⬆️ Press up!";
        } else if (this.state === "HIGH" && m > 110) {
            this.feedback = "⬇️ Lower to shoulders!";
        } else if (this.state === "LOW") {
            this.feedback = "🔽 Start position (at shoulders)";
        } else {
            this.feedback = "⬆️ Full press!";
        }
    }
}

// ==================== 8.4 LATERAL RAISES ====================

export class LateralRaiseCounter extends RepFSM {
    constructor() {
        super("lateral_raises", 0.3, 0.25, 0.6, 900, 80, 400, 12000, 40);
    }

    visibilityOk(f: PoseFeatures) { return f.visArms >= this.minVis; }
    metric(f: PoseFeatures) { return Math.min(f.leftShoulderJoint, f.rightShoulderJoint); }
    isLow(m: number) { return m <= 55; }
    isHigh(m: number) { return m >= 75; }

    extraValid(f: PoseFeatures) {
        const elbowStraight = f.leftElbow >= 140 && f.rightElbow >= 140;
        return elbowStraight && f.bodyOrientation !== 'side';
    }

    evaluateFeedback(m: number, f: PoseFeatures) {
        const elbow = Math.min(f.leftElbow, f.rightElbow);
        if (elbow < 150) {
            this.feedback = "Arms straight";
        } else if (this.state === "LOW" && m < 75) {
            this.feedback = "Raise higher";
        } else if (this.state === "HIGH" && m > 30) {
            this.feedback = "Lower arms";
        } else {
            this.feedback = "Good";
        }
    }
}

// ==================== 8.5 FRONT RAISE ====================

export class FrontRaiseCounter extends RepFSM {
    constructor() {
        super("front_raise", 0.3, 0.15, 0.5, 800, 80, 300, 8000, 20);
    }

    visibilityOk(f: PoseFeatures) { return f.visArms >= 0.4; }

    metric(f: PoseFeatures): number {
        return (f.leftShoulderJoint + f.rightShoulderJoint) / 2;
    }

    isLow(m: number, _f: PoseFeatures): boolean {
        return m < 40;
    }

    isHigh(m: number, _f: PoseFeatures): boolean {
        return m >= 45 && m <= 110;
    }


    extraValid(f: PoseFeatures) {
    const elbowStraight = f.leftElbow >= 140 && f.rightElbow >= 140;
    return elbowStraight;
    }

    private isFrontRaiseLoose(f: PoseFeatures): boolean {
        const centerX = (f.leftHipX + f.rightHipX) / 2;
        const leftWristDist = Math.abs(f.leftWristX - centerX);
        const rightWristDist = Math.abs(f.rightWristX - centerX);
        const avgWristDist = (leftWristDist + rightWristDist) / 2;
        const shoulderWidth = Math.abs(f.rightShoulderX - f.leftShoulderX);
        const wristWidth = Math.abs(f.rightWristX - f.leftWristX);
        const widthRatio = wristWidth / (shoulderWidth + 0.001);

        return avgWristDist < 0.30 && widthRatio < 1.8;
    }

    evaluateFeedback(m: number, f: PoseFeatures): void {
        if (this.state === "LOW") {
            if (m >= 45) {
                this.feedback = "⬆️ FRONT RAISE!";
            } else if (m > 25) {
                this.feedback = "⬆️ Lift higher!";
            } else {
                this.feedback = "Start position";
            }
        } else {
            if (m < 40) {
                this.feedback = "⬇️ LOWER! Complete rep!";
            } else if (m > 110) {
                this.feedback = "⚠️ Too high! Lower to shoulder height";
            } else {
                this.feedback = "⬆️ Hold at shoulder height";
            }
        }
    }
}

// ==================== 8.6 SQUAT ====================

export class SquatCounter extends RepFSM {
    constructor() {
        super("squat", 0.3, 0.25, 0.6, 800, 80, 400, 12000, 15);
    }

    visibilityOk(f: PoseFeatures) { return f.visLegs >= this.minVis; }
    metric(f: PoseFeatures) { return Math.min(f.leftKnee, f.rightKnee); }
    isLow(m: number) { return m >= 150; }
    isHigh(m: number) { return m <= 105; }

    evaluateFeedback(m: number, _f: PoseFeatures) {
        if (this.state === "LOW" && m > 105 && m < 150) {
            this.feedback = "⬇️ Squat deeper!";
        } else if (this.state === "HIGH" && m > 105 && m < 150) {
            this.feedback = "⬆️ Stand tall!";
        } else if (this.state === "LOW") {
            this.feedback = "Standing";
        } else {
            this.feedback = "Squat down!";
        }
    }

// ✅ SESUDAH
    extraValid(f: PoseFeatures) {
    return true; // Semua orientasi diizinkan
  }
}

// ==================== 8.7 SUMO SQUAT ====================

export class SumoSquatCounter extends RepFSM {
    constructor() {
        super("sumo_squat", 0.3, 0.25, 0.8, 800, 90, 400, 12000, 20);
    }

    visibilityOk(f: PoseFeatures) { return f.visLegs >= this.minVis; }
    metric(f: PoseFeatures) { return Math.min(f.leftKnee, f.rightKnee); }
    isLow(m: number) { return m >= 160; }
    isHigh(m: number) { return m <= 125; }


    extraValid(f: PoseFeatures) { 
    return true; 
    }

    evaluateFeedback(m: number, _f: PoseFeatures) {
        if (this.state === "LOW" && m > 125) {
            this.feedback = "Squat deeper";
        } else if (this.state === "HIGH" && m < 160) {
            this.feedback = "Stand tall";
        } else {
            this.feedback = "Good";
        }
    }
}

// ==================== 8.8 DEADLIFT ====================

export class DeadliftCounter extends RepFSM {
    constructor() {
        super("deadlift", 0.3, 0.25, 0.8, 800, 90, 400, 12000, 20);
    }

    visibilityOk(f: PoseFeatures) {
        return f.visLegs >= this.minVis && f.visArms >= 0.4;
    }

    metric(f: PoseFeatures) { return Math.min(f.leftHip, f.rightHip); }
    isLow(m: number) { return m >= 150; }

    isHigh(m: number, f: PoseFeatures) {
        const knee = Math.min(f.leftKnee, f.rightKnee);
        return m <= 140 && knee > 40;
    }

    evaluateFeedback(m: number, _f: PoseFeatures) {
        if (this.state === "LOW" && m > 120) {
            this.feedback = "Hinge lower";
        } else if (this.state === "HIGH" && m < 160) {
            this.feedback = "Stand tall";
        } else {
            this.feedback = "Good";
        }
    }

    // ✅ SESUDAH
    extraValid(f: PoseFeatures) {
    const isElbowStraight = f.leftElbow > 150 && f.rightElbow > 150;
    return isElbowStraight; // Hapus validasi orientasi
  }
}

// ==================== 8.9 SUMO DEADLIFT ====================

export class SumoDeadliftCounter extends RepFSM {
    constructor() {
        // ✅ Turunkan threshold
        super(
            "sumo_deadlift", 0.3, 0.25, 0.8, 800, 150, 500, 12000, 20  );
    }

    visibilityOk(f: PoseFeatures) { return f.visLegs >= this.minVis; }
    

    metric(f: PoseFeatures) { 
        return (f.leftKnee + f.rightKnee) / 2; 
    }
    
    // ✅ Threshold diturunkan
    isLow(m: number) { return m >= 140; }  
    isHigh(m: number) { return m <= 115; } 

    extraValid(f: PoseFeatures) {
        const sWidth = f.shoulderWidth > 0 ? f.shoulderWidth : 0.20;
        const sumoStanceRatio = f.stanceWidth / sWidth;
        
        // ✅ Turunkan stance requirement
        return sumoStanceRatio >= 1.1; // 1.2 → 1.1
    }

    evaluateFeedback(m: number, _f: PoseFeatures) {
        // ✅ Feedback lebih akurat
        if (this.state === "LOW" && m > 115 && m < 140) {
            this.feedback = "⬇️ Lower more! Bend knees more";
        } else if (this.state === "HIGH" && m > 115 && m < 140) {
            this.feedback = "⬆️ Stand up! Lock knees out";
        } else if (this.state === "LOW" && m >= 140) {
            this.feedback = "⬇️ Good position! Ready to lift";
        } else if (this.state === "HIGH" && m <= 115) {
            this.feedback = "⬆️ Stand tall! Drive through hips";
        } else {
            this.feedback = "Good";
        }
    }
}

// ==================== 8.10 LUNGES ====================

export class LungeCounter extends RepFSM {
    constructor() {
        super("lunges", 0.3, 0.25, 0.8, 900, 80, 400, 12000, 20);
    }

    visibilityOk(f: PoseFeatures) { return f.visLegs >= this.minVis; }

    metric(f: PoseFeatures) { return Math.min(f.leftKnee, f.rightKnee); }

    isLow(_m: number, f: PoseFeatures) {
        return f.leftKnee > 150 && f.rightKnee > 150;
    }

    // 🔽 PERUBAHAN: ambang dilonggarkan
    isHigh(_m: number, f: PoseFeatures) {
        const front = Math.min(f.leftKnee, f.rightKnee);
        const back = Math.max(f.leftKnee, f.rightKnee);
        return front < 140 && back > 130; 
    }

    evaluateFeedback(m: number, _f: PoseFeatures) {
        if (this.state === "LOW" && m > 130) {
            this.feedback = "Drop knee deeper";
        } else if (this.state === "HIGH" && m < 150) {
            this.feedback = "Push up";
        } else {
            this.feedback = "Good";
        }
    }

    // ✅ TETAP: masih mewajibkan side view
    extraValid(f: PoseFeatures) { return f.bodyOrientation === 'side'; }
}
// ==================== 8.11 SIDE LUNGES ====================

export class SideLungesCounter extends RepFSM {
    constructor() {
        super("side_lunges", 0.3, 0.25, 0.8, 900, 80, 400, 12000, 20);
    }

    visibilityOk(f: PoseFeatures) { return f.visLegs >= this.minVis; }

    metric(f: PoseFeatures) { return Math.min(f.leftKnee, f.rightKnee); }

    isLow(_m: number, f: PoseFeatures) {
        return f.leftKnee > 150 && f.rightKnee > 150;
    }

    isHigh(_m: number, f: PoseFeatures) {
        const leftLunge = f.leftKnee < 110 && f.rightKnee > 150;
        const rightLunge = f.rightKnee < 110 && f.leftKnee > 150;
        return leftLunge || rightLunge;
    }

    evaluateFeedback(m: number, _f: PoseFeatures) {
        if (this.state === "LOW" && m > 110) {
            this.feedback = "Lunge deeper";
        } else if (this.state === "HIGH" && m < 150) {
            this.feedback = "Return to center";
        } else {
            this.feedback = "Good";
        }
    }

// Saran: izinkan semua, karena gerakan ke samping dari depan lebih jelas
    extraValid(f: PoseFeatures) {
    const kneeDiff = Math.abs(f.leftKnee - f.rightKnee);
    const sWidth = f.shoulderWidth > 0 ? f.shoulderWidth : 0.20;
    const stanceRatio = f.stanceWidth / sWidth;
    // Validasi berbasis metrik, bukan orientasi
    return stanceRatio >= 0.8 && kneeDiff >= 15;
  }
  }

// ==================== 8.12 UP RIGHT ====================

export class UpRightCounter extends RepFSM {
    constructor() {
        super("up_right", 0.3, 0.25, 0.6, 900, 80, 400, 12000, 40);
    }

    visibilityOk(f: PoseFeatures) { return f.visArms >= this.minVis; }
    metric(f: PoseFeatures) { return Math.min(f.leftElbow, f.rightElbow); }
    isLow(m: number) { return m > 140; }
    isHigh(m: number) { return m < 100; }

    // ✅ SESUDAH
    extraValid(f: PoseFeatures) { 
    return true; // Semua orientasi diizinkan
}

    evaluateFeedback(m: number, _f: PoseFeatures) {
        if (this.state === "LOW" && m > 100 && m < 140) {
            this.feedback = "Pull higher";
        } else if (this.state === "HIGH" && m > 100 && m < 140) {
            this.feedback = "Lower arms";
        } else {
            this.feedback = "Good";
        }
    }
}

// ==================== 8.13 HIGH PULL ====================

export class HighPullCounter extends RepFSM {
    constructor() {
        super("high_pull", 0.3, 0.25, 0.8, 900, 90, 500, 12000, 40);
    }

    visibilityOk(f: PoseFeatures) { return f.visArms >= this.minVis; }

    metric(f: PoseFeatures) { return Math.min(f.leftElbow, f.rightElbow); }

    isLow(m: number, f: PoseFeatures) {
        const hip = Math.min(f.leftHip, f.rightHip);
        return m > 140 && hip < 155;
    }

    isHigh(m: number, f: PoseFeatures) {
        const hip = Math.min(f.leftHip, f.rightHip);
        return m < 100 && hip > 160;
    }

    evaluateFeedback(m: number, _f: PoseFeatures) {
        if (this.state === "LOW" && m > 100 && m < 140) {
            this.feedback = "Pull higher";
        } else if (this.state === "HIGH" && m > 100 && m < 140) {
            this.feedback = "Lower and hinge";
        } else {
            this.feedback = "Good";
        }
    }

    // ✅ SESUDAH
    extraValid(f: PoseFeatures) { 
    return true; // Semua orientasi diizinkan
    }
}

// ==================== 8.14 DUMBBELL THRUSTER ====================

export class DumbbellThrusterCounter extends RepFSM {
    constructor() {
        super("dumbbell_thruster", 0.3, 0.3, 0.8, 900, 90, 400, 12000, 30);
    }

    visibilityOk(f: PoseFeatures) {
        return f.visArms >= this.minVis && f.visLegs >= this.minVis;
    }

    metric(f: PoseFeatures) { return Math.min(f.leftKnee, f.rightKnee); }

    isLow(m: number, f: PoseFeatures) {
        const elbow = Math.min(f.leftElbow, f.rightElbow);
        return m > 150 && elbow > 150;
    }

    isHigh(m: number, f: PoseFeatures) {
        const elbow = Math.min(f.leftElbow, f.rightElbow);
        return m < 110 && elbow < 100;
    }

    evaluateFeedback(m: number, f: PoseFeatures) {
        const elbow = Math.min(f.leftElbow, f.rightElbow);
        if (this.state === "LOW" && m > 110 && m < 150) {
            this.feedback = "Squat deeper";
        } else if (this.state === "HIGH" && m < 150 && elbow < 150) {
            this.feedback = "Press up";
        } else {
            this.feedback = "Good";
        }
    }

    // ✅ SESUDAH
    extraValid(f: PoseFeatures) { 
    return true; // Semua orientasi diizinkan
    }
}

// ==================== 8.15 DUMBBELL PUSH CLEAN JERK ====================

export class DumbbellPushCleanJerkCounter extends RepFSM {
    private phase: 'start' | 'clean_dip' | 'clean_catch' | 'jerk_dip' | 'overhead' = 'start';
    private phaseStartTime: number = 0;

    constructor() {
        super("dumbbell_push_clean_jerk", 0.3, 0.2, 0.3, 800, 80, 300, 12000, 10);
    }

    visibilityOk(f: PoseFeatures) {
        return f.visArms >= 0.3 && f.visLegs >= 0.3;
    }

    metric(f: PoseFeatures): number { return 0; }
    isLow(m: number, f: PoseFeatures): boolean { return true; }
    isHigh(m: number, f: PoseFeatures): boolean { return true; }
    extraValid(f: PoseFeatures): boolean { return true; }

    evaluateFeedback(m: number, f: PoseFeatures): void {
        const knee = Math.min(f.leftKnee, f.rightKnee);
        const elbow = Math.min(f.leftElbow, f.rightElbow);
        const hip = Math.min(f.leftHip, f.rightHip);

        switch (this.phase) {
            case 'start':
                if (knee > 140 && elbow > 140 && hip > 140)
                    this.feedback = "🔽 START: Stand tall, arms down";
                else
                    this.feedback = "🔽 Stand tall with arms straight down";
                break;
            case 'clean_dip':
                if (knee > 100 && knee < 160 && elbow > 140)
                    this.feedback = "🦵 CLEAN DIP: Bend knees!";
                else
                    this.feedback = "🦵 Dip knees, keep arms straight";
                break;
            case 'clean_catch':
                if (knee > 140 && elbow > 40 && elbow < 120)
                    this.feedback = "⬆️ CLEAN: Pull to shoulders!";
                else
                    this.feedback = "⬆️ Pull dumbbells to shoulders";
                break;
            case 'jerk_dip':
                if (knee > 120 && knee < 170 && elbow > 40 && elbow < 120)
                    this.feedback = "🦵 JERK DIP: Bend knees!";
                else
                    this.feedback = "🦵 Dip for jerk, keep elbows bent";
                break;
            case 'overhead':
                if (knee > 140 && elbow > 130)
                    this.feedback = "⬆️ JERK OVERHEAD: Press up!";
                else
                    this.feedback = "⬆️ Press overhead, straight legs";
                break;
            default:
                this.feedback = "Good";
        }
    }

    override update(f: PoseFeatures): { delta: number; debug: any } {
        if (!this.visibilityOk(f)) {
            this.phase = 'start';
            this.phaseStartTime = 0;
            return { delta: 0, debug: { phase: 'reset' } };
        }

        const knee = Math.min(f.leftKnee, f.rightKnee);
        const elbow = Math.min(f.leftElbow, f.rightElbow);
        const hip = Math.min(f.leftHip, f.rightHip);

        const now = f.tMs;
        if (this.phaseStartTime === 0) this.phaseStartTime = now;

        switch (this.phase) {
            case 'start':
                if (knee < 150 && knee > 100 && elbow > 140 && hip > 140) {
                    this.phase = 'clean_dip';
                    this.phaseStartTime = now;
                    console.log('[CleanJerk] → clean_dip');
                } else if (knee < 100) {
                    this.phase = 'start';
                    this.phaseStartTime = now;
                    console.log('[CleanJerk] → reset (too deep)');
                }
                break;

            case 'clean_dip':
                if (knee > 150 && elbow > 40 && elbow < 120 && hip > 140) {
                    this.phase = 'clean_catch';
                    this.phaseStartTime = now;
                    console.log('[CleanJerk] → clean_catch');
                } else if (knee < 90) {
                    this.phase = 'start';
                    this.phaseStartTime = now;
                    console.log('[CleanJerk] → reset (too deep)');
                }
                break;

            case 'clean_catch':
                if (knee < 160 && knee > 120 && elbow > 40 && elbow < 120) {
                    this.phase = 'jerk_dip';
                    this.phaseStartTime = now;
                    console.log('[CleanJerk] → jerk_dip');
                } else if (knee > 150 && elbow > 120) {
                    this.phase = 'start';
                    this.phaseStartTime = now;
                    console.log('[CleanJerk] → reset (elbow straight)');
                }
                break;

            case 'jerk_dip':
                if (knee > 140 && elbow > 130 && hip > 140) {
                    this.phase = 'overhead';
                    this.phaseStartTime = now;
                    console.log('[CleanJerk] → overhead');
                } else if (knee > 150 && elbow > 40 && elbow < 120) {
                    this.phase = 'clean_catch';
                    this.phaseStartTime = now;
                    console.log('[CleanJerk] → back to clean_catch');
                }
                break;

            case 'overhead':
                if (knee > 140 && elbow > 130) {
                    const dur = now - this.phaseStartTime;
                    if (dur >= this.minRepMs) {
                        this.reps++;
                        console.log(`[CleanJerk] ✅ Rep ${this.reps}! dur=${dur}ms`);
                        this.feedback = `✅ Rep ${this.reps}!`;
                        this.phase = 'start';
                        this.phaseStartTime = 0;
                        return { delta: 1, debug: { phase: 'start', note: 'rep' } };
                    }
                    this.feedback = `⏳ Hold ${Math.round(dur / 1000)}s`;
                } else if (knee > 150 && elbow > 40 && elbow < 120) {
                    this.phase = 'clean_catch';
                    this.phaseStartTime = now;
                    console.log('[CleanJerk] → back to clean_catch (no rep)');
                } else {
                    this.phase = 'start';
                    this.phaseStartTime = 0;
                    console.log('[CleanJerk] → reset (invalid)');
                }
                break;
        }

        return { delta: 0, debug: { phase: this.phase } };
    }
}

// ==================== 8.16 DUMBBELL PUSH JERK ====================

export class DumbbellPushJerkCounter extends RepFSM {
    private dipDone = false;
    private rackDone = false;
    private phase: 'start' | 'dip' | 'rack' | 'drive' | 'overhead' = 'start';

    constructor() {
        super("dumbbell_push_jerk", 0.3, 0.15, 0.3, 600, 50, 200, 8000, 10);
    }

    visibilityOk(f: PoseFeatures) {
        return f.visArms >= 0.3 && f.visLegs >= 0.3;
    }

    metric(f: PoseFeatures): number {
        return (f.leftElbow + f.rightElbow) / 2;
    }

    isLow(m: number, f: PoseFeatures): boolean {
        const knee = Math.min(f.leftKnee, f.rightKnee);
        return m >= 50 && m <= 140 && knee >= 120;
    }

    isHigh(m: number, f: PoseFeatures): boolean {
        const knee = Math.min(f.leftKnee, f.rightKnee);
        return m > 130 && knee >= 150;
    }

    extraValid(f: PoseFeatures): boolean {
        return true;
    }

    evaluateFeedback(m: number, f: PoseFeatures): void {
        const knee = Math.min(f.leftKnee, f.rightKnee);
        const elbow = Math.min(f.leftElbow, f.rightElbow);

        switch (this.phase) {
            case 'start':
                this.feedback = "🔽 START: Stand tall, elbows at shoulders";
                break;
            case 'dip':
                this.feedback = "🦵 DIP: Bend knees!";
                break;
            case 'rack':
                this.feedback = "🔽 RACK: Ready to press!";
                break;
            case 'drive':
                this.feedback = "⚡ DRIVE: Explode up!";
                break;
            case 'overhead':
                this.feedback = "⬆️ OVERHEAD: Rep! ✅";
                break;
            default:
                this.feedback = "Good";
        }
    }

    override update(f: PoseFeatures): { delta: number; debug: any } {
        const knee = Math.min(f.leftKnee, f.rightKnee);
        const elbow = Math.min(f.leftElbow, f.rightElbow);

        if (!this.visibilityOk(f)) {
            this.phase = 'start';
            this.dipDone = false;
            this.rackDone = false;
            return { delta: 0, debug: { name: this.name, state: this.state, phase: this.phase, note: "not_visible" } };
        }

        switch (this.phase) {
            case 'start':
                if (knee >= 150 && elbow >= 50 && elbow <= 140) {
                    this.phase = 'dip';
                    console.log('[PushJerk] → DIP');
                }
                break;

            case 'dip':
                if (knee >= 120 && knee <= 150 && elbow >= 50 && elbow <= 140) {
                    this.dipDone = true;
                    this.phase = 'rack';
                    console.log('[PushJerk] → RACK');
                } else if (knee >= 150 && elbow >= 50 && elbow <= 140) {
                    this.phase = 'start';
                    console.log('[PushJerk] → BACK TO START');
                }
                break;

            case 'rack':
                if (this.dipDone && knee >= 130 && knee <= 155 && elbow >= 50 && elbow <= 140) {
                    this.rackDone = true;
                    this.phase = 'drive';
                    console.log('[PushJerk] → DRIVE');
                } else if (knee >= 150 && elbow >= 50 && elbow <= 140) {
                    this.phase = 'start';
                    this.dipDone = false;
                    console.log('[PushJerk] → BACK TO START');
                }
                break;

            case 'drive':
                if (this.rackDone && knee >= 150 && elbow > 100 && elbow <= 150) {
                    this.phase = 'overhead';
                    console.log('[PushJerk] → OVERHEAD');
                } else if (knee >= 130 && knee <= 155 && elbow >= 50 && elbow <= 140) {
                    this.phase = 'rack';
                    this.rackDone = false;
                    console.log('[PushJerk] → BACK TO RACK');
                }
                break;

            case 'overhead':
                if (knee >= 150 && elbow > 130) {
                    this.reps++;
                    this.phase = 'start';
                    this.dipDone = false;
                    this.rackDone = false;
                    console.log(`[PushJerk] ✅ REP ${this.reps}!`);
                    return { delta: 1, debug: { name: this.name, state: this.state, phase: 'start', note: 'REP!' } };
                } else if (knee >= 150 && elbow > 100 && elbow <= 130) {
                    this.phase = 'drive';
                    console.log('[PushJerk] → BACK TO DRIVE');
                }
                break;
        }

        return { delta: 0, debug: { name: this.name, state: this.state, phase: this.phase } };
    }
}