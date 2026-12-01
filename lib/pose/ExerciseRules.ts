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

export type Posture = 'standing' | 'sitting';
export interface PostureRange {
    standing: [number, number];
    sitting?: [number, number];   // omit for exercises that only make sense standing
}

export type ExerciseCategory = 'upper_body' | 'lower_body' | 'full_body';

export interface ExerciseConfig {
    name: string;
    category: ExerciseCategory;
    detection: {
        shoulder_static?: [number, number];
        shoulder_down?: [number, number];
        hip_static?: [number, number];
    };
    phase_type: 'start_down' | 'start_up';
    dynamic_angles: {
        [key: string]: [number, number];
    };
    static_angles?: { [key: string]: number };
    // Optional flags for validation
    requires_full_body?: boolean;   // if true, legs must be visible
    requires_front_view?: boolean;  // if true, user must face the camera
    wrist_distance?: [number, number];
    static_targets?: { [joint: string]: PostureRange };
}

const HIP_ANY: PostureRange      = { standing: [170, 180], sitting: [80, 110] };
const HIP_STANDING: PostureRange = { standing: [170, 180] };
const ARM_AT_SIDE: PostureRange  = { standing: [0, 15],    sitting: [0, 15] };
const ARM_STRAIGHT: PostureRange = { standing: [170, 180], sitting: [170, 180] };

export const EXERCISE_CONFIGS: { [key: string]: ExerciseConfig } = {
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
        static_targets: { hip: HIP_ANY, shoulder: ARM_AT_SIDE },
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
        static_targets: { hip: HIP_ANY, shoulder: ARM_AT_SIDE },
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
        static_targets: { hip: HIP_ANY },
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
        static_targets: { hip: HIP_ANY, elbow: ARM_STRAIGHT },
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
        static_targets: { hip: HIP_ANY, elbow: { standing: [130, 180], sitting: [130, 180] } },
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
        static_targets: { hip: HIP_ANY },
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
        static_targets: { knee: { standing: [140, 180] } },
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
        static_targets: { hip: HIP_ANY },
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
        static_targets: { hip: HIP_ANY },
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
        static_targets: { hip: HIP_ANY },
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
        static_targets: { hip: HIP_ANY },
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
        static_targets: { shoulder: { standing: [0, 40] }, elbow: { standing: [140, 180] } },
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
        static_targets: { shoulder: { standing: [0, 40] }, elbow: { standing: [140, 180] } },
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
    static_targets: { hip: HIP_ANY },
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
        static_targets: { hip: HIP_STANDING },
        requires_full_body: true
    }
};