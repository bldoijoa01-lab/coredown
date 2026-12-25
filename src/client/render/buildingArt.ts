import type { Texture } from 'pixi.js';
import { TileObjectType, type TileSize } from '../../core';
import { TILE_PX, addGroundShadow, addOutline, makeCanvas, px, toNearestTexture } from './pixelSprites';

/** 여러 칸을 차지하거나 높이 솟은 건물의 그림. 한 칸 건물은 pixelSprites가 그린다. */
type Draw = (r: (x: number, y: number, w: number, h: number, color: string) => void, frame: number) => void;
interface Art { readonly up: number; readonly outline: string; readonly draw: Draw }

/** 그림 아래의 그림자 여백. */
export const ART_BASE = 3;

// 좌표는 차지하는 땅의 왼쪽 위가 (0, 0)이고, 위로 솟은 부분은 음수 y다.
const cannon: Art = { up: 4, outline: '#141b26', draw: (r) => {
  r(4, 4, 24, 26, '#4a525f'); r(2, 8, 28, 20, '#4a525f');
  r(4, 2, 24, 22, '#7b8594'); r(2, 6, 28, 15, '#7b8594');
  r(5, 3, 22, 2, '#a4aebd'); r(3, 7, 2, 12, '#8f99a8');
  for (let x = 4; x < 28; x += 8) { r(x, 25, 5, 1, '#5f6977'); r(x + 3, 28, 4, 1, '#383f4a'); }
  r(8, 6, 16, 14, '#4c3a30'); r(9, 5, 14, 16, '#4c3a30');
  r(9, 7, 14, 12, '#a5633a'); r(10, 7, 12, 2, '#d98f58'); r(11, 11, 10, 6, '#6b3d24');
  for (const [x, y] of [[4, 5], [26, 5], [4, 19], [26, 19]] as const) r(x, y, 2, 2, '#ffd659');
} };

// 땅은 한 칸만 차지하고 탑만 위로 솟는다.
const sniper: Art = { up: 30, outline: '#141b26', draw: (put) => {
  const r: typeof put = (x, y, w, h, color) => put(x, y - 16, w, h, color);
  r(2, 26, 12, 5, '#3b4859'); r(1, 28, 14, 3, '#2c3644');
  for (const x of [3, 11]) r(x, -2, 2, 29, '#5c728a');
  for (let y = 2; y < 26; y += 7) { r(4, y, 8, 1, '#7d93ab'); r(5, y + 3, 6, 1, '#465a70'); }
  r(7, -2, 2, 28, '#36475a');
  r(1, -6, 14, 5, '#4c5c70'); r(1, -6, 14, 1, '#a08cc8'); r(3, -4, 10, 1, '#6f8299');
  r(5, -10, 6, 4, '#5c728a'); r(6, -10, 4, 1, '#c9a2ff');
} };

const workshop: Art = { up: 14, outline: '#21150c', draw: (r) => {
  r(3, 6, 42, 25, '#7a4d26'); for (let x = 3; x < 45; x += 6) r(x, 6, 1, 25, '#5b3719');
  r(1, -6, 46, 14, '#8c3f34'); r(3, -10, 42, 5, '#a9503f'); r(3, -10, 42, 1, '#d47a5e');
  for (let y = -6; y < 7; y += 4) r(1, y, 46, 1, '#74322a');
  r(1, 7, 46, 2, '#4a2a16');
  r(35, -13, 6, 8, '#677080'); r(35, -13, 6, 2, '#9aa4b5');
  r(6, 13, 12, 18, '#3a2414'); r(8, 15, 8, 12, '#ff8a38'); r(10, 18, 4, 8, '#ffd866');
  r(22, 12, 9, 7, '#47301e'); r(23, 13, 7, 5, '#ffe08a'); r(26, 13, 1, 5, '#47301e');
  r(20, 23, 14, 3, '#c48138'); r(20, 23, 14, 1, '#e6ab5c'); r(21, 26, 2, 5, '#573619'); r(31, 26, 2, 5, '#573619');
  r(24, 20, 6, 3, '#8fa0b3'); r(26, 19, 6, 1, '#c5d1de');
  r(37, 13, 6, 9, '#c48138'); r(38, 14, 1, 7, '#dfe8f2'); r(40, 14, 1, 7, '#dfe8f2'); r(38, 25, 6, 6, '#8f5822'); r(38, 25, 6, 1, '#f0be67');
} };

// 고급: 금속 지붕과 용접 팔. 가로 3·세로 3.
const advancedBench: Art = { up: 14, outline: '#101a26', draw: (r) => {
  r(3, 6, 42, 41, '#4f5d6e'); for (let x = 3; x < 45; x += 7) r(x, 6, 1, 41, '#3a4553');
  r(1, -6, 46, 14, '#2f6f8f'); r(3, -10, 42, 5, '#3f8db0'); r(3, -10, 42, 1, '#7fd8ff');
  for (let y = -6; y < 7; y += 4) r(1, y, 46, 1, '#245971');
  r(1, 7, 46, 2, '#232c38'); r(36, -14, 5, 9, '#8fa0b3'); r(36, -14, 5, 2, '#c5d1de');
  r(6, 26, 13, 21, '#1d2633'); r(8, 28, 9, 17, '#32a8cc'); r(10, 31, 5, 9, '#b8f4ff');
  r(8, 13, 32, 9, '#1d2633'); r(10, 15, 8, 5, '#7fd8ff'); r(20, 15, 8, 5, '#7fd8ff'); r(30, 15, 8, 5, '#ffe08a');
  r(22, 36, 21, 4, '#8fa0b3'); r(22, 36, 21, 1, '#dbe4ed'); r(24, 40, 3, 7, '#3a4553'); r(38, 40, 3, 7, '#3a4553');
  r(37, 26, 3, 10, '#ffb04a'); r(29, 26, 11, 3, '#ffb04a'); r(29, 29, 3, 4, '#c5d1de'); r(29, 34, 3, 2, '#fff7bd');
} };

// 첨단: 보랏빛 돔과 홀로그램 작업대. 가로 4·세로 3.
const eliteBench: Art = { up: 18, outline: '#171026', draw: (r) => {
  r(3, 8, 58, 39, '#4a4266'); for (let x = 3; x < 61; x += 9) r(x, 8, 1, 39, '#352f4c');
  r(6, -6, 52, 15, '#6c5a9c'); r(12, -12, 40, 7, '#8772bd'); r(20, -16, 24, 5, '#a08cc8'); r(20, -16, 24, 1, '#e3d4ff');
  r(1, 7, 62, 3, '#241f36'); r(30, -18, 4, 3, '#c9a2ff');
  for (const x of [5, 55]) { r(x, -10, 4, 18, '#8fa0b3'); r(x, -12, 4, 3, '#4be8ff'); }
  r(8, 25, 14, 22, '#1b1730'); r(10, 27, 10, 18, '#8a5cff'); r(12, 30, 6, 10, '#e3d4ff');
  r(28, 14, 28, 13, '#1b1730'); r(30, 16, 24, 9, '#3fd9e8'); r(33, 18, 8, 5, '#b8f4ff'); r(44, 17, 7, 7, '#c9a2ff');
  r(26, 34, 32, 5, '#dbe4ed'); r(26, 34, 32, 1, '#ffffff'); r(29, 39, 4, 8, '#352f4c'); r(51, 39, 4, 8, '#352f4c');
  r(38, 29, 9, 5, '#4be8ff'); r(41, 27, 3, 2, '#b8f4ff');
} };

// 수리 탑: 초록 불이 도는 기둥과 팔. 2×2.
const repairTower: Art = { up: 18, outline: '#0f1f1a', draw: (r) => {
  r(2, 20, 28, 11, '#3d4b52'); r(2, 20, 28, 2, '#64787f'); r(6, 14, 20, 8, '#4c5f66');
  r(12, -10, 8, 26, '#6f858c'); r(12, -10, 2, 26, '#94aab0');
  r(8, -16, 16, 8, '#2f6f55'); r(10, -18, 12, 3, '#4fae83'); r(13, -14, 6, 4, '#7dffb0'); r(15, -17, 2, 10, '#d5ffe6');
  r(3, 2, 10, 3, '#8fa0b3'); r(3, 2, 3, 9, '#8fa0b3'); r(19, 8, 10, 3, '#8fa0b3'); r(26, 8, 3, 9, '#8fa0b3');
  r(8, 25, 4, 4, '#7dffb0'); r(20, 25, 4, 4, '#7dffb0');
} };

// 감시탑: 높은 다리 위의 망루. 2×2.
const watchTower: Art = { up: 34, outline: '#1d1409', draw: (r) => {
  for (const x of [4, 24]) r(x, -8, 4, 39, '#6e4429');
  for (let y = 0; y < 28; y += 9) { r(8, y, 16, 2, '#8c5a34'); r(14, y + 3, 4, 2, '#8c5a34'); }
  r(1, -12, 30, 6, '#a66a3c'); r(1, -12, 30, 2, '#d29a5c'); r(4, -24, 24, 12, '#5b3719');
  r(8, -21, 16, 7, '#ffe08a'); r(15, -21, 2, 7, '#5b3719');
  r(2, -30, 28, 7, '#8c3f34'); r(8, -34, 16, 4, '#a9503f'); r(14, -32, 4, 2, '#ffd659');
} };

// 박격포: 모래주머니 위의 굵고 짧은 포신 자리. 3×3.
const mortar: Art = { up: 6, outline: '#201609', draw: (r) => {
  r(3, 22, 42, 24, '#6f6347'); r(6, 16, 36, 30, '#6f6347');
  for (let x = 3; x < 45; x += 9) { r(x, 38, 7, 6, '#a9976b'); r(x + 3, 31, 7, 6, '#8d7d57'); }
  r(10, 8, 28, 24, '#4a525f'); r(13, 4, 22, 28, '#4a525f'); r(13, 4, 22, 3, '#8f99a8');
  r(15, 10, 18, 16, '#2b2f36'); r(18, 13, 12, 10, '#14161a'); r(18, 13, 12, 2, '#d8a35c');
  for (const x of [11, 35]) r(x, 28, 3, 3, '#ffd659');
} };

// 증기 포탑: 김이 새는 놋쇠 보일러와 넓은 주둥이. 1×2.
const steamTurret: Art = { up: 12, outline: '#1f150c', draw: (r) => {
  r(1, 22, 14, 9, '#4a4f59'); r(1, 22, 14, 2, '#717986'); for (const x of [2, 12]) r(x, 28, 2, 3, '#2b2f36');
  r(2, 6, 12, 17, '#a8703a'); r(2, 6, 3, 17, '#d79a58'); r(5, 6, 1, 17, '#f0c98a'); r(12, 6, 2, 17, '#7a4c26');
  r(1, 9, 14, 2, '#5d3b20'); r(1, 18, 14, 2, '#5d3b20'); for (const x of [3, 7, 11]) { r(x, 9, 1, 1, '#ffd98a'); r(x, 18, 1, 1, '#ffd98a'); }
  r(5, 12, 6, 5, '#14161a'); r(6, 13, 4, 3, '#ff9a3c'); r(7, 13, 2, 2, '#ffe08a');
  r(3, 2, 10, 5, '#c98d4c'); r(3, 2, 10, 1, '#f0c98a'); r(6, -6, 4, 9, '#6f7885'); r(6, -6, 1, 9, '#a5afbb'); r(4, -9, 8, 4, '#8b95a3'); r(4, -9, 8, 1, '#d3dbe4'); r(5, -10, 6, 1, '#2b2f36');
} };

// 레이저 포탑: 분홍 수정이 선 높은 탑. 2×3.
const laser: Art = { up: 22, outline: '#220d20', draw: (r) => {
  r(2, 32, 28, 15, '#3f3550'); r(2, 32, 28, 2, '#6c5a86'); r(6, 24, 20, 10, '#544768');
  r(11, -2, 10, 28, '#6f5f8c'); r(11, -2, 2, 28, '#a08cc8');
  for (let y = 2; y < 24; y += 7) r(9, y, 14, 2, '#3f3550');
  r(7, -10, 18, 9, '#544768'); r(9, -8, 14, 5, '#ff4ad0'); r(13, -18, 6, 9, '#ff7ae0'); r(14, -22, 4, 4, '#ffd5f5'); r(15, -16, 2, 7, '#ffffff');
  r(8, 37, 4, 5, '#ff4ad0'); r(20, 37, 4, 5, '#ff4ad0');
} };

// 보호막 발생기: 푸른 구를 인 낮은 기계. 3×2.
const shieldTower: Art = { up: 14, outline: '#0b1a2a', draw: (r) => {
  r(3, 14, 42, 17, '#38485c'); r(3, 14, 42, 2, '#62809c'); r(7, 8, 34, 8, '#46607a');
  for (const x of [6, 36]) { r(x, -4, 6, 14, '#8fa0b3'); r(x, -7, 6, 4, '#58c8ff'); }
  r(17, -6, 14, 18, '#2f8fd0'); r(14, -3, 20, 12, '#2f8fd0'); r(19, -10, 10, 5, '#58c8ff');
  r(18, -4, 6, 6, '#c8efff'); r(17, 14, 14, 3, '#9fe4ff');
  for (let x = 9; x < 42; x += 8) r(x, 22, 4, 5, '#58c8ff');
} };

const furnace: Art = { up: 12, outline: '#191d26', draw: (r, lit) => {
  r(3, 4, 26, 27, '#677080'); r(1, 20, 30, 11, '#565e6d');
  r(6, -4, 20, 9, '#7a8494'); r(6, -4, 20, 2, '#9aa4b5'); r(3, 4, 26, 2, '#9aa4b5');
  r(11, -11, 10, 8, '#585f6e'); r(11, -11, 10, 2, '#8b95a5'); r(13, -10, 6, 1, lit ? '#ff8a38' : '#2c313a');
  for (let y = 9; y < 30; y += 5) r(3, y, 26, 1, '#4d5563');
  for (let y = 6; y < 28; y += 10) { r(8, y, 1, 3, '#4d5563'); r(24, y, 1, 3, '#4d5563'); r(4, y + 5, 1, 3, '#4d5563'); r(27, y + 5, 1, 3, '#4d5563'); }
  r(8, 15, 16, 14, '#353b46'); r(10, 13, 12, 3, '#353b46');
  r(10, 16, 12, 12, lit ? '#ff6a1a' : '#241b1b');
  if (lit) { r(12, 19, 8, 9, '#ffbe3d'); r(14, 22, 4, 6, '#fff7bd'); } else { r(11, 25, 10, 2, '#5a2f1c'); r(13, 24, 3, 1, '#a34a1f'); }
} };

const ammo: Art = { up: 8, outline: '#1f1a0b', draw: (r, on) => {
  r(1, 2, 30, 13, '#4b4f45'); r(1, 2, 30, 2, '#7f8570'); r(1, 12, 30, 3, '#32352e');
  r(3, -6, 11, 9, '#5d6355'); r(3, -6, 11, 2, '#8f967e'); r(5, -7, 7, 1, '#2b2e27');
  r(5, -3, 7, 4, on ? '#ff5468' : '#8f3340'); r(6, -3, 2, 2, '#ffb3bd');
  r(15, 5, 15, 6, '#1f221d'); for (let x = 16; x < 30; x += 4) { r(x, 6, 2, 4, '#ffd659'); r(x, 6, 2, 1, '#fff3b8'); }
  r(4, 6, 8, 5, '#2b2e27'); r(5, 7, 6, 3, on ? '#ffe066' : '#6b6233');
  r(25, -3, 4, 6, '#6e7e91'); r(25, -3, 4, 1, '#b8c9dc');
} };

const assembler: Art = { up: 10, outline: '#0b0e14', draw: (r, on) => {
  r(1, 8, 46, 23, '#3c4857'); r(2, 8, 44, 2, '#7d91a8'); r(2, 12, 44, 16, '#556578'); r(1, 28, 46, 3, '#2a333f');
  r(4, -6, 18, 16, '#2d3745'); r(5, -5, 16, 13, '#465466'); r(5, -5, 16, 1, '#92a7bf');
  r(8, -1, 10, 5, on ? '#ffb038' : '#a86b24'); r(12, 4, 2, 7, '#b8c9dc');
  r(29, -2, 15, 11, '#465466'); r(29, -2, 15, 1, '#92a7bf'); r(31, 1, 5, 4, on ? '#4be8ff' : '#2c4252'); r(38, 1, 4, 4, on ? '#62f58a' : '#33503d');
  r(24, -9, 4, 18, '#6e7e91'); r(24, -9, 4, 2, '#b8c9dc');
  r(3, 15, 42, 7, '#1b222c'); for (let x = on ? 5 : 3; x < 44; x += 6) r(x, 16, 3, 5, '#2f3a47');
  r(9, 14, 5, 4, '#9fb0c2'); r(22, 14, 5, 4, '#9fb0c2'); r(35, 14, 5, 4, '#ffd54a');
  for (const x of [3, 15, 31, 44]) r(x, 25, 1, 1, '#b8c9dc');
} };

const lab: Art = { up: 16, outline: '#0b0e14', draw: (r, on) => {
  r(2, 12, 28, 19, '#c9d6e0'); r(2, 12, 28, 2, '#eef6fb'); r(2, 26, 28, 5, '#7f93a5'); r(26, 14, 4, 12, '#a9bac8');
  r(5, 2, 22, 11, '#2f6f8f'); r(8, -3, 16, 6, '#2f6f8f'); r(11, -5, 10, 3, '#2f6f8f');
  r(7, 3, 18, 8, on ? '#4be8ff' : '#3a88a6'); r(10, -2, 12, 6, on ? '#7cf2ff' : '#4a9ab8'); r(11, -1, 4, 5, '#d8fbff');
  r(4, 11, 24, 2, '#8aa0b2');
  r(15, -14, 2, 10, '#8aa0b2'); r(13, -15, 6, 2, on ? '#62f58a' : '#4d6d5c');
  r(12, 18, 8, 13, '#243a4f'); r(13, 19, 6, 11, '#365878'); r(17, 24, 1, 2, '#ffe066');
  r(4, 17, 6, 5, '#0f1c29'); r(5, 18, 4, 3, on ? '#4be8ff' : '#244559'); r(22, 17, 4, 5, '#0f1c29'); r(23, 18, 2, 3, on ? '#62f58a' : '#2f4a3a');
} };

const outpost: Art = { up: 18, outline: '#171d29', draw: (r, on) => {
  r(3, 14, 42, 33, '#6b5a45'); r(1, 36, 46, 11, '#56483a'); r(3, 14, 42, 3, '#a98d68');
  for (let x = 6; x < 44; x += 7) r(x, 17, 1, 19, '#57493a');
  r(7, 0, 34, 16, '#b0763c'); r(7, 0, 34, 2, '#e0a45c'); for (let y = 4; y < 15; y += 4) r(7, y, 34, 1, '#8f5c2c');
  for (const x of [1, 41]) { r(x, 8, 6, 39, '#5e6b7c'); r(x, 8, 6, 2, '#9fb0c2'); r(x + 2, 12, 2, 4, '#ffd27a'); }
  r(18, 27, 12, 20, '#2f251c'); r(20, 29, 8, 18, '#ffb35a'); r(23, 29, 2, 18, '#2f251c');
  r(9, 22, 6, 6, '#2f251c'); r(10, 23, 4, 4, '#ffe08a'); r(33, 22, 6, 6, '#2f251c'); r(34, 23, 4, 4, '#ffe08a');
  r(23, -14, 2, 15, '#8aa0b2'); r(20, -16, 8, 3, on ? '#5ef2ff' : '#3a8ea0'); r(16, -9, 16, 2, '#8aa0b2');
  r(33, -8, 1, 9, '#d9e4ea'); r(34, -8, 8, 5, '#ff8a4a'); r(34, -8, 8, 1, '#ffc46b');
} };

/** 발사대 바닥과 탑, 그 위에 단계마다 쌓이는 로켓. */
const rocket: Art = { up: 40, outline: '#0b0e14', draw: (r, frame) => {
  r(2, 20, 44, 27, '#414a57'); r(2, 20, 44, 3, '#6c7785'); r(2, 43, 44, 4, '#292f38');
  for (let x = 3; x < 45; x += 8) { r(x, 38, 4, 3, '#f5c542'); r(x + 4, 38, 4, 3, '#1c2129'); }
  r(12, 26, 24, 9, '#2a313b'); r(14, 27, 20, 7, '#1b2028');
  r(3, -24, 2, 46, '#5e6b7c'); r(8, -24, 2, 46, '#5e6b7c'); for (let y = -22; y < 20; y += 6) r(3, y, 7, 1, '#8593a5');
  r(3, -26, 7, 2, '#ffd659');
  const stage = Math.min(5, frame);
  if (stage >= 1) { r(16, 26, 5, 6, '#3b424d'); r(27, 26, 5, 6, '#3b424d'); r(21, 24, 6, 7, '#505a69'); r(15, 18, 18, 8, '#7d8a99'); r(17, 19, 14, 3, '#a7b5c4'); }
  if (stage >= 2) { r(15, 2, 18, 17, '#d6dee6'); r(17, 2, 5, 17, '#f2f6fa'); r(28, 2, 5, 17, '#9aa8b8'); r(15, 9, 18, 3, '#e87838'); r(10, 4, 5, 1, '#8593a5'); }
  if (stage >= 3) { r(9, 14, 6, 12, '#c74838'); r(33, 14, 6, 12, '#c74838'); r(8, 21, 3, 7, '#ff6d4d'); r(37, 21, 3, 7, '#ff6d4d'); r(15, -12, 18, 15, '#cfd8e3'); r(17, -12, 5, 15, '#edf3f8'); r(28, -12, 5, 15, '#8e9dad'); r(10, -6, 5, 1, '#8593a5'); }
  if (stage >= 4) { r(16, -23, 16, 12, '#dbe4ed'); r(18, -23, 4, 12, '#f2f6fa'); r(20, -19, 8, 6, '#32a8cc'); r(21, -18, 3, 3, '#b8f4ff'); }
  if (stage >= 5) { r(17, -29, 14, 6, '#d9483b'); r(19, -33, 10, 5, '#ff6b52'); r(22, -37, 4, 4, '#ffe066'); }
  if (frame === 6) { r(13, -10, 1, 34, '#4be8ff'); r(34, -10, 1, 34, '#4be8ff'); r(16, 31, 16, 3, '#4be8ff'); }
  if (frame === 7) { r(14, 28, 20, 8, '#ff7d26'); r(17, 31, 14, 10, '#ffd447'); r(20, 33, 8, 11, '#fff6bd'); r(9, 34, 6, 8, '#ff591f'); r(33, 34, 6, 8, '#ff591f'); }
} };

// 거대 방벽: 강철 띠를 두른 큰 돌덩이. 2×2.
const greatWall: Art = { up: 12, outline: '#141a26', draw: (r) => {
  r(0, 2, 32, 30, '#55637d'); r(0, -8, 32, 12, '#8494b2'); r(0, -8, 32, 2, '#c3d0e6');
  for (const x of [0, 12, 24]) { r(x, -12, 8, 6, '#8494b2'); r(x, -12, 8, 2, '#c3d0e6'); r(x + 7, -10, 1, 4, '#55637d'); }
  for (const [x, y, w] of [[1, 5, 9], [12, 5, 11], [25, 5, 6], [1, 14, 5], [8, 14, 12], [22, 14, 9], [1, 23, 10], [13, 23, 9], [24, 23, 7]] as const) { r(x, y, w, 7, '#66758f'); r(x, y, w, 1, '#93a4c2'); r(x, y + 6, w, 1, '#404c63'); }
  for (const x of [4, 25]) { r(x, -7, 3, 38, '#2f3a4e'); r(x, -7, 1, 38, '#6f86a8'); for (const y of [0, 10, 20, 28]) r(x + 1, y, 1, 1, '#ffd98a'); }
  r(12, 9, 8, 9, '#2f3a4e'); r(13, 10, 6, 7, '#a9bad6'); r(15, 11, 2, 5, '#ffd06a'); r(14, 13, 4, 1, '#ffd06a');
} };

function artOf(object: TileObjectType, size: TileSize): Art | undefined {
  switch (object) {
    case TileObjectType.Turret: return size.w === 3 ? mortar : size.h === 3 ? laser : size.w === 1 && size.h === 2 ? steamTurret : size.w === 2 ? cannon : sniper;
    case TileObjectType.ShieldTower: return shieldTower;
    case TileObjectType.Assembler: return size.w === 3 ? assembler : ammo;
    case TileObjectType.Workbench: return size.w === 4 ? eliteBench : size.h === 3 ? advancedBench : workshop;
    case TileObjectType.Furnace: return furnace;
    case TileObjectType.RepairTower: return repairTower;
    case TileObjectType.WatchTower: return watchTower;
    case TileObjectType.ResearchStation: return lab;
    case TileObjectType.OutpostCore: return outpost;
    case TileObjectType.GreatWall: return greatWall;
    case TileObjectType.RocketPad: return rocket;
    default: return undefined;
  }
}

/** 굴뚝 끝과, 밤에 불이 새어 나오는 창문. 좌표는 차지하는 땅의 왼쪽 위가 (0, 0)이다. */
export interface BuildingGlow { readonly smoke?: readonly [number, number]; readonly windows: ReadonlyArray<readonly [number, number, number, number]> }

export function buildingGlow(object: TileObjectType, size: TileSize, frame: number): BuildingGlow | null {
  switch (artOf(object, size)) {
    case workshop: return { smoke: [38, -15], windows: [[23, 13, 7, 5], [8, 15, 8, 12]] };
    case advancedBench: return { smoke: [38, -16], windows: [[10, 15, 8, 5], [20, 15, 8, 5], [30, 15, 8, 5]] };
    case eliteBench: return { windows: [[30, 16, 24, 9]] };
    case furnace: return frame ? { smoke: [16, -13], windows: [[12, 18, 8, 9]] } : null;
    case steamTurret: return { smoke: [8, -14], windows: [[6, 13, 4, 3]] };
    case watchTower: return { windows: [[8, -21, 7, 7], [17, -21, 7, 7]] };
    case lab: return { windows: [[5, 18, 4, 3], [23, 18, 2, 3]] };
    case outpost: return { windows: [[10, 23, 4, 4], [34, 23, 4, 4], [20, 29, 8, 12]] };
    default: return null;
  }
}

const cache = new Map<string, Texture>();

export function bigBuildingCanvas(object: TileObjectType, size: TileSize, frame: number): HTMLCanvasElement | null {
  const art = artOf(object, size);
  if (!art) return null;
  const w = size.w * TILE_PX, h = size.h * TILE_PX + art.up;
  const [canvas, ctx] = makeCanvas(w, h + ART_BASE);
  art.draw((x, y, rw, rh, color) => px(ctx, x, y + art.up, rw, rh, color), frame);
  return addGroundShadow(addOutline(canvas, art.outline), w / 2, h - 1, w / 2 - 0.5, 3.5, 0.36);
}

export function bigBuildingTexture(object: TileObjectType, size: TileSize, frame: number): Texture | null {
  const key = `${object}/${size.w}x${size.h}/${frame}`;
  let texture = cache.get(key) ?? null;
  if (!texture) {
    const canvas = bigBuildingCanvas(object, size, frame);
    if (!canvas) return null;
    texture = toNearestTexture(canvas);
    cache.set(key, texture);
  }
  return texture;
}
