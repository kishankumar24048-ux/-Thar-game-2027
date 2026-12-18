import * as THREE from 'three';
import { SurfaceType } from './types';
import { ProceduralTextures } from './textures';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: THREE.Color;
}

const MAX_PARTICLES = 220;
const MAX_TRACKS = 260;
const MAX_RAIN = 520;

export interface EffectsSystem {
  spawnWheelSpray: (
    wx: number,
    wy: number,
    wz: number,
    vx: number,
    vy: number,
    vz: number,
    surface: SurfaceType,
    intensity: number
  ) => void;
  addTireTrack: (x: number, y: number, z: number, yaw: number, surface: SurfaceType, opacity: number) => void;
  update: (dt: number, playerX?: number, playerY?: number, playerZ?: number, rainFactor?: number) => void;
  dispose: () => void;
}

export function createEffectsSystem(scene: THREE.Scene, textures: ProceduralTextures): EffectsSystem {
  // 1. Pooled Mud/Dust/Water Splash Particles (InstancedMesh)
  const partGeo = new THREE.DodecahedronGeometry(0.14, 0);
  const partMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.05,
  });
  const partInst = new THREE.InstancedMesh(partGeo, partMat, MAX_PARTICLES);
  partInst.frustumCulled = false;

  const particles: Particle[] = [];
  const dummy = new THREE.Object3D();
  const cMud = new THREE.Color('#382414');
  const cDirt = new THREE.Color('#8c6d4d');
  const cWater = new THREE.Color('#c7e6f5');
  const cGrass = new THREE.Color('#4a5d32');

  for (let i = 0; i < MAX_PARTICLES; i++) {
    particles.push({
      active: false,
      x: 0,
      y: -999,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 1,
      size: 1,
      color: new THREE.Color(),
    });
    dummy.position.set(0, -999, 0);
    dummy.scale.setScalar(0.001);
    dummy.updateMatrix();
    partInst.setMatrixAt(i, dummy.matrix);
    partInst.setColorAt(i, cMud);
  }
  partInst.instanceMatrix.needsUpdate = true;
  if (partInst.instanceColor) partInst.instanceColor.needsUpdate = true;
  scene.add(partInst);

  // 2. Pooled Tire Track Decals (InstancedMesh)
  const trackGeo = new THREE.PlaneGeometry(0.32, 0.72);
  trackGeo.rotateX(-Math.PI / 2);
  const trackMat = new THREE.MeshBasicMaterial({
    map: textures.mudTrack,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const trackInst = new THREE.InstancedMesh(trackGeo, trackMat, MAX_TRACKS);
  trackInst.frustumCulled = false;
  for (let i = 0; i < MAX_TRACKS; i++) {
    dummy.position.set(0, -999, 0);
    dummy.scale.setScalar(0.001);
    dummy.updateMatrix();
    trackInst.setMatrixAt(i, dummy.matrix);
    trackInst.setColorAt(i, cMud);
  }
  trackInst.instanceMatrix.needsUpdate = true;
  if (trackInst.instanceColor) trackInst.instanceColor.needsUpdate = true;
  scene.add(trackInst);

  // 3. Instanced 3D Rain Streaks around Player
  const rainGeo = new THREE.BoxGeometry(0.025, 0.95, 0.025);
  const rainMat = new THREE.MeshBasicMaterial({
    color: 0xdbeafe,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const rainInst = new THREE.InstancedMesh(rainGeo, rainMat, MAX_RAIN);
  rainInst.frustumCulled = false;
  rainInst.visible = false;

  const rainOffsets: Array<{ ox: number; oy: number; oz: number; speed: number }> = [];
  for (let i = 0; i < MAX_RAIN; i++) {
    rainOffsets.push({
      ox: (Math.random() - 0.5) * 46,
      oy: Math.random() * 20,
      oz: (Math.random() - 0.5) * 46,
      speed: 22 + Math.random() * 9,
    });
  }
  scene.add(rainInst);

  let particleCursor = 0;
  let trackCursor = 0;
  const _col = new THREE.Color();

  return {
    spawnWheelSpray: (wx, wy, wz, vx, vy, vz, surface, intensity) => {
      if (intensity <= 0.05) return;
      const count = surface === 'mud' || surface === 'water' ? 2 : 1;
      for (let c = 0; c < count; c++) {
        const p = particles[particleCursor];
        particleCursor = (particleCursor + 1) % MAX_PARTICLES;

        p.active = true;
        p.x = wx + (Math.random() - 0.5) * 0.25;
        p.y = wy + 0.08;
        p.z = wz + (Math.random() - 0.5) * 0.25;
        p.vx = vx + (Math.random() - 0.5) * 2.2 * intensity;
        p.vy = vy + (1.6 + Math.random() * 2.6) * intensity;
        p.vz = vz + (Math.random() - 0.5) * 2.2 * intensity;
        p.life = 0;
        p.maxLife = surface === 'mud' ? 0.55 + Math.random() * 0.35 : 0.4 + Math.random() * 0.25;
        p.size = (surface === 'mud' ? 0.7 : 0.5) + Math.random() * 0.65 * intensity;

        if (surface === 'mud') p.color.copy(cMud);
        else if (surface === 'water') p.color.copy(cWater);
        else if (surface === 'grass') p.color.copy(cGrass);
        else p.color.copy(cDirt);
      }
    },

    addTireTrack: (x, y, z, yaw, surface, opacity) => {
      const idx = trackCursor;
      trackCursor = (trackCursor + 1) % MAX_TRACKS;

      dummy.position.set(x, y + 0.035, z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      trackInst.setMatrixAt(idx, dummy.matrix);

      if (surface === 'mud') _col.set('#26170b');
      else if (surface === 'water') _col.set('#37494f');
      else _col.set('#4c3825');
      _col.multiplyScalar(0.75 + opacity * 0.25);
      trackInst.setColorAt(idx, _col);
      trackInst.instanceMatrix.needsUpdate = true;
      if (trackInst.instanceColor) trackInst.instanceColor.needsUpdate = true;
    },

    update: (dt, playerX = 0, playerY = 1.5, playerZ = 0, rainFactor = 0) => {
      let dirty = false;
      for (let i = 0; i < MAX_PARTICLES; i++) {
        const p = particles[i];
        if (!p.active) continue;
        dirty = true;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          dummy.position.set(0, -999, 0);
          dummy.scale.setScalar(0.001);
          dummy.updateMatrix();
          partInst.setMatrixAt(i, dummy.matrix);
          continue;
        }
        p.vy -= 11.5 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;

        const t = p.life / p.maxLife;
        const s = p.size * (1 - t * 0.65);
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(p.life * 6, p.life * 4, 0);
        dummy.scale.setScalar(Math.max(0.01, s));
        dummy.updateMatrix();
        partInst.setMatrixAt(i, dummy.matrix);
        partInst.setColorAt(i, p.color);
      }
      if (dirty) {
        partInst.instanceMatrix.needsUpdate = true;
        if (partInst.instanceColor) partInst.instanceColor.needsUpdate = true;
      }

      // Rain Drops Update
      if (rainFactor > 0.03) {
        rainInst.visible = true;
        rainMat.opacity = 0.44 * rainFactor;
        for (let i = 0; i < MAX_RAIN; i++) {
          const r = rainOffsets[i];
          r.oy -= r.speed * dt;
          r.ox -= 2.6 * dt;
          if (r.oy < -1.5) {
            r.oy = 18 + Math.random() * 4;
            r.ox = (Math.random() - 0.5) * 46;
            r.oz = (Math.random() - 0.5) * 46;
          }
          dummy.position.set(playerX + r.ox, playerY + r.oy, playerZ + r.oz);
          dummy.rotation.set(0.04, 0, -0.11);
          dummy.scale.set(1, 0.75 + rainFactor * 0.45, 1);
          dummy.updateMatrix();
          rainInst.setMatrixAt(i, dummy.matrix);
        }
        rainInst.instanceMatrix.needsUpdate = true;
      } else {
        rainInst.visible = false;
      }
    },

    dispose: () => {
      partGeo.dispose();
      partMat.dispose();
      trackGeo.dispose();
      trackMat.dispose();
      rainGeo.dispose();
      rainMat.dispose();
    },
  };
}
