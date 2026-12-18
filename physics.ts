import * as THREE from 'three';
import { PoliceStatus } from './police';
import { sampleSkyBridgeSurface, SKY_BRIDGE_COURSES, SkyBridgeRuntime } from './skyBridges';
import { sampleStuntRampSurface, STUNT_RAMPS, StuntRingRuntime } from './stunts';
import { sampleTerrain, TRAIL_CHECKPOINTS, WATER_LEVEL } from './terrain';
import {
  ControlInput,
  DriveMode,
  GARAGE_VEHICLES,
  SurfaceType,
  VehicleSpec,
  VehicleTelemetry,
  WheelTelemetry,
} from './types';
import { TrafficCollider } from './traffic';
import { HouseCollider, MissionDef } from './village';

// Pre-allocated scratch math helpers (zero GC in loop)
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _worldPos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

export interface PhysicsStepEvents {
  impactStrength: number;
  hardTrafficHit: boolean;
  sprayEvents: Array<{
    wx: number;
    wy: number;
    wz: number;
    vx: number;
    vy: number;
    vz: number;
    surface: SurfaceType;
    intensity: number;
  }>;
  trackEvents: Array<{
    x: number;
    y: number;
    z: number;
    yaw: number;
    surface: SurfaceType;
    opacity: number;
  }>;
  checkpointPassed: number | null;
  lapCompleted: boolean;
  missionEvent: 'picked_up' | 'dropped_off' | null;
  missionPassengerName: string;
  missionStopLabel: string;
  stuntEvent: {
    title: string;
    subtitle: string;
    coins: number;
  } | null;
  skyCompletedCourseIndex: number | null;
  coinsEarned: number;
}

export class TharPhysics {
  public pos = new THREE.Vector3();
  public vel = new THREE.Vector3();
  public yaw = 0;
  public yawRate = 0;
  public pitch = 0;
  public pitchVel = 0;
  public roll = 0;
  public rollVel = 0;

  public steerAngle = 0;
  public steerWheelVisual = 0;
  public driveMode: DriveMode = '4H';
  public headlightsOn = true;
  public mudCoating = 0.08;

  private vehicleSpec: VehicleSpec = GARAGE_VEHICLES[0];
  private wheelMounts: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3] = [
    new THREE.Vector3(0.84, 0, 1.32),
    new THREE.Vector3(-0.84, 0, 1.32),
    new THREE.Vector3(0.84, 0, -1.32),
    new THREE.Vector3(-0.84, 0, -1.32),
  ];

  public wheelOffsetsY: [number, number, number, number] = [-0.20, -0.20, -0.20, -0.20];
  public wheelSpins: [number, number, number, number] = [0, 0, 0, 0];
  public wheelGroundY: [number, number, number, number] = [0, 0, 0, 0];
  public wheelTelemetry: [WheelTelemetry, WheelTelemetry, WheelTelemetry, WheelTelemetry] = [
    { compression: 0.5, slip: 0, mudSink: 0, surface: 'dirt' },
    { compression: 0.5, slip: 0, mudSink: 0, surface: 'dirt' },
    { compression: 0.5, slip: 0, mudSink: 0, surface: 'dirt' },
    { compression: 0.5, slip: 0, mudSink: 0, surface: 'dirt' },
  ];

  // Checkpoint / Lap / Stunt / Sky Bridge progression
  public checkpointIndex = 1;
  public lapCount = 0;
  public lapTimeSec = 0;
  public bestLapSec: number | null = null;
  public stuntsCount = 0;
  public completedSkyIds = new Set<string>();

  // Village Passenger Pick & Drop Mission state
  private houseColliders: HouseCollider[] = [];
  private missions: MissionDef[] = [];
  public missionIndex = 0;
  public missionStage: 'pickup' | 'dropoff' = 'pickup';
  public deliveriesCount = 0;

  private prevWheelCompressions = [0.5, 0.5, 0.5, 0.5];
  private trackDistAccum = [0, 0, 0, 0];
  private rpm = 850;
  private surfaceUnderVehicle: SurfaceType = 'dirt';
  private mudDepthUnderVehicle = 0;
  private airTimeSec = 0;
  private wasOnRamp = false;

  private events: PhysicsStepEvents = {
    impactStrength: 0,
    hardTrafficHit: false,
    sprayEvents: [],
    trackEvents: [],
    checkpointPassed: null,
    lapCompleted: false,
    missionEvent: null,
    missionPassengerName: '',
    missionStopLabel: '',
    stuntEvent: null,
    skyCompletedCourseIndex: null,
    coinsEarned: 0,
  };

  constructor() {
    this.setVehicleSpec(GARAGE_VEHICLES[0]);
    this.resetToTrailhead();
  }

  public setVehicleSpec(spec: VehicleSpec) {
    this.vehicleSpec = spec;
    this.wheelMounts[0].set(spec.trackHalfWidth, 0, spec.frontAxleZ);
    this.wheelMounts[1].set(-spec.trackHalfWidth, 0, spec.frontAxleZ);
    this.wheelMounts[2].set(spec.trackHalfWidth, 0, spec.rearAxleZ);
    this.wheelMounts[3].set(-spec.trackHalfWidth, 0, spec.rearAxleZ);
    const s = sampleTerrain(this.pos.x, this.pos.z);
    this.pos.y = Math.max(this.pos.y, s.height + spec.wheelRadius + 0.16);
  }

  public getVehicleSpec(): VehicleSpec {
    return this.vehicleSpec;
  }

  public setWorldData(colliders: HouseCollider[], missions: MissionDef[]) {
    this.houseColliders = colliders;
    this.missions = missions;
  }

  public getCurrentMission(): MissionDef | null {
    return this.missions.length > 0 ? this.missions[this.missionIndex % this.missions.length] : null;
  }

  public resetToTrailhead() {
    const startCp = TRAIL_CHECKPOINTS[0];
    const ground = sampleTerrain(startCp.x, startCp.z);
    this.pos.set(startCp.x, ground.height + this.vehicleSpec.wheelRadius + 0.18, startCp.z);
    this.vel.set(0, 0, 0);
    this.yaw = startCp.yaw;
    this.yawRate = 0;
    this.pitch = 0;
    this.pitchVel = 0;
    this.roll = 0;
    this.rollVel = 0;
    this.steerAngle = 0;
    this.steerWheelVisual = 0;
    const defOff = -this.vehicleSpec.suspensionRestLen * 0.62;
    this.wheelOffsetsY = [defOff, defOff, defOff, defOff];
    this.checkpointIndex = 1;
    this.lapTimeSec = 0;
    this.mudCoating = 0.08;
    this.airTimeSec = 0;
    this.wasOnRamp = false;
  }

  public recoverUpright() {
    const s = sampleTerrain(this.pos.x, this.pos.z);
    this.pos.y = Math.max(this.pos.y + 0.9, s.height + 0.9);
    this.vel.set(0, 0, 0);
    this.pitch = 0;
    this.roll = 0;
    this.pitchVel = 0;
    this.rollVel = 0;
    this.yawRate = 0;
    this.airTimeSec = 0;
  }

  public step(
    dt: number,
    input: ControlInput,
    trafficColliders: TrafficCollider[] = [],
    policeColliders: TrafficCollider[] = [],
    trainColliders: TrafficCollider[] = [],
    stuntRings: StuntRingRuntime[] = [],
    skyBridges: SkyBridgeRuntime[] = [],
    rainFactor = 0
  ): PhysicsStepEvents {
    this.events.impactStrength = 0;
    this.events.hardTrafficHit = false;
    this.events.sprayEvents.length = 0;
    this.events.trackEvents.length = 0;
    this.events.checkpointPassed = null;
    this.events.lapCompleted = false;
    this.events.missionEvent = null;
    this.events.stuntEvent = null;
    this.events.skyCompletedCourseIndex = null;
    this.events.coinsEarned = 0;

    this.lapTimeSec += dt;

    const spec = this.vehicleSpec;

    // 1. Steering smoothing
    const speedHoriz = Math.hypot(this.vel.x, this.vel.z);
    const maxSteer = THREE.MathUtils.lerp(0.56, 0.22, Math.min(1, speedHoriz / 44));
    const targetSteer = input.steer * maxSteer;
    this.steerAngle = THREE.MathUtils.damp(this.steerAngle, targetSteer, 11, dt);
    this.steerWheelVisual = THREE.MathUtils.damp(this.steerWheelVisual, input.steer, 11, dt);

    // 2. Orientation axes
    _euler.set(this.pitch, this.yaw, this.roll, 'YXZ');
    _quat.setFromEuler(_euler);
    _forward.set(0, 0, 1).applyQuaternion(_quat).normalize();
    _right.set(1, 0, 0).applyQuaternion(_quat).normalize();
    _up.set(0, 1, 0).applyQuaternion(_quat).normalize();

    const forwardSpeed = this.vel.dot(_forward);
    const lateralSpeed = this.vel.dot(_right);

    // 3. Per-Wheel Suspension Ray / Terrain + Stunt Ramp + Elevated Sky-Bridge Sampling
    const suspensionRestLen = spec.suspensionRestLen;
    const maxTravel = suspensionRestLen * 0.85;
    const springK = 44.0;
    const damperC = 8.0;

    let totalVerticalAccel = 0;
    let pitchTorque = 0;
    let rollTorque = 0;
    let groundedWheels = 0;
    let avgGrip = 0;
    let avgMud = 0;
    let anyWheelOnRamp = false;
    let rampSlope = 0;
    let worstSurface: SurfaceType = 'grass';
    const surfaceRank: Record<SurfaceType, number> = {
      asphalt: 0,
      grass: 1,
      dirt: 2,
      rock: 3,
      water: 4,
      mud: 5,
    };

    for (let i = 0; i < 4; i++) {
      const mount = this.wheelMounts[i];
      _worldPos.copy(mount).applyQuaternion(_quat).add(this.pos);

      const sample = sampleTerrain(_worldPos.x, _worldPos.z);
      const rampHit = sampleStuntRampSurface(_worldPos.x, _worldPos.z);
      const skyHit = sampleSkyBridgeSurface(_worldPos.x, _worldPos.y, _worldPos.z);

      const onElevated = rampHit.onRamp || skyHit.onDeck;
      const effectiveGroundY = Math.max(
        sample.height,
        rampHit.onRamp ? rampHit.height : -999,
        skyHit.onDeck ? skyHit.height : -999
      );

      if (rampHit.onRamp) {
        anyWheelOnRamp = true;
        rampSlope = Math.max(rampSlope, rampHit.slopeRatio);
      }

      const mudSink = onElevated ? 0 : sample.mudDepth * 0.19;
      const supportY = effectiveGroundY - mudSink;

      const distMountToGround = _worldPos.y - (supportY + spec.wheelRadius);
      const rawCompression = suspensionRestLen - distMountToGround;
      const compression = THREE.MathUtils.clamp(rawCompression, 0, maxTravel);
      const normComp = compression / Math.max(0.05, maxTravel);

      const compVel = (compression - this.prevWheelCompressions[i]) / Math.max(dt, 0.001);
      this.prevWheelCompressions[i] = compression;

      if (compVel > 2.2 && normComp > 0.45) {
        this.events.impactStrength = Math.max(this.events.impactStrength, Math.min(1, compVel / 7));
      }

      const hubOffsetY = compression - suspensionRestLen;
      this.wheelOffsetsY[i] = THREE.MathUtils.clamp(hubOffsetY, -suspensionRestLen, -0.04);
      this.wheelGroundY[i] = effectiveGroundY;

      if (rawCompression > -0.02) {
        groundedWheels++;
        const fSpring = Math.max(0, springK * compression + damperC * compVel);
        totalVerticalAccel += fSpring * 0.25;

        const zSign = mount.z > 0 ? -1 : 1;
        const xSign = mount.x > 0 ? 1 : -1;
        pitchTorque += fSpring * zSign * 0.34;
        rollTorque += fSpring * xSign * 0.48;
      }

      let surfGrip = 1.0;
      const effSurface: SurfaceType = onElevated ? 'asphalt' : sample.surface;
      if (effSurface === 'asphalt') {
        surfGrip = THREE.MathUtils.lerp(1.15, 0.94, rainFactor * 0.65) * spec.roadGrip;
      } else if (effSurface === 'mud') {
        surfGrip = (0.44 - sample.mudDepth * 0.14) * spec.offroadGrip;
        avgMud += sample.mudDepth;
      } else if (effSurface === 'water') {
        surfGrip = 0.65 * spec.offroadGrip;
      } else if (effSurface === 'rock') {
        surfGrip = 0.88 * spec.offroadGrip;
      } else if (effSurface === 'grass') {
        surfGrip = 0.82 * spec.offroadGrip;
      } else {
        surfGrip = 0.96 * Math.max(0.85, spec.offroadGrip);
      }

      if (surfaceRank[effSurface] > surfaceRank[worstSurface]) {
        worstSurface = effSurface;
      }
      avgGrip += surfGrip;

      const torqueDemand = input.throttle * (this.driveMode === '4L' ? 1.3 : 1.0);
      const mudSlip = !onElevated ? sample.mudDepth * torqueDemand * (this.driveMode === '4L' ? 0.55 : 0.95) : 0;
      const lateralSlip = Math.min(1, Math.abs(lateralSpeed) / 7.5);
      const totalSlip = Math.min(1, mudSlip + lateralSlip * 0.65 + (input.handbrake ? 0.7 : 0));

      const visualSpinSpeed =
        (forwardSpeed / spec.wheelRadius) +
        (torqueDemand > 0.1 && !onElevated && sample.mudDepth > 0.2
          ? torqueDemand * 11.5 * (1 - Math.min(0.6, Math.abs(forwardSpeed) / 10))
          : 0);
      this.wheelSpins[i] += visualSpinSpeed * dt;

      this.wheelTelemetry[i] = {
        compression: normComp,
        slip: totalSlip,
        mudSink,
        surface: effSurface,
      };

      if (rawCompression > 0 && (speedHoriz > 1.8 || totalSlip > 0.25)) {
        const wetRoadSpray = effSurface === 'asphalt' && rainFactor > 0.25 && speedHoriz > 5.5;
        const sprayChance = wetRoadSpray
          ? Math.min(0.55, rainFactor * (speedHoriz / 26))
          : Math.min(0.95, totalSlip * 1.1 + (speedHoriz > 5 ? 0.35 : 0));
        if (Math.random() < sprayChance * dt * 28 && (effSurface !== 'asphalt' || wetRoadSpray)) {
          this.events.sprayEvents.push({
            wx: _worldPos.x,
            wy: effectiveGroundY + 0.05,
            wz: _worldPos.z,
            vx: -_forward.x * (1.8 + totalSlip * 3.5),
            vy: 1.0 + totalSlip * 2.2,
            vz: -_forward.z * (1.8 + totalSlip * 3.5),
            surface: wetRoadSpray ? 'water' : effSurface,
            intensity: Math.max(0.35, totalSlip + speedHoriz * 0.04),
          });
        }

        this.trackDistAccum[i] += Math.abs(forwardSpeed) * dt + totalSlip * dt * 2.2;
        if (this.trackDistAccum[i] > 0.52) {
          this.trackDistAccum[i] = 0;
          if (effSurface === 'mud' || effSurface === 'dirt' || effSurface === 'water') {
            this.events.trackEvents.push({
              x: _worldPos.x,
              y: effectiveGroundY,
              z: _worldPos.z,
              yaw: this.yaw + (i < 2 ? this.steerAngle * 0.5 : 0),
              surface: effSurface,
              opacity: effSurface === 'mud' ? 0.95 : 0.55,
            });
          }
        }
      }
    }

    avgGrip = groundedWheels > 0 ? avgGrip / 4 : 0.08;
    avgMud = avgMud / 4;
    this.surfaceUnderVehicle = worstSurface;
    this.mudDepthUnderVehicle = avgMud;

    // Launch boost when clearing a stunt ramp lip at speed
    if (this.wasOnRamp && !anyWheelOnRamp && speedHoriz > 7.5) {
      const launchUp = Math.min(9.5, speedHoriz * Math.max(0.24, rampSlope * 1.45));
      this.vel.y = Math.max(this.vel.y, launchUp);
    }
    this.wasOnRamp = anyWheelOnRamp;

    // Track Air Time & Landing Big Air Stunt Rewards
    if (groundedWheels === 0) {
      this.airTimeSec += dt;
    } else {
      if (this.airTimeSec >= 0.75) {
        const airCoins = Math.min(1800, Math.round((this.airTimeSec * 650) / 50) * 50);
        this.stuntsCount++;
        this.events.coinsEarned += airCoins;
        this.events.stuntEvent = {
          title: `MEGA AIR STUNT (${this.airTimeSec.toFixed(1)}s)`,
          subtitle: `+${airCoins.toLocaleString('en-IN')} Coins Earned`,
          coins: airCoins,
        };
      }
      this.airTimeSec = 0;
    }

    if (avgMud > 0.12 && speedHoriz > 0.8) {
      this.mudCoating = Math.min(1, this.mudCoating + avgMud * dt * 0.25);
    } else if (worstSurface === 'water' && speedHoriz > 1.0) {
      this.mudCoating = Math.max(0.05, this.mudCoating - dt * 0.35);
    }

    // 4. Gravity & Vertical Suspension Response
    const gravity = 14.5;
    this.vel.y += (totalVerticalAccel - gravity) * dt;

    const isLowRange = this.driveMode === '4L';
    const baseTopMs = spec.topSpeedKmh / 3.6;
    const surfaceSpeedCap =
      worstSurface === 'asphalt'
        ? baseTopMs
        : baseTopMs * (spec.offroadGrip >= 0.9 ? 0.90 : 0.68);
    const maxSpeed = isLowRange ? Math.min(16.5, surfaceSpeedCap * 0.55) : surfaceSpeedCap;
    const engineAccel = (isLowRange ? 24.5 : 21.5) * spec.accelMultiplier;

    let driveForce = 0;
    if (groundedWheels > 0) {
      const speedRatio = Math.abs(forwardSpeed) / Math.max(8, maxSpeed);
      const torqueCurve = Math.max(0.16, 1 - speedRatio * 0.72);
      const mudTraction = isLowRange
        ? Math.max(0.58, 1 - avgMud * 0.42)
        : Math.max(0.32, (1 - avgMud * 0.64) * spec.offroadGrip);

      if (input.throttle > 0.01) {
        driveForce += input.throttle * engineAccel * torqueCurve * (worstSurface === 'asphalt' ? 1.12 : mudTraction);
      }
      if (input.brake > 0.01) {
        if (forwardSpeed > 1.2) {
          driveForce -= input.brake * 32.0 * Math.min(1.4, avgGrip);
        } else {
          const revCurve = Math.max(0.15, 1 - Math.abs(forwardSpeed) / 13.0);
          driveForce -= input.brake * (isLowRange ? 15.0 : 12.5) * revCurve;
        }
      }
      if (input.handbrake) {
        const brakeDir = forwardSpeed > 0 ? -1 : 1;
        if (Math.abs(forwardSpeed) > 0.25) {
          driveForce += brakeDir * 24.0 * Math.min(1.35, avgGrip);
        } else {
          this.vel.x *= 0.8;
          this.vel.z *= 0.8;
        }
      }
    }

    pitchTorque += driveForce * 0.012;

    if (groundedWheels > 0) {
      const wheelBase = spec.frontAxleZ - spec.rearAxleZ;
      const turnRadiusFactor = Math.tan(this.steerAngle) / wheelBase;
      const targetYawRate = forwardSpeed * turnRadiusFactor * (0.72 + Math.min(1.3, avgGrip) * 0.34);

      const yawResponse = input.handbrake ? 5.2 : 8.5 * Math.min(1.25, avgGrip);
      this.yawRate = THREE.MathUtils.damp(this.yawRate, targetYawRate, yawResponse, dt);
      this.yaw += this.yawRate * dt;

      const latGrip = input.handbrake ? avgGrip * 2.2 : avgGrip * 8.2;
      const latKill = Math.min(1, latGrip * dt);
      this.vel.addScaledVector(_right, -lateralSpeed * latKill);

      rollTorque += lateralSpeed * 0.19 + this.yawRate * forwardSpeed * 0.025;
    }

    this.vel.addScaledVector(_forward, driveForce * dt);

    const mudDrag = avgMud * (isLowRange ? 1.7 : 3.2);
    const waterDrag = worstSurface === 'water' ? 1.4 : 0;
    const rollingDrag = (worstSurface === 'asphalt' ? 0.10 : 0.24) + mudDrag + waterDrag;
    const horizDrag = Math.exp(-rollingDrag * dt);
    this.vel.x *= horizDrag;
    this.vel.z *= horizDrag;

    this.pos.addScaledVector(this.vel, dt);

    // Village house & modern city building collisions (only below rooftop level so sky bridges pass cleanly overhead)
    const carRadius = 1.65;
    if (this.pos.y < 14) {
      for (let i = 0; i < this.houseColliders.length; i++) {
        const hc = this.houseColliders[i];
        const dx = this.pos.x - hc.x;
        const dz = this.pos.z - hc.z;
        const dist = Math.hypot(dx, dz);
        const minDist = hc.radius + carRadius;
        if (dist < minDist && dist > 0.001) {
          const nx = dx / dist;
          const nz = dz / dist;
          this.pos.x = hc.x + nx * minDist;
          this.pos.z = hc.z + nz * minDist;
          const vn = this.vel.x * nx + this.vel.z * nz;
          if (vn < 0) {
            if (vn < -3.0) {
              this.events.impactStrength = Math.max(this.events.impactStrength, Math.min(1, Math.abs(vn) / 8));
            }
            this.vel.x -= nx * vn * 1.25;
            this.vel.z -= nz * vn * 1.25;
          }
        }
      }
    }

    // Dynamic vehicle & Express Train collisions (skip if elevated > 6m high on a sky bridge!)
    if (this.pos.y < 6.5) {
      const resolveVehicleHits = (list: TrafficCollider[], bounceFactor: number, triggerCrime: boolean) => {
        for (let i = 0; i < list.length; i++) {
          const tc = list[i];
          const dx = this.pos.x - tc.x;
          const dz = this.pos.z - tc.z;
          const dist = Math.hypot(dx, dz);
          const minDist = tc.radius + carRadius;
          if (dist < minDist && dist > 0.001) {
            const nx = dx / dist;
            const nz = dz / dist;
            this.pos.x = tc.x + nx * minDist;
            this.pos.z = tc.z + nz * minDist;
            const rvx = this.vel.x - tc.vx;
            const rvz = this.vel.z - tc.vz;
            const vn = rvx * nx + rvz * nz;
            if (vn < 0) {
              if (vn < -2.4) {
                this.events.impactStrength = Math.max(this.events.impactStrength, Math.min(1, Math.abs(vn) / 7));
              }
              if (triggerCrime && vn < -5.8) {
                this.events.hardTrafficHit = true;
              }
              this.vel.x -= nx * vn * bounceFactor;
              this.vel.z -= nz * vn * bounceFactor;
            }
          }
        }
      };

      resolveVehicleHits(trafficColliders, 1.15, true);
      resolveVehicleHits(policeColliders, 1.18, true);
      resolveVehicleHits(trainColliders, 1.65, false);
    }

    // Expanded Mountain Rim Boundary (r = 475m)
    const rFromCenter = Math.hypot(this.pos.x, this.pos.z);
    if (rFromCenter > 475) {
      const nx = this.pos.x / rFromCenter;
      const nz = this.pos.z / rFromCenter;
      this.pos.x = nx * 475;
      this.pos.z = nz * 475;
      const outward = this.vel.x * nx + this.vel.z * nz;
      if (outward > 0) {
        this.vel.x -= nx * outward * 1.2;
        this.vel.z -= nz * outward * 1.2;
      }
    }

    const centerSample = sampleTerrain(this.pos.x, this.pos.z);
    const centerRamp = sampleStuntRampSurface(this.pos.x, this.pos.z);
    const centerSky = sampleSkyBridgeSurface(this.pos.x, this.pos.y, this.pos.z);
    const centerFloorY = Math.max(
      centerSample.height,
      centerRamp.onRamp ? centerRamp.height : -999,
      centerSky.onDeck ? centerSky.height : -999
    );
    const minChassisY =
      centerFloorY +
      spec.minChassisHeight -
      (centerRamp.onRamp || centerSky.onDeck ? 0 : centerSample.mudDepth * 0.14);
    if (this.pos.y < minChassisY) {
      if (this.vel.y < -3.5) {
        this.events.impactStrength = Math.max(this.events.impactStrength, Math.min(1, Math.abs(this.vel.y) / 9));
      }
      this.pos.y = minChassisY;
      if (this.vel.y < 0) this.vel.y = 0;
    }

    this.pitchVel += (pitchTorque - this.pitch * 22.0 - this.pitchVel * 8.5) * dt;
    this.rollVel += (rollTorque - this.roll * 26.0 - this.rollVel * 9.0) * dt;
    this.pitch = THREE.MathUtils.clamp(this.pitch + this.pitchVel * dt, -0.52, 0.52);
    this.roll = THREE.MathUtils.clamp(this.roll + this.rollVel * dt, -0.52, 0.52);

    // Engine RPM
    const speedKmh = Math.abs(forwardSpeed) * 3.6;
    const maxK = spec.topSpeedKmh;
    const gearMax = isLowRange
      ? [0, 12, 22, 34, 48]
      : [0, maxK * 0.22, maxK * 0.42, maxK * 0.65, maxK * 0.88];
    let gearIdx = 1;
    for (let g = 1; g < gearMax.length; g++) {
      if (speedKmh > gearMax[g] * 0.85 && g < gearMax.length - 1) gearIdx = g + 1;
    }
    const targetRpm =
      850 +
      ((speedKmh / Math.max(10, gearMax[gearIdx])) * 4200) +
      input.throttle * (1100 + avgMud * 900);
    this.rpm = THREE.MathUtils.damp(this.rpm, THREE.MathUtils.clamp(targetRpm, 820, 6500), 9, dt);

    // Checkpoint gate detection (+250 Coins, +1,500 on Lap)
    const targetCp = TRAIL_CHECKPOINTS[this.checkpointIndex];
    const distToCp = Math.hypot(this.pos.x - targetCp.x, this.pos.z - targetCp.z);
    if (distToCp < 6.8 && this.pos.y < 12) {
      this.events.checkpointPassed = this.checkpointIndex;
      if (this.checkpointIndex === 0) {
        this.lapCount++;
        this.events.coinsEarned += 1500;
        if (this.lapTimeSec > 8) {
          if (this.bestLapSec === null || this.lapTimeSec < this.bestLapSec) {
            this.bestLapSec = this.lapTimeSec;
          }
        }
        this.lapTimeSec = 0;
        this.events.lapCompleted = true;
      } else {
        this.events.coinsEarned += 250;
      }
      this.checkpointIndex = (this.checkpointIndex + 1) % TRAIL_CHECKPOINTS.length;
    }

    // Aerial Stunt Ring Detection (+1,000 to +1,500 Coins)
    for (let i = 0; i < stuntRings.length; i++) {
      const rg = stuntRings[i];
      if (rg.cooldownSec > 0) continue;
      const dRing = Math.hypot(this.pos.x - rg.ringX, this.pos.y - rg.ringY, this.pos.z - rg.ringZ);
      if (dRing < 4.2) {
        rg.cooldownSec = 8.0;
        this.stuntsCount++;
        this.events.coinsEarned += rg.def.rewardCoins;
        this.events.stuntEvent = {
          title: `STUNT RING: ${rg.def.label}`,
          subtitle: `+${rg.def.rewardCoins.toLocaleString('en-IN')} Coins`,
          coins: rg.def.rewardCoins,
        };
      }
    }

    // Elevated Narrow Sky Bridge Portal Completion Detection (+2,000 to +3,500 Coins!)
    for (let i = 0; i < skyBridges.length; i++) {
      const sb = skyBridges[i];
      if (sb.cooldownSec > 0) continue;
      const dGoal = Math.hypot(
        this.pos.x - sb.course.finishX,
        this.pos.y - (sb.course.finishY + 1.2),
        this.pos.z - sb.course.finishZ
      );
      if (dGoal < 4.8) {
        this.completedSkyIds.add(sb.course.id);
        this.stuntsCount++;
        this.events.skyCompletedCourseIndex = i;
        this.events.coinsEarned += sb.course.rewardCoins;
        this.events.stuntEvent = {
          title: `SKY BRIDGE CLEARED: ${sb.course.name}`,
          subtitle: `+${sb.course.rewardCoins.toLocaleString('en-IN')} Coins · Task ${this.completedSkyIds.size}/${SKY_BRIDGE_COURSES.length}`,
          coins: sb.course.rewardCoins,
        };
      }
    }

    // Village Passenger Pick & Drop Mission detection (+300 Pickup, +1,500 Dropoff)
    const curMission = this.getCurrentMission();
    if (curMission) {
      const targetStop = this.missionStage === 'pickup' ? curMission.pickup : curMission.dropoff;
      const dMission = Math.hypot(this.pos.x - targetStop.x, this.pos.z - targetStop.z);
      if (dMission < 5.4 && speedKmh < 26 && this.pos.y < 8) {
        if (this.missionStage === 'pickup') {
          this.missionStage = 'dropoff';
          this.events.missionEvent = 'picked_up';
          this.events.missionPassengerName = curMission.passengerName;
          this.events.missionStopLabel = curMission.dropoff.label;
          this.events.coinsEarned += 300;
        } else {
          this.deliveriesCount++;
          this.events.missionEvent = 'dropped_off';
          this.events.missionPassengerName = curMission.passengerName;
          this.events.missionStopLabel = curMission.dropoff.label;
          this.events.coinsEarned += 1500;
          this.missionStage = 'pickup';
          this.missionIndex = (this.missionIndex + 1) % this.missions.length;
        }
      }
    }

    return this.events;
  }

  public getTelemetry(
    input: ControlInput,
    trafficColliders: TrafficCollider[] = [],
    policeStatus: PoliceStatus = {
      wantedLevel: 0,
      nearestDistM: null,
      escapeProgress: 0,
      event: null,
      shotsFired: 0,
      hitDamage: 0,
    },
    policeBlips: Array<{ x: number; z: number; yaw: number }> = [],
    trainBlip: { x: number; z: number; yaw: number } | null = null
  ): VehicleTelemetry {
    _euler.set(this.pitch, this.yaw, this.roll, 'YXZ');
    _quat.setFromEuler(_euler);
    _forward.set(0, 0, 1).applyQuaternion(_quat).normalize();
    const forwardSpeed = this.vel.dot(_forward);
    const speedKmh = Math.round(Math.abs(forwardSpeed) * 3.6);

    let gear = 'N';
    if (forwardSpeed < -0.5) gear = 'R';
    else if (speedKmh > 1 || input.throttle > 0.05) {
      const stepDiv = Math.max(11, Math.round(this.vehicleSpec.topSpeedKmh / 5.2));
      gear = String(Math.min(6, Math.max(1, Math.ceil(Math.max(1, speedKmh) / stepDiv))));
    }

    const curMission = this.getCurrentMission();
    let targetDistM = 0;
    let targetBearingDeg = 0;
    let passengerName = '';
    let targetLabel = '';
    let targetX = this.pos.x;
    let targetZ = this.pos.z;

    if (curMission) {
      const targetStop = this.missionStage === 'pickup' ? curMission.pickup : curMission.dropoff;
      targetX = targetStop.x;
      targetZ = targetStop.z;
      const dx = targetStop.x - this.pos.x;
      const dz = targetStop.z - this.pos.z;
      targetDistM = Math.round(Math.hypot(dx, dz));
      const worldAngle = Math.atan2(dx, dz);
      let rel = worldAngle - this.yaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      targetBearingDeg = Math.round(THREE.MathUtils.radToDeg(-rel));
      passengerName = curMission.passengerName;
      targetLabel = targetStop.label;
    }

    // Nearest Stunt Ramp info
    let nearestStuntLabel = '';
    let nearestStuntDist = 9999;
    for (let i = 0; i < STUNT_RAMPS.length; i++) {
      const sr = STUNT_RAMPS[i];
      const d = Math.hypot(sr.x - this.pos.x, sr.z - this.pos.z);
      if (d < nearestStuntDist) {
        nearestStuntDist = d;
        nearestStuntLabel = sr.label;
      }
    }

    // Nearest uncompleted (or nearest overall) Sky Bridge Task
    let activeSkyName = SKY_BRIDGE_COURSES[0].name;
    let activeSkyDist = 9999;
    for (let i = 0; i < SKY_BRIDGE_COURSES.length; i++) {
      const sc = SKY_BRIDGE_COURSES[i];
      const isDone = this.completedSkyIds.has(sc.id);
      if (this.completedSkyIds.size < SKY_BRIDGE_COURSES.length && isDone) continue;
      const d = Math.hypot(sc.startX - this.pos.x, sc.startZ - this.pos.z);
      if (d < activeSkyDist) {
        activeSkyDist = d;
        activeSkyName = sc.name;
      }
    }

    const cp = TRAIL_CHECKPOINTS[this.checkpointIndex];
    const trafficBlips = trafficColliders.map((tc) => ({ x: tc.x, z: tc.z, yaw: tc.yaw }));

    return {
      speedKmh,
      rpm: Math.round(this.rpm),
      gear,
      driveMode: this.driveMode,
      pitchDeg: Math.round(THREE.MathUtils.radToDeg(-this.pitch)),
      rollDeg: Math.round(THREE.MathUtils.radToDeg(this.roll)),
      surface: this.surfaceUnderVehicle,
      mudDepth: this.mudDepthUnderVehicle,
      mudCoating: this.mudCoating,
      headlightsOn: this.headlightsOn,
      wheels: this.wheelTelemetry,
      checkpointIndex: this.checkpointIndex,
      totalCheckpoints: TRAIL_CHECKPOINTS.length,
      lapCount: this.lapCount,
      lapTimeSec: this.lapTimeSec,
      bestLapSec: this.bestLapSec,
      missionStage: this.missionStage,
      passengerName,
      targetLabel,
      targetDistM,
      targetBearingDeg,
      deliveriesCount: this.deliveriesCount,
      stuntsCount: this.stuntsCount,
      airTimeSec: Number(this.airTimeSec.toFixed(1)),
      nextStuntLabel: nearestStuntLabel,
      nextStuntDistM: Math.round(nearestStuntDist),
      skyTasksCompleted: this.completedSkyIds.size,
      totalSkyTasks: SKY_BRIDGE_COURSES.length,
      activeSkyTaskName: activeSkyName,
      activeSkyTaskDistM: Math.round(activeSkyDist),
      wantedLevel: policeStatus.wantedLevel,
      policeDistM: policeStatus.nearestDistM,
      escapeProgress: policeStatus.escapeProgress,
      posX: this.pos.x,
      posZ: this.pos.z,
      yawRad: this.yaw,
      targetX,
      targetZ,
      checkpointX: cp.x,
      checkpointZ: cp.z,
      isOnFoot: false,
      canEnterVehicle: false,
      playerHealth: 100,
      isDead: false,
      trafficBlips,
      policeBlips,
      trainBlip,
    };
  }
}

export { WATER_LEVEL };
