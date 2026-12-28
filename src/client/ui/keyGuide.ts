import { SKILLS, type SkillId } from '../../core/simulation/skills';
import { ItemCategory, ToolKind } from '../../core/items/itemTypes';
import { TileObjectType } from '../../core/world/types';

export interface KeyHint { readonly key: string; readonly action: string }

export interface KeyGuideState {
  readonly panel: 'chest' | 'other' | null;
  readonly downed: boolean;
  readonly respawning?: boolean;
  /** 손이 닿는 곳에 쓰러진 팀원이 있는지. */
  readonly canRevive: boolean;
  /** 조준한 칸 중 손이 닿는 것만. 없으면 None. */
  readonly target: TileObjectType;
  readonly mineable: boolean;
  /** 조준한 것이 렌치로 회수할 수 있는 설비인지. */
  readonly removable?: boolean;
  readonly category: ItemCategory;
  readonly tool: ToolKind;
  readonly placeable: boolean;
  /** 함선을 아직 기지로 바꾸지 않았는지. */
  readonly shipIdle: boolean;
  /** 배운 전투 기술. */
  readonly skills?: readonly SkillId[];
  /** 길들인 동물에 타거나 내릴 수 있을 때. */
  readonly ride?: string;
}

const OPEN = [TileObjectType.Chest, TileObjectType.RestoredWreck, TileObjectType.CargoCrate];
const USE = [TileObjectType.Workbench, TileObjectType.Furnace, TileObjectType.Core, TileObjectType.Assembler,
  TileObjectType.ResearchStation, TileObjectType.RocketPad, TileObjectType.Turret, TileObjectType.Generator,
  TileObjectType.PowerSwitch, TileObjectType.Planter, TileObjectType.MushroomBed, TileObjectType.BigGarden,
  TileObjectType.GrowTray, TileObjectType.CookTable, TileObjectType.HeartyPot, TileObjectType.AutoMiner, TileObjectType.Gatherer, TileObjectType.ElevatorBroken, TileObjectType.DeepShaft, TileObjectType.Elevator];
const SURVEY = [TileObjectType.ShipWreck, TileObjectType.SurveyedWreck, TileObjectType.AncientTerminal, TileObjectType.SurveyedTerminal];

/** 지금 누르면 뭔가 되는 키만 위에서부터 보여 준다. */
export function keyGuide(s: KeyGuideState): KeyHint[] {
  const hint = (key: string, action: string): KeyHint => ({ key, action });
  if (s.panel === 'chest') {
    return [hint('클릭', '집기·놓기'), hint('우클릭', '반 집기·1개 놓기'), hint('Shift+클릭', '바로 옮기기'), hint('E', '닫기')];
  }
  if (s.panel) return [hint('E', '닫기')];
  if (s.downed) return [];
  if (s.respawning) return [];
  const hints: KeyHint[] = [];
  // 렌치를 들면 우클릭은 사용이 아니라 회수다. 코어만 예외로 콘솔이 열린다.
  const wrench = s.tool === ToolKind.Wrench && s.removable;
  if (s.canRevive) hints.push(hint('우클릭 꾹', '팀원 구조'));
  if (s.shipIdle && (s.target === TileObjectType.WreckHull || s.target === TileObjectType.ShipWreck || s.target === TileObjectType.SurveyedWreck)) {
    hints.push(hint('우클릭', '기지 자리 고르기'));
  } else if (wrench) hints.push(hint('우클릭', '회수'));
  else if (OPEN.includes(s.target)) hints.push(hint('우클릭', '상자 열기'));
  else if (USE.includes(s.target)) hints.push(hint('우클릭', '사용'));
  else if (SURVEY.includes(s.target)) hints.push(hint('우클릭', '조사'));
  else if (s.mineable) hints.push(hint('클릭', '채집'));
  if (s.category === ItemCategory.Weapon) hints.push(hint('좌클릭', '공격'), ...(s.skills ?? []).map((id) => hint(SKILLS[id].key, SKILLS[id].name)));
  else if (s.category === ItemCategory.Food) hints.push(hint('좌클릭', '먹기'));
  else if (s.tool === ToolKind.Wrench) hints.push(hint('좌클릭', '수리'));
  else if (s.placeable) hints.push(hint('좌클릭', '설치'));
  else if (!s.mineable) hints.push(hint('좌클릭', '적 때리기'));
  if (s.ride) hints.push(hint('J', s.ride));
  hints.push(hint('WASD', '이동'), hint('Shift', '구르기'), hint('Q', '작업·전투 전환'), hint('C', '제작'),
    hint('E', '가방'), hint('M', '지도'), hint('L', '도전과제'), hint('B', '안내서'));
  return hints;
}
