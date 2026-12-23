/** 연결기 그물. 코어에 바로 닿는 연결기 하나가 '줄' 하나다. */
export interface ConnectorNode { readonly key: string; readonly x: number; readonly y: number }
export interface Hub { readonly key: string | null; readonly x: number; readonly y: number; readonly lines: Set<string> }

export function connectorNetwork(core: { x: number; y: number }, relays: readonly ConnectorNode[], radius: number): Hub[] {
  const near = (a: { x: number; y: number }, b: { x: number; y: number }): boolean => Math.hypot(a.x - b.x, a.y - b.y) <= radius;
  const hubs: Hub[] = [{ key: null, x: core.x, y: core.y, lines: new Set() }];
  const found = new Map<string, Hub>();
  for (const root of relays.filter((r) => near(r, core))) {
    // 이 줄에서 코어를 거치지 않고 닿는 연결기를 모두 따라간다. 두 줄이 닿으면 우회로다.
    const queue: ConnectorNode[] = [root];
    const seen = new Set([root.key]);
    for (let i = 0; i < queue.length; i++) {
      const at = queue[i]!;
      let hub = found.get(at.key);
      if (!hub) { hub = { key: at.key, x: at.x, y: at.y, lines: new Set() }; found.set(at.key, hub); hubs.push(hub); }
      hub.lines.add(root.key);
      for (const next of relays) if (!seen.has(next.key) && near(next, at)) { seen.add(next.key); queue.push(next); }
    }
  }
  return hubs;
}

/** 줄마다 capacity개까지 받는다. 자리가 없는 설비의 키를 돌려준다. 코어에 바로 닿으면 세지 않는다. */
export function overloadedKeys(hubs: readonly Hub[], users: readonly ConnectorNode[], radius: number, capacity: number): Set<string> {
  const load = new Map<string, number>();
  const out = new Set<string>();
  const [core, ...rest] = hubs;
  if (!core) return out;
  const near = (h: Hub, u: ConnectorNode): boolean => Math.hypot(h.x - u.x, h.y - u.y) <= radius;
  const waiting = users.filter((u) => !near(core, u))
    .map((u) => ({ u, lines: new Set(rest.filter((h) => near(h, u)).flatMap((h) => [...h.lines])) }))
    // 갈 곳이 적은 설비부터 자리를 준다.
    .sort((a, b) => a.lines.size - b.lines.size || (a.u.key < b.u.key ? -1 : 1));
  for (const { u, lines } of waiting) {
    if (!lines.size) continue;
    const line = [...lines].sort((a, b) => (load.get(a) ?? 0) - (load.get(b) ?? 0))[0]!;
    if ((load.get(line) ?? 0) >= capacity) out.add(u.key);
    else load.set(line, (load.get(line) ?? 0) + 1);
  }
  return out;
}
