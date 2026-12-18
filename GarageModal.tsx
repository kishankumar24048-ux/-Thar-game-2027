import React from 'react';
import { Check, Coins, Gauge, Lock, Mountain, Play, X, Zap } from 'lucide-react';
import { GARAGE_VEHICLES, VehicleId, VehicleSpec } from '../game/types';

interface GarageModalProps {
  open: boolean;
  coins: number;
  unlockedIds: VehicleId[];
  selectedVehicleId: VehicleId;
  onClose: () => void;
  onSelectVehicle: (id: VehicleId) => void;
  onBuyVehicle: (id: VehicleId) => void;
  onDriveNow?: () => void;
}

function formatCoins(n: number): string {
  return n.toLocaleString('en-IN');
}

const VehicleSilhouette: React.FC<{ spec: VehicleSpec; locked: boolean }> = ({ spec, locked }) => {
  const fill = locked ? '#52525b' : spec.defaultColorHex;
  const stroke = locked ? '#71717a' : '#f59e0b';

  if (spec.id === 'lamborghini' || spec.id === 'sportscar') {
    const isLambo = spec.id === 'lamborghini';
    return (
      <svg viewBox="0 0 120 48" className="h-12 w-28 shrink-0" aria-hidden="true">
        <path
          d={
            isLambo
              ? 'M8 31 L24 22 L48 16 L76 17 L106 25 L112 31 L104 34 L14 34 Z'
              : 'M10 31 L26 23 L46 15 L78 16 L104 24 L110 31 L102 34 L14 34 Z'
          }
          fill={fill}
          stroke={stroke}
          strokeWidth="1.6"
        />
        <polygon points="48,18 72,18 82,24 38,24" fill="#0f172a" />
        <line x1="16" y1="23" x2="10" y2="16" stroke={stroke} strokeWidth="2.2" />
        <circle cx="31" cy="34" r="7.5" fill="#18181b" stroke="#d4d4d8" strokeWidth="2" />
        <circle cx="89" cy="34" r="7.5" fill="#18181b" stroke="#d4d4d8" strokeWidth="2" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 120 48" className="h-12 w-28 shrink-0" aria-hidden="true">
      <path
        d={
          spec.id === 'thar'
            ? 'M16 32 L16 14 L56 14 L64 21 L104 22 L106 32 Z'
            : 'M12 32 L18 14 L62 13 L78 21 L106 23 L108 32 Z'
        }
        fill={fill}
        stroke={stroke}
        strokeWidth="1.6"
      />
      <rect x="24" y="16" width="24" height="8" rx="1.5" fill="#0f172a" />
      <polygon points="52,16 62,16 72,22 52,22" fill="#0f172a" />
      <circle cx="32" cy="34" r="8" fill="#18181b" stroke="#d4d4d8" strokeWidth="2" />
      <circle cx="88" cy="34" r="8" fill="#18181b" stroke="#d4d4d8" strokeWidth="2" />
    </svg>
  );
};

export const GarageModal: React.FC<GarageModalProps> = ({
  open,
  coins,
  unlockedIds,
  selectedVehicleId,
  onClose,
  onSelectVehicle,
  onBuyVehicle,
  onDriveNow,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/88 p-3 sm:p-5">
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-stone-900 text-stone-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3.5 sm:px-6">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
              Vehicle Garage
            </h2>
            <p className="text-xs text-stone-400">
              Earn coins from Stunt Jumps, Highway Tasks &amp; Village Pickups
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/15 px-3 py-1.5 font-mono-num text-sm font-bold text-amber-300">
              <Coins className="h-4 w-4 text-amber-400" />
              <span>{formatCoins(coins)}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Garage"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-stone-800 text-stone-200 hover:bg-stone-700"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Vehicle Cards List */}
        <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
          {GARAGE_VEHICLES.map((spec) => {
            const isUnlocked = unlockedIds.includes(spec.id);
            const isSelected = selectedVehicleId === spec.id;
            const canAfford = coins >= spec.price;

            const speedPct = Math.min(100, Math.round((spec.topSpeedKmh / 230) * 100));
            const accelPct = Math.min(100, Math.round((spec.accelMultiplier / 2.0) * 100));
            const offroadPct = Math.min(100, Math.round((spec.offroadGrip / 1.1) * 100));

            return (
              <div
                key={spec.id}
                className={`relative flex flex-col gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between ${
                  isSelected
                    ? 'border-amber-400/70 bg-amber-500/10'
                    : isUnlocked
                    ? 'border-white/15 bg-stone-950/60'
                    : 'border-white/10 bg-stone-950/85'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <div className="relative flex h-16 w-28 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-stone-900/90">
                    <VehicleSilhouette spec={spec} locked={!isUnlocked} />
                    {!isUnlocked && (
                      <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-stone-950/55">
                        <div className="flex h-8 w-8 items-center justify-center rounded-full border border-amber-400/40 bg-stone-900 text-amber-400 shadow">
                          <Lock className="h-4 w-4" />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-base font-bold text-white truncate">
                        {spec.name}
                      </h3>
                      {!isUnlocked && (
                        <Lock className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-label="Locked" />
                      )}
                    </div>
                    <p className="text-xs text-stone-400">
                      {spec.category} · {spec.subtitle}
                    </p>

                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-stone-300 font-mono-num">
                      <span className="inline-flex items-center gap-1">
                        <Gauge className="h-3 w-3 text-amber-400" />
                        {spec.topSpeedKmh} km/h
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Zap className="h-3 w-3 text-sky-400" />
                        Power {accelPct}%
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Mountain className="h-3 w-3 text-emerald-400" />
                        4x4 {offroadPct}%
                      </span>
                    </div>

                    <div className="mt-1.5 h-1.5 w-44 overflow-hidden rounded-full bg-stone-800">
                      <div
                        className="h-full rounded-full bg-amber-500"
                        style={{ width: `${speedPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Action Button */}
                <div className="flex shrink-0 items-center justify-end gap-2 sm:flex-col sm:items-end">
                  {isUnlocked ? (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectVehicle(spec.id);
                        if (isSelected && onDriveNow) onDriveNow();
                      }}
                      className={`flex h-11 min-w-[132px] items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-bold tracking-wide transition-colors whitespace-nowrap ${
                        isSelected
                          ? 'bg-amber-500 text-stone-950 hover:bg-amber-400'
                          : 'border border-white/20 bg-stone-800 text-stone-100 hover:bg-stone-700'
                      }`}
                    >
                      {isSelected ? (
                        <>
                          <Check className="h-4 w-4" />
                          <span>Equipped</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5 fill-current" />
                          <span>Select Car</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => onBuyVehicle(spec.id)}
                      className={`flex h-11 min-w-[152px] items-center justify-center gap-1.5 rounded-xl px-4 font-mono-num text-xs font-bold transition-colors whitespace-nowrap ${
                        canAfford
                          ? 'bg-emerald-500 text-stone-950 hover:bg-emerald-400'
                          : 'cursor-not-allowed border border-white/10 bg-stone-800/80 text-stone-400'
                      }`}
                    >
                      <Lock className="h-3.5 w-3.5 shrink-0" />
                      <span>Buy · {formatCoins(spec.price)}</span>
                    </button>
                  )}

                  {!isUnlocked && !canAfford && (
                    <span className="font-mono-num text-[11px] text-amber-300/85">
                      Need {formatCoins(spec.price - coins)} more coins
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-white/10 bg-stone-950/60 px-4 py-3 sm:px-6">
          <span className="text-xs text-stone-400">
            Stunts (+800–1,500) · Passenger Drops (+1,500) · Checkpoints (+250)
          </span>
          {onDriveNow && (
            <button
              type="button"
              onClick={onDriveNow}
              className="flex h-10 items-center gap-1.5 rounded-xl bg-amber-500 px-4 font-display text-xs font-bold text-stone-950 hover:bg-amber-400 whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5 fill-stone-950" />
              <span>Drive Now</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
