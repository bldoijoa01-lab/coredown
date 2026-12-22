/** 지도 핀은 이 브라우저에만 저장하며 월드 시드별로 구분한다. */
export interface MapPin { readonly x: number; readonly y: number }

export const MAX_MAP_PINS = 8;

/** 가까운 핀이 있으면 지우고, 없으면 새로 찍는다. 가득 차면 가장 오래된 핀을 뺀다. */
export function togglePin(pins: readonly MapPin[], at: MapPin, removeRadius: number): MapPin[] {
  const hit = pins.findIndex((pin) => Math.hypot(pin.x - at.x, pin.y - at.y) <= removeRadius);
  if (hit >= 0) return pins.filter((_, i) => i !== hit);
  return [...pins, at].slice(-MAX_MAP_PINS);
}

export function loadPins(seed: number): MapPin[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(`coredown-pins-${seed}`) ?? '[]');
    return Array.isArray(raw) ? raw.filter((p): p is MapPin => Number.isFinite(p?.x) && Number.isFinite(p?.y)).slice(-MAX_MAP_PINS) : [];
  } catch { return []; }
}

export function savePins(seed: number, pins: readonly MapPin[]): void {
  try { localStorage.setItem(`coredown-pins-${seed}`, JSON.stringify(pins)); } catch { /* 저장 공간이 없으면 이번 세션에만 남는다. */ }
}
