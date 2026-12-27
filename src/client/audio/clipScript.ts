/**
 * 일레븐랩스로 만드는 효과음의 주문서. 만들 때(`scripts/make-sounds.mjs`)와 테스트만 읽고 게임에는 담기지 않는다.
 * `n`은 같은 소리의 가짓수, `sec`은 받아 올 길이, `keep`은 담을 때 자를 길이(초)다. `loop`는 끝없이 이어 튼다.
 */
export interface ClipOrder { readonly say: string; readonly sec: number; readonly n?: number; readonly keep?: number; readonly loop?: boolean; readonly quality?: number }

const DRY = 'one single hit, dry, close up, no music, no voice';
export const CLIP_ORDERS = {
  // 걷기
  'step-grass': { say: 'One single soft footstep on forest grass and dry leaves, dry, close up, no music', sec: 0.5, n: 4, keep: 0.35 },
  'step-dirt': { say: 'One single leather boot footstep on packed dirt, dry, close up, no music', sec: 0.5, n: 3, keep: 0.35 },
  'step-stone': { say: 'One single leather boot footstep on hard stone floor, dry, close up, no music', sec: 0.5, n: 3, keep: 0.3 },
  'step-water': { say: 'One single footstep splashing in shallow stream water, close up, no music', sec: 0.6, n: 3, keep: 0.5 },
  // 싸움
  'swing': { say: 'Fast spear thrust whoosh through the air, one single swing, no impact, no music', sec: 0.5, n: 3, keep: 0.4 },
  'swing-heavy': { say: 'Heavy two-handed greatsword swing, one deep whoosh through the air, no impact, no music', sec: 0.7, n: 2, keep: 0.6 },
  'bow': { say: 'Wooden bow string release twang and arrow whoosh, one single shot, close up, no music', sec: 0.7, n: 2, keep: 0.55 },
  'hit': { say: `Blade stabbing into thick creature flesh, wet meaty impact, ${DRY}`, sec: 0.5, n: 4, keep: 0.35 },
  'thud': { say: `Heavy blunt body impact, deep punchy thump, ${DRY}`, sec: 0.6, n: 2, keep: 0.45 },
  'clang': { say: `Sword blade bouncing off thick metal armor plate, sharp clang, ${DRY}`, sec: 0.8, n: 2, keep: 0.7 },
  'kill': { say: 'Alien insect monster dying, short screech with crunching shell and wet squelch, no music', sec: 1.1, n: 4, keep: 1 },
  'hurt': { say: `Claws tearing cloth and leather armor with a heavy body punch, ${DRY}`, sec: 0.6, n: 2, keep: 0.45 },
  'dash': { say: 'Quick dodge roll on dirt ground, cloth rustle whoosh and landing, no voice, no music', sec: 0.7, n: 2, keep: 0.55 },
  'explosion': { say: 'Powerful cannon shell explosion on dirt ground, deep boom with falling debris, no music', sec: 2.2, n: 2, keep: 2 },
  'turret-arrow': { say: 'Mechanical wooden ballista firing a bolt, snap and thunk, one single shot, no music', sec: 0.6, n: 2, keep: 0.45 },
  'turret-cannon': { say: 'Old iron cannon firing one single shot, deep punchy boom, medium distance, no music', sec: 1.2, n: 2, keep: 1.1 },
  'turret-mortar': { say: 'Mortar tube launch, one single hollow thump, no explosion, no music', sec: 0.9, keep: 0.7 },
  'turret-sniper': { say: 'High powered sniper rifle, one single shot with crack and short echo, no music', sec: 1.2, keep: 1.1 },
  'turret-flame': { say: 'Flamethrower short burst of roaring fire, no music', sec: 0.8, keep: 0.6 },
  'turret-steam': { say: 'High pressure steam blast release, short hiss burst, no music', sec: 0.8, keep: 0.7 },
  // 괴물
  'roar': { say: 'Gigantic alien beast roar, deep guttural and terrifying, echoing across a valley, no music', sec: 3.2, n: 2, keep: 3 },
  'charge': { say: 'Sudden terrifying monster shriek attack scream, close, no music', sec: 1.4, keep: 1.3 },
  'call': { say: 'Creepy alien creature clicking and croaking in the dark, throaty rattle that rises at the end, distant, no music', sec: 1.6, n: 3, keep: 1.4 },
  'snarl': { say: 'Alien insect monster short aggressive hiss and snarl, close, no music', sec: 0.9, n: 4, keep: 0.8 },
  'growl': { say: 'Large wolf like predator low threatening growl, close, no music', sec: 1.3, n: 2, keep: 1.2 },
  'rustle': { say: 'Something moving through dense bushes, short leaves rustle, close, no music', sec: 0.8, n: 2, keep: 0.7 },
  'siren': { say: 'Viking war horn, one long low raw blast from a real animal horn, outdoors, field recording', sec: 4, keep: 3.8 },
  // 캐기와 부수기
  'mine-wood': { say: `Axe chopping into a tree trunk, ${DRY}`, sec: 0.5, n: 4, keep: 0.4 },
  'mine-stone': { say: `Iron pickaxe striking solid rock, chips of stone, ${DRY}`, sec: 0.5, n: 4, keep: 0.4 },
  'mine-ore': { say: `Pickaxe striking metallic ore vein, bright metallic ping with stone crack, ${DRY}`, sec: 0.6, n: 3, keep: 0.5 },
  'mine-leaf': { say: 'Hand pulling and tearing a tuft of tall grass, one short pull, dry, close up, no music', sec: 0.5, n: 3, keep: 0.4 },
  'mine-glass': { say: `Pickaxe tapping a large crystal, clear glassy chime crack, ${DRY}`, sec: 0.7, n: 2, keep: 0.6 },
  'mine-metal': { say: `Hammer hitting a hollow metal machine panel, ${DRY}`, sec: 0.6, n: 2, keep: 0.5 },
  'break-wood': { say: 'Thick wooden log snapping and splintering apart right away, loud crack followed by falling branches, no music', sec: 1.4, n: 2, keep: 1.3 },
  'break-stone': { say: 'Boulder breaking apart, rocks crumbling and tumbling down, short, no music', sec: 1.3, n: 2, keep: 1.2 },
  'break-glass': { say: 'Large crystal shattering into pieces, short, no music', sec: 1.1, keep: 1 },
  'break-metal': { say: 'Metal machine collapsing into scrap, short clattering crash, no music', sec: 1.3, keep: 1.2 },
  // 물건과 짓기
  'open': { say: 'Wooden crate lid creaking open, short, close up, no music', sec: 0.7, keep: 0.6 },
  'shut': { say: 'Wooden crate lid closing with a soft thunk, short, close up, no music', sec: 0.6, keep: 0.45 },
  'hammer': { say: `Blacksmith hammer striking hot iron on an anvil, ${DRY}`, sec: 0.6, n: 3, keep: 0.5 },
  'place': { say: `Heavy wooden building part set down firmly on dirt ground, ${DRY}`, sec: 0.6, n: 2, keep: 0.45 },
  'walk': { say: 'One person walking away through forest undergrowth, footsteps gradually fading, no voice, no music', sec: 4, keep: 3.9 },
  // 구조선
  'door': { say: 'Spaceship automatic door sliding open, pneumatic hiss and soft clunk, no music', sec: 0.9, keep: 0.8 },
  'groan': { say: 'Spaceship metal hull creaking and groaning under stress, short, no music', sec: 1.6, keep: 1.5 },
  'sip': { say: 'Pouring hot tea into a metal cup, then one sip, short, no music', sec: 1.6, keep: 1.5 },
  'rummage': { say: 'Rummaging through a bag of equipment, short, close up, no voice, no music', sec: 1.1, keep: 1 },
  // 장면
  'rocket': { say: 'Huge space rocket launch, ignition blast then sustained crackling thunderous roar slowly rising away, heard from a launch site, no music, no voice', sec: 9, keep: 8.8 },
  'cheer': { say: 'Large outdoor crowd cheering and applauding with excitement at a launch event, distant, no music', sec: 6, keep: 5.8 },
  'alarm': { say: 'Airplane cockpit emergency, engine bang, loud rattling cabin, repeating warning buzzer beeps, realistic recording', sec: 5, keep: 4.9 },
  'fall': { say: 'Inside a spacecraft plunging into the atmosphere, violent shaking, rattling metal and rising roaring wind, no voice, no music', sec: 4.6, keep: 4.5 },
  'tear': { say: 'Spacecraft hull ripped open in slow motion, massive deep explosion, long stretched metal tearing and groaning, then howling wind rushing in, cinematic, no music, no voice', sec: 7, keep: 6.8 },
  'crash': { say: 'Spacecraft crashing into forest ground, enormous impact, crunching metal, dirt and debris raining down, no music, no voice', sec: 3.2, keep: 3.1 },
  // 둘레
  'bird': { say: 'One exotic forest bird singing a short clear melodic call, daytime jungle, no music', sec: 1.6, n: 5, keep: 1.5 },
  'owl': { say: 'One eerie night bird hooting slowly in a dark forest, distant, no music', sec: 2, n: 2, keep: 1.9 },
  'howl': { say: 'Single wolf howling far away at night, field recording, long howl', sec: 3.6, n: 2, keep: 3.5 },
  'thunder': { say: 'Distant rolling thunder rumble, no rain, no music', sec: 4, n: 2, keep: 3.9 },
  'drip': { say: 'One single water drop falling into a pool in a large echoing cave, no music', sec: 1, n: 2, keep: 0.9 },
  'rain-loop': { say: 'Steady gentle rain falling on forest leaves, seamless, no thunder, no music', sec: 9, loop: true },
  'river-loop': { say: 'Small forest stream flowing over rocks, gentle babbling water, seamless, no birds, no music', sec: 8, loop: true },
  'fire-loop': { say: 'Campfire crackling close up, wood popping, seamless, no wind, no music', sec: 9, loop: true },
  'night-loop': { say: 'Quiet dark forest at night, soft crickets and faint wind in the trees, uneasy, seamless, no music', sec: 11, loop: true },
} as const satisfies Record<string, ClipOrder>;

export type ClipName = keyof typeof CLIP_ORDERS;

/** 담겨 있어야 할 파일의 이름. */
export function clipFiles(): readonly { readonly name: ClipName; readonly file: string; readonly order: ClipOrder }[] {
  return (Object.entries(CLIP_ORDERS) as [ClipName, ClipOrder][]).flatMap(([name, order]) => Array.from({ length: order.n ?? 1 }, (_, k) => ({ name, file: `${name}.${k + 1}`, order })));
}
