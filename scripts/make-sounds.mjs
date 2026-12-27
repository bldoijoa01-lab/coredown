// 아직 없는 효과음을 일레븐랩스로 만들어 src/client/audio/clips에 넣는다. 주문은 src/client/audio/clipScript.ts에 적는다.
// 쓰는 법: node scripts/make-sounds.mjs [--list] [--raw=받은 원본을 두는 폴더] (프록시 뒤에서는 앞에 NODE_USE_ENV_PROXY=1. ffmpeg 필요. 키는 ELEVENLABS_API_KEY 또는 환경의 Network secret)
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';

const root = new URL('..', import.meta.url).pathname, out = join(root, 'src/client/audio/clips');
const vite = await createServer({ root, configFile: false, server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
const { clipFiles } = await vite.ssrLoadModule('/src/client/audio/clipScript.ts');
const todo = clipFiles().filter((c) => !existsSync(join(out, `${c.file}.mp3`)));
await vite.close();
console.log(`만들 효과음 ${todo.length}개, ${todo.reduce((n, c) => n + c.order.sec, 0).toFixed(1)}초`);
if (process.argv.includes('--list')) { for (const c of todo) console.log(c.file, c.order.sec, c.order.say); process.exit(0); }

const key = process.env.ELEVENLABS_API_KEY, raw = process.argv.find((a) => a.startsWith('--raw='))?.slice(6) ?? mkdtempSync(join(tmpdir(), 'clips-'));
mkdirSync(out, { recursive: true }); mkdirSync(raw, { recursive: true });
const RATE = 24000, ENCODE = ['-ac', '1', '-ar', String(RATE), '-b:a', '32k', '-map_metadata', '-1'];

/** 가장 큰 0.05초의 크기(dB)와 그 크기까지 처음 올라온 때(초). 소리의 시작을 맞추고 크기를 고르는 데 쓴다. */
function measure(file) {
  const pcm = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 }).stdout;
  const wave = new Float32Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.byteLength)), step = 120, span = 1200;
  let loud = 0, start = 0, peak = 0;
  for (let i = 0; i + span <= wave.length; i += step) { let sum = 0; for (let k = 0; k < span; k++) sum += wave[i + k] ** 2; loud = Math.max(loud, Math.sqrt(sum / span)); }
  for (const v of wave) peak = Math.max(peak, Math.abs(v));
  while (start < wave.length && Math.abs(wave[start]) < peak * 0.04) start++;
  return { loud: 20 * Math.log10(loud || 1e-6), start: start / RATE, length: wave.length / RATE };
}

async function make({ file, order }) {
  const from = join(raw, `${file}.mp3`), to = join(out, `${file}.mp3`);
  if (!existsSync(from)) {
    const r = await fetch('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(key ? { 'xi-api-key': key } : {}) }, body: JSON.stringify({ text: order.say, duration_seconds: order.sec, prompt_influence: order.quality ?? 0.55, loop: !!order.loop }) });
    if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 300)}`);
    writeFileSync(from, Buffer.from(await r.arrayBuffer()));
  }
  const { loud, start, length } = measure(from), gain = `volume=${(-13 - loud).toFixed(2)}dB,alimiter=limit=0.89:level=false`;
  // 이어 트는 소리의 이음매는 게임이 받아서 겹쳐 붙인다(clips.ts의 seamless).
  if (order.loop) execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', from, '-af', gain, ...ENCODE, to]);
  else {
    const head = Math.max(0, Math.min(start - 0.004, length - 0.1)), keep = Math.min(order.keep ?? order.sec, length - head), fade = Math.min(0.35, keep * 0.35);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', head.toFixed(3), '-t', keep.toFixed(3), '-i', from, '-af', `${gain},afade=t=out:st=${(keep - fade).toFixed(3)}:d=${fade.toFixed(3)}`, ...ENCODE, to]);
  }
}
let failed = 0;
await Promise.all([0, 1, 2].map(async () => { for (let c = todo.shift(); c; c = todo.shift()) try { await make(c); } catch (e) { failed++; console.error(c.file, String(e)); if (/quota|401|402/.test(String(e))) todo.length = 0; } }));
console.log(failed ? `실패 ${failed}개. 다시 실행하면 남은 것만 만든다.` : '모두 만들었다.');
process.exit(failed ? 1 : 0);
