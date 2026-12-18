import * as THREE from 'three';
import { ProceduralTextures } from './textures';
import {
  createTharModel,
  TharVehicleRig,
  WheelAssembly,
} from './tharModel';
import { VehicleSpec } from './types';

function createCustomVehicleModel(
  spec: VehicleSpec,
  textures: ProceduralTextures,
  initialColorHex: string,
  isSoftwareGl: boolean
): TharVehicleRig {
  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  const wheelsGroup = new THREE.Group();
  root.add(chassisGroup);
  root.add(wheelsGroup);

  const isSuper = spec.id === 'lamborghini';
  const isSports = spec.id === 'sportscar';
  const isFortuner = spec.id === 'fortuner';
  const isScorpio = spec.id === 'scorpio';
  const isLowCar = isSuper || isSports;

  const bodyPaintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(initialColorHex),
    metalness: isLowCar ? 0.62 : 0.48,
    roughness: isLowCar ? 0.16 : 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const baseTrimColor = new THREE.Color(0x161619);
  const trimMat = new THREE.MeshStandardMaterial({
    color: baseTrimColor.clone(),
    roughness: 0.72,
    metalness: 0.12,
  });
  const lowerMudTargetColor = new THREE.Color(0x3a2617);

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xf4f4f5,
    roughness: 0.12,
    metalness: 0.96,
  });

  const darkCarbonMat = new THREE.MeshStandardMaterial({
    color: 0x111113,
    roughness: 0.36,
    metalness: 0.55,
  });

  const dashMat = new THREE.MeshStandardMaterial({
    color: 0x141417,
    roughness: 0.76,
    metalness: 0.08,
  });

  const seatMat = new THREE.MeshStandardMaterial({
    color: isLowCar ? 0x1c1917 : 0x29211d,
    roughness: 0.8,
    metalness: 0.06,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e293b,
    roughness: 0.05,
    metalness: 0.1,
    transparent: true,
    opacity: isSoftwareGl ? 0.28 : 0.3,
    depthWrite: false,
    clearcoat: 1.0,
    ior: 1.5,
  });

  const headlightHaloMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xe0f2fe,
    emissiveIntensity: 1.8,
    roughness: 0.15,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.75,
    roughness: 0.2,
  });

  const alloyMat = new THREE.MeshStandardMaterial({
    color: isSuper ? 0x18181b : isSports ? 0x3f3f46 : 0x52525b,
    roughness: 0.22,
    metalness: 0.92,
  });

  const machinedAlloyMat = new THREE.MeshStandardMaterial({
    color: isSuper ? 0xf59e0b : 0xe4e4e7,
    roughness: 0.18,
    metalness: 0.95,
  });

  const caliperMat = new THREE.MeshStandardMaterial({
    color: isSuper ? 0xeab308 : 0xdc2626,
    roughness: 0.3,
    metalness: 0.55,
  });

  const springMat = new THREE.MeshStandardMaterial({
    color: isLowCar ? 0xef4444 : 0xea580c,
    roughness: 0.34,
    metalness: 0.4,
  });

  const addS = <T extends THREE.Object3D>(m: T): T => {
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  // --- VEHICLE BODY SILHOUETTE ---
  if (isLowCar) {
    // GT Turbo Sports Car / Lamborghini Wedge Supercar
    const bodyW = isSuper ? 1.86 : 1.78;
    const bodyH = isSuper ? 0.34 : 0.40;
    const bodyLen = 4.18;

    const undertray = addS(new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.04, 0.08, bodyLen + 0.06), darkCarbonMat));
    undertray.position.set(0, 0.04, 0);
    chassisGroup.add(undertray);

    // Sculpted wedge side profile extruded across width
    const sideProfile = new THREE.Shape();
    if (isSuper) {
      // Aggressive Lamborghini wedge profile
      sideProfile.moveTo(-2.06, 0.08);
      sideProfile.lineTo(2.08, 0.08);
      sideProfile.lineTo(2.10, 0.24);
      sideProfile.lineTo(1.25, 0.44);
      sideProfile.lineTo(0.45, 0.78);
      sideProfile.lineTo(-0.55, 0.78);
      sideProfile.lineTo(-1.82, 0.56);
      sideProfile.lineTo(-2.06, 0.46);
    } else {
      // GT Sports Coupe profile
      sideProfile.moveTo(-2.02, 0.08);
      sideProfile.lineTo(2.04, 0.08);
      sideProfile.lineTo(2.04, 0.34);
      sideProfile.lineTo(1.18, 0.52);
      sideProfile.lineTo(0.42, 0.86);
      sideProfile.lineTo(-0.62, 0.86);
      sideProfile.lineTo(-1.72, 0.58);
      sideProfile.lineTo(-2.02, 0.48);
    }
    sideProfile.closePath();

    const hullGeo = new THREE.ExtrudeGeometry(sideProfile, {
      depth: bodyW,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.035,
      bevelSegments: 2,
    });
    hullGeo.rotateY(-Math.PI / 2);
    hullGeo.translate(bodyW / 2, 0.04, 0);
    const hull = addS(new THREE.Mesh(hullGeo, bodyPaintMat));
    chassisGroup.add(hull);

    // Gloss black cockpit canopy / windshield + fastback glass
    const canopyW = isSuper ? 1.38 : 1.42;
    const ws = new THREE.Mesh(new THREE.BoxGeometry(canopyW, 0.04, 0.92), glassMat);
    ws.position.set(0, 0.67, 0.82);
    ws.rotation.x = isSuper ? -0.44 : -0.48;
    chassisGroup.add(ws);

    const roofCap = addS(
      new THREE.Mesh(new THREE.BoxGeometry(canopyW, 0.07, 0.92), isSuper ? darkCarbonMat : bodyPaintMat)
    );
    roofCap.position.set(0, isSuper ? 0.82 : 0.90, -0.08);
    chassisGroup.add(roofCap);

    // Rear engine bay louvers (Lamborghini) or twin racing stripe (Sports Car)
    if (isSuper) {
      for (let i = 0; i < 4; i++) {
        const louver = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.03, 0.14), darkCarbonMat);
        louver.position.set(0, 0.72 - i * 0.04, -0.85 - i * 0.24);
        louver.rotation.x = 0.22;
        chassisGroup.add(louver);
      }
      // Side Intake Scoops
      for (const s of [-1, 1]) {
        const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.28, 0.72), darkCarbonMat);
        scoop.position.set(s * (bodyW * 0.5 + 0.02), 0.38, -0.45);
        chassisGroup.add(scoop);
      }
    } else {
      const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.28 });
      for (const sx of [-0.14, 0.14]) {
        const stripeHood = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.015, 1.0), stripeMat);
        stripeHood.position.set(sx, 0.51, 1.48);
        stripeHood.rotation.x = 0.2;
        const stripeRoof = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.015, 0.94), stripeMat);
        stripeRoof.position.set(sx, 0.94, -0.08);
        chassisGroup.add(stripeHood, stripeRoof);
      }
    }

    // Front Splitter & Air Intake Grille
    const splitter = addS(new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.1, 0.05, 0.28), darkCarbonMat));
    splitter.position.set(0, 0.12, 2.08);
    chassisGroup.add(splitter);

    const frontGrille = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.16, 0.08), darkCarbonMat);
    frontGrille.position.set(0, 0.22, 2.08);
    chassisGroup.add(frontGrille);

    // Sharp LED Headlights + Rear Aero Wing Spoiler + Diffuser + Exhausts
    for (const s of [-1, 1]) {
      const hl = new THREE.Mesh(
        new THREE.BoxGeometry(isSuper ? 0.34 : 0.28, 0.07, 0.14),
        headlightHaloMat
      );
      hl.position.set(s * 0.64, isSuper ? 0.31 : 0.39, 1.98);
      hl.rotation.y = s * (isSuper ? 0.26 : 0.14);
      chassisGroup.add(hl);

      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.08), taillightMat);
      tl.position.set(s * 0.56, 0.44, -2.06);
      chassisGroup.add(tl);

      const wingStrut = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, 0.18), darkCarbonMat);
      wingStrut.position.set(s * 0.46, 0.68, -1.86);
      chassisGroup.add(wingStrut);

      const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.14, 12), chromeMat);
      exhaust.rotation.x = Math.PI / 2;
      exhaust.position.set(s * (isSuper ? 0.12 : 0.54), 0.20, -2.08);
      chassisGroup.add(exhaust);
    }

    const wingBlade = addS(new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.06, 0.045, 0.34), darkCarbonMat));
    wingBlade.position.set(0, isSuper ? 0.84 : 0.82, -1.92);
    wingBlade.rotation.x = 0.08;
    chassisGroup.add(wingBlade);

    // Side mirrors
    for (const s of [-1, 1]) {
      const mir = addS(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.12), bodyPaintMat));
      mir.position.set(s * (bodyW * 0.5 + 0.08), 0.62, 0.48);
      chassisGroup.add(mir);
    }

    // Subtle bodyHeight ref
    void bodyH;
  } else {
    // Scorpio N or Toyota Fortuner Legender (Commanding 5-Door Indian SUVs)
    const suvW = isFortuner ? 1.82 : 1.76;
    const hoodLen = isFortuner ? 1.28 : 1.22;

    const frame = addS(new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.16, 4.05), darkCarbonMat));
    frame.position.set(0, 0.08, 0);
    chassisGroup.add(frame);

    const lowerBody = addS(new THREE.Mesh(new THREE.BoxGeometry(suvW, 0.62, 4.24), bodyPaintMat));
    lowerBody.position.set(0, 0.46, 0);
    chassisGroup.add(lowerBody);

    // Sculpted SUV Hood
    const hood = addS(new THREE.Mesh(new THREE.BoxGeometry(suvW - 0.1, 0.14, hoodLen), bodyPaintMat));
    hood.position.set(0, 0.79, 1.44);
    hood.rotation.x = 0.06;
    chassisGroup.add(hood);

    // SUV Cabin Roof (Fortuner has sleek floating black roof contrast)
    const cabinRoofMat = isFortuner ? darkCarbonMat : bodyPaintMat;
    const roof = addS(new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.09, 2.52), cabinRoofMat));
    roof.position.set(0, 1.38, -0.58);
    chassisGroup.add(roof);

    // Roof Rails
    for (const s of [-1, 1]) {
      const rail = addS(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 2.15), chromeMat));
      rail.position.set(s * 0.68, 1.45, -0.58);
      chassisGroup.add(rail);
    }

    // Pillars & Windows
    const ws = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.60, 0.04), glassMat);
    ws.position.set(0, 1.07, 0.72);
    ws.rotation.x = -0.34;
    chassisGroup.add(ws);

    for (const s of [-1, 1]) {
      const aPil = addS(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.64, 0.09), cabinRoofMat));
      aPil.position.set(s * 0.78, 1.07, 0.70);
      aPil.rotation.x = -0.34;
      const bPil = addS(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.12), darkCarbonMat));
      bPil.position.set(s * 0.79, 1.08, -0.18);
      const cPil = addS(new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.62, 0.22), isFortuner ? darkCarbonMat : bodyPaintMat));
      cPil.position.set(s * 0.78, 1.08, -1.72);
      const sideG = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.50, 2.15), glassMat);
      sideG.position.set(s * 0.79, 1.07, -0.58);
      const step = addS(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 1.95), darkCarbonMat));
      step.position.set(s * (suvW * 0.5 + 0.06), 0.12, -0.05);
      const mir = addS(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.11), bodyPaintMat));
      mir.position.set(s * (suvW * 0.5 + 0.09), 0.90, 0.56);
      chassisGroup.add(aPil, bPil, cPil, sideG, step, mir);
    }

    const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.48, 0.04), glassMat);
    rearGlass.position.set(0, 1.08, -1.96);
    rearGlass.rotation.x = 0.25;
    chassisGroup.add(rearGlass);

    // Distinct Front Grille & Headlights (Scorpio N vs Fortuner Legender)
    const grilleBg = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.34, 0.08), darkCarbonMat);
    grilleBg.position.set(0, 0.56, 2.11);
    chassisGroup.add(grilleBg);

    if (isScorpio) {
      // 6 vertical chrome Scorpio slats + twin C-shaped fog DRLs
      for (let i = -2.5; i <= 2.5; i += 1) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.30, 0.09), chromeMat);
        slat.position.set(i * 0.16, 0.56, 2.12);
        chassisGroup.add(slat);
      }
      for (const s of [-1, 1]) {
        const drl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.06), headlightHaloMat);
        drl.position.set(s * 0.68, 0.34, 2.13);
        chassisGroup.add(drl);
      }
    } else {
      // Fortuner Legender horizontal chrome bar + sharp swept headlamps + rear spoiler
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.06, 0.1), chromeMat);
      hBar.position.set(0, 0.64, 2.13);
      const lowGrill = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.2, 0.08), darkCarbonMat);
      lowGrill.position.set(0, 0.32, 2.12);
      const rearSpoiler = addS(new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.06, 0.24), darkCarbonMat));
      rearSpoiler.position.set(0, 1.38, -1.96);
      chassisGroup.add(hBar, lowGrill, rearSpoiler);
    }

    // Quad/Twin LED Headlamps & Tail Lamps + Skid Plates
    for (const s of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.13, 0.08), headlightHaloMat);
      hl.position.set(s * 0.68, 0.60, 2.12);
      const tl = new THREE.Mesh(
        new THREE.BoxGeometry(isFortuner ? 0.44 : 0.18, isScorpio ? 0.46 : 0.14, 0.08),
        taillightMat
      );
      tl.position.set(s * 0.72, isScorpio ? 0.78 : 0.66, -2.11);
      chassisGroup.add(hl, tl);
    }

    const skidF = addS(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.24), chromeMat));
    skidF.position.set(0, 0.14, 2.12);
    const skidR = addS(new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 0.14), chromeMat));
    skidR.position.set(0, 0.16, -2.12);
    chassisGroup.add(skidF, skidR);
  }

  // --- SHARED RHD COCKPIT, ROTATING STEERING WHEEL, SEATED DRIVER & PASSENGER ---
  const driverSeatY = isLowCar ? 0.20 : 0.42;
  const dashY = isLowCar ? 0.50 : 0.70;

  const dashBeam = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.20, 0.34), dashMat);
  dashBeam.position.set(0, dashY, 0.44);
  chassisGroup.add(dashBeam);

  const steeringWheelGroup = new THREE.Group();
  steeringWheelGroup.position.set(-0.36, dashY + 0.08, 0.14);
  steeringWheelGroup.rotation.x = -0.36;
  chassisGroup.add(steeringWheelGroup);

  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.023, 10, 24), dashMat);
  const hornPad = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.066, 0.04, 16), dashMat);
  hornPad.rotation.x = Math.PI / 2;
  steeringWheelGroup.add(wheelRim, hornPad);
  for (const ang of [Math.PI, 0, -Math.PI / 2]) {
    const swSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.02), chromeMat);
    swSpoke.position.set(Math.cos(ang) * 0.085, Math.sin(ang) * 0.085, -0.004);
    swSpoke.rotation.z = ang;
    steeringWheelGroup.add(swSpoke);
  }

  for (const sx of [-0.36, 0.36]) {
    const seatBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.44), seatMat);
    seatBase.position.set(sx, driverSeatY, -0.28);
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.50, 0.12), seatMat);
    seatBack.position.set(sx, driverSeatY + 0.25, -0.48);
    seatBack.rotation.x = -0.16;
    chassisGroup.add(seatBase, seatBack);
  }

  // Seated Indian Driver
  const driverGroup = new THREE.Group();
  driverGroup.position.set(-0.36, driverSeatY + 0.05, -0.28);
  const dSkinMat = new THREE.MeshStandardMaterial({ color: 0xb57748, roughness: 0.74 });
  const dKurtaMat = new THREE.MeshStandardMaterial({ color: isLowCar ? 0x1e293b : 0xfef3c7, roughness: 0.8 });
  const dHairMat = new THREE.MeshStandardMaterial({ color: 0x111114, roughness: 0.9 });
  const dTorso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.18), dKurtaMat);
  dTorso.position.set(0, 0.22, -0.05);
  const driverHeadGroup = new THREE.Group();
  driverHeadGroup.position.set(0, 0.52, -0.02);
  const dHead = new THREE.Mesh(new THREE.SphereGeometry(0.112, 12, 10), dSkinMat);
  const dHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.116, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    dHairMat
  );
  dHair.position.set(0, 0.015, -0.01);
  const dShades = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.032, 0.025), darkCarbonMat);
  dShades.position.set(0, 0.015, 0.105);
  driverHeadGroup.add(dHead, dHair, dShades);

  const driverArmsPivot = new THREE.Group();
  driverArmsPivot.position.set(0, 0.30, 0.42);
  for (const ax of [-0.14, 0.14]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.42, 8), dKurtaMat);
    arm.rotation.x = Math.PI / 2 - 0.18;
    arm.position.set(ax * 1.15, -0.01, -0.22);
    driverArmsPivot.add(arm);
  }
  driverGroup.add(dTorso, driverHeadGroup, driverArmsPivot);
  chassisGroup.add(driverGroup);

  // Passenger Figure
  const passengerGroup = new THREE.Group();
  passengerGroup.position.set(0.36, driverSeatY + 0.06, -0.28);
  passengerGroup.visible = false;
  const pVestMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.85 });
  const pTorso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.18), pVestMat);
  pTorso.position.set(0, 0.22, -0.04);
  const pHead = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), dSkinMat);
  pHead.position.set(0, 0.52, -0.03);
  passengerGroup.add(pTorso, pHead);
  chassisGroup.add(passengerGroup);

  // --- 4 ARTICULATED WHEELS & SUSPENSION ---
  const rOuter = spec.wheelRadius;
  const hw = spec.wheelWidth * 0.5;
  const rShoulder = rOuter * 0.96;
  const rRim = isLowCar ? rOuter * 0.68 : rOuter * 0.60;

  const tireProfile = [
    new THREE.Vector2(rRim, -hw * 0.86),
    new THREE.Vector2(rShoulder * 0.88, -hw * 1.02),
    new THREE.Vector2(rShoulder, -hw * 0.88),
    new THREE.Vector2(rOuter, -hw * 0.65),
    new THREE.Vector2(rOuter, 0),
    new THREE.Vector2(rOuter, hw * 0.65),
    new THREE.Vector2(rShoulder, hw * 0.88),
    new THREE.Vector2(rShoulder * 0.88, hw * 1.02),
    new THREE.Vector2(rRim, hw * 0.86),
  ];
  const tireLatheGeo = new THREE.LatheGeometry(tireProfile, 30);
  tireLatheGeo.rotateZ(Math.PI / 2);

  const sidewallGeo = new THREE.RingGeometry(rRim - 0.01, rShoulder * 0.94, 28);
  sidewallGeo.rotateY(Math.PI / 2);

  const lipGeo = new THREE.TorusGeometry(rRim, 0.016, 8, 24);
  lipGeo.rotateY(Math.PI / 2);

  const barrelGeo = new THREE.CylinderGeometry(rRim - 0.015, rRim - 0.015, spec.wheelWidth * 0.72, 20, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);

  const baseTireMat = new THREE.MeshStandardMaterial({
    color: 0x1c1c20,
    map: textures.tireAlbedo,
    bumpMap: textures.tireBump,
    bumpScale: isLowCar ? 0.02 : 0.04,
    roughness: 0.82,
    metalness: 0.06,
  });
  const baseSidewallMat = new THREE.MeshStandardMaterial({
    color: 0x1f1f24,
    map: textures.tireSidewallAlbedo,
    bumpMap: textures.tireSidewallBump,
    bumpScale: 0.025,
    roughness: 0.78,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });

  const wheelSpecs: Array<{ isFront: boolean; side: 1 | -1; z: number }> = [
    { isFront: true, side: 1, z: spec.frontAxleZ },
    { isFront: true, side: -1, z: spec.frontAxleZ },
    { isFront: false, side: 1, z: spec.rearAxleZ },
    { isFront: false, side: -1, z: spec.rearAxleZ },
  ];

  const wheels: WheelAssembly[] = [];
  for (let i = 0; i < 4; i++) {
    const wsSpec = wheelSpecs[i];
    const anchorLocal = new THREE.Vector3(wsSpec.side * spec.trackHalfWidth, 0.02, wsSpec.z);

    const steerPivot = new THREE.Group();
    steerPivot.position.copy(anchorLocal);
    wheelsGroup.add(steerPivot);

    const spinGroup = new THREE.Group();
    steerPivot.add(spinGroup);

    const wTireMat = baseTireMat.clone();
    const wSidewallMat = baseSidewallMat.clone();

    const tireMesh = addS(new THREE.Mesh(tireLatheGeo, wTireMat));
    spinGroup.add(tireMesh);

    const swOut = new THREE.Mesh(sidewallGeo, wSidewallMat);
    swOut.position.x = wsSpec.side * (hw * 0.88);
    if (wsSpec.side < 0) swOut.rotation.y = Math.PI;
    spinGroup.add(swOut);

    const barrel = new THREE.Mesh(barrelGeo, alloyMat);
    const lip = new THREE.Mesh(lipGeo, machinedAlloyMat);
    lip.position.x = wsSpec.side * (hw * 0.72);
    spinGroup.add(barrel, lip);

    for (let sp = 0; sp < 5; sp++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.025, rRim * 1.75, 0.028), alloyMat);
      bar.position.x = wsSpec.side * (hw * 0.48);
      bar.rotation.x = (sp / 5) * Math.PI;
      spinGroup.add(bar);
    }

    const rotor = new THREE.Mesh(
      new THREE.CylinderGeometry(rRim * 0.72, rRim * 0.72, 0.024, 18).rotateZ(Math.PI / 2),
      chromeMat
    );
    rotor.position.x = -wsSpec.side * 0.02;
    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.11, 0.09), caliperMat);
    caliper.position.set(-wsSpec.side * 0.03, 0.08, -0.08);
    steerPivot.add(rotor, caliper);

    const armGeo = new THREE.BoxGeometry(0.46, 0.04, 0.08);
    armGeo.translate(wsSpec.side * 0.23, 0, 0);
    const controlArm = new THREE.Mesh(armGeo, darkCarbonMat);
    controlArm.position.set(wsSpec.side * 0.30, 0.05, wsSpec.z);
    wheelsGroup.add(controlArm);

    const shockBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.024, 0.30, 8).translate(0, -0.15, 0),
      chromeMat
    );
    shockBody.position.set(wsSpec.side * 0.58, 0.24, wsSpec.z);
    const shockSpring = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.042, 0.18, 10).translate(0, -0.09, 0),
      springMat
    );
    shockSpring.position.set(wsSpec.side * 0.58, 0.22, wsSpec.z);
    wheelsGroup.add(shockBody, shockSpring);

    wheels.push({
      index: i,
      isFront: wsSpec.isFront,
      side: wsSpec.side,
      anchorLocal,
      steerPivot,
      spinGroup,
      controlArm,
      shockBody,
      shockSpring,
      tireMat: wTireMat,
      sidewallMat: wSidewallMat,
    });
  }

  // Headlight Spotlights + Cones
  const makeSpot = (x: number, y: number, z: number, angle: number, dist: number) => {
    const spot = new THREE.SpotLight(0xeef6ff, 0, dist, angle, 0.55, 1.35);
    spot.position.set(x, y, z);
    spot.target.position.set(x * 0.5, y - 0.85, z + 18);
    chassisGroup.add(spot);
    chassisGroup.add(spot.target);
    return spot;
  };
  const headlightLeft = makeSpot(0.62, isLowCar ? 0.35 : 0.60, 2.05, 0.54, 62);
  const headlightRight = makeSpot(-0.62, isLowCar ? 0.35 : 0.60, 2.05, 0.54, 62);
  const lightbarSpot = makeSpot(0, isLowCar ? 0.65 : 1.36, 0.6, 0.66, 75);

  const coneGeo = new THREE.ConeGeometry(2.1, 9.5, 14, 1, true);
  coneGeo.translate(0, -4.75, 0);
  coneGeo.rotateX(-Math.PI / 2);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const coneL = new THREE.Mesh(coneGeo, coneMat);
  coneL.position.set(0.62, isLowCar ? 0.35 : 0.60, 2.08);
  coneL.rotation.x = 0.08;
  const coneR = new THREE.Mesh(coneGeo, coneMat);
  coneR.position.set(-0.62, isLowCar ? 0.35 : 0.60, 2.08);
  coneR.rotation.x = 0.08;
  chassisGroup.add(coneL, coneR);

  // Contact Shadow
  const shadowGeo = new THREE.PlaneGeometry(2.8, 4.7);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.66,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = -0.32;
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
      lightbarSpot.intensity = on ? 9 + nightFactor * 24 : 0;
      headlightHaloMat.emissiveIntensity = on ? 2.5 : 0.7;
      coneMat.opacity = on ? 0.03 + nightFactor * 0.12 : 0;
    },
    setBraking: (braking: boolean) => {
      taillightMat.emissiveIntensity = braking ? 2.6 : 0.65;
    },
    setMudCoating: (amount: number) => {
      const t = Math.max(0, Math.min(1, amount));
      tmpColor.copy(baseTrimColor).lerp(lowerMudTargetColor, t * 0.88);
      trimMat.color.copy(tmpColor);
      for (const w of wheels) {
        w.tireMat.color.setHex(0x1c1c20).lerp(lowerMudTargetColor, t * 0.72);
        w.sidewallMat.color.setHex(0x1f1f24).lerp(lowerMudTargetColor, t * 0.62);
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

        const dy = wy - 0.05;
        const armAngle = Math.atan2(dy, 0.46) * w.side;
        w.controlArm.rotation.z = armAngle;

        const dxShock = w.side * (spec.trackHalfWidth - 0.58);
        const dyShock = wy - 0.24;
        const dist = Math.hypot(dxShock, dyShock);
        const tilt = Math.atan2(dxShock, -dyShock);
        w.shockBody.rotation.z = tilt;
        w.shockBody.scale.y = Math.max(0.45, dist / 0.30);
        w.shockSpring.rotation.z = tilt;
        w.shockSpring.scale.y = Math.max(0.45, dist / 0.24);
      }
    },
  };
}

export function createVehicleModel(
  spec: VehicleSpec,
  textures: ProceduralTextures,
  initialColorHex: string,
  isSoftwareGl: boolean
): TharVehicleRig {
  if (spec.id === 'thar') {
    return createTharModel(textures, initialColorHex, isSoftwareGl);
  }
  return createCustomVehicleModel(spec, textures, initialColorHex, isSoftwareGl);
}
