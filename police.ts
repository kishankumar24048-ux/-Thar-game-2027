import * as THREE from 'three';
import { sampleTerrain } from './terrain';
import { TrafficCollider } from './traffic';
import { HouseCollider } from './village';

export type PoliceEvent = 'evaded' | null;

export interface PoliceStatus {
  wantedLevel: number; // 0..3
  nearestDistM: number | null;
  escapeProgress: number; // 0..1
  event: PoliceEvent;
  shotsFired: number;
  hitDamage: number;
}

interface PoliceOfficer {
  group: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  muzzleFlash: THREE.Mesh;
  tracer: THREE.Mesh;
  active: boolean;
  x: number;
  z: number;
  yaw: number;
  sideSign: 1 | -1;
  walkPhase: number;
  fireCooldown: number;
  flashTimer: number;
  staggerTimer: number;
}

interface PoliceUnit {
  group: THREE.Group;
  wheels: THREE.Group[];
  seatedOfficers: THREE.Group;
  officers: [PoliceOfficer, PoliceOfficer];
  officersOut: boolean;
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  speed: number;
  wheelSpin: number;
  patrolIdx: number;
  collider: TrafficCollider;
}

const PATROL_ROUTES: Array<Array<{ x: number; z: number }>> = [
  [
    { x: 52, z: 4.5 },
    { x: 165, z: 4.5 },
    { x: 165, z: -4.5 },
    { x: -165, z: -4.5 },
    { x: -165, z: 4.5 },
  ],
  [
    { x: 4.5, z: -85 },
    { x: 4.5, z: 95 },
    { x: -4.5, z: 95 },
    { x: -4.5, z: -85 },
  ],
  [
    { x: 196, z: 68 },
    { x: 120, z: 162 },
    { x: -120, z: 155 },
    { x: -188, z: -40 },
    { x: 40, z: -175 },
    { x: 196, z: -45 },
  ],
];

function createPoliceDoorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 160);

  // Diagonal Navy + Crimson + Gold Interceptor Stripes
  ctx.fillStyle = '#172554';
  ctx.fillRect(0, 88, 512, 72);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 74, 512, 14);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 68, 512, 6);

  // Gold Badge Crest
  ctx.beginPath();
  ctx.arc(84, 80, 38, 0, Math.PI * 2);
  ctx.fillStyle = '#1e3a8a';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#fbbf24';
  ctx.stroke();
  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('112', 84, 87);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 46px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('POLICE', 142, 54);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('INTERCEPTOR PATROL', 144, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPolicePlateTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(4, 4, 34, 56);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('POL', 21, 38);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 60);
  ctx.fillStyle = '#09090b';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('POLICE 112', 148, 42);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPoliceOfficerMesh(): PoliceOfficer {
  const group = new THREE.Group();
  group.visible = false;

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xb07244, roughness: 0.72 });
  const khakiMat = new THREE.MeshStandardMaterial({ color: 0xa68b5b, roughness: 0.84 });
  const khakiDarkMat = new THREE.MeshStandardMaterial({ color: 0x8a7046, roughness: 0.86 });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x2b1b12, roughness: 0.55, metalness: 0.2 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.55 });
  const redBandMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.6 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.85 });
  const gunMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.35, metalness: 0.82 });
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.95 });
  const tracerMat = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.85 });

  // Ground shadow
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.4, 12),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);

  const makeLeg = (xOff: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xOff, 0.84, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.068, 0.42, 8), khakiDarkMat);
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.38, 8), khakiDarkMat);
    shin.position.y = -0.58;
    shin.castShadow = true;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.1, 0.23), bootMat);
    boot.position.set(0, -0.79, 0.04);
    boot.castShadow = true;
    legPivot.add(thigh, shin, boot);
    group.add(legPivot);
    return legPivot;
  };
  const legL = makeLeg(0.11);
  const legR = makeLeg(-0.11);

  // Khaki Police Uniform Torso + Cross-Belt + Brass Buckle
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.52, 0.22), khakiMat);
  torso.position.set(0, 1.14, 0);
  torso.castShadow = true;
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.06, 0.24), beltMat);
  belt.position.set(0, 0.92, 0);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.03), goldMat);
  buckle.position.set(0, 0.92, 0.125);
  const crossStrap = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.54, 0.245), beltMat);
  crossStrap.position.set(0, 1.16, 0);
  crossStrap.rotation.z = 0.58;

  // Shoulder Epaulettes + Head + Khaki Peaked Police Cap
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.126, 12, 10), skinMat);
  head.position.set(0, 1.54, 0);
  head.castShadow = true;
  const shades = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.034, 0.025), gunMat);
  shades.position.set(0, 1.56, 0.115);
  const mustache = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.016, 0.02), gunMat);
  mustache.position.set(0, 1.505, 0.118);

  const capCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.125, 0.08, 12), khakiMat);
  capCrown.position.set(0, 1.65, 0);
  const capBand = new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.128, 0.03, 12), redBandMat);
  capBand.position.set(0, 1.615, 0);
  const capPeak = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.018, 0.12), bootMat);
  capPeak.position.set(0, 1.605, 0.12);
  const capBadge = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), goldMat);
  capBadge.position.set(0, 1.65, 0.135);

  group.add(torso, belt, buckle, crossStrap, head, shades, mustache, capCrown, capBand, capPeak, capBadge);

  const makeArm = (xOff: number) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(xOff, 1.35, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.05, 0.27, 8), khakiMat);
    sleeve.position.y = -0.135;
    sleeve.castShadow = true;
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.04, 0.23, 8), skinMat);
    forearm.position.y = -0.35;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), skinMat);
    hand.position.y = -0.47;
    armPivot.add(sleeve, forearm, hand);
    group.add(armPivot);
    return armPivot;
  };
  const armL = makeArm(0.255);
  const armR = makeArm(-0.255);

  // Pistol / Carbine attached to Right Arm aiming forward when raised (-1.55 rad around X)
  const gunBody = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.24, 0.075), gunMat);
  gunBody.position.set(0, -0.56, 0.04);
  const gunGrip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.075, 0.11), gunMat);
  gunGrip.position.set(0, -0.48, -0.02);
  armR.add(gunBody, gunGrip);

  const muzzleFlash = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), flashMat);
  muzzleFlash.position.set(0, -0.71, 0.04);
  muzzleFlash.visible = false;
  armR.add(muzzleFlash);

  // Golden Tracer Streak
  const tracerGeo = new THREE.CylinderGeometry(0.018, 0.018, 1.0, 6);
  tracerGeo.rotateX(Math.PI / 2);
  tracerGeo.translate(0, 0, 0.5);
  const tracer = new THREE.Mesh(tracerGeo, tracerMat);
  tracer.visible = false;
  group.add(tracer);

  return {
    group,
    legL,
    legR,
    armL,
    armR,
    muzzleFlash,
    tracer,
    active: false,
    x: 0,
    z: 0,
    yaw: 0,
    sideSign: 1,
    walkPhase: 0,
    fireCooldown: 0.4,
    flashTimer: 0,
    staggerTimer: 0,
  };
}

function createPoliceSuvMesh(
  redBarMat: THREE.MeshStandardMaterial,
  blueBarMat: THREE.MeshStandardMaterial,
  whiteBarMat: THREE.MeshStandardMaterial,
  headlightMat: THREE.MeshStandardMaterial,
  doorTex: THREE.CanvasTexture,
  plateTex: THREE.CanvasTexture
): { group: THREE.Group; wheels: THREE.Group[]; seatedOfficers: THREE.Group } {
  const g = new THREE.Group();
  const wheels: THREE.Group[] = [];

  const whitePaintMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.2,
    metalness: 0.35,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const navyPaintMat = new THREE.MeshPhysicalMaterial({
    color: 0x172554,
    roughness: 0.22,
    metalness: 0.4,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
  });
  const doorLiveryMat = new THREE.MeshPhysicalMaterial({
    map: doorTex,
    roughness: 0.25,
    metalness: 0.25,
    clearcoat: 0.85,
  });
  const claddingMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.72, metalness: 0.12 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.35, metalness: 0.85 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe4e4e7, roughness: 0.14, metalness: 0.95 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e293b,
    roughness: 0.05,
    metalness: 0.12,
    transparent: true,
    opacity: 0.42,
    clearcoat: 1.0,
    depthWrite: false,
  });
  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.95,
  });
  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 1.1,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x17171a, roughness: 0.84, metalness: 0.06 });
  const alloyMat = new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.24, metalness: 0.9 });
  const redCaliperMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3, metalness: 0.45 });
  const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.35 });

  // 1. Ladder Frame & Sculpted Interceptor SUV Body Shell
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.16, 4.18), steelMat);
  chassis.position.set(0, 0.24, 0);
  g.add(chassis);

  // Sculpted Hood + Power Bulge
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.48, 1.38), whitePaintMat);
  hood.position.set(0, 0.64, 1.44);
  hood.castShadow = true;
  const hoodSlope = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.12, 1.28), whitePaintMat);
  hoodSlope.position.set(0, 0.90, 1.42);
  hoodSlope.rotation.x = 0.08;
  const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.03, 1.12), navyPaintMat);
  hoodStripe.position.set(0, 0.97, 1.42);
  hoodStripe.rotation.x = 0.08;
  g.add(hood, hoodSlope, hoodStripe);

  // Lower Tub + Door Livery Decals (POLICE DIAL 112)
  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.64, 2.95), whitePaintMat);
  mainBody.position.set(0, 0.68, -0.66);
  mainBody.castShadow = true;
  g.add(mainBody);

  for (const s of [-1, 1]) {
    const doorDecal = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.54, 1.72), doorLiveryMat);
    doorDecal.position.set(s * 0.915, 0.69, -0.02);
    const sideStep = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 1.74), steelMat);
    sideStep.position.set(s * 0.98, 0.28, -0.02);
    const sideMirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.06), claddingMat);
    sideMirrorArm.position.set(s * 0.96, 1.04, 0.56);
    const sideMirror = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.12), claddingMat);
    sideMirror.position.set(s * 1.05, 1.08, 0.56);
    g.add(doorDecal, sideStep, sideMirrorArm, sideMirror);
  }

  // Sculpted Flared Wheel-Arch Fenders
  for (const s of [-1, 1]) {
    for (const wz of [1.44, -1.42]) {
      const topArch = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.72), claddingMat);
      topArch.position.set(s * 0.94, 0.76, wz);
      const frontLip = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.07, 0.34), claddingMat);
      frontLip.position.set(s * 0.94, 0.63, wz + 0.45);
      frontLip.rotation.x = 0.75;
      const rearLip = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.07, 0.34), claddingMat);
      rearLip.position.set(s * 0.94, 0.63, wz - 0.45);
      rearLip.rotation.x = -0.75;
      g.add(topArch, frontLip, rearLip);
    }
  }

  // 2. Detailed Front Grille, Recessed Headlamps, Bull-Bar & Plates
  const grilleFrame = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.36, 0.08), claddingMat);
  grilleFrame.position.set(0, 0.68, 2.13);
  g.add(grilleFrame);
  for (let i = -2; i <= 2; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.09), chromeMat);
    slat.position.set(i * 0.18, 0.68, 2.14);
    g.add(slat);
  }

  for (const s of [-1, 1]) {
    const hlBox = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.08), claddingMat);
    hlBox.position.set(s * 0.72, 0.69, 2.12);
    const hlLens = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.04), headlightMat);
    hlLens.position.set(s * 0.72, 0.71, 2.155);
    const ind = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.036, 0.04), amberMat);
    ind.position.set(s * 0.72, 0.62, 2.155);

    const tlOuter = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.46, 0.08), claddingMat);
    tlOuter.position.set(s * 0.78, 0.82, -2.14);
    const tlLens = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.40, 0.04), brakeMat);
    tlLens.position.set(s * 0.78, 0.82, -2.17);
    g.add(hlBox, hlLens, ind, tlOuter, tlLens);
  }

  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.24, 0.26), claddingMat);
  frontBumper.position.set(0, 0.38, 2.14);
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.24, 0.24), claddingMat);
  rearBumper.position.set(0, 0.38, -2.14);
  const bullBar = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.48, 0.44, 2.24),
        new THREE.Vector3(-0.38, 0.80, 2.28),
        new THREE.Vector3(0.38, 0.80, 2.28),
        new THREE.Vector3(0.48, 0.44, 2.24),
      ]),
      18,
      0.032,
      8,
      false
    ),
    steelMat
  );
  const skidF = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.06, 0.28), chromeMat);
  skidF.position.set(0, 0.24, 2.10);
  skidF.rotation.x = -0.32;
  const plateF = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.025), plateMat);
  plateF.position.set(0, 0.39, 2.275);
  const plateR = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.025), plateMat);
  plateR.position.set(0, 0.39, -2.265);
  plateR.rotation.y = Math.PI;
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.24, 12), chromeMat);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(0.58, 0.24, -2.16);
  g.add(frontBumper, rearBumper, bullBar, skidF, plateF, plateR, exhaust);

  // 3. Cabin Pillars, Clearcoat Tinted Glass, Roof Rails & Multi-Pod Police Lightbar
  const cabinRoof = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.11, 2.52), whitePaintMat);
  cabinRoof.position.set(0, 1.62, -0.58);
  cabinRoof.castShadow = true;
  const rearSpoiler = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.06, 0.24), navyPaintMat);
  rearSpoiler.position.set(0, 1.64, -1.86);
  g.add(cabinRoof, rearSpoiler);

  for (const s of [-1, 1]) {
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.68, 0.10), whitePaintMat);
    aPillar.position.set(s * 0.78, 1.29, 0.64);
    aPillar.rotation.x = -0.44;
    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.62, 0.14), claddingMat);
    bPillar.position.set(s * 0.80, 1.29, -0.22);
    const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.64, 0.28), whitePaintMat);
    cPillar.position.set(s * 0.79, 1.29, -1.68);
    const roofRail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.05, 2.1), steelMat);
    roofRail.position.set(s * 0.72, 1.69, -0.66);
    g.add(aPillar, bPillar, cPillar, roofRail);
  }

  // Windshield & Side Glass
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.64, 0.028), glassMat);
  windshield.position.set(0, 1.28, 0.64);
  windshield.rotation.x = -0.44;
  const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.50, 2.08), glassMat);
  sideGlass.position.set(0, 1.28, -0.58);
  g.add(windshield, sideGlass);

  // Aerodynamic 5-Pod LED Emergency Roof Lightbar
  const barMount = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.055, 0.30), steelMat);
  barMount.position.set(0, 1.69, -0.10);
  const redPodL = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.11, 0.26), redBarMat);
  redPodL.position.set(-0.46, 1.745, -0.10);
  const centerPod = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.26), whiteBarMat);
  centerPod.position.set(0, 1.745, -0.10);
  const bluePodR = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.11, 0.26), blueBarMat);
  bluePodR.position.set(0.46, 1.745, -0.10);
  g.add(barMount, redPodL, centerPod, bluePodR);

  // 4. Visible Seated Khaki Police Officers Inside Front Cab
  const seatedOfficers = new THREE.Group();
  const oKhaki = new THREE.MeshStandardMaterial({ color: 0xa68b5b, roughness: 0.85 });
  const oSkin = new THREE.MeshStandardMaterial({ color: 0xb07244, roughness: 0.75 });
  const oRed = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.6 });
  for (const ox of [-0.36, 0.36]) {
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.40, 0.20), oKhaki);
    torso.position.set(ox, 1.02, 0.02);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), oSkin);
    head.position.set(ox, 1.32, 0.04);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.115, 0.075, 10), oKhaki);
    cap.position.set(ox, 1.42, 0.04);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.118, 0.025, 10), oRed);
    band.position.set(ox, 1.388, 0.04);
    seatedOfficers.add(torso, head, cap, band);
  }
  g.add(seatedOfficers);

  // 5. Realistic Deep-Dish 5-Spoke Alloy Wheels + Disc Brakes + Red Calipers
  const tireGeo = new THREE.CylinderGeometry(0.40, 0.40, 0.27, 20);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.28, 16);
  rimGeo.rotateZ(Math.PI / 2);
  const rotorGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.03, 14);
  rotorGeo.rotateZ(Math.PI / 2);

  const wheelCoords: Array<[number, number]> = [
    [0.92, 1.44],
    [-0.92, 1.44],
    [0.92, -1.42],
    [-0.92, -1.42],
  ];
  for (const [wx, wz] of wheelCoords) {
    const wg = new THREE.Group();
    wg.position.set(wx, 0.40, wz);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, alloyMat);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.30, 10), chromeMat);
    hub.rotateZ(Math.PI / 2);
    const rotor = new THREE.Mesh(rotorGeo, chromeMat);
    const cal = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.09), redCaliperMat);
    cal.position.set(0, 0.08, -0.07);
    wg.add(tire, rim, hub, rotor, cal);
    for (let sp = 0; sp < 5; sp++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.045, 0.18), chromeMat);
      spoke.rotation.x = (sp / 5) * Math.PI * 2;
      wg.add(spoke);
    }
    g.add(wg);
    wheels.push(wg);
  }

  // Ground Contact Shadow under SUV
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.5, 4.9),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.03;
  g.add(shadowPlane);

  return { group: g, wheels, seatedOfficers };
}

export interface PoliceSystemRig {
  group: THREE.Group;
  colliders: TrafficCollider[];
  addCrime: (stars: number, playerX: number, playerZ: number) => void;
  clearWanted: () => void;
  getWantedLevel: () => number;
  getBlips: () => Array<{ x: number; z: number; yaw: number }>;
  punchOfficersNear: (attackerX: number, attackerZ: number, attackerYaw: number, range?: number) => boolean;
  update: (
    dt: number,
    elapsed: number,
    playerX: number,
    playerZ: number,
    playerSpeedKmh: number,
    houseColliders: HouseCollider[],
    playerIsOnFoot?: boolean,
    playerIsDead?: boolean
  ) => PoliceStatus;
  dispose: () => void;
}

export function createPoliceSystem(): PoliceSystemRig {
  const group = new THREE.Group();
  const doorTex = createPoliceDoorTexture();
  const plateTex = createPolicePlateTexture();

  const redBarMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 0.3,
    roughness: 0.16,
  });
  const blueBarMat = new THREE.MeshStandardMaterial({
    color: 0x3b82f6,
    emissive: 0x3b82f6,
    emissiveIntensity: 0.3,
    roughness: 0.16,
  });
  const whiteBarMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xffffff,
    emissiveIntensity: 0.35,
    roughness: 0.18,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfef3c7,
    emissiveIntensity: 1.6,
  });

  const units: PoliceUnit[] = [];
  const colliders: TrafficCollider[] = [];

  for (let i = 0; i < 3; i++) {
    const { group: meshGroup, wheels, seatedOfficers } = createPoliceSuvMesh(
      redBarMat,
      blueBarMat,
      whiteBarMat,
      headlightMat,
      doorTex,
      plateTex
    );
    const startPt = PATROL_ROUTES[i][0];
    const h = sampleTerrain(startPt.x, startPt.z).height;
    meshGroup.position.set(startPt.x, h, startPt.z);
    group.add(meshGroup);

    const offL = createPoliceOfficerMesh();
    offL.sideSign = 1;
    const offR = createPoliceOfficerMesh();
    offR.sideSign = -1;
    group.add(offL.group, offR.group);

    const collider: TrafficCollider = {
      x: startPt.x,
      z: startPt.z,
      radius: 2.0,
      vx: 0,
      vz: 0,
      yaw: 0,
    };
    colliders.push(collider);

    units.push({
      group: meshGroup,
      wheels,
      seatedOfficers,
      officers: [offL, offR],
      officersOut: false,
      x: startPt.x,
      z: startPt.z,
      vx: 0,
      vz: 0,
      yaw: 0,
      speed: 11,
      wheelSpin: 0,
      patrolIdx: 1,
      collider,
    });
  }

  let wantedLevel = 0;
  let escapeTimer = 0;
  let crimeCooldown = 0;

  const recallOfficers = (u: PoliceUnit) => {
    u.officersOut = false;
    u.seatedOfficers.visible = true;
    for (let o = 0; o < 2; o++) {
      const off = u.officers[o];
      off.active = false;
      off.group.visible = false;
      off.muzzleFlash.visible = false;
      off.tracer.visible = false;
      off.staggerTimer = 0;
    }
  };

  const deployOfficers = (u: PoliceUnit, playerX: number, playerZ: number) => {
    if (u.officersOut) return;
    u.officersOut = true;
    u.seatedOfficers.visible = false;
    const rightX = Math.cos(u.yaw);
    const rightZ = -Math.sin(u.yaw);
    const fwdX = Math.sin(u.yaw);
    const fwdZ = Math.cos(u.yaw);

    for (let o = 0; o < 2; o++) {
      const off = u.officers[o];
      const lat = off.sideSign * 1.55;
      off.x = u.x + rightX * lat + fwdX * 0.2;
      off.z = u.z + rightZ * lat + fwdZ * 0.2;
      off.yaw = Math.atan2(playerX - off.x, playerZ - off.z);
      off.active = true;
      off.fireCooldown = 0.45 + o * 0.34;
      off.flashTimer = 0;
      off.staggerTimer = 0;
      off.walkPhase = 0;
      off.group.position.set(off.x, sampleTerrain(off.x, off.z).height, off.z);
      off.group.rotation.set(0, off.yaw, 0);
      off.group.visible = true;
    }
  };

  const repositionNearestUnits = (playerX: number, playerZ: number) => {
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (u.officersOut) continue;
      const dist = Math.hypot(u.x - playerX, u.z - playerZ);
      if (dist > 110 && i < 2) {
        const ang = (i === 0 ? 0.35 : -2.1) + Math.atan2(playerZ, playerX);
        const spawnR = 62 + i * 16;
        const nx = THREE.MathUtils.clamp(playerX + Math.cos(ang) * spawnR, -340, 340);
        const nz = THREE.MathUtils.clamp(playerZ + Math.sin(ang) * spawnR, -340, 340);
        u.x = nx;
        u.z = nz;
        u.yaw = Math.atan2(playerX - nx, playerZ - nz);
        u.speed = 20;
      }
    }
  };

  return {
    group,
    colliders,
    addCrime: (stars: number, playerX: number, playerZ: number) => {
      if (crimeCooldown > 0 && stars < 2) return;
      const prev = wantedLevel;
      wantedLevel = Math.min(3, Math.max(1, wantedLevel + stars));
      escapeTimer = 0;
      crimeCooldown = 1.2;
      if (prev === 0 || wantedLevel > prev) {
        repositionNearestUnits(playerX, playerZ);
      }
    },
    clearWanted: () => {
      wantedLevel = 0;
      escapeTimer = 0;
      for (let i = 0; i < units.length; i++) {
        recallOfficers(units[i]);
      }
    },
    getWantedLevel: () => wantedLevel,
    getBlips: () => units.map((u) => ({ x: u.x, z: u.z, yaw: u.yaw })),
    punchOfficersNear: (attackerX, attackerZ, attackerYaw, range = 2.65) => {
      let knockedAny = false;
      const fwdX = Math.sin(attackerYaw);
      const fwdZ = Math.cos(attackerYaw);
      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        for (let o = 0; o < 2; o++) {
          const off = u.officers[o];
          if (!off.active || off.staggerTimer > 0) continue;
          const dx = off.x - attackerX;
          const dz = off.z - attackerZ;
          const d = Math.hypot(dx, dz);
          if (d > range) continue;
          const dot = d > 0.01 ? (dx / d) * fwdX + (dz / d) * fwdZ : 1;
          if (d > 1.3 && dot < -0.1) continue;
          off.staggerTimer = 5.0;
          off.muzzleFlash.visible = false;
          off.tracer.visible = false;
          off.x += fwdX * 1.4;
          off.z += fwdZ * 1.4;
          knockedAny = true;
        }
      }
      if (knockedAny) {
        wantedLevel = 3;
        escapeTimer = 0;
      }
      return knockedAny;
    },
    update: (
      dt,
      elapsed,
      playerX,
      playerZ,
      playerSpeedKmh,
      houseColliders,
      playerIsOnFoot = false,
      playerIsDead = false
    ) => {
      if (crimeCooldown > 0) crimeCooldown = Math.max(0, crimeCooldown - dt);

      // Fast urgent Police LED strobe lightbar flashing!
      if (wantedLevel > 0) {
        const flashStep = Math.floor(elapsed * 22) % 4;
        redBarMat.emissiveIntensity = flashStep === 0 || flashStep === 1 ? 4.2 : 0.25;
        blueBarMat.emissiveIntensity = flashStep === 2 || flashStep === 3 ? 4.2 : 0.25;
        whiteBarMat.emissiveIntensity = flashStep % 2 === 0 ? 3.4 : 0.35;
      } else {
        redBarMat.emissiveIntensity = 0.28;
        blueBarMat.emissiveIntensity = 0.28;
        whiteBarMat.emissiveIntensity = 0.35;
      }

      let nearestDist = 9999;
      let shotsFired = 0;
      let hitDamage = 0;

      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        const dToPlayer = Math.hypot(u.x - playerX, u.z - playerZ);
        if (dToPlayer < nearestDist) nearestDist = dToPlayer;

        // Deploy Armed Police Officers when Police Car catches up to the player!
        if (wantedLevel > 0 && !playerIsDead) {
          const triggerDist = playerIsOnFoot ? 17.5 : 14.5;
          const speedReady = playerIsOnFoot || playerSpeedKmh < 24;
          if (!u.officersOut && dToPlayer < triggerDist && speedReady) {
            deployOfficers(u, playerX, playerZ);
          } else if (u.officersOut && dToPlayer > 32) {
            recallOfficers(u);
          }
        } else if (wantedLevel === 0 && u.officersOut) {
          recallOfficers(u);
        }

        if (u.officersOut) {
          // Police SUV brakes cleanly while officers are outside engaging player
          u.speed = THREE.MathUtils.damp(u.speed, 0, 7.5, dt);
          u.vx = Math.sin(u.yaw) * u.speed;
          u.vz = Math.cos(u.yaw) * u.speed;
          u.x += u.vx * dt;
          u.z += u.vz * dt;
        } else {
          let targetX: number;
          let targetZ: number;
          let desiredSpeed: number;

          if (wantedLevel > 0 && !playerIsDead) {
            const flankAngle = (i - 1) * 0.45;
            const dxP = playerX - u.x;
            const dzP = playerZ - u.z;
            const dP = Math.hypot(dxP, dzP) || 1;
            const flankDist = Math.min(7, dP * 0.25);
            targetX = playerX + (-dzP / dP) * Math.sin(flankAngle) * flankDist;
            targetZ = playerZ + (dxP / dP) * Math.sin(flankAngle) * flankDist;
            desiredSpeed = dP < 9 ? 5.5 : 21 + wantedLevel * 3.8;
          } else {
            const route = PATROL_ROUTES[i];
            const wp = route[u.patrolIdx % route.length];
            targetX = wp.x;
            targetZ = wp.z;
            if (Math.hypot(targetX - u.x, targetZ - u.z) < 7) {
              u.patrolIdx = (u.patrolIdx + 1) % route.length;
            }
            desiredSpeed = 10.5;
          }

          const dx = targetX - u.x;
          const dz = targetZ - u.z;
          let targetYaw = Math.atan2(dx, dz);

          for (let h = 0; h < houseColliders.length; h++) {
            const hc = houseColliders[h];
            const hx = u.x - hc.x;
            const hz = u.z - hc.z;
            const hd = Math.hypot(hx, hz);
            const avoidR = hc.radius + 4.0;
            if (hd < avoidR && hd > 0.01) {
              targetYaw = Math.atan2(hx, hz);
              break;
            }
          }

          let diff = targetYaw - u.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;

          const maxTurn = (wantedLevel > 0 ? 3.4 : 2.1) * dt;
          u.yaw += THREE.MathUtils.clamp(diff, -maxTurn, maxTurn);
          u.speed = THREE.MathUtils.damp(u.speed, desiredSpeed, 4.8, dt);

          u.vx = Math.sin(u.yaw) * u.speed;
          u.vz = Math.cos(u.yaw) * u.speed;
          u.x += u.vx * dt;
          u.z += u.vz * dt;
        }

        // Building separation
        for (let h = 0; h < houseColliders.length; h++) {
          const hc = houseColliders[h];
          const hx = u.x - hc.x;
          const hz = u.z - hc.z;
          const hd = Math.hypot(hx, hz);
          const minD = hc.radius + 2.05;
          if (hd < minD && hd > 0.001) {
            u.x = hc.x + (hx / hd) * minD;
            u.z = hc.z + (hz / hd) * minD;
          }
        }

        const rCenter = Math.hypot(u.x, u.z);
        if (rCenter > 360) {
          u.x = (u.x / rCenter) * 360;
          u.z = (u.z / rCenter) * 360;
        }

        const th = sampleTerrain(u.x, u.z).height;
        u.group.position.set(u.x, th, u.z);
        u.group.rotation.set(0, u.yaw, 0);

        u.wheelSpin += (u.speed / 0.4) * dt;
        for (let w = 0; w < u.wheels.length; w++) {
          u.wheels[w].rotation.x = u.wheelSpin;
        }

        u.collider.x = u.x;
        u.collider.z = u.z;
        u.collider.vx = u.vx;
        u.collider.vz = u.vz;
        u.collider.yaw = u.yaw;

        // Update Disembarked Armed Police Officers!
        if (u.officersOut) {
          for (let o = 0; o < 2; o++) {
            const off = u.officers[o];
            if (!off.active) continue;

            if (off.flashTimer > 0) {
              off.flashTimer = Math.max(0, off.flashTimer - dt);
              if (off.flashTimer === 0) {
                off.muzzleFlash.visible = false;
                off.tracer.visible = false;
              }
            }

            if (off.staggerTimer > 0) {
              off.staggerTimer = Math.max(0, off.staggerTimer - dt);
              off.group.position.set(off.x, sampleTerrain(off.x, off.z).height + 0.14, off.z);
              off.group.rotation.set(-Math.PI * 0.46, off.yaw, 0.2, 'YXZ');
              continue;
            }

            const odx = playerX - off.x;
            const odz = playerZ - off.z;
            const distO = Math.hypot(odx, odz) || 0.01;
            const targetYaw = Math.atan2(odx, odz);
            let yDiff = targetYaw - off.yaw;
            while (yDiff > Math.PI) yDiff -= Math.PI * 2;
            while (yDiff < -Math.PI) yDiff += Math.PI * 2;
            off.yaw += yDiff * Math.min(1, dt * 10);

            // Walk closer if > 6.5m away (unless player is already dead)
            const idealRange = o === 0 ? 5.2 : 7.4;
            let moving = false;
            if (!playerIsDead && distO > idealRange) {
              const walkSpd = 4.6;
              off.x += (odx / distO) * walkSpd * dt;
              off.z += (odz / distO) * walkSpd * dt;
              off.walkPhase += dt * 10.5;
              moving = true;
            }

            // Keep officers separated from SUV body
            const suvx = off.x - u.x;
            const suvz = off.z - u.z;
            const suvD = Math.hypot(suvx, suvz);
            if (suvD < 2.25 && suvD > 0.01) {
              off.x = u.x + (suvx / suvD) * 2.25;
              off.z = u.z + (suvz / suvD) * 2.25;
            }

            const oGround = sampleTerrain(off.x, off.z).height;
            off.group.position.set(off.x, oGround, off.z);
            off.group.rotation.set(0, off.yaw, 0, 'YXZ');

            const swing = moving ? Math.sin(off.walkPhase) * 0.55 : 0;
            off.legL.rotation.set(swing, 0, 0);
            off.legR.rotation.set(-swing, 0, 0);
            // Aim gun arm straight at player!
            off.armR.rotation.set(-1.55, 0, 0);
            off.armL.rotation.set(-1.15, -0.35, 0);

            // Fire Shot at Player when in range (< 24m)
            if (!playerIsDead && distO < 24) {
              off.fireCooldown -= dt;
              if (off.fireCooldown <= 0) {
                off.fireCooldown = 0.62 + Math.random() * 0.25;
                off.flashTimer = 0.09;
                off.muzzleFlash.visible = true;
                off.tracer.visible = true;
                off.tracer.position.set(-0.24, 1.32, 0.72);
                off.tracer.scale.set(1, 1, Math.max(2, distO - 0.7));
                shotsFired++;
                if (distO < 20) {
                  hitDamage += playerIsOnFoot ? 26 : 20;
                }
              }
            }
          }
        }
      }

      let event: PoliceEvent = null;
      if (wantedLevel > 0 && !playerIsDead) {
        if (nearestDist > 115) {
          escapeTimer += dt;
          if (escapeTimer >= 10) {
            wantedLevel = 0;
            escapeTimer = 0;
            event = 'evaded';
            for (let i = 0; i < units.length; i++) recallOfficers(units[i]);
          }
        } else {
          escapeTimer = Math.max(0, escapeTimer - dt * 1.4);
        }
      }

      return {
        wantedLevel,
        nearestDistM: wantedLevel > 0 ? Math.round(nearestDist) : null,
        escapeProgress: wantedLevel > 0 ? Math.min(1, escapeTimer / 10) : 0,
        event,
        shotsFired,
        hitDamage,
      };
    },
    dispose: () => {
      doorTex.dispose();
      plateTex.dispose();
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
