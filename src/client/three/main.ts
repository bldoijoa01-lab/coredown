import * as THREE from 'three';
import { BiomeType, GameSimulation, NEW_WORLD_LAYOUT, ItemId, TileObjectType as O, createEmptyInput, createTileWithObject, findBuilding, type PlayerState, type TileCoord, type TileSize } from '../../core';
import { landscape, useLandscape } from '../render/landscape';
import { Actors, PITCH } from './actors';
import { Finish } from './finish';
import { Scatter, plant, type Props } from './scatter';
import { shared } from './shade';
import { Structures, isStructure } from './structures';
import { CHUNK, Ground, buildGround, water, type GroundPiece } from './terrain';

/**
 * 3D 시험 화면. 규칙은 게임의 `GameSimulation`을 그대로 돌리고 그리는 것만 three.js로 바꿔 본다.
 * 게임과 떨어진 페이지(`3d.html`)이고, 저장·채집·짓기·가방은 없다.
 */
const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
/** 시험에 쓰려고 바깥에서 부르는 안쪽 규칙. */
interface Inside {
  activateShipBase(p: PlayerState): void;
  setCoreLevel(level: number): void;
  tryPlaceItemFor(p: PlayerState, at: TileCoord, object: O, pay: () => void, size?: TileSize): boolean;
  setBuildingMod(at: TileCoord, mod: { kind: string }): void;
}

const sim = new GameSimulation(20261225, 256, { worldLayout: NEW_WORLD_LAYOUT }), world = sim.world, hero = sim.player, inside = sim as unknown as Inside;
sim.guideFlags.add('first-day:done');
inside.activateShipBase(hero);
inside.setCoreLevel(3);
hero.inventory.setSlot(0, { id: ItemId.WoodSpear, count: 1 });
const core = sim.coreCoord!, near = (x: number, y: number): TileCoord => ({ x: core.x + x, y: core.y + y, layer: 0 });

/** 보여 줄 기지를 미리 지어 둔다. */
function settle(): void {
  for (let y = -5; y <= 6; y++) for (let x = -7; x <= 8; x++) { const at = near(x, y), tile = world.getTile(at); if (tile.object !== O.Core && tile.object !== O.CargoCrate) world.setTile(at, createTileWithObject(tile.ground, tile.biome, O.None)); }
  const raise = (id: string, x: number, y: number): void => {
    const spec = findBuilding(id)!;
    if (inside.tryPlaceItemFor(hero, near(x, y), spec.object, () => undefined, spec.size) && spec.kind) inside.setBuildingMod(near(x, y), { kind: spec.kind });
  };
  hero.x = core.x + 0.5; hero.y = core.y + 2.6;
  for (const [id, x, y] of [['workshop', -4, 1], ['furnace', -4, -2], ['lab', 3, -2], ['watchtower', -1, -3], ['cannon', 5, 1], ['cannon', -5, 4], ['frost', 6, 3], ['turret', 6, -1], ['chest', 2, 1], ['connector', 1, 4], ['torch', -2, 3], ['torch', 3, 3], ['gate', 1, 6]] as const) raise(id, x, y);
  for (let x = -6; x <= 7; x++) if (x < 0 || x > 2) raise(x < 0 ? 'stone_wall' : 'wood_wall', x, 6);
  raise('stone_wall', 0, 6); raise('wood_wall', 2, 6);
  for (let y = 2; y <= 5; y++) { raise('stone_wall', -7, y); raise('reinforced_wall', 8, y); }
}
settle();

useLandscape(world);
const ground = new Ground(world, landscape()!), scene = new THREE.Scene(), scatter = new Scatter(), structures = new Structures(sim, ground), actors = new Actors(sim, ground);
scene.add(scatter.group, structures.group, actors.group);

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.prepend(renderer.domElement);
const finish = new Finish(renderer), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 110);

const REACH = 34, sun = new THREE.DirectionalLight('#fff', 3), sky = new THREE.HemisphereLight('#fff', '#fff', 1), lamps = [0, 1, 2, 3].map(() => new THREE.PointLight('#fff', 0, 8, 1.6));
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
Object.assign(sun.shadow.camera, { left: -REACH, right: REACH, top: REACH, bottom: -REACH, near: 1, far: 130 });
scene.add(sun, sun.target, sky, ...lamps);

// 땅은 화면 둘레의 조각만 만들고, 걸어가면 하나씩 이어 붙인다.
interface Piece { readonly x: number; readonly y: number; readonly ground: GroundPiece; readonly props: Props }
const pieces = new Map<string, Piece>(), stale = new Set<string>();
let refill = false, job: { readonly key: string; readonly x: number; readonly y: number; readonly work: Generator<void, void> } | null = null;
function* make(x: number, y: number): Generator<void, void> {
  const key = `${x},${y}`;
  stale.delete(key);
  const built = yield* buildGround(world, ground, x, y), props = yield* plant(world, ground, x, y), old = pieces.get(key);
  if (old) drop(old);
  scene.add(built.land); if (built.river) scene.add(built.river);
  pieces.set(key, { x, y, ground: built, props }); refill = true;
  if (!old) for (let j = 0; j < CHUNK; j++) for (let i = 0; i < CHUNK; i++) { const at = { x: x * CHUNK + i, y: y * CHUNK + j, layer: 0 }; if (isStructure(world.getTile(at).object)) structures.sync(at); }
}
function drop(p: Piece): void { scene.remove(p.ground.land); if (p.ground.river) scene.remove(p.ground.river); p.ground.dispose(); }
world.onTileChanged(({ coord: at }) => {
  if (at.layer !== 0) return;
  const key = `${Math.floor(at.x / CHUNK)},${Math.floor(at.y / CHUNK)}`;
  if (pieces.has(key)) { stale.add(key); structures.sync(at); }
});
/** 아직 없거나 바뀐 조각을 가까운 것부터 `budget`밀리초만큼 만든다. 남았으면 참. */
function tend(budget: number): boolean {
  const end = performance.now() + budget, cx = Math.floor(hero.x / CHUNK), cy = Math.floor(hero.y / CHUNK), far = Math.ceil((radius + 6) / CHUNK);
  for (const [key, p] of pieces) if (Math.max(Math.abs(p.x - cx), Math.abs(p.y - cy)) > far + 1) { drop(p); pieces.delete(key); refill = true; }
  let more = true;
  while (more && performance.now() < end) {
    if (!job) {
      let best = radius + 6;
      for (let y = cy - far; y <= cy + far; y++) for (let x = cx - far; x <= cx + far; x++) {
        const key = `${x},${y}`;
        if (pieces.has(key) && !stale.has(key)) continue;
        const gap = Math.hypot(Math.max(0, x * CHUNK - hero.x, hero.x - (x + 1) * CHUNK), Math.max(0, y * CHUNK - hero.y, hero.y - (y + 1) * CHUNK));
        if (gap < best) { best = gap; job = { key, x, y, work: make(x, y) }; }
      }
      if (!job) { more = false; break; }
    }
    if (job.work.next().done) job = null;
  }
  if (refill && (!more || budget < 100)) { scatter.fill([...pieces.values()].map((p) => p.props)); refill = false; }
  return more;
}

const DOTS_PER_TILE = 30;
let yaw = 0, wantYaw = 0, wide = false, radius = 26, night = sim.isNight() ? 1 : 0;
const eye = new THREE.Vector3(hero.x, 0, hero.y), right = new THREE.Vector3(), up = new THREE.Vector3(), back = new THREE.Vector3(), shift = new THREE.Vector2();
function resize(): void {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 3)); renderer.setSize(innerWidth, innerHeight, false); finish.resize(innerWidth, innerHeight);
  const dots = DOTS_PER_TILE / (wide ? 1.6 : 1), w = finish.width / dots / 2, h = finish.height / dots / 2;
  camera.left = -w; camera.right = w; camera.top = h; camera.bottom = -h; camera.updateProjectionMatrix();
  radius = Math.min(44, Math.hypot(w, h / Math.sin(PITCH)) + 3);
}
addEventListener('resize', resize); resize();

const DAY = { sun: new THREE.Color('#ffd693'), sky: new THREE.Color('#a9cfe0'), low: new THREE.Color('#a8935c'), back: new THREE.Color('#173a3a') }, NIGHT = { sun: new THREE.Color('#6f9cff'), sky: new THREE.Color('#3d5fa8'), low: new THREE.Color('#2a2a55'), back: new THREE.Color('#0a1424') };
scene.background = new THREE.Color();
/** 카메라를 도트에 맞춰 세운다. 남은 소수는 마지막에 그림을 밀어 메운다. */
function aim(): void {
  back.set(Math.sin(yaw) * Math.cos(PITCH), Math.sin(PITCH), Math.cos(yaw) * Math.cos(PITCH));
  right.set(Math.cos(yaw), 0, -Math.sin(yaw)); up.crossVectors(back, right);
  const unit = (camera.right - camera.left) / finish.width, a = eye.dot(right) / unit, b = eye.dot(up) / unit;
  shift.set(a - Math.round(a), b - Math.round(b));
  camera.position.copy(right).multiplyScalar(Math.round(a) * unit).addScaledVector(up, Math.round(b) * unit).addScaledVector(back, eye.dot(back) + 55);
  camera.up.copy(up); camera.lookAt(right.clone().multiplyScalar(Math.round(a) * unit).addScaledVector(up, Math.round(b) * unit).addScaledVector(back, eye.dot(back)));
  camera.updateMatrixWorld();
}
function light(): number {
  const turn = -0.95 + (sim.timeOfDay - 0.5) * 0.7, high = 0.76, mix = (to: THREE.Color, a: THREE.Color, b: THREE.Color): THREE.Color => to.copy(a).lerp(b, night);
  sun.position.set(Math.sin(turn) * 60, high * 48, Math.cos(turn) * 24).normalize();
  // 그림자 그림도 한 칸씩만 옮겨 걸을 때 일렁이지 않게 한다.
  const step = REACH * 2 / 2048 * 16, tx = Math.round(eye.x / step) * step, tz = Math.round(eye.z / step) * step;
  sun.target.position.set(tx, 0, tz); sun.position.multiplyScalar(62).add(sun.target.position);
  mix(sun.color, DAY.sun, NIGHT.sun); sun.intensity = 3.8 - night * 2.6; mix(sky.color, DAY.sky, NIGHT.sky); mix(sky.groundColor, DAY.low, NIGHT.low); sky.intensity = 2.0 - night * 0.6; mix(scene.background as THREE.Color, DAY.back, NIGHT.back);
  water.uniforms.uSun!.value.setRGB(1.05 - night * 0.8, 1.05 - night * 0.7, 1.02 - night * 0.42);
  const close = [...structures.lamps.values()].map((l) => ({ l, d: l.at.distanceToSquared(eye) })).sort((p, q) => p.d - q.d);
  lamps.forEach((lamp, k) => { const from = close[k]?.l; lamp.intensity = from ? from.power * (0.35 + night * 2.6) * (0.94 + Math.sin(shared.uTime.value * 9 + k * 2) * 0.06) : 0; if (from) { lamp.position.copy(from.at); lamp.color.set(from.color); } });
  return Math.atan2(sun.position.x - tx, sun.position.z - tz);
}

// 조작: 키보드·마우스와, 화면을 끌어 움직이는 터치.
const keys = new Set<string>(), move = { x: 0, y: 0 }, pointer = { x: 0, y: 0, held: false, moved: false };
const MOVES: Record<string, readonly [number, number]> = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
let dash = false, hitting = false, finger = -1;
addEventListener('keydown', (e) => { if (e.ctrlKey || e.metaKey) return; if (!e.repeat) { if (e.code === 'KeyQ') wantYaw -= Math.PI / 4; if (e.code === 'KeyE') wantYaw += Math.PI / 4; if (e.code === 'Space') dash = true; } keys.add(e.code); if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); });
addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); pointer.held = false; });
const stick = $('stick'), knob = stick.firstElementChild as HTMLElement, view = renderer.domElement;
view.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse') { pointer.held = e.button === 0; return; }
  $('hit').hidden = false;
  if (finger >= 0) return;
  finger = e.pointerId; view.setPointerCapture(finger); stick.hidden = false; stick.style.left = `${e.clientX}px`; stick.style.top = `${e.clientY}px`; knob.style.transform = '';
  pointer.x = e.clientX; pointer.y = e.clientY;
});
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') { pointer.x = e.clientX; pointer.y = e.clientY; pointer.moved = true; return; }
  if (e.pointerId !== finger) return;
  const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y, far = Math.hypot(dx, dy), k = Math.min(1, 44 / (far || 1));
  move.x = far > 8 ? dx / Math.max(far, 44) : 0; move.y = far > 8 ? dy / Math.max(far, 44) : 0; knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
});
const lift = (e: PointerEvent): void => { if (e.pointerType === 'mouse') pointer.held = false; else if (e.pointerId === finger) { finger = -1; move.x = move.y = 0; stick.hidden = true; } };
addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
const hit = $('hit'); hit.addEventListener('pointerdown', () => { hitting = true; }); for (const end of ['pointerup', 'pointercancel', 'pointerleave']) hit.addEventListener(end, () => { hitting = false; });
if (matchMedia('(pointer: coarse)').matches) hit.hidden = false;

$('left').onclick = () => { wantYaw -= Math.PI / 4; }; $('right').onclick = () => { wantYaw += Math.PI / 4; };
$('zoom').onclick = () => { wide = !wide; $('zoom').textContent = wide ? '가까이 보기' : '멀리 보기'; resize(); };
$('blur').onclick = () => { finish.blur = !finish.blur; $('blur').textContent = finish.blur ? '흐림 끄기' : '흐림 켜기'; };
$('time').onclick = () => { if (!sim.isNight()) { sim.timeOfDay = 0.81; return; }
  // 아침을 맞아야 다음 밤에 습격이 다시 온다.
  if (sim.timeOfDay > 0.5) sim.day++;
  sim.timeOfDay = 0.35; };

/** 돌아볼 땅: 기지 → 발광 숲 → 바위산 → 화산. */
const TRIP = [[null, '기지'], [BiomeType.GlowingForest, '발광 숲'], [BiomeType.ShallowRocks, '암석 지대'], [BiomeType.VolcanicZone, '화산 지대']] as const;
let trip = 0;
$('place').onclick = () => {
  trip = (trip + 1) % TRIP.length;
  const biome = TRIP[trip]![0];
  let to: readonly [number, number] = [core.x + 0.5, core.y + 2.6];
  search: if (biome !== null) for (let r = 30; r < 240; r += 6) for (let a = 0; a < 40; a++) {
    const x = Math.floor(Math.cos(a / 40 * 6.283) * r), y = Math.floor(Math.sin(a / 40 * 6.283) * r);
    // 그 땅의 안쪽이면서 설 자리가 있는 곳.
    if ([[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]].every(([i, j]) => world.isInBounds({ x: x + i!, y: y + j!, layer: 0 }) && world.getTile({ x: x + i!, y: y + j!, layer: 0 }).biome === biome) && [-1, 0, 1].every((i) => [-1, 0, 1].every((j) => world.getTile({ x: x + i, y: y + j, layer: 0 }).object === O.None))) { to = [x + 0.5, y + 0.5]; break search; }
  }
  [hero.x, hero.y] = to; eye.set(hero.x, 0, hero.y); while (tend(500));
};

let last = performance.now(), debt = 0, frames = 0, since = last, note = '';
const place = new THREE.Vector3(), info = $('info');
function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000); last = now; shared.uTime.value += dt;
  let ix = move.x, iy = move.y;
  for (const [code, [x, y]] of Object.entries(MOVES)) if (keys.has(code)) { ix += x; iy += y; }
  const size = Math.max(1, Math.hypot(ix, iy)), c = Math.cos(yaw), s = Math.sin(yaw), mx = (ix * c + iy * s) / size, my = (-ix * s + iy * c) / size;
  let ax = mx, ay = my;
  if (pointer.moved && finger < 0) { const dx = pointer.x - innerWidth / 2, dy = (pointer.y - innerHeight / 2) / Math.sin(PITCH); ax = dx * c + dy * s; ay = -dx * s + dy * c; }
  else if (hitting) { const foe = sim.enemies.filter((e) => e.layer === 0).map((e) => ({ e, d: Math.hypot(e.x - hero.x, e.y - hero.y) })).sort((p, q) => p.d - q.d)[0]; if (foe && foe.d < 4) { ax = foe.e.x - hero.x; ay = foe.e.y - hero.y; } }
  const still = Math.hypot(ax, ay) < 0.01, look = still ? hero.aimAngleRad : Math.atan2(ay, ax), strike = pointer.held || hitting;
  for (debt = Math.min(debt + dt, 0.1); debt >= 1 / 60; debt -= 1 / 60) {
    sim.tick(1 / 60, { ...createEmptyInput(0), moveX: mx, moveY: my, aimWorldX: hero.x + Math.cos(look) * 4, aimWorldY: hero.y + Math.sin(look) * 4, dashPressed: dash, primaryHeld: strike, primaryPressed: strike });
    dash = false;
    // 보러 온 화면이라 사람과 코어는 다치지 않는다.
    hero.hp = hero.maxHp; if (sim.coreState) sim.coreState.hp = sim.coreState.maxHp;
  }
  yaw += (wantYaw - yaw) * (1 - Math.exp(-7 * dt)); if (Math.abs(wantYaw - yaw) < 0.001) yaw = wantYaw;
  night += ((sim.isNight() ? 1 : 0) - night) * (1 - Math.exp(-1.6 * dt));
  const follow = 1 - Math.exp(-9 * dt); eye.x += (hero.x - eye.x) * follow; eye.z += (hero.y - eye.z) * follow; eye.y += (ground.step(hero.x, hero.y) + 0.5 - eye.y) * follow;
  tend(4); aim();
  const turn = light();
  structures.update(dt); actors.update(dt, shared.uTime.value, yaw, turn, structures.chimneys.values());
  place.set(hero.x, actors.stand(hero.x, hero.y) + 0.7, hero.y).project(camera);
  shared.uHero.value.set((place.x * 0.5 + 0.5) * finish.width, (place.y * 0.5 + 0.5) * finish.height, place.z * 0.5 + 0.5);
  finish.render(scene, camera, shift, night);
  frames++;
  if (now - since > 700) {
    const text = `${TRIP[trip]![1]} · ${sim.day}일째 ${sim.isNight() ? '밤' : '낮'} · 초당 ${Math.round(frames * 1000 / (now - since))}장`;
    if (text !== note) info.textContent = note = text;
    const label = sim.isNight() ? '낮 보기' : '밤 보기'; if ($('time').textContent !== label) $('time').textContent = label;
    frames = 0; since = now;
  }
}
requestAnimationFrame(() => { while (tend(500)); $('load').hidden = true; last = since = performance.now(); requestAnimationFrame(frame); });
// 확인용: 브라우저 점검에서 상태를 읽는다.
if (location.hostname === 'localhost') Object.assign(window, { __three: { sim, renderer, tend, fill: () => scatter.fill([...pieces.values()].map((p) => p.props)), turn: (a: number) => { yaw = wantYaw = a; } } });
