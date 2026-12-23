import { ItemId } from '../items/itemTypes';
import { TileObjectType } from '../world/types';
import { RELICS, relicFoundFlag } from './relics';
import { GamePhase, type GameSimulation } from './gameSimulation';

/** 월드 도전과제. 팀이 함께 달성하며 저장·동기화되는 guideFlags에 `adv:<id>`로 남는다. */
export interface Advancement {
  readonly id: string;
  /** 나무가 나뉘는 탭 이름. */
  readonly tab: string;
  readonly parent: string | null;
  readonly name: string;
  readonly desc: string;
  readonly icon: ItemId;
  /** 탭 안에서의 자리. '이야기' 탭의 0번 줄이 엔딩까지 가는 큰 줄기다. */
  readonly col: number;
  readonly row: number;
  readonly done: (sim: GameSimulation) => boolean;
}

const flag = (name: string) => (sim: GameSimulation): boolean => sim.guideFlags.has(name);
const placed = (...types: TileObjectType[]) => (sim: GameSimulation): boolean => types.some((t) => sim.guideFlags.has(`placed:${t}`));

/** 누구든 창고·가방·상자에 한 번이라도 가지고 있으면 달성이다. 착용한 도구도 친다. */
const holds = (...ids: ItemId[]) => (sim: GameSimulation): boolean => ids.some((id) => (sim.stock.get(id) ?? 0) > 0 ||
  [...sim.players.values()].some((p) => p.inventory.countOf(id) > 0 || p.tools.includes(id)) ||
  [...sim.chests.values()].some((c) => c.countOf(id) > 0));

/** 한 줄로 이어지는 과제 묶음: [id, 아이콘, 이름, 설명, 조건]. 앞의 것이 부모다. */
type Step = readonly [string, ItemId, string, string, Advancement['done']];

const tab = (name: string, ...chains: Step[][]): Advancement[] => chains.flatMap((chain, row) =>
  chain.map(([id, icon, title, desc, done], col) => ({
    id, tab: name, parent: col ? chain[col - 1]![0] : null, col, row, icon, name: title, desc, done,
  })));

/** 숫자를 채워 가는 과제. */
const count = (id: string, icon: ItemId, value: (sim: GameSimulation) => number, goals: readonly (readonly [number, string])[], what: (n: number) => string): Step[] =>
  goals.map(([n, name]): Step => [`${id}${n}`, icon, name, what(n), (sim) => value(sim) >= n]);

const tier = (sim: GameSimulation): number => sim.nights?.tier ?? 0;

/** 디펜스에 맞춰 적게 둔다. '이야기' 0번 줄이 로켓 탈출까지의 줄기다. */
export const ADVANCEMENTS: readonly Advancement[] = [
  ...tab('이야기',
    [['start', ItemId.CoreKit, '불시착', '낯선 행성에서 눈뜨기', () => true],
      ['cargo', ItemId.Wood, '화물 회수', '화물 상자를 열거나 자원 캐기', flag('gather')],
      ['base', ItemId.CoreKit, '새 보금자리', '기지 코어 가동하기', (s) => !!s.coreCoord],
      ['bench', ItemId.WorkbenchItem, '작업 시작', '제작소 놓기', placed(TileObjectType.Workbench)],
      ['night', ItemId.TorchItem, '첫날 밤', '기지를 켜고 밤 맞기', flag('night')],
      ['core2', ItemId.CopperOre, '한 단계 위로', '코어 Lv2 올리기', (s) => (s.coreState?.level ?? 1) >= 2],
      ['great1', ItemId.NestCrystal, '먼저 부른다', '대습격 한 번 이기기', (s) => tier(s) >= 1],
      ['era3', ItemId.Glass, '정밀 시대', '3시대 열기', (s) => s.era >= 3],
      ['era5', ItemId.AlloyPlate, '우주 시대', '5시대 열기', (s) => s.era >= 5],
      ['rocket', ItemId.RocketPadItem, '마지막 배', '탈출 로켓 놓기', (s) => !!s.rocketState],
      ['escape', ItemId.MechanicalPart, '귀환', '로켓을 타고 행성 떠나기 (엔딩)', (s) => s.phase === GamePhase.Victory]],
    [['iron', ItemId.IronIngot, '철기 시대', '철 주괴 굽기', holds(ItemId.IronIngot)],
      ['research', ItemId.ResearchStationItem, '연구원', '연구 하나 끝내기', (s) => (s.nights?.tech?.done.length ?? 0) > 0],
      ['parts', ItemId.MechanicalPart, '자동화', '기계 부품 만들기', holds(ItemId.MechanicalPart)]],
  ),
  ...tab('방어',
    [['wall', ItemId.WoodWallItem, '울타리', '벽 놓기', placed(TileObjectType.WoodWall, TileObjectType.StoneWallBuilt, TileObjectType.ReinforcedWall)],
      ['gate', ItemId.GateItem, '우리 집 대문', '문 놓기', placed(TileObjectType.Gate)],
      ['trap', ItemId.SpikeTrapItem, '따끔', '가시 함정이나 끈끈이 늪 놓기', placed(TileObjectType.SpikeTrap, TileObjectType.StickyBog)]],
    count('turrets', ItemId.TurretItem, (s) => s.turrets.size, [[1, '첫 방어선'], [6, '요새'], [12, '화망']], (n) => `포탑 ${n}개 세우기`),
    [['mortar', ItemId.MortarItem, '쾅', '박격포 만들기', holds(ItemId.MortarItem)],
      ['laser', ItemId.LaserItem, '지지직', '레이저 포탑 만들기', holds(ItemId.LaserItem)],
      ['shield', ItemId.ShieldTowerItem, '철벽', '보호막 발생기 만들기', holds(ItemId.ShieldTowerItem)]],
    count('waves', ItemId.StoneWallItem, (s) => s.stats.wavesCleared, [[1, '버텨 냈다'], [10, '난공불락'], [20, '불멸']], (n) => `습격 ${n}번 막아 내기`),
    count('great', ItemId.BossHeart, tier, [[3, '대장 사냥꾼'], [5, '행성의 천적']], (n) => `대습격 ${n}번 이기기`),
  ),
  ...tab('장비',
    [['spear', ItemId.WoodSpear, '창잡이', '창 만들기', holds(ItemId.WoodSpear)],
      ['sword', ItemId.IronSword, '전투검', '전투검 만들기', holds(ItemId.IronSword, ItemId.GreatSword)],
      ['greatsword', ItemId.GreatSword, '핵 대검', '핵 대검 만들기', holds(ItemId.GreatSword)]],
    [['rifle', ItemId.BoltRifle, '저격수', '소총 만들기', holds(ItemId.BoltRifle, ItemId.Shotgun, ItemId.PierceRifle)],
      ['shotgun', ItemId.Shotgun, '산탄총', '산탄총 만들기', holds(ItemId.Shotgun, ItemId.PierceRifle)],
      ['pierce', ItemId.PierceRifle, '관통', '관통총 만들기', holds(ItemId.PierceRifle)]],
    [['armor', ItemId.IronArmor, '든든', '갑옷 만들기', holds(ItemId.IronArmor, ItemId.CoreArmor)],
      ['corearmor', ItemId.CoreArmor, '한 번 더', '핵 갑옷 만들기', holds(ItemId.CoreArmor)]],
    [['backpack', ItemId.Backpack, '짐꾼', '원정 배낭 만들기', holds(ItemId.Backpack)],
      ['detector', ItemId.Detector, '삐삐', '탐지기 만들기', holds(ItemId.Detector)],
      ['beacon', ItemId.SignalBeacon, '집으로', '귀환 신호기 만들기', holds(ItemId.SignalBeacon)],
      ['boots', ItemId.RocketBoots, '슈웅', '제트 부츠 만들기', holds(ItemId.RocketBoots)]],
    count('relics', ItemId.StormSpear, (s) => RELICS.filter((r) => s.guideFlags.has(relicFoundFlag(r.id))).length,
      [[1, '이거 봐!'], [RELICS.length, '전설의 개척단']], (n) => `전설 장비 ${n}개 찾기`),
  ),
  ...tab('탐험·생활',
    [['outpost', ItemId.RelayItem, '두 번째 집', '전초기지 세우기', (s) => s.outposts.length > 0],
      ...count('outposts', ItemId.RelayItem, (s) => s.outposts.length, [[3, '개척지']], (n) => `전초기지 ${n}곳 두기`),
      ['elevator', ItemId.RareOre, '아래로', '승강기 고치기', (s) => !!s.elevator?.open]],
    count('chips', ItemId.ScannerModuleItem, (s) => s.nights?.data ?? 0, [[1, '옛 기술'], [10, '해독가']], (n) => `고대 칩 ${n}개 모으기`),
    count('nests', ItemId.ShockMine, (s) => s.stats.nestsDestroyed ?? 0, [[1, '둥지 토벌'], [5, '멸종 위기']], (n) => `둥지 ${n}곳 부수기`),
    [['planter', ItemId.PlanterItem, '씨를 뿌리고', '텃밭 놓기', placed(TileObjectType.Planter)],
      ['meal', ItemId.Grain, '밤참', '텃밭 작물로 밤참 먹기', flag('meal')]],
    count('day', ItemId.TorchItem, (s) => s.day, [[3, '적응'], [10, '원주민'], [20, '행성 시민']], (n) => `${n}일째 맞기`),
    count('team', ItemId.CoreKit, (s) => s.getConnectedPlayers().length, [[2, '동료'], [4, '한 팀']], (n) => `${n}명이 함께 접속하기`),
  ),
];

export const advancementFlag = (id: string): string => `adv:${id}`;

export function evaluateAdvancements(sim: GameSimulation): void {
  for (const a of ADVANCEMENTS) {
    const key = advancementFlag(a.id);
    if (!sim.guideFlags.has(key) && a.done(sim)) sim.guideFlags.add(key);
  }
}
