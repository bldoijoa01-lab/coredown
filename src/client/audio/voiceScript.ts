import type { ItemId } from '../../core';
import { cabinLines } from '../ui/cabinTalk';
import { buildBoarding, buildCabinFall, buildIntroTimeline } from '../ui/introCutscene';
import { lessonTask, DODAM_WORDS, LOST_WORDS, NIGHT_WORDS, partyTask, SPEARS } from '../ui/starterTask';
import { STORY } from '../ui/story';
import { castOf, spoken, voiceId, type Cast } from './narrator';

/** 배역마다의 성우(일레븐랩스의 목소리 이름)와 평소 말투. 녹음할 때만 쓴다. */
export const ACTORS: Record<Cast, { readonly voice: string; readonly mood: string }> = {
  story: { voice: 'George', mood: '[somber, quiet]' }, dodam: { voice: 'Jessica', mood: '[warm, casual]' }, lost: { voice: 'Callum', mood: '[terrified, whispering]' }, ai: { voice: 'River', mood: '[flat]' },
  narae: { voice: 'Laura', mood: '[confident]' }, harin: { voice: 'Bella', mood: '[friendly]' }, maru: { voice: 'Liam', mood: '[nervous, trembling]' },
  bori: { voice: 'Alice', mood: '[kind]' }, kang: { voice: 'Adam', mood: '[firm]' }, duri: { voice: 'Bill', mood: '[gruff, tired]' }, anchor: { voice: 'Daniel', mood: '[news anchor, serious]' },
};

/** 평소와 다르게 연기할 말. 앞부분이 맞으면 이 말투로 읽는다. */
const ACTING: readonly (readonly [start: string, mood: string])[] = [
  ['잠깐, 지상에서', '[alarmed]'], ['첫 개척단도', '[shouting, panicked]'], ['안 돼', '[shouting, panicked]'], ['조종간이', '[shouting, urgent]'], ['내 손', '[shouting, desperate]'],
  ['들려?', '[desperate, close to tears]'], ['그리고, 아무', '[whispers]'], ['살아 있구나', '[relieved, breathless]'], ['쉿', '[whispers, tense]'], ['놈들이', '[urgent]'],
  ['그날의 뉴스', '[nostalgic, quiet]'], ['모두가 손을', '[nostalgic, warm]'], ['개척단과의 교신', '[news anchor, grave]'], ['실종 백', '[news anchor, solemn, hopeful]'], ['구조대는', '[news anchor, warm, moved]'], ['그 배에', '[quiet, resolute]'], ['어, 벌써', '[surprised, cheerful]'], ['잠깐, 들려', '[whispers, uneasy]'], ['저기, 어둠', '[whispers, frightened]'], ['눈이 다', '[whispers, frightened]'], ['물러간', '[whispers, tense]'], ['벌레가', '[soft, relieved]'],
  ['박자가', '[crying, relieved]'], ['두드리지', '[terrified]'], ['세고 있어', '[whispers]'], ['문을 열었', '[scared]'], ['밖에서', '[whispers]'], ['진짜 왔네', '[relieved]'],
  ['아침이야', '[relieved, laughing softly]'], ['어? 잠깐만', '[confused, uneasy]'], ['여긴, 나', '[whispers, frightened]'], ['두드리고', '[whispers, terrified]'], ['그날부터', '[somber, quiet]'], ['돌아오면 말이야', '[sad, quiet]'], ['야!', '[shouting, annoyed]'], ['빛이 켜졌다', '[hopeful, quiet]'], ['창 좋네', '[cheerful]'],
];

export interface VoiceLine { readonly id: string; readonly who: Cast; readonly text: string; readonly direction: string }

/** 소리 내어 읽는 모든 말. 녹음 도구와 테스트가 쓴다. */
export function voiceLines(): VoiceLine[] {
  const all: { who: Cast; text: string }[] = Object.values(STORY).map((text) => ({ who: 'story', text }));
  for (const b of [...buildBoarding(), ...buildCabinFall(), ...buildIntroTimeline()]) all.push({ who: castOf(b.who ?? '함선 AI'), text: b.line });
  all.push(...cabinLines());
  for (const step of ['job', 'talk', 'spear', 'foe'] as const) for (let mask = 0; mask < 128; mask++) {
    const on = (bit: number): boolean => !!(mask & (1 << bit));
    const count = (id: ItemId): number => (on(5) ? 9 : on(6) && SPEARS.includes(id) ? 1 : 0);
    const task = lessonTask({ step, progress: on(0) ? 1 : 0, moved: on(1), crates: on(2) ? 1 : 0, night: on(3), training: on(4), base: on(0), count });
    for (const text of [task.how, task.quick]) if (text) all.push({ who: 'dodam', text });
  }
  all.push({ who: 'dodam', text: partyTask(1, 2).how });
  for (const [, text] of Object.values(DODAM_WORDS)) all.push({ who: 'dodam', text });
  for (const text of LOST_WORDS) all.push({ who: 'dodam', text });
  for (const words of Object.values(NIGHT_WORDS)) all.push({ who: 'dodam', text: words[1] });
  const lines = new Map<string, VoiceLine>();
  for (const { who, text } of all) {
    const words = spoken(text), id = voiceId(who, text);
    if (words) lines.set(id, { id, who, text: words, direction: ACTING.find(([start]) => words.startsWith(start))?.[1] ?? ACTORS[who].mood });
  }
  return [...lines.values()];
}
