/**
 * 상자 창과 제작 창의 테두리·바탕·칸. 맵에 놓인 상자·함선·배낭과 같은 색으로, 맵의 도트 크기(화면 3px)에 맞춰 찍는다.
 * 색을 바꿀 때는 `pixelSprites.ts`의 상자 그림과 맞춘다.
 */
const DOT = 3;
/** 테두리 한 모서리의 도트 수. CSS의 테두리 두께는 이 값 × DOT(12px)다. */
const CORNER = 4;

type Dot = (x: number, y: number, w: number, h: number, color: string) => void;

function draw(w: number, h: number, paint: (dot: Dot, ctx: CanvasRenderingContext2D) => void): string {
  const canvas = document.createElement('canvas');
  canvas.width = w * DOT;
  canvas.height = h * DOT;
  const ctx = canvas.getContext('2d')!;
  paint((x, y, dw, dh, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x * DOT, y * DOT, dw * DOT, dh * DOT);
  }, ctx);
  return `url("${canvas.toDataURL('image/png')}")`;
}

interface FrameColors {
  readonly line: string;
  readonly light: string;
  readonly body: string;
  readonly dark: string;
  /** 모서리 쇠붙이: 밝은 곳·몸·어두운 곳. */
  readonly cap?: readonly [string, string, string];
  readonly stitch?: string;
}

/** 테두리 9조각. 가운데는 비워 바탕 그림이 보이게 한다. */
function frame({ line, light, body, dark, cap, stitch }: FrameColors): string {
  const mid = 6;
  const n = CORNER * 2 + mid;
  return draw(n, n, (dot, ctx) => {
    dot(1, 0, n - 2, n, line); dot(0, 1, n, n - 2, line);
    dot(1, 1, n - 2, n - 2, body);
    dot(1, 1, n - 2, 1, light); dot(1, 1, 1, n - 2, light);
    dot(1, n - 2, n - 2, 1, dark); dot(n - 2, 1, 1, n - 2, dark);
    dot(3, 3, n - 6, n - 6, line);
    if (stitch) for (const at of [2, n - 3]) { dot(CORNER + 1, at, 3, 1, stitch); dot(at, CORNER + 1, 1, 3, stitch); }
    ctx.clearRect(CORNER * DOT, CORNER * DOT, mid * DOT, mid * DOT);
    if (!cap) return;
    const [hi, metal, low] = cap;
    for (const x of [0, n - CORNER]) for (const y of [0, n - CORNER]) {
      dot(x, y, 4, 4, line);
      dot(x + (x ? 0 : 1), y + (y ? 0 : 1), 3, 3, metal);
      dot(x + (x ? 0 : 1), y + (y ? 0 : 1), 3, 1, hi);
      dot(x + (x ? 0 : 1), y + (y ? 2 : 3), 3, 1, low);
      ctx.clearRect((x ? n - 1 : 0) * DOT, (y ? n - 1 : 0) * DOT, DOT, DOT);
    }
  });
}

/** 가로로 댄 판자 세 장. 이음매와 결의 자리를 어긋나게 둔다. */
function planks(base: string, light: string, grain: string, seam: string): string {
  return draw(56, 30, (dot) => {
    dot(0, 0, 56, 30, base);
    [[37, 5], [14, 22], [47, 30]].forEach(([joint, at], i) => {
      const y = i * 10;
      dot(0, y, 56, 1, light); dot(0, y + 9, 56, 1, seam);
      dot(joint, y, 1, 9, seam); dot(joint + 1, y + 1, 1, 8, light);
      dot(joint - 2, y + 4, 1, 1, seam); dot(joint + 3, y + 4, 1, 1, seam);
      dot(at, y + 3, 8, 1, grain); dot(at + 6, y + 4, 5, 1, grain); dot((at + 26) % 46, y + 6, 7, 1, grain);
    });
  });
}

/** 못으로 이은 함선 철판. */
function hull([base, light, dark, rivet, scratch] = ['#465c60', '#597275', '#2b3c41', '#8ba5a3', '#3c5054']): string {
  return draw(36, 24, (dot) => {
    dot(0, 0, 36, 24, base);
    dot(0, 0, 36, 1, light); dot(0, 0, 1, 24, light);
    dot(0, 23, 36, 1, dark); dot(35, 0, 1, 24, dark);
    for (const x of [2, 32]) for (const y of [2, 20]) { dot(x, y, 1, 1, rivet); dot(x, y + 1, 1, 1, dark); }
    dot(9, 12, 8, 1, scratch); dot(22, 7, 5, 1, scratch);
  });
}

/** 배낭의 거친 천. */
function cloth(): string {
  return draw(8, 8, (dot) => {
    dot(0, 0, 8, 8, '#66523a');
    for (const at of [0, 4]) { dot(at, at, 3, 1, '#725d43'); dot((at + 5) % 8, at + 2, 1, 2, '#594731'); }
  });
}

/** 파낸 칸: 왼쪽 위는 그늘지고 오른쪽 아래 턱은 볕을 받는다. */
function hole(fill: string, shade: string, lip: string): string {
  return draw(12, 12, (dot) => {
    dot(1, 0, 10, 12, shade); dot(0, 1, 12, 10, shade);
    dot(1, 11, 10, 1, lip); dot(11, 1, 1, 10, lip);
    dot(1, 1, 10, 10, fill);
    dot(1, 1, 10, 1, shade); dot(1, 1, 1, 2, shade);
  });
}

/** 튀어나온 단추. */
function plate(face: string, light: string, dark: string): string {
  return draw(12, 12, (dot) => {
    dot(1, 0, 10, 12, '#1d120c'); dot(0, 1, 12, 10, '#1d120c');
    dot(1, 1, 10, 10, face); dot(1, 1, 10, 1, light); dot(1, 9, 10, 2, dark);
  });
}

export function storageThemeVars(): Record<string, string> {
  return {
    '--store-crate': frame({ line: '#1d120c', light: '#d29a5c', body: '#a66a3c', dark: '#6e4429', cap: ['#a9bab8', '#6d828a', '#43545d'] }),
    '--store-chest': frame({ line: '#21160d', light: '#f0be67', body: '#c78932', dark: '#8f5822', cap: ['#fff6bd', '#ffd954', '#b58428'] }),
    '--store-ship': frame({ line: '#141f24', light: '#bccbc0', body: '#829a9d', dark: '#4b5d64', cap: ['#ffb27a', '#e0793a', '#96481f'] }),
    '--store-bag': frame({ line: '#1f140c', light: '#b98350', body: '#8c5b33', dark: '#5b391b', stitch: '#efcf98' }),
    // 코어: 흰 돌 둘레에 푸른 결정과 주황 통이 놓인 맵의 코어 색.
    '--store-core': frame({ line: '#101a22', light: '#e4ecea', body: '#9fb0b4', dark: '#5d6e76', cap: ['#d8ffff', '#4fe3ee', '#1c8fa6'] }),
    '--fill-core': hull(['#213a43', '#254049', '#1c3139', '#2c4a54', '#1f363f']),
    '--hole-core': hole('#132831', '#08151b', '#5f8790'),
    '--plate-core': plate('#2f6f7a', '#58b7bf', '#1d4650'),
    '--plate-danger': plate('#9a4332', '#d9775a', '#63291f'),
    '--fill-crate': planks('#7a4d30', '#8c5c3a', '#6b4229', '#452a19'),
    '--fill-chest': planks('#8a571d', '#a06a28', '#7a4b18', '#4d2f10'),
    '--fill-ship': hull(),
    '--fill-bag': cloth(),
    '--plate-go': plate('#5f8f3c', '#a5cf62', '#3b5f2a'),
    '--plate-wood': plate('#a66a3c', '#d29a5c', '#6e4429'),
    '--hole-crate': hole('#38220f', '#1e1108', '#a3714a'),
    '--hole-chest': hole('#3d260c', '#211406', '#c08a3e'),
    '--hole-ship': hole('#22323a', '#111c21', '#7f9a99'),
    '--hole-bag': hole('#33281a', '#1b140c', '#927650'),
  };
}
