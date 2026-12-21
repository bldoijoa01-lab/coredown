/** 날씨·시간 시스템. 날씨는 시드·날짜·시각에서 결정되므로 모든 참가자와 저장 파일이 같은 값을 본다. */
export type Weather = 'clear' | 'rain' | 'fog';

export const WEATHER_LABELS: Record<Weather, string> = { clear: '맑음', rain: '비', fog: '안개' };

/** 하루를 4칸(칸당 2분 30초)으로 나눠 날씨가 바뀐다. */
const SLOTS_PER_DAY = 4;

export const WEATHER_NOTICES: Record<Weather, string> = {
  clear: '날씨가 갰어요.',
  rain: '비가 와요. 태양광이 줄고, 둥지는 덜 자극돼요.',
  fog: '안개가 꼈어요. 멀리 보이지 않으니 조심하세요.',
};

export function weatherAt(seed: number, day: number, timeOfDay: number): Weather {
  const slot = Math.min(SLOTS_PER_DAY - 1, Math.floor(timeOfDay * SLOTS_PER_DAY));
  // 첫날 낮은 항상 맑아 처음 보는 지형을 가리지 않는다.
  if (day <= 1 && slot <= 2) return 'clear';
  let h = Math.imul(seed | 0, 0x85ebca6b) ^ Math.imul(day * SLOTS_PER_DAY + slot, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  const roll = ((h ^ (h >>> 16)) >>> 0) / 0x100000000;
  return roll < 0.65 ? 'clear' : roll < 0.87 ? 'rain' : 'fog';
}

export function timeLabel(timeOfDay: number): string {
  if (timeOfDay < 0.2 || timeOfDay >= 0.8) return '밤';
  if (timeOfDay < 0.3) return '새벽';
  if (timeOfDay < 0.56) return '낮';
  return '노을';
}
