import type * as THREE from 'three';
import { ItemId } from '../../core/items/itemTypes';
import type { PlayerState } from '../../core/simulation/playerState';
import { voxels } from '../three/voxels';
import { refine } from './pixelRefine';
import { getItemSprite } from '../ui/pixelUiSprites';

type Palette = Readonly<Record<string, string>>;
type Motion = 'gun' | 'thrust' | 'slash' | 'tool';

// 모든 그림은 오른쪽을 본다. G가 쥔 손의 한가운데이고 회전축이다.
const BOW = [
    '...oo....',
    '..owwo...',
    '..t.owo..',
    '..t..owo.',
    '..t..obo.',
    'ohGgwwwo.',
    '..t..obo.',
    '..t..owo.',
    '..t.owo..',
    '..owwo...',
    '...oo....',
  ];
const CLUB = [
  '..........oooo..',
  '.........oawwao.',
  '........owwwwwwo',
  'oogg....owwwwwwo',
  'owgGwwwwwwwwwwo.',
  'oogg.....oawwo..',
  '..........oooo..',
];
const PICKAXE = [
  '..........oo....',
  '.........ohho...',
  '..........oaho..',
  '...........oaho.',
  '.ooooooooooohao.',
  'owwgGwwwwwwbhaho',
  '.ooooooooooohao.',
  '...........oaao.',
  '..........oaao..',
  '.........oaao...',
  '..........oo....',
];
const AXE = [
  '.........ooo....',
  '........ohhho...',
  '........ohaaho..',
  '.ooooooooaaaaho.',
  'owwgGwwwwbaaaho.',
  '.ooooooooaaaaho.',
  '........oaaaao..',
  '.........oooo...',
];
const SHOVEL = [
  '..........ooooo..',
  '.oooooooooahhhao.',
  'owwgGwwwwbhhhhhao',
  '.oooooooooaaaaao.',
  '..........ooooo..',
];
const WRENCH = [
  '..........oo.oo.',
  '.........oho.oho',
  '.ooooooooohoooao',
  'oaagGhhhhhhhhao.',
  '.ooooooooaaoooao',
  '.........oao.oao',
  '..........oo.oo.',
];
const SWORD = [
  '....oo...........',
  '....obo..........',
  '.ooooboooooooooo.',
  'owwgGbhhhhhhhhhho',
  '.ooooboaaaaaaaao.',
  '....obo.ooooooo..',
  '....oo...........',
];

const KNIFE = [
  '....oo.......',
  '....obooooo..',
  '.ooooohhhhho.',
  'owwgGbaaaaaho',
  '.oooooaaaoo..',
  '....obooo....',
  '....oo.......',
];

const HAMMER = [
  '.........ooooo..',
  '.........ohhao..',
  '.ooooooooohaao..',
  'owwgGwwwwbhaao..',
  '.ooooooooohaao..',
  '.........ohaao..',
  '.........ooooo..',
];
/** 제작소 일을 거들 때만 손에 보이는 망치. 가방의 물건이 아니다. */
const WORK_HAMMER = -1 as ItemId;

const STONE: Palette = { a: '#87939f', h: '#d3dce2' };
const COPPER: Palette = { a: '#c56a33', h: '#ffb681' };
const IRON: Palette = { a: '#a9b9c8', h: '#f6fbff' };
const BRONZE: Palette = { a: '#bf8231', h: '#f7d487' };

interface Art { readonly rows: readonly string[]; readonly tint?: Palette; readonly motion: Motion }

const art: ReadonlyMap<ItemId, Art> = new Map<ItemId, Art>([
  [WORK_HAMMER, { rows: HAMMER, tint: IRON, motion: 'tool' }],
  [ItemId.StonePickaxe, { rows: PICKAXE, tint: STONE, motion: 'tool' }],
  [ItemId.CopperPickaxe, { rows: PICKAXE, tint: COPPER, motion: 'tool' }],
  [ItemId.IronPickaxe, { rows: PICKAXE, tint: IRON, motion: 'tool' }],
  [ItemId.BronzePickaxe, { rows: PICKAXE, tint: BRONZE, motion: 'tool' }],
  [ItemId.StoneAxe, { rows: AXE, tint: STONE, motion: 'tool' }],
  [ItemId.CopperAxe, { rows: AXE, tint: COPPER, motion: 'tool' }],
  [ItemId.IronAxe, { rows: AXE, tint: IRON, motion: 'tool' }],
  [ItemId.StoneShovel, { rows: SHOVEL, tint: STONE, motion: 'tool' }],
  [ItemId.CopperShovel, { rows: SHOVEL, tint: COPPER, motion: 'tool' }],
  [ItemId.IronShovel, { rows: SHOVEL, tint: IRON, motion: 'tool' }],
  [ItemId.StoneKnife, { rows: KNIFE, tint: STONE, motion: 'tool' }],
  [ItemId.IronKnife, { rows: KNIFE, tint: IRON, motion: 'tool' }],
  [ItemId.StoneHammer, { rows: HAMMER, tint: STONE, motion: 'tool' }],
  [ItemId.IronHammer, { rows: HAMMER, tint: IRON, motion: 'tool' }],
  [ItemId.StoneWrench, { rows: WRENCH, tint: STONE, motion: 'tool' }],
  [ItemId.CopperWrench, { rows: WRENCH, tint: COPPER, motion: 'tool' }],
  [ItemId.IronWrench, { rows: WRENCH, tint: IRON, motion: 'tool' }],
  [ItemId.CopperSword, { rows: SWORD, tint: COPPER, motion: 'slash' }],
  [ItemId.IronSword, { rows: SWORD, tint: IRON, motion: 'slash' }],
  [ItemId.TwinBlades, { rows: [
    '....oo..........',
    '.ooooboooooooo..',
    'owwgGbhhhhhhhho.',
    '.ooooboaaaaaao..',
    '....ooooooooo...',
    '.ooooboooooooo..',
    'owwgGbhhhhhhhho.',
    '.ooooboaaaaaao..',
    '....oo.ooooooo..',
  ], tint: { w: '#3a3550', a: '#7f8fd6', h: '#eef1ff' }, motion: 'slash' }],
  [ItemId.Halberd, { rows: [
    '................ooo...',
    '...............ohao...',
    '..............ohaao...',
    'oogg.........oahao.oo.',
    'owgGwwwwwwwwwwbaahhhho',
    'oogg.........oaaao.oo.',
    '..............oaao....',
    '...............oo.....',
  ], tint: { w: '#6b4526', a: '#7f93c8', h: '#f2f8ff' }, motion: 'slash' }],
  [ItemId.GreatSword, { rows: SWORD, tint: { w: '#4a2a33', a: '#e0465c', h: '#ffc4cc' }, motion: 'slash' }],
  [ItemId.ResonantPickaxe, { rows: PICKAXE, tint: { w: '#4a3a63', a: '#b06cff', h: '#f3e2ff' }, motion: 'tool' }],
  [ItemId.FrostBlade, { rows: [
    '....oo...........',
    '...oao..oooooo...',
    'oogaaoooahhhhhoo.',
    'owgGahaaaaaaahhho',
    'oogaaoooaaaaaaoo.',
    '...oao..oooooo...',
    '....oo...........',
  ], tint: { w: '#3d5a78', a: '#8fe4ff', h: '#ffffff' }, motion: 'slash' }],
  [ItemId.StormSpear, { rows: [
    '..............oo...',
    '.............ohao..',
    'oogg.......ooaahoo.',
    'owgGwwwwwwwaahhhhho',
    'oogg.......ooaahoo.',
    '.............ohao..',
    '..............oo...',
  ], tint: { w: '#7a66b0', a: '#5fb8ff', h: '#f2fbff' }, motion: 'thrust' }],
  [ItemId.Bow, { rows: BOW, motion: 'gun' }],
  [ItemId.Crossbow, { rows: [
    '.......oo....',
    '......ohao...',
    '......toao...',
    'oooo.t.oao.oo',
    'owwgwwwwwwhho',
    'ooowt..oao.oo',
    '..oo..toao...',
    '......ohao...',
    '.......oo....',
  ], tint: { w: '#8a5a30', a: '#8fa3b8', h: '#eef8ff', g: '#5d3b22', t: '#e8f4f0' }, motion: 'gun' }],
  [ItemId.BeastBlade, { rows: [
    '....oo..o...o....',
    '...oaoooaoooaooo.',
    'oogaahhhhhhhhhhho',
    'owgGaaaaaaaaaahho',
    'oogaahaahaahaaoo.',
    '...oaooooooooo...',
    '....oo...........',
  ], tint: { w: '#4a2a33', a: '#e0583f', h: '#ffd9a0' }, motion: 'slash' }],
  [ItemId.BurstRifle, { rows: BOW, tint: { w: '#6b2f2a', a: '#c0603f', h: '#ffd08a', t: '#ffe066' }, motion: 'gun' }],
  [ItemId.BattleAxe, { rows: AXE, tint: { w: '#7a4c28', a: '#8fa3b8', h: '#eef8ff' }, motion: 'slash' }],
  [ItemId.Club, { rows: CLUB, motion: 'slash' }],
  [ItemId.WoodSpear, { rows: [
    '...................',
    '.............oo....',
    'oogg........oahoo..',
    'owgGwwwwwwwwaahhho.',
    'oogg........oaaoo..',
    '.............oo....',
    '...................',
  ], motion: 'thrust' }],
]);
const colors: Palette = {
  o: '#15202b', w: '#a86d3f', b: '#5d3b22', a: '#718f99', h: '#c9dce0', t: '#78e3d1', g: '#547e85', G: '#c9eee4',
};

const SWING_SEC = { gun: 0.12, thrust: 0.24, slash: 0.3, tool: 0.34 } as const;

/** 손에 쥘 3D 모양. 전용 그림이 없는 물건은 가방 아이콘에 두께를 준다. */
export function heldShape(id: ItemId): THREE.BufferGeometry {
  const a = art.get(id);
  if (!a) { const icon = getItemSprite(id); return voxels(icon, 0.5, 0.62, 0.5 / icon.width, true); }
  const canvas = document.createElement('canvas');
  let ax = 0.5, ay = 0.62;
  canvas.width = Math.max(...a.rows.map((row) => row.length));
  canvas.height = a.rows.length;
  const ctx = canvas.getContext('2d')!;
  a.rows.forEach((row, y) => [...row].forEach((ch, x) => {
    const color = a.tint?.[ch] ?? colors[ch];
    if (color) { ctx.fillStyle = color; ctx.fillRect(x, y, 1, 1); }
    if (ch === 'G') { ax = (x + 0.5) / canvas.width; ay = (y + 0.5) / canvas.height; }
  }));
  const fine = refine(canvas);
  return voxels(fine, ax, ay, canvas.width / fine.width / 15, false);
}

const RAISE_SEC = 0.16;
/** 망치질 한 번의 간격과, 그 안에서 닿는 순간. */
const WORK_BEAT = 0.62;
const WORK_HIT = 0.21;

/** 캐릭터 한 명이 손에 든 물건과 그 동작의 진행. 팔을 어떻게 놀릴지는 `three/people.ts`가 정한다. */
export class HeldEquipment {
  /** 지금 손에 보이는 물건. */
  public item = ItemId.None;
  private lastAttack = 0;
  private lastSwing = 0;
  /** 진행 중인 동작의 남은 시간. */
  private action = 0;
  /** 새로 꺼내 드는 동작의 남은 시간. */
  private raise = 0;
  private beat = 0;

  private get motion(): Motion | undefined { return art.get(this.item)?.motion; }
  public get grip(): Motion | 'carry' | 'none' { return this.item === ItemId.None ? this.action > 0 ? 'thrust' : 'none' : this.motion ?? 'carry'; }
  /** 동작이 얼마나 나아갔는지(1이면 쉬는 중). */
  public get act(): number { return 1 - this.action / SWING_SEC[this.motion ?? 'tool']; }
  public get draw(): number { return (this.raise / RAISE_SEC) ** 2; }

  public reset(): void { this.item = ItemId.None; this.action = this.raise = this.lastAttack = this.lastSwing = 0; }

  /** `working`이면 제작소 일을 거드는 중: 망치를 두드리고, 내리친 순간 true를 돌려준다. */
  public update(held: ItemId, player: PlayerState, dt: number, working = false): boolean {
    const id = working ? WORK_HAMMER : held;
    if (!player.isAlive) { this.reset(); return false; }
    if (this.item !== id) { this.item = id; this.raise = RAISE_SEC; this.action = 0; this.lastAttack = player.attackCooldownTimer; this.lastSwing = player.swingCooldownTimer; }
    this.action = Math.max(0, this.action - dt);
    this.raise = Math.max(0, this.raise - dt);
    // 활은 화살이 없어도 대기 시간이 돌아서, 실제로 쏜 신호(kick)에만 반동을 준다.
    if (this.motion !== 'gun' && (player.attackCooldownTimer > this.lastAttack + 0.001 || player.swingCooldownTimer > this.lastSwing + 0.001)) this.action = SWING_SEC[this.motion ?? 'tool'];
    this.lastAttack = player.attackCooldownTimer;
    this.lastSwing = player.swingCooldownTimer;
    if (!working) { this.beat = WORK_BEAT - 0.1; return false; }
    this.beat += dt;
    if (this.beat >= WORK_BEAT) { this.beat = 0; this.action = SWING_SEC.tool; }
    return this.beat >= WORK_HIT && this.beat - dt < WORK_HIT;
  }

  /** 활을 실제로 쏜 순간의 반동. */
  public kick(): void { if (this.motion === 'gun') this.action = SWING_SEC.gun; }
}
