import { Texture } from 'pixi.js';

/** 테두리가 그림 밖으로 나가는 여백(타일 한 칸 = 16). */
export const HALO_PAD = 2;
const RING = 0.75;
const COLOR = '#fff3b8';
const made = new WeakMap<Texture, Texture | null>();

/** 그림의 겉선만 남긴 밝은 테두리. 그림마다 한 번만 만든다. */
export function haloOf(texture: Texture): Texture | null {
  const known = made.get(texture);
  if (known !== undefined) return known;
  const source = texture.source.resource as unknown;
  let halo: Texture | null = null;
  if (source instanceof HTMLCanvasElement) {
    // 원래 그림의 절반 촘촘함이면 충분하다.
    const scale = texture.source.resolution / 2, w = source.width / 2, h = source.height / 2, pad = HALO_PAD * scale, ring = RING * scale;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(w + pad * 2);
    canvas.height = Math.ceil(h + pad * 2);
    const ctx = canvas.getContext('2d')!;
    for (let i = 0; i < 12; i++) ctx.drawImage(source, pad + Math.cos(i / 6 * Math.PI) * ring, pad + Math.sin(i / 6 * Math.PI) * ring, w, h);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = COLOR;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 3; i++) ctx.drawImage(source, pad, pad, w, h);
    halo = Texture.from({ resource: canvas, resolution: scale, scaleMode: 'linear' });
  }
  made.set(texture, halo);
  return halo;
}
