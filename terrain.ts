import * as THREE from 'three';
import { ProceduralTextures } from './textures';
import { Checkpoint, SurfaceType } from './types';

export const WORLD_SIZE = 1040;
export const WATER_LEVEL = -1.35;
export const OUTER_RING_RADIUS = 325;
export const RAIL_RX = 256;
export const RAIL_RZ = 248;
export const RAIL_Y = 1.48;

export interface TerrainSample {
  height: number;
  surface: SurfaceType;
  mudDepth: number;     // 0..1
  waterDepth: number;   // meters below water level (0 if dry)
  trailFactor: number;  // 0..1 (1 = right on road network)
}

function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x: number, z: number, octaves = 4): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * (smoothNoise(x * freq, z * freq) * 2 - 1);
    freq *= 2.05;
    amp *= 0.48;
  }
  return val;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Inner GTA-style mountain & village highway circuit
export function trailRadiusAtAngle(theta: number): number {
  return (
    168 +
    28 * Math.sin(theta * 2 + 0.4) +
    16 * Math.cos(theta * 3 - 0.6) +
    10 * Math.sin(theta * 5 + 1.1)
  );
}

// Straight 4-Lane Express Highway along East-West (z = 0) + Extended North-South Cross-Road
export function ewRoadZ(_x: number): number {
  return 0;
}

export function nsRoadX(z: number): number {
  const tIn = smoothstep(100, 140, Math.abs(z));
  const tOut = 1 - smoothstep(195, 230, Math.abs(z));
  return tIn * tOut * Math.sin(z * 0.018) * 14;
}

export function isOn4LaneHighway(x: number, z: number): boolean {
  const onEW = Math.abs(x) < 355 && Math.abs(z) < 9.6;
  const onNS = Math.abs(z) < 355 && Math.abs(x - nsRoadX(z)) < 8.4;
  const onNorthSt = Math.abs(z - 44) < 4.5 && Math.abs(x) < 76;
  const onSouthSt = Math.abs(z + 44) < 4.5 && x > -72 && x < 76;
  const onEastAve = Math.abs(x - 68) < 4.5 && Math.abs(z) < 52;
  const onWestAve = Math.abs(x + 68) < 4.5 && z > -24 && z < 52;
  return onEW || onNS || onNorthSt || onSouthSt || onEastAve || onWestAve;
}

// Mud pit centers (x, z, radius, depth) across the expanded world
export const MUD_PITS = [
  { x: 146, z: 68, r: 19, depth: 0.92 },
  { x: -138, z: -84, r: 22, depth: 1.08 },
  { x: 42, z: -154, r: 20, depth: 0.98 },
  { x: -72, z: 112, r: 17, depth: 0.88 },
  { x: 86, z: 82, r: 16, depth: 0.85 },
  { x: -96, z: -42, r: 16, depth: 0.86 },
  { x: 278, z: 118, r: 20, depth: 0.95 },
  { x: -275, z: -120, r: 20, depth: 0.95 },
];

// Boulder / Rock-crawl ridge zone
export const ROCK_ZONE = { x: -48, z: 156, r: 28 };

// 12 Scenic checkpoints along the inner circuit
export const TRAIL_CHECKPOINTS: Checkpoint[] = (() => {
  const names = [
    'Basecamp Highway',
    'East Mud Crossing',
    'Deodar Valley Bend',
    'Canyon Switchback',
    'North Ridge Overlook',
    'Deep Bog Basin',
    'West Foothills',
    'Creekside Ford',
    'Southern Pines',
    'Boulder Ridge',
    'Pine Crest Pass',
    'Overlook Finish',
  ];
  const cps: Checkpoint[] = [];
  const count = names.length;
  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2;
    const r = trailRadiusAtAngle(theta);
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;

    const thetaNext = theta + 0.04;
    const rNext = trailRadiusAtAngle(thetaNext);
    const nx = Math.cos(thetaNext) * rNext;
    const nz = Math.sin(thetaNext) * rNext;
    const yaw = Math.atan2(nx - x, nz - z);

    cps.push({ id: i, name: names[i], x, z, yaw });
  }
  return cps;
})();

export function sampleTerrain(x: number, z: number): TerrainSample {
  const r = Math.hypot(x, z);
  const theta = Math.atan2(z, x);

  // Base rolling hills across 1040x1040 world
  let h = fbm(x * 0.0065, z * 0.0065, 4) * 9.5;
  h += fbm(x * 0.03 + 11.3, z * 0.03 - 7.1, 3) * 1.6;

  // City Core Urban Plateau (flattens city district cleanly to y = 1.35)
  const cityMaskX = 1 - smoothstep(115, 146, Math.abs(x));
  const cityMaskZ = 1 - smoothstep(66, 94, Math.abs(z));
  const cityPlateau = cityMaskX * cityMaskZ;
  h = h * (1 - cityPlateau * 0.96) + 1.35 * (cityPlateau * 0.96);

  // Starting trailhead plateau
  const startDist = Math.hypot(x - TRAIL_CHECKPOINTS[0].x, z - TRAIL_CHECKPOINTS[0].z);
  const startFlatten = 1 - smoothstep(6, 22, startDist);
  h = h * (1 - startFlatten * 0.96) + 1.35 * (startFlatten * 0.96);

  // Road corridor distances: inner loop, extended EW & NS highways, Outer Ring Road (r=325), city streets
  const tRad = trailRadiusAtAngle(theta);
  const distToLoop = Math.abs(r - tRad);
  const distToOuterRing = Math.abs(r - OUTER_RING_RADIUS);
  const withinExtended = Math.abs(x) < 358 && Math.abs(z) < 358;
  const distToEW = Math.abs(x) < 358 ? Math.abs(z - ewRoadZ(x)) : 999;
  const distToNS = withinExtended ? Math.abs(x - nsRoadX(z)) : 999;
  const distToPlaza = Math.max(0, r - 13);

  const hwFactor = Math.max(1 - smoothstep(8.8, 16.0, distToEW), 1 - smoothstep(8.0, 14.0, distToNS));
  const outerRingFactor = 1 - smoothstep(5.8, 13.0, distToOuterRing);
  const distToRoad = Math.min(distToLoop, distToOuterRing, distToNS, distToPlaza);
  const trailFactor = Math.max(hwFactor, outerRingFactor, 1 - smoothstep(4.6, 12.0, distToRoad));

  // Smooth elevation profile for roads
  const loopHeight =
    Math.sin(theta * 2 - 0.5) * 3.2 +
    Math.cos(theta * 3 + 0.8) * 2.1 +
    Math.sin(theta * 6) * 0.35;
  const crossWeight = smoothstep(55, 130, r) * (1 - smoothstep(215, 244, r));
  const outerLevelH = 1.48;
  const innerRoadH = loopHeight * crossWeight + 1.35 * (1 - crossWeight);
  const targetRoadHeight = innerRoadH * (1 - smoothstep(215, 244, r)) + outerLevelH * smoothstep(215, 244, r);

  const blendedRoad =
    (targetRoadHeight * (1 - hwFactor * 0.95) +
      (1.35 * (1 - smoothstep(140, 210, r)) + outerLevelH * smoothstep(140, 210, r)) * (hwFactor * 0.95)) *
      (1 - startFlatten * 0.94) +
    1.35 * (startFlatten * 0.94);

  h = h * (1 - trailFactor * 0.92) + blendedRoad * (trailFactor * 0.92);

  // Outer Ring Highway smooth level at RAIL_Y (1.48)
  if (outerRingFactor > 0.01) {
    h = h * (1 - outerRingFactor * 0.95) + outerLevelH * (outerRingFactor * 0.95);
  }

  // Grand Oval Railway Embankment flattened smoothly to RAIL_Y = 1.48
  const railNorm = Math.hypot(x / RAIL_RX, z / RAIL_RZ);
  const railDistM = Math.abs(railNorm - 1) * ((RAIL_RX + RAIL_RZ) * 0.5);
  if (railDistM < 13.5) {
    const railFlat = 1 - smoothstep(4.2, 13.5, railDistM);
    h = h * (1 - railFlat * 0.98) + RAIL_Y * (railFlat * 0.98);
  }

  // Gentle physical speed breakers on city 4-lane approaches
  const on4Lane = isOn4LaneHighway(x, z);
  if (on4Lane) {
    if (Math.abs(z) < 9.4) {
      for (const bx of [38, -38, 124, -124]) {
        const bd = Math.abs(x - bx);
        if (bd < 0.75) {
          h += (1 - bd / 0.75) * 0.12;
        }
      }
    }
    if (Math.abs(x) < 8.2) {
      for (const bz of [36, -36]) {
        const bd = Math.abs(z - bz);
        if (bd < 0.75) {
          h += (1 - bd / 0.75) * 0.12;
        }
      }
    }
  }

  // Suspension test moguls on northern straightaway (only right on trail outside railway)
  const mogulZone = Math.exp(-Math.pow(theta - 2.35, 2) / 0.05) * (1 - smoothstep(4.6, 10, distToLoop));
  if (mogulZone > 0.05) {
    h += Math.sin(theta * 65) * 0.38 * mogulZone;
  }

  // Winding Creek channel across southern sector (keep clear of railway level crossing & outer ring)
  const creekCenterZ = -112 - 0.42 * x + Math.sin(x * 0.03) * 14;
  const creekDist = Math.abs(z - creekCenterZ);
  const creekFade = 1 - smoothstep(210, 240, r);
  const creekFactor = (1 - smoothstep(5.5, 19, creekDist)) * creekFade;
  h -= creekFactor * 2.85;

  // Mud pits (sunken muddy ruts)
  let mudDepth = 0;
  for (let i = 0; i < MUD_PITS.length; i++) {
    const pit = MUD_PITS[i];
    const d = Math.hypot(x - pit.x, z - pit.z);
    if (d < pit.r) {
      const m = 1 - smoothstep(pit.r * 0.25, pit.r, d);
      const ruts = Math.sin((x + z) * 1.1) * 0.12 * m;
      h -= m * pit.depth + ruts;
      mudDepth = Math.max(mudDepth, m);
    }
  }

  // Rock-crawl ridge bumps
  const rockDist = Math.hypot(x - ROCK_ZONE.x, z - ROCK_ZONE.z);
  let rockZoneFactor = 0;
  if (rockDist < ROCK_ZONE.r) {
    rockZoneFactor = 1 - smoothstep(ROCK_ZONE.r * 0.3, ROCK_ZONE.r, rockDist);
    const crags = Math.abs(fbm(x * 0.2, z * 0.2, 2)) * 1.3;
    h += rockZoneFactor * (1.1 + crags);
  }

  // Distant majestic mountain rim pushed out to r > 395..505 for larger open world
  if (r > 395) {
    const rim = smoothstep(395, 505, r);
    const ridgeNoise = smoothNoise(x * 0.022, z * 0.022) * 0.78 + 0.48;
    h += rim * rim * 54 * ridgeNoise;
  }

  const waterDepth = h < WATER_LEVEL ? WATER_LEVEL - h : 0;

  let surface: SurfaceType = 'grass';
  if (on4Lane || r < 14.5 || outerRingFactor > 0.35) {
    surface = 'asphalt';
  } else if (mudDepth > 0.22) {
    surface = 'mud';
  } else if (waterDepth > 0.05) {
    surface = 'water';
  } else if (rockZoneFactor > 0.3 || r > 405) {
    surface = 'rock';
  } else if (trailFactor > 0.36) {
    surface = 'asphalt';
  }

  return { height: h, surface, mudDepth, waterDepth, trailFactor };
}

const _nVec = new THREE.Vector3();

export function getTerrainNormal(x: number, z: number, target = _nVec): THREE.Vector3 {
  const eps = 0.5;
  const hL = sampleTerrain(x - eps, z).height;
  const hR = sampleTerrain(x + eps, z).height;
  const hD = sampleTerrain(x, z - eps).height;
  const hU = sampleTerrain(x, z + eps).height;
  target.set(hL - hR, 2 * eps, hD - hU).normalize();
  return target;
}

function buildRibbonFromPoints(
  points: Array<{ x: number; z: number }>,
  closed: boolean,
  roadHalfWidth: number,
  roadMat: THREE.MeshStandardMaterial
): THREE.Mesh {
  const segs = closed ? points.length : points.length - 1;
  const crossSteps = 6;
  const vertsPerRow = crossSteps + 1;

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  let accumDist = 0;

  for (let i = 0; i <= segs; i++) {
    const idx = closed ? i % points.length : Math.min(i, points.length - 1);
    const prevIdx = closed ? (idx - 1 + points.length) % points.length : Math.max(0, idx - 1);
    const nextIdx = closed ? (idx + 1) % points.length : Math.min(points.length - 1, idx + 1);

    const cx = points[idx].x;
    const cz = points[idx].z;
    if (i > 0) {
      const p = points[closed ? (i - 1) % points.length : i - 1];
      accumDist += Math.hypot(cx - p.x, cz - p.z);
    }

    const tx = points[nextIdx].x - points[prevIdx].x;
    const tz = points[nextIdx].z - points[prevIdx].z;
    const tLen = Math.hypot(tx, tz) || 1;
    const rx = -tz / tLen;
    const rz = tx / tLen;

    for (let j = 0; j <= crossSteps; j++) {
      const u = j / crossSteps;
      const lateral = (u - 0.5) * 2 * roadHalfWidth;
      const wx = cx + rx * lateral;
      const wz = cz + rz * lateral;
      const s = sampleTerrain(wx, wz);

      const edgeTaper = 1 - Math.pow(Math.abs(u - 0.5) * 2, 2.5);
      const mudDrop = s.mudDepth > 0.25 ? -0.08 * s.mudDepth : 0;
      const wy = s.height + 0.042 * edgeTaper + mudDrop - (1 - edgeTaper) * 0.08;

      positions.push(wx, wy, wz);
      uvs.push(u, accumDist / 12.0);

      const wetTint = Math.max(0.42, 1 - s.mudDepth * 0.55 - (s.waterDepth > 0 ? 0.35 : 0));
      colors.push(wetTint, wetTint * (1 - s.mudDepth * 0.12), wetTint * (1 - s.mudDepth * 0.2));
    }
  }

  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < crossSteps; j++) {
      const a = i * vertsPerRow + j;
      const b = a + 1;
      const c = (i + 1) * vertsPerRow + j;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, roadMat);
  mesh.receiveShadow = true;
  return mesh;
}

export function buildTerrainMesh(textures: ProceduralTextures): {
  terrainMesh: THREE.Mesh;
  roadMesh: THREE.Group;
  waterMesh: THREE.Mesh;
  mudPoolsMesh: THREE.Mesh[];
  propsGroup: THREE.Group;
  setWetness: (rainFactor: number) => void;
} {
  // 1. Expanded High-resolution 1040x1040 Terrain Mesh
  const segs = 288;
  const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const posAttr = geo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);

  const colGrass = new THREE.Color('#3f562e');
  const colGrassDry = new THREE.Color('#5a6234');
  const colRoadShoulder = new THREE.Color('#2c3036');
  const colMud = new THREE.Color('#2d1e12');
  const colMudEdge = new THREE.Color('#473222');
  const colRock = new THREE.Color('#615d57');
  const colSand = new THREE.Color('#78674f');
  const tmpCol = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const s = sampleTerrain(x, z);
    posAttr.setY(i, s.height);

    const n = smoothNoise(x * 0.08, z * 0.08);
    tmpCol.copy(colGrass).lerp(colGrassDry, n * 0.75);

    if (s.trailFactor > 0.08) {
      tmpCol.lerp(colRoadShoulder, Math.min(1, s.trailFactor * 0.92));
    }
    if (s.waterDepth > -0.25 && s.surface === 'water') {
      tmpCol.lerp(colSand, 0.78);
    }
    if (s.mudDepth > 0.01) {
      tmpCol.lerp(colMudEdge, Math.min(1, s.mudDepth * 1.4));
      if (s.mudDepth > 0.35) {
        tmpCol.lerp(colMud, Math.min(1, (s.mudDepth - 0.35) * 1.6));
      }
    }

    const r = Math.hypot(x, z);
    const rockDist = Math.hypot(x - ROCK_ZONE.x, z - ROCK_ZONE.z);
    if (rockDist < ROCK_ZONE.r) {
      const rf = 1 - smoothstep(ROCK_ZONE.r * 0.3, ROCK_ZONE.r, rockDist);
      tmpCol.lerp(colRock, rf * 0.85);
    }
    if (r > 390) {
      tmpCol.lerp(colRock, smoothstep(390, 475, r));
    }

    const grain = (hash2(Math.round(x * 2), Math.round(z * 2)) - 0.5) * 0.04;
    colors[i * 3] = Math.max(0, Math.min(1, tmpCol.r + grain));
    colors[i * 3 + 1] = Math.max(0, Math.min(1, tmpCol.g + grain));
    colors[i * 3 + 2] = Math.max(0, Math.min(1, tmpCol.b + grain));
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  textures.terrainDetail.repeat.set(46, 46);
  textures.terrainBump.repeat.set(46, 46);

  const terrainMat = new THREE.MeshStandardMaterial({
    map: textures.terrainDetail,
    bumpMap: textures.terrainBump,
    bumpScale: 0.42,
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
  });

  const terrainMesh = new THREE.Mesh(geo, terrainMat);
  terrainMesh.receiveShadow = true;

  // 2. Full-Map Paved Black Asphalt Road Network
  const roadMat = new THREE.MeshPhysicalMaterial({
    map: textures.roadAlbedo,
    bumpMap: textures.roadBump,
    bumpScale: 0.08,
    roughnessMap: textures.roadRoughness,
    roughness: 0.72,
    metalness: 0.08,
    clearcoat: 0.05,
    clearcoatRoughness: 0.25,
    vertexColors: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const highwayMat = new THREE.MeshPhysicalMaterial({
    map: textures.highwayAlbedo,
    bumpMap: textures.highwayBump,
    bumpScale: 0.08,
    roughnessMap: textures.highwayRoughness,
    roughness: 0.72,
    metalness: 0.08,
    clearcoat: 0.05,
    clearcoatRoughness: 0.25,
    vertexColors: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const roadMesh = new THREE.Group();

  // Inner Circuit Highway
  const loopPts: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < 420; i++) {
    const th = (i / 420) * Math.PI * 2;
    const rad = trailRadiusAtAngle(th);
    loopPts.push({ x: Math.cos(th) * rad, z: Math.sin(th) * rad });
  }
  roadMesh.add(buildRibbonFromPoints(loopPts, true, 6.2, roadMat));

  // New Grand Outer Ring Asphalt Highway (r = 325, > 2 km perimeter!)
  const outerRingPts: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < 360; i++) {
    const th = (i / 360) * Math.PI * 2;
    outerRingPts.push({ x: Math.cos(th) * OUTER_RING_RADIUS, z: Math.sin(th) * OUTER_RING_RADIUS });
  }
  roadMesh.add(buildRibbonFromPoints(outerRingPts, true, 6.8, roadMat));

  // North & South Extended Paved Highways (-355 .. -104 and +104 .. +355)
  const nsNorthPts: Array<{ x: number; z: number }> = [];
  for (let i = 0; i <= 54; i++) {
    const z = 104 + (i / 54) * 251;
    nsNorthPts.push({ x: nsRoadX(z), z });
  }
  roadMesh.add(buildRibbonFromPoints(nsNorthPts, false, 6.0, roadMat));

  const nsSouthPts: Array<{ x: number; z: number }> = [];
  for (let i = 0; i <= 54; i++) {
    const z = -355 + (i / 54) * 251;
    nsSouthPts.push({ x: nsRoadX(z), z });
  }
  roadMesh.add(buildRibbonFromPoints(nsSouthPts, false, 6.0, roadMat));

  // 4-Lane North-South City Boulevard (-108 .. +108)
  const nsCityPts: Array<{ x: number; z: number }> = [];
  for (let i = 0; i <= 80; i++) {
    const z = -108 + (i / 80) * 216;
    nsCityPts.push({ x: 0, z });
  }
  const nsBoulevard = buildRibbonFromPoints(nsCityPts, false, 8.4, highwayMat);
  nsBoulevard.position.y = 0.012;
  roadMesh.add(nsBoulevard);

  // Extended 4-Lane East-West Express Highway (-355 .. +355)
  const ewPts: Array<{ x: number; z: number }> = [];
  for (let i = 0; i <= 220; i++) {
    const x = -355 + (i / 220) * 710;
    ewPts.push({ x, z: ewRoadZ(x) });
  }
  const ewHighway = buildRibbonFromPoints(ewPts, false, 9.6, highwayMat);
  ewHighway.position.y = 0.018;
  roadMesh.add(ewHighway);

  // City Cross-Streets
  const addCityStreet = (pts: Array<{ x: number; z: number }>, halfW: number) => {
    const st = buildRibbonFromPoints(pts, false, halfW, highwayMat);
    st.position.y = 0.008;
    roadMesh.add(st);
  };
  addCityStreet([{ x: -76, z: 44 }, { x: 76, z: 44 }], 4.5);
  addCityStreet([{ x: -70, z: -44 }, { x: 76, z: -44 }], 4.5);
  addCityStreet([{ x: 68, z: -50 }, { x: 68, z: 50 }], 4.5);
  addCityStreet([{ x: -68, z: -24 }, { x: -68, z: 50 }], 4.5);

  // Highway Reflective Edge Cat-Eye Posts along the extended 4-Lane Express Highway
  const hwPostGeo = new THREE.CylinderGeometry(0.07, 0.08, 0.85, 6);
  hwPostGeo.translate(0, 0.42, 0);
  const hwPostMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45 });
  const hwBandMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.55,
  });
  const hwBandGeo = new THREE.BoxGeometry(0.12, 0.14, 0.12);
  hwBandGeo.translate(0, 0.72, 0);
  for (let x = -330; x <= 330; x += 26) {
    if (Math.abs(x) < 138 || Math.abs(Math.abs(x) - RAIL_RX) < 10) continue;
    for (const side of [-1, 1]) {
      const px = x;
      const pz = side * 10.2;
      const py = sampleTerrain(px, pz).height;
      const pMesh = new THREE.Mesh(hwPostGeo, hwPostMat);
      pMesh.position.set(px, py - 0.04, pz);
      const bMesh = new THREE.Mesh(hwBandGeo, hwBandMat);
      bMesh.position.set(px, py - 0.04, pz);
      roadMesh.add(pMesh, bMesh);
    }
  }

  // Central Roundabout Plaza
  const chowkGeo = new THREE.CircleGeometry(14.0, 32);
  chowkGeo.rotateX(-Math.PI / 2);
  const chowkMesh = new THREE.Mesh(chowkGeo, highwayMat);
  chowkMesh.position.set(0, sampleTerrain(0, 0).height + 0.06, 0);
  chowkMesh.receiveShadow = true;
  roadMesh.add(chowkMesh);

  // 3. Creek Water Plane
  const waterGeo = new THREE.PlaneGeometry(WORLD_SIZE * 0.94, WORLD_SIZE * 0.94, 24, 24);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x244854,
    roughness: 0.12,
    metalness: 0.12,
    clearcoat: 0.95,
    clearcoatRoughness: 0.1,
    transparent: true,
    opacity: 0.84,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = WATER_LEVEL;
  waterMesh.receiveShadow = true;

  // 4. Glossy Wet Mud Surface Pools inside Mud Pits
  const mudPoolsMesh: THREE.Mesh[] = [];
  const mudMat = new THREE.MeshPhysicalMaterial({
    color: 0x291b10,
    roughness: 0.18,
    metalness: 0.08,
    clearcoat: 0.72,
    clearcoatRoughness: 0.22,
  });
  for (const pit of MUD_PITS) {
    const centerSample = sampleTerrain(pit.x, pit.z);
    const poolGeo = new THREE.CircleGeometry(pit.r * 0.62, 28);
    poolGeo.rotateX(-Math.PI / 2);
    const pool = new THREE.Mesh(poolGeo, mudMat);
    pool.position.set(pit.x, centerSample.height + pit.depth * 0.34, pit.z);
    pool.receiveShadow = true;
    mudPoolsMesh.push(pool);
  }

  // 5. Roadside Guide Bollards, Expanded Forests, Grass Tufts, Boulders & Trail Gates
  const propsGroup = new THREE.Group();

  const markerCount = 132;
  const markerGeo = new THREE.CylinderGeometry(0.08, 0.1, 1.05, 8);
  markerGeo.translate(0, 0.5, 0);
  const markerMat = new THREE.MeshStandardMaterial({ color: 0xe5e5e5, roughness: 0.55 });
  const markerInst = new THREE.InstancedMesh(markerGeo, markerMat, markerCount);
  markerInst.castShadow = true;

  const reflectorGeo = new THREE.BoxGeometry(0.14, 0.12, 0.14);
  reflectorGeo.translate(0, 0.88, 0);
  const reflectorMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.8,
    roughness: 0.3,
  });
  const reflectorInst = new THREE.InstancedMesh(reflectorGeo, reflectorMat, markerCount);

  const dummy = new THREE.Object3D();
  for (let i = 0; i < markerCount; i++) {
    const theta = (i / markerCount) * Math.PI * 2;
    const rad = trailRadiusAtAngle(theta) + (i % 2 === 0 ? 6.1 : -6.1);
    const mx = Math.cos(theta) * rad;
    const mz = Math.sin(theta) * rad;
    const ms = sampleTerrain(mx, mz);
    dummy.position.set(mx, ms.height - 0.08, mz);
    dummy.rotation.set(0, -theta, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    markerInst.setMatrixAt(i, dummy.matrix);
    reflectorInst.setMatrixAt(i, dummy.matrix);
  }
  markerInst.instanceMatrix.needsUpdate = true;
  reflectorInst.instanceMatrix.needsUpdate = true;
  markerInst.computeBoundingSphere();
  reflectorInst.computeBoundingSphere();
  propsGroup.add(markerInst, reflectorInst);

  const nearRailOrSky = (px: number, pz: number) => {
    const rDist = Math.abs(Math.hypot(px / RAIL_RX, pz / RAIL_RZ) - 1) * 252;
    if (rDist < 9.5) return true;
    const r = Math.hypot(px, pz);
    if (Math.abs(r - OUTER_RING_RADIUS) < 10.5) return true;
    return false;
  };

  // Pine & Deodar Trees (1,300 tall lush conifers across expanded 1040x1040 map)
  const pineCount = 1300;
  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.48, 4.4, 7);
  trunkGeo.translate(0, 2.2, 0);
  const trunkMat = new THREE.MeshStandardMaterial({
    map: textures.woodAlbedo,
    color: 0x5c3f28,
    roughness: 0.95,
  });
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, pineCount);
  trunkInst.castShadow = true;
  trunkInst.receiveShadow = true;

  const crownLowGeo = new THREE.ConeGeometry(2.85, 5.2, 8);
  crownLowGeo.translate(0, 5.1, 0);
  const crownMidGeo = new THREE.ConeGeometry(2.25, 4.6, 8);
  crownMidGeo.translate(0, 7.6, 0);
  const crownHighGeo = new THREE.ConeGeometry(1.55, 3.8, 8);
  crownHighGeo.translate(0, 9.8, 0);
  const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });
  const crownLowInst = new THREE.InstancedMesh(crownLowGeo, crownMat, pineCount);
  const crownMidInst = new THREE.InstancedMesh(crownMidGeo, crownMat, pineCount);
  const crownHighInst = new THREE.InstancedMesh(crownHighGeo, crownMat, pineCount);
  crownLowInst.castShadow = true;
  crownMidInst.castShadow = true;
  crownHighInst.castShadow = true;

  const cColor = new THREE.Color();
  let placedPines = 0;
  let attempts = 0;

  while (placedPines < pineCount && attempts < 10500) {
    attempts++;
    let tx: number;
    let tz: number;
    if (attempts < 3200) {
      const theta = hash2(attempts, 13) * Math.PI * 2;
      const side = attempts % 2 === 0 ? 1 : -1;
      const offset = 8.8 + hash2(attempts, 29) * 30.0;
      const rad = trailRadiusAtAngle(theta) + side * offset;
      tx = Math.cos(theta) * rad;
      tz = Math.sin(theta) * rad;
    } else {
      const angle = hash2(attempts, 17) * Math.PI * 2;
      const rad = 18 + hash2(attempts, 53) * 390;
      tx = Math.cos(angle) * rad;
      tz = Math.sin(angle) * rad;
    }

    if ((Math.abs(tx) < 130 && Math.abs(tz) < 76) || nearRailOrSky(tx, tz)) continue;
    const s = sampleTerrain(tx, tz);
    if (s.trailFactor > 0.1 || s.waterDepth > -0.1 || s.mudDepth > 0.05) continue;

    const sc = 1.02 + hash2(attempts, 91) * 0.88;
    dummy.position.set(tx, s.height - 0.15, tz);
    dummy.rotation.set(0, hash2(attempts, 31) * Math.PI * 2, 0);
    dummy.scale.set(sc, sc * (0.95 + hash2(attempts, 77) * 0.36), sc);
    dummy.updateMatrix();

    trunkInst.setMatrixAt(placedPines, dummy.matrix);
    crownLowInst.setMatrixAt(placedPines, dummy.matrix);
    crownMidInst.setMatrixAt(placedPines, dummy.matrix);
    crownHighInst.setMatrixAt(placedPines, dummy.matrix);

    const gShift = 0.78 + hash2(attempts, 105) * 0.36;
    cColor.setRGB(0.13 * gShift, 0.32 * gShift, 0.12 * gShift);
    crownLowInst.setColorAt(placedPines, cColor);
    cColor.offsetHSL(0, 0, 0.03);
    crownMidInst.setColorAt(placedPines, cColor);
    cColor.offsetHSL(0, 0, 0.03);
    crownHighInst.setColorAt(placedPines, cColor);
    placedPines++;
  }
  trunkInst.count = placedPines;
  crownLowInst.count = placedPines;
  crownMidInst.count = placedPines;
  crownHighInst.count = placedPines;
  trunkInst.instanceMatrix.needsUpdate = true;
  crownLowInst.instanceMatrix.needsUpdate = true;
  crownMidInst.instanceMatrix.needsUpdate = true;
  crownHighInst.instanceMatrix.needsUpdate = true;
  if (crownLowInst.instanceColor) crownLowInst.instanceColor.needsUpdate = true;
  if (crownMidInst.instanceColor) crownMidInst.instanceColor.needsUpdate = true;
  if (crownHighInst.instanceColor) crownHighInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  crownLowInst.computeBoundingSphere();
  crownMidInst.computeBoundingSphere();
  crownHighInst.computeBoundingSphere();
  propsGroup.add(trunkInst, crownLowInst, crownMidInst, crownHighInst);

  // Broadleaf / Oak Trees (540 large lush shade trees)
  const oakCount = 540;
  const oakTrunkGeo = new THREE.CylinderGeometry(0.28, 0.48, 3.6, 7);
  oakTrunkGeo.translate(0, 1.8, 0);
  const oakTrunkInst = new THREE.InstancedMesh(oakTrunkGeo, trunkMat, oakCount);
  oakTrunkInst.castShadow = true;

  const oakCanopyGeo = new THREE.IcosahedronGeometry(2.65, 1);
  oakCanopyGeo.scale(1.22, 0.92, 1.22);
  oakCanopyGeo.translate(0, 5.4, 0);
  const oakSideGeo = new THREE.IcosahedronGeometry(1.85, 1);
  oakSideGeo.translate(1.45, 4.7, 0.55);
  const oakMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  const oakCanopyInst = new THREE.InstancedMesh(oakCanopyGeo, oakMat, oakCount);
  const oakSideInst = new THREE.InstancedMesh(oakSideGeo, oakMat, oakCount);
  oakCanopyInst.castShadow = true;
  oakSideInst.castShadow = true;

  let placedOaks = 0;
  let oakAttempts = 0;
  while (placedOaks < oakCount && oakAttempts < 5800) {
    oakAttempts++;
    const theta = hash2(oakAttempts, 601) * Math.PI * 2;
    const rad = 20 + hash2(oakAttempts, 613) * 365;
    const tx = Math.cos(theta) * rad;
    const tz = Math.sin(theta) * rad;
    if ((Math.abs(tx) < 130 && Math.abs(tz) < 76) || nearRailOrSky(tx, tz)) continue;
    const s = sampleTerrain(tx, tz);
    if (s.trailFactor > 0.12 || s.waterDepth > -0.1 || s.mudDepth > 0.05) continue;

    const sc = 1.05 + hash2(oakAttempts, 619) * 0.78;
    dummy.position.set(tx, s.height - 0.15, tz);
    dummy.rotation.set(0, hash2(oakAttempts, 631) * Math.PI * 2, 0);
    dummy.scale.set(sc, sc * (0.95 + hash2(oakAttempts, 641) * 0.3), sc);
    dummy.updateMatrix();

    oakTrunkInst.setMatrixAt(placedOaks, dummy.matrix);
    oakCanopyInst.setMatrixAt(placedOaks, dummy.matrix);
    oakSideInst.setMatrixAt(placedOaks, dummy.matrix);

    const gShift = 0.76 + hash2(oakAttempts, 653) * 0.42;
    cColor.setRGB(0.18 * gShift, 0.36 * gShift, 0.11 * gShift);
    oakCanopyInst.setColorAt(placedOaks, cColor);
    cColor.offsetHSL(0.02, 0, 0.04);
    oakSideInst.setColorAt(placedOaks, cColor);
    placedOaks++;
  }
  oakTrunkInst.count = placedOaks;
  oakCanopyInst.count = placedOaks;
  oakSideInst.count = placedOaks;
  oakTrunkInst.instanceMatrix.needsUpdate = true;
  oakCanopyInst.instanceMatrix.needsUpdate = true;
  oakSideInst.instanceMatrix.needsUpdate = true;
  if (oakCanopyInst.instanceColor) oakCanopyInst.instanceColor.needsUpdate = true;
  if (oakSideInst.instanceColor) oakSideInst.instanceColor.needsUpdate = true;
  oakTrunkInst.computeBoundingSphere();
  oakCanopyInst.computeBoundingSphere();
  oakSideInst.computeBoundingSphere();
  propsGroup.add(oakTrunkInst, oakCanopyInst, oakSideInst);

  // Giant Banyan & Peepal Canopy Trees (240 towering 13m-21m landmark trees!)
  const giantCount = 240;
  const gTrunkGeo = new THREE.CylinderGeometry(0.45, 0.85, 6.2, 8);
  gTrunkGeo.translate(0, 3.1, 0);
  const gTrunkInst = new THREE.InstancedMesh(gTrunkGeo, trunkMat, giantCount);
  gTrunkInst.castShadow = true;
  gTrunkInst.receiveShadow = true;

  const gMainCrownGeo = new THREE.IcosahedronGeometry(3.8, 1);
  gMainCrownGeo.scale(1.32, 0.82, 1.32);
  gMainCrownGeo.translate(0, 8.8, 0);
  const gSubCrownGeo = new THREE.IcosahedronGeometry(2.8, 1);
  gSubCrownGeo.scale(1.18, 0.88, 1.18);
  gSubCrownGeo.translate(2.3, 7.6, -1.2);
  const gTopCrownGeo = new THREE.IcosahedronGeometry(2.5, 1);
  gTopCrownGeo.scale(1.1, 0.9, 1.1);
  gTopCrownGeo.translate(-1.8, 9.6, 1.4);

  const gMainInst = new THREE.InstancedMesh(gMainCrownGeo, oakMat, giantCount);
  const gSubInst = new THREE.InstancedMesh(gSubCrownGeo, oakMat, giantCount);
  const gTopInst = new THREE.InstancedMesh(gTopCrownGeo, oakMat, giantCount);
  gMainInst.castShadow = true;
  gSubInst.castShadow = true;
  gTopInst.castShadow = true;

  let placedGiants = 0;
  let giantAttempts = 0;
  while (placedGiants < giantCount && giantAttempts < 3800) {
    giantAttempts++;
    const theta = hash2(giantAttempts, 811) * Math.PI * 2;
    const rad = 28 + hash2(giantAttempts, 823) * 345;
    const tx = Math.cos(theta) * rad;
    const tz = Math.sin(theta) * rad;
    if ((Math.abs(tx) < 134 && Math.abs(tz) < 78) || nearRailOrSky(tx, tz)) continue;
    const s = sampleTerrain(tx, tz);
    if (s.trailFactor > 0.08 || s.waterDepth > -0.15 || s.mudDepth > 0.04) continue;

    const sc = 1.08 + hash2(giantAttempts, 829) * 0.68;
    dummy.position.set(tx, s.height - 0.18, tz);
    dummy.rotation.set(0, hash2(giantAttempts, 839) * Math.PI * 2, 0);
    dummy.scale.set(sc, sc * (0.95 + hash2(giantAttempts, 853) * 0.25), sc);
    dummy.updateMatrix();

    gTrunkInst.setMatrixAt(placedGiants, dummy.matrix);
    gMainInst.setMatrixAt(placedGiants, dummy.matrix);
    gSubInst.setMatrixAt(placedGiants, dummy.matrix);
    gTopInst.setMatrixAt(placedGiants, dummy.matrix);

    const gShift = 0.78 + hash2(giantAttempts, 859) * 0.36;
    cColor.setRGB(0.14 * gShift, 0.34 * gShift, 0.11 * gShift);
    gMainInst.setColorAt(placedGiants, cColor);
    cColor.offsetHSL(0.02, 0.02, 0.04);
    gSubInst.setColorAt(placedGiants, cColor);
    cColor.offsetHSL(-0.01, 0, 0.04);
    gTopInst.setColorAt(placedGiants, cColor);
    placedGiants++;
  }
  gTrunkInst.count = placedGiants;
  gMainInst.count = placedGiants;
  gSubInst.count = placedGiants;
  gTopInst.count = placedGiants;
  gTrunkInst.instanceMatrix.needsUpdate = true;
  gMainInst.instanceMatrix.needsUpdate = true;
  gSubInst.instanceMatrix.needsUpdate = true;
  gTopInst.instanceMatrix.needsUpdate = true;
  if (gMainInst.instanceColor) gMainInst.instanceColor.needsUpdate = true;
  if (gSubInst.instanceColor) gSubInst.instanceColor.needsUpdate = true;
  if (gTopInst.instanceColor) gTopInst.instanceColor.needsUpdate = true;
  gTrunkInst.computeBoundingSphere();
  gMainInst.computeBoundingSphere();
  gSubInst.computeBoundingSphere();
  gTopInst.computeBoundingSphere();
  propsGroup.add(gTrunkInst, gMainInst, gSubInst, gTopInst);

  // 3D Grass Tufts & Roadside Shrubs (3,400 instances)
  const grassCount = 3400;
  const blade1 = new THREE.ConeGeometry(0.24, 0.78, 4);
  blade1.translate(0, 0.36, 0);
  const grassMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 });
  const grassInst = new THREE.InstancedMesh(blade1, grassMat, grassCount);
  let placedGrass = 0;
  let gAttempts = 0;
  while (placedGrass < grassCount && gAttempts < 9200) {
    gAttempts++;
    const theta = hash2(gAttempts, 701) * Math.PI * 2;
    const rad =
      gAttempts < 3200
        ? trailRadiusAtAngle(theta) + (gAttempts % 2 === 0 ? 1 : -1) * (6.2 + hash2(gAttempts, 709) * 20)
        : 16 + hash2(gAttempts, 719) * 350;
    const gx = Math.cos(theta) * rad;
    const gz = Math.sin(theta) * rad;
    if ((Math.abs(gx) < 128 && Math.abs(gz) < 74) || nearRailOrSky(gx, gz)) continue;
    const s = sampleTerrain(gx, gz);
    if (s.trailFactor > 0.22 || s.waterDepth > 0.0 || s.mudDepth > 0.08) continue;

    const sc = 0.8 + hash2(gAttempts, 733) * 1.3;
    dummy.position.set(gx, s.height - 0.05, gz);
    dummy.rotation.set(
      (hash2(gAttempts, 739) - 0.5) * 0.28,
      hash2(gAttempts, 743) * Math.PI * 2,
      (hash2(gAttempts, 751) - 0.5) * 0.28
    );
    dummy.scale.set(sc * 1.35, sc, sc * 1.35);
    dummy.updateMatrix();
    grassInst.setMatrixAt(placedGrass, dummy.matrix);

    const tint = 0.75 + hash2(gAttempts, 761) * 0.45;
    cColor.setRGB(0.22 * tint, 0.4 * tint, 0.14 * tint);
    grassInst.setColorAt(placedGrass, cColor);
    placedGrass++;
  }
  grassInst.count = placedGrass;
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  grassInst.computeBoundingSphere();
  propsGroup.add(grassInst);

  // Off-Road Boulders (240)
  const rockCount = 240;
  const rockGeo = new THREE.DodecahedronGeometry(1.15, 1);
  const rPos = rockGeo.attributes.position;
  for (let i = 0; i < rPos.count; i++) {
    const vx = rPos.getX(i);
    const vy = rPos.getY(i);
    const vz = rPos.getZ(i);
    const j = 0.82 + hash2(Math.round(vx * 10), Math.round(vz * 10)) * 0.35;
    rPos.setXYZ(i, vx * j, vy * 0.72 * j, vz * j);
  }
  rockGeo.computeVertexNormals();
  const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.05 });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;

  let placedRocks = 0;
  for (let i = 0; i < rockCount; i++) {
    let rx: number;
    let rz: number;
    if (i < 55) {
      const a = hash2(i, 201) * Math.PI * 2;
      const d = 4 + hash2(i, 202) * (ROCK_ZONE.r - 3);
      rx = ROCK_ZONE.x + Math.cos(a) * d;
      rz = ROCK_ZONE.z + Math.sin(a) * d;
    } else {
      const a = hash2(i, 301) * Math.PI * 2;
      const d = 28 + hash2(i, 302) * 340;
      rx = Math.cos(a) * d;
      rz = Math.sin(a) * d;
      if ((Math.abs(rx) < 130 && Math.abs(rz) < 76) || nearRailOrSky(rx, rz)) continue;
      const s = sampleTerrain(rx, rz);
      if (s.trailFactor > 0.2) continue;
    }
    const rs = sampleTerrain(rx, rz);
    const sc = 0.58 + hash2(i, 405) * 1.5;
    dummy.position.set(rx, rs.height - sc * 0.28, rz);
    dummy.rotation.set(hash2(i, 401), hash2(i, 402) * 3.14, hash2(i, 403));
    dummy.scale.set(sc * 1.2, sc * 0.8, sc);
    dummy.updateMatrix();
    rockInst.setMatrixAt(placedRocks, dummy.matrix);

    const shade = 0.32 + hash2(i, 410) * 0.16;
    cColor.setRGB(shade * 1.05, shade, shade * 0.94);
    rockInst.setColorAt(placedRocks, cColor);
    placedRocks++;
  }
  rockInst.count = placedRocks;
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  propsGroup.add(rockInst);

  // Trail Checkpoint Wooden Gate Arches
  const postGeo = new THREE.CylinderGeometry(0.14, 0.18, 3.8, 8);
  postGeo.translate(0, 1.9, 0);
  const postMat = new THREE.MeshStandardMaterial({
    map: textures.woodAlbedo,
    color: 0x6b4e34,
    roughness: 0.88,
  });
  const beaconGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.35, 12);
  const gateWidth = 10.6;

  for (const cp of TRAIL_CHECKPOINTS) {
    const gateGroup = new THREE.Group();
    const perpX = Math.cos(cp.yaw);
    const perpZ = -Math.sin(cp.yaw);

    for (const side of [-1, 1]) {
      const px = cp.x + perpX * side * (gateWidth * 0.5);
      const pz = cp.z + perpZ * side * (gateWidth * 0.5);
      const py = sampleTerrain(px, pz).height;

      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(px, py - 0.1, pz);
      post.castShadow = true;
      gateGroup.add(post);

      const beaconMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.6,
        roughness: 0.3,
      });
      const beacon = new THREE.Mesh(beaconGeo, beaconMat);
      beacon.position.set(px, py + 3.75, pz);
      gateGroup.add(beacon);
    }
    propsGroup.add(gateGroup);
  }

  const setWetness = (rainFactor: number) => {
    highwayMat.roughness = THREE.MathUtils.lerp(0.72, 0.14, rainFactor);
    highwayMat.metalness = THREE.MathUtils.lerp(0.08, 0.36, rainFactor);
    highwayMat.clearcoat = THREE.MathUtils.lerp(0.05, 0.96, rainFactor);
    highwayMat.clearcoatRoughness = THREE.MathUtils.lerp(0.25, 0.05, rainFactor);

    roadMat.roughness = THREE.MathUtils.lerp(0.72, 0.15, rainFactor);
    roadMat.metalness = THREE.MathUtils.lerp(0.08, 0.35, rainFactor);
    roadMat.clearcoat = THREE.MathUtils.lerp(0.05, 0.94, rainFactor);
    roadMat.clearcoatRoughness = THREE.MathUtils.lerp(0.25, 0.06, rainFactor);
  };

  return { terrainMesh, roadMesh, waterMesh, mudPoolsMesh, propsGroup, setWetness };
}
