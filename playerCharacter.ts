import * as THREE from 'three';
import { sampleSkyBridgeSurface } from './skyBridges';
import { sampleTerrain } from './terrain';

export interface FootCollider {
  x: number;
  z: number;
  radius: number;
}

export interface PlayerCharacterRig {
  group: THREE.Group;
  pos: THREE.Vector3;
  yaw: number;
  active: boolean;
  spawnNearVehicle: (vehPos: THREE.Vector3, vehYaw: number) => void;
  hide: () => void;
  triggerPunch: () => void;
  triggerJump: () => void;
  setDead: (dead: boolean) => void;
  update: (
    dt: number,
    elapsed: number,
    moveForward: number,
    moveRight: number,
    camYaw: number,
    colliders: FootCollider[],
    onPunchHitPeak: (hitX: number, hitZ: number, hitYaw: number) => void
  ) => { speedMs: number };
  dispose: () => void;
}

export function createPlayerCharacter(): PlayerCharacterRig {
  const group = new THREE.Group();
  group.visible = false;

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xb57748, roughness: 0.72 });
  const kurtaMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.82 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.80 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.88 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.65 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x111114, roughness: 0.90 });
  const shadesMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.14, metalness: 0.65 });

  // Soft Ground Shadow Disc
  const shadowMesh = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 16),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.02;
  group.add(shadowMesh);

  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  // Articulated Left & Right Legs (hip height ~ 0.86m)
  const makeLeg = (xOff: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xOff, 0.86, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.072, 0.44, 10), pantsMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.058, 0.40, 10), pantsMat);
    shin.position.y = -0.60;
    shin.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.09, 0.24), shoeMat);
    shoe.position.set(0, -0.81, 0.04);
    shoe.castShadow = true;
    legPivot.add(thigh, shin, shoe);
    bodyPivot.add(legPivot);
    return legPivot;
  };

  const legL = makeLeg(0.115);
  const legR = makeLeg(-0.115);

  // Upper Torso Pivot (for punch twist!)
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.88, 0);
  bodyPivot.add(torsoPivot);

  const kurtaLower = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.26, 0.22), kurtaMat);
  kurtaLower.position.set(0, 0.05, 0);
  kurtaLower.castShadow = true;

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.50, 0.23), kurtaMat);
  torso.position.set(0, 0.28, 0);
  torso.castShadow = true;

  const jacket = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.245), jacketMat);
  jacket.position.set(0, 0.27, 0);
  jacket.castShadow = true;

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.10, 10), skinMat);
  neck.position.set(0, 0.56, 0);

  // Head + Hair + Mustache + Aviator Sunglasses (matching the Thar Driver!)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.70, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.132, 14, 12), skinMat);
  head.castShadow = true;
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.138, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hair.position.set(0, 0.016, -0.014);
  hair.rotation.x = -0.22;
  const mustache = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.018, 0.024), hairMat);
  mustache.position.set(0, -0.036, 0.122);
  const shades = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.038, 0.028), shadesMat);
  shades.position.set(0, 0.022, 0.12);
  headGroup.add(head, hair, mustache, shades);

  torsoPivot.add(kurtaLower, torso, jacket, neck, headGroup);

  // Articulated Left & Right Arms (shoulder height = 0.49 above torsoPivot)
  const makeArm = (xOff: number) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(xOff, 0.47, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.054, 0.28, 10), kurtaMat);
    sleeve.position.y = -0.14;
    sleeve.castShadow = true;
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 0.24, 10), skinMat);
    forearm.position.y = -0.37;
    forearm.castShadow = true;
    const fist = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), skinMat);
    fist.position.y = -0.50;
    armPivot.add(sleeve, forearm, fist);
    torsoPivot.add(armPivot);
    return armPivot;
  };

  const armL = makeArm(0.265);
  const armR = makeArm(-0.265);

  const pos = new THREE.Vector3(196, 1.0, 0);
  let yaw = 0;
  let velY = 0;
  let active = false;
  let walkPhase = 0;
  let grounded = true;

  let punchTimer = 0;
  const PUNCH_DURATION = 0.34;
  let punchSide: 1 | -1 = -1; // -1 = right hand first, 1 = left hand next
  let punchHitFired = false;
  let dead = false;

  const sampleGroundAt = (x: number, y: number, z: number): number => {
    const sky = sampleSkyBridgeSurface(x, y, z);
    if (sky.onDeck) return sky.height;
    return sampleTerrain(x, z).height;
  };

  return {
    group,
    pos,
    get yaw() {
      return yaw;
    },
    set yaw(v: number) {
      yaw = v;
    },
    get active() {
      return active;
    },
    spawnNearVehicle: (vehPos, vehYaw) => {
      // Driver side in RHD Thar is -X local -> (-cos(yaw), +sin(yaw)) in world
      const sideX = -Math.cos(vehYaw);
      const sideZ = Math.sin(vehYaw);
      const sx = vehPos.x + sideX * 2.35;
      const sz = vehPos.z + sideZ * 2.35;
      const sy = sampleGroundAt(sx, vehPos.y + 0.5, sz);
      pos.set(sx, sy, sz);
      yaw = vehYaw;
      velY = 0;
      grounded = true;
      punchTimer = 0;
      active = true;
      group.position.copy(pos);
      group.rotation.set(0, yaw, 0);
      group.visible = true;
    },
    hide: () => {
      active = false;
      dead = false;
      punchTimer = 0;
      bodyPivot.rotation.set(0, 0, 0);
      bodyPivot.position.set(0, 0, 0);
      group.visible = false;
    },
    setDead: (isDead: boolean) => {
      dead = isDead;
      if (isDead) {
        punchTimer = 0;
        if (active) {
          bodyPivot.rotation.set(-Math.PI * 0.48, 0, 0.18);
          bodyPivot.position.set(0, 0.18, 0);
        }
      } else {
        bodyPivot.rotation.set(0, 0, 0);
        bodyPivot.position.set(0, 0, 0);
      }
    },
    triggerPunch: () => {
      if (!active || dead || punchTimer > 0.08) return;
      punchTimer = PUNCH_DURATION;
      punchSide = punchSide === -1 ? 1 : -1;
      punchHitFired = false;
    },
    triggerJump: () => {
      if (!active || dead || !grounded) return;
      velY = 6.4;
      grounded = false;
    },
    update: (dt, elapsed, moveForward, moveRight, camYaw, colliders, onPunchHitPeak) => {
      if (!active) return { speedMs: 0 };
      if (dead) {
        armL.rotation.set(-0.4, 0, 0.45);
        armR.rotation.set(-0.3, 0, -0.45);
        legL.rotation.set(0.15, 0, 0.1);
        legR.rotation.set(-0.1, 0, -0.1);
        return { speedMs: 0 };
      }

      // Camera-relative planar movement vector
      // Note: camYaw points in camera forward direction (+sin(camYaw), +cos(camYaw))
      const fwdX = Math.sin(camYaw);
      const fwdZ = Math.cos(camYaw);
      const rightX = -Math.cos(camYaw);
      const rightZ = Math.sin(camYaw);

      let wishX = fwdX * moveForward + rightX * moveRight;
      let wishZ = fwdZ * moveForward + rightZ * moveRight;
      const wishLen = Math.hypot(wishX, wishZ);
      const moveMag = Math.min(1, wishLen);

      if (wishLen > 0.05) {
        wishX /= wishLen;
        wishZ /= wishLen;
        const targetYaw = Math.atan2(wishX, wishZ);
        let diff = targetYaw - yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        yaw += diff * Math.min(1, dt * 13);
      }

      const runSpeed = 6.8;
      let vx = wishX * moveMag * runSpeed;
      let vz = wishZ * moveMag * runSpeed;

      // Forward combat lunge during punch
      if (punchTimer > 0) {
        const punchElapsed = PUNCH_DURATION - punchTimer;
        if (punchElapsed < 0.16) {
          vx += Math.sin(yaw) * 2.4;
          vz += Math.cos(yaw) * 2.4;
        }
        if (!punchHitFired && punchElapsed >= 0.09) {
          punchHitFired = true;
          const hitX = pos.x + Math.sin(yaw) * 1.15;
          const hitZ = pos.z + Math.cos(yaw) * 1.15;
          onPunchHitPeak(hitX, hitZ, yaw);
        }
        punchTimer = Math.max(0, punchTimer - dt);
      }

      pos.x += vx * dt;
      pos.z += vz * dt;

      // World boundary clamp (same perimeter rim as vehicles)
      const radial = Math.hypot(pos.x, pos.z);
      if (radial > 475) {
        pos.x = (pos.x / radial) * 475;
        pos.z = (pos.z / radial) * 475;
      }

      // Solid collider separation (buildings, parked vehicle, traffic, police)
      if (pos.y < 12) {
        const playerRad = 0.48;
        for (let i = 0; i < colliders.length; i++) {
          const c = colliders[i];
          const dx = pos.x - c.x;
          const dz = pos.z - c.z;
          const d = Math.hypot(dx, dz);
          const minD = c.radius + playerRad;
          if (d < minD && d > 0.001) {
            pos.x = c.x + (dx / d) * minD;
            pos.z = c.z + (dz / d) * minD;
          }
        }
      }

      // Vertical terrain / skyBridge surface + Jump Gravity
      const floorY = sampleGroundAt(pos.x, pos.y, pos.z);
      if (!grounded || pos.y > floorY + 0.05) {
        velY -= 19.6 * dt;
        pos.y += velY * dt;
        if (pos.y <= floorY) {
          pos.y = floorY;
          velY = 0;
          grounded = true;
        }
      } else {
        pos.y = floorY;
        velY = 0;
        grounded = true;
      }

      const speedMs = Math.hypot(vx, vz);
      if (speedMs > 0.35 && grounded) {
        walkPhase += speedMs * dt * 2.25;
      } else if (grounded) {
        walkPhase = 0;
      }

      const legSwing = speedMs > 0.35 ? Math.sin(walkPhase) * 0.72 : 0;
      const bodyBounce = speedMs > 0.35 && grounded ? Math.abs(Math.sin(walkPhase)) * 0.055 : Math.sin(elapsed * 2.2) * 0.008;

      legL.rotation.set(legSwing, 0, 0);
      legR.rotation.set(-legSwing, 0, 0);

      // Arm swing + Dynamic Punch Hook Animation
      let armLX = -legSwing * 0.78;
      let armRX = legSwing * 0.78;
      let armLZ = 0.06;
      let armRZ = -0.06;
      let torsoTwistY = 0;
      let torsoLeanX = speedMs > 0.35 ? 0.1 : 0;

      if (punchTimer > 0) {
        const pNorm = 1 - punchTimer / PUNCH_DURATION; // 0 -> 1
        const strike = Math.sin(Math.min(1, pNorm * 1.15) * Math.PI);
        if (punchSide === -1) {
          // Right punch (-X)
          armRX = -strike * 1.85;
          armRZ = strike * 0.22;
          armLX = 0.45 * strike;
          torsoTwistY = strike * 0.45;
        } else {
          // Left punch (+X)
          armLX = -strike * 1.85;
          armLZ = -strike * 0.22;
          armRX = 0.45 * strike;
          torsoTwistY = -strike * 0.45;
        }
        torsoLeanX += strike * 0.22;
      }

      armL.rotation.set(armLX, 0, armLZ);
      armR.rotation.set(armRX, 0, armRZ);
      torsoPivot.rotation.set(torsoLeanX, torsoTwistY, 0);
      bodyPivot.position.y = bodyBounce;

      group.position.copy(pos);
      group.rotation.set(0, yaw, 0, 'YXZ');

      return { speedMs };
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
