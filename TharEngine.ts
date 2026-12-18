import * as THREE from 'three';
import { SoundEngine } from './audio';
import { buildModernCity, CityWorldRig } from './city';
import { createEffectsSystem } from './particles';
import { TharPhysics } from './physics';
import { createPlayerCharacter, FootCollider, PlayerCharacterRig } from './playerCharacter';
import { createPoliceSystem, PoliceSystemRig } from './police';
import { buildSkyBridgeWorld, sampleSkyBridgeSurface, SkyBridgeWorldRig } from './skyBridges';
import { createSkyAndLighting } from './skyAndLighting';
import { buildStuntWorld, StuntWorldRig } from './stunts';
import { buildTerrainMesh, sampleTerrain, TRAIL_CHECKPOINTS } from './terrain';
import { createProceduralTextures } from './textures';
import { TharVehicleRig } from './tharModel';
import { createTrafficAndCrowds, TrafficAndCrowdsRig } from './traffic';
import { createTrainSystem, TrainSystemRig } from './train';
import {
  CameraMode,
  ControlInput,
  DriveMode,
  GARAGE_VEHICLES,
  LightingPreset,
  VehicleSpec,
  VehicleTelemetry,
} from './types';
import { createVehicleModel } from './vehicleModels';
import { buildVillagesAndMissions, HouseCollider, VillageWorldRig } from './village';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// Scratch vectors for zero-GC animation loop
const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

export interface EngineCallbacks {
  onTelemetry: (t: VehicleTelemetry) => void;
  onCheckpointBanner?: (name: string, isLap: boolean) => void;
  onMissionBanner?: (title: string, subtitle: string, kind: 'pickup' | 'dropoff') => void;
  onStuntBanner?: (title: string, subtitle: string, coins: number) => void;
  onCoinsEarned?: (coins: number) => void;
  onPlayerDied?: () => void;
  onContextLost?: (lost: boolean) => void;
}

export class TharEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;

  private textures: ReturnType<typeof createProceduralTextures>;
  private vehicleRig: TharVehicleRig;
  private villageRig: VillageWorldRig;
  private cityRig: CityWorldRig;
  private stuntRig: StuntWorldRig;
  private skyBridgeRig: SkyBridgeWorldRig;
  private trainRig: TrainSystemRig;
  private policeRig: PoliceSystemRig;
  private trafficRig: TrafficAndCrowdsRig;
  private playerRig: PlayerCharacterRig;
  private skyRig: ReturnType<typeof createSkyAndLighting>;
  private effects: ReturnType<typeof createEffectsSystem>;
  private worldColliders: HouseCollider[] = [];
  private footColliders: FootCollider[] = [];
  private setTerrainWetness: (rainFactor: number) => void;
  private rainEnabled = false;
  private physics = new TharPhysics();
  public sound = new SoundEngine();

  private targetBeacon: THREE.Mesh;
  private envRT: THREE.WebGLRenderTarget;

  private frameId = 0;
  private lastTime = performance.now();
  private elapsed = 0;
  private telemetryTimer = 0;
  private isPlaying = false;
  private isPaused = false;
  private disposed = false;

  // Camera state
  private cameraMode: CameraMode = 'chase';
  private orbitYawOffset = 0;
  private orbitPitch = 0.28;
  private orbitDist = 6.8;
  private isUserDraggingCam = false;
  private camShake = 0;

  private activeCamPointers = new Map<number, { x: number; y: number }>();
  private lastPinchDist: number | null = null;

  private input: ControlInput = {
    throttle: 0,
    brake: 0,
    steer: 0,
    handbrake: false,
  };
  private isOnFoot = false;
  private footInput = { forward: 0, right: 0 };
  private footSpeedMs = 0;
  private footCamYaw = 0;
  private playerHealth = 100;
  private isDead = false;

  constructor(
    container: HTMLElement,
    callbacks: EngineCallbacks,
    initialSpec: VehicleSpec = GARAGE_VEHICLES[0],
    initialColorHex: string = initialSpec.defaultColorHex
  ) {
    this.container = container;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, width / height, 0.2, 1080);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const maxAniso = Math.max(1, this.renderer.capabilities.getMaxAnisotropy());
    this.textures = createProceduralTextures(maxAniso);

    // Terrain, Extended 4-Lane Highways, Outer Ring Road, Mud Pits, Creek & Props
    const { terrainMesh, roadMesh, waterMesh, mudPoolsMesh, propsGroup, setWetness } = buildTerrainMesh(this.textures);
    this.setTerrainWetness = setWetness;
    this.scene.add(terrainMesh);
    this.scene.add(roadMesh);
    this.scene.add(waterMesh);
    mudPoolsMesh.forEach((m) => this.scene.add(m));
    this.scene.add(propsGroup);

    // Modern 3D Indian City
    this.cityRig = buildModernCity(this.textures);
    this.scene.add(this.cityRig.group);

    // Stunt Ramps & Aerial Rings
    this.stuntRig = buildStuntWorld();
    this.scene.add(this.stuntRig.group);

    // 6 Elevated Narrow Sky-Bridge Courses
    this.skyBridgeRig = buildSkyBridgeWorld();
    this.scene.add(this.skyBridgeRig.group);

    // Grand Oval Railway Loop, Crossings & Moving Indian Express Train
    this.trainRig = createTrainSystem();
    this.scene.add(this.trainRig.group);

    // Police Patrol & Chase Units
    this.policeRig = createPoliceSystem();
    this.scene.add(this.policeRig.group);

    // Village Houses, Colliders & Passenger Pick-and-Drop Missions
    this.villageRig = buildVillagesAndMissions(this.textures);
    this.scene.add(this.villageRig.group);
    this.worldColliders = [...this.villageRig.colliders, ...this.cityRig.colliders];
    this.physics.setWorldData(this.worldColliders, this.villageRig.missions);

    // Moving AI Traffic Vehicles + Walking Indian Men & Women Pedestrians
    this.trafficRig = createTrafficAndCrowds();
    this.scene.add(this.trafficRig.group);

    // Dynamic Sky & Lighting
    this.skyRig = createSkyAndLighting(this.scene, this.isSoftwareGl);

    // Active Playable Vehicle Model + Articulated On-Foot Indian Driver
    this.physics.setVehicleSpec(initialSpec);
    this.physics.resetToTrailhead();
    this.vehicleRig = createVehicleModel(initialSpec, this.textures, initialColorHex, this.isSoftwareGl);
    this.scene.add(this.vehicleRig.root);
    this.playerRig = createPlayerCharacter();
    this.scene.add(this.playerRig.group);

    // Pooled Particle & Tire Track System
    this.effects = createEffectsSystem(this.scene, this.textures);

    // Floating Trail Checkpoint Guidance Ring
    const ringGeo = new THREE.TorusGeometry(2.6, 0.11, 10, 32);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.6,
      roughness: 0.2,
      transparent: true,
      opacity: 0.85,
    });
    this.targetBeacon = new THREE.Mesh(ringGeo, ringMat);
    this.scene.add(this.targetBeacon);
    this.updateCheckpointRingPosition();

    this.syncVehicleTransform();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.startLoop();
  }

  public setVehicle(spec: VehicleSpec, colorHex: string) {
    if (this.disposed) return;
    const oldRoot = this.vehicleRig.root;
    this.scene.remove(oldRoot);
    oldRoot.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
        else m.material?.dispose();
      }
    });

    this.physics.setVehicleSpec(spec);
    this.vehicleRig = createVehicleModel(spec, this.textures, colorHex, this.isSoftwareGl);
    this.scene.add(this.vehicleRig.root);
    this.vehicleRig.setDriverSeated(!this.isOnFoot);
    this.syncVehicleTransform();
    this.sound.playClick(true);
  }

  public setHorn(active: boolean) {
    this.sound.setHorn(active, this.physics.getVehicleSpec().hornFreqs);
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: false });
    dom.addEventListener('webglcontextlost', this.onContextLost);
    dom.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost?.(true);
  };

  private onContextRestored = () => {
    this.callbacks.onContextLost?.(false);
  };

  private onResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onPointerDown = (e: PointerEvent) => {
    this.activeCamPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.isUserDraggingCam = true;
    this.lastPinchDist = null;
  };

  private onPointerMove = (e: PointerEvent) => {
    const prev = this.activeCamPointers.get(e.pointerId);
    if (!prev) return;

    if (this.activeCamPointers.size === 1) {
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      if (this.isOnFoot) {
        this.footCamYaw -= dx * 0.0065;
      } else {
        this.orbitYawOffset -= dx * 0.0065;
      }
      this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.0048, 0.05, 1.15);
    } else if (this.activeCamPointers.size === 2) {
      const pts = Array.from(this.activeCamPointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (this.lastPinchDist !== null) {
        const delta = this.lastPinchDist - dist;
        this.orbitDist = THREE.MathUtils.clamp(this.orbitDist + delta * 0.025, 3.8, 14.5);
      }
      this.lastPinchDist = dist;
    }

    this.activeCamPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };

  private onPointerUp = (e: PointerEvent) => {
    this.activeCamPointers.delete(e.pointerId);
    if (this.activeCamPointers.size < 2) this.lastPinchDist = null;
    if (this.activeCamPointers.size === 0) {
      this.isUserDraggingCam = false;
    }
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.orbitDist = THREE.MathUtils.clamp(this.orbitDist + e.deltaY * 0.006, 3.8, 14.5);
  };

  private updateCheckpointRingPosition() {
    const cp = TRAIL_CHECKPOINTS[this.physics.checkpointIndex];
    const s = sampleTerrain(cp.x, cp.z);
    this.targetBeacon.position.set(cp.x, s.height + 2.35, cp.z);
    this.targetBeacon.rotation.y = cp.yaw;
  }

  private syncVehicleTransform() {
    this.vehicleRig.root.position.copy(this.physics.pos);
    this.vehicleRig.root.rotation.set(this.physics.pitch, this.physics.yaw, this.physics.roll, 'YXZ');

    this.vehicleRig.updateSuspensionVisuals(
      this.physics.wheelOffsetsY,
      this.physics.wheelSpins,
      this.physics.steerAngle,
      this.physics.steerWheelVisual
    );
    this.vehicleRig.setMudCoating(this.physics.mudCoating);
    this.vehicleRig.setBraking(this.input.brake > 0.1 || this.input.handbrake);

    const curMission = this.physics.getCurrentMission();
    this.vehicleRig.setPassengerVisible(this.physics.missionStage === 'dropoff', curMission?.vestHex);
    this.vehicleRig.setDriverSeated(!this.isOnFoot);
    this.vehicleRig.setDriverHeadVisible(!this.isOnFoot && this.cameraMode !== 'cockpit');

    const nightF = this.skyRig.getNightFactor();
    this.vehicleRig.setHeadlights(this.physics.headlightsOn, nightF);
    this.villageRig.setNightFactor(nightF);
    this.trafficRig.setNightFactor(nightF);
    this.trainRig.setNightFactor(nightF);

    const skyUnder = sampleSkyBridgeSurface(this.physics.pos.x, this.physics.pos.y, this.physics.pos.z);
    const groundY = skyUnder.onDeck
      ? skyUnder.height
      : sampleTerrain(this.physics.pos.x, this.physics.pos.z).height;
    const heightAbove = Math.max(0.02, this.physics.pos.y - groundY);
    this.vehicleRig.contactShadow.position.y = -heightAbove + 0.03;
    const shadowMat = this.vehicleRig.contactShadow.material as THREE.MeshBasicMaterial;
    shadowMat.opacity = Math.max(0.15, 0.65 - (heightAbove - 0.55) * 0.35);
  }

  private updateCamera(dt: number) {
    if (!this.isPlaying) {
      const angle = this.elapsed * 0.24 + 0.55;
      const rad = 6.2;
      _camTarget.set(this.physics.pos.x, this.physics.pos.y + 0.55, this.physics.pos.z);
      _camDesired.set(
        this.physics.pos.x + Math.sin(angle) * rad,
        this.physics.pos.y + 2.0 + Math.sin(this.elapsed * 0.4) * 0.22,
        this.physics.pos.z + Math.cos(angle) * rad
      );
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-4 * dt));
      this.camera.lookAt(_camTarget);
      return;
    }

    if (this.isOnFoot) {
      const camYaw = this.footCamYaw + Math.PI;
      const camDist = THREE.MathUtils.clamp(this.orbitDist * 0.68, 3.2, 7.2);
      const horiz = Math.cos(this.orbitPitch) * camDist;
      const vert = Math.sin(this.orbitPitch) * camDist + 1.05;

      _camDesired.set(
        this.playerRig.pos.x + Math.sin(camYaw) * horiz,
        this.playerRig.pos.y + vert,
        this.playerRig.pos.z + Math.cos(camYaw) * horiz
      );

      const camGround = sampleTerrain(_camDesired.x, _camDesired.z).height;
      if (_camDesired.y < camGround + 0.65) {
        _camDesired.y = camGround + 0.65;
      }

      if (this.camShake > 0.001) {
        _camDesired.x += (Math.random() - 0.5) * this.camShake;
        _camDesired.y += (Math.random() - 0.5) * this.camShake;
        this.camShake *= Math.exp(-11 * dt);
      }

      this.camera.position.lerp(_camDesired, 1 - Math.exp(-10 * dt));
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 60, 6, dt);
      this.camera.updateProjectionMatrix();

      _camTarget.set(this.playerRig.pos.x, this.playerRig.pos.y + 1.28, this.playerRig.pos.z);
      this.camera.lookAt(_camTarget);
      return;
    }

    _euler.set(this.physics.pitch * 0.45, this.physics.yaw, this.physics.roll * 0.35, 'YXZ');
    _quat.setFromEuler(_euler);
    _forward.set(0, 0, 1).applyQuaternion(_quat).normalize();
    _right.set(1, 0, 0).applyQuaternion(_quat).normalize();
    _up.set(0, 1, 0).applyQuaternion(_quat).normalize();

    const speed = Math.hypot(this.physics.vel.x, this.physics.vel.z);
    const spec = this.physics.getVehicleSpec();
    const isLowCar = spec.id === 'lamborghini' || spec.id === 'sportscar';

    if (this.cameraMode === 'cockpit') {
      const targetFov = 68 + Math.min(8, speed * 0.28);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
      this.camera.updateProjectionMatrix();

      _euler.set(this.physics.pitch, this.physics.yaw, this.physics.roll, 'YXZ');
      _quat.setFromEuler(_euler);
      _forward.set(0, 0, 1).applyQuaternion(_quat).normalize();
      _right.set(1, 0, 0).applyQuaternion(_quat).normalize();
      _up.set(0, 1, 0).applyQuaternion(_quat).normalize();

      _camDesired
        .copy(this.physics.pos)
        .addScaledVector(_right, isLowCar ? -0.36 : -0.38)
        .addScaledVector(_up, isLowCar ? 0.78 : 1.12)
        .addScaledVector(_forward, isLowCar ? -0.18 : -0.24);
      _camTarget
        .copy(this.physics.pos)
        .addScaledVector(_right, -0.34)
        .addScaledVector(_up, isLowCar ? 0.60 : 0.90)
        .addScaledVector(_forward, 6.0);

      this.camera.position.copy(_camDesired);
      this.camera.lookAt(_camTarget);
      return;
    }

    if (this.cameraMode === 'hood') {
      const targetFov = 64 + Math.min(9, speed * 0.32);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
      this.camera.updateProjectionMatrix();

      _camDesired
        .copy(this.physics.pos)
        .addScaledVector(_up, isLowCar ? 0.96 : 1.38)
        .addScaledVector(_forward, 0.32);
      _camTarget
        .copy(this.physics.pos)
        .addScaledVector(_up, isLowCar ? 0.68 : 0.95)
        .addScaledVector(_forward, 10.0);

      this.camera.position.copy(_camDesired);
      this.camera.lookAt(_camTarget);
      return;
    }

    if (this.cameraMode === 'wheel') {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 60, 6, dt);
      this.camera.updateProjectionMatrix();

      _camDesired
        .copy(this.physics.pos)
        .addScaledVector(_right, 2.25)
        .addScaledVector(_up, 0.45)
        .addScaledVector(_forward, -1.35);
      _camTarget
        .copy(this.physics.pos)
        .addScaledVector(_right, 0.65)
        .addScaledVector(_forward, 1.4)
        .addScaledVector(_up, 0.05);

      const k = 1 - Math.exp(-12 * dt);
      this.camera.position.lerp(_camDesired, k);
      this.camera.lookAt(_camTarget);
      return;
    }

    if (this.cameraMode === 'chase' && !this.isUserDraggingCam) {
      this.orbitYawOffset = THREE.MathUtils.damp(this.orbitYawOffset, 0, 2.8, dt);
      this.orbitPitch = THREE.MathUtils.damp(this.orbitPitch, 0.27, 2.8, dt);
      this.orbitDist = THREE.MathUtils.damp(this.orbitDist, 6.7, 3.0, dt);
    }

    const totalYaw = this.physics.yaw + Math.PI + this.orbitYawOffset;
    const horizDist = Math.cos(this.orbitPitch) * this.orbitDist;
    const vertDist = Math.sin(this.orbitPitch) * this.orbitDist + 0.9;

    _camDesired.set(
      this.physics.pos.x + Math.sin(totalYaw) * horizDist,
      this.physics.pos.y + vertDist,
      this.physics.pos.z + Math.cos(totalYaw) * horizDist
    );

    const camGround = sampleTerrain(_camDesired.x, _camDesired.z).height;
    if (_camDesired.y < camGround + 0.75) {
      _camDesired.y = camGround + 0.75;
    }

    if (this.camShake > 0.001) {
      _camDesired.x += (Math.random() - 0.5) * this.camShake;
      _camDesired.y += (Math.random() - 0.5) * this.camShake;
      this.camShake *= Math.exp(-11 * dt);
    }

    const kPos = this.cameraMode === 'orbit' ? 14 : 7.8;
    this.camera.position.lerp(_camDesired, 1 - Math.exp(-kPos * dt));

    const targetFov = 58 + Math.min(14, speed * 0.36);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
      this.camera.updateProjectionMatrix();
    }

    _camTarget
      .copy(this.physics.pos)
      .addScaledVector(_up, isLowCar ? 0.58 : 0.78)
      .addScaledVector(_forward, 1.35);
    this.camera.lookAt(_camTarget);
  }

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (!this.isPaused) {
      this.elapsed += dt;

      const nightF = this.skyRig.getNightFactor();
      const rainF = this.skyRig.getRainFactor();
      const activeX = this.isOnFoot ? this.playerRig.pos.x : this.physics.pos.x;
      const activeY = this.isOnFoot ? this.playerRig.pos.y : this.physics.pos.y;
      const activeZ = this.isOnFoot ? this.playerRig.pos.z : this.physics.pos.z;

      this.cityRig.update(dt, this.elapsed, nightF, rainF, activeX, activeZ);
      this.setTerrainWetness(rainF);

      const speedMsNow = this.isOnFoot
        ? this.footSpeedMs
        : Math.hypot(this.physics.vel.x, this.physics.vel.z);
      const speedKmhNow = speedMsNow * 3.6;
      const activeYaw = this.isOnFoot ? this.playerRig.yaw : this.physics.yaw;
      const fwdXNow = Math.sin(activeYaw);
      const fwdZNow = Math.cos(activeYaw);

      this.trafficRig.update(
        dt,
        this.elapsed,
        activeX,
        activeZ,
        this.cityRig.getSignalState(),
        !this.isOnFoot && this.sound.isHornOn(),
        this.isPlaying && !this.isOnFoot ? speedMsNow : 0,
        fwdXNow,
        fwdZNow
      );

      this.trainRig.update(
        dt,
        this.elapsed,
        activeX,
        activeZ,
        () => this.isPlaying && this.sound.playTrainHorn()
      );

      const pedHits = this.trafficRig.consumePedestrianHits();
      for (let i = 0; i < pedHits.length; i++) {
        const hit = pedHits[i];
        this.sound.playPedestrianScream(hit.gender, Math.min(1, hit.impactSpeed / 12));
        this.camShake = Math.max(this.camShake, Math.min(0.26, 0.12 + hit.impactSpeed * 0.01));
      }
      if (this.isPlaying && pedHits.length > 0) {
        this.policeRig.addCrime(2, activeX, activeZ);
      }

      this.stuntRig.update(this.elapsed);
      this.skyBridgeRig.update(dt, this.elapsed);

      if (this.isPlaying) {
        const effectiveVehicleInput: ControlInput =
          this.isOnFoot || this.isDead
            ? { throttle: 0, brake: 0, steer: 0, handbrake: true }
            : this.input;

        const events = this.physics.step(
          dt,
          effectiveVehicleInput,
          this.trafficRig.colliders,
          this.policeRig.colliders,
          this.trainRig.colliders,
          this.stuntRig.rings,
          this.skyBridgeRig.courses,
          rainF
        );

        if (this.isOnFoot) {
          this.footColliders.length = 0;
          for (let i = 0; i < this.worldColliders.length; i++) {
            this.footColliders.push(this.worldColliders[i]);
          }
          for (let i = 0; i < this.trafficRig.colliders.length; i++) {
            this.footColliders.push(this.trafficRig.colliders[i]);
          }
          for (let i = 0; i < this.policeRig.colliders.length; i++) {
            this.footColliders.push(this.policeRig.colliders[i]);
          }
          this.footColliders.push({
            x: this.physics.pos.x,
            z: this.physics.pos.z,
            radius: 1.78,
          });

          const footRes = this.playerRig.update(
            dt,
            this.elapsed,
            this.isDead ? 0 : this.footInput.forward,
            this.isDead ? 0 : this.footInput.right,
            this.footCamYaw,
            this.footColliders,
            (hitX, hitZ, hitYaw) => {
              const punchedOfficer = this.policeRig.punchOfficersNear(hitX, hitZ, hitYaw, 2.75);
              const pHits = this.trafficRig.punchPedestriansNear(hitX, hitZ, hitYaw, 2.75);
              if (punchedOfficer || pHits.length > 0) {
                this.sound.playPunchHit();
                if (punchedOfficer) {
                  this.sound.playPedestrianScream('man', 0.96);
                }
                for (let k = 0; k < pHits.length; k++) {
                  this.sound.playPedestrianScream(pHits[k].gender, 0.96);
                }
                this.camShake = Math.max(this.camShake, 0.16);
                if (pHits.length > 0) {
                  this.policeRig.addCrime(1, this.playerRig.pos.x, this.playerRig.pos.z);
                }
              } else {
                let hitCar = false;
                let hitPolice = false;
                for (let c = 0; c < this.policeRig.colliders.length; c++) {
                  const pc = this.policeRig.colliders[c];
                  if (Math.hypot(pc.x - hitX, pc.z - hitZ) < pc.radius + 1.0) {
                    hitPolice = true;
                    break;
                  }
                }
                if (!hitPolice) {
                  for (let c = 0; c < this.trafficRig.colliders.length; c++) {
                    const tc = this.trafficRig.colliders[c];
                    if (Math.hypot(tc.x - hitX, tc.z - hitZ) < tc.radius + 0.9) {
                      hitCar = true;
                      break;
                    }
                  }
                }
                if (hitPolice) {
                  this.sound.playPunchHit();
                  this.camShake = Math.max(this.camShake, 0.14);
                  this.policeRig.addCrime(2, this.playerRig.pos.x, this.playerRig.pos.z);
                } else if (hitCar) {
                  this.sound.playPunchHit();
                  this.camShake = Math.max(this.camShake, 0.10);
                }
              }
            }
          );
          this.footSpeedMs = footRes.speedMs;
        } else {
          this.footSpeedMs = 0;
        }

        if (!this.isOnFoot && events.hardTrafficHit) {
          this.policeRig.addCrime(1, this.physics.pos.x, this.physics.pos.z);
        }

        if (!this.isOnFoot && events.impactStrength > 0.22) {
          this.camShake = Math.max(this.camShake, events.impactStrength * 0.26);
          this.sound.playImpact(events.impactStrength);
        }

        if (events.skyCompletedCourseIndex !== null) {
          this.skyBridgeRig.markCompleted(events.skyCompletedCourseIndex);
        }

        for (let i = 0; i < events.sprayEvents.length; i++) {
          const ev = events.sprayEvents[i];
          this.effects.spawnWheelSpray(ev.wx, ev.wy, ev.wz, ev.vx, ev.vy, ev.vz, ev.surface, ev.intensity);
        }
        for (let i = 0; i < events.trackEvents.length; i++) {
          const tr = events.trackEvents[i];
          this.effects.addTireTrack(tr.x, tr.y, tr.z, tr.yaw, tr.surface, tr.opacity);
        }

        if (events.coinsEarned > 0) {
          this.callbacks.onCoinsEarned?.(events.coinsEarned);
        }

        if (events.stuntEvent) {
          this.sound.playCheckpoint(true);
          this.callbacks.onStuntBanner?.(
            events.stuntEvent.title,
            events.stuntEvent.subtitle,
            events.stuntEvent.coins
          );
        }

        if (events.checkpointPassed !== null) {
          this.updateCheckpointRingPosition();
          this.sound.playCheckpoint(events.lapCompleted);
          const cpName = TRAIL_CHECKPOINTS[events.checkpointPassed].name;
          this.callbacks.onCheckpointBanner?.(cpName, events.lapCompleted);
        }

        if (events.missionEvent) {
          this.sound.playCheckpoint(events.missionEvent === 'dropped_off');
          if (events.missionEvent === 'picked_up') {
            this.callbacks.onMissionBanner?.(
              `${events.missionPassengerName} Boarded (+300 Coins)`,
              `Drive to ${events.missionStopLabel}`,
              'pickup'
            );
          } else {
            this.callbacks.onMissionBanner?.(
              `${events.missionPassengerName} Dropped (+1,500 Coins)`,
              `Arrived safely at ${events.missionStopLabel}`,
              'dropoff'
            );
          }
        }

        const policeTargetX = this.isOnFoot ? this.playerRig.pos.x : this.physics.pos.x;
        const policeTargetZ = this.isOnFoot ? this.playerRig.pos.z : this.physics.pos.z;
        const policeStatus = this.policeRig.update(
          dt,
          this.elapsed,
          policeTargetX,
          policeTargetZ,
          speedKmhNow,
          this.worldColliders,
          this.isOnFoot,
          this.isDead
        );
        this.sound.setPoliceSiren(policeStatus.wantedLevel > 0 && !this.isDead, dt, policeStatus.nearestDistM);

        if (policeStatus.shotsFired > 0) {
          this.sound.playGunshot();
        }
        if (policeStatus.hitDamage > 0 && !this.isDead) {
          this.playerHealth = Math.max(0, this.playerHealth - policeStatus.hitDamage);
          this.camShake = Math.max(this.camShake, 0.24);
          this.sound.playImpact(0.45);
          if (this.playerHealth <= 0) {
            this.isDead = true;
            this.input = { throttle: 0, brake: 0, steer: 0, handbrake: true };
            this.footInput = { forward: 0, right: 0 };
            this.setHorn(false);
            if (this.isOnFoot) {
              this.playerRig.setDead(true);
            }
            this.sound.playWasted();
            this.callbacks.onPlayerDied?.();
          }
        } else if (policeStatus.wantedLevel === 0 && !this.isDead && this.playerHealth < 100) {
          this.playerHealth = Math.min(100, this.playerHealth + dt * 7);
        }

        if (policeStatus.event === 'evaded') {
          this.sound.playCheckpoint(true);
          this.callbacks.onCoinsEarned?.(1500);
          this.callbacks.onStuntBanner?.('POLICE EVADED!', '+1,500 Coins Escape Bonus', 1500);
        }

        const tel = this.physics.getTelemetry(
          effectiveVehicleInput,
          this.trafficRig.colliders,
          policeStatus,
          this.policeRig.getBlips(),
          this.trainRig.getHeadBlip()
        );
        const distToCar = Math.hypot(
          this.playerRig.pos.x - this.physics.pos.x,
          this.playerRig.pos.z - this.physics.pos.z
        );
        tel.isOnFoot = this.isOnFoot;
        tel.canEnterVehicle = !this.isDead && this.isOnFoot && distToCar <= 5.2;
        tel.playerHealth = Math.round(this.playerHealth);
        tel.isDead = this.isDead;
        if (this.isOnFoot) {
          tel.posX = this.playerRig.pos.x;
          tel.posZ = this.playerRig.pos.z;
          tel.yawRad = this.playerRig.yaw;
          tel.speedKmh = Math.round(this.footSpeedMs * 3.6);
          tel.rpm = 800;
          tel.gear = 'N';
        }

        const avgSlip =
          (tel.wheels[0].slip + tel.wheels[1].slip + tel.wheels[2].slip + tel.wheels[3].slip) * 0.25;
        const isBraking = !this.isOnFoot && !this.isDead && (this.input.brake > 0.1 || this.input.handbrake);
        if (this.isOnFoot || this.isDead) {
          this.sound.update(800, 0, 0, 0, false, false, false);
        } else {
          this.sound.update(
            tel.rpm,
            this.input.throttle,
            tel.speedKmh,
            avgSlip,
            tel.surface === 'mud',
            isBraking,
            tel.surface === 'asphalt'
          );
        }

        this.telemetryTimer += dt;
        if (this.telemetryTimer >= 0.05) {
          this.telemetryTimer = 0;
          this.callbacks.onTelemetry(tel);
        }
      } else {
        this.policeRig.update(
          dt,
          this.elapsed,
          this.physics.pos.x,
          this.physics.pos.z,
          0,
          this.worldColliders
        );
        this.sound.setPoliceSiren(false, dt, null);
      }

      const rainFactorNow = this.skyRig.getRainFactor();
      const isInCity = Math.abs(activeX) < 130 && Math.abs(activeZ) < 76;
      this.sound.setEnvironmentAudio(rainFactorNow, isInCity, speedKmhNow);

      this.syncVehicleTransform();
      this.effects.update(
        dt,
        activeX,
        activeY,
        activeZ,
        rainFactorNow
      );
      this.skyRig.update(dt, this.elapsed, this.isOnFoot ? this.playerRig.pos : this.physics.pos);

      const activeMission = this.physics.getCurrentMission();
      if (activeMission) {
        this.villageRig.updateMissionVisuals(this.elapsed, this.physics.missionStage, activeMission);
      }

      this.targetBeacon.position.y += Math.sin(this.elapsed * 2.8) * 0.004;
    }

    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext | null;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop() {
    this.lastTime = performance.now();
    this.tick();
  }

  public setPlaying(playing: boolean) {
    this.isPlaying = playing;
    if (playing) {
      this.sound.init();
      this.callbacks.onTelemetry(
        this.physics.getTelemetry(
          this.input,
          this.trafficRig.colliders,
          {
            wantedLevel: this.policeRig.getWantedLevel(),
            nearestDistM: null,
            escapeProgress: 0,
            event: null,
            shotsFired: 0,
            hitDamage: 0,
          },
          this.policeRig.getBlips(),
          this.trainRig.getHeadBlip()
        )
      );
    }
  }

  public getHousePositions(): Array<{ x: number; z: number }> {
    return this.villageRig.housePositions;
  }

  public getCityBuildings(): Array<{ x: number; z: number; w: number; d: number }> {
    return this.cityRig.buildingPositions;
  }

  public toggleRain(): boolean {
    this.rainEnabled = !this.rainEnabled;
    this.skyRig.setRainFactor(this.rainEnabled ? 1 : 0);
    if (this.rainEnabled) {
      this.physics.headlightsOn = true;
    }
    this.sound.playClick(true);
    return this.rainEnabled;
  }

  public isRainEnabled(): boolean {
    return this.rainEnabled;
  }

  public setPaused(paused: boolean) {
    this.isPaused = paused;
    if (paused) {
      this.setHorn(false);
      this.sound.setPoliceSiren(false, 0, null);
    }
    if (!paused) this.lastTime = performance.now();
  }

  public setInput(next: Partial<ControlInput>) {
    Object.assign(this.input, next);
  }

  public isPlayerOnFoot(): boolean {
    return this.isOnFoot;
  }

  public setFootMove(forward: number, right: number) {
    this.footInput.forward = THREE.MathUtils.clamp(forward, -1, 1);
    this.footInput.right = THREE.MathUtils.clamp(right, -1, 1);
  }

  public triggerPunch() {
    if (!this.isOnFoot || !this.isPlaying || this.isPaused) return;
    this.sound.playPunchSwing();
    this.playerRig.triggerPunch();
  }

  public triggerJump() {
    if (!this.isOnFoot || !this.isPlaying || this.isPaused) return;
    this.playerRig.triggerJump();
  }

  public toggleEnterExitCar(): boolean {
    if (!this.isPlaying || this.isDead) return this.isOnFoot;
    if (!this.isOnFoot) {
      this.isOnFoot = true;
      this.setHorn(false);
      this.input = { throttle: 0, brake: 0, steer: 0, handbrake: true };
      this.footInput = { forward: 0, right: 0 };
      this.vehicleRig.setDriverSeated(false);
      this.playerRig.spawnNearVehicle(this.physics.pos, this.physics.yaw);
      this.footCamYaw = this.physics.yaw;
      this.orbitYawOffset = 0;
      this.sound.playClick(true);
    } else {
      const dist = Math.hypot(
        this.playerRig.pos.x - this.physics.pos.x,
        this.playerRig.pos.z - this.physics.pos.z
      );
      if (dist <= 5.2) {
        this.isOnFoot = false;
        this.playerRig.hide();
        this.vehicleRig.setDriverSeated(true);
        this.input = { throttle: 0, brake: 0, steer: 0, handbrake: false };
        this.footInput = { forward: 0, right: 0 };
        this.orbitYawOffset = 0;
        this.sound.playClick(true);
      } else {
        this.sound.playClick(false);
      }
    }
    const tel = this.physics.getTelemetry(
      this.isOnFoot ? { throttle: 0, brake: 0, steer: 0, handbrake: true } : this.input,
      this.trafficRig.colliders,
      {
        wantedLevel: this.policeRig.getWantedLevel(),
        nearestDistM: null,
        escapeProgress: 0,
        event: null,
        shotsFired: 0,
        hitDamage: 0,
      },
      this.policeRig.getBlips(),
      this.trainRig.getHeadBlip()
    );
    const distToCar = Math.hypot(
      this.playerRig.pos.x - this.physics.pos.x,
      this.playerRig.pos.z - this.physics.pos.z
    );
    tel.isOnFoot = this.isOnFoot;
    tel.canEnterVehicle = this.isOnFoot && distToCar <= 5.2;
    tel.playerHealth = Math.round(this.playerHealth);
    tel.isDead = this.isDead;
    if (this.isOnFoot) {
      tel.posX = this.playerRig.pos.x;
      tel.posZ = this.playerRig.pos.z;
      tel.yawRad = this.playerRig.yaw;
      tel.speedKmh = 0;
      tel.rpm = 800;
      tel.gear = 'N';
    }
    this.callbacks.onTelemetry(tel);
    this.telemetryTimer = 0;
    return this.isOnFoot;
  }

  public setCameraMode(mode: CameraMode) {
    this.cameraMode = mode;
    if (mode === 'chase') {
      this.orbitYawOffset = 0;
      this.orbitPitch = 0.27;
      this.orbitDist = 6.7;
    }
    this.sound.playClick(true);
  }

  public setLightingPreset(preset: LightingPreset) {
    this.skyRig.setPreset(preset);
    if (preset === 'night' || preset === 'dawn') {
      this.physics.headlightsOn = true;
    }
    this.sound.playClick(true);
  }

  public setSunElevation(deg: number) {
    this.skyRig.setSunElevation(deg);
  }

  public getSunElevation(): number {
    return this.skyRig.getSunElevation();
  }

  public setBodyColor(hex: string) {
    this.vehicleRig.setBodyColor(hex);
    this.sound.playClick(false);
  }

  public toggleDriveMode(): DriveMode {
    this.physics.driveMode = this.physics.driveMode === '4H' ? '4L' : '4H';
    this.sound.playClick(true);
    return this.physics.driveMode;
  }

  public toggleHeadlights(): boolean {
    this.physics.headlightsOn = !this.physics.headlightsOn;
    this.sound.playClick(false);
    return this.physics.headlightsOn;
  }

  public recoverVehicle() {
    this.physics.recoverUpright();
    this.sound.playClick(true);
  }

  public resetTrail() {
    this.isDead = false;
    this.playerHealth = 100;
    this.isOnFoot = false;
    this.playerRig.setDead(false);
    this.playerRig.hide();
    this.vehicleRig.setDriverSeated(true);
    this.input = { throttle: 0, brake: 0, steer: 0, handbrake: false };
    this.footInput = { forward: 0, right: 0 };
    this.physics.resetToTrailhead();
    this.policeRig.clearWanted();
    this.updateCheckpointRingPosition();
    this.callbacks.onTelemetry(
      this.physics.getTelemetry(
        this.input,
        this.trafficRig.colliders,
        { wantedLevel: 0, nearestDistM: null, escapeProgress: 0, event: null, shotsFired: 0, hitDamage: 0 },
        this.policeRig.getBlips(),
        this.trainRig.getHeadBlip()
      )
    );
    this.sound.playClick(true);
  }

  public restartAfterDeath() {
    this.isPaused = false;
    this.isPlaying = true;
    this.resetTrail();
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('webglcontextlost', this.onContextLost);
    dom.removeEventListener('webglcontextrestored', this.onContextRestored);

    this.textures.dispose();
    this.skyRig.dispose();
    this.effects.dispose();
    this.cityRig.dispose();
    this.stuntRig.dispose();
    this.skyBridgeRig.dispose();
    this.trainRig.dispose();
    this.policeRig.dispose();
    this.trafficRig.dispose();
    this.playerRig.dispose();
    this.envRT.dispose();
    this.sound.dispose();

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
