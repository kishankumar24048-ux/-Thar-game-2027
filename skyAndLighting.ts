import * as THREE from 'three';
import { LightingPreset } from './types';

export interface SkyLightingRig {
  skyMesh: THREE.Mesh;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  fog: THREE.FogExp2;
  setPreset: (preset: LightingPreset) => void;
  setSunElevation: (deg: number) => void;
  setRainFactor: (rain: number) => void;
  getRainFactor: () => number;
  update: (dt: number, elapsed: number, playerPos: THREE.Vector3) => void;
  getNightFactor: () => number;
  getSunElevation: () => number;
  dispose: () => void;
}

interface LightingParams {
  sunElevationDeg: number;
  sunAzimuthDeg: number;
  zenithColor: THREE.Color;
  horizonColor: THREE.Color;
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  fogDensity: number;
  starIntensity: number;
  cloudTint: THREE.Color;
  nightFactor: number;
}

const PRESET_PARAMS: Record<LightingPreset, { elev: number; azim: number }> = {
  dawn: { elev: 9, azim: 68 },
  day: { elev: 52, azim: 132 },
  golden: { elev: 6.5, azim: 245 },
  night: { elev: -12, azim: 210 },
};

function evalAtmosphere(elevDeg: number, azimDeg: number, rainAmt: number, out: LightingParams) {
  out.sunElevationDeg = elevDeg;
  out.sunAzimuthDeg = azimDeg;

  const dayT = THREE.MathUtils.smoothstep(elevDeg, 4, 28);
  const goldenT = Math.exp(-Math.pow((elevDeg - 5) / 10, 2));
  const nightT = 1 - THREE.MathUtils.smoothstep(elevDeg, -8, 6);

  out.nightFactor = nightT;

  const cNightZenith = new THREE.Color('#060b18');
  const cGoldZenith = new THREE.Color('#1d3557');
  const cDayZenith = new THREE.Color('#1d62a8');
  out.zenithColor.copy(cNightZenith).lerp(cGoldZenith, goldenT).lerp(cDayZenith, dayT);
  out.zenithColor.lerp(new THREE.Color(nightT > 0.5 ? '#0b1220' : '#334155'), rainAmt * 0.7);

  const cNightHoriz = new THREE.Color('#111827');
  const cGoldHoriz = new THREE.Color('#ea8c55');
  const cDayHoriz = new THREE.Color('#a3cce8');
  out.horizonColor.copy(cNightHoriz).lerp(cGoldHoriz, goldenT * 0.92).lerp(cDayHoriz, dayT);
  out.horizonColor.lerp(new THREE.Color(nightT > 0.5 ? '#162032' : '#64748b'), rainAmt * 0.68);

  const cMoon = new THREE.Color('#93c5fd');
  const cGoldSun = new THREE.Color('#ff9e57');
  const cDaySun = new THREE.Color('#fff4de');
  out.sunColor.copy(cMoon).lerp(cGoldSun, goldenT).lerp(cDaySun, dayT);

  const rainSunDim = 1 - rainAmt * 0.45;
  out.sunIntensity = (0.48 * nightT + 2.2 * goldenT * (1 - nightT) + 2.85 * dayT) * rainSunDim;

  out.hemiSky.copy(out.zenithColor).lerp(new THREE.Color('#94b8d7'), 0.45);
  out.hemiGround.set('#3d2f22').lerp(new THREE.Color('#181411'), nightT * 0.7);
  out.hemiIntensity = 0.44 + dayT * 0.55 + goldenT * 0.2 + rainAmt * 0.14;

  out.fogDensity = 0.0013 + goldenT * 0.00055 + nightT * 0.00095 + rainAmt * 0.0021;
  out.starIntensity = nightT * (1 - rainAmt * 0.9);
  out.cloudTint
    .set('#f1f5f9')
    .lerp(new THREE.Color('#ffb07a'), goldenT * 0.85)
    .lerp(new THREE.Color('#1e293b'), nightT * 0.85)
    .lerp(new THREE.Color(nightT > 0.5 ? '#0f172a' : '#475569'), rainAmt * 0.82);
}

export function createSkyAndLighting(scene: THREE.Scene, isSoftwareGl: boolean): SkyLightingRig {
  const skyGeo = new THREE.SphereGeometry(860, 32, 20);
  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.4, 0.5, 0.5).normalize() },
    uZenithColor: { value: new THREE.Color('#1d62a8') },
    uHorizonColor: { value: new THREE.Color('#a3cce8') },
    uSunColor: { value: new THREE.Color('#fff4de') },
    uCloudTint: { value: new THREE.Color('#f1f5f9') },
    uStarIntensity: { value: 0 },
    uRainAmt: { value: 0 },
  };

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uZenithColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform vec3 uCloudTint;
      uniform float uStarIntensity;
      uniform float uRainAmt;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.03;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float up = clamp(dir.y, 0.0, 1.0);

        float horizonBlend = pow(1.0 - up, 2.6);
        vec3 sky = mix(uZenithColor, uHorizonColor, horizonBlend);

        float sunCos = max(dot(dir, normalize(uSunDir)), 0.0);
        float sunGlow = pow(sunCos, 10.0) * 0.42 + pow(sunCos, 140.0) * 0.9;
        float sunDisc = smoothstep(0.9991, 0.9996, sunCos);
        sky += uSunColor * (sunGlow + sunDisc * 2.2) * smoothstep(-0.08, 0.08, uSunDir.y) * (1.0 - uRainAmt * 0.78);

        if (dir.y > 0.02) {
          vec2 cloudUv = dir.xz / (dir.y + 0.16) * 1.45 + vec2(uTime * 0.014, uTime * 0.006);
          float c = fbm(cloudUv);
          float thresh = mix(0.48, 0.24, uRainAmt);
          float cloudMask = smoothstep(thresh, thresh + 0.3, c) * smoothstep(0.02, 0.22, dir.y);
          sky = mix(sky, uCloudTint, cloudMask * mix(0.58, 0.88, uRainAmt));
        }

        if (uStarIntensity > 0.01 && dir.y > 0.02) {
          vec2 starGrid = floor(dir.xz / (dir.y + 0.4) * 180.0);
          float s = hash(starGrid);
          if (s > 0.992) {
            float twinkle = 0.65 + 0.35 * sin(uTime * 3.0 + s * 80.0);
            sky += vec3(0.9, 0.95, 1.0) * uStarIntensity * twinkle * smoothstep(0.02, 0.25, dir.y);
          }
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyMesh);

  const hemiLight = new THREE.HemisphereLight(0x87ceeb, 0x3d2f22, 0.8);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff4de, 2.5);
  sunLight.castShadow = !isSoftwareGl;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  const d = 34;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 175;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.025;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const fog = new THREE.FogExp2(0xa3cce8, 0.0042);
  scene.fog = fog;
  scene.background = new THREE.Color(0xa3cce8);

  let currentElev = PRESET_PARAMS.day.elev;
  let targetElev = PRESET_PARAMS.day.elev;
  let currentAzim = PRESET_PARAMS.day.azim;
  let targetAzim = PRESET_PARAMS.day.azim;
  let currentRain = 0;
  let targetRain = 0;

  const params: LightingParams = {
    sunElevationDeg: currentElev,
    sunAzimuthDeg: currentAzim,
    zenithColor: new THREE.Color(),
    horizonColor: new THREE.Color(),
    sunColor: new THREE.Color(),
    sunIntensity: 2.2,
    hemiSky: new THREE.Color(),
    hemiGround: new THREE.Color(),
    hemiIntensity: 0.7,
    fogDensity: 0.0045,
    starIntensity: 0,
    cloudTint: new THREE.Color(),
    nightFactor: 0,
  };

  evalAtmosphere(currentElev, currentAzim, currentRain, params);

  const sunDir = new THREE.Vector3();

  return {
    skyMesh,
    sunLight,
    hemiLight,
    fog,
    setPreset: (preset: LightingPreset) => {
      targetElev = PRESET_PARAMS[preset].elev;
      targetAzim = PRESET_PARAMS[preset].azim;
    },
    setSunElevation: (deg: number) => {
      targetElev = THREE.MathUtils.clamp(deg, -18, 75);
    },
    setRainFactor: (rain: number) => {
      targetRain = THREE.MathUtils.clamp(rain, 0, 1);
    },
    getRainFactor: () => currentRain,
    update: (dt, elapsed, playerPos) => {
      const k = 1 - Math.exp(-3.5 * dt);
      currentElev = THREE.MathUtils.lerp(currentElev, targetElev, k);
      currentAzim = THREE.MathUtils.lerp(currentAzim, targetAzim, k);
      currentRain = THREE.MathUtils.lerp(currentRain, targetRain, k);

      evalAtmosphere(currentElev, currentAzim, currentRain, params);

      const effectiveElev = currentElev < -2 ? Math.max(18, -currentElev + 12) : currentElev;
      const phi = THREE.MathUtils.degToRad(90 - effectiveElev);
      const theta = THREE.MathUtils.degToRad(currentAzim);
      sunDir.setFromSphericalCoords(1, phi, theta).normalize();

      const skyPhi = THREE.MathUtils.degToRad(90 - currentElev);
      uniforms.uSunDir.value.setFromSphericalCoords(1, skyPhi, theta).normalize();
      uniforms.uTime.value = elapsed;
      uniforms.uZenithColor.value.copy(params.zenithColor);
      uniforms.uHorizonColor.value.copy(params.horizonColor);
      uniforms.uSunColor.value.copy(params.sunColor);
      uniforms.uCloudTint.value.copy(params.cloudTint);
      uniforms.uStarIntensity.value = params.starIntensity;
      uniforms.uRainAmt.value = currentRain;

      skyMesh.position.copy(playerPos);

      const texelSize = (d * 2) / 2048;
      const snapX = Math.round(playerPos.x / texelSize) * texelSize;
      const snapZ = Math.round(playerPos.z / texelSize) * texelSize;
      sunLight.target.position.set(snapX, playerPos.y, snapZ);
      sunLight.position.set(
        snapX + sunDir.x * 70,
        playerPos.y + sunDir.y * 70,
        snapZ + sunDir.z * 70
      );

      sunLight.color.copy(params.sunColor);
      sunLight.intensity = params.sunIntensity;
      hemiLight.color.copy(params.hemiSky);
      hemiLight.groundColor.copy(params.hemiGround);
      hemiLight.intensity = params.hemiIntensity;

      fog.color.copy(params.horizonColor);
      fog.density = params.fogDensity;
      (scene.background as THREE.Color).copy(params.horizonColor);
    },
    getNightFactor: () => params.nightFactor,
    getSunElevation: () => currentElev,
    dispose: () => {
      skyGeo.dispose();
      skyMat.dispose();
    },
  };
}
