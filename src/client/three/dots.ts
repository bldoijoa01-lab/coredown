import * as THREE from 'three';
import { clamp, hash } from '../render/pixelRefine';
import { SKIN } from './skins';

type V3 = [number, number, number];
/** 한 줄로 꿰뚫었을 때 만나는 면: 자리, 들어가면 1·나오면 -1, 삼각형의 첫 꼭짓점과 그 안의 자리. */
export interface Hit { readonly at: number; readonly into: number; readonly t: number; readonly b: number; readonly c: number }
type Attribute = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
/** 꿰뚫은 자리의 값(색, 향한 쪽, 결의 자리). */
export const mixAt = (from: Attribute, h: Hit, k: number): number => from.getComponent(h.t, k) * (1 - h.b - h.c) + from.getComponent(h.t + 1, k) * h.b + from.getComponent(h.t + 2, k) * h.c;
/** 바깥으로 드러난 도트의 한 면. `axis`는 향한 축, `side`는 그 앞뒤, `top`은 위가 트인 도트인지. */
export interface Face { readonly cell: Readonly<V3>; readonly axis: number; readonly side: number; readonly seen: Hit; readonly top: boolean; /** 같은 쪽 네 이웃 앞이 막힌 수(구석). */ readonly nook: number }
const SIDES = [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]] as const;
/** 결마다 도트의 밝기가 흩어지는 폭. */
const GRAIN: Record<number, number> = { [SKIN.fur]: 0.3, [SKIN.hide]: 0.18, [SKIN.cloth]: 0.12, [SKIN.metal]: 0.1, [SKIN.scale]: 0.16, [SKIN.lit]: 0 };

/** 모양을 `size` 크기의 도트로 나누고 드러난 면마다 `face`를 부른다. `cell`은 원점에서 센 도트의 번호다. */
export function carve(shape: THREE.BufferGeometry, tris: readonly number[], origin: readonly [number, number, number], size: number, face: (f: Face) => void): void {
  const pos = shape.getAttribute('position'), lo: V3 = [1e9, 1e9, 1e9], hi: V3 = [-1e9, -1e9, -1e9];
  if (!tris.length) return;
  for (const t of tris) for (let k = t; k < t + 3; k++) for (let a = 0; a < 3; a++) { const v = pos.getComponent(k, a) - origin[a]!; lo[a] = Math.min(lo[a]!, v); hi[a] = Math.max(hi[a]!, v); }
  // 마디의 한가운데가 도트의 모서리라 좌우가 똑같이 나뉜다.
  const from = lo.map((v) => Math.floor(v / size) - 1) as V3, count = hi.map((v, a) => Math.ceil(v / size) + 1 - from[a]!) as V3, centre = (a: number, k: number): number => (from[a]! + k + 0.5) * size;
  const lines = [0, 1, 2].map((a) => { const u = (a + 1) % 3, v = (a + 2) % 3; return new Array<Hit[] | undefined>(count[u]! * count[v]!).fill(undefined); });
  for (const t of tris) {
    const p = [t, t + 1, t + 2].map((k) => [0, 1, 2].map((a) => pos.getComponent(k, a) - origin[a]!) as V3) as [V3, V3, V3];
    for (let a = 0; a < 3; a++) {
      const u = (a + 1) % 3, v = (a + 2) % 3, [A, B, C] = p, area = (B[u]! - A[u]!) * (C[v]! - A[v]!) - (B[v]! - A[v]!) * (C[u]! - A[u]!);
      if (Math.abs(area) < 1e-9) continue;
      const first = (c: number): number => Math.max(0, Math.ceil(Math.min(A[c]!, B[c]!, C[c]!) / size - from[c]! - 0.5)), last = (c: number): number => Math.min(count[c]! - 1, Math.floor(Math.max(A[c]!, B[c]!, C[c]!) / size - from[c]! - 0.5));
      for (let j = first(v); j <= last(v); j++) for (let i = first(u); i <= last(u); i++) {
        // 면의 이음매에 걸린 줄이 두 번 세이지 않게 아주 조금 비켜 꿰뚫는다.
        const x = centre(u, i) + size * 0.0137, y = centre(v, j) + size * 0.0071;
        const b = ((x - A[u]!) * (C[v]! - A[v]!) - (y - A[v]!) * (C[u]! - A[u]!)) / area, c = ((B[u]! - A[u]!) * (y - A[v]!) - (B[v]! - A[v]!) * (x - A[u]!)) / area, w = 1 - b - c;
        if (b < 0 || c < 0 || w < 0) continue;
        (lines[a]![j * count[u]! + i] ??= []).push({ at: A[a]! * w + B[a]! * b + C[a]! * c, into: area > 0 ? -1 : 1, t, b, c });
      }
    }
  }
  const none: Hit[] = [], line = (a: number, s: readonly number[]): Hit[] => lines[a]![s[(a + 2) % 3]! * count[(a + 1) % 3]! + s[(a + 1) % 3]!] ?? none;
  // 여섯 쪽에서 꿰뚫어 네 쪽 넘게 속이라고 하면 속이다. 바닥이나 끝이 트인 모양도 이렇게 하면 채워진다.
  const step: V3 = [1, count[0] * count[2], count[0]], votes = new Uint8Array(count[0] * count[1] * count[2]);
  for (let a = 0; a < 3; a++) {
    const u = (a + 1) % 3, v = (a + 2) % 3;
    lines[a]!.forEach((hits, k) => {
      if (!hits) return;
      if (hits.length > 1) hits.sort((p, q) => p.at - q.at);
      const start = (k % count[u]!) * step[u]! + Math.floor(k / count[u]!) * step[v]!; let next = 0, below = 0, above = 0;
      for (const h of hits) above -= h.into;
      for (let c = 0; c < count[a]!; c++) {
        for (const here = centre(a, c); next < hits.length && hits[next]!.at < here; next++) { below += hits[next]!.into; above += hits[next]!.into; }
        votes[start + c * step[a]!]! += (below > 0 ? 1 : 0) + (above > 0 ? 1 : 0);
      }
    });
  }
  const solid = (id: number): boolean => votes[id]! > 3, cell: V3 = [0, 0, 0];
  // 둘레 한 줄은 늘 비어 있어 이웃을 볼 때 밖으로 나가지 않는다.
  for (cell[1] = 0; cell[1] < count[1]; cell[1]++) for (cell[2] = 0; cell[2] < count[2]; cell[2]++) for (cell[0] = 0; cell[0] < count[0]; cell[0]++) {
    const id = cell[1] * step[1] + cell[2] * step[2] + cell[0];
    if (!solid(id)) continue;
    const top = !solid(id + step[1]);
    for (const [a, s] of SIDES) {
      if (solid(id + s * step[a]!)) continue;
      // 그쪽에서 보면 가장 먼저 닿는 면의 색을 쓴다.
      const here = centre(a, cell[a]!); let seen: Hit | null = null;
      for (const h of line(a, cell)) if (h.into === -s && (h.at - here) * s < size * 1.2 && (h.at - here) * s > -size * 0.6 && (!seen || (h.at - seen.at) * s > 0)) seen = h;
      // 트인 끝(무릎과 어깨 속)은 옆면에서 가장 가까운 색을 잇는다.
      if (!seen) for (let o = 0; o < 3 && !seen; o++) for (const h of line(o, cell)) if (!seen || Math.abs(h.at - centre(o, cell[o]!)) < Math.abs(seen.at - centre(o, cell[o]!))) seen = h;
      if (!seen) continue;
      const front = id + s * step[a]!, u = step[(a + 1) % 3]!, v = step[(a + 2) % 3]!, nook = +solid(front + u) + +solid(front - u) + +solid(front + v) + +solid(front - v);
      face({ cell: [cell[0] + from[0], cell[1] + from[1], cell[2] + from[2]], axis: a, side: s, seen, top, nook });
    }
  }
}

/**
 * 매끈한 몸을 도트로 쌓은 몸으로 바꾼다. 마디마다 제자리에서 층층이 자르므로 팔다리가 돌면 층도 함께 돈다.
 * 층에는 두께가 있어 어느 쪽에서 보아도 비지 않는다. `size`는 도트 한 변의 길이(칸)다.
 */
export function pile(shape: THREE.BufferGeometry, limbs: readonly number[], origins: readonly (readonly [number, number, number])[], size: number): THREE.BufferGeometry {
  const nor = shape.getAttribute('normal'), tint = shape.getAttribute('color'), skins = shape.getAttribute('aSkin');
  const out = { at: [] as number[], n: [] as number[], c: [] as number[], skin: [] as number[], bone: [] as number[], index: [] as number[] };
  origins.forEach((origin, bone) => {
    const tris: number[] = []; for (let t = 0; t < limbs.length; t += 3) if (limbs[t] === bone) tris.push(t);
    carve(shape, tris, origin, size, ({ cell, axis: a, side: s, seen, top }) => {
      const u = (a + 1) % 3, v = (a + 2) % 3, base = out.at.length / 3, face: V3 = [0, 0, 0], skin = skins.getX(seen.t); face[a] = s;
      // 한 층 걸러 옆면을 조금 어둡게 해 쌓은 결이 보이고, 맨 위 모서리는 닳아 밝다.
      const speck = hash(cell[0] + bone * 31, cell[2] * 7 + cell[1], 171) - 0.5, layer = a === 1 ? (s > 0 ? 1.06 : 0.8) : cell[1] % 2 ? 0.9 : 1, lit = skin === SKIN.lit, k = lit ? 1 : layer * (top && a !== 1 ? 1.08 : 1) * (1 + speck * (GRAIN[skin] ?? 0));
      const n = face.map((f, i) => mixAt(nor, seen, i) * 0.55 + f * 0.45), long = Math.hypot(...n) || 1;
      for (const [i, j] of (s > 0 ? [[0, 0], [1, 0], [1, 1], [0, 1]] : [[0, 0], [0, 1], [1, 1], [1, 0]]) as [number, number][]) {
        const p: V3 = [0, 0, 0]; p[a] = (cell[a]! + (s > 0 ? 1 : 0)) * size; p[u] = (cell[u]! + i) * size; p[v] = (cell[v]! + j) * size;
        out.at.push(p[0] + origin[0], p[1] + origin[1], p[2] + origin[2]); out.n.push(n[0]! / long, n[1]! / long, n[2]! / long);
        for (let q = 0; q < 3; q++) out.c.push(clamp(mixAt(tint, seen, q) * k, 0, 1));
        out.skin.push(lit ? SKIN.lit : SKIN.plain); out.bone.push(bone);
      }
      out.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    });
  });
  // 도트가 많아 꼭짓점 하나를 작게 담는다. 결의 자리(`uv`, `aFace`)는 쓰지 않으므로 비워 둔다.
  const made = new THREE.BufferGeometry(), n = out.bone.length, normal = new Int8Array(n * 4), index = new Uint8Array(n * 4), weight = new Uint8Array(n * 4);
  for (let k = 0; k < n; k++) { for (let a = 0; a < 3; a++) normal[k * 4 + a] = Math.round(out.n[k * 3 + a]! * 127); index[k * 4] = out.bone[k]!; weight[k * 4] = 255; }
  made.setAttribute('position', new THREE.BufferAttribute(new Float32Array(out.at), 3)); made.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true));
  made.setAttribute('color', new THREE.BufferAttribute(Uint16Array.from(out.c, (v) => Math.round(v * 65535)), 3, true)); made.setAttribute('aSkin', new THREE.BufferAttribute(new Float32Array(out.skin), 1));
  made.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4)); made.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4, true));
  made.setIndex(out.index);
  return made;
}
