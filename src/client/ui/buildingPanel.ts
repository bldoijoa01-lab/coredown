import { benchCap, buildingLevel } from '../../core/simulation/build';
import { AMMO, AMMO_FACTORY, ROUND_ITEMS, ROUND_KINDS, roundCount, BUILD_FX, SPECIAL_COST, TURRET_SPECIALS, type TurretSpecial, ERA_CHIPS, ERA_NAMES, OUTPOST, RESEARCH, MAX_LEVEL, TileObjectType, WALL_UPGRADES, buildingFor, getItemDefinition, levelScale, upgradeCost,
  type GameSimulation, type IGameTransport } from '../../core';

/** 곁의 건물을 우클릭하면 뜨는 업그레이드 창. */
export class BuildingPanel {
  public readonly element = document.createElement('div');
  private at: { x: number; y: number } | null = null;
  private sig = '';

  constructor(private readonly transport: () => IGameTransport) {
    this.element.className = 'panel building-panel';
    this.element.hidden = true;
  }

  private merchant: number | null = null;

  /** 이 칸의 건물이 창을 띄우는지. */
  public canOpen(sim: GameSimulation, x: number, y: number): boolean {
    const at = sim.world.anchorOf({ x, y, layer: sim.player.layer });
    if (!sim.world.isInBounds(at) || sim.distanceTo(at) > 5) return false;
    const object = sim.world.getTile(at).object;
    return !!upgradeCost(object, sim.buildingMod(at)) || object === TileObjectType.Assembler || object === TileObjectType.ResearchStation || object === TileObjectType.OutpostCore;
  }

  public open(sim: GameSimulation, x: number, y: number): void {
    const trader = sim.player.layer === 0 ? sim.dayEvents.find((e) => e.kind === 'merchant' && Math.hypot(e.x - x - .5, e.y - y - .5) < 1.5 && Math.hypot(e.x - sim.player.x, e.y - sim.player.y) <= 3.5) : undefined;
    this.merchant = trader?.id ?? null;
    if (trader) { this.at = null; this.sig = ''; return; }
    const { x: ax, y: ay } = sim.world.anchorOf({ x, y, layer: sim.player.layer });
    this.at = this.canOpen(sim, x, y) ? { x: ax, y: ay } : null;
    // 다른 곳을 누르면 열려 있던 창은 닫는다.
    if (!this.at) this.element.hidden = true;
    this.sig = '';
  }

  public close(): boolean {
    const was = this.at !== null || this.merchant !== null;
    this.merchant = null;
    this.at = null;
    this.element.hidden = true;
    return was;
  }

  private renderMerchant(sim: GameSimulation): void {
    const trader = sim.dayEvents.find((e) => e.id === this.merchant);
    if (!trader || !sim.player.isAlive || Math.hypot(trader.x - sim.player.x, trader.y - sim.player.y) > 5) { this.close(); return; }
    const offers = trader.offers ?? [];
    const sig = JSON.stringify(['merchant', offers.map((o) => [o.sold, o.cost.every((c) => sim.teamCount(c.id) >= c.count)])]);
    this.element.hidden = false;
    if (sig === this.sig) return;
    this.sig = sig;
    const title = Object.assign(document.createElement('strong'), { textContent: '추락한 상인 · 해가 지면 떠나요' });
    const list = document.createElement('div');
    list.className = 'research-list';
    offers.forEach((o, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn';
      button.disabled = !!o.sold;
      button.innerHTML = `<strong>${o.name}${o.sold ? ' · 팔림' : ''}</strong><br />${o.cost.map((c) => `${getItemDefinition(c.id).displayName} ${c.count}`).join(' · ')}`;
      button.onclick = () => { this.transport().requestTrade(trader.id, i); this.sig = ''; };
      list.appendChild(button);
    });
    const close = Object.assign(document.createElement('button'), { type: 'button', className: 'btn', textContent: '닫기', onclick: () => this.close() });
    this.element.replaceChildren(title, list, close);
  }

  private renderOutpost(sim: GameSimulation, x: number, y: number): void {
    const post = sim.outposts.find((o) => o.x === x && o.y === y);
    if (!post) { this.close(); return; }
    const region = sim.outpostRegion(post);
    const stored = Object.entries(post.store).filter(([, n]) => n > 0).map(([id, n]) => `${getItemDefinition(Number(id)).displayName} ${n}`).join(' · ');
    const sig = JSON.stringify(['outpost', x, y, post.kind, post.strong, post.link, stored, sim.hasUnlock('build', BUILD_FX.OUTPOST), Math.round(sim.outpostYield({ x, y, layer: 0 }) * 100)]);
    this.element.hidden = false;
    if (sig === this.sig) return;
    this.sig = sig;
    const line = (tag: string, text: string): HTMLElement => Object.assign(document.createElement(tag), { textContent: text });
    const button = (text: string, onClick: () => void): HTMLElement => Object.assign(line('button', text), { type: 'button', className: 'btn', onclick: () => { onClick(); this.sig = ''; } });
    const rows = [
      line('strong', `${region?.name ?? ''} 전초기지${post.kind ? ` · ${post.strong ? '강화(채굴형+요새형)' : post.kind === 'mine' ? '채굴형' : '요새형'}` : ''}`),
      line('p', `${region?.trouble ?? ''}. 자동 생산 속도 ${Math.round(sim.outpostYield({ x, y, layer: 0 }) * 100)}%`),
      line('p', '주변 광맥에서 더 높은 레벨의 광물을 직접 캐요.'),
      line('p', post.link ? '자동 생산분은 본진 창고로 보내요.' : `보관 중: ${stored || '없음'}`),
    ];
    if (post.link && stored) rows.push(line('p', `본진 창고에 자리가 나면 보낼 자원: ${stored}`));
    if (!post.link && stored) rows.push(button('가방에 담기', () => this.transport().requestManageOutpost(x, y, 'collect')));
    if (!post.link) rows.push(button(`장거리 전송 (${OUTPOST.LINK_COST.map((c) => `${getItemDefinition(c.id).displayName} ${c.count}`).join(' · ')})`, () => this.transport().requestManageOutpost(x, y, 'link')));
    if (!post.kind) rows.push(
      button('채굴형: 자동 생산 속도 +50%', () => this.transport().requestManageOutpost(x, y, 'mine')),
      button('요새형: 코어 체력 2배, 포탑 +25%', () => this.transport().requestManageOutpost(x, y, 'fort')));
    if (post.kind && !post.strong && sim.hasUnlock('build', BUILD_FX.OUTPOST)) rows.push(button(`강화: 채굴형과 요새형을 함께 (${OUTPOST.STRONG_COST.map((c) => `${getItemDefinition(c.id).displayName} ${c.count}`).join(' · ')})`, () => this.transport().requestManageOutpost(x, y, 'upgrade')));
    rows.push(button('본진으로 순간이동', () => { this.transport().requestTravelOutpost(null); this.close(); }), button('닫기', () => this.close()));
    this.element.replaceChildren(...rows);
  }

  private renderResearch(sim: GameSimulation): void {
    const tech = sim.nights?.tech;
    const era = sim.era;
    const head = document.createElement('p');
    head.textContent = `${era}시대 · ${ERA_NAMES[era - 1]} (대습격 ${sim.nights?.tier ?? 0}승)`;
    const list = document.createElement('div');
    list.className = 'research-list';
    for (const r of RESEARCH.filter((x) => x.era <= era && !tech?.done.includes(x.id))) {
      const on = tech?.current === r.id;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `btn${on ? ' btn-active' : ''}`;
      const cost = r.cost.map((c) => `${getItemDefinition(c.id).displayName} ${tech?.paid[r.id]?.[c.id] ?? 0}/${c.count}`).join(' · ');
      button.innerHTML = `<strong>${r.name}${on ? ' · 연구 중' : ''}</strong><br />${r.desc}<br />${cost}`;
      button.onclick = () => { this.transport().requestPickResearch(on ? null : r.id); this.sig = ''; };
      list.appendChild(button);
    }
    const next = document.createElement('p');
    const left = RESEARCH.filter((x) => x.era === era && !x.optional && !tech?.done.includes(x.id)).length;
    const wins = Math.max(0, era - (sim.nights?.tier ?? 0));
    next.textContent = era >= ERA_NAMES.length ? '우주 시대예요. 첨단 제작대에서 탈출 로켓을 만들 수 있어요.'
      : `다음 시대: ${[left ? `연구 ${left}개` : '', wins ? `대습격 ${wins}승` : '', (sim.nights?.data ?? 0) < ERA_CHIPS[era]! ? `고대 칩 ${sim.nights?.data ?? 0}/${ERA_CHIPS[era]}` : ''].filter(Boolean).join(' + ')}`;
    this.element.append(head, list, next);
  }

  public update(sim: GameSimulation): void {
    if (this.merchant !== null) { this.renderMerchant(sim); return; }
    if (!this.at) return;
    const coord = { ...this.at, layer: sim.player.layer };
    const object = sim.world.getTile(coord).object;
    const mod = sim.buildingMod(coord);
    if (object === TileObjectType.OutpostCore && sim.player.isAlive && sim.distanceTo(coord) <= 6) {
      this.renderOutpost(sim, coord.x, coord.y);
      return;
    }
    const spec = buildingFor(object, mod?.kind);
    if (!spec || !sim.player.isAlive || sim.distanceTo(coord) > 5) { this.close(); return; }
    const cost = upgradeCost(object, mod);
    const level = buildingLevel(object, mod), bench = object === TileObjectType.Workbench;
    const max = MAX_LEVEL[sim.coreState?.level ?? 1];
    const magazine = mod?.kind === 'magazine';
    const ammo = magazine ? roundCount(mod) : 0;
    const carried = magazine ? ROUND_KINDS.reduce((sum, kind) => sum + sim.player.inventory.countOf(ROUND_ITEMS[kind]), 0) : 0;
    const lab = object === TileObjectType.ResearchStation;
    const tuned = !!sim.world.getTile(coord).tuned, canTune = sim.canTune(coord);
    const sig = JSON.stringify([coord, mod?.kind, mod?.special, sim.hasUnlock('build', BUILD_FX.SPECIAL), SPECIAL_COST.map((c) => sim.teamCount(c.id)), tuned, canTune, object, level, max, cost?.map((c) => sim.teamCount(c.id)), magazine && [mod?.rounds, carried], lab && [sim.nights?.tech, sim.era]]);
    if (sig === this.sig) return;
    this.sig = sig;
    this.element.hidden = false;

    const wall = WALL_UPGRADES[object] !== undefined;
    const title = document.createElement('strong');
    title.textContent = wall || !cost ? spec.name : bench ? `${spec.name} Lv${level}` : `${spec.name} ${level}단계`;
    const desc = document.createElement('p');
    desc.textContent = spec.desc;
    this.element.replaceChildren(title, desc);
    if (lab) this.renderResearch(sim);
    if (bench) this.element.append(Object.assign(document.createElement('p'), { textContent: `재료 Lv${benchCap(level)}까지 넣어 만들어요. 무기와 도구는 작업 망치의 레벨도 봐요.` }));

    if (mod?.kind === 'ammo') {
      const rate = document.createElement('p');
      rate.textContent = `약 ${Math.ceil(AMMO_FACTORY.SECONDS / levelScale(level))}초마다 크리스탈 1개로 기본탄 ${AMMO_FACTORY.SHOTS}발을 만들어요. 탄약고가 꽉 차면 멈춰요.`;
      this.element.append(rate);
    }

    if (magazine) {
      const left = document.createElement('p');
      left.textContent = `남은 탄약 ${ammo}/${AMMO.CAP}발 · 가방 ${carried}발`;
      const types = document.createElement('p');
      types.textContent = ROUND_KINDS.filter((kind) => mod?.rounds?.[kind]).map((kind) => `${getItemDefinition(ROUND_ITEMS[kind]).displayName} ${mod?.rounds?.[kind]}발`).join(' · ') || '탄약이 없으면 포탑은 기본 피해의 40%로 쏴요.';
      const button = Object.assign(document.createElement('button'), { type: 'button', className: 'btn btn-primary', textContent: '가방에서 탄약 넣기', disabled: !carried || ammo >= AMMO.CAP });
      button.onclick = () => this.transport().requestDepositAmmo(coord.x, coord.y);
      this.element.append(left, types, button);
    }

    if (cost && (wall || level < max)) {
      const price = document.createElement('p');
      price.textContent = cost.map((c) => `${getItemDefinition(c.id).displayName} ${sim.teamCount(c.id)}/${c.count}`).join(' · ');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `btn ${cost.every((c) => sim.teamCount(c.id) >= c.count) ? 'btn-primary' : 'btn-disabled'}`;
      button.textContent = wall ? `${buildingFor(WALL_UPGRADES[object]!)!.name}(으)로 바꾸기`
        : bench ? `Lv${level + 1}로 올리기 (재료 Lv${benchCap(level + 1)}까지)` : `${level + 1}단계로 (${object === TileObjectType.Turret ? '피해' : '속도'} +${Math.round((levelScale(level + 1) - 1) * 100)}%)`;
      button.onclick = () => { this.transport().requestUpgradeBuilding(coord.x, coord.y); this.sig = ''; };
      this.element.append(price, button);
    } else if (cost) {
      const capped = document.createElement('p');
      capped.textContent = max < MAX_LEVEL[3] ? '코어를 올리면 더 올릴 수 있어요.' : '최고 단계예요.';
      this.element.appendChild(capped);
    }
    if (object === TileObjectType.Turret && (tuned || canTune)) {
      const more = `피해 +${Math.round((BUILD_FX.TURRET - 1) * 100)}%`;
      if (tuned) this.element.append(Object.assign(document.createElement('p'), { textContent: `손본 포탑 · ${more}` }));
      else this.element.append(Object.assign(document.createElement('button'), { type: 'button', className: 'btn', textContent: `손보기 (${more})`, onclick: () => { this.transport().requestTuneBuilding(coord.x, coord.y); this.sig = ''; } }));
    }
    if (object === TileObjectType.Turret && (mod?.special || sim.hasUnlock('build', BUILD_FX.SPECIAL))) {
      const now = mod?.special, title = document.createElement('p'), row = document.createElement('div');
      title.textContent = now ? `특화: ${TURRET_SPECIALS[now].name} (${TURRET_SPECIALS[now].desc})` : `특화 고르기 · ${SPECIAL_COST.map((c) => `${getItemDefinition(c.id).displayName} ${sim.teamCount(c.id)}/${c.count}`).join(' · ')}`;
      row.className = 'special-row';
      if (sim.hasUnlock('build', BUILD_FX.SPECIAL)) for (const id of Object.keys(TURRET_SPECIALS) as TurretSpecial[]) {
        const { name, desc } = TURRET_SPECIALS[id], ready = SPECIAL_COST.every((c) => sim.teamCount(c.id) >= c.count);
        const pick = Object.assign(document.createElement('button'), { type: 'button', className: `btn${id === now ? ' btn-active' : ready ? '' : ' btn-disabled'}`, title: desc, onclick: () => { this.transport().requestSpecialize(coord.x, coord.y, id); this.sig = ''; } });
        pick.append(name, Object.assign(document.createElement('small'), { textContent: desc }));
        row.append(pick);
      }
      this.element.append(title, row);
    }
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'btn building-close';
    close.textContent = '닫기';
    close.onclick = () => this.close();
    this.element.appendChild(close);
  }
}
