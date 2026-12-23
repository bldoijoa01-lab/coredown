import { BALANCE } from '../config/balance';

export type PowerNodeKind = 'core' | 'relay' | 'generator' | 'battery' | 'consumer' | 'switch' | 'fence' | 'coil';
export type WireTier = 'copper' | 'iron' | 'advanced';

export interface PowerNode {
  readonly id: string;
  readonly kind: PowerNodeKind;
  readonly x: number;
  readonly y: number;
  /** 발전량(W). 코어 보조 발전, 발전기가 사용한다. */
  supplyWatts: number;
  /** 소비량(W). 소비 설비와 중계기가 사용한다. */
  demandWatts: number;
  /** 배터리에 저장된 에너지(Ws). */
  storedWs: number;
  /** 배터리 용량(Ws). 배터리가 아니면 0. */
  readonly capacityWs: number;
  switchOff?: boolean;
  pulseCooldown?: number;
}

export interface PowerLink {
  readonly id: string;
  readonly a: string;
  readonly b: string;
  tier: WireTier;
  fuse: boolean;
  hp: number;
  maxHp: number;
  overloadSeconds: number;
  /** 마지막 계산에서 이 전선에 흐른 전력(W). */
  flowWatts: number;
}

export interface PowerEvent {
  readonly type: 'link_broken';
  readonly linkId: string;
  readonly a: string;
  readonly b: string;
  readonly reason: 'fuse' | 'overload' | 'destroyed';
}

export interface PowerComponentStats {
  readonly nodeIds: readonly string[];
  supplyWatts: number;
  demandWatts: number;
  /** 소비 설비가 실제로 받는 비율 (0~1). */
  satisfaction: number;
  storedWs: number;
  capacityWs: number;
}

export interface PowerSnapshot {
  readonly nodes: ReadonlyArray<{
    id: string;
    kind: PowerNodeKind;
    x: number;
    y: number;
    supplyWatts: number;
    demandWatts: number;
    storedWs: number;
    switchOff?: boolean;
    pulseCooldown?: number;
  }>;
  readonly links: ReadonlyArray<Omit<PowerLink, never>>;
  readonly nextLinkId: number;
}

/** 노드 id는 타일 좌표(x,y,층)다. */
const layerOf = (id: string): string => id.split(',')[2] ?? '0';

export function wireCapacityWatts(tier: WireTier): number {
  if (tier === 'advanced') return BALANCE.POWER_ADVANCED_WIRE_WATTS;
  return tier === 'iron' ? BALANCE.POWER_IRON_WIRE_WATTS : BALANCE.POWER_COPPER_WIRE_WATTS;
}

export function wireMaxHp(tier: WireTier): number {
  if (tier === 'advanced') return BALANCE.POWER_ADVANCED_WIRE_HP;
  return tier === 'iron' ? BALANCE.POWER_IRON_WIRE_HP : BALANCE.POWER_COPPER_WIRE_HP;
}

export type AddLinkResult =
  | { readonly ok: true; readonly link: PowerLink }
  | { readonly ok: false; readonly reason: 'missing_node' | 'same_node' | 'exists' | 'too_far' | 'loop' };

/**
 * 산미형 전력망. 전선망은 항상 트리(고리 없음)이며, 연결된 덩어리마다 발전량과 소비량을 맞춘다.
 * 전선마다 허용 용량이 있어 넘으면 단선(퓨즈는 더 빨리 차단)된다.
 */
export class PowerGrid {
  public readonly nodes = new Map<string, PowerNode>();
  public readonly links = new Map<string, PowerLink>();
  private readonly satisfactionById = new Map<string, number>();
  private components: PowerComponentStats[] = [];
  private nextLinkId = 1;

  public addNode(spec: {
    id: string;
    kind: PowerNodeKind;
    x: number;
    y: number;
    supplyWatts?: number;
    demandWatts?: number;
    storedWs?: number;
    switchOff?: boolean;
    pulseCooldown?: number;
  }): PowerNode {
    const full: PowerNode = {
      id: spec.id,
      kind: spec.kind,
      x: spec.x,
      y: spec.y,
      supplyWatts: spec.supplyWatts ?? 0,
      demandWatts: spec.demandWatts ?? 0,
      storedWs: spec.storedWs ?? 0,
      switchOff: spec.switchOff,
      pulseCooldown: spec.pulseCooldown,
      capacityWs: spec.kind === 'battery' ? BALANCE.POWER_BATTERY_CAPACITY_WS : 0,
    };
    this.nodes.set(full.id, full);
    return full;
  }

  public removeNode(id: string): PowerEvent[] {
    const events: PowerEvent[] = [];
    for (const link of Array.from(this.links.values())) {
      if (link.a === id || link.b === id) {
        this.links.delete(link.id);
        events.push({ type: 'link_broken', linkId: link.id, a: link.a, b: link.b, reason: 'destroyed' });
      }
    }
    this.nodes.delete(id);
    this.satisfactionById.delete(id);
    return events;
  }

  public setSupply(id: string, watts: number): void {
    const n = this.nodes.get(id);
    if (n) n.supplyWatts = Math.max(0, watts);
  }

  public setDemand(id: string, watts: number): void {
    const n = this.nodes.get(id);
    if (n) n.demandWatts = Math.max(0, watts);
  }

  public isConnected(a: string, b: string): boolean {
    if (a === b) return true;
    const seen = new Set<string>([a]);
    const stack = [a];
    const adj = this.buildAdjacency();
    while (stack.length > 0) {
      const cur = stack.pop() as string;
      for (const { other } of adj.get(cur) ?? []) {
        if (other === b) return true;
        if (!seen.has(other)) {
          seen.add(other);
          stack.push(other);
        }
      }
    }
    return false;
  }

  /** conduit은 승강기 도관처럼 층을 건너는 전선이다. */
  public addLink(a: string, b: string, tier: WireTier = 'copper', fuse = false, conduit = false): AddLinkResult {
    const na = this.nodes.get(a);
    const nb = this.nodes.get(b);
    if (!na || !nb) return { ok: false, reason: 'missing_node' };
    if (a === b) return { ok: false, reason: 'same_node' };
    for (const l of this.links.values()) {
      if ((l.a === a && l.b === b) || (l.a === b && l.b === a)) return { ok: false, reason: 'exists' };
    }
    if (!conduit && (Math.hypot(na.x - nb.x, na.y - nb.y) > BALANCE.POWER_MAX_LINK_DISTANCE || layerOf(a) !== layerOf(b))) {
      return { ok: false, reason: 'too_far' };
    }
    // 트리 강제: 이미 같은 덩어리면 고리가 생기므로 거부한다.
    if (this.isConnected(a, b)) return { ok: false, reason: 'loop' };

    const link: PowerLink = {
      id: `L${this.nextLinkId++}`,
      a,
      b,
      tier,
      fuse,
      hp: wireMaxHp(tier),
      maxHp: wireMaxHp(tier),
      overloadSeconds: 0,
      flowWatts: 0,
    };
    this.links.set(link.id, link);
    return { ok: true, link };
  }

  public removeLink(id: string, reason: PowerEvent['reason'] = 'destroyed'): PowerEvent | null {
    const link = this.links.get(id);
    if (!link) return null;
    this.links.delete(id);
    return { type: 'link_broken', linkId: id, a: link.a, b: link.b, reason };
  }

  public upgradeLink(id: string, tier: WireTier): boolean {
    const link = this.links.get(id);
    if (!link) return false;
    link.tier = tier;
    link.maxHp = wireMaxHp(tier);
    link.hp = link.maxHp;
    link.overloadSeconds = 0;
    return true;
  }

  public setLinkFuse(id: string, fuse: boolean): boolean {
    const link = this.links.get(id);
    if (!link) return false;
    link.fuse = fuse;
    link.overloadSeconds = 0;
    return true;
  }

  public damageLink(id: string, amount: number): PowerEvent | null {
    const link = this.links.get(id);
    if (!link) return null;
    link.hp -= amount;
    if (link.hp <= 0) return this.removeLink(id, 'destroyed');
    return null;
  }

  /** 가장 가까운 허브(코어/중계기)를 찾는다. 거리 제한 안에서만. */
  public nearestHub(x: number, y: number, excludeId?: string, eligible?: ReadonlySet<string>): PowerNode | null {
    let best: PowerNode | null = null;
    let bestD: number = BALANCE.POWER_MAX_LINK_DISTANCE;
    for (const n of this.nodes.values()) {
      if (n.id === excludeId) continue;
      if (excludeId && layerOf(n.id) !== layerOf(excludeId)) continue;
      if (eligible && !eligible.has(n.id)) continue;
      if (n.kind !== 'core' && n.kind !== 'relay' && n.kind !== 'switch') continue;
      const d = Math.hypot(n.x - x, n.y - y);
      if (d <= bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }

  /** 코어가 있으면 코어망의 허브에만 연결한다. 이미 속한 가지는 그대로 유지한다. */
  public autoLink(nodeId: string, tier: WireTier = 'copper'): PowerLink | null {
    const node = this.nodes.get(nodeId);
    if (!node) return null;
    const core = [...this.nodes.values()].find((n) => n.kind === 'core');
    let eligible: Set<string> | undefined;
    if (core) {
      eligible = new Set([core.id]);
      const adj = this.buildAdjacency();
      for (const id of eligible) {
        for (const { other } of adj.get(id) ?? []) eligible.add(other);
      }
      if (eligible.has(nodeId)) return null;
    }
    const hub = this.nearestHub(node.x, node.y, nodeId, eligible);
    if (!hub) return null;
    const res = this.addLink(nodeId, hub.id, tier);
    return res.ok ? res.link : null;
  }

  public exportSnapshot(): PowerSnapshot {
    return {
      nodes: Array.from(this.nodes.values()).map((n) => ({
        id: n.id,
        kind: n.kind,
        x: n.x,
        y: n.y,
        supplyWatts: n.supplyWatts,
        demandWatts: n.demandWatts,
        storedWs: n.storedWs,
        switchOff: n.switchOff,
        pulseCooldown: n.pulseCooldown,
      })),
      links: Array.from(this.links.values()).map((l) => ({ ...l })),
      nextLinkId: this.nextLinkId,
    };
  }

  public importSnapshot(snap: PowerSnapshot): void {
    this.nodes.clear();
    this.links.clear();
    for (const n of snap.nodes) this.addNode(n);
    for (const l of snap.links) this.links.set(l.id, { ...l });
    this.nextLinkId = snap.nextLinkId;
    this.tick(0); // 만족도와 덩어리 통계를 다시 계산
  }

  public satisfactionOf(id: string): number {
    // 전력을 끈 규칙에서는 놓자마자 돌아간다.
    { const node = this.nodes.get(id); return node && !node.switchOff ? 1 : 0; }
    return this.satisfactionById.get(id) ?? 0;
  }

  public getComponents(): readonly PowerComponentStats[] {
    return this.components;
  }

  public componentOf(id: string): PowerComponentStats | null {
    for (const c of this.components) {
      if (c.nodeIds.includes(id)) return c;
    }
    return null;
  }

  /** dt초만큼 전력망을 계산하고, 이번에 끊어진 전선 목록을 돌려준다. */
  public tick(_dt: number): PowerEvent[] {
    const events: PowerEvent[] = [];
    this.components = [];
    this.satisfactionById.clear();
    return events;
  }

  private buildAdjacency(): Map<string, Array<{ other: string; link: PowerLink }>> {
    const adj = new Map<string, Array<{ other: string; link: PowerLink }>>();
    for (const l of this.links.values()) {
      if (!adj.has(l.a)) adj.set(l.a, []);
      if (!adj.has(l.b)) adj.set(l.b, []);
      (adj.get(l.a) as Array<{ other: string; link: PowerLink }>).push({ other: l.b, link: l });
      (adj.get(l.b) as Array<{ other: string; link: PowerLink }>).push({ other: l.a, link: l });
    }
    return adj;
  }
}
