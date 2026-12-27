// 빌드된 게임 화면(dist)을 Worker 안에 담을 수 있는 모듈(dist-worker/assets.mjs)로 만든다.
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, relative, sep } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const distDir = join(root, 'dist');
const outDir = join(root, 'dist-worker');

const TYPES = {
  '.html': ['text/html; charset=utf-8', 'utf8'],
  '.js': ['text/javascript; charset=utf-8', 'utf8'],
  '.css': ['text/css; charset=utf-8', 'utf8'],
  '.json': ['application/json; charset=utf-8', 'utf8'],
  '.svg': ['image/svg+xml', 'utf8'],
  '.txt': ['text/plain; charset=utf-8', 'utf8'],
  '.png': ['image/png', 'base64'],
  '.jpg': ['image/jpeg', 'base64'],
  '.webp': ['image/webp', 'base64'],
  '.woff2': ['font/woff2', 'base64'],
  '.mp3': ['audio/mpeg', 'base64'],
  '.ico': ['image/x-icon', 'base64'],
};

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const assets = {};
let bytes = 0;
for (const file of walk(distDir)) {
  const ext = extname(file).toLowerCase();
  if (ext === '.map') continue; // 소스맵은 서버에 올리지 않는다
  const [type, encoding] = TYPES[ext] ?? ['application/octet-stream', 'base64'];
  const key = '/' + relative(distDir, file).split(sep).join('/');
  const body = readFileSync(file).toString(encoding === 'utf8' ? 'utf8' : 'base64');
  assets[key] = { type, encoding, body };
  bytes += body.length;
}

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'assets.mjs'), `export const ASSETS = ${JSON.stringify(assets)};\n`);
console.log(`[embed-assets] ${Object.keys(assets).length} files, ${(bytes / 1024).toFixed(0)} KiB -> dist-worker/assets.mjs`);
