// 아직 녹음하지 않은 대사를 일레븐랩스로 녹음해 src/client/audio/voices에 넣는다.
// 받아 둔 원본이 있으면 --raw=폴더 로 넘긴다. 그러면 다시 받지 않고 효과만 새로 입힌다.
// 쓰는 법: node scripts/record-voices.mjs (프록시 뒤에서는 앞에 NODE_USE_ENV_PROXY=1) [목록만 볼 때는 --list] (ffmpeg 필요. 키는 ELEVENLABS_API_KEY 또는 환경의 Network secret)
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';

const root = new URL('..', import.meta.url).pathname, out = join(root, 'src/client/audio/voices'), API = 'https://api.elevenlabs.io';
const vite = await createServer({ root, configFile: false, server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
const { voiceLines, ACTORS } = await vite.ssrLoadModule('/src/client/audio/voiceScript.ts');
// --only=이름,이름 이면 그것만, 적은 순서대로 녹음한다(이용량이 모자랄 때).
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const missing = voiceLines().filter((line) => !existsSync(join(out, `${line.id}.mp3`)));
const todo = only ? only.flatMap((id) => missing.filter((line) => line.id === id)) : missing;
await vite.close();
console.log(`녹음할 대사 ${todo.length}개, ${todo.reduce((n, l) => n + l.text.length + l.direction.length, 0)}자`);
if (process.argv.includes('--list')) { for (const l of todo) console.log(l.id, l.direction, l.text); process.exit(0); }

const key = process.env.ELEVENLABS_API_KEY, headers = { 'Content-Type': 'application/json', ...(key ? { 'xi-api-key': key } : {}) };
const ask = async (path, init) => { const r = await fetch(API + path, { headers, ...init }); if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 300)}`); return r; };
const voices = (await (await ask('/v2/voices?page_size=100')).json()).voices;
const raw = mkdtempSync(join(tmpdir(), 'voices-')), kept = process.argv.find((a) => a.startsWith('--raw='))?.slice(6);
/** 앵커는 TV, 도담은 무전, 첫 개척단은 고장 난 무전, 함선은 스피커로 들린다. */
const TRIM = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse', LOUD = 'loudnorm=I=-18:TP=-2';
const FILTER = {
  dodam: `${TRIM},highpass=f=230,lowpass=f=5200,acompressor=ratio=3,${LOUD}`,
  anchor: `${TRIM},highpass=f=200,lowpass=f=6500,acompressor=ratio=3,${LOUD}`,
  ai: `${TRIM},highpass=f=300,lowpass=f=4200,aecho=0.8:0.6:18:0.35,${LOUD}`,
};
const LOST = `[0:a]${TRIM},atempo=0.9,highpass=f=480,lowpass=f=2500,acrusher=bits=7:mode=log:mix=0.45,acompressor=ratio=6,loudnorm=I=-17:TP=-2,aresample=24000,adelay=700,apad=pad_dur=0.7,volume='if(lt(mod(t*7.3+2*sin(t*5),5),0.45),0.12,0.75+0.25*sin(t*31))':eval=frame[v];`
  // 잡음: 밑에 깔린 치직 소리에, 켜지고 끊기는 순간과 목소리가 묻히는 순간의 큰 지직거림을 얹는다.
  + `[1:a]highpass=f=900,lowpass=f=6500,volume='0.10+0.22*random(0)*gt(random(1),0.55)+0.75*(lt(t,0.55)+lt(mod(t*7.3+2*sin(t*5),5),0.45))*random(2)':eval=frame[n];[v][n]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.7`;
async function record(line) {
  const voice = voices.find((v) => v.name.split(' ')[0] === ACTORS[line.who].voice);
  const text = line.who === 'lost' ? line.text.replace(/,/g, '…') : line.text;
  const from = join(raw, `${line.id}.mp3`), old = kept && join(kept, `${line.id}.mp3`);
  if (old && existsSync(old)) copyFileSync(old, from);
  else writeFileSync(from, Buffer.from(await (await ask(`/v1/text-to-speech/${voice.voice_id}?output_format=mp3_44100_128`, { method: 'POST', body: JSON.stringify({ text: `${line.direction} ${text}`, model_id: 'eleven_v4' }) })).arrayBuffer()));
  const effect = line.who === 'lost' ? ['-f', 'lavfi', '-i', 'anoisesrc=color=white:amplitude=0.5:sample_rate=24000', '-filter_complex', LOST] : ['-af', FILTER[line.who] ?? `${TRIM},${LOUD}`];
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', from, ...effect, '-ac', '1', '-ar', '24000', '-b:a', '32k', '-map_metadata', '-1', join(out, `${line.id}.mp3`)]);
}
let failed = 0;
await Promise.all([0, 1].map(async () => { for (let line = todo.shift(); line; line = todo.shift()) try { await record(line); } catch (e) { failed++; console.error(line.id, String(e)); if (/quota|401|402/.test(String(e))) todo.length = 0; } }));
console.log(failed ? `실패 ${failed}개. 다시 실행하면 남은 것만 녹음한다.` : '모두 녹음했다.');
process.exit(failed ? 1 : 0);
