import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, X } from 'lucide-react';
import { SKY_BRIDGE_COURSES } from '../game/skyBridges';
import { STUNT_RAMPS } from '../game/stunts';
import {
  ewRoadZ,
  MUD_PITS,
  nsRoadX,
  OUTER_RING_RADIUS,
  RAIL_RX,
  RAIL_RZ,
  trailRadiusAtAngle,
} from '../game/terrain';
import { VehicleTelemetry } from '../game/types';

interface MinimapProps {
  telemetry: VehicleTelemetry;
  housePositions: Array<{ x: number; z: number }>;
  cityBuildings?: Array<{ x: number; z: number; w: number; d: number }>;
  fullMapOpen?: boolean;
  onToggleFullMap?: (open: boolean) => void;
}

// Precomputed road, outer ring highway, railway & creek polylines
const LOOP_POLY: Array<{ x: number; z: number }> = (() => {
  const pts: Array<{ x: number; z: number }> = [];
  for (let i = 0; i <= 120; i++) {
    const th = (i / 120) * Math.PI * 2;
    const r = trailRadiusAtAngle(th);
    pts.push({ x: Math.cos(th) * r, z: Math.sin(th) * r });
  }
  return pts;
})();

const OUTER_RING_POLY: Array<{ x: number; z: number }> = (() => {
  const pts: Array<{ x: number; z: number }> = [];
  for (let i = 0; i <= 120; i++) {
    const th = (i / 120) * Math.PI * 2;
    pts.push({ x: Math.cos(th) * OUTER_RING_RADIUS, z: Math.sin(th) * OUTER_RING_RADIUS });
  }
  return pts;
})();

const BOUNDARY_RIM_POLY: Array<{ x: number; z: number }> = (() => {
  const pts: Array<{ x: number; z: number }> = [];
  for (let i = 0; i <= 90; i++) {
    const th = (i / 90) * Math.PI * 2;
    pts.push({ x: Math.cos(th) * 460, z: Math.sin(th) * 460 });
  }
  return pts;
})();

const RAIL_POLY: Array<{ x: number; z: number }> = (() => {
  const pts: Array<{ x: number; z: number }> = [];
  for (let i = 0; i <= 120; i++) {
    const th = (i / 120) * Math.PI * 2;
    pts.push({ x: Math.cos(th) * RAIL_RX, z: Math.sin(th) * RAIL_RZ });
  }
  return pts;
})();

const EW_POLY: Array<{ x: number; z: number }> = (() => {
  const pts: Array<{ x: number; z: number }> = [];
  for (let i = 0; i <= 48; i++) {
    const x = -355 + (i / 48) * 710;
    pts.push({ x, z: ewRoadZ(x) });
  }
  return pts;
})();

const NS_POLY: Array<{ x: number; z: number }> = (() => {
  const pts: Array<{ x: number; z: number }> = [];
  for (let i = 0; i <= 48; i++) {
    const z = -355 + (i / 48) * 710;
    pts.push({ x: nsRoadX(z), z });
  }
  return pts;
})();

const NS_BLVD_POLY: Array<{ x: number; z: number }> = [
  { x: 0, z: -108 },
  { x: 0, z: 108 },
];

const CITY_AVENUE_POLYS: Array<Array<{ x: number; z: number }>> = [
  [
    { x: -76, z: 44 },
    { x: 76, z: 44 },
  ],
  [
    { x: -72, z: -44 },
    { x: 76, z: -44 },
  ],
  [
    { x: 68, z: -52 },
    { x: 68, z: 52 },
  ],
  [
    { x: -68, z: -24 },
    { x: -68, z: 52 },
  ],
];

const CREEK_POLY: Array<{ x: number; z: number }> = (() => {
  const pts: Array<{ x: number; z: number }> = [];
  for (let i = 0; i <= 36; i++) {
    const x = -280 + (i / 36) * 560;
    const z = -112 - 0.42 * x + Math.sin(x * 0.03) * 14;
    pts.push({ x, z });
  }
  return pts;
})();

function renderMapCanvas(
  canvas: HTMLCanvasElement,
  telemetry: VehicleTelemetry,
  housePositions: Array<{ x: number; z: number }>,
  cityBuildings: Array<{ x: number; z: number; w: number; d: number }>,
  isFullMap: boolean,
  flashPhase: boolean
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = Math.max(88, Math.round(canvas.clientWidth || (isFullMap ? 440 : 112)));
  const cssH = Math.max(88, Math.round(canvas.clientHeight || (isFullMap ? 440 : 112)));
  const targetW = Math.round(cssW * dpr);
  const targetH = Math.round(cssH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  ctx.save();
  ctx.scale(dpr, dpr);

  const cx = cssW / 2;
  const cy = cssH / 2;
  const radius = Math.min(cssW, cssH) / 2 - 2;

  ctx.clearRect(0, 0, cssW, cssH);

  // Clip circle for Radar, rounded-square for Full World Map
  ctx.beginPath();
  if (isFullMap) {
    ctx.roundRect(1, 1, cssW - 2, cssH - 2, 16);
  } else {
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  }
  ctx.fillStyle = '#0c1510';
  ctx.fill();
  ctx.clip();

  const px = telemetry.posX;
  const pz = telemetry.posZ;
  const yaw = telemetry.yawRad;
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);

  // Radar zooms to 135m radius; Full Map renders the ENTIRE 1000m world (485m radius)
  const worldRadius = isFullMap ? 485 : 135;
  const scale = (isFullMap ? Math.min(cssW, cssH) * 0.47 : radius) / worldRadius;

  const toScreen = (wx: number, wz: number): [number, number] => {
    if (isFullMap) {
      return [cx - wx * scale, cy - wz * scale];
    }
    const dx = wx - px;
    const dz = wz - pz;
    const right = dx * -cosY + dz * sinY;
    const up = dx * sinY + dz * cosY;
    return [cx + right * scale, cy - up * scale];
  };

  // Subtle Grid / Radar rings
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.5, 0, Math.PI * 2);
  ctx.stroke();
  if (isFullMap) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.85, 0, Math.PI * 2);
    ctx.stroke();
  }

  const drawRoad = (pts: Array<{ x: number; z: number }>, closed: boolean) => {
    ctx.beginPath();
    pts.forEach((pt, idx) => {
      const [sx, sy] = toScreen(pt.x, pt.z);
      if (idx === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    if (closed) ctx.closePath();
    ctx.stroke();
  };

  // Mountain Boundary Rim (visible on Full Map)
  if (isFullMap) {
    ctx.strokeStyle = 'rgba(120, 113, 108, 0.38)';
    ctx.lineWidth = 4;
    drawRoad(BOUNDARY_RIM_POLY, true);
  }

  // Creek water ribbon
  ctx.strokeStyle = '#1e5a78';
  ctx.lineWidth = Math.max(2.6, 12 * scale);
  ctx.lineCap = 'round';
  drawRoad(CREEK_POLY, false);

  // Mud pits
  ctx.fillStyle = '#634125';
  for (const pit of MUD_PITS) {
    const [sx, sy] = toScreen(pit.x, pit.z);
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(2.5, pit.r * scale), 0, Math.PI * 2);
    ctx.fill();
  }

  // Black Asphalt Roads + Outer Ring Highway + White Center Lines
  ctx.strokeStyle = '#273549';
  ctx.lineWidth = Math.max(3.6, 13.5 * scale);
  ctx.lineJoin = 'round';
  drawRoad(LOOP_POLY, true);
  drawRoad(OUTER_RING_POLY, true);
  drawRoad(NS_POLY, false);

  ctx.strokeStyle = '#273549';
  ctx.lineWidth = Math.max(2.8, 10 * scale);
  for (let i = 0; i < CITY_AVENUE_POLYS.length; i++) {
    drawRoad(CITY_AVENUE_POLYS[i], false);
  }

  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = Math.max(0.6, 1.1 * scale);
  drawRoad(LOOP_POLY, true);
  drawRoad(OUTER_RING_POLY, true);
  drawRoad(NS_POLY, false);
  for (let i = 0; i < CITY_AVENUE_POLYS.length; i++) {
    drawRoad(CITY_AVENUE_POLYS[i], false);
  }

  // 4-Lane NS Boulevard & Express Highway
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = Math.max(4.4, 17 * scale);
  drawRoad(NS_BLVD_POLY, false);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(0.8, 1.3 * scale);
  drawRoad(NS_BLVD_POLY, false);

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = Math.max(5.0, 19.5 * scale);
  drawRoad(EW_POLY, false);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(0.9, 1.5 * scale);
  drawRoad(EW_POLY, false);

  // Railway Track Oval (dashed iron rail line)
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = Math.max(1.4, 4.2 * scale);
  ctx.setLineDash([4, 3]);
  drawRoad(RAIL_POLY, true);
  ctx.setLineDash([]);

  // 6 Elevated Sky Bridges (Glowing Cyan Paths)
  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = Math.max(1.8, 3.6 * scale);
  for (const c of SKY_BRIDGE_COURSES) {
    ctx.beginPath();
    c.segments.forEach((seg, idx) => {
      const [sx0, sy0] = toScreen(seg.x0, seg.z0);
      const [sx1, sy1] = toScreen(seg.x1, seg.z1);
      if (idx === 0) ctx.moveTo(sx0, sy0);
      if (!seg.gap) ctx.lineTo(sx1, sy1);
      else ctx.moveTo(sx1, sy1);
    });
    ctx.stroke();

    const [ex, ey] = toScreen(c.startX, c.startZ);
    ctx.fillStyle = '#06b6d4';
    ctx.beginPath();
    ctx.arc(ex, ey, isFullMap ? 3.5 : 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Modern City Buildings
  ctx.fillStyle = 'rgba(148, 163, 184, 0.5)';
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
  ctx.lineWidth = 0.7;
  for (let i = 0; i < cityBuildings.length; i++) {
    const b = cityBuildings[i];
    const [sx, sy] = toScreen(b.x, b.z);
    const bw = Math.max(2.6, b.w * scale);
    const bd = Math.max(2.6, b.d * scale);
    ctx.fillRect(sx - bw / 2, sy - bd / 2, bw, bd);
    ctx.strokeRect(sx - bw / 2, sy - bd / 2, bw, bd);
  }

  // Stunt Ramps
  ctx.fillStyle = '#38bdf8';
  for (const r of STUNT_RAMPS) {
    const [sx, sy] = toScreen(r.x, r.z);
    ctx.fillRect(sx - 2, sy - 2, 4, 4);
  }

  // Central Roundabout
  const [chX, chY] = toScreen(0, 0);
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.arc(chX, chY, Math.max(3.0, 14 * scale), 0, Math.PI * 2);
  ctx.fill();

  // Village houses
  ctx.fillStyle = '#d6c3a5';
  const hSz = Math.max(2.2, 5.5 * scale);
  for (let i = 0; i < housePositions.length; i++) {
    const hp = housePositions[i];
    const [sx, sy] = toScreen(hp.x, hp.z);
    ctx.fillRect(sx - hSz / 2, sy - hSz / 2, hSz, hSz);
  }

  // Traffic vehicle blips
  ctx.fillStyle = '#cbd5e1';
  for (let i = 0; i < telemetry.trafficBlips.length; i++) {
    const tb = telemetry.trafficBlips[i];
    const [sx, sy] = toScreen(tb.x, tb.z);
    ctx.fillRect(sx - 1.3, sy - 1.3, 2.6, 2.6);
  }

  // Express Train Blip
  if (telemetry.trainBlip) {
    const [trx, try_] = toScreen(telemetry.trainBlip.x, telemetry.trainBlip.z);
    ctx.fillStyle = '#ef4444';
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(trx, try_, isFullMap ? 5.2 : 4.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Police Cars on Map — Two-Tone RED & BLUE Flashing Siren Blips!
  const isWanted = telemetry.wantedLevel > 0;
  for (let i = 0; i < telemetry.policeBlips.length; i++) {
    const pb = telemetry.policeBlips[i];
    let [pbx, pby] = toScreen(pb.x, pb.z);

    // On corner Radar, clamp chasing police blips onto the rim so user sees direction even from far away
    if (!isFullMap && isWanted) {
      const pdx = pbx - cx;
      const pdy = pby - cy;
      const pDist = Math.hypot(pdx, pdy);
      const maxEdge = radius - 6;
      if (pDist > maxEdge) {
        pbx = cx + (pdx / pDist) * maxEdge;
        pby = cy + (pdy / pDist) * maxEdge;
      }
    }

    const blipR = isFullMap ? (isWanted ? 6.5 : 4.8) : isWanted ? 4.8 : 3.6;

    // Outer pulsing Red/Blue siren halo when chasing
    if (isWanted) {
      ctx.fillStyle = flashPhase ? 'rgba(239, 68, 68, 0.38)' : 'rgba(59, 130, 246, 0.38)';
      ctx.beginPath();
      ctx.arc(pbx, pby, blipR * 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Split Red + Blue dual-color Police Car marker (swaps sides on flash!)
    const leftColor = flashPhase ? '#ef4444' : '#2563eb';
    const rightColor = flashPhase ? '#2563eb' : '#ef4444';

    ctx.beginPath();
    ctx.arc(pbx, pby, blipR, Math.PI * 0.5, Math.PI * 1.5);
    ctx.closePath();
    ctx.fillStyle = leftColor;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(pbx, pby, blipR, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.closePath();
    ctx.fillStyle = rightColor;
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(pbx, pby, blipR, 0, Math.PI * 2);
    ctx.stroke();

    if (isFullMap && isWanted) {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('POLICE', pbx, pby - blipR - 4);
    }
  }

  // Next trail checkpoint gate
  const [cpX, cpY] = toScreen(telemetry.checkpointX, telemetry.checkpointZ);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(cpX, cpY, isFullMap ? 5 : 4, 0, Math.PI * 2);
  ctx.stroke();

  // Active Passenger Pick/Drop Target + GPS route line
  const [tx, ty] = toScreen(telemetry.targetX, telemetry.targetZ);
  const [pScreenX, pScreenY] = toScreen(px, pz);
  const missionCol = telemetry.missionStage === 'pickup' ? '#22c55e' : '#38bdf8';

  ctx.strokeStyle = missionCol;
  ctx.lineWidth = isFullMap ? 1.8 : 1.3;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(pScreenX, pScreenY);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  ctx.setLineDash([]);

  let bx = tx;
  let by = ty;
  if (!isFullMap) {
    const tdx = tx - cx;
    const tdy = ty - cy;
    const tDist = Math.hypot(tdx, tdy);
    const maxBlipR = radius - 6;
    bx = tDist > maxBlipR ? cx + (tdx / tDist) * maxBlipR : tx;
    by = tDist > maxBlipR ? cy + (tdy / tDist) * maxBlipR : ty;
  }

  ctx.fillStyle = missionCol;
  ctx.beginPath();
  ctx.arc(bx, by, isFullMap ? 5.5 : 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // Player Directional Arrow
  ctx.save();
  ctx.translate(pScreenX, pScreenY);
  if (isFullMap) {
    ctx.rotate(-yaw);
  }
  const arrScale = isFullMap ? 1.45 : 1.05;
  ctx.fillStyle = '#fbbf24';
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -6.5 * arrScale);
  ctx.lineTo(4.8 * arrScale, 4.8 * arrScale);
  ctx.lineTo(0, 2 * arrScale);
  ctx.lineTo(-4.8 * arrScale, 4.8 * arrScale);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // North indicator
  const northAng = isFullMap ? 0 : yaw;
  const nx = cx + Math.sin(northAng) * (radius - 9);
  const ny = cy - Math.cos(northAng) * (radius - 9);
  ctx.fillStyle = '#ef4444';
  ctx.font = isFullMap ? 'bold 12px sans-serif' : 'bold 8px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', nx, ny);

  ctx.restore();
}

export const Minimap: React.FC<MinimapProps> = ({
  telemetry,
  housePositions,
  cityBuildings = [],
  fullMapOpen: controlledFullMap,
  onToggleFullMap,
}) => {
  const radarCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fullCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [internalFullMap, setInternalFullMap] = useState(false);
  const [flashPhase, setFlashPhase] = useState(false);

  const isFullOpen = controlledFullMap !== undefined ? controlledFullMap : internalFullMap;
  const setFullOpen = (open: boolean) => {
    if (onToggleFullMap) onToggleFullMap(open);
    else setInternalFullMap(open);
  };

  // Continuous fast Red/Blue police flash timer whenever police are on map or full map is open
  useEffect(() => {
    if (telemetry.policeBlips.length === 0 && !isFullOpen) return;
    const timer = window.setInterval(() => {
      setFlashPhase((p) => !p);
    }, 180);
    return () => window.clearInterval(timer);
  }, [telemetry.policeBlips.length, isFullOpen]);

  useEffect(() => {
    if (radarCanvasRef.current) {
      renderMapCanvas(
        radarCanvasRef.current,
        telemetry,
        housePositions,
        cityBuildings,
        false,
        flashPhase
      );
    }
    if (isFullOpen && fullCanvasRef.current) {
      renderMapCanvas(
        fullCanvasRef.current,
        telemetry,
        housePositions,
        cityBuildings,
        true,
        flashPhase
      );
    }
  }, [telemetry, housePositions, cityBuildings, isFullOpen, flashPhase]);

  return (
    <>
      {/* Always-Visible Corner Radar Minimap (Tap to open Full Map) */}
      <button
        type="button"
        onClick={() => setFullOpen(true)}
        title="Tap to Open Full World Map (M)"
        className="pointer-events-auto relative z-20 flex h-24 w-24 sm:h-32 sm:w-32 shrink-0 items-center justify-center rounded-full border-2 border-amber-400/75 bg-stone-950/92 shadow-2xl transition-transform active:scale-95"
      >
        <canvas ref={radarCanvasRef} className="h-full w-full rounded-full" />
        <span className="pointer-events-none absolute -bottom-1.5 flex items-center gap-1 rounded-md border border-amber-400/45 bg-stone-900 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-amber-300 shadow">
          <Maximize2 className="h-2.5 w-2.5" />
          <span>MAP</span>
        </span>
      </button>

      {/* Large Full-World Tactical Map Modal */}
      {isFullOpen && (
        <div
          onClick={() => setFullOpen(false)}
          className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-stone-950/85 p-3 sm:p-5 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex flex-col items-center gap-2.5 rounded-2xl border border-white/20 bg-stone-950/95 p-3 sm:p-4 shadow-2xl"
          >
            <div className="flex w-full items-center justify-between gap-4 px-1">
              <div className="flex items-center gap-2">
                <span className="font-display text-sm sm:text-base font-bold tracking-wide text-amber-400">
                  FULL WORLD MAP
                </span>
                {telemetry.wantedLevel > 0 && (
                  <span className="rounded bg-gradient-to-r from-red-600 to-blue-600 px-2 py-0.5 text-[10px] font-extrabold text-white animate-pulse">
                    POLICE ALERT ({telemetry.policeDistM ?? '--'}m)
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setFullOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-stone-800 text-stone-200 hover:bg-stone-700"
                aria-label="Close Full Map"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <canvas
              ref={fullCanvasRef}
              className="h-[min(74vh,84vw)] w-[min(74vh,84vw)] rounded-2xl border border-white/15"
            />

            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10px] sm:text-xs font-medium text-stone-300">
              <span className="flex items-center gap-1">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-400" />
                You
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-gradient-to-r from-red-500 to-blue-500" />
                Police (Red/Blue)
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-400" />
                Mission
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-cyan-400" />
                Sky Bridges
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-red-500 ring-1 ring-yellow-300" />
                Express Train
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
