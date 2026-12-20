import { Texture } from 'pixi.js';
import { GroundType, TileObjectType } from '../../core';

export const TILE_PX = 16;

function makeCanvas(w = TILE_PX, h = TILE_PX): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [canvas, ctx];
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function buildGroundCanvas(base: string, light: string, dark: string, salt: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas();
  px(ctx, 0, 0, TILE_PX, TILE_PX, base);
  for (let y = 0; y < TILE_PX; y++) {
    for (let x = 0; x < TILE_PX; x++) {
      let h = (Math.imul(x + salt * 17, 374761393) ^ Math.imul(y + salt * 31, 668265263)) >>> 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
      const v = (h ^ (h >>> 16)) & 31;
      if (v === 0 || v === 1) {
        px(ctx, x, y, 1, 1, light);
      } else if (v === 30 || v === 31) {
        px(ctx, x, y, 1, 1, dark);
      }
    }
  }
  return c;
}

function buildVentCanvas(): HTMLCanvasElement {
  const c = buildGroundCanvas('#443431', '#5c4640', '#2b201e', 99);
  const ctx = c.getContext('2d')!;
  for (let y = 4; y <= 11; y++) {
    for (let x = 4; x <= 11; x++) {
      const d = Math.abs(x - 7.5) + Math.abs(y - 7.5);
      if (d <= 2.2) px(ctx, x, y, 1, 1, '#ffe88a');
      else if (d <= 4.1) px(ctx, x, y, 1, 1, '#ff8526');
    }
  }
  return c;
}

function buildGrassTuftCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas();
  const stems: Array<[number, number]> = [
    [4, 6],
    [7, 9],
    [10, 7],
    [12, 5],
  ];
  for (const [bx, h] of stems) {
    for (let y = 13; y >= 13 - h; y--) {
      px(ctx, bx, y, 1, 1, y <= 14 - h ? '#8ef070' : '#40b85a');
    }
    px(ctx, bx + 1, 14 - Math.floor(h * 0.6), 1, 1, '#58cf68');
  }
  return c;
}

function buildTreeCanvas(leafDark: string, leafLight: string, trunk: string): HTMLCanvasElement {
  const [c, ctx] = makeCanvas();
  // Ground shadow
  px(ctx, 4, 13, 8, 2, 'rgba(0,0,0,0.30)');
  // Trunk (front 3/4 face)
  px(ctx, 6, 9, 4, 5, trunk);
  px(ctx, 7, 9, 1, 5, 'rgba(255,255,255,0.14)');
  // Canopy (upper-left bright, lower edge dark)
  for (let y = 1; y <= 10; y++) {
    for (let x = 2; x <= 13; x++) {
      const dx = x - 7.5;
      const dy = y - 5.5;
      if (dx * dx + dy * dy <= 26) {
        ctx.fillStyle = y <= 5 && dx < 2.5 ? leafLight : leafDark;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  return c;
}

function buildWallCanvas(
  topCol: string,
  frontCol: string,
  rimCol: string,
  seamCol: string,
  oreCol?: string,
): HTMLCanvasElement {
  const [c, ctx] = makeCanvas();
  // 3/4 top-down wall: top surface (y=0..9), front bevel face (y=10..15)
  px(ctx, 0, 0, TILE_PX, 10, topCol);
  px(ctx, 0, 0, TILE_PX, 2, rimCol);
  px(ctx, 0, 10, TILE_PX, 6, frontCol);
  px(ctx, 0, 9, TILE_PX, 1, rimCol);
  // Subtle brick/rock seams
  px(ctx, 3, 12, 3, 1, seamCol);
  px(ctx, 10, 13, 3, 1, seamCol);
  px(ctx, 6, 5, 3, 1, seamCol);
  px(ctx, 12, 3, 2, 1, seamCol);
  if (oreCol) {
    px(ctx, 3, 4, 3, 2, oreCol);
    px(ctx, 10, 6, 3, 2, oreCol);
    px(ctx, 6, 12, 3, 2, oreCol);
    px(ctx, 4, 4, 1, 1, 'rgba(255,255,255,0.45)');
    px(ctx, 11, 6, 1, 1, 'rgba(255,255,255,0.45)');
  }
  return c;
}

function buildWorkbenchCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas();
  px(ctx, 2, 13, 12, 2, 'rgba(0,0,0,0.32)');
  px(ctx, 2, 9, 12, 5, '#6e4522');
  px(ctx, 1, 3, 14, 7, '#c27e36');
  px(ctx, 1, 3, 14, 2, '#e3a24f');
  px(ctx, 3, 5, 4, 2, '#b8c4d1');
  px(ctx, 9, 5, 4, 2, '#f0c94d');
  px(ctx, 3, 10, 2, 4, '#4f3016');
  px(ctx, 11, 10, 2, 4, '#4f3016');
  return c;
}

function buildChestCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas();
  px(ctx, 2, 13, 12, 2, 'rgba(0,0,0,0.32)');
  px(ctx, 2, 8, 12, 6, '#8d5922');
  px(ctx, 2, 3, 12, 5, '#c48a34');
  px(ctx, 2, 7, 12, 1, '#4d3218');
  px(ctx, 2, 3, 12, 1, '#e6b253');
  px(ctx, 7, 6, 2, 4, '#f7d854');
  return c;
}

function buildCoreCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas();
  px(ctx, 1, 1, 14, 14, '#2b384a');
  px(ctx, 2, 2, 12, 12, '#475b75');
  px(ctx, 2, 12, 12, 3, '#1e2836');
  px(ctx, 4, 3, 8, 8, '#1b9ad9');
  px(ctx, 5, 4, 6, 6, '#5ce6ff');
  px(ctx, 6, 5, 4, 4, '#d9fbff');
  px(ctx, 3, 3, 1, 1, '#8cf2ff');
  px(ctx, 12, 3, 1, 1, '#8cf2ff');
  return c;
}

function buildPlayerCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas();
  // Ground shadow
  px(ctx, 4, 13, 8, 2, 'rgba(0,0,0,0.38)');
  // Boots / legs
  px(ctx, 5, 11, 2, 3, '#2f384a');
  px(ctx, 9, 11, 2, 3, '#2f384a');
  // Orange explorer suit torso
  px(ctx, 4, 6, 8, 5, '#e87a24');
  px(ctx, 5, 7, 6, 3, '#ffaa45');
  // Helmet + glowing visor
  px(ctx, 4, 1, 8, 5, '#eef3f8');
  px(ctx, 5, 2, 6, 3, '#33d1f5');
  px(ctx, 6, 2, 2, 1, '#a6f2ff');
  return c;
}

export class PixelSpriteAtlas {
  public readonly groundCanvases = new Map<GroundType, HTMLCanvasElement>();
  public readonly objectCanvases = new Map<TileObjectType, HTMLCanvasElement>();
  public readonly playerTexture: Texture;

  constructor() {
    this.groundCanvases.set(GroundType.Grass, buildGroundCanvas('#397d42', '#47944e', '#2d6635', 11));
    this.groundCanvases.set(GroundType.Dirt, buildGroundCanvas('#735536', '#856442', '#5c4228', 23));
    this.groundCanvases.set(GroundType.RockFloor, buildGroundCanvas('#4e5461', '#5f6776', '#3d424e', 37));
    this.groundCanvases.set(GroundType.VolcanicFloor, buildGroundCanvas('#3f2f2d', '#543b35', '#2c2020', 53));
    this.groundCanvases.set(GroundType.Lava, buildGroundCanvas('#eb4c17', '#ffa629', '#b8290d', 71));
    this.groundCanvases.set(GroundType.GeothermalVent, buildVentCanvas());

    this.objectCanvases.set(TileObjectType.AlienGrass, buildGrassTuftCanvas());
    this.objectCanvases.set(TileObjectType.AlienTree, buildTreeCanvas('#2b9958', '#48cc73', '#734a26'));
    this.objectCanvases.set(TileObjectType.GlowTree, buildTreeCanvas('#29b8bf', '#75f5f2', '#355c69'));
    this.objectCanvases.set(TileObjectType.CrystalTree, buildTreeCanvas('#8c4ee0', '#cf9cff', '#4f3d78'));
    this.objectCanvases.set(TileObjectType.StoneWall, buildWallCanvas('#848996', '#4d525e', '#a3a8b5', '#3e424d'));
    this.objectCanvases.set(
      TileObjectType.CopperOreWall,
      buildWallCanvas('#7e828f', '#4a4e59', '#999da8', '#3c404a', '#f0873d'),
    );
    this.objectCanvases.set(
      TileObjectType.IronOreWall,
      buildWallCanvas('#6f7788', '#424756', '#8f98ab', '#333845', '#cbe0fa'),
    );
    this.objectCanvases.set(TileObjectType.WoodWall, buildWallCanvas('#a8723d', '#6e4722', '#c48d50', '#543518'));
    this.objectCanvases.set(TileObjectType.StoneWallBuilt, buildWallCanvas('#9ea8b8', '#5f697a', '#c2ccd9', '#4a5260'));
    this.objectCanvases.set(TileObjectType.Workbench, buildWorkbenchCanvas());
    this.objectCanvases.set(TileObjectType.Chest, buildChestCanvas());
    this.objectCanvases.set(TileObjectType.Core, buildCoreCanvas());

    const playerTex = Texture.from(buildPlayerCanvas());
    playerTex.source.scaleMode = 'nearest';
    this.playerTexture = playerTex;
  }

  public dispose(): void {
    this.playerTexture.destroy(true);
  }
}
