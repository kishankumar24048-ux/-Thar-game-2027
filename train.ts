import * as THREE from 'three';
import { RAIL_RX, RAIL_RZ, RAIL_Y } from './terrain';
import { TrafficCollider } from './traffic';

export interface TrainSystemRig {
  group: THREE.Group;
  colliders: TrafficCollider[];
  update: (
    dt: number,
    elapsed: number,
    playerX: number,
    playerZ: number,
    onHorn?: () => void
  ) => void;
  getHeadBlip: () => { x: number; z: number; yaw: number };
  setNightFactor: (nightFactor: number) => void;
  dispose: () => void;
}

const RAIL_SAMPLES = 480;

function sampleRailPose(theta: number): { x: number; z: number; yaw: number } {
  const x = Math.cos(theta) * RAIL_RX;
  const z = Math.sin(theta) * RAIL_RZ;
  // Moving counter-clockwise (increasing theta -> tangent (-RX*sin, +RZ*cos))
  const tx = -Math.sin(theta) * RAIL_RX;
  const tz = Math.cos(theta) * RAIL_RZ;
  const yaw = Math.atan2(tx, tz);
  return { x, z, yaw };
}

function buildRailStrip(offset: number, halfWidth: number, yOffset: number, mat: THREE.Material): THREE.Mesh {
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= RAIL_SAMPLES; i++) {
    const th = (i / RAIL_SAMPLES) * Math.PI * 2;
    const cx = Math.cos(th) * RAIL_RX;
    const cz = Math.sin(th) * RAIL_RZ;
    const tx = -Math.sin(th) * RAIL_RX;
    const tz = Math.cos(th) * RAIL_RZ;
    const len = Math.hypot(tx, tz) || 1;
    const rx = tz / len;
    const rz = -tx / len;

    const ax = cx + rx * (offset - halfWidth);
    const az = cz + rz * (offset - halfWidth);
    const bx = cx + rx * (offset + halfWidth);
    const bz = cz + rz * (offset + halfWidth);

    positions.push(ax, RAIL_Y + yOffset, az);
    positions.push(bx, RAIL_Y + yOffset, bz);
  }

  for (let i = 0; i < RAIL_SAMPLES; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, c, b, b, c, d);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

export function createTrainSystem(): TrainSystemRig {
  const group = new THREE.Group();

  // 1. Gravel Ballast Bed + Twin Steel Rails + Instanced Wooden Sleepers
  const ballastMat = new THREE.MeshStandardMaterial({
    color: 0x4b4742,
    roughness: 0.95,
    metalness: 0.04,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.28,
    metalness: 0.88,
  });
  const sleeperMat = new THREE.MeshStandardMaterial({
    color: 0x4a3423,
    roughness: 0.9,
  });

  group.add(buildRailStrip(0, 2.35, 0.02, ballastMat));
  group.add(buildRailStrip(-0.82, 0.09, 0.14, railMat));
  group.add(buildRailStrip(0.82, 0.09, 0.14, railMat));

  const sleeperCount = 420;
  const sleeperGeo = new THREE.BoxGeometry(2.65, 0.09, 0.34);
  const sleeperInst = new THREE.InstancedMesh(sleeperGeo, sleeperMat, sleeperCount);
  sleeperInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < sleeperCount; i++) {
    const th = (i / sleeperCount) * Math.PI * 2;
    const pose = sampleRailPose(th);
    dummy.position.set(pose.x, RAIL_Y + 0.06, pose.z);
    dummy.rotation.set(0, pose.yaw, 0);
    dummy.updateMatrix();
    sleeperInst.setMatrixAt(i, dummy.matrix);
  }
  sleeperInst.instanceMatrix.needsUpdate = true;
  sleeperInst.computeBoundingSphere();
  group.add(sleeperInst);

  // 2. 4 Flashing Indian Highway Level Crossings: (±RAIL_RX, 0) & (0, ±RAIL_RZ)
  const crossingLights: THREE.Mesh[] = [];
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });
  const darkPoleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
  const redBeaconMatA = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 0.2,
  });
  const redBeaconMatB = redBeaconMatA.clone();

  const crossings = [
    { x: RAIL_RX, z: 0, rotY: Math.PI / 2, roadHalfW: 10.6 },
    { x: -RAIL_RX, z: 0, rotY: Math.PI / 2, roadHalfW: 10.6 },
    { x: 0, z: RAIL_RZ, rotY: 0, roadHalfW: 7.4 },
    { x: 0, z: -RAIL_RZ, rotY: 0, roadHalfW: 7.4 },
  ];

  for (const cr of crossings) {
    const cg = new THREE.Group();
    cg.position.set(cr.x, RAIL_Y, cr.z);
    cg.rotation.y = cr.rotY;

    for (const sideTrack of [-1, 1]) {
      for (const sideRoad of [-1, 1]) {
        const px = sideRoad * cr.roadHalfW;
        const pz = sideTrack * 3.4;

        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 3.6, 8), poleMat);
        post.position.set(px, 1.8, pz);
        post.castShadow = true;
        cg.add(post);

        const crossbuck = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.22, 0.08), darkPoleMat);
        crossbuck.position.set(px, 3.05, pz);
        crossbuck.rotation.z = 0.55;
        const crossbuck2 = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.22, 0.08), darkPoleMat);
        crossbuck2.position.set(px, 3.05, pz);
        crossbuck2.rotation.z = -0.55;
        cg.add(crossbuck, crossbuck2);

        const lampL = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), redBeaconMatA);
        lampL.position.set(px - 0.26, 2.55, pz);
        const lampR = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), redBeaconMatB);
        lampR.position.set(px + 0.26, 2.55, pz);
        cg.add(lampL, lampR);
        crossingLights.push(lampL, lampR);
      }
    }
    group.add(cg);
  }

  // 3. Detailed 5-Car Indian Express Train (WAP-7 Style Locomotive + 4 Passenger Coaches)
  const locoRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.4 });
  const locoCreamMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.38, metalness: 0.2 });
  const coachBlueMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.38, metalness: 0.3 });
  const coachStripeMat = new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.32 });
  const bogieMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.72, metalness: 0.5 });
  const trainWheelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.35, metalness: 0.85 });
  const trainGlassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: 0xfef3c7,
    emissiveIntensity: 0.2,
    roughness: 0.2,
  });
  const headLampMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfef08a,
    emissiveIntensity: 2.2,
  });

  const trainWheels: THREE.Mesh[] = [];

  const addBogies = (carGroup: THREE.Group, len: number) => {
    for (const bz of [-len * 0.3, len * 0.3]) {
      const bogie = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.45, 2.6), bogieMat);
      bogie.position.set(0, 0.56, bz);
      carGroup.add(bogie);
      for (const wz of [-0.75, 0.75]) {
        for (const wx of [-0.88, 0.88]) {
          const wg = new THREE.CylinderGeometry(0.42, 0.42, 0.16, 12);
          wg.rotateZ(Math.PI / 2);
          const wMesh = new THREE.Mesh(wg, trainWheelMat);
          wMesh.position.set(wx, 0.42, bz + wz);
          carGroup.add(wMesh);
          trainWheels.push(wMesh);
        }
      }
    }
  };

  // Locomotive (13.2m long)
  const locoGroup = new THREE.Group();
  const locoShell = new THREE.Mesh(new THREE.BoxGeometry(2.86, 2.85, 12.8), locoCreamMat);
  locoShell.position.set(0, 2.25, 0);
  locoShell.castShadow = true;
  const locoRedBand = new THREE.Mesh(new THREE.BoxGeometry(2.90, 0.95, 12.86), locoRedMat);
  locoRedBand.position.set(0, 1.35, 0);
  const locoNoseFront = new THREE.Mesh(new THREE.BoxGeometry(2.78, 2.35, 1.2), locoRedMat);
  locoNoseFront.position.set(0, 2.0, 6.4);
  const locoWs = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.65, 0.12), trainGlassMat);
  locoWs.position.set(0, 2.75, 6.96);
  const locoHeadlight = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.15, 14), headLampMat);
  locoHeadlight.rotation.x = Math.PI / 2;
  locoHeadlight.position.set(0, 2.15, 7.02);
  const cowCatcher = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.45, 0.75), bogieMat);
  cowCatcher.position.set(0, 0.72, 6.7);
  const panto = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.45, 1.6), bogieMat);
  panto.position.set(0, 3.88, -2.5);
  locoGroup.add(locoShell, locoRedBand, locoNoseFront, locoWs, locoHeadlight, cowCatcher, panto);
  addBogies(locoGroup, 12.2);

  const locoSpot = new THREE.SpotLight(0xfff4d6, 22, 65, 0.52, 0.5, 1.3);
  locoSpot.position.set(0, 2.15, 7.1);
  locoSpot.target.position.set(0, 0.5, 28);
  locoGroup.add(locoSpot, locoSpot.target);

  group.add(locoGroup);

  const cars: Array<{ group: THREE.Group; arcLag: number; radius: number }> = [
    { group: locoGroup, arcLag: 0, radius: 2.3 },
  ];

  // 4 Passenger Coaches behind the Locomotive
  for (let c = 1; c <= 4; c++) {
    const cg = new THREE.Group();
    const coachBody = new THREE.Mesh(new THREE.BoxGeometry(2.86, 2.75, 12.6), coachBlueMat);
    coachBody.position.set(0, 2.22, 0);
    coachBody.castShadow = true;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.66, 0.35, 12.4), bogieMat);
    roof.position.set(0, 3.72, 0);
    const windowBand = new THREE.Mesh(new THREE.BoxGeometry(2.90, 0.62, 11.4), trainGlassMat);
    windowBand.position.set(0, 2.45, 0);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.90, 0.28, 12.62), coachStripeMat);
    stripe.position.set(0, 1.72, 0);
    cg.add(coachBody, roof, windowBand, stripe);
    addBogies(cg, 12.0);
    group.add(cg);

    cars.push({
      group: cg,
      arcLag: c * 13.8, // 13.8m spacing per coach along loop (~1580m circumference)
      radius: 2.2,
    });
  }

  // Colliders cover front/back of each long railway car for accurate train-car collisions
  const colliders: TrafficCollider[] = [];
  for (let i = 0; i < cars.length * 2; i++) {
    colliders.push({ x: 9999, z: 9999, radius: 2.2, vx: 0, vz: 0, yaw: 0 });
  }

  const loopCircumference = Math.PI * (RAIL_RX + RAIL_RZ);
  const trainSpeedMs = 21.5; // ~77 km/h express train!
  let headTheta = 0.35;
  let hornCooldown = 0;
  let headBlip = { x: RAIL_RX, z: 0, yaw: 0 };

  return {
    group,
    colliders,
    getHeadBlip: () => headBlip,
    setNightFactor: (nightFactor: number) => {
      trainGlassMat.emissiveIntensity = 0.15 + nightFactor * 1.15;
      locoSpot.intensity = 10 + nightFactor * 38;
      headLampMat.emissiveIntensity = 1.6 + nightFactor * 1.6;
    },
    update: (dt, elapsed, playerX, playerZ, onHorn) => {
      const dTheta = (trainSpeedMs * dt) / ((RAIL_RX + RAIL_RZ) * 0.5);
      headTheta = (headTheta + dTheta) % (Math.PI * 2);

      // Flash alternating level crossing red beacons faster when train approaches
      const blink = Math.sin(elapsed * 8.5) > 0;
      redBeaconMatA.emissiveIntensity = blink ? 2.8 : 0.15;
      redBeaconMatB.emissiveIntensity = blink ? 0.15 : 2.8;

      let colIdx = 0;
      for (let i = 0; i < cars.length; i++) {
        const car = cars[i];
        const carTheta = headTheta - (car.arcLag / loopCircumference) * Math.PI * 2;
        const pose = sampleRailPose(carTheta);
        car.group.position.set(pose.x, RAIL_Y, pose.z);
        car.group.rotation.set(0, pose.yaw, 0);

        const sinY = Math.sin(pose.yaw);
        const cosY = Math.cos(pose.yaw);
        const vx = sinY * trainSpeedMs;
        const vz = cosY * trainSpeedMs;

        if (i === 0) {
          headBlip = { x: pose.x, z: pose.z, yaw: pose.yaw };
          if (hornCooldown > 0) hornCooldown -= dt;
          const dPlayer = Math.hypot(pose.x - playerX, pose.z - playerZ);
          if (dPlayer < 75 && hornCooldown <= 0) {
            hornCooldown = 5.5;
            onHorn?.();
          }
        }

        // Front & rear sphere colliders along the 12.6m train coach body
        for (const endOff of [3.2, -3.2]) {
          const c = colliders[colIdx++];
          c.x = pose.x + sinY * endOff;
          c.z = pose.z + cosY * endOff;
          c.radius = car.radius;
          c.vx = vx;
          c.vz = vz;
          c.yaw = pose.yaw;
        }
      }

      const wRot = (trainSpeedMs / 0.42) * dt;
      for (let i = 0; i < trainWheels.length; i++) {
        trainWheels[i].rotation.x += wRot;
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
