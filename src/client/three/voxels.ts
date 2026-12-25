import type * as THREE from 'three';
import { Sculpt } from './shapes';

/** 도트 그림에 두께를 주어 손에 쥘 물건으로 만든다. 쥔 자리(`ax`, `ay`)가 원점, 그림의 오른쪽이 앞(+z)이다. */
export function voxels(canvas: HTMLCanvasElement, ax: number, ay: number, size: number, flat: boolean): THREE.BufferGeometry {
  const { width: w, height: h } = canvas, data = canvas.getContext('2d')!.getImageData(0, 0, w, h).data, s = new Sculpt().as('plain'), thick = size * (flat ? 4 : 2.6);
  const at = (x: number, y: number): string => { const k = (y * w + x) * 4; return data[k + 3]! < 128 ? '' : `#${[0, 1, 2].map((c) => data[k + c]!.toString(16).padStart(2, '0')).join('')}`; };
  // 2D 그림의 검은 테두리는 두께가 생기면 투박해서 벗겨 낸다.
  for (let layer = 0; layer < 2; layer++) {
    const drop: number[] = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4;
      if (data[k + 3]! >= 128 && data[k]! + data[k + 1]! + data[k + 2]! < 150 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => x + i! < 0 || x + i! >= w || y + j! < 0 || y + j! >= h || data[k + (j! * w + i!) * 4 + 3]! < 128)) drop.push(k + 3);
    }
    for (const k of drop) data[k] = 0;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w;) {
    const tone = at(x, y); let n = 1;
    if (!tone) { x++; continue; }
    while (x + n < w && at(x + n, y) === tone) n++;
    const mid = (x + n / 2 - ax * w) * size, up = (ay * h - y - 1) * size, rim = !at(x - 1 < 0 ? 0 : x - 1, y) || x === 0 ? 0.8 : 1;
    // 무기는 앞으로 뻗고, 물건은 앞에서 그림이 보이게 든다.
    if (flat) s.box(mid, up, 0, n * size, size, thick * rim, tone); else s.box(0, up, mid, thick * rim, size, n * size, tone);
    x += n;
  }
  return s.done();
}
