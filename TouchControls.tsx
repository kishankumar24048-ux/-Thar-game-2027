import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  DoorOpen,
  Octagon,
  Volume2,
} from 'lucide-react';
import { DriveMode, SteeringStyle } from '../game/types';

interface TouchControlsProps {
  steeringStyle: SteeringStyle;
  driveMode: DriveMode;
  isOnFoot: boolean;
  canEnterVehicle: boolean;
  onSteerChange: (steer: number) => void;
  onThrottleChange: (throttle: number) => void;
  onBrakeChange: (brake: number) => void;
  onHandbrakeChange: (active: boolean) => void;
  onHornChange: (active: boolean) => void;
  onToggleDriveMode: () => void;
  onFootMove: (forward: number, right: number) => void;
  onPunch: () => void;
  onJump: () => void;
  onToggleEnterExitCar: () => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  steeringStyle,
  driveMode,
  isOnFoot,
  canEnterVehicle,
  onSteerChange,
  onThrottleChange,
  onBrakeChange,
  onHornChange,
  onToggleDriveMode,
  onFootMove,
  onPunch,
  onJump,
  onToggleEnterExitCar,
}) => {
  const [steerDir, setSteerDir] = useState<-1 | 0 | 1>(0);
  const [wheelRotDeg, setWheelRotDeg] = useState(0); // -450 .. +450 deg
  const [gasActive, setGasActive] = useState(false);
  const [brakeActive, setBrakeActive] = useState(false);
  const [hornActive, setHornActive] = useState(false);
  const [punchActive, setPunchActive] = useState(false);
  const [stickOffset, setStickOffset] = useState({ x: 0, y: 0 });

  const steerLeftPointer = useRef<number | null>(null);
  const steerRightPointer = useRef<number | null>(null);

  const wheelPointer = useRef<number | null>(null);
  const wheelCenter = useRef({ x: 0, y: 0 });
  const prevPointerAngle = useRef<number | null>(null);
  const prevPointerX = useRef(0);
  const accumDegRef = useRef(0);
  const returnRafRef = useRef<number>(0);

  const gasPointer = useRef<number | null>(null);
  const brakePointer = useRef<number | null>(null);
  const hornPointer = useRef<number | null>(null);

  const stickPointer = useRef<number | null>(null);
  const stickCenter = useRef({ x: 0, y: 0, maxR: 48 });
  const onFootMoveRef = useRef(onFootMove);
  onFootMoveRef.current = onFootMove;

  useEffect(() => {
    return () => cancelAnimationFrame(returnRafRef.current);
  }, []);

  // Reset control states ONLY when switching between Driving and On-Foot modes
  useEffect(() => {
    cancelAnimationFrame(returnRafRef.current);
    setGasActive(false);
    setBrakeActive(false);
    setHornActive(false);
    setPunchActive(false);
    setSteerDir(0);
    setWheelRotDeg(0);
    accumDegRef.current = 0;
    setStickOffset({ x: 0, y: 0 });
    gasPointer.current = null;
    brakePointer.current = null;
    hornPointer.current = null;
    wheelPointer.current = null;
    stickPointer.current = null;
    onFootMoveRef.current(0, 0);
  }, [isOnFoot]);

  const updateButtonSteer = (left: boolean, right: boolean) => {
    const val = (left ? 1 : 0) - (right ? 1 : 0);
    setSteerDir(val as -1 | 0 | 1);
    onSteerChange(val);
  };

  // Left/Right Button Handlers
  const handleLeftDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    steerLeftPointer.current = e.pointerId;
    updateButtonSteer(true, steerRightPointer.current !== null);
  };
  const handleLeftUp = (e: React.PointerEvent) => {
    if (steerLeftPointer.current === e.pointerId) {
      steerLeftPointer.current = null;
      updateButtonSteer(false, steerRightPointer.current !== null);
    }
  };

  const handleRightDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    steerRightPointer.current = e.pointerId;
    updateButtonSteer(steerLeftPointer.current !== null, true);
  };
  const handleRightUp = (e: React.PointerEvent) => {
    if (steerRightPointer.current === e.pointerId) {
      steerRightPointer.current = null;
      updateButtonSteer(steerLeftPointer.current !== null, false);
    }
  };

  // Continuous 360+ Degree Rotatable Thar Steering Wheel Handle
  const applyWheelDeg = (deg: number) => {
    const clamped = Math.max(-450, Math.min(450, deg));
    accumDegRef.current = clamped;
    setWheelRotDeg(clamped);
    const steerVal = Math.max(-1, Math.min(1, -clamped / 360));
    onSteerChange(steerVal);
  };

  const startWheelReturn = () => {
    cancelAnimationFrame(returnRafRef.current);
    const step = () => {
      if (wheelPointer.current !== null) return;
      const cur = accumDegRef.current;
      if (Math.abs(cur) < 1.5) {
        applyWheelDeg(0);
        return;
      }
      applyWheelDeg(cur * 0.82);
      returnRafRef.current = requestAnimationFrame(step);
    };
    returnRafRef.current = requestAnimationFrame(step);
  };

  const handleWheelDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    cancelAnimationFrame(returnRafRef.current);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if synthetic or unsupported
    }
    wheelPointer.current = e.pointerId;
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    wheelCenter.current = { x: cx, y: cy };
    prevPointerX.current = e.clientX;
    const dist = Math.hypot(e.clientX - cx, e.clientY - cy);
    prevPointerAngle.current = dist > 10 ? Math.atan2(e.clientY - cy, e.clientX - cx) : null;
  };

  const handleWheelMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (wheelPointer.current !== e.pointerId) return;
    const dx = e.clientX - wheelCenter.current.x;
    const dy = e.clientY - wheelCenter.current.y;
    const dist = Math.hypot(dx, dy);

    if (dist > 14) {
      const curAng = Math.atan2(dy, dx);
      if (prevPointerAngle.current !== null) {
        let delta = curAng - prevPointerAngle.current;
        if (delta > Math.PI) delta -= Math.PI * 2;
        if (delta < -Math.PI) delta += Math.PI * 2;
        const deltaDeg = (delta * 180) / Math.PI;
        applyWheelDeg(accumDegRef.current + deltaDeg);
      }
      prevPointerAngle.current = curAng;
    } else {
      const dHoriz = e.clientX - prevPointerX.current;
      applyWheelDeg(accumDegRef.current + dHoriz * 2.2);
      prevPointerAngle.current = null;
    }
    prevPointerX.current = e.clientX;
  };

  const handleWheelUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (wheelPointer.current === e.pointerId) {
      wheelPointer.current = null;
      prevPointerAngle.current = null;
      startWheelReturn();
    }
  };

  // Large Forward (GAS) & Brake Pedals
  const handleGasDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    gasPointer.current = e.pointerId;
    setGasActive(true);
    onThrottleChange(1);
  };
  const handleGasUp = (e: React.PointerEvent) => {
    if (gasPointer.current === e.pointerId) {
      gasPointer.current = null;
      setGasActive(false);
      onThrottleChange(0);
    }
  };

  const handleBrakeDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    brakePointer.current = e.pointerId;
    setBrakeActive(true);
    onBrakeChange(1);
  };
  const handleBrakeUp = (e: React.PointerEvent) => {
    if (brakePointer.current === e.pointerId) {
      brakePointer.current = null;
      setBrakeActive(false);
      onBrakeChange(0);
    }
  };

  // Steering Wheel Center Horn Handlers
  const handleHornDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    hornPointer.current = e.pointerId;
    setHornActive(true);
    onHornChange(true);
  };
  const handleHornUp = (e: React.PointerEvent) => {
    e.stopPropagation();
    if (hornPointer.current === e.pointerId) {
      hornPointer.current = null;
      setHornActive(false);
      onHornChange(false);
    }
  };

  // Virtual On-Foot Walk Joystick Handlers
  const updateStickFromPointer = (clientX: number, clientY: number) => {
    const dx = clientX - stickCenter.current.x;
    const dy = clientY - stickCenter.current.y;
    const maxR = stickCenter.current.maxR;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(maxR, dist);
    const nx = dist > 0.01 ? dx / dist : 0;
    const ny = dist > 0.01 ? dy / dist : 0;
    const offX = nx * clampedDist;
    const offY = ny * clampedDist;
    setStickOffset({ x: offX, y: offY });
    onFootMoveRef.current(-offY / maxR, offX / maxR);
  };

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    stickPointer.current = e.pointerId;
    const rect = e.currentTarget.getBoundingClientRect();
    stickCenter.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      maxR: Math.max(34, rect.width * 0.34),
    };
    updateStickFromPointer(e.clientX, e.clientY);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointer.current !== e.pointerId) return;
    updateStickFromPointer(e.clientX, e.clientY);
  };

  const handleStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointer.current === e.pointerId) {
      stickPointer.current = null;
      setStickOffset({ x: 0, y: 0 });
      onFootMoveRef.current(0, 0);
    }
  };

  if (isOnFoot) {
    return (
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between px-4 pb-5 sm:px-7 sm:pb-7">
        {/* Left Thumb Zone: 360° Smooth Walk Joystick */}
        <div
          role="application"
          aria-label="Walk Joystick"
          onPointerDown={handleStickDown}
          onPointerMove={handleStickMove}
          onPointerUp={handleStickUp}
          onPointerCancel={handleStickUp}
          className="pointer-events-auto relative flex h-38 w-38 sm:h-44 sm:w-44 items-center justify-center rounded-full border-2 border-white/20 bg-stone-950/55 shadow-2xl touch-none"
        >
          <div className="pointer-events-none h-24 w-24 rounded-full border border-white/10" />
          <div
            style={{ transform: `translate(${stickOffset.x}px, ${stickOffset.y}px)` }}
            className="pointer-events-none absolute flex h-15 w-15 items-center justify-center rounded-full border-2 border-amber-300 bg-amber-500/90 text-[10px] font-extrabold tracking-wider text-stone-950 shadow-xl"
          >
            WALK
          </div>
        </div>

        {/* Right Thumb Zone: Enter Car + Jump + Big Punch Combat Button */}
        <div className="pointer-events-auto flex flex-col items-end gap-2.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleEnterExitCar();
            }}
            className={`flex h-11 items-center gap-1.5 rounded-xl border-2 px-3.5 text-xs font-extrabold tracking-wide shadow-lg transition-transform active:scale-95 ${
              canEnterVehicle
                ? 'border-emerald-300 bg-emerald-500 text-stone-950 animate-pulse'
                : 'border-white/20 bg-stone-900/75 text-stone-400'
            }`}
          >
            <DoorOpen className="h-4 w-4" />
            <span>{canEnterVehicle ? 'ENTER CAR' : 'CAR NEARBY'}</span>
          </button>

          <div className="flex items-end gap-3">
            <button
              type="button"
              aria-label="Jump"
              onPointerDown={(e) => {
                e.stopPropagation();
                onJump();
              }}
              className="flex h-18 w-18 sm:h-20 sm:w-20 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-sky-400/55 bg-stone-900/85 text-sky-300 shadow-lg transition-transform active:scale-95 touch-none"
            >
              <ArrowUp className="h-6 w-6" />
              <span className="text-[11px] font-bold tracking-wider">JUMP</span>
            </button>

            <button
              type="button"
              aria-label="Punch Attack"
              onPointerDown={(e) => {
                e.stopPropagation();
                setPunchActive(true);
                onPunch();
              }}
              onPointerUp={() => setPunchActive(false)}
              onPointerCancel={() => setPunchActive(false)}
              className={`flex h-25 w-25 sm:h-28 sm:w-28 flex-col items-center justify-center gap-1 rounded-2xl border-2 shadow-xl transition-transform touch-none ${
                punchActive
                  ? 'scale-92 border-amber-200 bg-orange-500 text-stone-950'
                  : 'border-orange-400/75 bg-stone-900/90 text-orange-400'
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-8 w-8"
                aria-hidden="true"
              >
                <path d="M18 11V7a2 2 0 0 0-4 0v3" />
                <path d="M14 10V5a2 2 0 0 0-4 0v5" />
                <path d="M10 10V6a2 2 0 0 0-4 0v6" />
                <path d="M6 12v-1a2 2 0 0 0-2 2v2a7 7 0 0 0 14 0v-4a2 2 0 0 0-4 0" />
              </svg>
              <span className="text-xs font-extrabold tracking-wider">PUNCH</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between px-3 pb-3.5 sm:px-7 sm:pb-6">
      {/* Left Thumb Zone: Extra-Large Rotatable Thar Steering Wheel Handle or Left/Right Buttons */}
      <div className="pointer-events-auto flex items-center gap-3">
        {steeringStyle === 'buttons' ? (
          <>
            <button
              type="button"
              aria-label="Steer Left"
              onPointerDown={handleLeftDown}
              onPointerUp={handleLeftUp}
              onPointerCancel={handleLeftUp}
              className={`flex h-20 w-20 sm:h-22 sm:w-22 items-center justify-center rounded-2xl border transition-transform touch-none ${
                steerDir === 1
                  ? 'scale-95 border-amber-400 bg-amber-500/85 text-stone-950'
                  : 'border-white/20 bg-stone-900/75 text-stone-100 active:scale-95'
              }`}
            >
              <ChevronLeft className="h-10 w-10" />
            </button>
            <button
              type="button"
              aria-label="Steer Right"
              onPointerDown={handleRightDown}
              onPointerUp={handleRightUp}
              onPointerCancel={handleRightUp}
              className={`flex h-20 w-20 sm:h-22 sm:w-22 items-center justify-center rounded-2xl border transition-transform touch-none ${
                steerDir === -1
                  ? 'scale-95 border-amber-400 bg-amber-500/85 text-stone-950'
                  : 'border-white/20 bg-stone-900/75 text-stone-100 active:scale-95'
              }`}
            >
              <ChevronRight className="h-10 w-10" />
            </button>
            <button
              type="button"
              aria-label="Horn"
              onPointerDown={handleHornDown}
              onPointerUp={handleHornUp}
              onPointerCancel={handleHornUp}
              className={`flex h-16 w-16 items-center justify-center rounded-full border transition-transform touch-none ${
                hornActive
                  ? 'scale-95 border-amber-300 bg-amber-500 text-stone-950'
                  : 'border-white/20 bg-stone-900/85 text-amber-400'
              }`}
            >
              <Volume2 className="h-7 w-7" />
            </button>
          </>
        ) : (
          <div
            role="slider"
            aria-label="Thar Steering Wheel Handle"
            aria-valuemin={-450}
            aria-valuemax={450}
            aria-valuenow={Math.round(wheelRotDeg)}
            onPointerDown={handleWheelDown}
            onPointerMove={handleWheelMove}
            onPointerUp={handleWheelUp}
            onPointerCancel={handleWheelUp}
            className="relative flex h-46 w-46 sm:h-52 sm:w-52 max-h-[44vh] max-w-[44vh] items-center justify-center rounded-full bg-stone-950/35 touch-none"
          >
            <svg
              viewBox="0 0 120 120"
              style={{ transform: `rotate(${wheelRotDeg}deg)` }}
              className="pointer-events-none h-full w-full drop-shadow-xl will-change-transform"
            >
              <circle cx="60" cy="60" r="49" fill="none" stroke="#1c1917" strokeWidth="13.5" />
              <circle cx="60" cy="60" r="49" fill="none" stroke="#44403c" strokeWidth="1.5" />
              <path
                d="M 54 11.5 A 49 49 0 0 1 66 11.5"
                fill="none"
                stroke="#dc2626"
                strokeWidth="13.5"
                strokeLinecap="butt"
              />
              <rect x="13" y="55" width="32" height="10" rx="3" fill="#a1a1aa" />
              <rect x="75" y="55" width="32" height="10" rx="3" fill="#a1a1aa" />
              <rect x="54.5" y="75" width="11" height="32" rx="3" fill="#a1a1aa" />
              <circle cx="60" cy="60" r="21" fill="#18181b" stroke="#71717a" strokeWidth="2" />
            </svg>

            {/* Enlarged Center Steering Wheel Horn Button */}
            <button
              type="button"
              aria-label="Car Horn"
              onPointerDown={handleHornDown}
              onPointerUp={handleHornUp}
              onPointerCancel={handleHornUp}
              className={`absolute flex h-15 w-15 sm:h-17 sm:w-17 flex-col items-center justify-center rounded-full border-2 shadow-lg transition-transform touch-none ${
                hornActive
                  ? 'scale-90 border-amber-200 bg-amber-500 text-stone-950'
                  : 'border-stone-500/80 bg-stone-900/95 text-amber-400 hover:border-amber-400'
              }`}
            >
              <Volume2 className="h-5 w-5" />
              <span className="text-[8.5px] font-extrabold tracking-wider leading-none mt-0.5">
                HORN
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Right Thumb Zone: Exit Car + 4H/4L toggle + TWO BIG FORWARD (GAS) & BRAKE PEDALS */}
      <div className="pointer-events-auto flex flex-col items-end gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleEnterExitCar();
            }}
            className="flex h-9 items-center gap-1 rounded-lg border border-amber-400/55 bg-stone-900/85 px-2.5 text-xs font-bold tracking-wide text-amber-300 transition-colors active:scale-95"
          >
            <DoorOpen className="h-3.5 w-3.5" />
            <span>EXIT</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleDriveMode();
            }}
            className={`flex h-9 min-w-[54px] items-center justify-center rounded-lg border px-2.5 text-xs font-bold tracking-wide transition-colors ${
              driveMode === '4L'
                ? 'border-amber-400 bg-amber-500 text-stone-950'
                : 'border-white/20 bg-stone-900/80 text-stone-200'
            }`}
          >
            {driveMode}
          </button>
        </div>

        <div className="flex items-end gap-3">
          {/* Big BRAKE Pedal (stops car, auto-reverses if held at zero speed) */}
          <button
            type="button"
            aria-label="Brake"
            onPointerDown={handleBrakeDown}
            onPointerUp={handleBrakeUp}
            onPointerCancel={handleBrakeUp}
            className={`flex h-22 w-20 sm:h-26 sm:w-24 flex-col items-center justify-center gap-1 rounded-2xl border-2 transition-transform touch-none ${
              brakeActive
                ? 'scale-95 border-red-300 bg-red-600 text-white shadow-lg'
                : 'border-red-500/50 bg-stone-900/85 text-red-400'
            }`}
          >
            <Octagon className="h-7 w-7" />
            <span className="text-xs font-bold tracking-wider">BREAK</span>
          </button>

          {/* Extra-Large Forward Drive / GAS Pedal */}
          <button
            type="button"
            aria-label="Drive Forward"
            onPointerDown={handleGasDown}
            onPointerUp={handleGasUp}
            onPointerCancel={handleGasUp}
            className={`flex h-26 w-22 sm:h-30 sm:w-26 flex-col items-center justify-center gap-1.5 rounded-2xl border-2 transition-transform touch-none ${
              gasActive
                ? 'scale-95 border-amber-200 bg-amber-500 text-stone-950 shadow-lg'
                : 'border-amber-400/60 bg-stone-900/85 text-amber-400'
            }`}
          >
            <ArrowUp className="h-8 w-8" />
            <span className="text-xs font-bold tracking-wider">GAS</span>
          </button>
        </div>
      </div>
    </div>
  );
};
