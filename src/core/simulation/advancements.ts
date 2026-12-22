import { ItemId } from '../items/itemTypes';
import { TileObjectType } from '../world/types';
import { GamePhase, type GameSimulation } from './gameSimulation';

/** 월드 도전과제. 팀이 함께 달성하며 저장·동기화되는 guideFlags에 `adv:<id>`로 남는다. */
export interface Advancement {
  readonly id: string;
  readonly parent: string | null;
  readonly name: string;
  readonly desc: string;
  readonly icon: ItemId;
  /** 나무 그림에서의 자리. 0번 줄이 엔딩까지 가는 큰 줄기다. */
  readonly col: number;
  readonly row: number;
  readonly done: (sim: GameSimulation) => boolean;
}

const flag = (name: string) => (sim: GameSimulation): boolean => sim.guideFlags.has(name);
const placed = (...types: TileObjectType[]) => (sim: GameSimulation): boolean => types.some((t) => sim.guideFlags.has(`placed:${t}`));

/** 누구든 가방·상자·용광로에 한 번이라도 가지고 있으면 달성이다. */
const holds = (...ids: ItemId[]) => (sim: GameSimulation): boolean => ids.some((id) =>
  [...sim.players.values()].some((p) => p.inventory.countOf(id) > 0) ||
  [...sim.chests.values()].some((c) => c.countOf(id) > 0) ||
  [...sim.furnaces.values()].some((f) => f.outputIngot === id && f.outputCount > 0));

const node = (id: string, parent: string | null, col: number, row: number, icon: ItemId, name: string, desc: string,
  done: Advancement['done']): Advancement => ({ id, parent, col, row, icon, name, desc, done });

export const ADVANCEMENTS: readonly Advancement[] = [
  node('start', null, 0, 0, ItemId.OxygenTank, '불시착', '낯선 행성에서 눈뜨기', () => true),
  node('cargo', 'start', 1, 0, ItemId.Wood, '화물 회수', '화물 상자를 열거나 자원 캐기', flag('gather')),
  node('base', 'cargo', 2, 0, ItemId.CoreKit, '새 보금자리', '기지 코어 가동하기', (s) => !!s.coreCoord),
  node('bench', 'base', 3, 0, ItemId.WorkbenchItem, '작업 시작', '작업대 놓기', flag('built:workbench')),
  node('furnace', 'bench', 4, 0, ItemId.FurnaceItem, '불 지피기', '용광로 놓기', flag('built:furnace')),
  node('copper', 'furnace', 5, 0, ItemId.CopperIngot, '첫 주괴', '구리 주괴 굽기', holds(ItemId.CopperIngot)),
  node('turret', 'copper', 6, 0, ItemId.TurretItem, '첫 방어선', '포탑 세우기', (s) => s.turrets.size > 0),
  node('wave', 'turret', 7, 0, ItemId.WoodSpear, '버텨 냈다', '습격 한 번 막아 내기', (s) => s.stats.wavesCleared >= 1),
  node('core2', 'wave', 8, 0, ItemId.NestCrystal, '한 단계 위로', '코어 Lv2 올리기', (s) => (s.coreState?.level ?? 1) >= 2),
  node('core3', 'core2', 9, 0, ItemId.RareIngot, '최고 출력', '코어 Lv3 올리기', (s) => (s.coreState?.level ?? 1) >= 3),
  node('rocket', 'core3', 10, 0, ItemId.RocketPadItem, '발사대', '로켓 발사대 세우기', (s) => !!s.rocketState),
  node('escape', 'rocket', 11, 0, ItemId.MechanicalPart, '귀환', '로켓을 쏘아 행성 탈출하기 (엔딩)', (s) => s.phase === GamePhase.Victory),

  node('light', 'base', 3, 1, ItemId.TorchItem, '빛이 있으라', '횃불이나 조명 켜 두기', flag('light-built')),
  node('night', 'light', 4, 1, ItemId.ElectricLampItem, '첫날 밤', '기지를 켜고 밤 맞기', flag('night')),
  node('ruins', 'base', 3, 2, ItemId.CrystalWood, '고대의 흔적', '유적 발견하기', flag('found:ruins')),
  node('chest', 'bench', 4, 2, ItemId.ChestItem, '창고지기', '보급 상자 놓기', placed(TileObjectType.Chest)),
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
  node('research', 'assembler', 10, 1, ItemId.ResearchStationItem, '연구원', '기술 하나 연구하기', (s) => s.unlockedTechs.size > 0),
  node('module', 'research', 11, 1, ItemId.BarrierModuleItem, '코어 개조', '코어 모듈 장착하기', (s) => (s.coreState?.modules.length ?? 0) > 0),
];

export const advancementFlag = (id: string): string => `adv:${id}`;

export function evaluateAdvancements(sim: GameSimulation): void {
  for (const a of ADVANCEMENTS) {
    const key = advancementFlag(a.id);
    if (!sim.guideFlags.has(key) && a.done(sim)) sim.guideFlags.add(key);
  }
}
