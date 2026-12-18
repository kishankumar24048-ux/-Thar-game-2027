export type CameraMode = 'chase' | 'cockpit' | 'hood' | 'orbit' | 'wheel';

export type LightingPreset = 'dawn' | 'day' | 'golden' | 'night';

export type DriveMode = '4H' | '4L';

export type SurfaceType = 'asphalt' | 'dirt' | 'mud' | 'rock' | 'water' | 'grass';

export type SteeringStyle = 'wheel' | 'buttons';

export type VehicleId = 'thar' | 'scorpio' | 'fortuner' | 'sportscar' | 'lamborghini';

export interface VehicleSpec {
  id: VehicleId;
  name: string;
  subtitle: string;
  category: '4x4 Off-Road' | 'Command SUV' | 'Flagship SUV' | 'Sports Coupe' | 'Hypercar';
  price: number;
  defaultColorHex: string;
  topSpeedKmh: number;
  accelMultiplier: number;
  roadGrip: number;
  offroadGrip: number;
  wheelRadius: number;
  wheelWidth: number;
  trackHalfWidth: number;
  frontAxleZ: number;
  rearAxleZ: number;
  minChassisHeight: number;
  suspensionRestLen: number;
  hornFreqs: [number, number];
}

export const GARAGE_VEHICLES: VehicleSpec[] = [
  {
    id: 'thar',
    name: 'Thar 4x4',
    subtitle: 'Iconic Mountain Off-Roader',
    category: '4x4 Off-Road',
    price: 0,
    defaultColorHex: '#b91c1c',
    topSpeedKmh: 155,
    accelMultiplier: 1.42,
    roadGrip: 1.05,
    offroadGrip: 1.08,
    wheelRadius: 0.42,
    wheelWidth: 0.28,
    trackHalfWidth: 0.84,
    frontAxleZ: 1.32,
    rearAxleZ: -1.32,
    minChassisHeight: 0.46,
    suspensionRestLen: 0.30,
    hornFreqs: [410, 515],
  },
  {
    id: 'scorpio',
    name: 'Scorpio N 4x4',
    subtitle: 'Big Daddy SUV · High Torque',
    category: 'Command SUV',
    price: 10000,
    defaultColorHex: '#18181b',
    topSpeedKmh: 178,
    accelMultiplier: 1.62,
    roadGrip: 1.15,
    offroadGrip: 1.0,
    wheelRadius: 0.41,
    wheelWidth: 0.27,
    trackHalfWidth: 0.86,
    frontAxleZ: 1.42,
    rearAxleZ: -1.42,
    minChassisHeight: 0.44,
    suspensionRestLen: 0.28,
    hornFreqs: [390, 495],
  },
  {
    id: 'fortuner',
    name: 'Fortuner Legender',
    subtitle: 'Flagship Highway & Trail Beast',
    category: 'Flagship SUV',
    price: 20000,
    defaultColorHex: '#e7e5e4',
    topSpeedKmh: 198,
    accelMultiplier: 1.78,
    roadGrip: 1.24,
    offroadGrip: 0.98,
    wheelRadius: 0.42,
    wheelWidth: 0.28,
    trackHalfWidth: 0.88,
    frontAxleZ: 1.46,
    rearAxleZ: -1.46,
    minChassisHeight: 0.45,
    suspensionRestLen: 0.28,
    hornFreqs: [430, 540],
  },
  {
    id: 'sportscar',
    name: 'GT Turbo Coupe',
    subtitle: 'Twin-Turbo 4-Lane Sports Car',
    category: 'Sports Coupe',
    price: 50000,
    defaultColorHex: '#2563eb',
    topSpeedKmh: 245,
    accelMultiplier: 2.15,
    roadGrip: 1.45,
    offroadGrip: 0.82,
    wheelRadius: 0.36,
    wheelWidth: 0.26,
    trackHalfWidth: 0.86,
    frontAxleZ: 1.36,
    rearAxleZ: -1.36,
    minChassisHeight: 0.34,
    suspensionRestLen: 0.22,
    hornFreqs: [460, 580],
  },
  {
    id: 'lamborghini',
    name: 'Lamborghini V12',
    subtitle: 'Extreme Stunt & Highway Hypercar',
    category: 'Hypercar',
    price: 100000,
    defaultColorHex: '#eab308',
    topSpeedKmh: 295,
    accelMultiplier: 2.55,
    roadGrip: 1.62,
    offroadGrip: 0.78,
    wheelRadius: 0.35,
    wheelWidth: 0.28,
    trackHalfWidth: 0.90,
    frontAxleZ: 1.38,
    rearAxleZ: -1.38,
    minChassisHeight: 0.31,
    suspensionRestLen: 0.20,
    hornFreqs: [495, 620],
  },
];

export interface TharFinish {
  id: string;
  name: string;
  hex: string;
  accentHex: string;
}

export const THAR_FINISHES: TharFinish[] = [
  { id: 'red', name: 'Rage Red', hex: '#b91c1c', accentHex: '#1c1917' },
  { id: 'beige', name: 'Rocky Beige', hex: '#a89678', accentHex: '#1c1917' },
  { id: 'black', name: 'Napoli Black', hex: '#18181b', accentHex: '#3f3f46' },
  { id: 'bronze', name: 'Blazing Bronze', hex: '#854d27', accentHex: '#1c1917' },
  { id: 'green', name: 'Deep Forest', hex: '#1f3a2c', accentHex: '#1c1917' },
  { id: 'white', name: 'Everest White', hex: '#e7e5e4', accentHex: '#1c1917' },
  { id: 'yellow', name: 'Giallo Yellow', hex: '#eab308', accentHex: '#18181b' },
  { id: 'blue', name: 'Racing Blue', hex: '#2563eb', accentHex: '#0f172a' },
];

export interface ControlInput {
  throttle: number; // 0..1
  brake: number;    // 0..1 (reverse when stopped)
  steer: number;    // -1 (right) .. +1 (left)
  handbrake: boolean;
}

export interface WheelTelemetry {
  compression: number; // 0..1 normalized travel
  slip: number;        // 0..1 wheelspin / slip
  mudSink: number;     // meters sunk into mud
  surface: SurfaceType;
}

export interface VehicleTelemetry {
  speedKmh: number;
  rpm: number;           // 800..6500
  gear: string;          // 'N', '1'..'6', 'R'
  driveMode: DriveMode;
  pitchDeg: number;      // + nose up, - nose down
  rollDeg: number;       // + right tilt, - left tilt
  surface: SurfaceType;
  mudDepth: number;      // 0..1
  mudCoating: number;    // 0..1 accumulated mud on vehicle
  headlightsOn: boolean;
  wheels: [WheelTelemetry, WheelTelemetry, WheelTelemetry, WheelTelemetry];
  checkpointIndex: number;
  totalCheckpoints: number;
  lapCount: number;
  lapTimeSec: number;
  bestLapSec: number | null;
  missionStage: 'pickup' | 'dropoff';
  passengerName: string;
  targetLabel: string;
  targetDistM: number;
  targetBearingDeg: number; // relative angle from vehicle forward (-180..180)
  deliveriesCount: number;
  stuntsCount: number;
  airTimeSec: number;
  nextStuntLabel: string;
  nextStuntDistM: number;
  skyTasksCompleted: number;
  totalSkyTasks: number;
  activeSkyTaskName: string;
  activeSkyTaskDistM: number;
  wantedLevel: number; // 0..3
  policeDistM: number | null;
  escapeProgress: number; // 0..1
  posX: number;
  posZ: number;
  yawRad: number;
  targetX: number;
  targetZ: number;
  checkpointX: number;
  checkpointZ: number;
  isOnFoot: boolean;
  canEnterVehicle: boolean;
  playerHealth: number;
  isDead: boolean;
  trafficBlips: Array<{ x: number; z: number; yaw: number }>;
  policeBlips: Array<{ x: number; z: number; yaw: number }>;
  trainBlip: { x: number; z: number; yaw: number } | null;
}

export interface Checkpoint {
  id: number;
  name: string;
  x: number;
  z: number;
  yaw: number;
}
