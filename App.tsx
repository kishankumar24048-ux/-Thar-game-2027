import { useCallback, useEffect, useRef, useState } from 'react';
import { Car, Coins, FolderDown, Maximize2, Play, RotateCw } from 'lucide-react';
import { GarageModal } from './components/GarageModal';
import { HudOverlay } from './components/HudOverlay';
import { PWAInstallButton } from './components/PWAInstallButton';
import { TouchControls } from './components/TouchControls';
import { useGarageStore } from './hooks/useGarageStore';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { TharEngine } from './game/TharEngine';
import {
  CameraMode,
  GARAGE_VEHICLES,
  LightingPreset,
  SteeringStyle,
  THAR_FINISHES,
  VehicleId,
  VehicleTelemetry,
} from './game/types';

type GamePhase = 'splash' | 'title' | 'playing' | 'paused' | 'dead';

const INITIAL_TELEMETRY: VehicleTelemetry = {
  speedKmh: 0,
  rpm: 850,
  gear: 'N',
  driveMode: '4H',
  pitchDeg: 0,
  rollDeg: 0,
  surface: 'dirt',
  mudDepth: 0,
  mudCoating: 0.08,
  headlightsOn: true,
  wheels: [
    { compression: 0.5, slip: 0, mudSink: 0, surface: 'dirt' },
    { compression: 0.5, slip: 0, mudSink: 0, surface: 'dirt' },
    { compression: 0.5, slip: 0, mudSink: 0, surface: 'dirt' },
    { compression: 0.5, slip: 0, mudSink: 0, surface: 'dirt' },
  ],
  checkpointIndex: 1,
  totalCheckpoints: 12,
  lapCount: 0,
  lapTimeSec: 0,
  bestLapSec: null,
  missionStage: 'pickup',
  passengerName: 'Ramesh',
  targetLabel: 'Basecamp Village',
  targetDistM: 0,
  targetBearingDeg: 0,
  deliveriesCount: 0,
  stuntsCount: 0,
  airTimeSec: 0,
  nextStuntLabel: '4-Lane Express Launch',
  nextStuntDistM: 80,
  skyTasksCompleted: 0,
  totalSkyTasks: 6,
  activeSkyTaskName: 'Sky Walk Ridge',
  activeSkyTaskDistM: 38,
  wantedLevel: 0,
  policeDistM: null,
  escapeProgress: 0,
  posX: 196,
  posZ: 0,
  yawRad: 0,
  targetX: 196,
  targetZ: 28,
  checkpointX: 168,
  checkpointZ: 88,
  isOnFoot: false,
  canEnterVehicle: false,
  playerHealth: 100,
  isDead: false,
  trafficBlips: [],
  policeBlips: [],
  trainBlip: null,
};

async function enterFullscreenLandscape() {
  try {
    const docEl = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    if (!document.fullscreenElement) {
      if (docEl.requestFullscreen) {
        await docEl.requestFullscreen({ navigationUI: 'hide' }).catch(() => docEl.requestFullscreen?.());
      } else if (docEl.webkitRequestFullscreen) {
        docEl.webkitRequestFullscreen();
      }
    }
  } catch {
    // Browser may restrict fullscreen in embedded preview
  }
  try {
    const orient = screen.orientation as ScreenOrientation & {
      lock?: (orientation: 'landscape' | 'landscape-primary') => Promise<void>;
    };
    if (orient && typeof orient.lock === 'function') {
      await orient.lock('landscape').catch(() => {});
    }
  } catch {
    // Orientation lock may not be supported on desktop browsers
  }
}

function formatLap(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(1).padStart(4, '0');
  return `${m}:${s}`;
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TharEngine | null>(null);

  const {
    coins,
    unlockedIds,
    selectedVehicleId,
    activeSpec,
    activeColorHex,
    addCoins,
    buyVehicle,
    selectVehicle,
    setVehicleColor,
  } = useGarageStore();

  const [phase, setPhase] = useState<GamePhase>('splash');
  const [garageOpen, setGarageOpen] = useState(false);
  const [fullMapOpen, setFullMapOpen] = useState(false);
  const [telemetry, setTelemetry] = useState<VehicleTelemetry>(INITIAL_TELEMETRY);
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [lightingPreset, setLightingPreset] = useState<LightingPreset>('day');
  const [sunElevation, setSunElevation] = useState<number>(52);
  const [rainEnabled, setRainEnabled] = useState(false);
  const [finishId, setFinishId] = useState<string>(THAR_FINISHES[0].id);
  const [muted, setMuted] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const isOnline = useOnlineStatus();

  const [checkpointBanner, setCheckpointBanner] = useState<{ name: string; isLap: boolean } | null>(null);
  const [missionBanner, setMissionBanner] = useState<{
    title: string;
    subtitle: string;
    kind: 'pickup' | 'dropoff';
  } | null>(null);
  const [stuntBanner, setStuntBanner] = useState<{
    title: string;
    subtitle: string;
    coins: number;
  } | null>(null);
  const [housePositions, setHousePositions] = useState<Array<{ x: number; z: number }>>([]);
  const [cityBuildings, setCityBuildings] = useState<Array<{ x: number; z: number; w: number; d: number }>>([]);

  const [showTouchControls, setShowTouchControls] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 960;
  });
  const [steeringStyle, setSteeringStyle] = useState<SteeringStyle>('wheel');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    return Boolean(document.fullscreenElement);
  });
  const [isPortraitMobile, setIsPortraitMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.innerHeight > window.innerWidth &&
      (window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768)
    );
  });

  const heldKeysRef = useRef<Set<string>>(new Set());
  const touchInputRef = useRef({ throttle: 0, brake: 0, steer: 0, handbrake: false });
  const touchFootRef = useRef({ forward: 0, right: 0 });

  const bannerTimerRef = useRef<number | null>(null);
  const missionTimerRef = useRef<number | null>(null);
  const stuntTimerRef = useRef<number | null>(null);
  const addCoinsRef = useRef(addCoins);
  addCoinsRef.current = addCoins;

  useEffect(() => {
    const syncViewport = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
      setIsPortraitMobile(
        window.innerHeight > window.innerWidth &&
          (window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768)
      );
    };
    document.addEventListener('fullscreenchange', syncViewport);
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);
    return () => {
      document.removeEventListener('fullscreenchange', syncViewport);
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
    };
  }, []);

  // Starting Splash Screen displaying Game Name first
  useEffect(() => {
    if (phase !== 'splash') return;
    const timer = window.setTimeout(() => {
      setPhase('title');
    }, 1850);
    return () => window.clearTimeout(timer);
  }, [phase]);

  const syncMergedInput = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const keys = heldKeysRef.current;

    const kThrottle = keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0;
    const kBrake = keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0;
    const kLeft = keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0;
    const kRight = keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0;
    const kSteer = kLeft - kRight;
    const kHandbrake = keys.has('Space');

    if (engine.isPlayerOnFoot()) {
      const kbForward = kThrottle - kBrake;
      const kbRight = kRight - kLeft;
      engine.setFootMove(
        kbForward !== 0 ? kbForward : touchFootRef.current.forward,
        kbRight !== 0 ? kbRight : touchFootRef.current.right
      );
    } else {
      engine.setInput({
        throttle: Math.max(kThrottle, touchInputRef.current.throttle),
        brake: Math.max(kBrake, touchInputRef.current.brake),
        steer: kSteer !== 0 ? kSteer : touchInputRef.current.steer,
        handbrake: kHandbrake || touchInputRef.current.handbrake,
      });
    }
  }, []);

  const handleTouchFootMove = useCallback(
    (forward: number, right: number) => {
      touchFootRef.current.forward = forward;
      touchFootRef.current.right = right;
      syncMergedInput();
    },
    [syncMergedInput]
  );

  // Mount Three.js engine once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    let engine: TharEngine | null = null;
    try {
      engine = new TharEngine(
        mount,
        {
          onTelemetry: (t) => setTelemetry(t),
          onCoinsEarned: (earned) => addCoinsRef.current(earned),
          onCheckpointBanner: (name, isLap) => {
            setCheckpointBanner({ name, isLap });
            if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
            bannerTimerRef.current = window.setTimeout(() => setCheckpointBanner(null), 2600);
          },
          onMissionBanner: (title, subtitle, kind) => {
            setMissionBanner({ title, subtitle, kind });
            if (missionTimerRef.current) window.clearTimeout(missionTimerRef.current);
            missionTimerRef.current = window.setTimeout(() => setMissionBanner(null), 3200);
          },
          onStuntBanner: (title, subtitle, stuntCoins) => {
            setStuntBanner({ title, subtitle, coins: stuntCoins });
            if (stuntTimerRef.current) window.clearTimeout(stuntTimerRef.current);
            stuntTimerRef.current = window.setTimeout(() => setStuntBanner(null), 3200);
          },
          onPlayerDied: () => setPhase('dead'),
          onContextLost: (lost) => setContextLost(lost),
        },
        activeSpec,
        activeColorHex
      );
      engineRef.current = engine;
      setHousePositions(engine.getHousePositions());
      setCityBuildings(engine.getCityBuildings());
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'Unable to start 3D graphics on this device.');
    }

    return () => {
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
      if (missionTimerRef.current) window.clearTimeout(missionTimerRef.current);
      if (stuntTimerRef.current) window.clearTimeout(stuntTimerRef.current);
      engine?.dispose();
      engineRef.current = null;
    };
    // Mount once with initial garage vehicle
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startDrive = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    void enterFullscreenLandscape();
    setGarageOpen(false);
    if (phase === 'dead') {
      engine.restartAfterDeath();
    } else {
      engine.setPlaying(true);
      engine.setPaused(false);
    }
    setPhase('playing');
  }, [phase]);

  const handleToggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      void enterFullscreenLandscape();
    }
  }, []);

  const handleDownloadZip = useCallback(async (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    try {
      const res = await fetch('/thar-4x4-files.zip');
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'thar-4x4-game-files.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch {
      const a = document.createElement('a');
      a.href = '/thar-4x4-files.zip';
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    }
  }, []);

  const togglePause = useCallback(() => {
    setPhase((prev) => {
      if (prev === 'playing') {
        engineRef.current?.setPaused(true);
        return 'paused';
      }
      if (prev === 'paused') {
        engineRef.current?.setPaused(false);
        return 'playing';
      }
      return prev;
    });
  }, []);

  // Keyboard Listeners (WASD + Space + C/L/F/R + H for Horn)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (phase === 'splash') {
        setPhase('title');
        return;
      }
      if (phase === 'title' && !garageOpen && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        startDrive();
        return;
      }
      if (e.code === 'Escape') {
        if (fullMapOpen) {
          setFullMapOpen(false);
          return;
        }
        if (garageOpen) {
          setGarageOpen(false);
          return;
        }
        if (phase === 'playing' || phase === 'paused') {
          e.preventDefault();
          togglePause();
        }
        return;
      }
      if (phase !== 'playing' || garageOpen) return;

      if (!e.repeat) {
        if (e.code === 'KeyM') {
          setFullMapOpen((v) => !v);
          return;
        } else if (e.code === 'KeyE') {
          engineRef.current?.toggleEnterExitCar();
          return;
        } else if (e.code === 'KeyJ' || (engineRef.current?.isPlayerOnFoot() && e.code === 'KeyF')) {
          engineRef.current?.triggerPunch();
          return;
        } else if (engineRef.current?.isPlayerOnFoot() && e.code === 'Space') {
          e.preventDefault();
          engineRef.current?.triggerJump();
          return;
        } else if (e.code === 'KeyC') {
          const order: CameraMode[] = ['chase', 'cockpit', 'hood', 'orbit', 'wheel'];
          setCameraMode((prev) => {
            const next = order[(order.indexOf(prev) + 1) % order.length];
            engineRef.current?.setCameraMode(next);
            return next;
          });
        } else if (e.code === 'KeyL') {
          engineRef.current?.toggleHeadlights();
        } else if (e.code === 'KeyF') {
          engineRef.current?.toggleDriveMode();
        } else if (e.code === 'KeyR') {
          engineRef.current?.recoverVehicle();
        } else if (e.code === 'KeyH') {
          engineRef.current?.setHorn(true);
        }
      }

      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
        heldKeysRef.current.add(e.code);
        syncMergedInput();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyH') {
        engineRef.current?.setHorn(false);
      }
      heldKeysRef.current.delete(e.code);
      syncMergedInput();
    };

    const onBlur = () => {
      heldKeysRef.current.clear();
      touchInputRef.current = { throttle: 0, brake: 0, steer: 0, handbrake: false };
      touchFootRef.current = { forward: 0, right: 0 };
      engineRef.current?.setHorn(false);
      syncMergedInput();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [phase, garageOpen, fullMapOpen, startDrive, syncMergedInput, togglePause]);

  const handleFinishChange = (id: string) => {
    setFinishId(id);
    const fin = THAR_FINISHES.find((f) => f.id === id);
    if (fin) {
      setVehicleColor(selectedVehicleId, fin.hex);
      engineRef.current?.setBodyColor(fin.hex);
    }
  };

  const applyGarageVehicle = (id: VehicleId) => {
    const spec = GARAGE_VEHICLES.find((v) => v.id === id);
    if (!spec) return;
    engineRef.current?.setVehicle(spec, spec.defaultColorHex);
    const match = THAR_FINISHES.find((f) => f.hex.toLowerCase() === spec.defaultColorHex.toLowerCase());
    if (match) setFinishId(match.id);
  };

  const handleSelectVehicle = (id: VehicleId) => {
    if (selectVehicle(id)) {
      applyGarageVehicle(id);
    }
  };

  const handleBuyVehicle = (id: VehicleId) => {
    if (buyVehicle(id)) {
      applyGarageVehicle(id);
    }
  };

  const handleLightingChange = (preset: LightingPreset) => {
    setLightingPreset(preset);
    engineRef.current?.setLightingPreset(preset);
    const elevMap: Record<LightingPreset, number> = {
      dawn: 9,
      day: 52,
      golden: 6.5,
      night: -12,
    };
    setSunElevation(elevMap[preset]);
  };

  const handleSunElevationChange = (deg: number) => {
    setSunElevation(deg);
    engineRef.current?.setSunElevation(deg);
  };

  const handleCameraChange = (mode: CameraMode) => {
    setCameraMode(mode);
    engineRef.current?.setCameraMode(mode);
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    engineRef.current?.sound.setMuted(next);
  };

  const handleToggleRain = () => {
    const next = engineRef.current?.toggleRain();
    if (typeof next === 'boolean') {
      setRainEnabled(next);
    }
  };

  const openGarage = () => {
    if (phase === 'playing') {
      engineRef.current?.setPaused(true);
      setPhase('paused');
    }
    setGarageOpen(true);
  };

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-stone-950">
      {/* Isolated WebGL Canvas Container */}
      <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />

      {/* WebGL Error / Context Lost Fallback */}
      {(contextLost || webglError) && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-stone-950/95 p-6 text-center">
          <h2 className="font-display text-2xl font-bold text-amber-400">3D Graphics Paused</h2>
          <p className="mt-2 max-w-sm text-sm text-stone-300">
            {webglError || 'WebGL context was interrupted by the device. Reload or tap to restore the off-road trail.'}
          </p>
        </div>
      )}

      {/* INITIAL SPLASH SCREEN: Displays Game Name first on launch + enters Landscape Fullscreen on tap */}
      {phase === 'splash' && (
        <button
          type="button"
          onClick={() => {
            void enterFullscreenLandscape();
            setPhase('title');
          }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-stone-950/96 p-6 text-center transition-opacity"
        >
          <svg
            width="84"
            height="58"
            viewBox="0 0 48 34"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className="mb-4"
          >
            <rect x="1" y="2" width="46" height="30" rx="6" stroke="#F59E0B" strokeWidth="2.2" />
            <circle cx="9" cy="17" r="4.5" stroke="#FEF3C7" strokeWidth="1.8" />
            <circle cx="39" cy="17" r="4.5" stroke="#FEF3C7" strokeWidth="1.8" />
            <rect x="17" y="8" width="2" height="18" rx="1" fill="#F59E0B" />
            <rect x="21" y="8" width="2" height="18" rx="1" fill="#F59E0B" />
            <rect x="25" y="8" width="2" height="18" rx="1" fill="#F59E0B" />
            <rect x="29" y="8" width="2" height="18" rx="1" fill="#F59E0B" />
          </svg>
          <h1 className="font-display text-4xl sm:text-6xl font-bold tracking-wider text-white">
            THAR 4x4
          </h1>
          <p className="mt-2 text-sm sm:text-base font-medium tracking-wide text-amber-400">
            Off-Road · 4-Lane Highway · Stunt Simulator
          </p>
          <span className="mt-6 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-1.5 text-xs font-semibold text-amber-300">
            Tap anywhere for Landscape Fullscreen
          </span>
        </button>
      )}

      {/* TITLE SCREEN SHELL (Horizontal Landscape Lobby Layout) */}
      {phase === 'title' && (
        <div className="pointer-events-none fixed inset-0 z-30 flex flex-col items-center justify-between px-4 py-3 sm:flex-row sm:items-end sm:justify-between sm:p-7">
          <div className="pointer-events-auto w-full max-w-sm rounded-2xl border border-white/15 bg-stone-950/82 p-3.5 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <svg
                  width="44"
                  height="30"
                  viewBox="0 0 48 34"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                  className="shrink-0"
                >
                  <rect x="1" y="2" width="46" height="30" rx="6" stroke="#F59E0B" strokeWidth="2" />
                  <circle cx="9" cy="17" r="4.5" stroke="#FEF3C7" strokeWidth="1.8" />
                  <circle cx="39" cy="17" r="4.5" stroke="#FEF3C7" strokeWidth="1.8" />
                  <rect x="17" y="8" width="2" height="18" rx="1" fill="#F59E0B" />
                  <rect x="21" y="8" width="2" height="18" rx="1" fill="#F59E0B" />
                  <rect x="25" y="8" width="2" height="18" rx="1" fill="#F59E0B" />
                  <rect x="29" y="8" width="2" height="18" rx="1" fill="#F59E0B" />
                </svg>
                <div>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                    THAR 4x4
                  </h1>
                  <p className="text-xs font-medium text-amber-300/90">
                    {activeSpec.name} · {activeSpec.topSpeedKmh} km/h
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/15 px-2.5 py-1.5 font-mono-num text-xs font-bold text-amber-300">
                <Coins className="h-3.5 w-3.5 text-amber-400" />
                <span>{coins.toLocaleString('en-IN')}</span>
              </div>
            </div>

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
              <span className="text-xs font-medium text-stone-300">
                {THAR_FINISHES.find((f) => f.id === finishId)?.name || 'Custom Finish'}
              </span>
              <div className="flex items-center gap-1.5">
                {THAR_FINISHES.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => handleFinishChange(f.id)}
                    aria-label={f.name}
                    style={{ backgroundColor: f.hex }}
                    className={`h-6 w-6 rounded-full border-2 transition-transform ${
                      finishId === f.id
                        ? 'scale-110 border-amber-400'
                        : 'border-white/25 hover:scale-105'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="pointer-events-auto flex w-full max-w-md flex-col items-center gap-2.5 pb-2 sm:items-start">
            <div className="flex w-full gap-2.5">
              <button
                type="button"
                onClick={startDrive}
                className="flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-amber-500 px-6 font-display text-lg font-bold tracking-wide text-stone-950 shadow-xl transition-transform hover:bg-amber-400 active:scale-[0.98]"
              >
                <Play className="h-5 w-5 fill-stone-950" />
                <span>Start Drive</span>
              </button>

              <button
                type="button"
                onClick={() => setGarageOpen(true)}
                className="flex h-14 items-center justify-center gap-2 rounded-2xl border border-amber-400/50 bg-stone-900/95 px-5 font-display text-sm font-bold tracking-wide text-amber-300 shadow-xl transition-transform hover:bg-stone-800 active:scale-[0.98]"
              >
                <Car className="h-5 w-5 text-amber-400" />
                <span>Garage</span>
              </button>
            </div>

            <div className="flex w-full gap-2">
              <div className="flex-1">
                <PWAInstallButton variant="title" />
              </div>
              <a
                href="/thar-4x4-files.zip"
                download="thar-4x4-game-files.zip"
                onClick={handleDownloadZip}
                className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-stone-900/90 px-3.5 text-xs font-bold text-stone-100 hover:bg-stone-800 whitespace-nowrap shadow-lg"
                title="Download all game source files as ZIP"
              >
                <FolderDown className="h-4 w-4 text-amber-400 shrink-0" />
                <span>Files ZIP</span>
              </a>
            </div>
            <p className="rounded-lg bg-stone-950/75 px-3 py-1 text-center text-xs text-stone-200">
              Exit Car (E) · Walk &amp; Punch (J) · Wheel Horn (H)
            </p>
          </div>
        </div>
      )}

      {/* NON-BLOCKING PORTRAIT LANDSCAPE HELPER ON PHONES */}
      {isPortraitMobile && (phase === 'title' || phase === 'playing') && !garageOpen && (
        <button
          type="button"
          onClick={() => void enterFullscreenLandscape()}
          className="fixed left-1/2 top-3 z-40 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-amber-400/60 bg-stone-950/92 px-3.5 py-2 text-xs font-bold text-amber-300 shadow-2xl"
        >
          <RotateCw className="h-4 w-4 text-amber-400" />
          <span>Landscape Fullscreen</span>
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      )}

      {/* ACTIVE PLAYING HUD + MOBILE TOUCH CONTROLS */}
      {(phase === 'playing' || phase === 'paused') && (
        <>
          <HudOverlay
            telemetry={telemetry}
            coins={coins}
            activeVehicleName={activeSpec.name}
            cameraMode={cameraMode}
            lightingPreset={lightingPreset}
            sunElevation={sunElevation}
            selectedFinishId={finishId}
            muted={muted}
            rainEnabled={rainEnabled}
            showTouchControls={showTouchControls}
            steeringStyle={steeringStyle}
            housePositions={housePositions}
            cityBuildings={cityBuildings}
            checkpointBanner={checkpointBanner}
            missionBanner={missionBanner}
            stuntBanner={stuntBanner}
            onCameraChange={handleCameraChange}
            onLightingChange={handleLightingChange}
            onSunElevationChange={handleSunElevationChange}
            onFinishChange={handleFinishChange}
            onToggleDriveMode={() => engineRef.current?.toggleDriveMode()}
            onToggleHeadlights={() => engineRef.current?.toggleHeadlights()}
            onToggleRain={handleToggleRain}
            onToggleMute={handleToggleMute}
            onToggleTouchControls={() => setShowTouchControls((v) => !v)}
            onToggleSteeringStyle={() =>
              setSteeringStyle((s) => (s === 'wheel' ? 'buttons' : 'wheel'))
            }
            onOpenGarage={openGarage}
            onRecover={() => engineRef.current?.recoverVehicle()}
            onPause={togglePause}
            isFullscreen={isFullscreen}
            onToggleFullscreen={handleToggleFullscreen}
            onToggleEnterExitCar={() => engineRef.current?.toggleEnterExitCar()}
            fullMapOpen={fullMapOpen}
            onToggleFullMap={setFullMapOpen}
          />

          {showTouchControls && phase === 'playing' && !garageOpen && !fullMapOpen && (
            <TouchControls
              steeringStyle={steeringStyle}
              driveMode={telemetry.driveMode}
              isOnFoot={telemetry.isOnFoot}
              canEnterVehicle={telemetry.canEnterVehicle}
              onSteerChange={(steer) => {
                touchInputRef.current.steer = steer;
                syncMergedInput();
              }}
              onThrottleChange={(throttle) => {
                touchInputRef.current.throttle = throttle;
                syncMergedInput();
              }}
              onBrakeChange={(brake) => {
                touchInputRef.current.brake = brake;
                syncMergedInput();
              }}
              onHandbrakeChange={(handbrake) => {
                touchInputRef.current.handbrake = handbrake;
                syncMergedInput();
              }}
              onHornChange={(active) => {
                engineRef.current?.setHorn(active);
              }}
              onToggleDriveMode={() => engineRef.current?.toggleDriveMode()}
              onFootMove={handleTouchFootMove}
              onPunch={() => engineRef.current?.triggerPunch()}
              onJump={() => engineRef.current?.triggerJump()}
              onToggleEnterExitCar={() => engineRef.current?.toggleEnterExitCar()}
            />
          )}
        </>
      )}

      {/* PAUSE MODAL */}
      {phase === 'paused' && !garageOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-stone-950/75 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-stone-900 p-6 text-stone-100 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-bold text-white">Trail Paused</h2>
              <div className="flex items-center gap-1 font-mono-num text-xs font-bold text-amber-300">
                <Coins className="h-3.5 w-3.5 text-amber-400" />
                <span>{coins.toLocaleString('en-IN')}</span>
              </div>
            </div>
            <div className="mt-2 flex items-center gap-3 text-xs text-stone-300 font-mono-num">
              <span>Stunts: {telemetry.stuntsCount}</span>
              <span aria-hidden="true">·</span>
              <span>Drops: {telemetry.deliveriesCount}</span>
              <span aria-hidden="true">·</span>
              <span>Best: {telemetry.bestLapSec !== null ? formatLap(telemetry.bestLapSec) : '--'}</span>
            </div>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={togglePause}
                className="h-12 w-full rounded-xl bg-amber-500 font-display text-sm font-bold tracking-wide text-stone-950 hover:bg-amber-400"
              >
                Resume Drive
              </button>
              <button
                type="button"
                onClick={() => setGarageOpen(true)}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 text-sm font-bold text-amber-300 hover:bg-amber-500/25"
              >
                <Car className="h-4 w-4" />
                <span>Open Garage (Cars &amp; Upgrades)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.recoverVehicle();
                  togglePause();
                }}
                className="h-11 w-full rounded-xl border border-white/15 bg-stone-800 text-sm font-semibold text-stone-100 hover:bg-stone-700"
              >
                Recover Upright
              </button>
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.resetTrail();
                  togglePause();
                }}
                className="h-11 w-full rounded-xl border border-white/15 bg-stone-800 text-sm font-semibold text-stone-100 hover:bg-stone-700"
              >
                Restart at Trailhead
              </button>
              <PWAInstallButton variant="pause" />
              <a
                href="/thar-4x4-files.zip"
                download="thar-4x4-game-files.zip"
                onClick={handleDownloadZip}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-stone-800 text-sm font-semibold text-stone-100 hover:bg-stone-700"
              >
                <FolderDown className="h-4 w-4 text-amber-400" />
                <span>Download All Game Files (ZIP)</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* SHOT DEAD / WASTED OVERLAY WITH INSTANT RESTART */}
      {phase === 'dead' && !garageOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-red-950/65 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-sm rounded-2xl border-2 border-red-500/75 bg-stone-950/92 p-6 text-center text-stone-100 shadow-2xl">
            <div className="mx-auto mb-2 inline-flex rounded-lg border border-red-500/50 bg-red-500/15 px-3 py-1 text-xs font-extrabold tracking-widest text-red-400">
              POLICE ENCOUNTER
            </div>
            <h2 className="font-display text-4xl font-extrabold tracking-wider text-red-500">
              WASTED
            </h2>
            <p className="mt-2 text-sm text-stone-300">
              Police officers shot you down! Restart to drive again.
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => {
                  void enterFullscreenLandscape();
                  engineRef.current?.restartAfterDeath();
                  setPhase('playing');
                }}
                className="flex h-13 w-full items-center justify-center gap-2 rounded-xl bg-amber-500 font-display text-base font-bold tracking-wide text-stone-950 shadow-xl hover:bg-amber-400 active:scale-[0.98]"
              >
                <Play className="h-5 w-5 fill-stone-950" />
                <span>Restart Game</span>
              </button>
              <button
                type="button"
                onClick={() => setGarageOpen(true)}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-stone-900 text-sm font-bold text-amber-300 hover:bg-stone-800"
              >
                <Car className="h-4 w-4" />
                <span>Open Garage</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VEHICLE GARAGE MODAL */}
      <GarageModal
        open={garageOpen}
        coins={coins}
        unlockedIds={unlockedIds}
        selectedVehicleId={selectedVehicleId}
        onClose={() => setGarageOpen(false)}
        onSelectVehicle={handleSelectVehicle}
        onBuyVehicle={handleBuyVehicle}
        onDriveNow={startDrive}
      />

      {!isOnline && (
        <div className="pointer-events-none fixed bottom-3 left-3 z-50 rounded-lg border border-amber-400/40 bg-stone-950/90 px-3 py-1.5 text-xs font-medium text-amber-300">
          Offline Mode — Cached game files active
        </div>
      )}
    </div>
  );
}
