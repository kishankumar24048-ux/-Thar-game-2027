import * as THREE from 'three';
import { ProceduralTextures } from './textures';

export interface WheelAssembly {
  index: number;
  isFront: boolean;
  side: 1 | -1; // +1 = left (+X), -1 = right (-X)
  anchorLocal: THREE.Vector3;
  steerPivot: THREE.Group;
  spinGroup: THREE.Group;
  controlArm: THREE.Mesh;
  shockBody: THREE.Mesh;
  shockSpring: THREE.Mesh;
  tireMat: THREE.MeshStandardMaterial;
  sidewallMat: THREE.MeshStandardMaterial;
}

export interface TharVehicleRig {
  root: THREE.Group;
  chassisGroup: THREE.Group;
  wheelsGroup: THREE.Group;
  steeringWheelGroup: THREE.Group;
  wheels: [WheelAssembly, WheelAssembly, WheelAssembly, WheelAssembly];
  headlightLeft: THREE.SpotLight;
  headlightRight: THREE.SpotLight;
  lightbarSpot: THREE.SpotLight;
  headlightCones: THREE.Mesh[];
  headlightHaloMat: THREE.MeshStandardMaterial;
  taillightMat: THREE.MeshStandardMaterial;
  contactShadow: THREE.Mesh;
  setBodyColor: (hex: string) => void;
  setHeadlights: (on: boolean, nightFactor: number) => void;
  setBraking: (braking: boolean) => void;
  setMudCoating: (amount: number) => void;
  setDriverHeadVisible: (visible: boolean) => void;
  setDriverSeated: (seated: boolean) => void;
  setPassengerVisible: (visible: boolean, vestHex?: number) => void;
  updateSuspensionVisuals: (
    wheelOffsetsY: [number, number, number, number],
    wheelSpins: [number, number, number, number],
    steerAngle: number,
    steerWheelInput?: number
  ) => void;
}

export const WHEEL_RADIUS = 0.42;
export const WHEEL_WIDTH = 0.28;
export const TRACK_HALF_WIDTH = 0.84;
export const FRONT_AXLE_Z = 1.32;
export const REAR_AXLE_Z = -1.32;

function createIndianNumberPlateTexture(plateText: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(4, 4, 28, 56);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('IND', 18, 42);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 60);
  ctx.fillStyle = '#09090b';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText(plateText, 142, 43);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTharBadgeTexture(label: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#9ca3af';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, 250, 58);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 34);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTharModel(
  textures: ProceduralTextures,
  initialColorHex: string,
  isSoftwareGl: boolean
): TharVehicleRig {
  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  const wheelsGroup = new THREE.Group();
  root.add(chassisGroup);
  root.add(wheelsGroup);

  // Classic Crisp Automotive Materials (highlights every crease, hinge, louver & grille slot)
  const bodyPaintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(initialColorHex),
    metalness: 0.42,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.35,
  });

  const lowerMudTargetColor = new THREE.Color(0x3a2617);
  const baseTrimColor = new THREE.Color(0x16171a);
  const trimMat = new THREE.MeshStandardMaterial({
    color: baseTrimColor.clone(),
    roughness: 0.72,
    metalness: 0.14,
  });

  const claddingMat = new THREE.MeshStandardMaterial({
    color: 0x191b20,
    roughness: 0.74,
    metalness: 0.1,
  });

  const roofMat = new THREE.MeshPhysicalMaterial({
    color: 0x131418,
    roughness: 0.45,
    metalness: 0.16,
    clearcoat: 0.35,
    clearcoatRoughness: 0.3,
  });

  const dashMat = new THREE.MeshStandardMaterial({
    color: 0x141417,
    roughness: 0.78,
    metalness: 0.06,
  });

  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x221e1d,
    roughness: 0.8,
    metalness: 0.05,
  });

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x23252b,
    roughness: 0.38,
    metalness: 0.82,
  });

  const silverSkidMat = new THREE.MeshStandardMaterial({
    color: 0xc2c7d1,
    roughness: 0.25,
    metalness: 0.9,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e293b,
    roughness: 0.04,
    metalness: 0.1,
    transparent: true,
    opacity: isSoftwareGl ? 0.32 : 0.36,
    depthWrite: false,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    ior: 1.52,
  });

  const darkFritMat = new THREE.MeshStandardMaterial({
    color: 0x090a0d,
    roughness: 0.35,
    metalness: 0.2,
  });

  const grilleBackingMat = new THREE.MeshStandardMaterial({
    color: 0x060709,
    roughness: 0.7,
    metalness: 0.35,
    bumpMap: textures.grilleBump,
    bumpScale: 0.028,
  });

  const redShackleMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.3,
    metalness: 0.52,
  });

  const headlightHaloMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfef3c7,
    emissiveIntensity: 1.65,
    roughness: 0.14,
  });

  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.95,
    roughness: 0.18,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.6,
    roughness: 0.18,
  });

  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0x2c2e35,
    roughness: 0.24,
    metalness: 0.92,
  });

  const machinedAlloyMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.14,
    metalness: 0.96,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xf4f4f5,
    roughness: 0.1,
    metalness: 0.98,
  });

  const springMat = new THREE.MeshStandardMaterial({
    color: 0xea580c,
    roughness: 0.32,
    metalness: 0.38,
  });

  const plateMat = new THREE.MeshStandardMaterial({
    map: createIndianNumberPlateTexture('MH 12 TH 4444'),
    roughness: 0.35,
    metalness: 0.2,
  });

  const badgeMat = new THREE.MeshStandardMaterial({
    map: createTharBadgeTexture('THAR 4x4'),
    roughness: 0.3,
    metalness: 0.55,
  });

  const addShadow = <T extends THREE.Object3D>(m: T, cast = true, receive = true): T => {
    m.castShadow = cast;
    m.receiveShadow = receive;
    return m;
  };

  // --- 1. HEAVY LADDER CHASSIS FRAME, AXLES & WHEEL-WELL LINERS ---
  const frame = addShadow(new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.16, 3.74), steelMat));
  frame.position.set(0, 0.08, 0.0);
  chassisGroup.add(frame);

  // Differential pumpkins & solid axle tubes (visible under Thar)
  for (const az of [FRONT_AXLE_Z, REAR_AXLE_Z]) {
    const axleTube = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 1.46, 10), steelMat);
    axleTube.rotation.z = Math.PI / 2;
    axleTube.position.set(0, -0.02, az);
    const diff = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), steelMat);
    diff.position.set(az > 0 ? 0.14 : -0.1, -0.02, az);
    chassisGroup.add(axleTube, diff);
  }

  // Dark inner floor pan & wheel-well liners
  const floorPan = addShadow(new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.08, 2.48), dashMat));
  floorPan.position.set(0, 0.22, -0.54);
  chassisGroup.add(floorPan);

  const firewall = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.56, 0.08), dashMat);
  firewall.position.set(0, 0.48, 0.62);
  chassisGroup.add(firewall);

  const wellLinerGeo = new THREE.CylinderGeometry(0.50, 0.50, 0.34, 18, 1, false, 0, Math.PI);
  wellLinerGeo.rotateZ(Math.PI / 2);
  wellLinerGeo.rotateX(-Math.PI / 2);
  for (const s of [-1, 1]) {
    for (const wz of [FRONT_AXLE_Z, REAR_AXLE_Z]) {
      const liner = new THREE.Mesh(wellLinerGeo, claddingMat);
      liner.position.set(s * 0.70, 0.12, wz);
      chassisGroup.add(liner);
    }
  }

  // --- 2. CLASSIC BOXY THAR TUB: CRISP UPRIGHT QUARTER PANELS, DOORS & TAILGATE ---
  // Rear painted tub body sides + flat muscular character lines
  for (const s of [-1, 1]) {
    // Upper painted body flank behind front fender
    const upperSide = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.52, 1.54), bodyPaintMat));
    upperSide.position.set(s * 0.78, 0.56, -1.03);
    chassisGroup.add(upperSide);

    // Painted front quarter cowl behind hood (holds fender badge & door hinges)
    const frontCowl = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.50, 0.36), bodyPaintMat));
    frontCowl.position.set(s * 0.78, 0.56, 0.66);
    chassisGroup.add(frontCowl);

    // Lower painted door panel between front & rear wheel arches
    const doorPanel = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 1.06), bodyPaintMat));
    doorPanel.position.set(s * 0.78, 0.50, 0.04);
    chassisGroup.add(doorPanel);

    // Crisp horizontal shoulder crease + matte black beltline strip
    const shoulderCrease = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.032, 2.52), claddingMat);
    shoulderCrease.position.set(s * 0.845, 0.74, -0.52);
    chassisGroup.add(shoulderCrease);

    // Lower matte body side cladding between wheels
    const doorCladding = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.13, 1.52), claddingMat);
    doorCladding.position.set(s * 0.842, 0.25, -0.02);
    chassisGroup.add(doorCladding);

    // Signature 'THAR 4x4' Side Emblem Plaque on front cowl
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.08, 0.28), badgeMat);
    badge.position.set(s * 0.848, 0.64, 0.68);
    chassisGroup.add(badge);

    // Crisp Vertical Door Shut Lines (front + rear seams + sill seam)
    for (const sz of [0.56, -0.49]) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.58, 0.018), darkFritMat);
      seam.position.set(s * 0.844, 0.49, sz);
      chassisGroup.add(seam);
    }

    // Iconic Exposed Heavy Thar Door Hinges (2 per door)
    for (const hy of [0.66, 0.40]) {
      const hingeBase = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.052, 0.105), trimMat);
      hingeBase.position.set(s * 0.854, hy, 0.50);
      const hingePin = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.062, 8), silverSkidMat);
      hingePin.position.set(s * 0.868, hy, 0.52);
      chassisGroup.add(hingeBase, hingePin);
    }

    // Iconic Exposed Windshield Folding Hinge Brackets at A-pillar base
    const wsHinge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.075, 0.09), trimMat);
    wsHinge.position.set(s * 0.81, 0.83, 0.61);
    chassisGroup.add(wsHinge);

    // Matte Black Thar Door Handle + Keyhole trim
    const handleHousing = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.072, 0.19), trimMat);
    handleHousing.position.set(s * 0.852, 0.66, -0.34);
    const handlePull = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.036, 0.14), silverSkidMat);
    handlePull.position.set(s * 0.86, 0.66, -0.34);
    chassisGroup.add(handleHousing, handlePull);

    // Rugged Side Foot-Step Bar with Non-Slip Tread
    const stepBar = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.05, 1.54), steelMat));
    stepBar.position.set(s * 0.90, 0.12, -0.02);
    const stepTread = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.015, 1.44), silverSkidMat);
    stepTread.position.set(s * 0.92, 0.15, -0.02);
    chassisGroup.add(stepBar, stepTread);
  }

  // Painted Rear Tailgate Tub + Hinges
  const tailgate = addShadow(new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.62, 0.14), bodyPaintMat));
  tailgate.position.set(0, 0.51, -1.73);
  chassisGroup.add(tailgate);
  for (const hy of [0.68, 0.36]) {
    const tHinge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.04), trimMat);
    tHinge.position.set(0.60, hy, -1.805);
    chassisGroup.add(tHinge);
  }

  // --- 3. CLASSIC LONG MUSCULAR THAR BONNET / HOOD + POWER DOME + LOUVERS + LATCHES ---
  // Main crisp boxy clamshell hood
  const hoodBase = addShadow(new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.44, 1.24), bodyPaintMat));
  hoodBase.position.set(0, 0.56, 1.24);
  chassisGroup.add(hoodBase);

  // Sloped top hood crown with crisp beveled character ridges
  const hoodTop = addShadow(new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.08, 1.20), bodyPaintMat));
  hoodTop.position.set(0, 0.79, 1.22);
  hoodTop.rotation.x = 0.055;
  chassisGroup.add(hoodTop);

  // Side sculpted hood shoulders
  for (const s of [-1, 1]) {
    const shoulder = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 1.18), bodyPaintMat));
    shoulder.position.set(s * 0.63, 0.71, 1.22);
    shoulder.rotation.z = s * -0.18;
    shoulder.rotation.x = 0.05;
    chassisGroup.add(shoulder);
  }

  // Signature Raised Center Power-Dome Bulge on Thar Hood
  const powerDome = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.075, 0.96), bodyPaintMat));
  powerDome.position.set(0, 0.84, 1.16);
  powerDome.rotation.x = 0.058;
  chassisGroup.add(powerDome);

  // Black Matte Hood Intake / Louver Grille Slots
  const hoodLouversFrame = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.025, 0.19), claddingMat);
  hoodLouversFrame.position.set(0, 0.885, 0.90);
  hoodLouversFrame.rotation.x = 0.06;
  chassisGroup.add(hoodLouversFrame);
  for (let i = -3; i <= 3; i++) {
    const louverFin = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.032, 0.14), silverSkidMat);
    louverFin.position.set(i * 0.062, 0.892, 0.90);
    louverFin.rotation.x = 0.06;
    chassisGroup.add(louverFin);
  }

  // Cowl Plenum Vents & Iconic Twin External Black Rubber Hood Latches
  const cowlPlenum = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.045, 0.12), claddingMat);
  cowlPlenum.position.set(0, 0.83, 0.61);
  chassisGroup.add(cowlPlenum);

  for (const s of [-1, 1]) {
    const latchStrap = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.11, 0.055), trimMat);
    latchStrap.position.set(s * 0.69, 0.67, 1.66);
    const latchHook = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.036, 0.068), silverSkidMat);
    latchHook.position.set(s * 0.69, 0.72, 1.66);
    chassisGroup.add(latchStrap, latchHook);
  }

  // --- 4. ICONIC THAR 7-SLOT FRONT GRILLE, CHROME EMBELLISHERS & ROUND HALO HEADLIGHTS ---
  // Upright Painted Front Fascia
  const frontFascia = addShadow(new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.48, 0.12), bodyPaintMat));
  frontFascia.position.set(0, 0.54, 1.86);
  chassisGroup.add(frontFascia);

  // Bold Matte-Black Outer Grille Surround Frame
  const grilleBezelOuter = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.41, 0.055), claddingMat);
  grilleBezelOuter.position.set(0, 0.54, 1.925);
  chassisGroup.add(grilleBezelOuter);

  const grilleMeshBack = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.35, 0.03), grilleBackingMat);
  grilleMeshBack.position.set(0, 0.54, 1.94);
  chassisGroup.add(grilleMeshBack);

  // Classic 7-Slot Vertical Thar Grille Bars + Center Metallic Strip
  for (let i = -3; i <= 3; i++) {
    const slotBar = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.36, 0.048), trimMat);
    slotBar.position.set(i * 0.112, 0.54, 1.958);
    // Thin crisp chrome/silver rib highlight on front of each vertical slat
    const slotAccent = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.33, 0.012), silverSkidMat);
    slotAccent.position.set(i * 0.112, 0.54, 1.984);
    chassisGroup.add(slotBar, slotAccent);
  }
  const centerEmblemBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.044, 0.025), chromeMat);
  centerEmblemBar.position.set(0, 0.70, 1.97);
  chassisGroup.add(centerEmblemBar);

  // Deep Recessed Round Thar Projector Headlights + Bright Halo DRL Rings
  const headHousingGeo = new THREE.CylinderGeometry(0.155, 0.16, 0.075, 24);
  headHousingGeo.rotateX(Math.PI / 2);
  const reflectorGeo = new THREE.CylinderGeometry(0.132, 0.105, 0.045, 20);
  reflectorGeo.rotateX(Math.PI / 2);
  const haloGeo = new THREE.TorusGeometry(0.122, 0.016, 10, 28);
  const projLensGeo = new THREE.SphereGeometry(0.072, 16, 12);

  for (const s of [-1, 1]) {
    const housing = new THREE.Mesh(headHousingGeo, claddingMat);
    housing.position.set(s * 0.58, 0.55, 1.925);
    chassisGroup.add(housing);

    const bowl = new THREE.Mesh(reflectorGeo, chromeMat);
    bowl.position.set(s * 0.58, 0.55, 1.946);
    chassisGroup.add(bowl);

    const halo = new THREE.Mesh(haloGeo, headlightHaloMat);
    halo.position.set(s * 0.58, 0.55, 1.972);
    chassisGroup.add(halo);

    const lens = new THREE.Mesh(projLensGeo, headlightHaloMat);
    lens.scale.z = 0.52;
    lens.position.set(s * 0.58, 0.55, 1.954);
    chassisGroup.add(lens);

    const coverGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.014, 22), glassMat);
    coverGlass.rotation.x = Math.PI / 2;
    coverGlass.position.set(s * 0.58, 0.55, 1.98);
    chassisGroup.add(coverGlass);
  }

  // --- 5. WIDE BOXY FLARED MATTE BLACK THAR WHEEL ARCH FENDERS + FENDER DRLs ---
  const createClassicTharFender = (xSide: 1 | -1, zCenter: number, isFront: boolean) => {
    const fg = new THREE.Group();
    const xBase = xSide * 0.875;

    // Flat top flare shelf
    const topFlare = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.065, 0.72), trimMat));
    topFlare.position.set(xBase, 0.535, zCenter);
    fg.add(topFlare);

    // Front 45-deg angled lip down to wheel arch
    const frontDrop = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.275, 0.065, 0.34), trimMat));
    frontDrop.position.set(xBase, 0.41, zCenter + 0.47);
    frontDrop.rotation.x = 0.78;
    fg.add(frontDrop);

    // Rear angled drop behind wheel
    const rearDrop = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.275, 0.065, 0.34), trimMat));
    rearDrop.position.set(xBase, 0.41, zCenter - 0.47);
    rearDrop.rotation.x = -0.78;
    fg.add(rearDrop);

    // Inner fender apron (closes gap cleanly behind fender)
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.70), claddingMat);
    apron.position.set(xSide * 0.77, 0.39, zCenter);
    fg.add(apron);

    // Signature Thar Fender-Mounted White DRL + Amber Indicator Strip on Front Fenders
    if (isFront) {
      const fHousing = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.088, 0.25), claddingMat);
      fHousing.position.set(xSide * 0.995, 0.535, zCenter + 0.32);
      const fWhite = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.032, 0.22), headlightHaloMat);
      fWhite.position.set(xSide * 0.998, 0.553, zCenter + 0.32);
      const fAmber = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.028, 0.17), amberMat);
      fAmber.position.set(xSide * 0.998, 0.517, zCenter + 0.30);
      fg.add(fHousing, fWhite, fAmber);
    }

    return fg;
  };

  chassisGroup.add(createClassicTharFender(1, FRONT_AXLE_Z, true));
  chassisGroup.add(createClassicTharFender(-1, FRONT_AXLE_Z, true));
  chassisGroup.add(createClassicTharFender(1, REAR_AXLE_Z, false));
  chassisGroup.add(createClassicTharFender(-1, REAR_AXLE_Z, false));

  // --- 6. HEAVY OFF-ROAD FRONT & REAR BUMPERS, BULL-BAR, SKID PLATE, FOG LAMPS & PLATES ---
  const frontBumper = addShadow(new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.21, 0.28), trimMat));
  frontBumper.position.set(0, 0.22, 1.98);
  chassisGroup.add(frontBumper);

  // Silver bumper lower trim insert
  const bumperSilver = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.09, 0.04), silverSkidMat);
  bumperSilver.position.set(0, 0.17, 2.115);
  chassisGroup.add(bumperSilver);

  // Fog Lamps with Chrome Surround Bezels
  const fogBezelGeo = new THREE.TorusGeometry(0.068, 0.014, 8, 18);
  const fogLampGeo = new THREE.CircleGeometry(0.056, 16);
  for (const s of [-1, 1]) {
    const fBez = new THREE.Mesh(fogBezelGeo, chromeMat);
    fBez.position.set(s * 0.68, 0.23, 2.125);
    const fLamp = new THREE.Mesh(fogLampGeo, headlightHaloMat);
    fLamp.position.set(s * 0.68, 0.23, 2.122);
    chassisGroup.add(fBez, fLamp);
  }

  // Front Number Plate + Red Off-Road Recovery Tow Shackles
  const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.115, 0.02), plateMat);
  frontPlate.position.set(0, 0.24, 2.128);
  chassisGroup.add(frontPlate);

  for (const s of [-1, 1]) {
    const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.016, 8, 16), redShackleMat);
    shackle.position.set(s * 0.44, 0.19, 2.14);
    chassisGroup.add(shackle);
  }

  // Tubular Off-Road Bull-Bar Hoop + Winch Fairlead + Silver Skid Plate
  const hoopCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.44, 0.30, 2.02),
    new THREE.Vector3(-0.34, 0.62, 2.08),
    new THREE.Vector3(0.34, 0.62, 2.08),
    new THREE.Vector3(0.44, 0.30, 2.02),
  ]);
  const bullBar = addShadow(new THREE.Mesh(new THREE.TubeGeometry(hoopCurve, 20, 0.03, 8, false), steelMat));
  chassisGroup.add(bullBar);

  const skidPlate = addShadow(new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.05, 0.46), silverSkidMat));
  skidPlate.position.set(0, 0.08, 1.88);
  skidPlate.rotation.x = -0.34;
  chassisGroup.add(skidPlate);

  // Rear Heavy Bumper + 'THAR' Signature Rectangular LED Tail Lights + Exhaust
  const rearBumper = addShadow(new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.21, 0.26), trimMat));
  rearBumper.position.set(0, 0.22, -1.88);
  chassisGroup.add(rearBumper);

  const rearPlate = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.11, 0.02), plateMat);
  rearPlate.position.set(-0.54, 0.24, -2.015);
  rearPlate.rotation.y = Math.PI;
  chassisGroup.add(rearPlate);

  for (const s of [-1, 1]) {
    const ref = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.038, 0.02), redShackleMat);
    ref.position.set(s * 0.70, 0.23, -2.012);
    chassisGroup.add(ref);
  }

  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.28, 14), chromeMat);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(0.58, 0.12, -1.94);
  chassisGroup.add(exhaust);

  for (const s of [-1, 1]) {
    const tailOuter = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.27, 0.09), trimMat);
    tailOuter.position.set(s * 0.74, 0.56, -1.78);
    const tailLed = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.23, 0.03), taillightMat);
    tailLed.position.set(s * 0.74, 0.56, -1.816);
    const tailInd = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.065, 0.034), amberMat);
    tailInd.position.set(s * 0.74, 0.56, -1.822);
    chassisGroup.add(tailOuter, tailLed, tailInd);
  }

  // --- 7. COCKPIT INTERIOR: DASHBOARD, SEATS, ROTATING THAR HANDLE & INDIAN DRIVER ---
  const dashBeam = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.26, 0.38), dashMat);
  dashBeam.position.set(0, 0.72, 0.42);
  chassisGroup.add(dashBeam);

  const binnacle = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.18), dashMat);
  binnacle.position.set(-0.38, 0.87, 0.36);
  chassisGroup.add(binnacle);

  const dialGeo = new THREE.CircleGeometry(0.055, 16);
  const dialMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.9,
  });
  for (const dx of [-0.45, -0.31]) {
    const dial = new THREE.Mesh(dialGeo, dialMat);
    dial.position.set(dx, 0.87, 0.265);
    dial.rotation.y = Math.PI;
    chassisGroup.add(dial);
  }

  const centerScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.22, 0.13),
    new THREE.MeshStandardMaterial({ color: 0x111827, emissive: 0xf59e0b, emissiveIntensity: 0.45 })
  );
  centerScreen.position.set(0.02, 0.78, 0.225);
  centerScreen.rotation.y = Math.PI;
  chassisGroup.add(centerScreen);

  const grabCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.22, 0.76, 0.24),
    new THREE.Vector3(0.26, 0.78, 0.16),
    new THREE.Vector3(0.56, 0.78, 0.16),
    new THREE.Vector3(0.60, 0.76, 0.24),
  ]);
  const passengerGrab = new THREE.Mesh(new THREE.TubeGeometry(grabCurve, 12, 0.018, 6, false), steelMat);
  chassisGroup.add(passengerGrab);

  // Steering Column + Animated 3-Spoke Thar Steering Wheel ("Handle")
  const steeringColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.34, 10), steelMat);
  steeringColumn.position.set(-0.38, 0.77, 0.26);
  steeringColumn.rotation.x = Math.PI / 2 - 0.36;
  chassisGroup.add(steeringColumn);

  const steeringWheelGroup = new THREE.Group();
  steeringWheelGroup.position.set(-0.38, 0.83, 0.11);
  steeringWheelGroup.rotation.x = -0.36;
  chassisGroup.add(steeringWheelGroup);

  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.024, 10, 28), dashMat);
  steeringWheelGroup.add(wheelRim);

  const topStripe = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.025, 8, 8, 0.26), redShackleMat);
  topStripe.rotation.z = Math.PI / 2 - 0.13;
  steeringWheelGroup.add(topStripe);

  const hornPad = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.044, 16), dashMat);
  hornPad.rotation.x = Math.PI / 2;
  steeringWheelGroup.add(hornPad);

  const spokeAngles = [Math.PI, 0, -Math.PI / 2];
  for (const ang of spokeAngles) {
    const swSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.028, 0.022), silverSkidMat);
    swSpoke.position.set(Math.cos(ang) * 0.105, Math.sin(ang) * 0.105, -0.005);
    swSpoke.rotation.z = ang;
    steeringWheelGroup.add(swSpoke);
  }

  for (const sx of [-0.38, 0.38]) {
    const seatBase = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.48), seatMat);
    seatBase.position.set(sx, 0.44, -0.35);
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.56, 0.14), seatMat);
    seatBack.position.set(sx, 0.72, -0.56);
    seatBack.rotation.x = -0.14;
    const headRest = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.1), seatMat);
    headRest.position.set(sx, 1.07, -0.61);
    chassisGroup.add(seatBase, seatBack, headRest);
  }

  const centerConsole = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.8), dashMat);
  centerConsole.position.set(0, 0.44, -0.15);
  chassisGroup.add(centerConsole);

  const mainShifter = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.24, 8), silverSkidMat);
  mainShifter.position.set(-0.04, 0.62, 0.05);
  mainShifter.rotation.x = 0.15;
  const shiftKnob = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), dashMat);
  shiftKnob.position.set(-0.04, 0.73, 0.07);
  chassisGroup.add(mainShifter, shiftKnob);

  // Seated Passenger Figure inside Left Front Seat (+X = +0.38)
  const passengerGroup = new THREE.Group();
  passengerGroup.position.set(0.38, 0.52, -0.34);
  passengerGroup.visible = false;
  const pVestMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.85 });
  const pSkinMat = new THREE.MeshStandardMaterial({ color: 0xc68b59, roughness: 0.75 });
  const pCapMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.85 });
  const pTorso = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.44, 0.2), pVestMat);
  pTorso.position.set(0, 0.24, -0.05);
  const pHead = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), pSkinMat);
  pHead.position.set(0, 0.58, -0.04);
  const pCap = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.08, 12), pCapMat);
  pCap.position.set(0, 0.68, -0.04);
  passengerGroup.add(pTorso, pHead, pCap);
  chassisGroup.add(passengerGroup);

  // Seated Indian Driver inside Right-Hand Drive Seat (-X = -0.38)
  const driverGroup = new THREE.Group();
  driverGroup.position.set(-0.38, 0.50, -0.34);

  const dSkinMat = new THREE.MeshStandardMaterial({ color: 0xb57748, roughness: 0.74 });
  const dKurtaMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.85 });
  const dJacketMat = new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.82 });
  const dPantsMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.88 });
  const dHairMat = new THREE.MeshStandardMaterial({ color: 0x111114, roughness: 0.9 });

  for (const lx of [-0.1, 0.1]) {
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.062, 0.36, 8), dPantsMat);
    thigh.rotation.x = Math.PI / 2 - 0.12;
    thigh.position.set(lx, 0.04, 0.16);
    driverGroup.add(thigh);
  }

  const dShirt = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.44, 0.21), dKurtaMat);
  dShirt.position.set(0, 0.25, -0.06);
  const dJacket = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.39, 0.225), dJacketMat);
  dJacket.position.set(0, 0.24, -0.06);
  const dNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.1, 10), dSkinMat);
  dNeck.position.set(0, 0.49, -0.04);
  driverGroup.add(dShirt, dJacket, dNeck);

  const driverHeadGroup = new THREE.Group();
  driverHeadGroup.position.set(0, 0.60, -0.03);
  const dHead = new THREE.Mesh(new THREE.SphereGeometry(0.122, 14, 12), dSkinMat);
  const dHairTop = new THREE.Mesh(
    new THREE.SphereGeometry(0.127, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    dHairMat
  );
  dHairTop.position.set(0, 0.015, -0.012);
  dHairTop.rotation.x = -0.22;
  const dMustache = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.018, 0.024), dHairMat);
  dMustache.position.set(0, -0.032, 0.114);
  const dSunglasses = new THREE.Mesh(
    new THREE.BoxGeometry(0.17, 0.034, 0.026),
    new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.15, metalness: 0.6 })
  );
  dSunglasses.position.set(0, 0.02, 0.112);
  driverHeadGroup.add(dHead, dHairTop, dMustache, dSunglasses);
  driverGroup.add(driverHeadGroup);

  const driverArmsPivot = new THREE.Group();
  driverArmsPivot.position.set(0, 0.34, 0.45);
  driverGroup.add(driverArmsPivot);

  for (const ax of [-0.155, 0.155]) {
    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.48, 8), dKurtaMat);
    upperArm.rotation.x = Math.PI / 2 - 0.18;
    upperArm.position.set(ax * 1.15, -0.01, -0.25);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), dSkinMat);
    hand.position.set(ax, 0.0, -0.01);
    driverArmsPivot.add(upperArm, hand);
  }
  chassisGroup.add(driverGroup);

  // --- 8. UPRIGHT WINDSHIELD FRAME, CLASSIC BOXY HARDTOP ROOF & SNORKEL ---
  const wsGroup = new THREE.Group();
  wsGroup.position.set(0, 0.80, 0.57);
  wsGroup.rotation.x = -0.20;
  chassisGroup.add(wsGroup);

  const wsGlass = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.56, 0.025), glassMat);
  wsGlass.position.set(0, 0.30, 0);
  wsGroup.add(wsGlass);

  const wsFritTop = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.04, 0.028), darkFritMat);
  wsFritTop.position.set(0, 0.56, 0);
  const wsFritBot = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.04, 0.028), darkFritMat);
  wsFritBot.position.set(0, 0.04, 0);
  wsGroup.add(wsFritTop, wsFritBot);

  const irvm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.048, 0.03), darkFritMat);
  irvm.position.set(0, 0.49, -0.08);
  wsGroup.add(irvm);

  for (const wx of [-0.32, 0.22]) {
    const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.022, 0.025), trimMat);
    wiper.position.set(wx, 0.07, 0.03);
    wiper.rotation.z = 0.16;
    wsGroup.add(wiper);
  }

  for (const s of [-1, 1]) {
    const pillar = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.64, 0.095), bodyPaintMat));
    pillar.position.set(s * 0.73, 0.30, 0);
    wsGroup.add(pillar);
  }
  const wsHeader = addShadow(new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.09, 0.105), bodyPaintMat));
  wsHeader.position.set(0, 0.60, 0);
  wsGroup.add(wsHeader);

  // Iconic Flat Boxy Thar Hardtop Shell with Drip Rails & Ribs
  const roofMain = addShadow(new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.11, 2.26), roofMat));
  roofMain.position.set(0, 1.39, -0.64);
  chassisGroup.add(roofMain);

  const roofCrown = addShadow(new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.055, 2.12), roofMat));
  roofCrown.position.set(0, 1.465, -0.66);
  chassisGroup.add(roofCrown);

  // Crisp Drip-Rail Gutter Strip along roof edges + Structural Roof Ribs
  for (const s of [-1, 1]) {
    const dripRail = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.03, 2.24), trimMat);
    dripRail.position.set(s * 0.80, 1.36, -0.64);
    chassisGroup.add(dripRail);
  }
  for (let i = -2; i <= 2; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.025, 0.075), trimMat);
    rib.position.set(0, 1.495, -0.66 + i * 0.38);
    chassisGroup.add(rib);
  }

  // B & C Pillars + Side Quarter Windows + Large Square ORVM Mirrors
  for (const s of [-1, 1]) {
    const bPillar = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.62, 0.15), roofMat));
    bPillar.position.set(s * 0.74, 1.07, -0.44);
    chassisGroup.add(bPillar);

    const cPillar = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 0.25), roofMat));
    cPillar.position.set(s * 0.74, 1.07, -1.62);
    chassisGroup.add(cPillar);

    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.52, 0.80), glassMat);
    doorGlass.position.set(s * 0.75, 1.06, 0.04);
    chassisGroup.add(doorGlass);

    const quarterGlass = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.48, 0.96), glassMat);
    quarterGlass.position.set(s * 0.74, 1.06, -1.00);
    chassisGroup.add(quarterGlass);

    const windowSill = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.032, 2.02), darkFritMat);
    windowSill.position.set(s * 0.76, 0.81, -0.48);
    chassisGroup.add(windowSill);

    // Large Rectangular Mahindra Thar ORVMs with Side Indicator
    const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, 0.065), trimMat);
    mirrorArm.position.set(s * 0.89, 0.86, 0.48);
    const mirrorBox = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.175, 0.135), trimMat));
    mirrorBox.position.set(s * 0.98, 0.92, 0.48);
    const mirrorInd = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.026, 0.095), amberMat);
    mirrorInd.position.set(s * 1.01, 0.92, 0.548);
    chassisGroup.add(mirrorArm, mirrorBox, mirrorInd);
  }

  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.48, 0.03), glassMat);
  rearGlass.position.set(0, 1.07, -1.74);
  const thirdBrake = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.036, 0.03), taillightMat);
  thirdBrake.position.set(0, 1.34, -1.75);
  chassisGroup.add(rearGlass, thirdBrake);

  // Driver-Side Off-Road Air Intake Snorkel
  const snorkelCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.84, 0.68, 0.92),
    new THREE.Vector3(-0.87, 0.76, 0.64),
    new THREE.Vector3(-0.85, 1.42, 0.44),
    new THREE.Vector3(-0.85, 1.54, 0.38),
  ]);
  const snorkel = addShadow(new THREE.Mesh(new THREE.TubeGeometry(snorkelCurve, 18, 0.042, 8, false), trimMat));
  const snorkelHead = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.125, 0.165), trimMat);
  snorkelHead.position.set(-0.85, 1.56, 0.36);
  chassisGroup.add(snorkel, snorkelHead);

  // Roof Expedition LED Lightbar
  const lightbarHousing = addShadow(new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.08, 0.105), steelMat));
  lightbarHousing.position.set(0, 1.48, 0.44);
  const lightbarLens = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.048, 0.032), headlightHaloMat);
  lightbarLens.position.set(0, 1.48, 0.495);
  chassisGroup.add(lightbarHousing, lightbarLens);

  // --- 9. DEEP-DISH ALLOY WHEELS + KNOBBY MUD-TERRAIN TIRES ---
  const hw = WHEEL_WIDTH * 0.5;
  const rOuter = WHEEL_RADIUS;
  const rShoulder = WHEEL_RADIUS * 0.96;
  const rRim = 0.255;

  const tireProfile = [
    new THREE.Vector2(rRim, -hw * 0.86),
    new THREE.Vector2(rShoulder * 0.86, -hw * 1.02),
    new THREE.Vector2(rShoulder, -hw * 0.88),
    new THREE.Vector2(rOuter, -hw * 0.65),
    new THREE.Vector2(rOuter, 0),
    new THREE.Vector2(rOuter, hw * 0.65),
    new THREE.Vector2(rShoulder, hw * 0.88),
    new THREE.Vector2(rShoulder * 0.86, hw * 1.02),
    new THREE.Vector2(rRim, hw * 0.86),
  ];
  const tireLatheGeo = new THREE.LatheGeometry(tireProfile, 36);
  tireLatheGeo.rotateZ(Math.PI / 2);

  const sidewallGeo = new THREE.RingGeometry(rRim - 0.01, rShoulder * 0.94, 32);
  sidewallGeo.rotateY(Math.PI / 2);

  const lipGeo = new THREE.TorusGeometry(rRim, 0.02, 10, 28);
  lipGeo.rotateY(Math.PI / 2);

  const barrelGeo = new THREE.CylinderGeometry(rRim - 0.015, rRim - 0.015, WHEEL_WIDTH * 0.72, 24, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);

  const spokeShape = new THREE.Shape();
  spokeShape.moveTo(-0.025, 0.06);
  spokeShape.lineTo(0.025, 0.06);
  spokeShape.lineTo(0.019, 0.235);
  spokeShape.lineTo(-0.019, 0.235);
  spokeShape.closePath();
  const spokeExtrudeGeo = new THREE.ExtrudeGeometry(spokeShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 2,
  });
  spokeExtrudeGeo.rotateY(Math.PI / 2);

  const lugGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.028, 6);
  lugGeo.rotateZ(Math.PI / 2);

  const createWheelVisual = (
    tireMaterial: THREE.MeshStandardMaterial,
    sidewallMaterial: THREE.MeshStandardMaterial,
    xOutSide: 1 | -1
  ) => {
    const g = new THREE.Group();

    const tireMesh = addShadow(new THREE.Mesh(tireLatheGeo, tireMaterial));
    g.add(tireMesh);

    const swOut = new THREE.Mesh(sidewallGeo, sidewallMaterial);
    swOut.position.x = xOutSide * (hw * 0.88);
    if (xOutSide < 0) swOut.rotation.y = Math.PI;
    g.add(swOut);

    const swIn = new THREE.Mesh(sidewallGeo, sidewallMaterial);
    swIn.position.x = -xOutSide * (hw * 0.88);
    if (xOutSide > 0) swIn.rotation.y = Math.PI;
    g.add(swIn);

    const barrel = new THREE.Mesh(barrelGeo, alloyMat);
    g.add(barrel);

    const outerLip = new THREE.Mesh(lipGeo, machinedAlloyMat);
    outerLip.position.x = xOutSide * (hw * 0.72);
    g.add(outerLip);

    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      for (const offset of [-0.14, 0.14]) {
        const spokeGroup = new THREE.Group();
        spokeGroup.rotation.x = a + offset;
        const sp = new THREE.Mesh(spokeExtrudeGeo, alloyMat);
        sp.position.x = xOutSide * (hw * 0.42);
        sp.rotation.y = xOutSide * -0.18;
        spokeGroup.add(sp);
        g.add(spokeGroup);
      }
    }

    const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.06, 16), alloyMat);
    hubCap.rotateZ(Math.PI / 2);
    hubCap.position.x = xOutSide * (hw * 0.34);
    g.add(hubCap);

    const centerLogo = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.065, 16), chromeMat);
    centerLogo.rotateZ(Math.PI / 2);
    centerLogo.position.x = xOutSide * (hw * 0.35);
    g.add(centerLogo);

    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const lug = new THREE.Mesh(lugGeo, chromeMat);
      lug.position.set(xOutSide * (hw * 0.46), Math.cos(a) * 0.048, Math.sin(a) * 0.048);
      g.add(lug);
    }

    return g;
  };

  // Tailgate-Mounted Full-Size Spare Wheel
  const spareTireMat = new THREE.MeshStandardMaterial({
    color: 0x202024,
    map: textures.tireAlbedo,
    bumpMap: textures.tireBump,
    bumpScale: 0.048,
    roughness: 0.85,
    metalness: 0.06,
  });
  const spareSidewallMat = new THREE.MeshStandardMaterial({
    color: 0x222226,
    map: textures.tireSidewallAlbedo,
    bumpMap: textures.tireSidewallBump,
    bumpScale: 0.035,
    roughness: 0.82,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });

  const carrierBracket = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.14), steelMat);
  carrierBracket.position.set(0, 0.68, -1.80);
  chassisGroup.add(carrierBracket);

  const spareWheel = createWheelVisual(spareTireMat, spareSidewallMat, -1);
  spareWheel.rotation.y = Math.PI / 2;
  spareWheel.scale.set(0.95, 0.95, 0.95);
  spareWheel.position.set(0, 0.68, -1.94);
  chassisGroup.add(spareWheel);

  // --- 10. 4 INDEPENDENT ARTICULATED SUSPENSION + WHEEL ASSEMBLIES ---
  const wheelSpecs: Array<{ isFront: boolean; side: 1 | -1; z: number }> = [
    { isFront: true, side: 1, z: FRONT_AXLE_Z },
    { isFront: true, side: -1, z: FRONT_AXLE_Z },
    { isFront: false, side: 1, z: REAR_AXLE_Z },
    { isFront: false, side: -1, z: REAR_AXLE_Z },
  ];

  const wheels: WheelAssembly[] = [];

  for (let i = 0; i < 4; i++) {
    const spec = wheelSpecs[i];
    const anchorLocal = new THREE.Vector3(spec.side * TRACK_HALF_WIDTH, 0.02, spec.z);

    const steerPivot = new THREE.Group();
    steerPivot.position.copy(anchorLocal);
    wheelsGroup.add(steerPivot);

    const spinGroup = new THREE.Group();
    steerPivot.add(spinGroup);

    const wheelTireMat = spareTireMat.clone();
    const wheelSidewallMat = spareSidewallMat.clone();
    const wheelMesh = createWheelVisual(wheelTireMat, wheelSidewallMat, spec.side);
    spinGroup.add(wheelMesh);

    const rotorGeo = new THREE.CylinderGeometry(0.195, 0.195, 0.028, 20);
    rotorGeo.rotateZ(Math.PI / 2);
    const rotor = new THREE.Mesh(rotorGeo, silverSkidMat);
    rotor.position.x = -spec.side * 0.03;
    steerPivot.add(rotor);

    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.115, 0.095), redShackleMat);
    caliper.position.set(-spec.side * 0.04, 0.09, -0.09);
    steerPivot.add(caliper);

    const armGeo = new THREE.BoxGeometry(0.50, 0.045, 0.09);
    armGeo.translate(spec.side * 0.25, 0, 0);
    const controlArm = addShadow(new THREE.Mesh(armGeo, steelMat));
    controlArm.position.set(spec.side * 0.28, 0.06, spec.z);
    wheelsGroup.add(controlArm);

    const shockBodyGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.34, 8);
    shockBodyGeo.translate(0, -0.17, 0);
    const shockBody = new THREE.Mesh(shockBodyGeo, silverSkidMat);
    shockBody.position.set(spec.side * 0.58, 0.28, spec.z);
    wheelsGroup.add(shockBody);

    const springGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.21, 10);
    springGeo.translate(0, -0.105, 0);
    const shockSpring = new THREE.Mesh(springGeo, springMat);
    shockSpring.position.set(spec.side * 0.58, 0.26, spec.z);
    wheelsGroup.add(shockSpring);

    wheels.push({
      index: i,
      isFront: spec.isFront,
      side: spec.side,
      anchorLocal,
      steerPivot,
      spinGroup,
      controlArm,
      shockBody,
      shockSpring,
      tireMat: wheelTireMat,
      sidewallMat: wheelSidewallMat,
    });
  }

  // --- 11. DYNAMIC HEADLIGHTS & VOLUMETRIC BEAMS ---
  const makeSpot = (x: number, y: number, z: number, angle: number, dist: number) => {
    const spot = new THREE.SpotLight(0xfff4d6, 0, dist, angle, 0.55, 1.4);
    spot.position.set(x, y, z);
    spot.target.position.set(x * 0.5, y - 0.85, z + 16);
    chassisGroup.add(spot);
    chassisGroup.add(spot.target);
    return spot;
  };

  const headlightLeft = makeSpot(0.58, 0.55, 2.0, 0.52, 55);
  const headlightRight = makeSpot(-0.58, 0.55, 2.0, 0.52, 55);
  const lightbarSpot = makeSpot(0, 1.48, 0.52, 0.68, 70);

  const coneGeo = new THREE.ConeGeometry(2.2, 9.5, 16, 1, true);
  coneGeo.translate(0, -4.75, 0);
  coneGeo.rotateX(-Math.PI / 2);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xfef3c7,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const coneL = new THREE.Mesh(coneGeo, coneMat);
  coneL.position.set(0.58, 0.55, 2.0);
  coneL.rotation.x = 0.09;
  const coneR = new THREE.Mesh(coneGeo, coneMat);
  coneR.position.set(-0.58, 0.55, 2.0);
  coneR.rotation.x = 0.09;
  chassisGroup.add(coneL, coneR);

  // Soft Radial Ground Contact Shadow under the Thar
  const shadowGeo = new THREE.PlaneGeometry(2.7, 4.4);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.64,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = -0.35;
  root.add(contactShadow);

  const tmpColor = new THREE.Color();

  return {
    root,
    chassisGroup,
    wheelsGroup,
    steeringWheelGroup,
    wheels: wheels as [WheelAssembly, WheelAssembly, WheelAssembly, WheelAssembly],
    headlightLeft,
    headlightRight,
    lightbarSpot,
    headlightCones: [coneL, coneR],
    headlightHaloMat,
    taillightMat,
    contactShadow,
    setBodyColor: (hex: string) => {
      bodyPaintMat.color.set(hex);
    },
    setHeadlights: (on: boolean, nightFactor: number) => {
      const intensity = on ? 16 + nightFactor * 36 : 0;
      headlightLeft.intensity = intensity;
      headlightRight.intensity = intensity;
      lightbarSpot.intensity = on ? 10 + nightFactor * 28 : 0;
      headlightHaloMat.emissiveIntensity = on ? 2.6 : 0.75;
      coneMat.opacity = on ? 0.03 + nightFactor * 0.12 : 0;
    },
    setBraking: (braking: boolean) => {
      taillightMat.emissiveIntensity = braking ? 2.6 : 0.6;
    },
    setMudCoating: (amount: number) => {
      const t = Math.max(0, Math.min(1, amount));
      tmpColor.copy(baseTrimColor).lerp(lowerMudTargetColor, t * 0.88);
      trimMat.color.copy(tmpColor);
      trimMat.roughness = 0.72 - t * 0.22;
      for (const w of wheels) {
        w.tireMat.color.setHex(0x202024).lerp(lowerMudTargetColor, t * 0.76);
        w.tireMat.roughness = 0.85 - t * 0.32;
        w.sidewallMat.color.setHex(0x222226).lerp(lowerMudTargetColor, t * 0.65);
      }
    },
    setDriverHeadVisible: (visible: boolean) => {
      driverHeadGroup.visible = visible;
    },
    setDriverSeated: (seated: boolean) => {
      driverGroup.visible = seated;
    },
    setPassengerVisible: (visible: boolean, vestHex?: number) => {
      passengerGroup.visible = visible;
      if (vestHex !== undefined) pVestMat.color.setHex(vestHex);
    },
    updateSuspensionVisuals: (wheelOffsetsY, wheelSpins, steerAngle, steerWheelInput = 0) => {
      steeringWheelGroup.rotation.z = -steerWheelInput * Math.PI * 2.5;
      driverArmsPivot.rotation.z = THREE.MathUtils.clamp(-steerWheelInput * 0.95, -0.95, 0.95);
      driverHeadGroup.rotation.y = THREE.MathUtils.clamp(steerWheelInput * 0.28, -0.3, 0.3);

      for (let i = 0; i < 4; i++) {
        const w = wheels[i];
        const wy = wheelOffsetsY[i];
        w.steerPivot.position.y = wy;
        w.steerPivot.rotation.y = w.isFront ? steerAngle : 0;
        w.spinGroup.rotation.x = wheelSpins[i];

        const dy = wy - 0.06;
        const armLen = 0.50;
        const armAngle = Math.atan2(dy, armLen) * w.side;
        w.controlArm.rotation.z = armAngle;

        const dxShock = w.side * (TRACK_HALF_WIDTH - 0.58);
        const dyShock = wy - 0.28;
        const dist = Math.hypot(dxShock, dyShock);
        const tilt = Math.atan2(dxShock, -dyShock);
        w.shockBody.rotation.z = tilt;
        w.shockBody.scale.y = Math.max(0.45, dist / 0.34);

        w.shockSpring.rotation.z = tilt;
        w.shockSpring.scale.y = Math.max(0.45, dist / 0.28);
      }
    },
  };
}
