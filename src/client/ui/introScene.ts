/** 불시착 컷신을 저해상도 캔버스에 도트로 그린다. 시간만 받아 그리므로 어느 순간이든 같은 장면이 나온다. */
export const SCENE_WIDTH = 384;

const ALARM = 2800;
const FALL = 4800;
const IMPACT = 7600;
const HIT = IMPACT + 260;

/** 0..1 구간의 진행도. */
const span = (t: number, from: number, to: number): number => Math.min(1, Math.max(0, (t - from) / (to - from)));
/** 번호마다 고정된 0..1 난수. */
const rand = (n: number): number => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;

type Draw = CanvasRenderingContext2D;

function rect(g: Draw, color: string, x: number, y: number, w: number, h: number): void {
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
}

function disc(g: Draw, color: string, x: number, y: number, r: number): void {
  g.fillStyle = color;
  g.beginPath();
  g.arc(Math.round(x), Math.round(y), Math.max(0.5, r), 0, Math.PI * 2);
  g.fill();
}

/** 대륙과 그림자가 있는 행성 표면을 한 번만 그려 둔다. */
export function createPlanet(): HTMLCanvasElement {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  const image = g.createImageData(size, size);
  const noise = (x: number, y: number): number => {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    const at = (a: number, b: number) => rand(a * 57 + b * 113);
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    return mix(mix(at(ix, iy), at(ix + 1, iy), sx), mix(at(ix, iy + 1), at(ix + 1, iy + 1), sx), sy);
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * 2 - 1, ny = (y / size) * 2 - 1;
      const d = nx * nx + ny * ny;
      if (d > 1) continue;
      const nz = Math.sqrt(1 - d);
      const u = Math.atan2(nx, nz) * 2.6 + 9, v = Math.asin(ny) * 2.6 + 9;
      const land = noise(u, v) * 0.6 + noise(u * 2.7, v * 2.7) * 0.28 + noise(u * 7, v * 7) * 0.12;
      const cloud = noise(u * 1.3 + 20, v * 4.5) * 0.7 + noise(u * 4, v * 9) * 0.3;
      let color = land > 0.6 ? [132, 122, 82] : land > 0.52 ? [70, 138, 92] : land > 0.49 ? [72, 156, 140] : [25, 78, 98];
      if (cloud > 0.66) color = [196, 228, 214];
      // 왼쪽 위에서 비추는 빛. 도트 느낌이 나게 몇 단계로만 나눈다.
      const light = Math.max(0, -nx * 0.55 - ny * 0.5 + nz * 0.66);
      const shade = 0.14 + Math.round(light * 6) / 6 * 0.95;
      const rim = d > 0.86 ? (d - 0.86) * 5 * light : 0;
      const i = (y * size + x) * 4;
      for (let c = 0; c < 3; c++) image.data[i + c] = Math.min(255, color[c]! * shade + [90, 190, 170][c]! * rim);
      image.data[i + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  return canvas;
}

export interface SceneArt {
  readonly ship: CanvasImageSource;
  readonly planet: CanvasImageSource;
}

function stars(g: Draw, w: number, h: number, t: number, speed: number, stretch: number): void {
  for (let i = 0; i < 110; i++) {
    const depth = 1 + (i % 3);
    const x = ((rand(i) * w - t * speed * depth) % w + w) % w;
    const color = i % 11 === 0 ? '#a1fbce' : depth === 3 ? '#ffffff' : depth === 2 ? '#8fb6d0' : '#4a6478';
    rect(g, color, x, rand(i + 500) * h, 1 + stretch * depth, 1);
  }
}

/** 추진기·연기·불꽃: 뒤로 흩어지는 알갱이. */
function trail(g: Draw, t: number, x: number, y: number, dx: number, dy: number, count: number, life: number, colors: readonly string[], size: number): void {
  for (let i = 0; i < count; i++) {
    const age = ((t + rand(i) * life) % life) / life;
    const spread = (rand(i + 40) - 0.5) * size * 5 * age;
    const color = colors[Math.min(colors.length - 1, Math.floor(age * colors.length))]!;
    disc(g, color, x + dx * age - dy * 0.02 * spread, y + dy * age + spread, size * (1 - age * 0.55));
  }
}

function ship(g: Draw, art: SceneArt, x: number, y: number, angle: number, width: number): void {
  g.save();
  g.translate(Math.round(x), Math.round(y));
  g.rotate(angle);
  g.drawImage(art.ship, -width / 2, -width * (130 / 220) / 2, width, width * (130 / 220));
  g.restore();
}

function space(g: Draw, art: SceneArt, w: number, h: number, t: number): void {
  const sky = g.createLinearGradient(0, 0, w, h);
  sky.addColorStop(0, '#02060c');
  sky.addColorStop(1, '#0b2232');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  stars(g, w, h, t, 0.012, 0);
  const near = span(t, 0, FALL);
  const radius = mix(h * 0.34, h * 0.52, near);
  const px = w * mix(0.82, 0.74, near), py = h * mix(0.46, 0.54, near);
  disc(g, 'rgba(110,220,200,0.10)', px, py, radius * 1.14);
  disc(g, 'rgba(110,220,200,0.18)', px, py, radius * 1.05);
  g.drawImage(art.planet, px - radius, py - radius, radius * 2, radius * 2);

  const broken = t >= ALARM;
  const enter = 1 - (1 - span(t, 0, 1900)) ** 3;
  const x = mix(-w * 0.2, w * 0.36, enter) + (broken ? span(t, ALARM, FALL) * w * 0.06 : 0);
  const y = h * 0.5 + Math.sin(t / 420) * 2 + (broken ? span(t, ALARM, FALL) * h * 0.08 : 0);
  const tilt = broken ? Math.sin(t / 130) * 0.07 + span(t, ALARM, FALL) * 0.28 : 0;
  if (!broken) trail(g, t, x - 34, y + 1, -46, 0, 34, 420, ['#fff6c8', '#ffb347', '#e0632f', '#5a2a2a'], 3);
  else {
    trail(g, t, x - 28, y, -90, -26, 40, 900, ['#ffd27a', '#c9502c', '#4b3a3d', '#26272e'], 5);
    // 터지는 순간의 파편.
    const boom = span(t, ALARM, ALARM + 700);
    if (boom < 1) {
      for (let i = 0; i < 40; i++) {
        const a = rand(i) * Math.PI * 2, far = boom * (20 + rand(i + 9) * 55);
        rect(g, i % 2 ? '#ffe9a8' : '#ff7a3a', x - 26 + Math.cos(a) * far, y + Math.sin(a) * far, 2, 2);
      }
      disc(g, `rgba(255,240,200,${1 - boom})`, x - 26, y, 6 + boom * 26);
    }
  }
  ship(g, art, x, y, tilt, 76);
}

/** 먼 산, 낯선 나무가 있는 지면. drop은 지면이 화면 아래에서 올라온 정도. */
function land(g: Draw, w: number, h: number, scroll: number, ground: number): void {
  const ridge = (color: string, base: number, height: number, step: number, speed: number, seed: number) => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, h);
    const offset = scroll * speed;
    for (let i = -1; i <= w / step + 2; i++) {
      const index = i + Math.floor(offset / step);
      g.lineTo(i * step - (offset % step), base - rand(index + seed) * height);
    }
    g.lineTo(w, h);
    g.fill();
  };
  ridge('#1d4a52', ground - h * 0.06, h * 0.22, 34, 0.25, 3);
  ridge('#12343a', ground, h * 0.12, 22, 0.55, 71);
  for (let i = 0; i < 26; i++) {
    const x = ((rand(i + 80) * (w + 60) - scroll) % (w + 60) + (w + 60)) % (w + 60) - 30;
    const tall = 8 + rand(i + 90) * 18;
    rect(g, '#0c2529', x, ground - tall, 2, tall);
    disc(g, i % 3 ? '#1f6b55' : '#5b4a86', x + 1, ground - tall, 3 + rand(i + 99) * 4);
  }
  rect(g, '#173c33', 0, ground, w, h - ground);
  rect(g, '#2a6b4d', 0, ground, w, 2);
  for (let i = 0; i < 90; i++) {
    const x = ((rand(i + 200) * w - scroll * 1.1) % w + w) % w;
    rect(g, i % 4 ? '#10302a' : '#2f7456', x, ground + 4 + rand(i + 300) * (h - ground), 3, 1);
  }
}

function sky(g: Draw, w: number, h: number, t: number, depth: number): void {
  const air = g.createLinearGradient(0, 0, 0, h);
  air.addColorStop(0, depth < 0.5 ? '#07182b' : '#1a4a5e');
  air.addColorStop(1, depth < 0.5 ? '#2b6f78' : '#8fd0ae');
  g.fillStyle = air;
  g.fillRect(0, 0, w, h);
  if (depth < 0.4) stars(g, w, h * 0.6, t, 0.05, 2);
}

function fall(g: Draw, art: SceneArt, w: number, h: number, t: number): void {
  const p = span(t, FALL, IMPACT);
  sky(g, w, h, t, p);
  // 아래로 내려갈수록 구름이 위로 스쳐 지나간다.
  for (let i = 0; i < 26; i++) {
    const y = ((rand(i + 10) * h * 1.6 - t * (0.12 + rand(i) * 0.16)) % (h * 1.6) + h * 1.6) % (h * 1.6) - h * 0.3;
    const x = ((rand(i + 20) * w - t * 0.1) % w + w) % w;
    const size = 6 + rand(i + 30) * 16;
    g.globalAlpha = 0.22 * Math.sin(Math.PI * p) + 0.06;
    disc(g, '#e8fff4', x, y, size);
    disc(g, '#e8fff4', x + size, y + 3, size * 0.7);
    disc(g, '#e8fff4', x - size, y + 4, size * 0.6);
    g.globalAlpha = 1;
  }
  const rise = span(t, FALL + 1500, IMPACT) ** 1.6;
  if (rise > 0) land(g, w, h, t * 0.22, mix(h * 1.3, h * 0.82, rise));
  const x = w * mix(0.2, 0.55, p), y = h * mix(0.14, 0.6, p * p);
  const angle = mix(0.3, 0.52, p) + Math.sin(t / 90) * 0.03;
  trail(g, t, x, y, -120, -66, 70, 520, ['#fff6c8', '#ffb347', '#e0632f', '#7a3430', '#33282c'], 9);
  ship(g, art, x, y, angle, 88);
  trail(g, t * 1.7, x + 36, y + 20, -40, -34, 24, 260, ['#fff6c8', '#ff9a3a'], 3);
  // 선체에서 떨어져 나가는 조각.
  for (let i = 0; i < 9; i++) {
    const age = ((t + i * 173) % 900) / 900;
    rect(g, '#9fb8bd', x - age * (90 + i * 8), y - age * (30 + rand(i) * 60) + age * age * 30, 3, 2);
  }
}

function impact(g: Draw, art: SceneArt, w: number, h: number, t: number): void {
  const ground = h * 0.74;
  const after = span(t, HIT, IMPACT + 1400);
  const before = span(t, IMPACT, HIT);
  sky(g, w, h, t, 1);
  land(g, w, h, 560, ground);
  const hitX = w * 0.56;
  const x = t < HIT ? mix(w * 0.26, hitX, before) : hitX + (1 - (1 - after) ** 3) * w * 0.12;
  const y = t < HIT ? mix(h * 0.24, ground - 10, before * before) : ground - 8;
  if (t >= HIT) {
    // 미끄러지며 판 고랑.
    rect(g, '#2a1d17', hitX - 30, ground, x - hitX + 30, 7);
    rect(g, '#4a3022', hitX - 30, ground + 7, x - hitX + 20, 3);
    const ring = span(t, HIT, HIT + 420);
    if (ring < 1) {
      g.strokeStyle = `rgba(255,236,190,${1 - ring})`;
      g.lineWidth = 3;
      g.beginPath();
      g.ellipse(hitX, ground, 12 + ring * w * 0.34, 5 + ring * h * 0.14, 0, 0, Math.PI * 2);
      g.stroke();
    }
  }
  if (t < HIT) trail(g, t, x, y, -80, -56, 46, 300, ['#fff6c8', '#ffb347', '#c9502c', '#33282c'], 7);
  ship(g, art, x, y, t < HIT ? 0.55 : mix(0.3, 0.12, span(t, HIT, HIT + 300)), 88);
  if (t >= HIT) {
    for (let i = 0; i < 80; i++) {
      const a = -Math.PI * (0.08 + rand(i) * 0.84), speed = 40 + rand(i + 7) * 120;
      const s = after * 1.3;
      const dx = Math.cos(a) * speed * s, dy = Math.sin(a) * speed * s + 110 * s * s;
      if (dy < 6) rect(g, ['#4a3022', '#2a1d17', '#ff9a3a', '#2f7456'][i % 4]!, hitX + dx, ground + dy, 3, 3);
    }
    for (let i = 0; i < 24; i++) {
      const side = (rand(i + 60) - 0.5) * 2;
      g.globalAlpha = 0.75 * (1 - after * 0.7);
      disc(g, i % 2 ? '#8a8069' : '#5d5a50', x - 20 + side * (20 + after * 90), ground - rand(i + 70) * 30 * after, 6 + rand(i + 75) * 14 * (0.4 + after));
      g.globalAlpha = 1;
    }
    trail(g, t, x - 26, y - 4, -20, -70, 14, 700, ['#ff9a3a', '#4b3a3d', '#26272e'], 6);
    const flash = 1 - span(t, HIT, HIT + 240);
    if (flash > 0) rect(g, `rgba(255,248,224,${flash})`, 0, 0, w, h);
  }
  const dark = span(t, IMPACT + 1100, IMPACT + 1400);
  if (dark > 0) rect(g, `rgba(0,0,0,${dark})`, 0, 0, w, h);
}

/** `t`(ms) 시점의 장면. steady면 흔들림과 번쩍임 없이 그린다. */
export function drawIntroScene(g: Draw, art: SceneArt, w: number, h: number, t: number, steady: boolean): void {
  g.save();
  g.imageSmoothingEnabled = false;
  if (!steady) {
    const shake = t >= HIT ? 9 * (1 - span(t, HIT, HIT + 900))
      : t >= FALL ? 1 + span(t, FALL, IMPACT) * 2.5
      : t >= ALARM ? 4 * (1 - span(t, ALARM, ALARM + 1200)) + 0.6 : 0;
    if (shake > 0) g.translate(Math.round((rand(Math.floor(t / 40)) - 0.5) * shake * 2), Math.round((rand(Math.floor(t / 40) + 5) - 0.5) * shake * 2));
  }
  if (t < FALL) space(g, art, w, h, t);
  else if (t < IMPACT) fall(g, art, w, h, t);
  else impact(g, art, w, h, t);
  g.restore();
  if (!steady && t >= ALARM && t < FALL) {
    const pulse = 0.5 + 0.5 * Math.sin((t - ALARM) / 90);
    const warn = g.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, w * 0.62);
    warn.addColorStop(0, 'rgba(255,40,40,0)');
    warn.addColorStop(1, `rgba(255,40,40,${0.15 + pulse * 0.4})`);
    g.fillStyle = warn;
    g.fillRect(0, 0, w, h);
  }
  // 진입 순간은 하얗게 이어 붙인다.
  const cut = 1 - Math.min(1, Math.abs(t - FALL) / 220);
  if (!steady && cut > 0) { g.fillStyle = `rgba(255,214,170,${cut})`; g.fillRect(0, 0, w, h); }
}
