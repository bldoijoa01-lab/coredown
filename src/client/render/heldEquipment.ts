import { Sprite, type Texture } from 'pixi.js';
import { ItemId } from '../../core/items/itemTypes';
import type { PlayerState } from '../../core/simulation/playerState';
import { fineTexture, refine } from './pixelRefine';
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

/** 전용 그림이 없는 물건은 가방 아이콘을 작게 줄여 손에 든다. */
const ICON_SCALE = 2 / 3;
const SWING_SEC = { gun: 0.12, thrust: 0.19, slash: 0.24, tool: 0.26 } as const;

interface HeldTexture { readonly texture: Texture; readonly anchorX: number; readonly anchorY: number }
const textures = new Map<ItemId, HeldTexture>();

function heldTexture(id: ItemId): HeldTexture {
  const cached = textures.get(id);
  if (cached) return cached;
  const a = art.get(id);
  let canvas: HTMLCanvasElement;
  let anchorX = 0.5;
  let anchorY = 0.62;
  if (a) {
    canvas = document.createElement('canvas');
    canvas.width = Math.max(...a.rows.map((row) => row.length));
    canvas.height = a.rows.length;
    const ctx = canvas.getContext('2d')!;
    a.rows.forEach((row, y) => [...row].forEach((ch, x) => {
      const color = a.tint?.[ch] ?? colors[ch];
      if (color) { ctx.fillStyle = color; ctx.fillRect(x, y, 1, 1); }
      if (ch === 'G') { anchorX = (x + 0.5) / canvas.width; anchorY = (y + 0.5) / canvas.height; }
    }));
  } else canvas = getItemSprite(id);
  const texture = fineTexture(refine(canvas));
  const made = { texture, anchorX, anchorY };
  textures.set(id, made);
  return made;
}

/** 도구를 뒤로 젖혔다가 내리찍고 돌아오는 각도(라디안). t는 0~1. */
function strike(t: number): number {
  if (t < 0.3) return -0.85 * Math.sin((t / 0.3) * Math.PI / 2);
  if (t < 0.6) return -0.85 + 1.55 * ((t - 0.3) / 0.3) ** 2;
  return 0.7 * (1 - (t - 0.6) / 0.4);
}

/** 캐릭터 한 명이 손에 든 물건. 내 캐릭터와 팀원이 같이 쓴다. */
const RAISE_SEC = 0.16;
/** 망치질 한 번의 간격과, 그 안에서 닿는 순간. */
const WORK_BEAT = 0.62;
const WORK_HIT = 0.156;

export class HeldEquipment {
  public readonly sprite = new Sprite();
  private selected = ItemId.None;
  private lastAttack = 0;
  private lastSwing = 0;
  /** 진행 중인 동작의 남은 시간. */
  private action = 0;
  /** 새로 꺼내 드는 동작의 남은 시간. */
  private raise = 0;
  private beat = 0;

  constructor() { this.reset(); }

  public reset(): void {
    this.sprite.visible = false;
    this.selected = ItemId.None;
    this.action = 0;
    this.lastAttack = 0;
    this.lastSwing = 0;
  }

  /** work: 제작소 일을 거드는 방향(라디안). 그동안은 망치를 두드리고, 내리친 순간 true를 돌려준다. */
  public update(held: ItemId, player: PlayerState, body: Sprite, dt: number, work?: number): boolean {
    const id = work === undefined ? held : WORK_HAMMER;
    if (id === ItemId.None || !player.isAlive || !body.visible) { this.reset(); return false; }
    const sprite = this.sprite;
    const motion = art.get(id)?.motion;
    if (this.selected !== id) {
      const { texture, anchorX, anchorY } = heldTexture(id);
      sprite.texture = texture;
      sprite.anchor.set(anchorX, anchorY);
      this.selected = id;
      this.raise = RAISE_SEC;
      this.action = 0;
      this.lastAttack = player.attackCooldownTimer;
      this.lastSwing = player.swingCooldownTimer;
    }
    this.action = Math.max(0, this.action - dt);
    this.raise = Math.max(0, this.raise - dt);
    const low = (this.raise / RAISE_SEC) ** 2;
    // 총은 빈 탄창에도 대기 시간이 돌아서, 실제로 쏜 신호(kick)에만 반동을 준다.
    if (motion !== 'gun' && (player.attackCooldownTimer > this.lastAttack + 0.001 || player.swingCooldownTimer > this.lastSwing + 0.001)) {
      this.action = SWING_SEC[motion ?? 'tool'];
    }
    this.lastAttack = player.attackCooldownTimer;
    this.lastSwing = player.swingCooldownTimer;

    let struck = false;
    if (work !== undefined) {
      this.beat += dt;
      if (this.beat >= WORK_BEAT) { this.beat = 0; this.action = SWING_SEC.tool; }
      // 내려치는 끝(동작의 60%)에 닿는 순간.
      struck = this.beat >= WORK_HIT && this.beat - dt < WORK_HIT;
    } else this.beat = WORK_BEAT - 0.1;

    const aim = work ?? player.aimAngleRad;
    const dx = Math.cos(aim), dy = Math.sin(aim);
    const side = dx < 0 ? -1 : 1;
    // 위나 아래를 볼 때는 오른손 쪽으로 비켜 들어 몸에 가리지 않는다.
    const hand = dy < -0.72 ? 6 : dy > 0.72 ? 3 : 0;
    sprite.visible = true;
    // 제작소 옆에서 두드리는 망치는 건물에 가리지 않게 앞에 그린다. 건물 뒤에 있으면 그대로 가린다.
    sprite.zIndex = body.zIndex + (work !== undefined && dy < 0.6 ? 120 : dy < -0.5 ? -0.15 : 0.15);
    sprite.alpha = body.alpha;
    sprite.tint = body.tint;

    if (!motion) {
      // 물건은 돌리지 않고 몸 앞에 들고, 먹을 때는 입으로 가져간다.
      const eating = player.eatTimer > 0;
      const use = this.action > 0 ? 2.5 * Math.sin(Math.PI * this.action / SWING_SEC.tool) : 0;
      sprite.rotation = 0;
      sprite.scale.set(side * ICON_SCALE * (1 - low * 0.5), ICON_SCALE * (1 - low * 0.5));
      sprite.position.set(
        body.x + (eating ? side * 2.5 : dx * (6 + use) + hand),
        body.y - (eating ? 8 + Math.abs(Math.sin(player.eatTimer * 14)) * 1.2 : 4.2 - dy * (2.6 + use)) + low * 4,
      );
      return false;
    }

    const left = this.action / SWING_SEC[motion];
    let angle = aim;
    let extension = 0;
    if (motion === 'gun') extension = -2.4 * left;
    else if (motion === 'thrust') extension = 4.5 * Math.sin(Math.PI * left);
    else if (left > 0) {
      const t = 1 - left;
      angle += side * (motion === 'slash' ? -1.15 + 2.3 * (1 - (1 - t) ** 3) : strike(t));
      extension = Math.sin(Math.PI * t) * 1.5;
    } else if (motion === 'tool') {
      // 쉬는 동안에는 도구를 살짝 들어 올려 옆모습이 잘 보인다.
      angle -= side * 0.35;
    }
    // 바꿔 들면 아래에서 끌어 올린다.
    if (left <= 0) angle += side * low * 1.1;
    sprite.position.set(body.x + dx * 4.6 + hand + Math.cos(angle) * extension, body.y - 5.1 + dy * 2.8 + Math.sin(angle) * extension + (left > 0 ? 0 : low * 3));
    sprite.rotation = angle;
    sprite.scale.set(1, side);
    return struck;
  }

  /** 총을 실제로 쏜 순간의 반동. */
  public kick(): void { if (art.get(this.selected)?.motion === 'gun') this.action = SWING_SEC.gun; }

  // 텍스처는 모든 캐릭터가 함께 쓰므로 여기서 지우지 않는다.
  public dispose(): void { this.sprite.destroy(); }
}
