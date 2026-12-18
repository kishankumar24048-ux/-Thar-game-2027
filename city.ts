import * as THREE from 'three';
import { sampleTerrain } from './terrain';
import { ProceduralTextures } from './textures';
import { HouseCollider } from './village';

export type SignalAxisState = 'green' | 'amber' | 'red';

export interface TrafficSignalSnapshot {
  ewState: SignalAxisState;
  nsState: SignalAxisState;
}

export interface CityWorldRig {
  group: THREE.Group;
  colliders: HouseCollider[];
  buildingPositions: Array<{ x: number; z: number; w: number; d: number }>;
  sidewalkPolygons: Array<{ x: number; z: number; w: number; d: number }>;
  update: (
    dt: number,
    elapsed: number,
    nightFactor: number,
    rainFactor: number,
    playerX: number,
    playerZ: number
  ) => void;
  getSignalState: () => TrafficSignalSnapshot;
  dispose: () => void;
}

const _tmpVec = new THREE.Vector3();

function makeSignTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  fgHex: string,
  accentHex = '#f59e0b'
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.fillStyle = fgHex;
  ctx.textAlign = 'center';
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText(title, 256, 78);
  if (subtitle) {
    ctx.fillStyle = accentHex;
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(subtitle, 256, 126);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildModernCity(textures: ProceduralTextures): CityWorldRig {
  const group = new THREE.Group();
  const colliders: HouseCollider[] = [];
  const buildingPositions: Array<{ x: number; z: number; w: number; d: number }> = [];
  const sidewalkPolygons: Array<{ x: number; z: number; w: number; d: number }> = [];
  const ownedTextures: THREE.Texture[] = [];

  // Shared Architectural & City Materials
  const glassTowerMat = new THREE.MeshPhysicalMaterial({
    map: textures.glassFacadeAlbedo,
    emissiveMap: textures.glassFacadeEmissive,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.08,
    roughness: 0.14,
    metalness: 0.72,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });

  const tealGlassMat = new THREE.MeshPhysicalMaterial({
    map: textures.glassFacadeAlbedo,
    emissiveMap: textures.glassFacadeEmissive,
    emissive: new THREE.Color(0xe0f2fe),
    emissiveIntensity: 0.08,
    color: 0x99f6e4,
    roughness: 0.16,
    metalness: 0.68,
    clearcoat: 0.88,
  });

  const apartmentMat = new THREE.MeshStandardMaterial({
    map: textures.apartmentFacadeAlbedo,
    emissiveMap: textures.apartmentFacadeEmissive,
    emissive: new THREE.Color(0xfef3c7),
    emissiveIntensity: 0.08,
    roughness: 0.72,
    metalness: 0.08,
  });

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0xd6d3d1,
    roughness: 0.85,
    metalness: 0.05,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.6,
  });

  const warmStoneMat = new THREE.MeshStandardMaterial({
    color: 0xd4b996,
    roughness: 0.78,
    metalness: 0.05,
  });

  const balconyRailMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.38,
    metalness: 0.75,
  });

  const shopGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfbbf24,
    emissiveIntensity: 0.55,
    roughness: 0.25,
  });

  const beaconRedMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.4,
  });

  const streetLampBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfef08a,
    emissiveIntensity: 0.15,
    roughness: 0.2,
  });

  const streetLampPoolMat = new THREE.MeshBasicMaterial({
    color: 0xfde68a,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });

  // =========================================================================
  // 1. SIDEWALKS, KERBS & ZEBRA CROSSINGS ALONG 4-LANE HIGHWAY & BOULEVARD
  // =========================================================================
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: textures.sidewalkPaverAlbedo,
    color: 0xe2e8f0,
    roughness: 0.82,
    metalness: 0.05,
  });
  const kerbMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.75,
  });
  const kerbBlackMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.82,
  });

  const addSidewalkSlab = (cx: number, cz: number, lenX: number, lenZ: number) => {
    const sy = sampleTerrain(cx, cz).height;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(lenX, 0.22, lenZ), sidewalkMat);
    slab.position.set(cx, sy + 0.08, cz);
    slab.receiveShadow = true;
    group.add(slab);
    sidewalkPolygons.push({ x: cx, z: cz, w: lenX, d: lenZ });
  };

  // East-West 4-Lane Highway Sidewalk Segments (broken cleanly at intersections x=0, ±68)
  const ewSidewalkRanges: Array<[number, number]> = [
    [-136, -74],
    [-62, -16],
    [16, 62],
    [74, 136],
  ];
  for (const [x0, x1] of ewSidewalkRanges) {
    const w = x1 - x0;
    const cx = (x0 + x1) * 0.5;
    addSidewalkSlab(cx, 11.4, w, 3.2);
    addSidewalkSlab(cx, -11.4, w, 3.2);
  }

  // North-South Boulevard Sidewalks (broken cleanly at z=0, ±44)
  const nsSidewalkRanges: Array<[number, number]> = [
    [-82, -50],
    [-38, -16],
    [16, 38],
    [50, 82],
  ];
  for (const [z0, z1] of nsSidewalkRanges) {
    const d = z1 - z0;
    const cz = (z0 + z1) * 0.5;
    addSidewalkSlab(10.1, cz, 3.0, d);
    addSidewalkSlab(-10.1, cz, 3.0, d);
  }

  // Yellow-Black Indian Kerb Blocks along Main 4-Lane Highway
  const kerbGeo = new THREE.BoxGeometry(2.2, 0.24, 0.28);
  const kerbYellowInst = new THREE.InstancedMesh(kerbGeo, kerbMat, 180);
  const kerbBlackInst = new THREE.InstancedMesh(kerbGeo, kerbBlackMat, 180);
  const kDummy = new THREE.Object3D();
  let kY = 0;
  let kB = 0;
  for (const [x0, x1] of ewSidewalkRanges) {
    for (let x = x0 + 1.2; x < x1 - 1.0; x += 2.3) {
      for (const side of [-1, 1]) {
        const y = sampleTerrain(x, side * 9.8).height + 0.09;
        kDummy.position.set(x, y, side * 9.8);
        kDummy.rotation.set(0, 0, 0);
        kDummy.scale.set(1, 1, 1);
        kDummy.updateMatrix();
        if (Math.floor((x + 200) / 2.3) % 2 === 0 && kY < 180) {
          kerbYellowInst.setMatrixAt(kY++, kDummy.matrix);
        } else if (kB < 180) {
          kerbBlackInst.setMatrixAt(kB++, kDummy.matrix);
        }
      }
    }
  }
  kerbYellowInst.count = kY;
  kerbBlackInst.count = kB;
  kerbYellowInst.instanceMatrix.needsUpdate = true;
  kerbBlackInst.instanceMatrix.needsUpdate = true;
  kerbYellowInst.computeBoundingSphere();
  kerbBlackInst.computeBoundingSphere();
  group.add(kerbYellowInst, kerbBlackInst);

  // Zebra Crossings at Central Chowk + East/West Intersections
  const zebraMat = new THREE.MeshStandardMaterial({
    map: textures.zebraCrossingAlbedo,
    transparent: true,
    roughness: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const addZebra = (x: number, z: number, width: number, rotY: number) => {
    const zy = sampleTerrain(x, z).height + 0.055;
    const zMesh = new THREE.Mesh(new THREE.PlaneGeometry(width, 3.4), zebraMat);
    zMesh.rotation.x = -Math.PI / 2;
    zMesh.rotation.z = rotY;
    zMesh.position.set(x, zy, z);
    zMesh.receiveShadow = true;
    group.add(zMesh);
  };
  // Central Chowk 4 Zebra Crossings
  addZebra(15.2, 0, 17.8, Math.PI / 2);
  addZebra(-15.2, 0, 17.8, Math.PI / 2);
  addZebra(0, 15.2, 15.6, 0);
  addZebra(0, -15.2, 15.6, 0);
  // East & West Highway Crossings
  addZebra(62.2, 0, 17.8, Math.PI / 2);
  addZebra(73.8, 0, 17.8, Math.PI / 2);
  addZebra(-62.2, 0, 17.8, Math.PI / 2);
  addZebra(-73.8, 0, 17.8, Math.PI / 2);

  // =========================================================================
  // 2. SPEED BREAKERS & ROAD SIGNS
  // =========================================================================
  const breakerMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.65 });
  const breakerDarkMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.75 });
  const addSpeedBreaker = (bx: number, bz: number, span: number, alongZ: boolean) => {
    const by = sampleTerrain(bx, bz).height;
    const segs = 10;
    const segW = span / segs;
    for (let i = 0; i < segs; i++) {
      const off = (i - (segs - 1) * 0.5) * segW;
      const piece = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.22, segW - 0.04, 8),
        i % 2 === 0 ? breakerMat : breakerDarkMat
      );
      if (alongZ) {
        piece.rotation.x = Math.PI / 2;
        piece.position.set(bx, by + 0.02, bz + off);
      } else {
        piece.rotation.z = Math.PI / 2;
        piece.position.set(bx + off, by + 0.02, bz);
      }
      group.add(piece);
    }
  };
  addSpeedBreaker(38, 0, 18.2, true);
  addSpeedBreaker(-38, 0, 18.2, true);
  addSpeedBreaker(124, 0, 18.2, true);
  addSpeedBreaker(-124, 0, 18.2, true);
  addSpeedBreaker(0, 36, 15.8, false);
  addSpeedBreaker(0, -36, 15.8, false);

  // Overhead Highway Sign Gantries & Roadside Traffic Signs
  const steelPoleMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.4, metalness: 0.78 });
  const addHighwayGantry = (gx: number, gz: number, title: string, sub: string) => {
    const gy = sampleTerrain(gx, gz).height;
    const g = new THREE.Group();
    g.position.set(gx, gy, gz);
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 6.8, 8), steelPoleMat);
      post.position.set(0, 3.4, s * 10.6);
      post.castShadow = true;
      g.add(post);
    }
    const truss = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 21.6), steelPoleMat);
    truss.position.set(0, 6.6, 0);
    g.add(truss);

    const tex = makeSignTexture(title, sub, '#065f46', '#ffffff', '#fde047');
    ownedTextures.push(tex);
    const boardMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 });
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 8.2), boardMat);
    board.position.set(0, 6.2, 0);
    g.add(board);
    group.add(g);
  };
  addHighwayGantry(112, 0, 'CITY EXPRESSWAY 4-LANE', 'CENTRAL CHOWK · FUEL AHEAD');
  addHighwayGantry(-112, 0, 'METRO CITY CENTRE', 'MALL · GRAND HOTEL · PARK');

  const addRoadSign = (rx: number, rz: number, rotY: number, title: string, sub: string, bg: string) => {
    const ry = sampleTerrain(rx, rz).height;
    const sg = new THREE.Group();
    sg.position.set(rx, ry, rz);
    sg.rotation.y = rotY;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.9, 8), steelPoleMat);
    pole.position.y = 1.45;
    sg.add(pole);
    const tex = makeSignTexture(title, sub, bg, '#ffffff', '#facc15');
    ownedTextures.push(tex);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.85, 0.08),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 })
    );
    sign.position.y = 2.65;
    sg.add(sign);
    group.add(sg);
  };
  addRoadSign(28, 12.2, -Math.PI / 2, 'SPEED 60', 'CITY ZONE', '#1d4ed8');
  addRoadSign(-28, -12.2, Math.PI / 2, 'SPEED 60', 'ZEBRA CROSSING', '#1d4ed8');
  addRoadSign(56, 12.2, -Math.PI / 2, 'PETROL PUMP', 'NEXT LEFT', '#b91c1c');
  addRoadSign(-30, 12.2, -Math.PI / 2, 'CITY MALL', 'PARK & HOTEL', '#0f766e');

  // =========================================================================
  // 3. WORKING 4-WAY TRAFFIC SIGNALS
  // =========================================================================
  interface SignalLampUnit {
    axis: 'ew' | 'ns';
    redMat: THREE.MeshStandardMaterial;
    amberMat: THREE.MeshStandardMaterial;
    greenMat: THREE.MeshStandardMaterial;
  }
  const signalUnits: SignalLampUnit[] = [];

  const addTrafficSignalPost = (sx: number, sz: number, yaw: number, axis: 'ew' | 'ns') => {
    const sy = sampleTerrain(sx, sz).height;
    const postGroup = new THREE.Group();
    postGroup.position.set(sx, sy, sz);
    postGroup.rotation.y = yaw;

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 5.4, 8), darkTrimMat);
    mast.position.y = 2.7;
    mast.castShadow = true;
    postGroup.add(mast);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 3.6), darkTrimMat);
    arm.position.set(0, 5.2, 1.7);
    postGroup.add(arm);

    const box = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.28, 0.42), darkTrimMat);
    box.position.set(0, 5.05, 3.1);
    postGroup.add(box);

    const redMat = new THREE.MeshStandardMaterial({ color: 0x450a0a, emissive: 0xef4444, emissiveIntensity: 0.1 });
    const amberMat = new THREE.MeshStandardMaterial({ color: 0x451a03, emissive: 0xf59e0b, emissiveIntensity: 0.1 });
    const greenMat = new THREE.MeshStandardMaterial({ color: 0x052e16, emissive: 0x22c55e, emissiveIntensity: 0.1 });

    const bulbGeo = new THREE.SphereGeometry(0.12, 10, 8);
    for (const faceZ of [-0.21, 0.21]) {
      const rBulb = new THREE.Mesh(bulbGeo, redMat);
      rBulb.position.set(0, 5.42, 3.1 + faceZ);
      const aBulb = new THREE.Mesh(bulbGeo, amberMat);
      aBulb.position.set(0, 5.05, 3.1 + faceZ);
      const gBulb = new THREE.Mesh(bulbGeo, greenMat);
      gBulb.position.set(0, 4.68, 3.1 + faceZ);
      postGroup.add(rBulb, aBulb, gBulb);
    }

    group.add(postGroup);
    signalUnits.push({ axis, redMat, amberMat, greenMat });
  };

  // Central Square 4 Signals
  addTrafficSignalPost(12.2, 12.2, -Math.PI * 0.75, 'ew');
  addTrafficSignalPost(-12.2, -12.2, Math.PI * 0.25, 'ew');
  addTrafficSignalPost(-12.2, 12.2, Math.PI * 0.75, 'ns');
  addTrafficSignalPost(12.2, -12.2, -Math.PI * 0.25, 'ns');
  // East & West Highway Intersection Signals
  addTrafficSignalPost(62.5, 11.2, -Math.PI / 2, 'ew');
  addTrafficSignalPost(73.5, -11.2, Math.PI / 2, 'ew');
  addTrafficSignalPost(-62.5, -11.2, Math.PI / 2, 'ew');
  addTrafficSignalPost(-73.5, 11.2, -Math.PI / 2, 'ew');

  // =========================================================================
  // 4. AUTOMATIC NIGHT STREET LAMPS + POOLED DYNAMIC LIGHTS
  // =========================================================================
  const streetLampPositions: Array<{ x: number; y: number; z: number }> = [];
  const addStreetLamp = (lx: number, lz: number, faceAngle: number) => {
    const ly = sampleTerrain(lx, lz).height;
    const pole = new THREE.Group();
    pole.position.set(lx, ly, lz);
    pole.rotation.y = faceAngle;

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.45, 8), darkTrimMat);
    base.position.y = 0.22;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 6.2, 8), steelPoleMat);
    shaft.position.y = 3.3;
    shaft.castShadow = true;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.5), steelPoleMat);
    arm.position.set(0, 6.35, 0.72);
    arm.rotation.x = -0.14;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.72), darkTrimMat);
    head.position.set(0, 6.45, 1.38);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.06, 0.56), streetLampBulbMat);
    bulb.position.set(0, 6.38, 1.38);

    const pool = new THREE.Mesh(new THREE.CircleGeometry(4.2, 14), streetLampPoolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, 0.16, 1.4);

    pole.add(base, shaft, arm, head, bulb, pool);
    group.add(pole);

    const worldBulbX = lx + Math.sin(faceAngle) * 1.4;
    const worldBulbZ = lz + Math.cos(faceAngle) * 1.4;
    streetLampPositions.push({ x: worldBulbX, y: ly + 6.0, z: worldBulbZ });
  };

  for (let x = -132; x <= 132; x += 22) {
    if (Math.abs(x) < 15 || Math.abs(Math.abs(x) - 68) < 9) continue;
    addStreetLamp(x, 12.6, Math.PI);
    addStreetLamp(x, -12.6, 0);
  }
  for (let z = -76; z <= 76; z += 22) {
    if (Math.abs(z) < 16 || Math.abs(Math.abs(z) - 44) < 8) continue;
    addStreetLamp(11.0, z, -Math.PI / 2);
    addStreetLamp(-11.0, z, Math.PI / 2);
  }

  // 2 Pooled PointLights moving to the 2 closest streetlamps around the player at night
  const dynamicLampLights: THREE.PointLight[] = [
    new THREE.PointLight(0xfef08a, 0, 28, 1.6),
    new THREE.PointLight(0xfef08a, 0, 28, 1.6),
  ];
  dynamicLampLights.forEach((pl) => group.add(pl));

  // =========================================================================
  // 5. MODERN BUILDINGS (SKYSCRAPERS, APARTMENTS, MALL, HOTEL, HOUSES, SHOPS)
  // =========================================================================
  const registerBuilding = (x: number, z: number, w: number, d: number, colliderRad: number) => {
    colliders.push({ x, z, radius: colliderRad });
    buildingPositions.push({ x, z, w, d });
  };

  const addSkyscraper = (
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    glassMaterial: THREE.MeshPhysicalMaterial,
    rotY = 0
  ) => {
    const sy = sampleTerrain(x, z).height;
    const b = new THREE.Group();
    b.position.set(x, sy, z);
    b.rotation.y = rotY;

    // Podium Lobby Base
    const podium = new THREE.Mesh(new THREE.BoxGeometry(w + 1.4, 5.2, d + 1.4), darkTrimMat);
    podium.position.y = 2.6;
    podium.castShadow = true;
    podium.receiveShadow = true;
    b.add(podium);

    // Entrance Canopy + Glowing Glass Doors
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(w * 0.55, 0.35, 2.8), darkTrimMat);
    canopy.position.set(0, 4.1, d * 0.5 + 1.3);
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, 3.4, 0.25), shopGlowMat);
    doorGlass.position.set(0, 1.7, d * 0.5 + 0.72);
    b.add(canopy, doorGlass);

    // Main Curtain-Wall Tower
    const midH = h * 0.72;
    const mainTower = new THREE.Mesh(new THREE.BoxGeometry(w, midH, d), glassMaterial);
    mainTower.position.y = 5.2 + midH * 0.5;
    mainTower.castShadow = true;
    mainTower.receiveShadow = true;
    b.add(mainTower);

    // Upper Stepped Setback Crown
    const topH = h * 0.28;
    const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 0.76, topH, d * 0.76), glassMaterial);
    crown.position.y = 5.2 + midH + topH * 0.5;
    crown.castShadow = true;
    b.add(crown);

    // Roof Parapet, HVAC Penthouse & Aviation Spire
    const roofRim = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 0.7, d * 0.78), concreteMat);
    roofRim.position.y = 5.2 + h + 0.2;
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, 6.5, 8), steelPoleMat);
    spire.position.y = 5.2 + h + 3.4;
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), beaconRedMat);
    beacon.position.y = 5.2 + h + 6.7;
    b.add(roofRim, spire, beacon);

    group.add(b);
    registerBuilding(x, z, w + 1.4, d + 1.4, Math.max(w, d) * 0.62);
  };

  const addApartmentTower = (
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    tintHex: number,
    rotY = 0
  ) => {
    const sy = sampleTerrain(x, z).height;
    const b = new THREE.Group();
    b.position.set(x, sy, z);
    b.rotation.y = rotY;

    const wallMat = new THREE.MeshStandardMaterial({
      map: textures.apartmentFacadeAlbedo,
      emissiveMap: textures.apartmentFacadeEmissive,
      emissive: new THREE.Color(0xfef3c7),
      emissiveIntensity: 0.08,
      color: tintHex,
      roughness: 0.74,
    });

    // Ground floor stilts / stone base
    const base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 3.4, d + 0.8), warmStoneMat);
    base.position.y = 1.7;
    base.castShadow = true;
    base.receiveShadow = true;
    b.add(base);

    const door = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.7, 0.25), darkTrimMat);
    door.position.set(0, 1.35, d * 0.5 + 0.42);
    b.add(door);

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = 3.4 + h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    b.add(body);

    // Projecting Balconies on front & back faces
    const floorsCount = Math.max(3, Math.floor(h / 3.8));
    for (let fl = 1; fl <= floorsCount; fl++) {
      const by = 3.4 + fl * (h / (floorsCount + 0.5));
      for (const sideZ of [-1, 1]) {
        const deck = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, 0.24, 1.15), concreteMat);
        deck.position.set(0, by, sideZ * (d * 0.5 + 0.55));
        const rail = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, 0.72, 0.08), balconyRailMat);
        rail.position.set(0, by + 0.45, sideZ * (d * 0.5 + 1.08));
        b.add(deck, rail);
      }
    }

    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.65, d + 0.6), concreteMat);
    roof.position.y = 3.4 + h + 0.3;
    b.add(roof);

    group.add(b);
    registerBuilding(x, z, w + 1.2, d + 1.2, Math.max(w, d) * 0.6);
  };

  const addShoppingMall = (x: number, z: number, rotY = 0) => {
    const sy = sampleTerrain(x, z).height;
    const m = new THREE.Group();
    m.position.set(x, sy, z);
    m.rotation.y = rotY;

    const mallMat = new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.65 });
    const fasciaMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x1e293b,
      emissiveIntensity: 0.25,
      roughness: 0.35,
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(28, 12.5, 16), mallMat);
    body.position.y = 6.25;
    body.castShadow = true;
    body.receiveShadow = true;
    m.add(body);

    // Tall Glass Atrium Front
    const atrium = new THREE.Mesh(new THREE.BoxGeometry(14, 10.5, 2.2), tealGlassMat);
    atrium.position.set(0, 5.25, 8.2);
    m.add(atrium);

    const portico = new THREE.Mesh(new THREE.BoxGeometry(16, 0.55, 3.8), darkTrimMat);
    portico.position.set(0, 4.2, 9.6);
    m.add(portico);

    // Lit Shopping Mall Signboard
    const tex = makeSignTexture('CITY CENTRE MALL', 'SHOPPING · CINEMA · FOOD COURT', '#1e1b4b', '#ffffff', '#f59e0b');
    ownedTextures.push(tex);
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(15, 3.2, 0.45),
      new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.42,
      })
    );
    signBoard.position.set(0, 12.2, 8.4);
    m.add(signBoard);

    const trimBand = new THREE.Mesh(new THREE.BoxGeometry(28.4, 1.2, 16.4), fasciaMat);
    trimBand.position.y = 12.4;
    m.add(trimBand);

    group.add(m);
    registerBuilding(x, z, 28, 17.5, 15.2);
  };

  const addGrandHotel = (x: number, z: number, rotY = 0) => {
    const sy = sampleTerrain(x, z).height;
    const h = new THREE.Group();
    h.position.set(x, sy, z);
    h.rotation.y = rotY;

    const lobby = new THREE.Mesh(new THREE.BoxGeometry(22, 4.6, 15), warmStoneMat);
    lobby.position.y = 2.3;
    lobby.castShadow = true;
    lobby.receiveShadow = true;
    h.add(lobby);

    // Grand Porte-Cochere Canopy
    const porch = new THREE.Mesh(new THREE.BoxGeometry(10, 0.45, 4.8), darkTrimMat);
    porch.position.set(0, 3.9, 9.4);
    for (const px of [-4.2, 4.2]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 3.9, 10), warmStoneMat);
      col.position.set(px, 1.95, 11.2);
      h.add(col);
    }
    const lobbyGlass = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.4, 0.3), shopGlowMat);
    lobbyGlass.position.set(0, 1.7, 7.6);
    h.add(porch, lobbyGlass);

    const tower = new THREE.Mesh(new THREE.BoxGeometry(18, 26, 12), apartmentMat);
    tower.position.y = 4.6 + 13;
    tower.castShadow = true;
    tower.receiveShadow = true;
    h.add(tower);

    const tex = makeSignTexture('GRAND PALACE HOTEL', '5 STAR LUXURY SUITES', '#78350f', '#fef3c7', '#fbbf24');
    ownedTextures.push(tex);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(11, 2.2, 0.35),
      new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color(0xfef3c7),
        emissiveIntensity: 0.45,
      })
    );
    sign.position.set(0, 31.8, 6.2);
    h.add(sign);

    group.add(h);
    registerBuilding(x, z, 22, 17, 13.0);
  };

  const addModernHouse = (x: number, z: number, wallHex: number, rotY = 0) => {
    const sy = sampleTerrain(x, z).height;
    const g = new THREE.Group();
    g.position.set(x, sy, z);
    g.rotation.y = rotY;

    const wallM = new THREE.MeshStandardMaterial({ color: wallHex, roughness: 0.78 });
    const groundFloor = new THREE.Mesh(new THREE.BoxGeometry(9.6, 3.4, 7.6), wallM);
    groundFloor.position.y = 1.7;
    groundFloor.castShadow = true;
    groundFloor.receiveShadow = true;
    g.add(groundFloor);

    const upperFloor = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.1, 6.2), wallM);
    upperFloor.position.set(-0.8, 4.95, -0.4);
    upperFloor.castShadow = true;
    g.add(upperFloor);

    // Cantilevered Modern Flat Roof Slabs
    const slab1 = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.32, 8.8), darkTrimMat);
    slab1.position.y = 3.45;
    const slab2 = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.32, 7.2), darkTrimMat);
    slab2.position.set(-0.8, 6.6, -0.4);
    g.add(slab1, slab2);

    // Balcony Glass & Door
    const win = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.2, 0.2), shopGlowMat);
    win.position.set(-0.8, 4.9, 2.75);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.4, 0.2), darkTrimMat);
    door.position.set(1.8, 1.2, 3.85);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.9, 0.12), tealGlassMat);
    rail.position.set(2.4, 3.95, 3.9);
    g.add(win, door, rail);

    group.add(g);
    registerBuilding(x, z, 10.6, 8.8, 6.0);
  };

  const addRoadsideShopsRow = (x: number, z: number, rotY = 0) => {
    const sy = sampleTerrain(x, z).height;
    const row = new THREE.Group();
    row.position.set(x, sy, z);
    row.rotation.y = rotY;

    const shopConfigs = [
      { title: 'CHAI & SNACKS', sub: 'FRESH SAMOSA', bg: '#9a3412', awning: 0xea580c, ox: -6.2 },
      { title: 'METRO SUPERMART', sub: 'OPEN 24x7', bg: '#1e3a8a', awning: 0x2563eb, ox: 0 },
      { title: 'AUTO & TYRE CARE', sub: '4x4 SERVICE', bg: '#14532d', awning: 0x16a34a, ox: 6.2 },
    ];

    for (const sc of shopConfigs) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.8, 5.2), concreteMat);
      box.position.set(sc.ox, 1.9, 0);
      box.castShadow = true;
      box.receiveShadow = true;
      row.add(box);

      const front = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.4, 0.2), shopGlowMat);
      front.position.set(sc.ox, 1.3, 2.62);
      row.add(front);

      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(5.2, 0.18, 1.8),
        new THREE.MeshStandardMaterial({ color: sc.awning, roughness: 0.65 })
      );
      awning.position.set(sc.ox, 2.85, 3.3);
      awning.rotation.x = 0.24;
      row.add(awning);

      const tex = makeSignTexture(sc.title, sc.sub, sc.bg, '#ffffff', '#fde047');
      ownedTextures.push(tex);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(5.2, 1.0, 0.22),
        new THREE.MeshStandardMaterial({
          map: tex,
          emissiveMap: tex,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.35,
        })
      );
      board.position.set(sc.ox, 3.6, 2.7);
      row.add(board);
    }

    group.add(row);
    registerBuilding(x, z, 18.2, 6.2, 8.8);
  };

  // =========================================================================
  // 6. DETAILED PETROL PUMPS (INDIAN FUEL STATIONS)
  // =========================================================================
  const addPetrolPump = (x: number, z: number, rotY = 0) => {
    const sy = sampleTerrain(x, z).height;
    const pp = new THREE.Group();
    pp.position.set(x, sy, z);
    pp.rotation.y = rotY;

    // Paved forecourt apron
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(16, 0.14, 12),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.78 })
    );
    pad.position.y = 0.05;
    pad.receiveShadow = true;
    pp.add(pad);

    // Iconic Orange/Blue Petrol Station Canopy Roof + 4 Steel Pillars
    const pillarGeo = new THREE.CylinderGeometry(0.24, 0.28, 4.9, 10);
    for (const px of [-5.5, 5.5]) {
      for (const pz of [-2.8, 2.8]) {
        const pil = new THREE.Mesh(pillarGeo, concreteMat);
        pil.position.set(px, 2.45, pz);
        pil.castShadow = true;
        pp.add(pil);
      }
    }
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(15.0, 0.9, 8.6), concreteMat);
    canopy.position.y = 5.15;
    canopy.castShadow = true;
    const fascia = new THREE.Mesh(
      new THREE.BoxGeometry(15.1, 0.36, 8.7),
      new THREE.MeshStandardMaterial({
        color: 0xea580c,
        emissive: 0xea580c,
        emissiveIntensity: 0.45,
      })
    );
    fascia.position.y = 5.15;
    const roofGlow = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.08, 6.4), shopGlowMat);
    roofGlow.position.y = 4.68;
    pp.add(canopy, fascia, roofGlow);

    // 4 Fuel Dispenser Islands
    const pumpBodyMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.38 });
    const pumpBaseMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.65 });
    for (const dx of [-3.2, 3.2]) {
      const island = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.24, 1.4), pumpBaseMat);
      island.position.set(dx, 0.2, 0);
      const disp = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.65, 0.65), pumpBodyMat);
      disp.position.set(dx, 1.05, 0);
      disp.castShadow = true;
      const screen = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 0.68), shopGlowMat);
      screen.position.set(dx, 1.4, 0);
      pp.add(island, disp, screen);
    }

    // Back Office Kiosk + Illuminated Totem Sign
    const office = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.4, 3.4), concreteMat);
    office.position.set(0, 1.7, -4.6);
    office.castShadow = true;
    const tex = makeSignTexture('BHARAT PETROL', 'PETROL · DIESEL · CNG', '#1e3a8a', '#ffffff', '#fb923c');
    ownedTextures.push(tex);
    const totem = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 5.2, 0.5),
      new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.4,
      })
    );
    totem.position.set(6.8, 2.8, 4.6);
    pp.add(office, totem);

    group.add(pp);
    // Register colliders on pump islands + back office so player can drive smoothly under the canopy!
    colliders.push({ x: x - 3.2, z, radius: 1.5 });
    colliders.push({ x: x + 3.2, z, radius: 1.5 });
    colliders.push({ x, z: z + Math.cos(rotY) * -4.6, radius: 2.8 });
    buildingPositions.push({ x, z, w: 16, d: 12 });
  };

  // =========================================================================
  // 7. URBAN PARKS, GARDENS & ANIMATED WATER FOUNTAINS
  // =========================================================================
  const animatedFountains: THREE.Mesh[] = [];
  const addCityPark = (x: number, z: number, w: number, d: number) => {
    const sy = sampleTerrain(x, z).height;
    const pk = new THREE.Group();
    pk.position.set(x, sy, z);

    const lawn = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.16, d),
      new THREE.MeshStandardMaterial({ color: 0x3f7d32, roughness: 0.9 })
    );
    lawn.position.y = 0.06;
    lawn.receiveShadow = true;
    pk.add(lawn);

    // Cross walking paths inside park
    const pathX = new THREE.Mesh(new THREE.BoxGeometry(w, 0.18, 2.6), sidewalkMat);
    pathX.position.y = 0.07;
    const pathZ = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, d), sidewalkMat);
    pathZ.position.y = 0.07;
    pk.add(pathX, pathZ);

    // Multi-Tier Stone Fountain in Park Center
    const basin = new THREE.Mesh(
      new THREE.CylinderGeometry(3.4, 3.7, 0.72, 20),
      concreteMat
    );
    basin.position.y = 0.42;
    basin.castShadow = true;
    const waterDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(3.05, 3.05, 0.12, 20),
      new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, roughness: 0.08, clearcoat: 1 })
    );
    waterDisc.position.y = 0.74;
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.75, 1.8, 12), concreteMat);
    pedestal.position.y = 1.25;
    const upperBowl = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 0.65, 0.45, 16), concreteMat);
    upperBowl.position.y = 2.05;
    const sprayJet = new THREE.Mesh(
      new THREE.ConeGeometry(0.65, 2.1, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
    );
    sprayJet.position.y = 3.1;
    animatedFountains.push(sprayJet);
    pk.add(basin, waterDisc, pedestal, upperBowl, sprayJet);

    // Park Benches & Ornamental Palms
    const benchMat = new THREE.MeshStandardMaterial({ map: textures.woodAlbedo, color: 0x854d0e, roughness: 0.8 });
    for (const [bx, bz, rot] of [
      [-4.8, 2.8, 0],
      [4.8, -2.8, Math.PI],
      [2.8, 4.8, Math.PI / 2],
      [-2.8, -4.8, -Math.PI / 2],
    ]) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.52, 0.68), benchMat);
      bench.position.set(bx, 0.35, bz);
      bench.rotation.y = rot;
      bench.castShadow = true;
      pk.add(bench);
    }

    const palmTrunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4f35, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2e6f2b, roughness: 0.82 });
    for (const [tx, tz] of [
      [-w * 0.38, -d * 0.36],
      [w * 0.38, -d * 0.36],
      [-w * 0.38, d * 0.36],
      [w * 0.38, d * 0.36],
      [0, -d * 0.42],
      [0, d * 0.42],
    ]) {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 6.2, 7), palmTrunkMat);
      t.position.set(tx, 3.1, tz);
      t.castShadow = true;
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.55, 1), leafMat);
      crown.position.set(tx, 6.8, tz);
      crown.scale.set(1.28, 0.78, 1.28);
      crown.castShadow = true;
      const crownTop = new THREE.Mesh(new THREE.DodecahedronGeometry(1.75, 1), leafMat);
      crownTop.position.set(tx + 0.6, 7.6, tz - 0.5);
      crownTop.castShadow = true;
      pk.add(t, crown, crownTop);
    }

    group.add(pk);
    colliders.push({ x, z, radius: 3.9 });
    buildingPositions.push({ x, z, w, d });
  };

  // =========================================================================
  // 8. INSTANCED TALL AVENUE & BIG BOULEVARD SHADE TREES IN CITY
  // =========================================================================
  const aveTreeSpots: Array<{ x: number; z: number; big?: boolean }> = [];
  for (let x = -126; x <= 126; x += 22) {
    if (Math.abs(x) < 20 || Math.abs(Math.abs(x) - 68) < 11) continue;
    aveTreeSpots.push({ x, z: 14.0 });
    aveTreeSpots.push({ x, z: -14.0 });
  }
  for (let z = -74; z <= 74; z += 20) {
    if (Math.abs(z) < 22 || Math.abs(Math.abs(z) - 44) < 10) continue;
    aveTreeSpots.push({ x: 12.4, z });
    aveTreeSpots.push({ x: -12.4, z });
  }
  // Extra large ornamental shade trees in open city plazas & green belts
  const bigCitySpots: Array<[number, number]> = [
    [22, 24], [-22, 24], [22, -24], [-22, -24],
    [24, 56], [72, 24], [108, 24], [108, 56],
    [-24, 56], [-62, 56], [-116, 56],
    [24, -56], [62, -24], [108, -56],
    [-24, -56], [-62, -56], [-104, -56], [-86, -28],
    [136, 36], [136, -36], [-136, 36], [-136, -36],
  ];
  for (const [bx, bz] of bigCitySpots) {
    aveTreeSpots.push({ x: bx, z: bz, big: true });
  }

  const aveTrunkGeo = new THREE.CylinderGeometry(0.22, 0.36, 4.4, 7);
  aveTrunkGeo.translate(0, 2.2, 0);
  const aveCrownGeo = new THREE.IcosahedronGeometry(2.45, 1);
  aveCrownGeo.scale(1.22, 0.88, 1.22);
  aveCrownGeo.translate(0, 5.6, 0);
  const aveCrownTopGeo = new THREE.IcosahedronGeometry(1.75, 1);
  aveCrownTopGeo.translate(0.9, 6.4, -0.5);
  const aveTrunkInst = new THREE.InstancedMesh(
    aveTrunkGeo,
    new THREE.MeshStandardMaterial({ color: 0x5c3f28, roughness: 0.92 }),
    aveTreeSpots.length
  );
  const aveCrownInst = new THREE.InstancedMesh(
    aveCrownGeo,
    new THREE.MeshStandardMaterial({ color: 0x2b6e28, roughness: 0.86 }),
    aveTreeSpots.length
  );
  const aveCrownTopInst = new THREE.InstancedMesh(
    aveCrownTopGeo,
    new THREE.MeshStandardMaterial({ color: 0x358231, roughness: 0.84 }),
    aveTreeSpots.length
  );
  aveTrunkInst.castShadow = true;
  aveCrownInst.castShadow = true;
  aveCrownTopInst.castShadow = true;

  for (let i = 0; i < aveTreeSpots.length; i++) {
    const sp = aveTreeSpots[i];
    const ty = sampleTerrain(sp.x, sp.z).height;
    kDummy.position.set(sp.x, ty, sp.z);
    kDummy.rotation.set(0, i * 1.1, 0);
    const sc = (sp.big ? 1.38 : 1.05) + (i % 3) * 0.18;
    kDummy.scale.set(sc, sc, sc);
    kDummy.updateMatrix();
    aveTrunkInst.setMatrixAt(i, kDummy.matrix);
    aveCrownInst.setMatrixAt(i, kDummy.matrix);
    aveCrownTopInst.setMatrixAt(i, kDummy.matrix);
  }
  aveTrunkInst.instanceMatrix.needsUpdate = true;
  aveCrownInst.instanceMatrix.needsUpdate = true;
  aveCrownTopInst.instanceMatrix.needsUpdate = true;
  aveTrunkInst.computeBoundingSphere();
  aveCrownInst.computeBoundingSphere();
  aveCrownTopInst.computeBoundingSphere();
  group.add(aveTrunkInst, aveCrownInst, aveCrownTopInst);

  // =========================================================================
  // 9. POPULATE ALL 4 QUADRANTS OF THE MODERN INDIAN CITY
  // =========================================================================
  // NE Quadrant: East Petrol Pump + Financial Skyscrapers + Apartments + Hotel
  addPetrolPump(36, 20, Math.PI);
  addSkyscraper(58, 25, 13, 12, 48, glassTowerMat, Math.PI);
  addSkyscraper(86, 25, 14, 13, 38, tealGlassMat, Math.PI);
  addApartmentTower(36, 58, 12, 10, 22, 0xfef3c7, 0);
  addApartmentTower(58, 58, 13, 11, 27, 0xe2e8f0, 0);
  addGrandHotel(88, 58, Math.PI);

  // NW Quadrant: Shopping Mall + Grand Hotel + Lotus Central Park + Modern Villas + Shops
  addShoppingMall(-42, 26, Math.PI);
  addSkyscraper(-88, 25, 13, 12, 44, glassTowerMat, Math.PI);
  addCityPark(-42, 58, 24, 18);
  addModernHouse(-84, 58, 0xf5f5f4, Math.PI);
  addModernHouse(-102, 58, 0xfde68a, Math.PI);
  addRoadsideShopsRow(-118, 21, Math.PI);

  // SE Quadrant: Jubilee Fountain Park + Vertex Office Skyscraper + Apartments + Shops
  addCityPark(42, -26, 22, 18);
  addSkyscraper(86, -26, 15, 13, 52, tealGlassMat, 0);
  addApartmentTower(42, -58, 14, 11, 24, 0xfecdd3, 0);
  addApartmentTower(86, -58, 13, 11, 30, 0xdbeafe, 0);
  addRoadsideShopsRow(116, -21, 0);

  // SW Quadrant: West Petrol Pump + Corporate Tower + Highway Shops
  addPetrolPump(-40, -20, 0);
  addSkyscraper(-42, -56, 14, 12, 36, glassTowerMat, 0);
  addRoadsideShopsRow(-118, -19, 0);

  let signalCycleTimer = 0;

  const getSignalState = (): TrafficSignalSnapshot => {
    const t = signalCycleTimer % 22;
    if (t < 9.0) return { ewState: 'green', nsState: 'red' };
    if (t < 11.0) return { ewState: 'amber', nsState: 'red' };
    if (t < 20.0) return { ewState: 'red', nsState: 'green' };
    return { ewState: 'red', nsState: 'amber' };
  };

  const applyLampEmissive = (
    mat: THREE.MeshStandardMaterial,
    active: boolean,
    colorHex: number
  ) => {
    mat.emissive.setHex(colorHex);
    mat.emissiveIntensity = active ? 2.4 : 0.08;
  };

  return {
    group,
    colliders,
    buildingPositions,
    sidewalkPolygons,
    getSignalState,
    update: (dt, elapsed, nightFactor, rainFactor, playerX, playerZ) => {
      signalCycleTimer += dt;
      const sig = getSignalState();

      for (let i = 0; i < signalUnits.length; i++) {
        const u = signalUnits[i];
        const st = u.axis === 'ew' ? sig.ewState : sig.nsState;
        applyLampEmissive(u.redMat, st === 'red', 0xef4444);
        applyLampEmissive(u.amberMat, st === 'amber', 0xf59e0b);
        applyLampEmissive(u.greenMat, st === 'green', 0x22c55e);
      }

      // Automatic Nighttime Street Lamps & Building Windows
      const lampOnFactor = Math.min(1, nightFactor * 1.15 + rainFactor * 0.28);
      streetLampBulbMat.emissiveIntensity = 0.12 + lampOnFactor * 2.5;
      streetLampPoolMat.opacity = lampOnFactor * 0.34;
      glassTowerMat.emissiveIntensity = 0.06 + lampOnFactor * 1.15;
      tealGlassMat.emissiveIntensity = 0.06 + lampOnFactor * 1.1;
      apartmentMat.emissiveIntensity = 0.06 + lampOnFactor * 1.1;
      shopGlowMat.emissiveIntensity = 0.35 + lampOnFactor * 1.25;

      // Move 2 pooled real PointLights to closest 2 street lamps near the player at night/rain
      if (lampOnFactor > 0.15) {
        let bestIdx1 = 0;
        let bestIdx2 = 1;
        let bestD1 = 1e9;
        let bestD2 = 1e9;
        for (let i = 0; i < streetLampPositions.length; i++) {
          const lp = streetLampPositions[i];
          const d = (lp.x - playerX) * (lp.x - playerX) + (lp.z - playerZ) * (lp.z - playerZ);
          if (d < bestD1) {
            bestD2 = bestD1;
            bestIdx2 = bestIdx1;
            bestD1 = d;
            bestIdx1 = i;
          } else if (d < bestD2) {
            bestD2 = d;
            bestIdx2 = i;
          }
        }
        const l1 = streetLampPositions[bestIdx1];
        const l2 = streetLampPositions[bestIdx2];
        dynamicLampLights[0].position.set(l1.x, l1.y, l1.z);
        dynamicLampLights[0].intensity = lampOnFactor * 4.5;
        dynamicLampLights[1].position.set(l2.x, l2.y, l2.z);
        dynamicLampLights[1].intensity = lampOnFactor * 4.5;
      } else {
        dynamicLampLights[0].intensity = 0;
        dynamicLampLights[1].intensity = 0;
      }

      // Animate Park Fountain Water Plumes
      for (let i = 0; i < animatedFountains.length; i++) {
        const f = animatedFountains[i];
        const s = 0.88 + Math.sin(elapsed * 6.5 + i) * 0.16;
        f.scale.set(1, s, 1);
        f.rotation.y = elapsed * 2.2;
      }
      _tmpVec.set(0, 0, 0);
    },
    dispose: () => {
      ownedTextures.forEach((t) => t.dispose());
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
