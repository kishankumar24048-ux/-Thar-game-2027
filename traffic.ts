import * as THREE from 'three';
import { TrafficSignalSnapshot } from './city';
import { ewRoadZ, nsRoadX, sampleTerrain, trailRadiusAtAngle } from './terrain';

export interface TrafficCollider {
  x: number;
  z: number;
  radius: number;
  vx: number;
  vz: number;
  yaw: number;
}

type VehicleArchetype = 'sedan' | 'taxi' | 'auto' | 'pickup' | 'bus' | 'truck' | 'bike';

interface TrafficCar {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  brakeMat: THREE.MeshStandardMaterial;
  indLeftMat: THREE.MeshStandardMaterial;
  indRightMat: THREE.MeshStandardMaterial;
  archetype: VehicleArchetype;
  routeType: 'loop' | 'ew' | 'ns';
  dir: 1 | -1;
  laneOffset: number;
  param: number;
  speed: number;
  baseSpeed: number;
  wheelSpin: number;
  radius: number;
  isBraking: boolean;
  collider: TrafficCollider;
}

export interface PedestrianHitEvent {
  x: number;
  z: number;
  gender: 'man' | 'woman';
  impactSpeed: number;
}

interface PedestrianActor {
  group: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  gender: 'man' | 'woman';
  mode: 'loop' | 'ew' | 'ns' | 'patrol' | 'zebra' | 'converse';
  param: number;
  initParam: number;
  dir: 1 | -1;
  initDir: 1 | -1;
  sideOffset: number;
  centerX: number;
  centerZ: number;
  patrolRadius: number;
  baseYaw: number;
  speed: number;
  walkPhase: number;
  x: number;
  z: number;
  yaw: number;
  status: 'alive' | 'dead';
  deadTimer: number;
  fallProgress: number;
  fallAngleTarget: number;
  rollAngleTarget: number;
  velX: number;
  velY: number;
  velZ: number;
  posY: number;
}

export interface TrafficAndCrowdsRig {
  group: THREE.Group;
  colliders: TrafficCollider[];
  update: (
    dt: number,
    elapsed: number,
    playerX: number,
    playerZ: number,
    signalState?: TrafficSignalSnapshot,
    playerHornActive?: boolean,
    playerSpeedMs?: number,
    playerForwardX?: number,
    playerForwardZ?: number
  ) => void;
  consumePedestrianHits: () => PedestrianHitEvent[];
  punchPedestriansNear: (
    attackerX: number,
    attackerZ: number,
    attackerYaw: number,
    range?: number
  ) => PedestrianHitEvent[];
  setNightFactor: (nightFactor: number) => void;
  dispose: () => void;
}

function buildTrafficVehicleMesh(
  archetype: VehicleArchetype,
  bodyHex: number,
  headlightMat: THREE.MeshStandardMaterial,
  glassMat: THREE.MeshPhysicalMaterial,
  tireMat: THREE.MeshStandardMaterial,
  rimMat: THREE.MeshStandardMaterial
): {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  brakeMat: THREE.MeshStandardMaterial;
  indLeftMat: THREE.MeshStandardMaterial;
  indRightMat: THREE.MeshStandardMaterial;
} {
  const g = new THREE.Group();
  const wheels: THREE.Mesh[] = [];

  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.4,
  });
  const indLeftMat = new THREE.MeshStandardMaterial({
    color: 0x78350f,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.05,
  });
  const indRightMat = new THREE.MeshStandardMaterial({
    color: 0x78350f,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.05,
  });

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyHex,
    roughness: 0.34,
    metalness: 0.45,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.82 });

  const addWheel = (wx: number, wy: number, wz: number, r: number, w: number) => {
    const tireGeo = new THREE.CylinderGeometry(r, r, w, 14);
    tireGeo.rotateZ(Math.PI / 2);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.56, r * 0.56, w + 0.02, 10), rimMat);
    hub.rotation.z = Math.PI / 2;
    tire.add(hub);
    tire.position.set(wx, wy, wz);
    tire.castShadow = true;
    g.add(tire);
    wheels.push(tire);
  };

  if (archetype === 'bike') {
    // Sleek Motorcycle + Helmeted Indian Rider
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.38, 1.55), bodyMat);
    frame.position.set(0, 0.58, 0);
    frame.castShadow = true;
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.55), bodyMat);
    tank.position.set(0, 0.84, 0.22);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.72), trimMat);
    seat.position.set(0, 0.78, -0.3);
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.75, 8), rimMat);
    fork.position.set(0, 0.68, 0.65);
    fork.rotation.x = -0.32;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.06), trimMat);
    handle.position.set(0, 1.02, 0.52);

    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), headlightMat);
    hl.position.set(0, 0.88, 0.82);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.06), brakeMat);
    tl.position.set(0, 0.76, -0.84);

    // Rider wearing jacket & helmet
    const jacketMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 });
    const helmetMat = new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.28, metalness: 0.3 });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.54, 0.24), jacketMat);
    torso.position.set(0, 1.15, -0.15);
    torso.rotation.x = 0.24;
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), helmetMat);
    helmet.position.set(0, 1.54, -0.02);

    g.add(frame, tank, seat, fork, handle, hl, tl, torso, helmet);
    addWheel(0, 0.30, 0.72, 0.30, 0.12);
    addWheel(0, 0.30, -0.68, 0.30, 0.14);
  } else if (archetype === 'bus') {
    // Tall Indian City Metro Bus
    const lowerMat = new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.36, metalness: 0.3 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.38, 1.25, 8.4), lowerMat);
    chassis.position.set(0, 1.02, 0);
    chassis.castShadow = true;
    const upper = new THREE.Mesh(new THREE.BoxGeometry(2.36, 1.45, 8.32), whiteMat);
    upper.position.set(0, 2.34, 0);
    upper.castShadow = true;
    const windowStrip = new THREE.Mesh(new THREE.BoxGeometry(2.40, 0.92, 7.8), glassMat);
    windowStrip.position.set(0, 2.32, 0);
    const roofAc = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.28, 3.6), trimMat);
    roofAc.position.set(0, 3.18, 0);

    const destSign = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.26, 0.1),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.2 })
    );
    destSign.position.set(0, 2.9, 4.18);

    g.add(chassis, upper, windowStrip, roofAc, destSign);
    for (const s of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.08), headlightMat);
      hl.position.set(s * 0.84, 0.78, 4.21);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.08), brakeMat);
      tl.position.set(s * 0.86, 0.92, -4.21);
      const ind = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.08), s === 1 ? indLeftMat : indRightMat);
      ind.position.set(s * 1.06, 0.78, 4.21);
      const indRear = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.08), s === 1 ? indLeftMat : indRightMat);
      indRear.position.set(s * 1.06, 0.92, -4.21);
      g.add(hl, tl, ind, indRear);
    }

    addWheel(1.08, 0.44, 2.6, 0.44, 0.30);
    addWheel(-1.08, 0.44, 2.6, 0.44, 0.30);
    addWheel(1.08, 0.44, -2.5, 0.44, 0.30);
    addWheel(-1.08, 0.44, -2.5, 0.44, 0.30);
  } else if (archetype === 'truck') {
    // Indian Highway Cargo Truck
    const cabMat = new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.42, metalness: 0.3 });
    const containerMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.58, metalness: 0.45 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.48, 6.8), trimMat);
    chassis.position.set(0, 0.62, 0);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.85, 2.05), cabMat);
    cab.position.set(0, 1.65, 2.35);
    cab.castShadow = true;
    const ws = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.74, 0.08), glassMat);
    ws.position.set(0, 1.98, 3.38);
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.25, 4.55), containerMat);
    cargo.position.set(0, 1.95, -1.05);
    cargo.castShadow = true;

    g.add(chassis, cab, ws, cargo);
    for (const s of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.08), headlightMat);
      hl.position.set(s * 0.76, 0.88, 3.4);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.08), brakeMat);
      tl.position.set(s * 0.76, 0.68, -3.41);
      const ind = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.08), s === 1 ? indLeftMat : indRightMat);
      ind.position.set(s * 0.96, 0.88, 3.4);
      const indRear = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.08), s === 1 ? indLeftMat : indRightMat);
      indRear.position.set(s * 0.98, 0.68, -3.41);
      g.add(hl, tl, ind, indRear);
    }

    addWheel(1.02, 0.44, 2.25, 0.44, 0.28);
    addWheel(-1.02, 0.44, 2.25, 0.44, 0.28);
    addWheel(1.02, 0.44, -1.85, 0.44, 0.30);
    addWheel(-1.02, 0.44, -1.85, 0.44, 0.30);
  } else if (archetype === 'auto') {
    const greenMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.4 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.48, 2.35), greenMat);
    chassis.position.set(0, 0.45, 0);
    chassis.castShadow = true;
    const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.62, 0.72), greenMat);
    cowl.position.set(0, 0.78, 0.84);
    cowl.castShadow = true;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.76, 1.55), yellowMat);
    canopy.position.set(0, 1.24, -0.35);
    canopy.castShadow = true;
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.44, 0.06), glassMat);
    windshield.position.set(0, 1.18, 0.74);
    windshield.rotation.x = -0.18;
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 12), headlightMat);
    hl.rotation.x = Math.PI / 2;
    hl.position.set(0, 0.68, 1.21);
    g.add(chassis, cowl, canopy, windshield, hl);
    for (const s of [-1, 1]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.06), brakeMat);
      tl.position.set(s * 0.46, 0.52, -1.19);
      const ind = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.06), s === 1 ? indLeftMat : indRightMat);
      ind.position.set(s * 0.58, 0.52, -1.19);
      g.add(tl, ind);
    }

    addWheel(0, 0.24, 0.96, 0.24, 0.16);
    addWheel(0.64, 0.24, -0.78, 0.24, 0.18);
    addWheel(-0.64, 0.24, -0.78, 0.24, 0.18);
  } else if (archetype === 'pickup') {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.7, 4.35), bodyMat);
    cab.position.set(0, 0.66, 0);
    cab.castShadow = true;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.68, 1.55), bodyMat);
    cabin.position.set(0, 1.32, 0.45);
    cabin.castShadow = true;
    const ws = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.52, 0.06), glassMat);
    ws.position.set(0, 1.28, 1.23);
    ws.rotation.x = -0.22;
    const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.15, 1.75), trimMat);
    bedFloor.position.set(0, 0.98, -1.25);
    g.add(cab, cabin, ws, bedFloor);

    for (const s of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, 0.06), headlightMat);
      hl.position.set(s * 0.66, 0.72, 2.18);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.06), brakeMat);
      tl.position.set(s * 0.68, 0.72, -2.18);
      const ind = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.06), s === 1 ? indLeftMat : indRightMat);
      ind.position.set(s * 0.80, 0.72, -2.18);
      g.add(hl, tl, ind);
    }

    addWheel(0.88, 0.36, 1.35, 0.36, 0.24);
    addWheel(-0.88, 0.36, 1.35, 0.36, 0.24);
    addWheel(0.88, 0.36, -1.32, 0.36, 0.24);
    addWheel(-0.88, 0.36, -1.32, 0.36, 0.24);
  } else {
    const lowerHex = archetype === 'taxi' ? 0x18181b : bodyHex;
    const roofHex = archetype === 'taxi' ? 0xfacc15 : bodyHex;
    const lowerMat = new THREE.MeshStandardMaterial({ color: lowerHex, roughness: 0.34, metalness: 0.48 });
    const roofCapMat = new THREE.MeshStandardMaterial({ color: roofHex, roughness: 0.32, metalness: 0.4 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.58, 4.15), lowerMat);
    body.position.set(0, 0.54, 0);
    body.castShadow = true;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.54, 2.1), roofCapMat);
    cabin.position.set(0, 1.08, -0.15);
    cabin.castShadow = true;

    const wsFront = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.46, 0.06), glassMat);
    wsFront.position.set(0, 1.04, 0.92);
    wsFront.rotation.x = -0.35;
    const wsRear = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.42, 0.06), glassMat);
    wsRear.position.set(0, 1.04, -1.22);
    wsRear.rotation.x = 0.35;
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.38, 1.55), glassMat);
    sideGlass.position.set(0, 1.08, -0.15);
    g.add(body, cabin, wsFront, wsRear, sideGlass);

    for (const s of [-1, 1]) {
      const bumperF = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.16, 0.14), trimMat);
      bumperF.position.set(0, 0.34, 2.08);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.13, 0.06), headlightMat);
      hl.position.set(s * 0.62, 0.6, 2.08);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.06), brakeMat);
      tl.position.set(s * 0.62, 0.6, -2.08);
      const ind = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.06), s === 1 ? indLeftMat : indRightMat);
      ind.position.set(s * 0.78, 0.6, -2.08);
      const indFront = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.06), s === 1 ? indLeftMat : indRightMat);
      indFront.position.set(s * 0.78, 0.6, 2.08);
      g.add(bumperF, hl, tl, ind, indFront);
    }

    addWheel(0.84, 0.32, 1.26, 0.32, 0.22);
    addWheel(-0.84, 0.32, 1.26, 0.32, 0.22);
    addWheel(0.84, 0.32, -1.26, 0.32, 0.22);
    addWheel(-0.84, 0.32, -1.26, 0.32, 0.22);
  }

  return { group: g, wheels, brakeMat, indLeftMat, indRightMat };
}

function buildIndianPedestrian(gender: 'man' | 'woman', seed: number): {
  group: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
} {
  const g = new THREE.Group();
  g.rotation.order = 'YXZ';

  const skinTones = [0xc68b59, 0xb57748, 0x9f643a, 0xd49c6e];
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinTones[seed % skinTones.length],
    roughness: 0.72,
  });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x161619, roughness: 0.88 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.3 });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: seed % 3 === 0 ? 0x18181b : seed % 3 === 1 ? 0x451a03 : 0xf1f5f9,
    roughness: 0.78,
  });

  const thighGeo = new THREE.CylinderGeometry(0.068, 0.056, 0.39, 10);
  thighGeo.translate(0, -0.195, 0);
  const calfGeo = new THREE.CylinderGeometry(0.054, 0.042, 0.36, 10);
  calfGeo.translate(0, -0.56, 0);
  const shoeGeo = new THREE.BoxGeometry(0.095, 0.055, 0.19);
  shoeGeo.translate(0, -0.74, 0.038);

  const buildLeg = (mat: THREE.Material): THREE.Group => {
    const lg = new THREE.Group();
    const thigh = new THREE.Mesh(thighGeo, mat);
    const calf = new THREE.Mesh(calfGeo, mat);
    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    thigh.castShadow = true;
    calf.castShadow = true;
    shoe.castShadow = true;
    lg.add(thigh, calf, shoe);
    return lg;
  };

  const sleeveGeo = new THREE.CylinderGeometry(0.052, 0.045, 0.25, 10);
  sleeveGeo.translate(0, -0.125, 0);
  const forearmGeo = new THREE.CylinderGeometry(0.042, 0.035, 0.25, 10);
  forearmGeo.translate(0, -0.37, 0);
  const handGeo = new THREE.SphereGeometry(0.040, 8, 8);
  handGeo.translate(0, -0.50, 0);
  const shoulderGeo = new THREE.SphereGeometry(0.056, 8, 8);

  const buildArm = (sleeveMat: THREE.Material, isShortSleeve: boolean): THREE.Group => {
    const ag = new THREE.Group();
    const shoulder = new THREE.Mesh(shoulderGeo, sleeveMat);
    const upper = new THREE.Mesh(sleeveGeo, sleeveMat);
    const lower = new THREE.Mesh(forearmGeo, isShortSleeve ? skinMat : sleeveMat);
    const hand = new THREE.Mesh(handGeo, skinMat);
    upper.castShadow = true;
    lower.castShadow = true;
    ag.add(shoulder, upper, lower, hand);
    return ag;
  };

  const buildDetailedHead = (headY: number, radius: number, hasMustache: boolean) => {
    const head = new THREE.Mesh(new THREE.SphereGeometry(radius, 14, 12), skinMat);
    head.position.set(0, headY, 0);
    head.scale.set(0.95, 1.06, 0.98);
    head.castShadow = true;

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.11, 10), skinMat);
    neck.position.set(0, headY - radius * 0.92, 0);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.045, 6), skinMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, headY - 0.005, radius * 0.96);

    const eyeGeo = new THREE.SphereGeometry(0.013, 6, 6);
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(0.042, headY + 0.018, radius * 0.88);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.position.set(-0.042, headY + 0.018, radius * 0.88);

    g.add(head, neck, nose, eyeL, eyeR);

    if (hasMustache) {
      const stache = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.015, 0.022), hairMat);
      stache.position.set(0, headY - 0.036, radius * 0.92);
      g.add(stache);
    }
  };

  let legL: THREE.Group;
  let legR: THREE.Group;
  let armL: THREE.Group;
  let armR: THREE.Group;

  if (gender === 'woman') {
    const outfitColors = [0xdc2626, 0xea580c, 0x0d9488, 0xbe185d, 0xca8a04, 0x2563eb, 0x7c3aed, 0x059669];
    const palluColors = [0xfef08a, 0xfbbf24, 0xfde68a, 0xfecdd3, 0xe0f2fe];
    const outfitMat = new THREE.MeshStandardMaterial({
      color: outfitColors[seed % outfitColors.length],
      roughness: 0.78,
    });
    const palluMat = new THREE.MeshStandardMaterial({
      color: palluColors[seed % palluColors.length],
      roughness: 0.8,
    });

    const isModernJeans = seed % 3 === 0;
    const jeansMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.86 });

    legL = buildLeg(isModernJeans ? jeansMat : outfitMat);
    legL.position.set(0.085, 0.76, 0);
    legR = buildLeg(isModernJeans ? jeansMat : outfitMat);
    legR.position.set(-0.085, 0.76, 0);

    if (!isModernJeans) {
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.255, 0.68, 14), outfitMat);
      skirt.position.set(0, 0.45, 0);
      skirt.castShadow = true;
      g.add(skirt);
    } else {
      const kurtiHem = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.20, 0.24, 12), outfitMat);
      kurtiHem.position.set(0, 0.74, 0);
      kurtiHem.castShadow = true;
      g.add(kurtiHem);
    }

    // Sculpted waist-to-shoulder blouse / kurti torso
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.145, 0.44, 12), outfitMat);
    torso.scale.set(1.08, 1, 0.76);
    torso.position.set(0, 1.03, 0);
    torso.castShadow = true;

    const pallu = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.165, 0.46, 12, 1, false, 0, Math.PI * 1.15), palluMat);
    pallu.scale.set(1.08, 1, 0.78);
    pallu.position.set(0.01, 1.03, 0.01);
    pallu.rotation.z = 0.22;

    armL = buildArm(outfitMat, true);
    armL.position.set(0.205, 1.21, 0);
    armR = buildArm(outfitMat, true);
    armR.position.set(-0.205, 1.21, 0);

    // Optional handbag for modern commuters
    if (isModernJeans) {
      const bag = new THREE.Mesh(
        new THREE.BoxGeometry(0.07, 0.18, 0.22),
        new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.6 })
      );
      bag.position.set(-0.02, -0.52, 0.02);
      armR.add(bag);
    }

    buildDetailedHead(1.40, 0.128, false);
    const hairBun = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), hairMat);
    hairBun.position.set(0, 1.42, -0.115);
    const hairCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.132, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    hairCrown.position.set(0, 1.415, -0.01);
    hairCrown.rotation.x = -0.26;
    const braid = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.018, 0.26, 8), hairMat);
    braid.position.set(0, 1.26, -0.12);
    braid.rotation.x = 0.15;

    g.add(legL, legR, torso, pallu, armL, armR, hairBun, hairCrown, braid);
  } else {
    const shirtColors = [0xfef3c7, 0xe0f2fe, 0xd1fae5, 0xf1f5f9, 0x3b82f6, 0xf59e0b, 0x64748b, 0xef4444];
    const vestColors = [0x92400e, 0x1e3a8a, 0x365314, 0x44403c, 0x991b1b];
    const pantsMat = new THREE.MeshStandardMaterial({
      color: seed % 3 === 0 ? 0x1e293b : seed % 2 === 0 ? 0x292524 : 0xe7e5e4,
      roughness: 0.86,
    });
    const shirtMat = new THREE.MeshStandardMaterial({
      color: shirtColors[seed % shirtColors.length],
      roughness: 0.82,
    });
    const vestMat = new THREE.MeshStandardMaterial({
      color: vestColors[seed % vestColors.length],
      roughness: 0.8,
    });

    legL = buildLeg(pantsMat);
    legL.position.set(0.098, 0.76, 0);
    legR = buildLeg(pantsMat);
    legR.position.set(-0.098, 0.76, 0);

    const hasVest = seed % 4 === 0;
    const torso = new THREE.Mesh(
      new THREE.CylinderGeometry(0.195, 0.165, 0.54, 12),
      hasVest ? vestMat : shirtMat
    );
    torso.scale.set(1.06, 1, 0.68);
    torso.position.set(0, 1.03, 0);
    torso.castShadow = true;

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.02, 6, 14), shirtMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 1.29, 0);
    g.add(collar);

    if (seed % 5 === 0) {
      const pack = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.36, 0.15),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 })
      );
      pack.position.set(0, 1.05, -0.15);
      g.add(pack);
    }

    armL = buildArm(shirtMat, seed % 2 === 0);
    armL.position.set(0.235, 1.24, 0);
    armR = buildArm(shirtMat, seed % 2 === 0);
    armR.position.set(-0.235, 1.24, 0);

    buildDetailedHead(1.44, 0.134, seed % 3 === 0);

    if (seed % 6 === 0) {
      const turbanMat = new THREE.MeshStandardMaterial({
        color: seed % 12 === 0 ? 0xea580c : 0xb91c1c,
        roughness: 0.78,
      });
      const turban = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.142, 0.13, 14), turbanMat);
      turban.position.set(0, 1.54, 0);
      g.add(turban);
    } else {
      const hair = new THREE.Mesh(
        new THREE.SphereGeometry(0.137, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.54),
        hairMat
      );
      hair.scale.set(0.95, 1.05, 0.98);
      hair.position.set(0, 1.45, -0.01);
      hair.rotation.x = -0.22;
      g.add(hair);
    }

    g.add(legL, legR, torso, armL, armR);
  }

  return { group: g, legL, legR, armL, armR };
}

export function createTrafficAndCrowds(): TrafficAndCrowdsRig {
  const group = new THREE.Group();
  const cars: TrafficCar[] = [];
  const colliders: TrafficCollider[] = [];
  const pedestrians: PedestrianActor[] = [];
  const pedestrianHits: PedestrianHitEvent[] = [];

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfef3c7,
    emissiveIntensity: 0.9,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.1,
    transparent: true,
    opacity: 0.58,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.88 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xa1a1aa, roughness: 0.35, metalness: 0.8 });

  // 26 Moving Vehicles across City 4-Lane Highways & Mountain Loop: Cars, Taxis, Autos, Buses, Trucks, Bikes!
  const carPalette = [0xf8fafc, 0x94a3b8, 0x1d4ed8, 0xdc2626, 0xd97706, 0x0f766e, 0xeab308];
  const archetypes: VehicleArchetype[] = [
    'sedan', 'bus', 'auto', 'bike', 'truck', 'taxi', 'pickup', 'sedan', 'bike', 'auto', 'bus', 'sedan',
  ];

  for (let i = 0; i < 26; i++) {
    const arch = archetypes[i % archetypes.length];
    const color = carPalette[i % carPalette.length];
    const { group: vGroup, wheels, brakeMat, indLeftMat, indRightMat } = buildTrafficVehicleMesh(
      arch,
      color,
      headlightMat,
      glassMat,
      tireMat,
      rimMat
    );
    group.add(vGroup);

    let routeType: 'loop' | 'ew' | 'ns' = 'loop';
    let param = 0;
    let dir: 1 | -1 = 1;
    let laneOffset = 2.4;

    if (i < 10) {
      routeType = 'loop';
      param = (i / 10) * Math.PI * 2 + 0.12;
      dir = i % 2 === 0 ? 1 : -1;
      laneOffset = dir === 1 ? 2.5 : -2.5;
    } else if (i < 20) {
      routeType = 'ew';
      const idx = i - 10;
      param = -175 + idx * 36;
      dir = idx % 2 === 0 ? 1 : -1;
      const outerLane = idx % 4 >= 2;
      laneOffset = dir === 1 ? (outerLane ? 6.2 : 2.5) : (outerLane ? -6.2 : -2.5);
    } else {
      routeType = 'ns';
      const idx = i - 20;
      param = -120 + idx * 45;
      dir = idx % 2 === 0 ? 1 : -1;
      laneOffset = dir === 1 ? (idx % 4 >= 2 ? 5.2 : 2.2) : (idx % 4 >= 2 ? -5.2 : -2.2);
    }

    const baseSpeed =
      arch === 'auto'
        ? 7.8
        : arch === 'bus' || arch === 'truck'
        ? 8.8
        : arch === 'bike'
        ? 13.5
        : 11.2 + (i % 3) * 1.4;
    const rad =
      arch === 'bus' ? 3.5 : arch === 'truck' ? 3.0 : arch === 'bike' ? 0.95 : arch === 'auto' ? 1.25 : 2.05;

    const collider: TrafficCollider = {
      x: 0,
      z: 0,
      radius: rad,
      vx: 0,
      vz: 0,
      yaw: 0,
    };
    colliders.push(collider);

    cars.push({
      group: vGroup,
      wheels,
      brakeMat,
      indLeftMat,
      indRightMat,
      archetype: arch,
      routeType,
      dir,
      laneOffset,
      param,
      speed: baseSpeed,
      baseSpeed,
      wheelSpin: 0,
      radius: rad,
      isBraking: false,
      collider,
    });
  }

  // 72 Realistic Indian Men & Women (Sidewalks, Zebra Crossings, Shop Hangouts, Parks & Village Hubs)
  const cityHangouts = [
    { x: -38, z: 16 },   // Outside City Centre Mall
    { x: 38, z: 14 },    // East Petrol Pump
    { x: -112, z: 14 },  // West Highway Shops
    { x: 112, z: -14 },  // East Roadside Shops
    { x: -42, z: 54 },   // Lotus Central Park
    { x: 42, z: -26 },   // Jubilee Park Fountain
    { x: 170, z: 28 },   // Basecamp Village
    { x: 10, z: 12 },    // Central Chowk
    { x: -12, z: -12 },  // Central Chowk South
    { x: 48, z: 158 },   // Pine Village
    { x: -115, z: 128 }, // Creek Village
  ];

  const zebraCrossings = [
    { x: 15.2, z: 0, span: 12.2, alongZ: true },
    { x: -15.2, z: 0, span: 12.2, alongZ: true },
    { x: 62.2, z: 0, span: 12.2, alongZ: true },
    { x: -62.2, z: 0, span: 12.2, alongZ: true },
    { x: 0, z: 15.2, span: 11.2, alongZ: false },
    { x: 0, z: -15.2, span: 11.2, alongZ: false },
  ];

  for (let i = 0; i < 72; i++) {
    const gender: 'man' | 'woman' = i % 2 === 0 ? 'man' : 'woman';
    const pedMesh = buildIndianPedestrian(gender, i);
    group.add(pedMesh.group);

    let mode: PedestrianActor['mode'] = 'loop';
    let param = 0;
    let dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
    let sideOffset = 6.2;
    let centerX = 0;
    let centerZ = 0;
    let patrolRadius = 6;
    let baseYaw = 0;

    if (i < 16) {
      mode = 'loop';
      param = (i / 16) * Math.PI * 2 + 0.08;
      sideOffset = i % 2 === 0 ? 6.4 : -6.4;
    } else if (i < 32) {
      // Footpath Walkers along City 4-Lane Highway Sidewalks
      mode = 'ew';
      param = -132 + ((i - 16) / 16) * 264;
      sideOffset = i % 2 === 0 ? 11.2 : -11.2;
    } else if (i < 44) {
      // Footpath Walkers along City NS Boulevard Sidewalks
      mode = 'ns';
      param = -88 + ((i - 32) / 12) * 176;
      sideOffset = i % 2 === 0 ? 9.9 : -9.9;
    } else if (i < 54) {
      // Pedestrians crossing Zebra Crossings!
      mode = 'zebra';
      const zb = zebraCrossings[(i - 44) % zebraCrossings.length];
      centerX = zb.x;
      centerZ = zb.z;
      patrolRadius = zb.span;
      param = ((i % 5) - 2) * 3.0;
      sideOffset = zb.alongZ ? 1 : 0; // 1 = walks across Z, 0 = walks across X
    } else if (i < 64) {
      // Talking Pairs near Shops, Parks & Petrol Pumps
      mode = 'converse';
      const pairIdx = Math.floor((i - 54) / 2);
      const isSecond = (i - 54) % 2 === 1;
      const hub = cityHangouts[pairIdx % cityHangouts.length];
      centerX = hub.x + (isSecond ? 0.65 : -0.65);
      centerZ = hub.z + (isSecond ? 0.25 : -0.25);
      baseYaw = isSecond ? -Math.PI * 0.65 : Math.PI * 0.35;
    } else {
      // Patrol walkers in Parks & Village Hubs
      mode = 'patrol';
      const hub = cityHangouts[(i - 64) % cityHangouts.length];
      centerX = hub.x + ((i % 3) - 1) * 3;
      centerZ = hub.z + (((i + 1) % 3) - 1) * 3;
      patrolRadius = 4.5 + (i % 3) * 1.6;
      param = i * 1.1;
    }

    pedestrians.push({
      ...pedMesh,
      gender,
      mode,
      param,
      initParam: param,
      dir,
      initDir: dir,
      sideOffset,
      centerX,
      centerZ,
      patrolRadius,
      baseYaw,
      speed: 1.25 + (i % 5) * 0.16,
      walkPhase: i * 0.9,
      x: centerX,
      z: centerZ,
      yaw: baseYaw,
      status: 'alive',
      deadTimer: 0,
      fallProgress: 0,
      fallAngleTarget: Math.PI / 2,
      rollAngleTarget: 0,
      velX: 0,
      velY: 0,
      velZ: 0,
      posY: 0,
    });
  }

  const evalRoadPoint = (
    routeType: 'loop' | 'ew' | 'ns',
    param: number,
    laneOffset: number,
    dir: 1 | -1
  ) => {
    let cx = 0;
    let cz = 0;
    let tx = 0;
    let tz = 1;

    if (routeType === 'loop') {
      const r = trailRadiusAtAngle(param);
      cx = Math.cos(param) * r;
      cz = Math.sin(param) * r;
      const pNext = param + 0.02 * dir;
      const rNext = trailRadiusAtAngle(pNext);
      tx = Math.cos(pNext) * rNext - cx;
      tz = Math.sin(pNext) * rNext - cz;
    } else if (routeType === 'ew') {
      cx = param;
      cz = ewRoadZ(param);
      const pNext = param + 2.0 * dir;
      tx = pNext - cx;
      tz = ewRoadZ(pNext) - cz;
    } else {
      cz = param;
      cx = nsRoadX(param);
      const pNext = param + 2.0 * dir;
      tx = nsRoadX(pNext) - cx;
      tz = pNext - cz;
    }

    const len = Math.hypot(tx, tz) || 1;
    const fx = tx / len;
    const fz = tz / len;
    const rx = -fz;
    const rz = fx;

    return {
      x: cx + rx * laneOffset,
      z: cz + rz * laneOffset,
      fx,
      fz,
      yaw: Math.atan2(fx, fz),
    };
  };

  const _up = new THREE.Vector3(0, 1, 0);
  const _nrm = new THREE.Vector3();
  const _quatYaw = new THREE.Quaternion();
  const _quatTilt = new THREE.Quaternion();
  const _yAxis = new THREE.Vector3(0, 1, 0);
  let curNightFactor = 0;

  const isStopLineActive = (car: TrafficCar, sig?: TrafficSignalSnapshot): boolean => {
    if (!sig) return false;
    if (car.routeType === 'ew' && sig.ewState !== 'green') {
      // Stop lines right before zebra crossings at x = 0 and x = ±68
      const stopXs = [17.5, -17.5, 76.5, 59.5, -59.5, -76.5];
      for (let s = 0; s < stopXs.length; s++) {
        const dAhead = (stopXs[s] - car.param) * car.dir;
        if (dAhead > 0.2 && dAhead < 8.0) return true;
      }
    }
    if (car.routeType === 'ns' && sig.nsState !== 'green') {
      const stopZs = [17.5, -17.5];
      for (let s = 0; s < stopZs.length; s++) {
        const dAhead = (stopZs[s] - car.param) * car.dir;
        if (dAhead > 0.2 && dAhead < 8.0) return true;
      }
    }
    return false;
  };

  const update = (
    dt: number,
    elapsed: number,
    playerX: number,
    playerZ: number,
    signalState?: TrafficSignalSnapshot,
    playerHornActive = false,
    playerSpeedMs = 0,
    playerForwardX = 0,
    playerForwardZ = 1
  ) => {
    const blinkOn = Math.floor(elapsed * 2.6) % 2 === 0;

    // 1. Update All City & Trail Traffic Vehicles
    for (let i = 0; i < cars.length; i++) {
      const car = cars[i];
      const pt = evalRoadPoint(car.routeType, car.param, car.laneOffset, car.dir);

      const toPlayerX = playerX - pt.x;
      const toPlayerZ = playerZ - pt.z;
      const distP = Math.hypot(toPlayerX, toPlayerZ);
      const aheadDot = distP > 0.1 ? (toPlayerX * pt.fx + toPlayerZ * pt.fz) / distP : 0;
      const yieldToPlayer = distP < 10.5 && aheadDot > 0.55;

      // Also keep safe following gap behind traffic vehicle ahead in same direction
      let yieldToTraffic = false;
      for (let j = 0; j < cars.length; j++) {
        if (i === j) continue;
        const other = cars[j];
        const odx = other.collider.x - pt.x;
        const odz = other.collider.z - pt.z;
        const oDist = Math.hypot(odx, odz);
        if (oDist < car.radius + other.radius + 5.5 && oDist > 0.2) {
          const oDot = (odx * pt.fx + odz * pt.fz) / oDist;
          if (oDot > 0.78) {
            yieldToTraffic = true;
            break;
          }
        }
      }

      const redLightStop = isStopLineActive(car, signalState);
      const mustStop = yieldToPlayer || yieldToTraffic || redLightStop;
      const targetSpd = mustStop ? 0 : car.baseSpeed;
      car.speed = THREE.MathUtils.damp(car.speed, targetSpd, 5.2, dt);
      car.isBraking = mustStop || car.speed < car.baseSpeed * 0.4;

      if (car.routeType === 'loop') {
        const approxR = trailRadiusAtAngle(car.param);
        car.param += ((car.speed * dt) / approxR) * car.dir;
      } else {
        car.param += car.speed * dt * car.dir;
        const limit = car.routeType === 'ew' ? 182 : 128;
        if (car.param > limit) car.dir = -1;
        else if (car.param < -limit) car.dir = 1;
      }

      const nextPt = evalRoadPoint(car.routeType, car.param, car.laneOffset, car.dir);
      const ground = sampleTerrain(nextPt.x, nextPt.z);

      car.group.position.set(nextPt.x, ground.height + 0.04, nextPt.z);

      const eps = 0.9;
      const hL = sampleTerrain(nextPt.x - eps, nextPt.z).height;
      const hR = sampleTerrain(nextPt.x + eps, nextPt.z).height;
      const hD = sampleTerrain(nextPt.x, nextPt.z - eps).height;
      const hU = sampleTerrain(nextPt.x, nextPt.z + eps).height;
      _nrm.set(hL - hR, 2 * eps, hD - hU).normalize();
      _quatTilt.setFromUnitVectors(_up, _nrm);
      _quatYaw.setFromAxisAngle(_yAxis, nextPt.yaw);
      car.group.quaternion.copy(_quatTilt).multiply(_quatYaw);

      const wheelR = car.archetype === 'auto' ? 0.24 : car.archetype === 'bike' ? 0.30 : 0.36;
      car.wheelSpin += (car.speed / wheelR) * dt;
      for (let w = 0; w < car.wheels.length; w++) {
        car.wheels[w].rotation.x = car.wheelSpin;
      }

      // Dynamic Brake Lights + Blinking Turn Indicators near intersections/ends
      car.brakeMat.emissiveIntensity = car.isBraking ? 2.6 : 0.45 + curNightFactor * 0.7;
      const nearTurn = car.routeType !== 'loop' && Math.abs(car.param) > (car.routeType === 'ew' ? 162 : 110);
      car.indLeftMat.emissiveIntensity = nearTurn && blinkOn ? 2.1 : 0.05;
      car.indRightMat.emissiveIntensity = !nearTurn && car.isBraking && redLightStop && blinkOn ? 0.8 : 0.05;

      car.collider.x = nextPt.x;
      car.collider.z = nextPt.z;
      car.collider.vx = nextPt.fx * car.speed;
      car.collider.vz = nextPt.fz * car.speed;
      car.collider.yaw = nextPt.yaw;
    }

    // Player bumper check center
    const bumperX = playerX + playerForwardX * 1.15;
    const bumperZ = playerZ + playerForwardZ * 1.15;

    // 2. Update 72 Walking, Talking, Crossing & Collision-Reactive Indian Men & Women
    for (let i = 0; i < pedestrians.length; i++) {
      const p = pedestrians[i];

      if (p.status === 'dead') {
        p.deadTimer += dt;
        p.fallProgress = Math.min(1, p.fallProgress + dt * 4.2);

        p.velX *= Math.exp(-5.0 * dt);
        p.velZ *= Math.exp(-5.0 * dt);
        p.velY -= 17.5 * dt;
        p.x += p.velX * dt;
        p.z += p.velZ * dt;
        p.posY += p.velY * dt;

        const floorY = sampleTerrain(p.x, p.z).height + 0.14;
        if (p.posY <= floorY) {
          p.posY = floorY;
          p.velY = 0;
        }

        p.group.position.set(p.x, p.posY, p.z);
        p.group.rotation.set(
          p.fallProgress * p.fallAngleTarget,
          p.yaw,
          p.fallProgress * p.rollAngleTarget,
          'YXZ'
        );
        p.armL.rotation.set(-0.2 * p.fallProgress, 0, 0.72 * p.fallProgress);
        p.armR.rotation.set(-0.2 * p.fallProgress, 0, -0.72 * p.fallProgress);
        p.legL.rotation.set(0.1 * p.fallProgress, 0, 0.22 * p.fallProgress);
        p.legR.rotation.set(-0.1 * p.fallProgress, 0, -0.22 * p.fallProgress);

        // Respawn quietly far away out of player view after 22 seconds
        const dPlayer = Math.hypot(playerX - p.x, playerZ - p.z);
        if (p.deadTimer > 22 && dPlayer > 48) {
          p.status = 'alive';
          p.deadTimer = 0;
          p.fallProgress = 0;
          p.param = p.initParam;
          p.dir = p.initDir;
          p.group.rotation.set(0, p.baseYaw, 0, 'YXZ');
          p.armL.rotation.set(0, 0, 0);
          p.armR.rotation.set(0, 0, 0);
          p.legL.rotation.set(0, 0, 0);
          p.legR.rotation.set(0, 0, 0);
        }
        continue;
      }

      // Check for vehicle collision (Hit -> Scream + Knockback + Immediate Death)
      const distCenter = Math.hypot(playerX - p.x, playerZ - p.z);
      const distBumper = Math.hypot(bumperX - p.x, bumperZ - p.z);
      if (playerSpeedMs > 1.8 && (distCenter < 1.65 || distBumper < 1.38)) {
        p.status = 'dead';
        p.deadTimer = 0;
        p.fallProgress = 0;
        const dx = p.x - playerX;
        const dz = p.z - playerZ;
        const dLen = Math.hypot(dx, dz) || 1;
        const nx = dx / dLen;
        const nz = dz / dLen;
        const knock = Math.min(12.5, 3.6 + playerSpeedMs * 0.55);
        p.velX = nx * knock * 0.52 + playerForwardX * playerSpeedMs * 0.45;
        p.velZ = nz * knock * 0.52 + playerForwardZ * playerSpeedMs * 0.45;
        p.velY = Math.min(4.8, 1.8 + playerSpeedMs * 0.18);
        const curFloor = sampleTerrain(p.x, p.z).height;
        p.posY = curFloor + 0.16;
        p.yaw = Math.atan2(p.velX, p.velZ);
        p.fallAngleTarget = Math.PI * 0.49;
        p.rollAngleTarget = ((i % 2 === 0 ? 1 : -1) * 0.24);
        pedestrianHits.push({
          x: p.x,
          z: p.z,
          gender: p.gender,
          impactSpeed: playerSpeedMs,
        });
        continue;
      }

      const distToPlayer = distCenter;
      const alertDist = playerHornActive ? 14.0 : 5.2;
      const pausedForCar = distToPlayer < alertDist && (p.x !== 0 || p.z !== 0);

      if (p.mode === 'converse') {
        p.x = p.centerX;
        p.z = p.centerZ;
        if (distToPlayer < 8.5) {
          p.yaw = Math.atan2(playerX - p.x, playerZ - p.z);
        } else {
          p.yaw = p.baseYaw;
        }
        const groundY = sampleTerrain(p.x, p.z).height;
        p.group.position.set(p.x, groundY + 0.14, p.z);
        p.group.rotation.set(0, p.yaw, 0, 'YXZ');
        p.legL.rotation.set(0, 0, 0);
        p.legR.rotation.set(0, 0, 0);
        const talkGesture = distToPlayer < 8.5 ? 0 : Math.sin(elapsed * 3.8 + i * 1.7) * 0.25;
        p.armL.rotation.set(-0.35 + talkGesture, 0, 0);
        p.armR.rotation.set(-0.25 - talkGesture * 0.8, 0, 0);
        continue;
      }

      if (!pausedForCar) {
        if (p.mode === 'zebra') {
          const zbAxisSig = p.sideOffset === 1 ? signalState?.ewState : signalState?.nsState;
          const canCross = zbAxisSig !== 'green' || Math.abs(p.param) < p.patrolRadius * 0.42;
          if (canCross) {
            p.param += p.speed * dt * p.dir;
            if (p.param > p.patrolRadius * 0.5) p.dir = -1;
            else if (p.param < -p.patrolRadius * 0.5) p.dir = 1;
            p.walkPhase += p.speed * dt * 4.5;
          }
          if (p.sideOffset === 1) {
            p.x = p.centerX;
            p.z = p.centerZ + p.param;
            p.yaw = p.dir > 0 ? 0 : Math.PI;
          } else {
            p.x = p.centerX + p.param;
            p.z = p.centerZ;
            p.yaw = p.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
          }
        } else if (p.mode === 'patrol') {
          p.param += (p.speed / p.patrolRadius) * dt * p.dir;
          const targetX = p.centerX + Math.cos(p.param) * p.patrolRadius;
          const targetZ = p.centerZ + Math.sin(p.param) * p.patrolRadius;
          const nextParam = p.param + 0.05 * p.dir;
          const nx = p.centerX + Math.cos(nextParam) * p.patrolRadius;
          const nz = p.centerZ + Math.sin(nextParam) * p.patrolRadius;
          p.yaw = Math.atan2(nx - targetX, nz - targetZ);
          p.x = targetX;
          p.z = targetZ;
          p.walkPhase += p.speed * dt * 4.4;
        } else {
          if (p.mode === 'loop') {
            const approxR = trailRadiusAtAngle(p.param);
            p.param += ((p.speed * dt) / approxR) * p.dir;
          } else {
            p.param += p.speed * dt * p.dir;
            const lim = p.mode === 'ew' ? 134 : 88;
            if (p.param > lim) p.dir = -1;
            else if (p.param < -lim) p.dir = 1;
          }
          const pt = evalRoadPoint(p.mode, p.param, p.sideOffset, p.dir);
          p.x = pt.x;
          p.z = pt.z;
          p.yaw = pt.yaw;
          p.walkPhase += p.speed * dt * 4.4;
        }
      } else {
        p.yaw = Math.atan2(playerX - p.x, playerZ - p.z);
      }

      const groundY = sampleTerrain(p.x, p.z).height;
      const sidewalkBoost = p.mode === 'ew' || p.mode === 'ns' ? 0.16 : 0;
      const bounce = pausedForCar ? 0 : Math.abs(Math.sin(p.walkPhase)) * 0.04;
      p.group.position.set(p.x, groundY + sidewalkBoost + bounce, p.z);
      p.group.rotation.set(0, p.yaw, 0, 'YXZ');

      const swing = pausedForCar ? 0 : Math.sin(p.walkPhase) * 0.52;
      p.legL.rotation.set(swing, 0, 0);
      p.legR.rotation.set(-swing, 0, 0);
      p.armL.rotation.set(pausedForCar && playerHornActive ? -1.4 : -swing * 0.75, 0, 0);
      p.armR.rotation.set(swing * 0.75, 0, 0);
    }
  };

  return {
    group,
    colliders,
    update,
    consumePedestrianHits: () => {
      if (pedestrianHits.length === 0) return [];
      const copy = pedestrianHits.slice();
      pedestrianHits.length = 0;
      return copy;
    },
    punchPedestriansNear: (attackerX, attackerZ, attackerYaw, range = 2.65) => {
      const hits: PedestrianHitEvent[] = [];
      const fwdX = Math.sin(attackerYaw);
      const fwdZ = Math.cos(attackerYaw);
      for (let i = 0; i < pedestrians.length; i++) {
        const p = pedestrians[i];
        if (p.status !== 'alive') continue;
        const dx = p.x - attackerX;
        const dz = p.z - attackerZ;
        const d = Math.hypot(dx, dz);
        if (d > range) continue;
        const nx = d > 0.01 ? dx / d : fwdX;
        const nz = d > 0.01 ? dz / d : fwdZ;
        const dot = nx * fwdX + nz * fwdZ;
        if (d > 1.35 && dot < -0.1) continue;

        p.status = 'dead';
        p.deadTimer = 0;
        p.fallProgress = 0;
        const launch = 7.4;
        p.velX = (d > 0.05 ? nx : fwdX) * launch;
        p.velZ = (d > 0.05 ? nz : fwdZ) * launch;
        p.velY = 2.8;
        const curFloor = sampleTerrain(p.x, p.z).height;
        p.posY = curFloor + 0.16;
        p.yaw = Math.atan2(p.velX, p.velZ);
        p.fallAngleTarget = Math.PI * 0.49;
        p.rollAngleTarget = (i % 2 === 0 ? 1 : -1) * 0.28;
        hits.push({
          x: p.x,
          z: p.z,
          gender: p.gender,
          impactSpeed: 10,
        });
      }
      return hits;
    },
    setNightFactor: (nightFactor: number) => {
      curNightFactor = nightFactor;
      headlightMat.emissiveIntensity = 0.8 + nightFactor * 2.4;
    },
    dispose: () => {
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material?.dispose();
        }
      });
    },
  };
}
