import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { seamless } from '../src/client/audio/clips';
import { CLIP_ORDERS, clipFiles } from '../src/client/audio/clipScript';
import { CLIP } from '../src/client/audio/levels';

const DIR = 'src/client/audio/clips';

describe('녹음한 효과음', () => {
  it('주문서에 적은 파일이 빠짐없이 있고 남는 것이 없다(scripts/make-sounds.mjs로 만든다)', () => {
    expect(readdirSync(DIR).sort()).toEqual(clipFiles().map((c) => `${c.file}.mp3`).sort());
    expect(Object.keys(CLIP).sort()).toEqual(Object.keys(CLIP_ORDERS).sort());
  });

  it('폰에서도 금방 받도록 가볍다', () => {
    const sizes = readdirSync(DIR).map((f) => statSync(`${DIR}/${f}`).size);
    expect(Math.max(...sizes)).toBeLessThan(60_000);
    expect(sizes.reduce((a, b) => a + b, 0)).toBeLessThan(1_200_000);
  });

  it('이어 트는 소리는 끝에서 앞머리로 매끄럽게 넘어간다', () => {
    const make = (length: number, rate = 1000) => { const data = new Float32Array(length); return { length, sampleRate: rate, getChannelData: () => data } as unknown as AudioBuffer; };
    const ctx = { createBuffer: (_: number, length: number, rate: number) => make(length, rate) } as unknown as BaseAudioContext;
    const raw = make(8000);
    raw.getChannelData(0).forEach((_, i, wave) => { wave[i] = Math.sin(i / 37); });
    const loop = seamless(ctx, raw).getChannelData(0);
    expect(loop.length).toBe(8000 - 200 - 600);
    expect(Math.abs(loop[0]! - loop[loop.length - 1]!)).toBeLessThan(0.05);
  });

  it('소리 파일은 Worker 안에 담지 않고 따로 올린다', () => {
    expect(readFileSync('wrangler.toml', 'utf8')).toContain('directory = "./dist-worker/files"');
  });
});
