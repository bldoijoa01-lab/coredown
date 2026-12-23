import { BALANCE } from '../config/balance';
import { ItemId } from '../items/itemTypes';

export type WeaponKind = 'melee_thrust' | 'melee_arc' | 'ranged' | 'thrown_explosive' | 'place_mine';

/** 재료 특성이 맞은 적과 때린 사람에게 주는 효과. */
export interface OnHit {
  readonly burn?: number;
  readonly poison?: number;
  readonly leech?: number;
  readonly mend?: number;
  readonly crit?: number;
}

export interface WeaponDefinition {
  readonly onHit?: OnHit;
  readonly id: string;
  readonly itemId: ItemId;
  readonly displayName: string;
  readonly kind: WeaponKind;
  readonly damage: number;
  readonly cooldown: number;
  readonly range: number;
  readonly arcRad: number;
  readonly knockback: number;
  readonly projectileSpeed: number;
  readonly ammoId: ItemId;
  readonly pelletCount?: number;
  readonly spreadRad?: number;
  readonly consumable: boolean;
  readonly fuseSeconds: number;
  readonly blastRadius: number;
  readonly friendlyFire: boolean;
  readonly color: string;
  /** 전설 무기의 효과. */
  readonly chain?: { readonly targets: number; readonly radius: number; readonly damage: number; readonly burn?: number };
  readonly slowSeconds?: number;
  /** 터진 자리의 적을 태우는 초. */
  readonly burnSeconds?: number;
  readonly burst?: { readonly radius: number; readonly damage: number };
  /** 중장갑의 앞면도 그대로 뚫는다. */
  readonly armorPierce?: boolean;
}

/**
 * Data-driven weapon catalog (v0.5 §4-5).
 * New weapons can be added here without rewriting combat loop logic.
 */
export const WEAPON_CATALOG: readonly WeaponDefinition[] = [
  {
    id: 'wood_spear',
    itemId: ItemId.WoodSpear,
    displayName: '목재/돌 창',
    kind: 'melee_thrust',
    damage: 18,
    cooldown: 0.45,
    range: 2.3,
    arcRad: 0.72,
    knockback: 4.5,
    projectileSpeed: 0,
    ammoId: ItemId.None,
    consumable: false,
    fuseSeconds: 0,
    blastRadius: 0,
    friendlyFire: false,
    color: '#f2d49b',
  },
  {
    id: 'copper_sword',
    itemId: ItemId.CopperSword,
    displayName: '크리스탈 전투검',
    kind: 'melee_arc',
    damage: 24,
    cooldown: 0.42,
    range: 1.95,
    arcRad: 1.95, // ~112 deg
    knockback: 2.8,
    projectileSpeed: 0,
    ammoId: ItemId.None,
    consumable: false,
    fuseSeconds: 0,
    blastRadius: 0,
    friendlyFire: false,
    color: '#ffb55e',
  },
  {
    id: 'iron_sword',
    itemId: ItemId.IronSword,
    displayName: '전투검',
    kind: 'melee_arc',
    damage: 38,
    cooldown: 0.38,
    range: 2.15,
    arcRad: 2.1,
    knockback: 3.8,
    projectileSpeed: 0,
    ammoId: ItemId.None,
    consumable: false,
    fuseSeconds: 0,
    blastRadius: 0,
    friendlyFire: false,
    color: '#9ee0ff',
  },
  {
    id: 'bolt_rifle',
    itemId: ItemId.BoltRifle,
    displayName: '볼트 소총',
    kind: 'ranged',
    damage: 40,
    cooldown: 0.4,
    range: 14,
    arcRad: 0,
    knockback: 1.6,
    projectileSpeed: 22,
    ammoId: ItemId.BasicAmmo,
    consumable: false,
    fuseSeconds: 0,
    blastRadius: 0,
    friendlyFire: false,
    color: '#8ee6ff',
  },
  {
    id: 'shotgun',
    itemId: ItemId.Shotgun,
    displayName: '산탄총',
    kind: 'ranged',
    damage: 20,
    cooldown: 0.62,
    range: 7.5,
    arcRad: 0,
    knockback: 3.4,
    projectileSpeed: 21,
    ammoId: ItemId.ShotgunAmmo,
    pelletCount: 5,
    spreadRad: 0.42,
    consumable: false,
    fuseSeconds: 0,
    blastRadius: 0,
    friendlyFire: false,
    color: '#ffba5c',
  },
  {
    id: 'frag_grenade',
    itemId: ItemId.FragGrenade,
    displayName: '파편 수류탄',
    kind: 'thrown_explosive',
    damage: 65,
    cooldown: 0.85,
    range: 7.5,
    arcRad: 0,
    knockback: 6.2,
    projectileSpeed: 0,
    ammoId: ItemId.None,
    consumable: true,
    fuseSeconds: 1.0,
    blastRadius: 2.8,
    friendlyFire: true, // v0.5 §4-4: explosive environmental damage affects teammates too
    color: '#ff7059',
  },
  {
    id: 'molotov', itemId: ItemId.Molotov, displayName: '화염병', kind: 'thrown_explosive', damage: 10, cooldown: 0.85, range: 7.5, arcRad: 0, knockback: 0,
    projectileSpeed: 0, ammoId: ItemId.None, consumable: true, fuseSeconds: 0.7, blastRadius: 2.6, friendlyFire: false, burnSeconds: 6, color: '#ff9c54',
  },
  {
    id: 'shock_mine',
    itemId: ItemId.ShockMine,
    displayName: '충격 지뢰',
    kind: 'place_mine',
    damage: BALANCE.SHOCK_MINE_DAMAGE,
    cooldown: 0.55,
    range: 3.5,
    arcRad: 0,
    knockback: BALANCE.SHOCK_MINE_KNOCKBACK,
    projectileSpeed: 0,
    ammoId: ItemId.None,
    consumable: true,
    fuseSeconds: BALANCE.SHOCK_MINE_ARM_SECONDS,
    blastRadius: BALANCE.SHOCK_MINE_BLAST_RADIUS,
    friendlyFire: true, // v0.5 §4-4: trap explosion affects teammates too
    color: '#ff944d',
  },
  {
    id: 'storm_spear', itemId: ItemId.StormSpear, displayName: '천둥 창', kind: 'melee_thrust',
    damage: 34, cooldown: 0.45, range: 2.6, arcRad: 0.72, knockback: 4.5, projectileSpeed: 0, ammoId: ItemId.None,
    consumable: false, fuseSeconds: 0, blastRadius: 0, friendlyFire: false, color: '#9ad8ff',
    chain: { targets: 3, radius: 3.5, damage: 16 },
  },
  {
    id: 'frost_blade', itemId: ItemId.FrostBlade, displayName: '서리 검', kind: 'melee_arc',
    damage: 36, cooldown: 0.38, range: 2.2, arcRad: 2.1, knockback: 2.4, projectileSpeed: 0, ammoId: ItemId.None,
    consumable: false, fuseSeconds: 0, blastRadius: 0, friendlyFire: false, color: '#bff4ff',
    slowSeconds: 2,
  },
  {
    id: 'burst_rifle', itemId: ItemId.BurstRifle, displayName: '파열 소총', kind: 'ranged',
    damage: 44, cooldown: 0.46, range: 14, arcRad: 0, knockback: 2.2, projectileSpeed: 22, ammoId: ItemId.BasicAmmo,
    consumable: false, fuseSeconds: 0, blastRadius: 0, friendlyFire: false, color: '#ff9a5c',
    burst: { radius: 1.7, damage: 30 },
  },
  {
    id: 'great_sword', itemId: ItemId.GreatSword, displayName: '핵 대검', kind: 'melee_arc',
    damage: 55, cooldown: 0.46, range: 2.4, arcRad: 2.1, knockback: 8, projectileSpeed: 0, ammoId: ItemId.None,
    consumable: false, fuseSeconds: 0, blastRadius: 0, friendlyFire: false, color: '#ff7a8a',
  },
  {
    id: 'pierce_rifle', itemId: ItemId.PierceRifle, displayName: '관통총', kind: 'ranged',
    damage: 80, cooldown: 0.65, range: 15, arcRad: 0, knockback: 2.2, projectileSpeed: 26, ammoId: ItemId.BasicAmmo,
    consumable: false, fuseSeconds: 0, blastRadius: 0, friendlyFire: false, color: '#d3b0ff', armorPierce: true,
  },
];

const WEAPON_BY_ITEM_ID = new Map<ItemId, WeaponDefinition>();
for (const def of WEAPON_CATALOG) {
  WEAPON_BY_ITEM_ID.set(def.itemId, def);
}

export function getWeaponByItemId(itemId: ItemId): WeaponDefinition | undefined {
  return WEAPON_BY_ITEM_ID.get(itemId);
}

/** 무기 없이 치는 맨손. 약하고 짧지만 빠르다(값은 초안). 목록에는 넣지 않는다. */
export const FIST: WeaponDefinition = {
  id: 'fist',
  itemId: ItemId.None,
  displayName: '맨손',
  kind: 'melee_arc',
  damage: 7,
  cooldown: 0.28,
  range: 1.2,
  arcRad: 1.4,
  knockback: 1.6,
  projectileSpeed: 0,
  ammoId: ItemId.None,
  consumable: false,
  fuseSeconds: 0,
  blastRadius: 0,
  friendlyFire: false,
  color: '#ffe8c4',
};
