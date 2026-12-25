/** 고를 수 있는 머리. 색으로 구별하며, 색마다 모양이 정해져 있다(0 짧은 머리, 1 묶은 머리, 2 단발). */
export const HAIRS = [
  { color: '#3a2a26', style: 0 }, { color: '#8a5230', style: 0 }, { color: '#2c2b38', style: 1 }, { color: '#b5713a', style: 1 },
  { color: '#5a3324', style: 2 }, { color: '#e2b04e', style: 2 }, { color: '#c4492f', style: 1 }, { color: '#b9bfc9', style: 0 },
] as const;
/** 우주복 시절에 고른 바이저 색은 같은 차례의 머리로 읽는다. */
const VISORS = ['#8af7ed', '#f8dd82', '#f79bc4', '#9aafff', '#aff784', '#ffffff'];

export function hairOf(color?: string): { readonly color: string; readonly style: number } {
  const old = color ? VISORS.indexOf(color) : 0;
  return HAIRS.find((hair) => hair.color === color) ?? HAIRS[old] ?? { color: color!, style: 0 };
}
