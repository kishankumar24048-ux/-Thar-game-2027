import { useCallback, useEffect, useState } from 'react';
import { GARAGE_VEHICLES, VehicleId } from '../game/types';

interface GarageSaveData {
  coins: number;
  unlockedIds: VehicleId[];
  selectedVehicleId: VehicleId;
  colorsByVehicle: Partial<Record<VehicleId, string>>;
}

const STORAGE_KEY = 'thar4x4_garage_save_v1';

const DEFAULT_SAVE: GarageSaveData = {
  coins: 2500,
  unlockedIds: ['thar'],
  selectedVehicleId: 'thar',
  colorsByVehicle: {},
};

function loadSave(): GarageSaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SAVE;
    const parsed = JSON.parse(raw) as Partial<GarageSaveData>;
    const validIds = new Set(GARAGE_VEHICLES.map((v) => v.id));
    const unlocked = Array.isArray(parsed.unlockedIds)
      ? parsed.unlockedIds.filter((id): id is VehicleId => validIds.has(id))
      : ['thar' as VehicleId];
    if (!unlocked.includes('thar')) unlocked.unshift('thar');
    const selected =
      parsed.selectedVehicleId && unlocked.includes(parsed.selectedVehicleId)
        ? parsed.selectedVehicleId
        : 'thar';
    return {
      coins: typeof parsed.coins === 'number' && parsed.coins >= 0 ? Math.floor(parsed.coins) : DEFAULT_SAVE.coins,
      unlockedIds: unlocked,
      selectedVehicleId: selected,
      colorsByVehicle: parsed.colorsByVehicle && typeof parsed.colorsByVehicle === 'object' ? parsed.colorsByVehicle : {},
    };
  } catch {
    return DEFAULT_SAVE;
  }
}

export function useGarageStore() {
  const [save, setSave] = useState<GarageSaveData>(() => loadSave());

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
    } catch {
      // Ignore storage quota errors
    }
  }, [save]);

  const addCoins = useCallback((amount: number) => {
    if (amount === 0) return;
    setSave((prev) => ({ ...prev, coins: Math.max(0, prev.coins + Math.round(amount)) }));
  }, []);

  const buyVehicle = useCallback((id: VehicleId): boolean => {
    const spec = GARAGE_VEHICLES.find((v) => v.id === id);
    if (!spec) return false;
    let purchased = false;
    setSave((prev) => {
      if (prev.unlockedIds.includes(id)) {
        purchased = true;
        return { ...prev, selectedVehicleId: id };
      }
      if (prev.coins < spec.price) {
        return prev;
      }
      purchased = true;
      return {
        ...prev,
        coins: prev.coins - spec.price,
        unlockedIds: [...prev.unlockedIds, id],
        selectedVehicleId: id,
      };
    });
    return purchased;
  }, []);

  const selectVehicle = useCallback((id: VehicleId): boolean => {
    let ok = false;
    setSave((prev) => {
      if (!prev.unlockedIds.includes(id)) return prev;
      ok = true;
      return { ...prev, selectedVehicleId: id };
    });
    return ok;
  }, []);

  const setVehicleColor = useCallback((id: VehicleId, hex: string) => {
    setSave((prev) => ({
      ...prev,
      colorsByVehicle: { ...prev.colorsByVehicle, [id]: hex },
    }));
  }, []);

  const activeSpec =
    GARAGE_VEHICLES.find((v) => v.id === save.selectedVehicleId) || GARAGE_VEHICLES[0];
  const activeColorHex =
    save.colorsByVehicle[activeSpec.id] || activeSpec.defaultColorHex;

  return {
    coins: save.coins,
    unlockedIds: save.unlockedIds,
    selectedVehicleId: activeSpec.id,
    activeSpec,
    activeColorHex,
    addCoins,
    buyVehicle,
    selectVehicle,
    setVehicleColor,
  };
}
