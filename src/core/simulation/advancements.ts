import { ROCKET_STAGE_SPECS } from '../items/craftingSystem';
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

/** 누구든 가방·상자·용광로에 한 번이라도 가지고 있으면 달성이다. */
const holds = (...ids: ItemId[]) => (sim: GameSimulation): boolean => ids.some((id) => (sim.stock.get(id) ?? 0) > 0 ||
  [...sim.players.values()].some((p) => p.inventory.countOf(id) > 0) ||
  [...sim.chests.values()].some((c) => c.countOf(id) > 0) ||
  [...sim.furnaces.values()].some((f) => f.outputIngot === id && f.outputCount > 0));

const node = (id: string, parent: string | null, col: number, row: number, icon: ItemId, name: string, desc: string,
  done: Advancement['done']): Advancement => ({ id, tab: '이야기', parent, col, row, icon, name, desc, done });

const STORY: readonly Advancement[] = [
  node('start', null, 0, 0, ItemId.OxygenTank, '불시착', '낯선 행성에서 눈뜨기', () => true),
  node('cargo', 'start', 1, 0, ItemId.Wood, '화물 회수', '화물 상자를 열거나 자원 캐기', flag('gather')),
  node('base', 'cargo', 2, 0, ItemId.CoreKit, '새 보금자리', '기지 코어 가동하기', (s) => !!s.coreCoord),
  node('bench', 'base', 3, 0, ItemId.WorkbenchItem, '작업 시작', '작업대 놓기', flag('built:workbench')),
  node('furnace', 'bench', 4, 0, ItemId.FurnaceItem, '불 지피기', '용광로 놓기', flag('built:furnace')),
  node('copper', 'furnace', 5, 0, ItemId.CopperOre, '붉은 빛', '붉은 크리스탈 얻기', holds(ItemId.CopperOre)),
  node('turret', 'copper', 6, 0, ItemId.TurretItem, '첫 방어선', '포탑 세우기', (s) => s.turrets.size > 0),
  node('wave', 'turret', 7, 0, ItemId.WoodSpear, '버텨 냈다', '습격 한 번 막아 내기', (s) => s.stats.wavesCleared >= 1),
  node('core2', 'wave', 8, 0, ItemId.NestCrystal, '한 단계 위로', '코어 Lv2 올리기', (s) => (s.coreState?.level ?? 1) >= 2),
  node('core3', 'core2', 9, 0, ItemId.RareIngot, '최고 출력', '코어 Lv3 올리기', (s) => (s.coreState?.level ?? 1) >= 3),
  node('rocket', 'core3', 10, 0, ItemId.RocketPadItem, '발사대', '로켓 발사대 세우기', (s) => !!s.rocketState),
  node('escape', 'rocket', 11, 0, ItemId.MechanicalPart, '귀환', '로켓을 쏘아 행성 탈출하기 (엔딩)', (s) => s.phase === GamePhase.Victory),

  node('light', 'base', 3, 1, ItemId.TorchItem, '빛이 있으라', '횃불이나 조명 켜 두기', flag('light-built')),
  node('night', 'light', 4, 1, ItemId.ElectricLampItem, '첫날 밤', '기지를 켜고 밤 맞기', flag('night')),
  node('ruins', 'base', 3, 2, ItemId.CrystalWood, '고대의 흔적', '유적 발견하기', flag('found:ruins')),
  node('chest', 'bench', 4, 2, ItemId.ChestItem, '창고지기', '상자 놓기', placed(TileObjectType.Chest)),
  node('wrench', 'bench', 4, 3, ItemId.StoneWrench, '수리공', '렌치 만들기', holds(ItemId.StoneWrench, ItemId.CopperWrench, ItemId.IronWrench)),
  node('iron', 'copper', 6, 1, ItemId.IronIngot, '철기 시대', '철 주괴 굽기', holds(ItemId.IronIngot)),
  node('supply', 'turret', 7, 1, ItemId.BasicAmmo, '자동 장전', '포탑 옆에 상자 붙이기', flag('turret-supply')),
  node('nest', 'turret', 7, 2, ItemId.ShockMine, '둥지 토벌', '외계 둥지 파괴하기', (s) => (s.stats.nestsDestroyed ?? 0) >= 1),
  node('power', 'wave', 8, 2, ItemId.GeneratorItem, '전기가 온다', '발전기에 연료 넣기', flag('generator-running')),
  node('switch', 'power', 9, 2, ItemId.FuseItem, '두꺼비집', '전력 스위치 조작하기', flag('switch-used')),
  node('fence', 'power', 9, 3, ItemId.BatteryItem, '감전 주의', '전기 울타리나 방전 코일 설치하기', placed(TileObjectType.ElectricFence, TileObjectType.DischargeCoil)),
  node('relay', 'power', 9, 4, ItemId.RelayItem, '전선 너머', '중계기를 코어에 연결하기', flag('relay-linked')),
  node('geo', 'relay', 10, 4, ItemId.GeothermalGeneratorItem, '땅의 열기', '지열 발전기 설치하기', (s) => s.geothermalGenerators.size > 0),
  node('assembler', 'core2', 9, 1, ItemId.AssemblerItem, '자동화', '조립기 놓기', (s) => s.assemblers.size > 0),
  node('research', 'assembler', 10, 1, ItemId.ResearchStationItem, '연구원', '기술 하나 연구하기', (s) => s.unlockedTechs.size > 0 || (s.nights?.tech?.done.length ?? 0) > 0),
  node('module', 'research', 11, 1, ItemId.BarrierModuleItem, '코어 개조', '코어 모듈 장착하기', (s) => (s.coreState?.modules.length ?? 0) > 0),
];

/** 한 줄로 이어지는 과제 묶음: [id, 아이콘, 이름, 설명, 조건]. 앞의 것이 부모다. */
type Step = readonly [string, ItemId, string, string, Advancement['done']];

const tab = (name: string, ...chains: Step[][]): Advancement[] => chains.flatMap((chain, row) =>
  chain.map(([id, icon, title, desc, done], col) => ({
    id, tab: name, parent: col ? chain[col - 1]![0] : null, col, row, icon, name: title, desc, done,
  })));

const get = (id: ItemId, name: string, desc: string): Step => [`get${id}`, id, name, desc, holds(id)];
const build = (type: TileObjectType, icon: ItemId, name: string, desc: string): Step => [`build${type}`, icon, name, desc, placed(type)];

/** 숫자를 채워 가는 과제. */
const count = (id: string, icon: ItemId, value: (sim: GameSimulation) => number, goals: readonly (readonly [number, string])[], what: (n: number) => string): Step[] =>
  goals.map(([n, name]): Step => [`${id}${n}`, icon, name, what(n), (sim) => value(sim) >= n]);

const tech = (id: Parameters<GameSimulation['unlockedTechs']['has']>[0], icon: ItemId, name: string, desc: string): Step =>
  [`tech-${id}`, icon, name, desc, (s) => s.unlockedTechs.has(id)];
const module = (id: 'scanner' | 'barrier' | 'repair_drone', icon: ItemId, name: string, desc: string): Step =>
  [`module-${id}`, icon, name, desc, (s) => !!s.coreState?.modules.includes(id)];
const found = (kind: string, icon: ItemId, name: string, desc: string): Step => [`found-${kind}`, icon, name, desc, flag(`found:${kind}`)];

const ALL_ADVANCEMENTS: readonly Advancement[] = [
  ...STORY,
  ...tab('수집',
    [get(ItemId.Wood, '나무꾼', '목재 얻기'), get(ItemId.GlowWood, '빛나는 장작', '발광 목재 얻기'), get(ItemId.CrystalWood, '수정 나무', '수정 목재 얻기')],
    [get(ItemId.Stone, '돌 줍기', '돌 얻기'), get(ItemId.CopperOre, '붉은 광맥', '붉은 크리스탈 캐기'), get(ItemId.IronOre, '검은 광맥', '철광석 캐기'),
      get(ItemId.RareOre, '은빛 광맥', '티타늄 광석 캐기'), get(ItemId.RareIngot, '티타늄 주괴', '티타늄 주괴 굽기')],
    [get(ItemId.Fiber, '풀 뜯기', '섬유 얻기'), get(ItemId.NestCrystal, '둥지의 심장', '괴수 핵 얻기'), get(ItemId.MechanicalPart, '톱니바퀴', '기계 부품 얻기')],
    [get(ItemId.StonePickaxe, '돌 곡괭이', '돌 곡괭이 만들기'), get(ItemId.IronPickaxe, '철 곡괭이', '철 곡괭이 만들기')],
    [get(ItemId.StoneAxe, '돌 도끼', '돌 도끼 만들기'), get(ItemId.IronAxe, '철 도끼', '철 도끼 만들기')],
    [get(ItemId.StoneShovel, '돌 삽', '돌 삽 만들기'), get(ItemId.IronShovel, '철 삽', '철 삽 만들기')],
    [get(ItemId.StoneWrench, '돌 렌치', '돌 렌치 만들기'), get(ItemId.IronWrench, '철 렌치', '철 렌치 만들기')],
    [get(ItemId.OxygenTank, '숨 쉴 준비', '산소 탱크 만들기'), get(ItemId.FuseItem, '안전제일', '퓨즈 만들기')],
  ),
  ...tab('건설',
    [build(TileObjectType.WoodWall, ItemId.WoodWallItem, '울타리', '목재 벽 놓기'), build(TileObjectType.StoneWallBuilt, ItemId.StoneWallItem, '돌담', '돌 벽 놓기'),
      build(TileObjectType.ReinforcedWall, ItemId.ReinforcedWallItem, '철옹성', '강화 벽 놓기')],
    [build(TileObjectType.Gate, ItemId.GateItem, '우리 집 대문', '문 놓기'), build(TileObjectType.SpikeTrap, ItemId.SpikeTrapItem, '따끔', '가시 함정 놓기'),
      build(TileObjectType.StickyBog, ItemId.StickyBogItem, '질척질척', '끈끈이 늪 놓기'), build(TileObjectType.RepairTower, ItemId.RepairTowerItem, '알아서 고침', '수리 탑 놓기'),
      build(TileObjectType.WatchTower, ItemId.WatchTowerItem, '망보기', '감시탑 놓기')],
    [get(ItemId.MortarItem, '쾅', '박격포 만들기'), get(ItemId.LaserItem, '지지직', '레이저 포탑 만들기'), get(ItemId.ShieldTowerItem, '철벽', '보호막 발생기 만들기')],
    [get(ItemId.Backpack, '짐꾼', '원정 배낭 만들기'), get(ItemId.Detector, '삐삐', '탐지기 만들기'), get(ItemId.SignalBeacon, '집으로', '귀환 신호기 만들기'), get(ItemId.RocketBoots, '슈웅', '제트 부츠 만들기')],
    [get(ItemId.AdvancedBenchItem, '한 단계 위', '고급 제작대 만들기'), get(ItemId.EliteBenchItem, '마지막 작업대', '첨단 제작대 만들기'),
      ['alloy-plate', ItemId.AlloyPlate, '합금판', '조립기로 합금판 만들기', (s) => (s.stock.get(ItemId.AlloyPlate) ?? 0) > 0]],
    [build(TileObjectType.Torch, ItemId.TorchItem, '횃불', '횃불 놓기'), build(TileObjectType.ElectricLamp, ItemId.ElectricLampItem, '전등', '전기 조명 놓기'),
      ...count('lamps', ItemId.ElectricLampItem, (s) => s.electricLamps.size, [[5, '불야성']], (n) => `전기 조명 ${n}개 켜 두기`)],
    [build(TileObjectType.Generator, ItemId.GeneratorItem, '발전소', '발전기 놓기'), build(TileObjectType.Battery, ItemId.BatteryItem, '저축', '배터리 놓기'),
      build(TileObjectType.SolarPanel, ItemId.SolarPanelItem, '햇빛', '태양광 패널 놓기'),
      ...count('solar', ItemId.SolarPanelItem, (s) => s.solarPanels.size, [[4, '태양 농장']], (n) => `태양광 패널 ${n}개 놓기`)],
    [build(TileObjectType.Relay, ItemId.RelayItem, '전봇대', '연결기 놓기'), build(TileObjectType.PowerSwitch, ItemId.FuseItem, '스위치', '전력 스위치 놓기'),
      build(TileObjectType.OxygenGenerator, ItemId.OxygenGeneratorItem, '맑은 공기', '산소 발생기 놓기')],
    [build(TileObjectType.ResearchStation, ItemId.ResearchStationItem, '연구실', '연구소 짓기'),
      ...count('assemblers', ItemId.AssemblerItem, (s) => s.assemblers.size, [[3, '공장장']], (n) => `조립기 ${n}대 놓기`),
      ...count('furnaces', ItemId.FurnaceItem, (s) => s.furnaces.size, [[3, '제철소']], (n) => `용광로 ${n}개 놓기`)],
    count('chests', ItemId.ChestItem, (s) => s.chests.size, [[5, '정리 정돈'], [10, '대창고']], (n) => `상자 ${n}개 쓰기`),
    count('built', ItemId.WorkbenchItem, (s) => s.stats.structuresBuilt,
      [[10, '뚝딱뚝딱'], [30, '건축가'], [60, '마을'], [100, '도시 계획'], [200, '거대 기지'], [300, '행성 개조']], (n) => `구조물 ${n}개 짓기`),
  ),
  ...tab('전투',
    [get(ItemId.WoodSpear, '창잡이', '목재/돌 창 만들기'), get(ItemId.IronSword, '전투검', '제작소에서 전투검 만들기'), get(ItemId.GreatSword, '핵 대검', '핵 대검 만들기')],
    [get(ItemId.BasicAmmo, '탄약 제조', '기본 탄약 만들기'), get(ItemId.BoltRifle, '저격수', '볼트 소총 만들기'), get(ItemId.ShotgunAmmo, '산탄 장전', '산탄 탄약 만들기'), get(ItemId.Shotgun, '산탄총', '산탄총 만들기')],
    [get(ItemId.FragGrenade, '펑!', '파편 수류탄 만들기'), get(ItemId.ShockMine, '지뢰밭', '충격 지뢰 만들기')],
    [build(TileObjectType.VibrationSensor, ItemId.VibrationSensorItem, '발밑 감시', '진동 센서 놓기'), build(TileObjectType.DecoyBeacon, ItemId.DecoyBeaconItem, '속임수', '미끼 설비 놓기'),
      build(TileObjectType.ElectricFence, ItemId.BatteryItem, '찌릿', '전기 울타리 놓기'), build(TileObjectType.DischargeCoil, ItemId.FuseItem, '번개 탑', '방전 코일 놓기')],
    count('turrets', ItemId.TurretItem, (s) => s.turrets.size, [[3, '삼각 편대'], [6, '요새'], [10, '화망']], (n) => `포탑 ${n}개 세우기`),
    count('kills', ItemId.IronSword, (s) => s.stats.enemiesKilled,
      [[1, '첫 사냥'], [10, '사냥꾼'], [50, '해충 구제'], [100, '백전노장'], [250, '학살자'], [500, '행성의 천적']], (n) => `적 ${n}마리 처치하기`),
    count('waves', ItemId.StoneWallItem, (s) => s.stats.wavesCleared,
      [[3, '세 번의 밤'], [5, '버티기'], [7, '강철 의지'], [10, '난공불락'], [15, '전설'], [20, '불멸']], (n) => `습격 ${n}번 막아 내기`),
    count('nests', ItemId.ShockMine, (s) => s.stats.nestsDestroyed ?? 0, [[3, '소탕전'], [5, '멸종 위기']], (n) => `둥지 ${n}곳 파괴하기`),
  ),
  ...tab('탐사·생존',
    [['dash', ItemId.OxygenTank, '데굴데굴', 'Shift로 구르기', flag('dash')], found('ore', ItemId.IronOre, '철의 땅', '고밀도 철 광맥 발견하기'),
      found('grove', ItemId.GlowWood, '빛의 숲', '발광수 군락 발견하기'), found('vent', ItemId.GeothermalGeneratorItem, '끓는 땅', '지열 간헐천 발견하기')],
    count('relics', ItemId.StormSpear, (s) => RELICS.filter((r) => s.guideFlags.has(relicFoundFlag(r.id))).length,
      [[1, '이거 봐!'], [4, '수집가'], [RELICS.length, '전설의 개척단']], (n) => `전설 장비 ${n}개 찾기`),
    count('day', ItemId.TorchItem, (s) => s.day, [[2, '이틀째'], [3, '적응'], [5, '개척자'], [7, '일주일'], [10, '원주민'], [20, '행성 시민']], (n) => `${n}일째 맞기`),
    count('minutes', ItemId.BatteryItem, (s) => s.stats.survivedSeconds / 60, [[30, '30분'], [60, '한 시간'], [180, '장기 체류']], (n) => `기지를 켠 뒤 ${n}분 버티기`),
    count('team', ItemId.CoreKit, (s) => s.getConnectedPlayers().length, [[2, '동료'], [4, '한 팀']], (n) => `${n}명이 함께 접속하기`),
  ),
  ...tab('연구·엔딩',
    [tech('industrial_tools', ItemId.IronWrench, '산업 혁명', '산업 공구·전력 조명 연구'), tech('fortified_defense', ItemId.ReinforcedWallItem, '방벽 공학', '강화 방벽·대응 센서 연구'),
      tech('heavy_ballistics', ItemId.Shotgun, '중화기', '중화기·함정 공학 연구')],
    [get(ItemId.ScannerModuleItem, '스캐너 제작', '스캐너 모듈 만들기'), module('scanner', ItemId.ScannerModuleItem, '천리안', '코어에 스캐너 장착')],
    [get(ItemId.BarrierModuleItem, '방벽 제작', '방벽 모듈 만들기'), module('barrier', ItemId.BarrierModuleItem, '보호막', '코어에 방벽 장착')],
    [get(ItemId.RepairDroneModuleItem, '드론 제작', '수리 드론 모듈 만들기'), module('repair_drone', ItemId.RepairDroneModuleItem, '작은 일꾼', '코어에 수리 드론 장착')],
    ROCKET_STAGE_SPECS.map((_, i): Step => [`stage${i + 1}`, ItemId.RocketPadItem, `로켓 ${i + 1}단계`, `로켓 조립 ${i + 1}단계 끝내기`,
      (s) => (s.rocketState?.stage ?? 0) >= i + 1]),
    [['hard', ItemId.RareIngot, '험난한 귀환', '어려움 난이도로 탈출하기', (s) => s.phase === GamePhase.Victory && s.difficulty === 'hard'],
      ['hardcore', ItemId.NestCrystal, '목숨은 하나', '하드코어로 탈출하기', (s) => s.phase === GamePhase.Victory && s.hardcore]],
  ),
];

/** 끈 규칙으로는 이룰 수 없는 과제는 빼고, 그 아래 과제는 위로 잇는다. */
const PARKED = new Set([
  '전기가 온다', '두꺼비집', '전선 너머', '땅의 열기', '발전소', '저축', '햇빛', '태양 농장', '스위치', '안전제일',
  '맑은 공기', '숨 쉴 준비', '자동 장전',
  // 작업대·로켓·모듈이 없다.
  '작업 시작', '발사대', '귀환', '코어 개조',
  // 건물 목록에 없는 설비
  '전등', '불야성', '감전 주의', '찌릿', '번개 탑', '발밑 감시', '속임수', '산업 혁명', '방벽 공학', '중화기',
  '스캐너 제작', '천리안', '방벽 제작', '보호막', '드론 제작', '작은 일꾼', '험난한 귀환', '목숨은 하나',
  ...ROCKET_STAGE_SPECS.map((_, i) => `로켓 ${i + 1}단계`),
]);
const parentOf = (id: string | null): string | null => {
  const parent = ALL_ADVANCEMENTS.find((a) => a.id === id);
  return parent && PARKED.has(parent.name) ? parentOf(parent.parent) : id;
};
export const ADVANCEMENTS: readonly Advancement[] = ALL_ADVANCEMENTS.filter((a) => !PARKED.has(a.name))
  .map((a) => ({ ...a, parent: parentOf(a.parent) }));

export const advancementFlag = (id: string): string => `adv:${id}`;

export function evaluateAdvancements(sim: GameSimulation): void {
  for (const a of ADVANCEMENTS) {
    const key = advancementFlag(a.id);
    if (!sim.guideFlags.has(key) && a.done(sim)) sim.guideFlags.add(key);
  }
}
