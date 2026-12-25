import { UPRIGHT } from './scene/shared';
import { Container, Graphics, Text } from 'pixi.js';

/** 캐릭터 머리 위 이름표. 화면 픽셀 크기로 그려(카메라 확대를 되돌려) 글자가 뭉개지지 않는다. */
export class NameTag extends Container {
  private readonly bg = new Graphics();
  private readonly text = new Text({
    text: '',
    style: { fontFamily: '"Pretendard", "Malgun Gothic", "Noto Sans KR", sans-serif', fontSize: 13, fontWeight: '600', fill: 0xffffff },
    resolution: Math.min(window.devicePixelRatio || 1, 2),
  });
  private sig = '';

  constructor() {
    super();
    this.text.anchor.set(0, 0.5);
    this.addChild(this.bg, this.text);
  }

  /** 기준점은 이름표의 아래 가운데다. */
  public set(name: string, color: string, downed: boolean, zoom: number): void {
    this.scale.set(1 / zoom, UPRIGHT / zoom);
    const sig = `${name}|${color}|${downed}`;
    if (sig === this.sig) return;
    this.sig = sig;
    this.text.text = downed ? `${name} · 구조!` : name;
    const width = Math.ceil(this.text.width) + 26;
    const left = -Math.round(width / 2);
    this.bg.clear()
      .roundRect(left, -20, width, 20, 10).fill({ color: downed ? 0x4a1216 : 0x0b1620, alpha: 0.82 })
      .stroke({ color: downed ? 0xff8a80 : 0xffffff, alpha: downed ? 0.9 : 0.16, width: 1 })
      .circle(left + 11, -10, 3.5).fill({ color });
    this.text.position.set(left + 19, -10);
  }
}
