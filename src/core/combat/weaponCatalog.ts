import { ItemId } from '../items/itemTypes';

export type WeaponKind = 'melee_thrust' | 'melee_arc' | 'ranged' | 'thrown_explosive';

export interface WeaponDefinition {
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
  readonly consumable: boolean;
  readonly fuseSeconds: number;
  readonly blastRadius: number;
  readonly friendlyFire: boolean;
  readonly color: string;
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
    displayName: '구리 전투검',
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
    id: 'bolt_rifle',
    itemId: ItemId.BoltRifle,
    displayName: '볼트 소총',
    kind: 'ranged',
    damage: 28,
    cooldown: 0.48,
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
];

const WEAPON_BY_ITEM_ID = new Map<ItemId, WeaponDefinition>();
for (const def of WEAPON_CATALOG) {
  WEAPON_BY_ITEM_ID.set(def.itemId, def);
}

export function getWeaponByItemId(itemId: ItemId): WeaponDefinition | undefined {
  return WEAPON_BY_ITEM_ID.get(itemId);
}
