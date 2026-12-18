import * as THREE from 'three';
import { sampleTerrain, trailRadiusAtAngle } from './terrain';
import { ProceduralTextures } from './textures';

export interface HouseCollider {
  x: number;
  z: number;
  radius: number;
}

export interface VillageStop {
  id: string;
  label: string;
  x: number;
  z: number;
  yaw: number;
}

export interface MissionDef {
  passengerName: string;
  shirtHex: number;
  vestHex: number;
  pickup: VillageStop;
  dropoff: VillageStop;
}

export interface VillageWorldRig {
  group: THREE.Group;
  colliders: HouseCollider[];
  stops: VillageStop[];
  missions: MissionDef[];
  housePositions: Array<{ x: number; z: number }>;
  npcGroup: THREE.Group;
  npcRightArm: THREE.Mesh;
  zoneRing: THREE.Mesh;
  zonePillar: THREE.Mesh;
  setNightFactor: (nightFactor: number) => void;
  updateMissionVisuals: (
    elapsed: number,
    stage: 'pickup' | 'dropoff',
    mission: MissionDef
  ) => void;
}

function createVillageHouse(
  textures: ProceduralTextures,
  wallHex: number,
  roofTintHex: number,
  windowMat: THREE.MeshStandardMaterial,
  hasPorch: boolean
): THREE.Group {
  const house = new THREE.Group();

  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.stoneWallAlbedo,
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.04,
  });

  const plasterMat = new THREE.MeshStandardMaterial({
    color: wallHex,
    roughness: 0.9,
    metalness: 0.02,
  });

  const roofMat = new THREE.MeshStandardMaterial({
    map: textures.roofTileAlbedo,
    color: roofTintHex,
    roughness: 0.78,
    metalness: 0.08,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodAlbedo,
    color: 0x8a6443,
    roughness: 0.85,
  });

  const addS = <T extends THREE.Object3D>(m: T): T => {
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  // 1. Raised Stone Masonry Plinth Foundation (keeps house flush even on slight hill)
  const plinth = addS(new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.9, 5.6), stoneMat));
  plinth.position.set(0, 0.25, 0);
  house.add(plinth);

  // 2. Main Limewashed / Mud-Plaster Walls
  const walls = addS(new THREE.Mesh(new THREE.BoxGeometry(6.2, 2.75, 4.9), plasterMat));
  walls.position.set(0, 2.05, 0);
  house.add(walls);

  // Lower stone wainscot dado band
  const dado = addS(new THREE.Mesh(new THREE.BoxGeometry(6.28, 0.72, 4.98), stoneMat));
  dado.position.set(0, 1.04, 0);
  house.add(dado);

  // 3. Pitched Gable Roof (2 angled tiled roof slopes + triangular gable walls + ridge beam)
  const roofW = 7.1;
  const slopeLen = 3.25;
  const pitchAngle = 0.46;
  const slopeGeo = new THREE.BoxGeometry(roofW, 0.16, slopeLen);

  const roofFront = addS(new THREE.Mesh(slopeGeo, roofMat));
  roofFront.position.set(0, 4.12, 1.38);
  roofFront.rotation.x = pitchAngle;
  house.add(roofFront);

  const roofBack = addS(new THREE.Mesh(slopeGeo, roofMat));
  roofBack.position.set(0, 4.12, -1.38);
  roofBack.rotation.x = -pitchAngle;
  house.add(roofBack);

  // Ridge beam cap
  const ridge = addS(new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.1, 0.18, 0.26), woodMat));
  ridge.position.set(0, 4.86, 0);
  house.add(ridge);

  // Gable end triangles (ExtrudeGeometry)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-2.45, 0);
  gableShape.lineTo(2.45, 0);
  gableShape.lineTo(0, 1.35);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 6.18, bevelEnabled: false });
  gableGeo.rotateY(Math.PI / 2);
  gableGeo.translate(-3.09, 3.42, 0);
  const gableMesh = addS(new THREE.Mesh(gableGeo, plasterMat));
  house.add(gableMesh);

  // Brick/Stone Chimney
  const chimney = addS(new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.3, 0.55), stoneMat));
  chimney.position.set(-1.95, 4.85, -0.75);
  house.add(chimney);

  // 4. Front Wooden Veranda Porch & Timber Pillars
  if (hasPorch) {
    const porchDeck = addS(new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.35, 1.65), stoneMat));
    porchDeck.position.set(0, 0.52, 3.1);
    house.add(porchDeck);

    // Steps down from porch
    const step = addS(new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.22, 0.55), stoneMat));
    step.position.set(0, 0.32, 4.05);
    house.add(step);

    // Wooden porch awning roof
    const awning = addS(new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.12, 1.75), roofMat));
    awning.position.set(0, 3.02, 3.12);
    awning.rotation.x = 0.22;
    house.add(awning);

    // 4 Timber Porch Pillars
    const pillarGeo = new THREE.CylinderGeometry(0.09, 0.11, 2.35, 8);
    for (const px of [-2.95, -1.05, 1.05, 2.95]) {
      const p = addS(new THREE.Mesh(pillarGeo, woodMat));
      p.position.set(px, 1.85, 3.72);
      house.add(p);
    }
  }

  // 5. Front Timber Door & Framed Glowing Windows
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.05, 0.12), woodMat);
  doorFrame.position.set(0, 1.72, 2.46);
  house.add(doorFrame);

  const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.98, 1.92, 0.14), woodMat);
  doorPanel.position.set(0, 1.68, 2.47);
  house.add(doorPanel);

  const addWindow = (wx: number, wy: number, wz: number, rotY = 0) => {
    const wg = new THREE.Group();
    wg.position.set(wx, wy, wz);
    wg.rotation.y = rotY;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.92, 0.12), woodMat);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.72, 0.14), windowMat);
    // Window crossbars
    const barV = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.76, 0.16), woodMat);
    const barH = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.05, 0.16), woodMat);
    wg.add(frame, pane, barV, barH);
    house.add(wg);
  };

  addWindow(-1.95, 2.05, 2.46, 0);
  addWindow(1.95, 2.05, 2.46, 0);
  addWindow(3.11, 2.05, 0.2, Math.PI / 2);
  addWindow(-3.11, 2.05, 0.2, -Math.PI / 2);

  // 6. Rural Courtyard Details: Clay Water Pot (Lathe) & Firewood Stack
  const potPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.16, 0.02),
    new THREE.Vector2(0.24, 0.22),
    new THREE.Vector2(0.14, 0.38),
    new THREE.Vector2(0.17, 0.44),
    new THREE.Vector2(0.12, 0.44),
  ];
  const potMat = new THREE.MeshStandardMaterial({ color: 0x9c4f31, roughness: 0.75 });
  const pot = addS(new THREE.Mesh(new THREE.LatheGeometry(potPts, 14), potMat));
  pot.position.set(1.65, 0.7, 3.25);
  house.add(pot);

  // Low courtyard stone border
  const yardWall = addS(new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.52, 0.32), stoneMat));
  yardWall.position.set(-2.1, 0.26, 4.15);
  house.add(yardWall);

  return house;
}

function createVillagerNPC(): {
  npcGroup: THREE.Group;
  rightArm: THREE.Mesh;
  shirtMat: THREE.MeshStandardMaterial;
  vestMat: THREE.MeshStandardMaterial;
} {
  const npcGroup = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc68b59, roughness: 0.75 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.88 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.85 });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.82 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.85 });

  // Legs
  const legGeo = new THREE.CylinderGeometry(0.085, 0.075, 0.78, 8);
  const legL = new THREE.Mesh(legGeo, pantsMat);
  legL.position.set(0.11, 0.39, 0);
  const legR = new THREE.Mesh(legGeo, pantsMat);
  legR.position.set(-0.11, 0.39, 0);
  legL.castShadow = true;
  legR.castShadow = true;
  npcGroup.add(legL, legR);

  // Torso + Rural Vest
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.24), vestMat);
  torso.position.set(0, 1.04, 0);
  torso.castShadow = true;
  npcGroup.add(torso);

  // Left Arm
  const armGeo = new THREE.CylinderGeometry(0.06, 0.055, 0.52, 8);
  armGeo.translate(0, -0.22, 0);
  const leftArm = new THREE.Mesh(armGeo, shirtMat);
  leftArm.position.set(0.27, 1.26, 0);
  leftArm.rotation.z = 0.14;
  npcGroup.add(leftArm);

  // Waving Right Arm (pivoted at shoulder)
  const rightArm = new THREE.Mesh(armGeo, shirtMat);
  rightArm.position.set(-0.27, 1.26, 0);
  rightArm.rotation.z = -2.4;
  npcGroup.add(rightArm);

  // Head + Rural Cap
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 12), skinMat);
  head.position.set(0, 1.48, 0);
  head.castShadow = true;
  npcGroup.add(head);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.1, 14), capMat);
  cap.position.set(0, 1.59, 0);
  npcGroup.add(cap);

  return { npcGroup, rightArm, shirtMat, vestMat };
}

export function buildVillagesAndMissions(textures: ProceduralTextures): VillageWorldRig {
  const group = new THREE.Group();
  const colliders: HouseCollider[] = [];
  const housePositions: Array<{ x: number; z: number }> = [];

  const windowMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: 0xfbbf24,
    emissiveIntensity: 0.25,
    roughness: 0.2,
  });

  // 5 Scenic Roadside Village Clusters around the large ~1.1km circuit
  const clusterSpecs = [
    {
      id: 'basecamp',
      label: 'Basecamp Village',
      theta: 0.16,
      side: 1,
      houses: [
        { offsetLat: 14.5, offsetAng: -0.035, wall: 0xe7dfd3, roof: 0x9a3412, porch: true },
        { offsetLat: 15.5, offsetAng: 0.045, wall: 0xd6bfa3, roof: 0x78350f, porch: true },
        { offsetLat: 23.0, offsetAng: 0.005, wall: 0xeadbc8, roof: 0x57534e, porch: false },
      ],
    },
    {
      id: 'canyon',
      label: 'Canyon Hamlet',
      theta: 1.32,
      side: -1,
      houses: [
        { offsetLat: 14.5, offsetAng: -0.03, wall: 0xe2d5c1, roof: 0x7f1d1d, porch: true },
        { offsetLat: 15.2, offsetAng: 0.045, wall: 0xcab89e, roof: 0x475569, porch: false },
      ],
    },
    {
      id: 'northridge',
      label: 'North Ridge Basti',
      theta: 2.38,
      side: 1,
      houses: [
        { offsetLat: 14.8, offsetAng: -0.03, wall: 0xe5dccb, roof: 0x9a3412, porch: true },
        { offsetLat: 15.8, offsetAng: 0.04, wall: 0xd6bfa3, roof: 0x334155, porch: true },
      ],
    },
    {
      id: 'creek',
      label: 'Creekside Village',
      theta: -2.14,
      side: 1,
      houses: [
        { offsetLat: 14.8, offsetAng: -0.035, wall: 0xeadbc8, roof: 0x9a3412, porch: true },
        { offsetLat: 15.4, offsetAng: 0.04, wall: 0xd1c4b2, roof: 0x57534e, porch: true },
        { offsetLat: 22.5, offsetAng: 0.005, wall: 0xdcc7a9, roof: 0x7c2d12, porch: false },
      ],
    },
    {
      id: 'pine',
      label: 'Pine Ridge Village',
      theta: -0.82,
      side: 1,
      houses: [
        { offsetLat: 14.6, offsetAng: -0.035, wall: 0xe5dccb, roof: 0x7c2d12, porch: true },
        { offsetLat: 15.6, offsetAng: 0.04, wall: 0xc8bca8, roof: 0x334155, porch: true },
      ],
    },
  ];

  const stops: VillageStop[] = [];

  for (const cluster of clusterSpecs) {
    const stopRad = trailRadiusAtAngle(cluster.theta) + cluster.side * 3.8;
    const sx = Math.cos(cluster.theta) * stopRad;
    const sz = Math.sin(cluster.theta) * stopRad;

    const thetaNext = cluster.theta + 0.03;
    const rNext = trailRadiusAtAngle(thetaNext);
    const yaw = Math.atan2(Math.cos(thetaNext) * rNext - sx, Math.sin(thetaNext) * rNext - sz);

    stops.push({ id: cluster.id, label: cluster.label, x: sx, z: sz, yaw });

    for (const hSpec of cluster.houses) {
      const th = cluster.theta + hSpec.offsetAng;
      const rad = trailRadiusAtAngle(th) + cluster.side * hSpec.offsetLat;
      const hx = Math.cos(th) * rad;
      const hz = Math.sin(th) * rad;
      const hs = sampleTerrain(hx, hz);

      const house = createVillageHouse(
        textures,
        hSpec.wall,
        hSpec.roof,
        windowMat,
        hSpec.porch
      );
      house.position.set(hx, hs.height - 0.15, hz);
      const roadX = Math.cos(th) * trailRadiusAtAngle(th);
      const roadZ = Math.sin(th) * trailRadiusAtAngle(th);
      house.lookAt(roadX, hs.height - 0.15, roadZ);
      group.add(house);

      colliders.push({ x: hx, z: hz, radius: 4.1 });
      housePositions.push({ x: hx, z: hz });
    }
  }

  // 6th Hub: Central Bazaar Chowk near (0, 0) Cross-Roads Roundabout!
  const chowkHouses = [
    { x: 20, z: 20, wall: 0xeadbc8, roof: 0x9a3412, porch: true },
    { x: -20, z: 20, wall: 0xd6bfa3, roof: 0x78350f, porch: true },
    { x: 20, z: -20, wall: 0xe5dccb, roof: 0x334155, porch: true },
    { x: -20, z: -20, wall: 0xcab89e, roof: 0x7f1d1d, porch: false },
  ];
  for (const ch of chowkHouses) {
    const hs = sampleTerrain(ch.x, ch.z);
    const house = createVillageHouse(textures, ch.wall, ch.roof, windowMat, ch.porch);
    house.position.set(ch.x, hs.height - 0.15, ch.z);
    house.lookAt(0, hs.height - 0.15, 0);
    group.add(house);
    colliders.push({ x: ch.x, z: ch.z, radius: 4.1 });
    housePositions.push({ x: ch.x, z: ch.z });
  }
  stops.push({ id: 'chowk', label: 'Central Bazaar Chowk', x: 9.5, z: 9.5, yaw: -Math.PI * 0.75 });

  // Mission Sequence across the big GTA-style map!
  const missions: MissionDef[] = [
    {
      passengerName: 'Ramesh',
      shirtHex: 0xfef3c7,
      vestHex: 0xb45309,
      pickup: stops[0], // Basecamp Village
      dropoff: stops[5], // Central Bazaar Chowk
    },
    {
      passengerName: 'Meena',
      shirtHex: 0xfde68a,
      vestHex: 0x0f766e,
      pickup: stops[5], // Central Bazaar Chowk
      dropoff: stops[3], // Creekside Village
    },
    {
      passengerName: 'Vikram',
      shirtHex: 0xe2e8f0,
      vestHex: 0x991b1b,
      pickup: stops[3], // Creekside Village
      dropoff: stops[4], // Pine Ridge Village
    },
    {
      passengerName: 'Asha',
      shirtHex: 0xfecdd3,
      vestHex: 0x1d4ed8,
      pickup: stops[4], // Pine Ridge Village
      dropoff: stops[1], // Canyon Hamlet
    },
    {
      passengerName: 'Suresh',
      shirtHex: 0xd1fae5,
      vestHex: 0x92400e,
      pickup: stops[1], // Canyon Hamlet
      dropoff: stops[2], // North Ridge Basti
    },
    {
      passengerName: 'Kavita',
      shirtHex: 0xfef08a,
      vestHex: 0xbe123c,
      pickup: stops[2], // North Ridge Basti
      dropoff: stops[0], // Basecamp Village
    },
  ];

  // Animated Waiting Villager NPC + Glowing Pickup/Dropoff Zone Ring
  const { npcGroup, rightArm: npcRightArm, shirtMat, vestMat } = createVillagerNPC();
  group.add(npcGroup);

  const zoneRingGeo = new THREE.RingGeometry(2.6, 3.3, 32);
  zoneRingGeo.rotateX(-Math.PI / 2);
  const zoneRingMat = new THREE.MeshBasicMaterial({
    color: 0x22c55e,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const zoneRing = new THREE.Mesh(zoneRingGeo, zoneRingMat);
  group.add(zoneRing);

  const pillarGeo = new THREE.CylinderGeometry(0.22, 0.42, 11.0, 12, 1, true);
  pillarGeo.translate(0, 5.5, 0);
  const pillarMat = new THREE.MeshBasicMaterial({
    color: 0x22c55e,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const zonePillar = new THREE.Mesh(pillarGeo, pillarMat);
  group.add(zonePillar);

  return {
    group,
    colliders,
    stops,
    missions,
    housePositions,
    npcGroup,
    npcRightArm,
    zoneRing,
    zonePillar,
    setNightFactor: (nightFactor: number) => {
      windowMat.emissiveIntensity = 0.25 + nightFactor * 1.45;
    },
    updateMissionVisuals: (elapsed, stage, mission) => {
      const target = stage === 'pickup' ? mission.pickup : mission.dropoff;
      const ground = sampleTerrain(target.x, target.z);

      zoneRing.position.set(target.x, ground.height + 0.14, target.z);
      zonePillar.position.set(target.x, ground.height + 0.1, target.z);

      const pulse = 1 + Math.sin(elapsed * 4.2) * 0.08;
      zoneRing.scale.set(pulse, 1, pulse);

      if (stage === 'pickup') {
        zoneRingMat.color.setHex(0x22c55e); // Emerald green for Pickup
        pillarMat.color.setHex(0x22c55e);
        npcGroup.visible = true;
        shirtMat.color.setHex(mission.shirtHex);
        vestMat.color.setHex(mission.vestHex);

        // Stand slightly off the ring center so Thar pulls right beside them
        const px = target.x + Math.cos(target.yaw) * 2.1;
        const pz = target.z - Math.sin(target.yaw) * 2.1;
        const py = sampleTerrain(px, pz).height;
        npcGroup.position.set(px, py, pz);
        npcGroup.lookAt(target.x, py, target.z);
        // Friendly waving arm animation
        npcRightArm.rotation.z = -2.35 + Math.sin(elapsed * 6.5) * 0.35;
      } else {
        zoneRingMat.color.setHex(0x38bdf8); // Sky cyan for Drop-off
        pillarMat.color.setHex(0x38bdf8);
        npcGroup.visible = false;
      }
    },
  };
}
