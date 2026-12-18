import * as THREE from 'three';
import { sampleTerrain } from './terrain';

export interface StuntRampDef {
  id: string;
  label: string;
  x: number;
  z: number;
  yaw: number;      // Direction vehicle travels UP the ramp
  width: number;
  length: number;
  height: number;
  ringDistAhead: number;
  ringHeight: number;
  rewardCoins: number;
}

export const STUNT_RAMPS: StuntRampDef[] = [
  {
    id: 'hw_east_ramp',
    label: '4-Lane Express Launch',
    x: 88,
    z: -4.8,
    yaw: -Math.PI / 2, // Westbound on right lane of 4-lane highway
    width: 4.8,
    length: 14.5,
    height: 2.9,
    ringDistAhead: 17.5,
    ringHeight: 4.6,
    rewardCoins: 1000,
  },
  {
    id: 'hw_west_ramp',
    label: 'Highway Turbo Ramp',
    x: -88,
    z: 4.8,
    yaw: Math.PI / 2, // Eastbound on right lane of 4-lane highway
    width: 4.8,
    length: 14.5,
    height: 2.9,
    ringDistAhead: 17.5,
    ringHeight: 4.6,
    rewardCoins: 1000,
  },
  {
    id: 'creek_jump',
    label: 'Creek River Mega Jump',
    x: -115,
    z: -74,
    yaw: Math.PI, // Southbound jumping toward creek
    width: 5.6,
    length: 15.0,
    height: 3.1,
    ringDistAhead: 18.0,
    ringHeight: 4.8,
    rewardCoins: 1500,
  },
  {
    id: 'north_sky_ramp',
    label: 'North Ridge Sky Ring',
    x: 6,
    z: 102,
    yaw: 0, // Northbound launch
    width: 5.4,
    length: 15.0,
    height: 3.3,
    ringDistAhead: 18.5,
    ringHeight: 5.0,
    rewardCoins: 1500,
  },
  {
    id: 'east_field_ramp',
    label: 'Valley Overlook Stunt',
    x: 118,
    z: 48,
    yaw: Math.PI * 0.25,
    width: 5.4,
    length: 14.0,
    height: 2.8,
    ringDistAhead: 16.5,
    ringHeight: 4.4,
    rewardCoins: 1200,
  },
];

export interface RampSampleResult {
  onRamp: boolean;
  height: number;
  slopeRatio: number;
}

/** Checks if world point (wx, wz) sits on any 3D stunt ramp and returns its surface height */
export function sampleStuntRampSurface(wx: number, wz: number): RampSampleResult {
  for (let i = 0; i < STUNT_RAMPS.length; i++) {
    const r = STUNT_RAMPS[i];
    const dx = wx - r.x;
    const dz = wz - r.z;

    const sinY = Math.sin(r.yaw);
    const cosY = Math.cos(r.yaw);

    // Local forward (along ramp travel direction) & lateral offset
    const localFwd = dx * sinY + dz * cosY;
    const localLat = dx * cosY - dz * sinY;

    const halfL = r.length * 0.5;
    const halfW = r.width * 0.5;

    if (Math.abs(localLat) <= halfW && localFwd >= -halfL && localFwd <= halfL) {
      const t = (localFwd + halfL) / r.length; // 0 at base, 1 at high lip
      const baseY = sampleTerrain(r.x, r.z).height;
      // Smooth curved kicker ramp profile
      const rise = r.height * Math.pow(t, 1.25);
      return {
        onRamp: true,
        height: baseY + rise,
        slopeRatio: r.height / r.length,
      };
    }
  }
  return { onRamp: false, height: -999, slopeRatio: 0 };
}

export interface StuntRingRuntime {
  def: StuntRampDef;
  ringX: number;
  ringY: number;
  ringZ: number;
  ringMesh: THREE.Mesh;
  cooldownSec: number;
}

export interface StuntWorldRig {
  group: THREE.Group;
  rings: StuntRingRuntime[];
  update: (elapsed: number) => void;
  dispose: () => void;
}

export function buildStuntWorld(): StuntWorldRig {
  const group = new THREE.Group();
  const rings: StuntRingRuntime[] = [];

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.45,
    metalness: 0.72,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.65,
    metalness: 0.28,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.45,
    roughness: 0.35,
  });

  for (const r of STUNT_RAMPS) {
    const baseY = sampleTerrain(r.x, r.z).height;

    const rampGroup = new THREE.Group();
    rampGroup.position.set(r.x, baseY, r.z);
    rampGroup.rotation.y = r.yaw;

    // Wedge Ramp Extrusion along local Z (from -halfL to +halfL)
    const halfL = r.length * 0.5;
    const shape = new THREE.Shape();
    shape.moveTo(-halfL, -0.35);
    shape.lineTo(halfL, -0.35);
    shape.lineTo(halfL, r.height);
    shape.lineTo(halfL * 0.4, r.height * 0.34);
    shape.lineTo(-halfL, 0.04);
    shape.closePath();

    const wedgeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: r.width,
      bevelEnabled: false,
    });
    wedgeGeo.rotateY(-Math.PI / 2);
    wedgeGeo.translate(r.width * 0.5, 0, 0);

    const wedgeMesh = new THREE.Mesh(wedgeGeo, deckMat);
    wedgeMesh.castShadow = true;
    wedgeMesh.receiveShadow = true;
    rampGroup.add(wedgeMesh);

    // Side safety rails with glowing amber chevron markers
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.38, r.length * 0.98), steelMat);
      const slopeAng = Math.atan2(r.height, r.length);
      rail.position.set(side * (r.width * 0.5 - 0.1), r.height * 0.5 + 0.12, 0);
      rail.rotation.x = -slopeAng;
      rampGroup.add(rail);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.12, r.length * 0.92), stripeMat);
      stripe.position.set(side * (r.width * 0.5 - 0.1), r.height * 0.5 + 0.25, 0);
      stripe.rotation.x = -slopeAng;
      rampGroup.add(stripe);
    }

    // Center glowing launch arrows on ramp deck
    for (const zOff of [-3.5, 0, 3.5]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.05, 0.45), stripeMat);
      const t = (zOff + halfL) / r.length;
      bar.position.set(0, r.height * Math.pow(t, 1.25) + 0.04, zOff);
      bar.rotation.x = -Math.atan2(r.height, r.length);
      rampGroup.add(bar);
    }

    group.add(rampGroup);

    // Floating Aerial Stunt Ring ahead of ramp lip
    const sinY = Math.sin(r.yaw);
    const cosY = Math.cos(r.yaw);
    const ringX = r.x + sinY * r.ringDistAhead;
    const ringZ = r.z + cosY * r.ringDistAhead;
    const ringY = baseY + r.ringHeight;

    const ringGeo = new THREE.TorusGeometry(3.2, 0.22, 12, 32);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.set(ringX, ringY, ringZ);
    ringMesh.rotation.y = r.yaw;
    group.add(ringMesh);

    rings.push({
      def: r,
      ringX,
      ringY,
      ringZ,
      ringMesh,
      cooldownSec: 0,
    });
  }

  return {
    group,
    rings,
    update: (elapsed: number) => {
      for (let i = 0; i < rings.length; i++) {
        const rg = rings[i];
        rg.ringMesh.position.y = rg.ringY + Math.sin(elapsed * 3.0 + i) * 0.22;
        rg.ringMesh.rotation.z = elapsed * 0.65;
        if (rg.cooldownSec > 0) {
          rg.cooldownSec = Math.max(0, rg.cooldownSec - 0.016);
        }
      }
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
