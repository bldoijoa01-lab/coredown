import { describe, expect, it } from 'vitest';
import { TileObjectType as O } from '../src/core';
import { BUILDINGS } from '../src/core/simulation/build';
import { BLOCK, sheetUsed, stackBlocks } from '../src/client/three/blocks';
import { markModel, modelOf, shuttleModel, type Model } from '../src/client/three/models';
import { cabinShapes } from '../src/client/three/structures';
import { Sculpt } from '../src/client/three/shapes';

const faces = (m: Model): number => [m.body, m.lit, m.head, m.headLit].reduce((n, g) => n + (g ? g.index!.count / 3 : 0), 0);

describe('도트로 쌓은 건물', () => {
  it('나란한 면은 하나로 합친다', () => {
    const cube = new Sculpt().as('plain').box(0, 0, 0, 1, 1, 1, '#808080').done(), { body, lit } = stackBlocks(cube, cube.getAttribute('position').count, true);
    expect(body!.index!.count / 3).toBe(12); expect(lit).toBeUndefined();
  });
  it('벽에 붙인 얇은 창도 빛나는 쪽에 남는다', () => {
    const m = new Sculpt(); m.fine = BLOCK;
    const wall = m.box(0, 0, 0, 1, 1, 0.5, '#808080'), count = 36, all = wall.box(0, 0.3, 0.24, 0.4, 0.3, 0.04, '#ffd27a').done();
    expect(stackBlocks(all, count, true).lit).toBeDefined();
  });
  it('모든 건물을 한 번에 만들어도 빛과 머리가 남고, 가볍고, 그림판에 다 들어간다', () => {
    const made: [string, Model][] = Object.values(O).filter((v): v is O => typeof v === 'number').map((o) => [O[o]!, modelOf(o, undefined, 1, 1, 0)]);
    for (const b of BUILDINGS) made.push([b.id, modelOf(b.object, b.kind, b.size?.w ?? 1, b.size?.h ?? 1, 0)]);
    for (const { object, kind } of cabinShapes()) made.push([`cabin ${kind}`, modelOf(object, kind, 1, 1, 0)]);
    made.push(['ship', modelOf(O.ShipWreck, undefined, 1, 1, 1)], ['shuttle', shuttleModel()]);
    for (let k = 1; k < 8; k++) made.push([`rocket${k}`, modelOf(O.RocketPad, undefined, 3, 3, k)], [`crop${k}`, modelOf(O.Planter, undefined, 1, 1, k)]);
    for (const [w, h, from] of [[3, 2, 1], [3, 3, 3], [4, 3, 4]] as const) for (let k = from; k <= 5; k++) made.push([`bench${w}${h}.${k}`, modelOf(O.Workbench, undefined, w, h, k)]);
    for (const k of ['trace', 'door', 'office', 'trap', 'stash', 'vein', 'hatch', 'crate', 'cargo', 'seed', 'robot', 'meteor', 'bug', 'trader']) made.push([k, markModel(k)]);
    for (const [name, m] of made) { expect(m.body, name).toBeDefined(); expect(faces(m), name).toBeLessThan(9000); }
    for (const id of ['furnace', 'lab', 'connector', 'torch', 'shield']) { const b = BUILDINGS.find((one) => one.id === id)!; expect(modelOf(b.object, b.kind, b.size?.w ?? 1, b.size?.h ?? 1, 0).lit, id).toBeDefined(); }
    for (const b of BUILDINGS.filter((one) => one.object === O.Turret)) expect(modelOf(b.object, b.kind, b.size?.w ?? 1, b.size?.h ?? 1, 0).head, b.id).toBeDefined();
    expect(sheetUsed()).toBeLessThan(0.8);
  }, 20000);
});
