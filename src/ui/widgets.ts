import Phaser from 'phaser';
import { COLORS, EMOJI_FONT, FONT, H, MIN_TOUCH, W } from '../config';
import { audio } from '../audio/AudioDirector';
import { addArt, setArt } from '../art/TextureFactory';
import { YAYA_KEYS } from '../art/spec';
import { darken, lighten } from '../art/palette';

export const SKIN_CATALOG = [
  { id: '🎩', name: '魔术帽', dy: -74, dx: 0, size: 54 },
  { id: '🕶️', name: '酷墨镜', dy: -8, dx: 0, size: 54 },
  { id: '👑', name: '小皇冠', dy: -72, dx: 0, size: 54 },
  { id: '🎀', name: '蝴蝶结', dy: -54, dx: 24, size: 46 },
  { id: '🧢', name: '太阳帽', dy: -68, dx: 0, size: 54 },
  { id: '🌈', name: '小彩虹', dy: -78, dx: 0, size: 56 },
  { id: '🌸', name: '樱花发卡', dy: -52, dx: -28, size: 44 },
  { id: '⭐', name: '星星发箍', dy: -74, dx: 0, size: 50 },
] as const;

export function skinMeta(id: string | null | undefined) {
  return SKIN_CATALOG.find((s) => s.id === id) ?? null;
}

/** 圆角果冻大按钮:最小 88px,立体厚底 + 顶缘高光 + 按下弹性反馈 */
export function bigButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  text: string,
  onTap: () => void,
  opts: { fill?: number; fontSize?: number; textColor?: string; radius?: number } = {},
): Phaser.GameObjects.Container {
  const width = Math.max(w, MIN_TOUCH);
  const height = Math.max(h, MIN_TOUCH);
  const fill = opts.fill ?? COLORS.panelLight;
  const r = opts.radius ?? 24;
  const c = scene.add.container(x, y);

  const bg = scene.add.graphics();
  // 底部阴影与立体厚边
  bg.fillStyle(0x000000, 0.16);
  bg.fillRoundedRect(-width / 2 + 2, -height / 2 + 7, width, height, r);
  bg.fillStyle(darken(fill, 0.25), 1);
  bg.fillRoundedRect(-width / 2, -height / 2 + 5, width, height, r);
  // 主体果冻面
  bg.fillStyle(fill, 1);
  bg.fillRoundedRect(-width / 2, -height / 2, width, height, r);
  // 顶部亮边高光
  bg.fillStyle(lighten(fill, 0.35), 0.45);
  bg.fillRoundedRect(-width / 2 + 8, -height / 2 + 5, width - 16, Math.min(18, height * 0.24), r * 0.6);
  bg.lineStyle(3, 0xffffff, 0.55);
  bg.strokeRoundedRect(-width / 2, -height / 2, width, height, r);

  const t = scene.add
    .text(0, -1, text, {
      fontFamily: FONT,
      fontSize: `${opts.fontSize ?? 32}px`,
      fontStyle: 'bold',
      color: opts.textColor ?? '#ffffff',
      align: 'center',
    })
    .setOrigin(0.5);

  c.add([bg, t]);
  c.setSize(width, height);
  c.setInteractive({ useHandCursor: true });
  c.on('pointerdown', () => {
    audio.unlock();
    audio.sfx('tap');
    scene.tweens.add({ targets: c, scale: 0.93, duration: 70, yoyo: true });
  });
  c.on('pointerup', onTap);
  return c;
}

export function emojiText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  char: string,
  size = 64,
): Phaser.GameObjects.Text {
  return scene.add
    .text(x, y, char, { fontFamily: EMOJI_FONT, fontSize: `${size}px` })
    .setOrigin(0.5);
}

let measureCtx: CanvasRenderingContext2D | null = null;

function textWidthPx(s: string, fontSize: number, bold: boolean): number {
  if (typeof document !== 'undefined') {
    if (!measureCtx) {
      const c = document.createElement('canvas');
      measureCtx = c.getContext('2d');
    }
    if (measureCtx) {
      measureCtx.font = `${bold ? 'bold ' : ''}${fontSize}px ${FONT}`;
      return measureCtx.measureText(s).width;
    }
  }
  let w = 0;
  for (const ch of s) w += /[\u0000-\u00ff]/.test(ch) ? fontSize * 0.56 : fontSize;
  return w;
}

/** 精确中文折行：Phaser 默认按空格换行，纯中文不会自动换行，这里按实际像素宽度切分 */
export function wrapText(text: string, maxPx: number, fontSize: number, bold = false): string {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    if (!para) { lines.push(''); continue; }
    let line = '';
    for (const ch of para) {
      const next = line + ch;
      if (line && textWidthPx(next, fontSize, bold) > maxPx) {
        lines.push(line);
        line = ch;
      } else {
        line = next;
      }
    }
    if (line) lines.push(line);
  }
  return lines.join('\n');
}

export function setWrappedText(
  obj: Phaser.GameObjects.Text,
  text: string,
  maxPx: number,
): Phaser.GameObjects.Text {
  const rawSize = typeof obj.style.fontSize === 'string' ? parseFloat(obj.style.fontSize) : Number(obj.style.fontSize || 24);
  const bold = String(obj.style.fontStyle ?? '').includes('bold');
  obj.setWordWrapWidth(maxPx, true);
  return obj.setText(wrapText(text, maxPx, rawSize || 24, bold));
}

export function label(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  size = 32,
  color = '#3a2d1f',
): Phaser.GameObjects.Text {
  return scene.add
    .text(x, y, text, { fontFamily: FONT, fontSize: `${size}px`, color, align: 'center' })
    .setOrigin(0.5);
}

/** 顶部绘本飘字提示:暖奶油胶囊 + 金边 + 语音同步 */
export function toast(scene: Phaser.Scene, text: string, voice = true, y = 186): void {
  const c = scene.add.container(scene.scale.width / 2, y);
  const t = label(scene, 0, 0, text, 28, '#3a2d1f');
  t.setFontStyle('bold');
  const pad = 30;
  const w = Math.max(200, t.width + pad * 2);
  const bg = scene.add.graphics();
  bg.fillStyle(0x000000, 0.14);
  bg.fillRoundedRect(-w / 2 + 2, -28, w, 64, 30);
  bg.fillStyle(COLORS.cream, 0.98);
  bg.fillRoundedRect(-w / 2, -32, w, 64, 30);
  bg.lineStyle(4, COLORS.sun, 1);
  bg.strokeRoundedRect(-w / 2, -32, w, 64, 30);
  c.add([bg, t]);
  c.setDepth(920);
  c.setAlpha(0);
  if (voice) audio.speak(text);
  scene.tweens.add({ targets: c, alpha: 1, duration: 160 });
  scene.time.delayedCall(1900, () => {
    scene.tweens.add({
      targets: c,
      alpha: 0,
      y: y - 28,
      duration: 280,
      onComplete: () => c.destroy(),
    });
  });
}

/** 圆点组:数学题的实物支撑 */
export function drawDots(
  scene: Phaser.Scene,
  cx: number,
  cy: number,
  n: number,
  maxW = 300,
): Phaser.GameObjects.Container {
  const c = scene.add.container(cx, cy);
  const perRow = Math.min(n, Math.max(1, Math.floor(maxW / 34)));
  const r = 13;
  const gap = 34;
  const rows = Math.ceil(n / perRow);
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / perRow);
    const col = i % perRow;
    const inRow = Math.min(perRow, n - row * perRow);
    const x = (col - (inRow - 1) / 2) * gap;
    const y = (row - (rows - 1) / 2) * gap;
    const g = scene.add.graphics();
    g.fillStyle(0xff7d9c, 1);
    g.fillCircle(x, y, r);
    g.lineStyle(3, 0xffffff, 0.85);
    g.strokeCircle(x, y, r);
    c.add(g);
  }
  return c;
}

export interface ViewportRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
  safeX: number;
}

/** 配合 Scale.EXPAND 返回当前可视区域边界，供各界面自适应撑满全屏（避开手机挖孔） */
export function viewportRect(scene: Phaser.Scene): ViewportRect {
  const cam = scene.cameras.main;
  const width = cam?.width || W;
  const height = cam?.height || H;
  const left = (W - width) / 2;
  const right = left + width;
  const top = (H - height) / 2;
  const bottom = top + height;
  const safeX = width > W + 80 ? 48 : 28;
  return { left, right, top, bottom, width, height, safeX };
}

/** 配合 Phaser.Scale.EXPAND 居中摄像机，并在离场时统一停掉旧语音、防串音 */
export function fitViewportCamera(scene: Phaser.Scene): void {
  const sync = () => {
    const cam = scene.cameras.main;
    if (cam) cam.setScroll((W - cam.width) / 2, (H - cam.height) / 2);
  };
  sync();
  scene.scale.on('resize', sync);
  scene.events.once('shutdown', () => {
    scene.scale.off('resize', sync);
    audio.stopVoice();
  });
}

/** 共用绘本蓝天白云绿草坡背景（向四周全景延展，20:9 手机与 4:3 平板全满屏无黑边） */
export function drawStorybookBg(scene: Phaser.Scene, grassY = 520): void {
  fitViewportCamera(scene);
  const g = scene.add.graphics();
  g.fillGradientStyle(0x69bfff, 0x69bfff, 0xbbe7ff, 0xbbe7ff, 1);
  g.fillRect(-700, -400, W + 1400, grassY + 420);

  // 暖阳
  g.fillStyle(0xffe066, 0.3);
  g.fillCircle(120, 96, 76);
  g.fillStyle(0xffd23f, 1);
  g.fillCircle(120, 96, 46);

  // 软绵白云（含左右超宽屏延展区）
  const clouds = [
    { x: -180, y: 110, s: 1.0 },
    { x: 320, y: 92, s: 1.0 },
    { x: 760, y: 68, s: 0.85 },
    { x: 1090, y: 120, s: 1.1 },
    { x: 1440, y: 96, s: 0.95 },
  ];
  for (const cl of clouds) {
    g.fillStyle(0xffffff, 0.85);
    g.fillCircle(cl.x, cl.y, 28 * cl.s);
    g.fillCircle(cl.x - 26 * cl.s, cl.y + 8 * cl.s, 21 * cl.s);
    g.fillCircle(cl.x + 28 * cl.s, cl.y + 8 * cl.s, 22 * cl.s);
    g.fillRoundedRect(cl.x - 36 * cl.s, cl.y + 4 * cl.s, 72 * cl.s, 24 * cl.s, 12);
  }

  // 远山绿坡
  g.fillStyle(0x88d468, 1);
  g.fillEllipse(-260, grassY + 18, 720, 190);
  g.fillEllipse(260, grassY + 10, 620, 180);
  g.fillEllipse(980, grassY + 16, 740, 200);
  g.fillEllipse(1540, grassY + 18, 720, 190);

  // 前景草坪
  g.fillStyle(0x6ec946, 1);
  g.fillRect(-700, grassY, W + 1400, H - grassY + 500);
  g.fillStyle(0x96df5d, 1);
  g.fillRect(-700, grassY, W + 1400, 14);
}

export interface YayaWidget {
  container: Phaser.GameObjects.Container;
  setSkin: (skin: string | null) => void;
  setMood: (mood: 'idle' | 'happy' | 'think') => void;
}

/** 陪伴吉祥物「小芽芽」，支持换装与表情切换 */
export function createYaya(
  scene: Phaser.Scene,
  x: number,
  y: number,
  skin: string | null,
  scale = 0.9,
): YayaWidget {
  const c = scene.add.container(x, y);
  const body = addArt(scene, 0, 0, YAYA_KEYS.idle).setScale(scale * 0.55);
  const hat = emojiText(scene, 0, -70 * scale, '', 52 * scale);
  c.add([body, hat]);

  const setSkin = (nextSkin: string | null) => {
    const meta = skinMeta(nextSkin);
    if (!meta) {
      hat.setVisible(false);
      return;
    }
    hat.setText(meta.id);
    hat.setFontSize(`${meta.size * scale}px`);
    hat.setPosition(meta.dx * scale, meta.dy * scale);
    hat.setVisible(true);
  };
  const setMood = (mood: 'idle' | 'happy' | 'think') => {
    setArt(body, YAYA_KEYS[mood]);
  };
  setSkin(skin);

  scene.tweens.add({
    targets: c,
    y: y - 6,
    duration: 1100,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.inOut',
  });

  return { container: c, setSkin, setMood };
}
