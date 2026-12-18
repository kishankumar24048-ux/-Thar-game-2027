import React, { useState } from 'react';
import {
  Camera,
  Car,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Coins,
  DoorOpen,
  Flame,
  Gamepad2,
  Lightbulb,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Pause,
  RotateCcw,
  Siren,
  Star,
  Sun,
  UserCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  CameraMode,
  LightingPreset,
  SteeringStyle,
  THAR_FINISHES,
  VehicleTelemetry,
} from '../game/types';
import { Minimap } from './Minimap';
import { PWAInstallButton } from './PWAInstallButton';

interface HudOverlayProps {
  telemetry: VehicleTelemetry;
  coins: number;
  activeVehicleName: string;
  cameraMode: CameraMode;
  lightingPreset: LightingPreset;
  sunElevation: number;
  selectedFinishId: string;
  muted: boolean;
  rainEnabled: boolean;
  showTouchControls: boolean;
  steeringStyle: SteeringStyle;
  housePositions: Array<{ x: number; z: number }>;
  cityBuildings: Array<{ x: number; z: number; w: number; d: number }>;
  checkpointBanner: { name: string; isLap: boolean } | null;
  missionBanner: { title: string; subtitle: string; kind: 'pickup' | 'dropoff' } | null;
  stuntBanner: { title: string; subtitle: string; coins: number } | null;
  onCameraChange: (m: CameraMode) => void;
  onLightingChange: (p: LightingPreset) => void;
  onSunElevationChange: (deg: number) => void;
  onFinishChange: (id: string) => void;
  onToggleDriveMode: () => void;
  onToggleHeadlights: () => void;
  onToggleRain: () => void;
  onToggleMute: () => void;
  onToggleTouchControls: () => void;
  onToggleSteeringStyle: () => void;
  onOpenGarage: () => void;
  onRecover: () => void;
  onPause: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onToggleEnterExitCar: () => void;
  fullMapOpen: boolean;
  onToggleFullMap: (open: boolean) => void;
}

const CAMERA_LABELS: Array<{ id: CameraMode; label: string }> = [
  { id: 'chase', label: 'Chase' },
  { id: 'cockpit', label: 'Cockpit' },
  { id: 'hood', label: 'Hood' },
  { id: 'orbit', label: 'Orbit' },
  { id: 'wheel', label: 'Axle' },
];

const SKY_PRESETS: Array<{ id: LightingPreset; label: string }> = [
  { id: 'dawn', label: 'Dawn' },
  { id: 'day', label: 'Day' },
  { id: 'golden', label: 'Golden' },
  { id: 'night', label: 'Night' },
];

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  telemetry,
  coins,
  activeVehicleName,
  cameraMode,
  lightingPreset,
  sunElevation,
  selectedFinishId,
  muted,
  rainEnabled,
  showTouchControls,
  steeringStyle,
  housePositions,
  cityBuildings,
  checkpointBanner,
  missionBanner,
  stuntBanner,
  onCameraChange,
  onLightingChange,
  onSunElevationChange,
  onFinishChange,
  onToggleDriveMode,
  onToggleHeadlights,
  onToggleRain,
  onToggleMute,
  onToggleTouchControls,
  onToggleSteeringStyle,
  onOpenGarage,
  onRecover,
  onPause,
  isFullscreen,
  onToggleFullscreen,
  onToggleEnterExitCar,
  fullMapOpen,
  onToggleFullMap,
}) => {
  const [dockOpen, setDockOpen] = useState(false);

  const surfaceLabel =
    telemetry.surface === 'asphalt'
      ? '4-Lane Highway'
      : telemetry.surface === 'mud'
      ? telemetry.mudDepth > 0.45
        ? 'Deep Mud'
        : 'Muddy Rut'
      : telemetry.surface === 'water'
      ? 'Creek Ford'
      : telemetry.surface === 'rock'
      ? 'Boulder Ridge'
      : telemetry.surface === 'dirt'
      ? 'Gravel Trail'
      : 'Alpine Grass';

  const cycleCamera = () => {
    const idx = CAMERA_LABELS.findIndex((c) => c.id === cameraMode);
    const next = CAMERA_LABELS[(idx + 1) % CAMERA_LABELS.length];
    onCameraChange(next.id);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-5">
      {/* Top Bar: Telemetry + Coins + Tasks (Left) & Quick Actions + GTA Radar (Right) */}
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        <div className="pointer-events-auto max-w-[52vw] sm:max-w-xs rounded-xl border border-white/15 bg-stone-950/82 px-2.5 py-2 sm:px-3.5 sm:py-2.5 text-stone-100">
          <div className="flex items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <div className="flex items-baseline gap-1">
                <span className="font-mono-num text-xl sm:text-3xl font-bold leading-none text-amber-400">
                  {telemetry.speedKmh}
                </span>
                <span className="text-[10px] sm:text-[11px] font-medium text-stone-400">km/h</span>
              </div>
              <span className="text-stone-600" aria-hidden="true">/</span>
              {telemetry.isOnFoot ? (
                <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] sm:text-xs font-bold text-emerald-300">
                  ON FOOT
                </span>
              ) : (
                <>
                  <span className="font-mono-num text-xs sm:text-sm font-bold text-stone-100">
                    G{telemetry.gear}
                  </span>
                  <button
                    type="button"
                    onClick={onToggleDriveMode}
                    className={`rounded px-1.5 py-0.5 text-[10px] sm:text-xs font-bold transition-colors ${
                      telemetry.driveMode === '4L'
                        ? 'bg-amber-500 text-stone-950'
                        : 'bg-stone-800 text-stone-200 hover:bg-stone-700'
                    }`}
                    title="Toggle 4H High / 4L Low-Range Torque"
                  >
                    {telemetry.driveMode}
                  </button>
                </>
              )}
            </div>

            <div className="flex items-center gap-1 font-mono-num text-xs font-bold text-amber-300">
              <Coins className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              <span>{coins.toLocaleString('en-IN')}</span>
            </div>
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] sm:text-[11px] text-stone-300">
            <span className="font-semibold text-white">{activeVehicleName}</span>
            <span className="text-stone-600" aria-hidden="true">·</span>
            <span className={telemetry.surface === 'asphalt' ? 'font-semibold text-sky-300' : telemetry.surface === 'mud' ? 'font-semibold text-amber-300' : ''}>
              {surfaceLabel}
            </span>
            <span className="hidden sm:inline text-stone-600" aria-hidden="true">·</span>
            <span className="hidden sm:inline font-mono-num text-stone-400">
              Gate {telemetry.checkpointIndex === 0 ? telemetry.totalCheckpoints : telemetry.checkpointIndex}/{telemetry.totalCheckpoints} · {formatTime(telemetry.lapTimeSec)}
            </span>
          </div>

          {/* Village Pick-and-Drop + Stunt Task Status */}
          {telemetry.targetLabel && (
            <div className="mt-1.5 flex items-center gap-1.5 border-t border-white/10 pt-1.5 text-[10px] sm:text-xs">
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${
                  telemetry.missionStage === 'pickup'
                    ? 'bg-emerald-500/20 text-emerald-400'
                    : 'bg-sky-500/20 text-sky-400'
                }`}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="h-3.5 w-3.5 transition-transform duration-75"
                  style={{ transform: `rotate(${telemetry.targetBearingDeg}deg)` }}
                  aria-hidden="true"
                >
                  <path d="M12 2L19.5 20.5L12 16.5L4.5 20.5L12 2Z" />
                </svg>
              </span>
              <div className="min-w-0 leading-tight">
                <span
                  className={`font-semibold ${
                    telemetry.missionStage === 'pickup' ? 'text-emerald-300' : 'text-sky-300'
                  }`}
                >
                  {telemetry.missionStage === 'pickup' ? 'Pick' : 'Drop'} {telemetry.passengerName}
                </span>
                <span className="text-stone-400"> · {telemetry.targetLabel} </span>
                <span className="font-mono-num font-bold text-stone-100">
                  {telemetry.targetDistM}m
                </span>
              </div>
            </div>
          )}

  {telemetry.nextStuntLabel && (
            <div className="mt-1 flex items-center justify-between gap-2 text-[10px] sm:text-[11px] text-sky-300/95">
              <span className="flex items-center gap-1 truncate">
                <Flame className="h-3 w-3 shrink-0 text-amber-400" />
                <span className="truncate">Stunt: {telemetry.nextStuntLabel}</span>
              </span>
              <span className="font-mono-num font-bold shrink-0">{telemetry.nextStuntDistM}m</span>
            </div>
          )}

          {telemetry.activeSkyTaskName && (
            <div className="mt-0.5 flex items-center justify-between gap-2 text-[10px] sm:text-[11px] text-cyan-300">
              <span className="truncate font-medium">
                Sky ({telemetry.skyTasksCompleted}/{telemetry.totalSkyTasks}): {telemetry.activeSkyTaskName}
              </span>
              <span className="font-mono-num font-bold shrink-0">{telemetry.activeSkyTaskDistM}m</span>
            </div>
          )}
        </div>

        {/* Top-Right Compact Action Cluster + GTA-Style Overhead Minimap */}
        <div className="flex flex-col items-end gap-2">
          <div className="pointer-events-auto flex max-w-[46vw] sm:max-w-none flex-wrap items-center justify-end gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={onToggleEnterExitCar}
              className={`flex h-9 sm:h-11 items-center gap-1.5 rounded-xl border px-2.5 sm:px-3 text-xs font-bold transition-colors ${
                telemetry.isOnFoot
                  ? telemetry.canEnterVehicle
                    ? 'border-emerald-300 bg-emerald-500 text-stone-950'
                    : 'border-white/15 bg-stone-950/80 text-stone-400'
                  : 'border-amber-400/45 bg-stone-950/85 text-amber-300 hover:bg-stone-900'
              }`}
              title="Exit / Enter Car (E)"
            >
              <DoorOpen className="h-4 w-4" />
              <span className="hidden sm:inline whitespace-nowrap">
                {telemetry.isOnFoot ? (telemetry.canEnterVehicle ? 'Enter Car' : 'Walk Near Car') : 'Exit Car'}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenGarage}
              className="flex h-9 sm:h-11 items-center gap-1.5 rounded-xl border border-amber-400/40 bg-stone-950/85 px-2.5 sm:px-3 text-xs font-bold text-amber-300 hover:bg-stone-900"
              title="Open Vehicle Garage"
            >
              <Car className="h-4 w-4 text-amber-400" />
              <span className="hidden sm:inline whitespace-nowrap">Garage</span>
            </button>

            <button
              type="button"
              onClick={cycleCamera}
              className="flex h-9 sm:h-11 items-center gap-1.5 rounded-xl border border-white/15 bg-stone-950/80 px-2.5 sm:px-3 text-xs font-semibold text-stone-100 hover:bg-stone-900"
              title="Cycle Camera (C)"
            >
              <Camera className="h-4 w-4 text-amber-400" />
              <span className="hidden sm:inline whitespace-nowrap">
                {CAMERA_LABELS.find((c) => c.id === cameraMode)?.label}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleRain}
              aria-label={rainEnabled ? 'Stop Rain' : 'Enable Rain'}
              className={`flex h-9 w-9 sm:h-11 sm:w-11 items-center justify-center rounded-xl border transition-colors ${
                rainEnabled
                  ? 'border-sky-400/60 bg-sky-500/25 text-sky-300'
                  : 'border-white/15 bg-stone-950/80 text-stone-200 hover:bg-stone-900'
              }`}
              title={rainEnabled ? 'Rain On' : 'Rain Off'}
            >
              <CloudRain className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onToggleHeadlights}
              aria-label="Toggle Headlights"
              className={`hidden sm:flex h-11 w-11 items-center justify-center rounded-xl border transition-colors ${
                telemetry.headlightsOn
                  ? 'border-amber-400/50 bg-amber-500/20 text-amber-300'
                  : 'border-white/15 bg-stone-950/80 text-stone-300 hover:bg-stone-900'
              }`}
              title="Headlights (L)"
            >
              <Lightbulb className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onRecover}
              aria-label="Recover Vehicle"
              className="flex h-9 w-9 sm:h-11 sm:w-11 items-center justify-center rounded-xl border border-white/15 bg-stone-950/80 text-stone-200 hover:bg-stone-900"
              title="Recover Upright (R)"
            >
              <RotateCcw className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute Sound' : 'Mute Sound'}
              className="flex h-9 w-9 sm:h-11 sm:w-11 items-center justify-center rounded-xl border border-white/15 bg-stone-950/80 text-stone-200 hover:bg-stone-900"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onToggleFullscreen}
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
              className="flex h-9 w-9 sm:h-11 sm:w-11 items-center justify-center rounded-xl border border-white/15 bg-stone-950/80 text-stone-200 hover:bg-stone-900"
              title={isFullscreen ? 'Exit Fullscreen' : 'Landscape Fullscreen'}
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>

            <PWAInstallButton variant="hud" />

            <button
              type="button"
              onClick={() => onToggleFullMap(!fullMapOpen)}
              aria-label="Open Full World Map"
              className={`flex h-9 sm:h-11 items-center gap-1 rounded-xl border px-2 sm:px-3 text-xs font-bold transition-colors ${
                fullMapOpen
                  ? 'border-amber-300 bg-amber-500 text-stone-950'
                  : 'border-amber-400/45 bg-stone-950/85 text-amber-300 hover:bg-stone-900'
              }`}
              title="Full World Map (M)"
            >
              <MapIcon className="h-4 w-4" />
              <span className="hidden sm:inline whitespace-nowrap">Map</span>
            </button>

            <button
              type="button"
              onClick={onPause}
              aria-label="Pause Menu"
              className="flex h-9 w-9 sm:h-11 sm:w-11 items-center justify-center rounded-xl border border-white/15 bg-stone-950/80 text-stone-200 hover:bg-stone-900"
              title="Pause (Esc)"
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>

          <Minimap
            telemetry={telemetry}
            housePositions={housePositions}
            cityBuildings={cityBuildings}
            fullMapOpen={fullMapOpen}
            onToggleFullMap={onToggleFullMap}
          />
        </div>
      </div>

      {/* Wanted Level & Health Alert (Only visible during Police Pursuit or Damage) */}
      {(telemetry.wantedLevel > 0 || telemetry.playerHealth < 100) && (
        <div className="pointer-events-none fixed left-1/2 top-4 flex -translate-x-1/2 flex-col items-center gap-1 rounded-xl border border-red-500/70 bg-stone-950/92 px-3.5 py-1.5 shadow-2xl">
          {telemetry.wantedLevel > 0 && (
            <div className="flex items-center gap-1.5">
              <Siren className="h-4 w-4 animate-pulse text-red-400" />
              <div className="flex items-center gap-0.5">
                {[1, 2, 3].map((lvl) => (
                  <Star
                    key={lvl}
                    className={`h-3.5 w-3.5 ${
                      lvl <= telemetry.wantedLevel
                        ? 'fill-amber-400 text-amber-300'
                        : 'text-stone-600'
                    }`}
                  />
                ))}
              </div>
              <span className="font-mono-num text-[11px] font-bold text-red-300">
                POLICE {telemetry.policeDistM !== null ? `${telemetry.policeDistM}m` : ''}
              </span>
            </div>
          )}
          <div className="flex items-center gap-1.5">
            <span className="font-mono-num text-[10px] font-bold text-red-300">HP</span>
            <div className="h-1.5 w-28 overflow-hidden rounded-full bg-stone-800">
              <div
                className="h-full bg-red-500 transition-all duration-100"
                style={{ width: `${Math.max(0, telemetry.playerHealth)}%` }}
              />
            </div>
            <span className="font-mono-num text-[10px] font-bold text-stone-200">
              {telemetry.playerHealth}%
            </span>
          </div>
          {telemetry.escapeProgress > 0 && (
            <div className="h-1 w-28 overflow-hidden rounded-full bg-stone-800">
              <div
                className="h-full bg-sky-400 transition-all duration-100"
                style={{ width: `${Math.round(telemetry.escapeProgress * 100)}%` }}
              />
            </div>
          )}
        </div>
      )}

      {/* Transient Stunt / Mission / Checkpoint Banner (Top-Center, non-blocking) */}
      {stuntBanner ? (
        <div
          className={`pointer-events-none fixed left-1/2 top-20 flex -translate-x-1/2 items-center gap-2.5 rounded-xl border bg-stone-950/94 px-4 py-2 text-left shadow-xl ${
            stuntBanner.coins < 0 ? 'border-red-500/75' : 'border-amber-400/65'
          }`}
        >
          {stuntBanner.coins < 0 ? (
            <Siren className="h-5 w-5 shrink-0 text-red-400" />
          ) : (
            <Flame className="h-5 w-5 shrink-0 text-amber-400" />
          )}
          <div>
            <div
              className={`font-display text-sm font-bold tracking-wide ${
                stuntBanner.coins < 0 ? 'text-red-300' : 'text-amber-300'
              }`}
            >
              {stuntBanner.title}
            </div>
            <div
              className={`font-mono-num text-xs font-semibold ${
                stuntBanner.coins < 0 ? 'text-red-200' : 'text-emerald-300'
              }`}
            >
              {stuntBanner.subtitle}
            </div>
          </div>
        </div>
      ) : missionBanner ? (
        <div
          className={`pointer-events-none fixed left-1/2 top-20 flex -translate-x-1/2 items-center gap-2.5 rounded-xl border bg-stone-950/92 px-4 py-2 text-left shadow-xl ${
            missionBanner.kind === 'pickup' ? 'border-emerald-400/50' : 'border-sky-400/50'
          }`}
        >
          <UserCheck
            className={`h-5 w-5 shrink-0 ${
              missionBanner.kind === 'pickup' ? 'text-emerald-400' : 'text-sky-400'
            }`}
          />
          <div>
            <div
              className={`font-display text-sm font-bold tracking-wide ${
                missionBanner.kind === 'pickup' ? 'text-emerald-300' : 'text-sky-300'
              }`}
            >
              {missionBanner.title}
            </div>
            <div className="text-xs text-stone-200">{missionBanner.subtitle}</div>
          </div>
        </div>
      ) : checkpointBanner ? (
        <div className="pointer-events-none fixed left-1/2 top-20 -translate-x-1/2 rounded-xl border border-amber-400/40 bg-stone-950/90 px-4 py-2 text-center">
          <div className="font-display text-sm font-bold tracking-wide text-amber-400">
            {checkpointBanner.isLap ? 'CIRCUIT LAP COMPLETE (+1,500 COINS)' : 'TRAIL GATE CLEARED (+250 COINS)'}
          </div>
          <div className="text-xs text-stone-200">{checkpointBanner.name}</div>
        </div>
      ) : null}

      {/* Collapsible Bottom-Center Control Dock */}
      <div className="pointer-events-none fixed bottom-3 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="pointer-events-auto flex h-10 items-center gap-1.5 rounded-t-xl border border-b-0 border-white/15 bg-stone-950/85 px-3.5 text-xs font-semibold text-stone-200 hover:text-white"
        >
          <Sun className="h-3.5 w-3.5 text-amber-400" />
          <span className="whitespace-nowrap">{dockOpen ? 'Hide Setup' : 'Sky & Setup'}</span>
          {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
        </button>

        {dockOpen && (
          <div className="pointer-events-auto w-[min(92vw,680px)] rounded-2xl border border-white/15 bg-stone-950/92 p-3.5 text-stone-100 shadow-2xl">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-stone-400">
                  <span>Sky & Lighting</span>
                  <span className="font-mono-num">{Math.round(sunElevation)}° Sun</span>
                </div>
                <div className="flex gap-1 rounded-lg bg-stone-900 p-1">
                  {SKY_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onLightingChange(p.id)}
                      className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        lightingPreset === p.id
                          ? 'bg-amber-500 text-stone-950'
                          : 'text-stone-300 hover:text-white'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="range"
                    min={-16}
                    max={72}
                    step={1}
                    value={Math.round(sunElevation)}
                    onChange={(e) => onSunElevationChange(Number(e.target.value))}
                    aria-label="Sun Elevation"
                    className="h-1.5 flex-1 cursor-pointer accent-amber-500"
                  />
                  <button
                    type="button"
                    onClick={onToggleRain}
                    className={`flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      rainEnabled
                        ? 'border-sky-400/60 bg-sky-500/20 text-sky-300'
                        : 'border-white/15 bg-stone-900 text-stone-300 hover:text-white'
                    }`}
                  >
                    <CloudRain className="h-3 w-3" />
                    <span>{rainEnabled ? 'Rain On' : 'Rain Off'}</span>
                  </button>
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-stone-400">
                  <span>Camera View</span>
                  <span>Drag screen to orbit</span>
                </div>
                <div className="flex gap-1 rounded-lg bg-stone-900 p-1">
                  {CAMERA_LABELS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onCameraChange(c.id)}
                      className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        cameraMode === c.id
                          ? 'bg-stone-100 text-stone-950'
                          : 'text-stone-300 hover:text-white'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>

                <div className="mt-2 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={onToggleTouchControls}
                    className={`flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      showTouchControls
                        ? 'border-amber-400/50 bg-amber-500/15 text-amber-300'
                        : 'border-white/15 bg-stone-900 text-stone-300'
                    }`}
                  >
                    <Gamepad2 className="h-3.5 w-3.5" />
                    <span>{showTouchControls ? 'Touch Pad On' : 'Touch Pad Off'}</span>
                  </button>

                  {showTouchControls && (
                    <button
                      type="button"
                      onClick={onToggleSteeringStyle}
                      className="h-9 rounded-lg border border-white/15 bg-stone-900 px-2.5 text-xs font-medium text-stone-200 hover:bg-stone-800 whitespace-nowrap"
                    >
                      Handle: {steeringStyle === 'wheel' ? 'Wheel' : 'Buttons'}
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
              <span className="text-xs font-medium text-stone-400">Vehicle Finish</span>
              <div className="flex flex-wrap items-center gap-2">
                {THAR_FINISHES.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onFinishChange(f.id)}
                    aria-label={f.name}
                    title={f.name}
                    style={{ backgroundColor: f.hex }}
                    className={`h-7 w-7 rounded-full border-2 transition-transform ${
                      selectedFinishId === f.id
                        ? 'scale-110 border-amber-400'
                        : 'border-white/25 hover:scale-105'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
