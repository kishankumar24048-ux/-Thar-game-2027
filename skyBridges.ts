import * as THREE from 'three';
import { sampleTerrain } from './terrain';

export interface SkyBridgeSegment {
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  width: number;
  gap?: boolean;
}

export interface SkyBridgeCourse {
  id: string;
  name: string;
  startX: number;
  startZ: number;
  startYaw: number;
  finishX: number;
  finishY: number;
  finishZ: number;
  rewardCoins: number;
  segments: SkyBridgeSegment[];
}

interface CourseWaypoint {
  dx: number;   // forward from base along startYaw (meters)
  lat: number;  // lateral right/left offset (meters)
  alt: number;  // height above base terrain (meters)
  width: number;
  gap?: boolean;
}

function compileCourse(
  id: string,
  name: string,
  startX: number,
  startZ: number,
  startYaw: number,
  rewardCoins: number,
  waypoints: CourseWaypoint[]
): SkyBridgeCourse {
  const baseH = sampleTerrain(startX, startZ).height;
  const sinY = Math.sin(startYaw);
  const cosY = Math.cos(startYaw);
  // Right vector perpendicular to forward (sinY, cosY)
  const rightX = cosY;
  const rightZ = -sinY;

  const toWorld = (wp: CourseWaypoint) => ({
    x: startX + sinY * wp.dx + rightX * wp.lat,
    y: baseH + wp.alt,
    z: startZ + cosY * wp.dx + rightZ * wp.lat,
  });

  const segments: SkyBridgeSegment[] = [];
  for (let i = 0; i < waypoints.length - 1; i++) {
    const p0 = toWorld(waypoints[i]);
    const p1 = toWorld(waypoints[i + 1]);
    segments.push({
      x0: p0.x,
      y0: p0.y,
      z0: p0.z,
      x1: p1.x,
      y1: p1.y,
      z1: p1.z,
      width: waypoints[i + 1].width,
      gap: waypoints[i + 1].gap,
    });
  }

  const last = toWorld(waypoints[waypoints.length - 1]);
  return {
    id,
    name,
    startX,
    startZ,
    startYaw,
    finishX: last.x,
    finishY: last.y,
    finishZ: last.z,
    rewardCoins,
    segments,
  };
}

// 6 Thrilling Narrow Sky Bridge Tasks across the open-world map!
export const SKY_BRIDGE_COURSES: SkyBridgeCourse[] = [
  // 1. East Sky Walk Ridge (Straight climb + subtle bend, wide ramp -> narrow 2.75m sky deck)
  compileCourse('sky_east', 'Sky Walk Ridge', 214, 34, 0.25, 2000, [
    { dx: 0, lat: 0, alt: 0.02, width: 4.0 },
    { dx: 26, lat: 0, alt: 7.5, width: 3.4 },
    { dx: 54, lat: 0, alt: 14.5, width: 2.85 },
    { dx: 82, lat: 6, alt: 16.5, width: 2.75 },
    { dx: 112, lat: 14, alt: 16.5, width: 2.85 },
  ]),

  // 2. Twin Turn Skyway (West side S-bend high above hills)
  compileCourse('sky_west', 'Twin Turn Skyway', -214, 30, -0.35, 2500, [
    { dx: 0, lat: 0, alt: 0.02, width: 4.0 },
    { dx: 28, lat: 0, alt: 9.0, width: 3.2 },
    { dx: 58, lat: -8, alt: 17.0, width: 2.65 },
    { dx: 88, lat: 8, alt: 18.5, width: 2.60 },
    { dx: 118, lat: 2, alt: 19.5, width: 2.80 },
  ]),

  // 3. Cloud Zig-Zag Bridge (North sector dog-leg turns at 22m height)
  compileCourse('sky_north', 'Cloud Zig-Zag Bridge', 38, 206, 0.55, 2800, [
    { dx: 0, lat: 0, alt: 0.02, width: 4.0 },
    { dx: 28, lat: 0, alt: 10.0, width: 3.2 },
    { dx: 56, lat: 10, alt: 18.0, width: 2.60 },
    { dx: 86, lat: -10, alt: 21.0, width: 2.55 },
    { dx: 118, lat: 6, alt: 22.5, width: 2.75 },
  ]),

  // 4. River Tightrope Crossing (Ultra-narrow 2.45m beam high over southern creek!)
  compileCourse('sky_south', 'River Tightrope Bridge', -34, -206, Math.PI - 0.35, 3000, [
    { dx: 0, lat: 0, alt: 0.02, width: 4.0 },
    { dx: 30, lat: 0, alt: 10.5, width: 3.1 },
    { dx: 64, lat: 0, alt: 19.5, width: 2.45 },
    { dx: 102, lat: 0, alt: 20.5, width: 2.45 },
    { dx: 130, lat: -6, alt: 20.5, width: 2.85 },
  ]),

  // 5. SE Sky Gap Daredevil (High climb + mid-air sky jump gap onto floating landing strip)
  compileCourse('sky_gap', 'Sky Gap Daredevil', 278, -135, -0.75, 3200, [
    { dx: 0, lat: 0, alt: 0.02, width: 4.0 },
    { dx: 32, lat: 0, alt: 12.0, width: 3.3 },
    { dx: 64, lat: 0, alt: 22.5, width: 2.85 },
    { dx: 76, lat: 0, alt: 22.0, width: 2.85, gap: true }, // 12m thrilling sky jump!
    { dx: 104, lat: 0, alt: 23.0, width: 3.4 },
    { dx: 134, lat: 7, alt: 24.5, width: 2.65 },
  ]),

  // 6. NW Himalayan Sky Helix (Highest 30m multi-turn climb in the sky!)
  compileCourse('sky_helix', 'Himalayan Mega Skyway', -278, -145, 0.85, 3500, [
    { dx: 0, lat: 0, alt: 0.02, width: 4.0 },
    { dx: 30, lat: 0, alt: 10.5, width: 3.3 },
    { dx: 62, lat: 12, alt: 20.5, width: 2.75 },
    { dx: 92, lat: 24, alt: 26.5, width: 2.60 },
    { dx: 122, lat: 12, alt: 29.5, width: 2.55 },
    { dx: 150, lat: -4, alt: 30.5, width: 2.95 },
  ]),
];

export interface SkyBridgeSampleResult {
  onDeck: boolean;
  height: number;
  slopeRatio: number;
  courseIndex: number;
}

/**
 * Checks if world point (wx, wy, wz) is supported by any elevated sky-bridge plank.
 * Compares wy vertically against deck height so cars driving UNDER a sky bridge never snap upward.
 */
export function sampleSkyBridgeSurface(wx: number, wy: number, wz: number): SkyBridgeSampleResult {
  let bestHeight = -999;
  let bestSlope = 0;
  let bestCourse = -1;
  let hit = false;

  for (let c = 0; c < SKY_BRIDGE_COURSES.length; c++) {
    const segs = SKY_BRIDGE_COURSES[c].segments;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (s.gap) continue;

      const sx = s.x1 - s.x0;
      const sz = s.z1 - s.z0;
      const lenSq = sx * sx + sz * sz;
      if (lenSq < 0.01) continue;

      const dx = wx - s.x0;
      const dz = wz - s.z0;
      const tRaw = (dx * sx + dz * sz) / lenSq;
      if (tRaw < -0.02 || tRaw > 1.02) continue;
      const t = Math.max(0, Math.min(1, tRaw));

      const px = s.x0 + sx * t;
      const pz = s.z0 + sz * t;
      const latDist = Math.hypot(wx - px, wz - pz);

      if (latDist <= s.width * 0.5) {
        const deckY = s.y0 + (s.y1 - s.y0) * t;
        // Only engage deck if vehicle/wheel is near or slightly above/below deck level
        if (wy >= deckY - 1.55 && wy <= deckY + 2.8) {
          if (!hit || deckY > bestHeight) {
            hit = true;
            bestHeight = deckY;
            bestSlope = Math.max(0, (s.y1 - s.y0) / Math.sqrt(lenSq));
            bestCourse = c;
          }
        }
      }
    }
  }

  return {
    onDeck: hit,
    height: bestHeight,
    slopeRatio: bestSlope,
    courseIndex: bestCourse,
  };
}

export interface SkyBridgeRuntime {
  courseIndex: number;
  course: SkyBridgeCourse;
  finishPortal: THREE.Mesh;
  completed: boolean;
  cooldownSec: number;
}

export interface SkyBridgeWorldRig {
  group: THREE.Group;
  courses: SkyBridgeRuntime[];
  update: (dt: number, elapsed: number) => void;
  markCompleted: (idx: number) => void;
  dispose: () => void;
}

export function buildSkyBridgeWorld(): SkyBridgeWorldRig {
  const group = new THREE.Group();
  const courses: SkyBridgeRuntime[] = [];

  const deckMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.58,
    metalness: 0.35,
  });
  const centerStripeMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xeab308,
    emissiveIntensity: 0.45,
  });
  const edgeGlowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.25,
    roughness: 0.25,
  });
  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.72,
    metalness: 0.4,
  });

  for (let c = 0; c < SKY_BRIDGE_COURSES.length; c++) {
    const course = SKY_BRIDGE_COURSES[c];
    const cGroup = new THREE.Group();

    // Glowing Sky Entrance Pillar & Ground Entry Ring so every sky bridge is easy to spot
    const baseH = sampleTerrain(course.startX, course.startZ).height;
    const entryBeaconMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.35,
      transparent: true,
      opacity: 0.38,
    });
    const entryPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.55, 22, 10), entryBeaconMat);
    entryPillar.position.set(course.startX, baseH + 11, course.startZ);
    cGroup.add(entryPillar);

    for (let i = 0; i < course.segments.length; i++) {
      const seg = course.segments[i];
      if (seg.gap) continue;

      const dx = seg.x1 - seg.x0;
      const dy = seg.y1 - seg.y0;
      const dz = seg.z1 - seg.z0;
      const horizLen = Math.hypot(dx, dz);
      const len3d = Math.hypot(horizLen, dy);
      const mx = (seg.x0 + seg.x1) * 0.5;
      const my = (seg.y0 + seg.y1) * 0.5;
      const mz = (seg.z0 + seg.z1) * 0.5;
      const yaw = Math.atan2(dx, dz);
      const slopePitch = Math.atan2(dy, horizLen);

      const plankGroup = new THREE.Group();
      plankGroup.position.set(mx, my, mz);
      plankGroup.rotation.order = 'YXZ';
      plankGroup.rotation.y = yaw;
      plankGroup.rotation.x = -slopePitch;

      // Narrow elevated road plank (thin visual deck right below top driving surface y=0)
      const deckMesh = new THREE.Mesh(new THREE.BoxGeometry(seg.width, 0.32, len3d + 0.55), deckMat);
      deckMesh.position.y = -0.16;
      deckMesh.castShadow = true;
      deckMesh.receiveShadow = true;
      plankGroup.add(deckMesh);

      // Center white/yellow guide strip so driver can aim wheels cleanly
      const centerLine = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, len3d + 0.35), centerStripeMat);
      centerLine.position.y = 0.015;
      plankGroup.add(centerLine);

      // Thin low glowing edge curbs (no blocking guardrails — mistake = fall off!)
      for (const side of [-1, 1]) {
        const edgeGlow = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, len3d + 0.4), edgeGlowMat);
        edgeGlow.position.set(side * (seg.width * 0.5 - 0.06), 0.01, 0);
        plankGroup.add(edgeGlow);
      }
      cGroup.add(plankGroup);

      // Tall concrete support column under segment ends (above ground ramp)
      if (i >= 1) {
        const groundY = sampleTerrain(seg.x1, seg.z1).height;
        const colH = Math.max(1, seg.y1 - groundY);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.68, colH, 10), pillarMat);
        col.position.set(seg.x1, groundY + colH * 0.5 - 0.2, seg.z1);
        cGroup.add(col);
      }
    }

    // Finish Goal Portal Arch at the end of the Sky Bridge!
    const lastSeg = course.segments[course.segments.length - 1];
    const finishYaw = Math.atan2(lastSeg.x1 - lastSeg.x0, lastSeg.z1 - lastSeg.z0);
    const portalMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.7,
      roughness: 0.2,
    });
    const finishPortal = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.24, 12, 30), portalMat);
    finishPortal.position.set(course.finishX, course.finishY + 2.2, course.finishZ);
    finishPortal.rotation.y = finishYaw;
    cGroup.add(finishPortal);

    // Floating Goal Checkered Platform pad
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 0.22, 20), centerStripeMat);
    pad.position.set(course.finishX, course.finishY - 0.09, course.finishZ);
    cGroup.add(pad);

    group.add(cGroup);
    courses.push({
      courseIndex: c,
      course,
      finishPortal,
      completed: false,
      cooldownSec: 0,
    });
  }

  return {
    group,
    courses,
    update: (dt: number, elapsed: number) => {
      for (let i = 0; i < courses.length; i++) {
        const cr = courses[i];
        cr.finishPortal.rotation.z = elapsed * 0.85;
        cr.finishPortal.position.y = cr.course.finishY + 2.25 + Math.sin(elapsed * 2.5 + i) * 0.2;
        if (cr.cooldownSec > 0) {
          cr.cooldownSec = Math.max(0, cr.cooldownSec - dt);
        }
      }
    },
    markCompleted: (idx: number) => {
      const cr = courses[idx];
      if (!cr) return;
      cr.completed = true;
      cr.cooldownSec = 10;
      const mat = cr.finishPortal.material as THREE.MeshStandardMaterial;
      mat.color.setHex(0x22c55e);
      mat.emissive.setHex(0x16a34a);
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
