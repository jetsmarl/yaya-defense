import type { PlantId } from '../data/plants';
import { PAL, TAU, css, darken, lighten, mix } from './palette';
import { CX, CY, GROUND_Y, type DrawFn } from './spec';
import {
  blush, capsule, contactShadow, dome, eye, leaf, membrane, petals,
  smile, sphere, star, stripe, triangle, type Ctx,
} from './volume';

/**
 * 46 种植物的立体贴图。
 *
 * 全部代码绘制,零外部图片/字体/网络资源。逻辑画布 128×128(见 spec.ts),
 * 主体中心约 (64,66),接触阴影落在 GROUND_Y=112。
 *
 * 7 个参数化原型构建器 → 46 种造型:
 *   buildShooter  豆荚 + 炮管(炮管数 / 枪口形 / 头冠 / 脑袋数)
 *   buildFlower   花瓣环 + 花心(瓣数 / 瓣形 / 双头 / 杯形 / 铃形 / 月形)
 *   buildWall     肉盾(果壳 / 铁板 / 尖刺 / 果冻 / 叠层 / 瓜纹)
 *   buildMushroom 伞盖 + 菇柄(伞弧度 / 斑点 / 炮管 / 光晕 / 扇骨)
 *   buildBomb     引信 + 火花(米花簇 / 冰晶 / 火焰 / 缎带 / 埋土)
 *   buildVine     珠状藤茎 + 叶对(火炬 / 爱心 / 弹簧 / 伞 / 尖草 / 彩虹)
 *   buildStar     星形主体 + 环绕小星
 *
 * 同族之间靠轮廓区分,不是只换颜色;每株都有体积渐变主体 + 接触阴影 +
 * eye() 立体眼睛 + 高光或腮红。
 */

// ══════════════════════════ 通用零件 ══════════════════════════

/** 从土里弯弯长到主体底部的茎（带自然弧度与描边） */
function stem(ctx: Ctx, topY: number, w = 10, color = PAL.stem) {
  const y0 = GROUND_Y - 2;
  const y1 = Math.min(y0 - 6, topY);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = css(darken(color, 0.55), 0.92);
  ctx.lineWidth = w + 3.6;
  ctx.beginPath();
  ctx.moveTo(CX, y0);
  ctx.quadraticCurveTo(CX - 7, (y0 + y1) / 2, CX, y1);
  ctx.stroke();

  const g = ctx.createLinearGradient(CX - w / 2, 0, CX + w / 2, 0);
  g.addColorStop(0, css(lighten(color, 0.42)));
  g.addColorStop(0.6, css(color));
  g.addColorStop(1, css(darken(color, 0.25)));
  ctx.strokeStyle = g;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(CX, y0);
  ctx.quadraticCurveTo(CX - 7, (y0 + y1) / 2, CX, y1);
  ctx.stroke();
  ctx.restore();
}

/** 脚边四片交错饱满的卡通叶座 */
function feet(ctx: Ctx, len = 20, color = PAL.leaf, y = GROUND_Y - 3) {
  leaf(ctx, CX - 2, y - 3, len * 0.85, 6.5, Math.PI + 0.55, lighten(color, 0.14));
  leaf(ctx, CX + 2, y - 3, len * 0.85, 6.5, -0.55, lighten(color, 0.14));
  leaf(ctx, CX - 3, y, len, 7.5, Math.PI + 0.24, color);
  leaf(ctx, CX + 3, y, len, 7.5, -0.24, color);
}

interface FaceOpts {
  look?: number;
  happy?: boolean;
  closed?: boolean;
  /** 眼睛半径占主体半径的比例,默认 0.34 */
  eyeScale?: number;
  mouth?: boolean;
  cheek?: boolean;
  eyeColor?: number;
}

/** 一张萌脸:大星光眼 + 俏皮小眉 + 微笑 + 粉嫩腮红 */
function face(ctx: Ctx, x: number, y: number, r: number, o: FaceOpts = {}) {
  const er = r * (o.eyeScale ?? 0.34);
  const dx = r * 0.41;
  const eo = { look: o.look ?? 0.35, happy: o.happy, closed: o.closed, color: o.eyeColor };
  eye(ctx, x - dx, y, er, eo);
  eye(ctx, x + dx, y, er, eo);

  // 俏皮小眉毛弧线
  if (!o.closed) {
    ctx.save();
    ctx.strokeStyle = css(PAL.ink, 0.72);
    ctx.lineWidth = Math.max(1.4, r * 0.08);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x - dx, y - er * 1.15, er * 0.6, Math.PI * 1.18, Math.PI * 1.82);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + dx, y - er * 1.15, er * 0.6, Math.PI * 1.18, Math.PI * 1.82);
    ctx.stroke();
    ctx.restore();
  }

  if (o.mouth !== false) smile(ctx, x, y + r * 0.5, r * 0.48, o.happy === true);
  if (o.cheek !== false) {
    blush(ctx, x - dx * 1.55, y + r * 0.34, r * 0.3);
    blush(ctx, x + dx * 1.55, y + r * 0.34, r * 0.3);
  }
}

/** 小闪光:星 + 柔光 */
function sparkle(ctx: Ctx, x: number, y: number, r: number, color = PAL.white) {
  membrane(ctx, x, y, r * 1.7, r * 1.7, 0, color, 0.35);
  star(ctx, x, y, r, 4, color);
}

/** 引信 + 火花。a = 相对竖直方向的偏角 */
function fuse(ctx: Ctx, x: number, y: number, len = 16, a = 0.45, color = PAL.brown) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  capsule(ctx, 0, -len / 2, 4.5, len, color, { vertical: true, radius: 2.2, gloss: 0.5 });
  ctx.restore();
  const tx = x + len * Math.sin(a), ty = y - len * Math.cos(a);
  membrane(ctx, tx, ty, 9, 9, 0, PAL.sun, 0.5);
  star(ctx, tx, ty, 5.5, 5, PAL.thunder);
  sparkle(ctx, tx, ty, 2.4, PAL.white);
}

/** 王冠:三个尖 + 三颗珠子 */
function crown(ctx: Ctx, x: number, y: number, w = 26) {
  for (let i = -1; i <= 1; i++) {
    const px = x + i * w * 0.36;
    triangle(ctx, px, y - 5, w * 0.34, 13, 0, PAL.gold);
    sphere(ctx, px, y - 12, 3, PAL.sun, { gloss: 1 });
  }
  capsule(ctx, x, y + 1, w, 6, PAL.gold, { radius: 3 });
}

// ══════════════════════════ 原型 1:射手 ══════════════════════════

type Muzzle = 'round' | 'needle' | 'bell' | 'glove' | 'flame' | 'coil';
type Crest = 'leaf' | 'ice' | 'flame' | 'bolt' | 'crown' | 'spring' | 'none';

interface ShooterOpts {
  color: number;
  accent?: number;
  bodyR?: number;
  squash?: number;
  /** >1 = 多头(三头芽),脑袋竖着排 */
  heads?: number;
  barrels?: number;
  barrelLen?: number;
  barrelW?: number;
  muzzle?: Muzzle;
  crest?: Crest;
  happy?: boolean;
  look?: number;
  decor?: DrawFn;
}

function muzzleTip(ctx: Ctx, x: number, y: number, w: number, kind: Muzzle, color: number) {
  switch (kind) {
    case 'round':
      // 卡通喇叭花苞炮口：外扩圆润唇缘 + 暗色深腔
      sphere(ctx, x + 2, y, w * 0.72, lighten(color, 0.14), { squash: 1.08, gloss: 0.9 });
      sphere(ctx, x + w * 0.28, y, w * 0.38, darken(color, 0.62), { gloss: 0.15, rim: 0.15, outline: false });
      break;
    case 'needle':
      capsule(ctx, x + 4, y, 12, w * 0.4, lighten(color, 0.2), { radius: w * 0.2 });
      triangle(ctx, x + 12, y, w * 0.5, 11, Math.PI / 2, PAL.cream);
      break;
    case 'bell':
      sphere(ctx, x + 2, y, w * 0.72, lighten(color, 0.25), { squash: 0.86, gloss: 0.95 });
      membrane(ctx, x + w * 0.5, y, w * 0.34, w * 0.78, 0, PAL.white, 0.6);
      sphere(ctx, x + w * 0.62, y + w * 0.5, w * 0.2, PAL.ice, { gloss: 1 });
      break;
    case 'glove':
      sphere(ctx, x + w * 0.5, y, w * 0.85, color, { gloss: 0.85 });
      stripe(ctx, x + w * 0.1, y, w * 0.3, w * 1.5, PAL.cream, 0.85);
      break;
    case 'flame':
      membrane(ctx, x + 6, y, w * 1.1, w * 1.1, 0, PAL.fire, 0.4);
      for (let i = -1; i <= 1; i++) {
        triangle(ctx, x + 6 + Math.abs(i) * 2, y + i * w * 0.4, w * 0.5, 15, Math.PI / 2,
          i === 0 ? PAL.sun : PAL.fire);
      }
      break;
    case 'coil':
      for (let i = 0; i < 3; i++) {
        sphere(ctx, x + i * 5, y + (i % 2 === 0 ? -2 : 2), w * (0.42 - i * 0.07), PAL.thunder, { gloss: 1 });
      }
      sparkle(ctx, x + 16, y, 4, PAL.white);
      break;
  }
}

function crestTop(ctx: Ctx, x: number, y: number, kind: Crest, color: number) {
  switch (kind) {
    case 'leaf':
      leaf(ctx, x - 2, y + 2, 18, 7, Math.PI + 0.75, PAL.leaf);
      leaf(ctx, x + 2, y + 2, 18, 7, -0.75, PAL.leaf);
      break;
    case 'ice':
      membrane(ctx, x, y - 4, 16, 12, 0, PAL.ice, 0.35);
      for (let i = -1; i <= 1; i++) {
        triangle(ctx, x + i * 8, y - 4 - (i === 0 ? 4 : 0), 8, i === 0 ? 20 : 14, 0, PAL.ice);
      }
      sparkle(ctx, x + 10, y - 12, 3, PAL.white);
      break;
    case 'flame':
      membrane(ctx, x, y - 6, 15, 14, 0, PAL.fire, 0.35);
      for (let i = -1; i <= 1; i++) {
        triangle(ctx, x + i * 7, y - 6 - (i === 0 ? 5 : 0), 9, i === 0 ? 22 : 15, 0,
          i === 0 ? PAL.sun : PAL.fire);
      }
      break;
    case 'bolt':
      membrane(ctx, x, y - 8, 14, 14, 0, PAL.thunder, 0.4);
      star(ctx, x, y - 9, 11, 4, PAL.thunder);
      sparkle(ctx, x - 9, y - 16, 3, PAL.white);
      break;
    case 'crown':
      crown(ctx, x, y - 4, 28);
      break;
    case 'spring':
      for (let i = 0; i < 4; i++) {
        sphere(ctx, x + (i % 2 === 0 ? -4 : 4), y - 4 - i * 5, 4 - i * 0.4, lighten(color, 0.2), { gloss: 1 });
      }
      sparkle(ctx, x, y - 24, 3, PAL.white);
      break;
    case 'none':
      break;
  }
}

function buildShooter(ctx: Ctx, o: ShooterOpts) {
  const bodyR = o.bodyR ?? 23;
  const heads = o.heads ?? 1;
  const barrels = o.barrels ?? 1;
  const bl = o.barrelLen ?? 20;
  const bw = o.barrelW ?? 12;
  const accent = o.accent ?? darken(o.color, 0.18);
  const muzzle = o.muzzle ?? 'round';
  const multi = heads > 1;
  const r = multi ? bodyR * 0.66 : bodyR;
  const gap = 26;

  contactShadow(ctx, CX, GROUND_Y, bodyR * 1.2, 7);
  stem(ctx, CY + (multi ? gap : r * 0.55), multi ? 9 : 11);
  feet(ctx, multi ? 17 : 21);

  for (let i = 0; i < heads; i++) {
    const hy = CY + (i - (heads - 1) / 2) * (multi ? gap : 0);
    // 炮管先画,让豆荚压在管根上,接缝更自然
    for (let b = 0; b < barrels; b++) {
      const by = hy + (b - (barrels - 1) / 2) * bw * 0.98 - 2;
      const bx = CX + r * 0.72;
      capsule(ctx, bx + bl / 2, by, bl + 6, bw, accent, { radius: bw / 2, gloss: 0.75 });
      muzzleTip(ctx, bx + bl, by, bw, muzzle, accent);
    }
    // 脑后标志性俏皮小芽叶
    leaf(ctx, CX - r * 0.78, hy - r * 0.25, 14, 5.5, Math.PI - 0.35, lighten(o.color, 0.18));
    sphere(ctx, CX, hy, r, o.color, { squash: o.squash ?? 1, gloss: 0.85, rim: 0.5 });
    if (i === 0) crestTop(ctx, CX, hy - r * 0.92, o.crest ?? 'leaf', o.color);
    face(ctx, CX + r * 0.08, hy - r * 0.04, r, {
      happy: o.happy, look: o.look ?? 0.5, eyeScale: multi ? 0.34 : 0.3,
    });
  }
  o.decor?.(ctx);
}

// ══════════════════════════ 原型 2:花 ══════════════════════════

type PetalShape = 'round' | 'point' | 'cup' | 'bell' | 'star' | 'double' | 'moon';

interface FlowerOpts {
  color: number;
  center?: number;
  count?: number;
  petalLen?: number;
  petalWid?: number;
  phase?: number;
  shape?: PetalShape;
  heads?: number;
  centerR?: number;
  happy?: boolean;
  decor?: DrawFn;
}

function petalRing(ctx: Ctx, x: number, y: number, R: number, o: FlowerOpts) {
  const n = o.count ?? 8;
  const shape = o.shape ?? 'round';
  const len = o.petalLen ?? R * 0.62;
  const wid = o.petalWid ?? R * 0.32;
  const phase = o.phase ?? 0;
  if (shape === 'point') {
    for (let i = 0; i < n; i++) {
      const a = phase + (i / n) * TAU;
      triangle(ctx, x + Math.cos(a) * R * 0.78, y + Math.sin(a) * R * 0.78,
        wid * 2.1, len * 1.9, a + Math.PI / 2, o.color);
    }
    petals(ctx, x, y, R * 0.82, n, lighten(o.color, 0.18), { len: len * 0.7, wid: wid * 0.8, phase });
    return;
  }
  if (shape === 'double') {
    petals(ctx, x, y, R, n, darken(o.color, 0.12), { len, wid, phase: phase + Math.PI / n });
    petals(ctx, x, y, R * 0.9, n, o.color, { len: len * 0.9, wid, phase });
    return;
  }
  if (shape === 'moon') {
    petals(ctx, x, y, R, n, o.color, { len: len * 1.05, wid: wid * 0.7, phase });
    return;
  }
  petals(ctx, x, y, R, n, o.color, { len, wid, phase });
}

function buildFlower(ctx: Ctx, o: FlowerOpts) {
  const R = 27;
  const cr = o.centerR ?? 17;
  const center = o.center ?? PAL.gold;
  const two = (o.heads ?? 1) > 1;
  const heads = o.heads ?? 1;
  const shape = o.shape ?? 'round';

  contactShadow(ctx, CX, GROUND_Y, 30, 7);
  stem(ctx, CY + 12, 11);
  feet(ctx, 22);
  leaf(ctx, CX - 5, GROUND_Y - 20, 20, 8, Math.PI + 0.5, PAL.leaf);
  leaf(ctx, CX + 5, GROUND_Y - 26, 18, 7, -0.5, PAL.leaf);

  for (let i = 0; i < (two ? heads : 1); i++) {
    const hx = two ? CX + (i === 0 ? -19 : 19) : CX;
    const hy = two ? CY - 4 + (i === 0 ? 4 : -4) : CY - 4;
    const rr = two ? R * 0.74 : R;
    const ccr = two ? cr * 0.78 : cr;

    petalRing(ctx, hx, hy, rr, o);

    if (shape === 'cup') {
      // 杯身:把圆顶翻过来当下半杯
      ctx.save();
      ctx.translate(hx, hy + 6);
      ctx.rotate(Math.PI);
      dome(ctx, 0, 0, ccr * 2.5, ccr * 1.5, center);
      ctx.restore();
      sphere(ctx, hx, hy - 2, ccr * 0.8, lighten(center, 0.25), { squash: 0.7, gloss: 1 });
    } else if (shape === 'bell') {
      dome(ctx, hx, hy + ccr * 0.9, ccr * 2.4, ccr * 1.7, center);
      sphere(ctx, hx, hy + ccr * 1.1, ccr * 0.34, darken(center, 0.25), { gloss: 1 });
      capsule(ctx, hx, hy - ccr * 0.9, 5, 10, PAL.stem, { vertical: true, radius: 2.5 });
    } else if (shape === 'star') {
      sphere(ctx, hx, hy, ccr * 1.05, center, { gloss: 0.9 });
      star(ctx, hx, hy, ccr * 1.5, 5, lighten(center, 0.15));
    } else if (shape === 'moon') {
      sphere(ctx, hx, hy, ccr * 1.25, lighten(center, 0.4), { gloss: 0.95, rim: 0.55 });
      // 月坑:三颗小暗球,读起来就是月亮
      sphere(ctx, hx - ccr * 0.5, hy - ccr * 0.45, ccr * 0.22, darken(center, 0.18), { gloss: 0.4 });
      sphere(ctx, hx + ccr * 0.55, hy + ccr * 0.1, ccr * 0.16, darken(center, 0.18), { gloss: 0.4 });
      sphere(ctx, hx - ccr * 0.1, hy + ccr * 0.6, ccr * 0.13, darken(center, 0.18), { gloss: 0.4 });
    } else {
      sphere(ctx, hx, hy, ccr, center, { gloss: 0.9, rim: 0.5 });
    }
    face(ctx, hx, hy + (shape === 'bell' ? ccr * 0.2 : 0), ccr, {
      happy: o.happy ?? true, look: 0.2, eyeScale: 0.34,
    });
  }
  o.decor?.(ctx);
}

// ══════════════════════════ 原型 3:墙 ══════════════════════════

type WallShape = 'nut' | 'iron' | 'spike' | 'jelly' | 'tall' | 'melon';

interface WallOpts {
  color: number;
  shape?: WallShape;
  spikes?: number;
  plates?: number;
  happy?: boolean;
  decor?: DrawFn;
}

function buildWall(ctx: Ctx, o: WallOpts) {
  const shape = o.shape ?? 'nut';
  const c = o.color;
  contactShadow(ctx, CX, GROUND_Y, 34, 8);

  if (shape === 'tall') {
    sphere(ctx, CX, CY + 24, 23, darken(c, 0.1), { squash: 0.92 });
    capsule(ctx, CX, CY + 4, 20, 34, c, { vertical: true, radius: 9 });
    sphere(ctx, CX, CY - 16, 21, c, { gloss: 0.85 });
    leaf(ctx, CX - 4, CY - 34, 15, 6, Math.PI + 0.8, PAL.leaf);
    leaf(ctx, CX + 4, CY - 34, 15, 6, -0.8, PAL.leaf);
    face(ctx, CX, CY - 16, 21, { happy: o.happy, look: 0.2 });
    stripe(ctx, CX, CY + 26, 30, 5, darken(c, 0.3), 0.5);
    o.decor?.(ctx);
    return;
  }

  if (shape === 'jelly') {
    capsule(ctx, CX, CY + 12, 58, 54, c, { radius: 20, gloss: 0.9 });
    membrane(ctx, CX - 12, CY - 2, 16, 11, -0.5, PAL.white, 0.5);
    stripe(ctx, CX, CY + 30, 44, 6, lighten(c, 0.35), 0.6);
    sphere(ctx, CX + 16, CY + 22, 5, lighten(c, 0.4), { gloss: 1 });
    face(ctx, CX, CY + 8, 24, { happy: true, look: 0.15 });
    o.decor?.(ctx);
    return;
  }

  if (shape === 'spike') {
    const n = o.spikes ?? 12;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      triangle(ctx, CX + Math.cos(a) * 29, CY + 8 + Math.sin(a) * 27,
        10, 18, a + Math.PI / 2, lighten(c, 0.25));
    }
  }

  if (shape === 'melon') {
    sphere(ctx, CX, CY + 10, 32, c, { squash: 0.84, gloss: 0.8, rim: 0.5 });
    for (let i = -1; i <= 1; i++) {
      stripe(ctx, CX + i * 15, CY + 10, 5, 44 - Math.abs(i) * 10, darken(c, 0.3), 0.55);
    }
    // 张开的抱抱叶
    leaf(ctx, CX - 26, CY + 20, 26, 11, Math.PI + 0.15, PAL.leaf);
    leaf(ctx, CX + 26, CY + 20, 26, 11, -0.15, PAL.leaf);
    capsule(ctx, CX, CY - 20, 6, 12, PAL.stem, { vertical: true, radius: 3 });
    leaf(ctx, CX + 2, CY - 24, 16, 7, -0.9, PAL.leaf);
    face(ctx, CX, CY + 8, 26, { happy: true, look: 0.1 });
    o.decor?.(ctx);
    return;
  }

  // nut / iron / spike 共用圆果主体
  sphere(ctx, CX, CY + 8, 30, c, { squash: 0.96, gloss: 0.8, rim: 0.5 });
  if (shape === 'iron') {
    const n = o.plates ?? 3;
    for (let i = 0; i < n; i++) {
      const py = CY - 10 + i * 18;
      capsule(ctx, CX, py, 54 - i * 4, 9, PAL.iron, { radius: 4.5, gloss: 0.95 });
      sphere(ctx, CX - 22 + i * 2, py, 2.6, lighten(PAL.iron, 0.5), { gloss: 1 });
      sphere(ctx, CX + 22 - i * 2, py, 2.6, lighten(PAL.iron, 0.5), { gloss: 1 });
    }
  } else {
    // 果壳缝 + 顶部小芽
    stripe(ctx, CX, CY + 26, 34, 5, darken(c, 0.32), 0.45);
    capsule(ctx, CX, CY - 22, 5, 12, PAL.stem, { vertical: true, radius: 2.5 });
    leaf(ctx, CX + 2, CY - 26, 15, 6, -0.85, PAL.leaf);
  }
  face(ctx, CX, CY + 6, 26, { happy: o.happy, look: 0.15, eyeScale: 0.28 });
  o.decor?.(ctx);
}

// ══════════════════════════ 原型 4:菇 ══════════════════════════

type CapShape = 'round' | 'flat' | 'tall' | 'bell' | 'fan';

interface MushroomOpts {
  color: number;
  cap?: CapShape;
  capW?: number;
  capH?: number;
  spots?: number;
  barrels?: number;
  /** 光晕强度 0..1 */
  glow?: number;
  stemColor?: number;
  closed?: boolean;
  happy?: boolean;
  decor?: DrawFn;
}

function buildMushroom(ctx: Ctx, o: MushroomOpts) {
  const cap = o.cap ?? 'round';
  const w = o.capW ?? (cap === 'flat' ? 60 : cap === 'tall' ? 42 : cap === 'fan' ? 62 : 52);
  const h = o.capH ?? (cap === 'flat' ? 20 : cap === 'tall' ? 34 : cap === 'bell' ? 32 : 27);
  const capY = CY + 4;
  const stemColor = o.stemColor ?? PAL.cream;

  contactShadow(ctx, CX, GROUND_Y, w * 0.5, 7);
  if (o.glow) {
    membrane(ctx, CX, capY - h * 0.3, w * 0.8, h * 1.5, 0, o.color, 0.28 * o.glow + 0.12);
  }
  capsule(ctx, CX, (capY + GROUND_Y) / 2 + 2, 26, GROUND_Y - capY + 4, stemColor,
    { vertical: true, radius: 12, gloss: 0.65 });
  feet(ctx, 16, PAL.leaf);

  // 伞盖
  dome(ctx, CX, capY, w, h, o.color);
  if (cap === 'bell') {
    membrane(ctx, CX, capY + 2, w * 0.52, 7, 0, darken(o.color, 0.2), 0.55);
  }
  if (cap === 'fan') {
    for (let i = -2; i <= 2; i++) {
      triangle(ctx, CX + i * (w * 0.19), capY - h * 0.35, 8, h * 0.9, i * 0.22, lighten(o.color, 0.3));
    }
    membrane(ctx, CX + w * 0.5, capY - 6, 16, 8, -0.3, PAL.white, 0.4);
    membrane(ctx, CX + w * 0.62, capY + 4, 12, 6, -0.3, PAL.white, 0.3);
  }
  const spots = o.spots ?? 3;
  for (let i = 0; i < spots; i++) {
    const t = spots === 1 ? 0.5 : i / (spots - 1);
    const sx = CX + (t - 0.5) * w * 0.66;
    const sy = capY - h * (0.42 + (i % 2) * 0.22);
    sphere(ctx, sx, sy, 4.5 - (i % 2) * 1.2, lighten(o.color, 0.62), { gloss: 0.9, rim: 0.2 });
  }
  // 连发菇的炮管
  const barrels = o.barrels ?? 0;
  for (let i = 0; i < barrels; i++) {
    const by = capY - h * 0.5 + i * 7;
    capsule(ctx, CX + w * 0.42 + 8, by, 20, 6, darken(o.color, 0.3), { radius: 3 });
    sphere(ctx, CX + w * 0.42 + 18, by, 3.4, darken(o.color, 0.55), { gloss: 0.6 });
  }
  face(ctx, CX, CY + 26, 17, {
    happy: o.happy, closed: o.closed, look: 0.25, eyeScale: 0.36,
    cheek: true,
  });
  o.decor?.(ctx);
}

// ══════════════════════════ 原型 5:炸弹 ══════════════════════════

interface BombOpts {
  color: number;
  r?: number;
  /** >0 = 米花簇,画成一团小球 */
  kernels?: number;
  crystals?: number;
  flames?: number;
  ribbon?: boolean;
  doubleFuse?: boolean;
  buried?: boolean;
  happy?: boolean;
  decor?: DrawFn;
}

function buildBomb(ctx: Ctx, o: BombOpts) {
  const r = o.r ?? 26;
  const by = o.buried ? GROUND_Y - 20 : CY + 10;
  contactShadow(ctx, CX, GROUND_Y, r * 1.25, 8);

  if (o.buried) {
    sphere(ctx, CX, by, 21, o.color, { gloss: 0.85 });
    face(ctx, CX, by - 4, 19, { happy: true, look: 0.2, eyeScale: 0.32 });
    // 土堆盖住下半颗,只露出脑袋和引信
    dome(ctx, CX, GROUND_Y + 5, 68, 17, PAL.brown);
    sphere(ctx, CX - 24, GROUND_Y - 2, 4, darken(PAL.brown, 0.2), { gloss: 0.7 });
    sphere(ctx, CX + 22, GROUND_Y, 3, lighten(PAL.brown, 0.25), { gloss: 0.7 });
    fuse(ctx, CX + 2, by - 19, 15, 0.35);
    o.decor?.(ctx);
    return;
  }

  const kernels = o.kernels ?? 0;
  if (kernels > 0) {
    for (let i = 0; i < kernels; i++) {
      const a = (i / kernels) * TAU + 0.4;
      sphere(ctx, CX + Math.cos(a) * r * 0.52, by + Math.sin(a) * r * 0.46,
        r * 0.56, i % 2 === 0 ? lighten(o.color, 0.45) : o.color, { gloss: 0.95, rim: 0.5 });
    }
    sphere(ctx, CX, by, r * 0.72, lighten(o.color, 0.2), { gloss: 0.95 });
  } else {
    sphere(ctx, CX, by, r, o.color, { gloss: 0.9, rim: 0.55 });
  }

  const crystals = o.crystals ?? 0;
  for (let i = 0; i < crystals; i++) {
    const a = (i / crystals) * TAU;
    triangle(ctx, CX + Math.cos(a) * r * 0.95, by + Math.sin(a) * r * 0.9,
      9, 16, a + Math.PI / 2, PAL.ice);
  }
  if (crystals > 0) membrane(ctx, CX, by, r * 1.3, r * 1.3, 0, PAL.ice, 0.28);

  const flames = o.flames ?? 0;
  if (flames > 0) {
    membrane(ctx, CX, by - r * 0.7, r * 1.2, r * 0.9, 0, PAL.fire, 0.35);
    for (let i = 0; i < flames; i++) {
      const t = i / (flames - 1) - 0.5;
      triangle(ctx, CX + t * r * 1.3, by - r * 0.75 - (1 - Math.abs(t) * 2) * 6,
        10, 20 - Math.abs(t) * 12, t * 0.5, i % 2 === 0 ? PAL.sun : PAL.fire);
    }
  }

  if (o.ribbon) {
    stripe(ctx, CX, by, r * 2.05, 8, PAL.cream, 0.9);
    stripe(ctx, CX, by, 8, r * 2.05, PAL.cream, 0.9);
    membrane(ctx, CX - 9, by - r * 0.95, 10, 7, -0.5, PAL.pink, 0.85);
    membrane(ctx, CX + 9, by - r * 0.95, 10, 7, 0.5, PAL.pink, 0.85);
    sphere(ctx, CX, by - r * 0.95, 4, PAL.sun, { gloss: 1 });
  }

  face(ctx, CX, by + r * 0.12, r * 0.82, { happy: o.happy ?? true, look: 0.2, eyeScale: 0.32 });
  fuse(ctx, CX + 3, by - r * 0.92, 16, 0.45);
  if (o.doubleFuse) fuse(ctx, CX - 8, by - r * 0.86, 13, -0.5);
  o.decor?.(ctx);
}

// ══════════════════════════ 原型 6:藤 ══════════════════════════

type VineTop = 'flame' | 'heart' | 'spring' | 'umbrella' | 'spikes' | 'rainbow';

interface VineOpts {
  color: number;
  top?: VineTop;
  leafPairs?: number;
  /** 藤茎珠子数 */
  beads?: number;
  happy?: boolean;
  decor?: DrawFn;
}

function buildVine(ctx: Ctx, o: VineOpts) {
  const top = o.top ?? 'heart';
  const beads = o.beads ?? 7;
  const pairs = o.leafPairs ?? 2;
  const topY = top === 'umbrella' ? CY - 2 : top === 'spikes' ? CY + 22 : CY + 6;
  const baseY = GROUND_Y - 4;

  contactShadow(ctx, CX, GROUND_Y, 28, 7);
  // 珠状藤茎:沿正弦曲线摆一串小球,天然有体积
  for (let i = 0; i < beads; i++) {
    const t = i / (beads - 1);
    const y = baseY + (topY - baseY) * t;
    const x = CX + Math.sin(t * Math.PI * 1.6) * 7;
    sphere(ctx, x, y, 6.5 - t * 1.5, o.color, { gloss: 0.85, rim: 0.5 });
  }
  for (let i = 0; i < pairs; i++) {
    const t = 0.25 + i * 0.3;
    const y = baseY + (topY - baseY) * t;
    const x = CX + Math.sin(t * Math.PI * 1.6) * 7;
    leaf(ctx, x - 3, y, 20 - i * 3, 8, Math.PI + 0.4 + i * 0.15, PAL.leaf);
    leaf(ctx, x + 3, y - 4, 18 - i * 3, 7, -0.4 - i * 0.15, PAL.leaf);
  }

  const bulbY = top === 'spikes' ? CY + 26 : top === 'umbrella' ? CY + 30 : CY + 12;
  const bulbR = top === 'spikes' ? 16 : 15;

  switch (top) {
    case 'flame': {
      capsule(ctx, CX, CY - 6, 16, 26, PAL.brown, { vertical: true, radius: 7, gloss: 0.7 });
      membrane(ctx, CX, CY - 26, 22, 24, 0, PAL.fire, 0.4);
      triangle(ctx, CX - 8, CY - 22, 13, 24, -0.2, PAL.fire);
      triangle(ctx, CX + 8, CY - 22, 13, 24, 0.2, PAL.fire);
      triangle(ctx, CX, CY - 30, 15, 34, 0, PAL.sun);
      sparkle(ctx, CX + 12, CY - 40, 4, PAL.white);
      break;
    }
    case 'heart': {
      const hy = CY - 12;
      membrane(ctx, CX, hy, 26, 24, 0, PAL.pink, 0.3);
      sphere(ctx, CX - 9, hy - 4, 12, PAL.pink, { gloss: 0.95 });
      sphere(ctx, CX + 9, hy - 4, 12, PAL.pink, { gloss: 0.95 });
      triangle(ctx, CX, hy + 10, 30, 24, Math.PI, PAL.pink);
      sparkle(ctx, CX - 14, hy - 14, 3.5, PAL.white);
      // 十字绷带:治疗的语义
      stripe(ctx, CX + 20, hy + 12, 14, 5, PAL.white, 0.9);
      stripe(ctx, CX + 20, hy + 12, 5, 14, PAL.white, 0.9);
      break;
    }
    case 'spring': {
      for (let i = 0; i < 5; i++) {
        sphere(ctx, CX + (i % 2 === 0 ? -7 : 7), CY - 4 - i * 7, 5.5 - i * 0.3,
          lighten(o.color, 0.15), { gloss: 1 });
      }
      leaf(ctx, CX - 2, CY - 40, 30, 13, -0.55, PAL.leaf);
      leaf(ctx, CX + 2, CY - 38, 24, 11, Math.PI + 0.55, PAL.leaf);
      sparkle(ctx, CX + 18, CY - 44, 3.5, PAL.white);
      break;
    }
    case 'umbrella': {
      dome(ctx, CX, CY - 2, 78, 32, o.color);
      for (let i = -2; i <= 2; i++) {
        triangle(ctx, CX + i * 16, CY - 8, 7, 22, i * 0.2, lighten(o.color, 0.28));
      }
      membrane(ctx, CX, CY - 2, 39, 6, 0, darken(o.color, 0.25), 0.5);
      capsule(ctx, CX, CY + 16, 7, 34, PAL.stem, { vertical: true, radius: 3.5 });
      sparkle(ctx, CX - 26, CY - 24, 4, PAL.white);
      break;
    }
    case 'spikes': {
      for (let i = -3; i <= 3; i++) {
        const hh = 40 - Math.abs(i) * 7;
        triangle(ctx, CX + i * 11, GROUND_Y - 8 - hh / 2, 11, hh, i * 0.16,
          i % 2 === 0 ? o.color : lighten(o.color, 0.2));
      }
      membrane(ctx, CX, GROUND_Y - 6, 40, 8, 0, darken(o.color, 0.2), 0.4);
      break;
    }
    case 'rainbow': {
      const bands = [PAL.fire, PAL.sun, PAL.leaf, PAL.water];
      for (let i = 0; i < bands.length; i++) {
        dome(ctx, CX, CY + 12, 74 - i * 15, 36 - i * 7, bands[i]);
      }
      membrane(ctx, CX, CY - 16, 30, 12, 0, PAL.white, 0.25);
      sparkle(ctx, CX + 30, CY - 6, 4, PAL.white);
      sparkle(ctx, CX - 30, CY - 2, 3, PAL.white);
      break;
    }
  }

  sphere(ctx, CX, bulbY, bulbR, lighten(o.color, 0.12), { gloss: 0.9, rim: 0.5 });
  face(ctx, CX, bulbY, bulbR, { happy: o.happy ?? true, look: 0.2, eyeScale: 0.36 });
  o.decor?.(ctx);
}

// ══════════════════════════ 原型 7:星 ══════════════════════════

interface StarOpts {
  color: number;
  points?: number;
  r?: number;
  orbit?: number;
  happy?: boolean;
  decor?: DrawFn;
}

function buildStar(ctx: Ctx, o: StarOpts) {
  const r = o.r ?? 31;
  const pts = o.points ?? 5;
  const cy = CY + 6;
  contactShadow(ctx, CX, GROUND_Y, r * 0.95, 7);
  stem(ctx, cy + r * 0.5, 9, PAL.stem);
  feet(ctx, 18);
  membrane(ctx, CX, cy, r * 1.35, r * 1.35, 0, o.color, 0.3);
  sphere(ctx, CX, cy, r * 0.74, o.color, { gloss: 0.9, rim: 0.55 });
  star(ctx, CX, cy, r, pts, o.color);
  sphere(ctx, CX, cy, r * 0.5, lighten(o.color, 0.3), { gloss: 0.95, rim: 0.4 });
  const orbit = o.orbit ?? 3;
  for (let i = 0; i < orbit; i++) {
    const a = -0.6 + (i / orbit) * TAU;
    sparkle(ctx, CX + Math.cos(a) * r * 1.25, cy + Math.sin(a) * r * 1.1, 4 - i * 0.4, PAL.white);
  }
  face(ctx, CX, cy, r * 0.5, { happy: o.happy ?? true, look: 0.15, eyeScale: 0.42 });
  o.decor?.(ctx);
}

// ══════════════════════════ 46 种造型 ══════════════════════════

export const PLANT_DRAWERS: Record<PlantId, DrawFn> = {
  // ── 射手系 12:炮管数 / 枪口 / 头冠 各不相同 ──
  peasprout: (c) => buildShooter(c, { color: 0x6abe30, crest: 'leaf' }),
  twinbean: (c) => buildShooter(c, {
    color: 0x3fa34d, barrels: 2, barrelW: 11, bodyR: 24, crest: 'leaf',
  }),
  tribud: (c) => buildShooter(c, {
    color: 0x7ac943, heads: 3, bodyR: 23, barrelLen: 16, barrelW: 9, crest: 'leaf',
  }),
  icebean: (c) => buildShooter(c, {
    color: 0x66d9ef, accent: 0x3fa9d8, crest: 'ice',
    decor: (g) => membrane(g, CX, CY, 34, 32, 0, PAL.ice, 0.22),
  }),
  frostbell: (c) => buildShooter(c, {
    color: 0x9fe8ff, accent: 0x6fc8e8, muzzle: 'bell', crest: 'ice', bodyR: 22,
  }),
  skewerbean: (c) => buildShooter(c, {
    color: 0x8fd14f, muzzle: 'needle', barrelLen: 24, barrelW: 9, bodyR: 21, crest: 'none',
    decor: (g) => leaf(g, CX - 6, CY - 20, 17, 6, Math.PI + 0.8, PAL.leaf),
  }),
  firebean: (c) => buildShooter(c, {
    color: 0xff7a3d, accent: 0xd94f2b, muzzle: 'flame', crest: 'flame',
  }),
  voltbean: (c) => buildShooter(c, {
    color: 0xffe14d, accent: 0xd9a520, muzzle: 'coil', crest: 'bolt',
  }),
  bouncebean: (c) => buildShooter(c, {
    color: 0xff8fb8, accent: 0xe06a96, crest: 'spring',
    decor: (g) => {
      sphere(g, CX + 40, CY + 26, 6, PAL.pink, { gloss: 1 });
      sphere(g, CX + 50, CY + 6, 4, lighten(PAL.pink, 0.3), { gloss: 1 });
    },
  }),
  punchbean: (c) => buildShooter(c, {
    color: 0xe8613c, accent: 0xb8402a, muzzle: 'glove', barrelLen: 14, bodyR: 24, crest: 'none',
    decor: (g) => stripe(g, CX, CY - 22, 30, 6, PAL.cream, 0.85),
  }),
  longbean: (c) => buildShooter(c, {
    color: 0x2f7a26, accent: 0x245c1c, muzzle: 'needle', barrelLen: 30, barrelW: 10,
    bodyR: 21, crest: 'leaf',
  }),
  crownbean: (c) => buildShooter(c, {
    color: 0xffb020, accent: 0xd08a10, barrels: 3, barrelW: 10, barrelLen: 18,
    bodyR: 25, crest: 'crown', happy: true,
  }),

  // ── 产能花系 8:瓣数 / 瓣形 / 花心 各不相同 ──
  sunbean: (c) => buildFlower(c, { color: 0xffd23f, center: PAL.gold, count: 8 }),
  dewdrop: (c) => buildFlower(c, {
    color: 0x7fd8f7, center: PAL.white, count: 6, petalWid: 10,
    decor: (g) => {
      membrane(g, CX - 22, CY - 20, 6, 7, 0, PAL.white, 0.8);
      membrane(g, CX + 20, CY - 24, 5, 6, 0, PAL.white, 0.75);
      sparkle(g, CX + 24, CY + 14, 3, PAL.white);
    },
  }),
  honeycup: (c) => buildFlower(c, {
    color: 0xffc93c, center: PAL.gold, count: 5, shape: 'cup', centerR: 18,
    decor: (g) => sphere(g, CX + 16, CY + 16, 5, PAL.gold, { gloss: 1 }),
  }),
  goldbell: (c) => buildFlower(c, {
    color: 0xffb020, center: PAL.gold, count: 6, shape: 'bell', centerR: 18,
    petalLen: 13, petalWid: 7,
  }),
  moonflower: (c) => buildFlower(c, {
    color: 0x6f7fd0, center: 0xdfe6ff, count: 5, shape: 'moon', centerR: 17,
    petalLen: 19, petalWid: 8,
    decor: (g) => {
      sparkle(g, CX - 28, CY - 26, 4, PAL.white);
      sparkle(g, CX + 30, CY + 16, 3, PAL.white);
    },
  }),
  twinsun: (c) => buildFlower(c, {
    color: 0xffd23f, center: PAL.gold, count: 8, heads: 2, centerR: 16,
  }),
  goldsun: (c) => buildFlower(c, {
    color: 0xffe14d, center: PAL.gold, count: 12, shape: 'double', centerR: 20,
    decor: (g) => crown(g, CX, CY - 34, 30),
  }),
  wishbloom: (c) => buildFlower(c, {
    color: 0xb07cf0, center: PAL.magic, count: 6, shape: 'star', centerR: 15,
    decor: (g) => {
      sparkle(g, CX - 30, CY - 22, 4, PAL.white);
      sparkle(g, CX + 28, CY - 28, 3.5, PAL.sun);
      sparkle(g, CX + 32, CY + 18, 3, PAL.white);
    },
  }),

  // ── 墙系 6:外壳 / 尖刺 / 叠层 / 瓜纹 ──
  stonewall: (c) => buildWall(c, { color: 0xc8a165, shape: 'nut' }),
  ironwall: (c) => buildWall(c, { color: 0x8f9aa4, shape: 'iron', plates: 3 }),
  thornnut: (c) => buildWall(c, { color: 0x8a6f3a, shape: 'spike', spikes: 12 }),
  jellyblock: (c) => buildWall(c, { color: 0xff8fb8, shape: 'jelly' }),
  tallnut: (c) => buildWall(c, { color: 0xb07a45, shape: 'tall' }),
  hugmelon: (c) => buildWall(c, { color: 0x4fae3a, shape: 'melon' }),

  // ── 菇系 6:伞盖弧度 / 斑点 / 炮管 / 光晕 / 扇骨 ──
  puffshroom: (c) => buildMushroom(c, {
    color: 0xd9a7e8, cap: 'round', capW: 44, capH: 24, spots: 3,
  }),
  gatlingpea: (c) => buildMushroom(c, {
    color: 0x9b5de5, cap: 'flat', capW: 58, capH: 20, spots: 2, barrels: 4, happy: true,
  }),
  sleepshroom: (c) => buildMushroom(c, {
    color: 0x7f6fd0, cap: 'bell', capW: 46, capH: 32, spots: 0, closed: true,
    decor: (g) => {
      membrane(g, CX + 26, CY - 26, 7, 6, 0, PAL.white, 0.6);
      membrane(g, CX + 34, CY - 38, 5, 4.5, 0, PAL.white, 0.5);
      membrane(g, CX + 40, CY - 48, 3.5, 3, 0, PAL.white, 0.4);
    },
  }),
  glowshroom: (c) => buildMushroom(c, {
    color: 0x7ff0c0, cap: 'tall', capW: 42, capH: 34, spots: 4, glow: 1,
    decor: (g) => sparkle(g, CX + 24, CY - 30, 4, PAL.white),
  }),
  healshroom: (c) => buildMushroom(c, {
    color: 0xffb3d0, cap: 'round', capW: 54, capH: 28, spots: 2, happy: true,
    decor: (g) => {
      stripe(g, CX, CY - 12, 20, 6, PAL.white, 0.95);
      stripe(g, CX, CY - 12, 6, 20, PAL.white, 0.95);
    },
  }),
  fanfungus: (c) => buildMushroom(c, {
    color: 0x9fd8c0, cap: 'fan', capW: 62, capH: 26, spots: 0,
    decor: (g) => {
      membrane(g, CX + 40, CY + 14, 13, 5, -0.25, PAL.white, 0.45);
      membrane(g, CX + 46, CY + 26, 10, 4, -0.25, PAL.white, 0.35);
    },
  }),

  // ── 炸弹范围系 6:米花簇 / 埋土 / 冰晶 / 火焰 / 双引信 / 缎带 ──
  popcorn: (c) => buildBomb(c, { color: 0xff6b6b, kernels: 5, r: 25 }),
  minebean: (c) => buildBomb(c, { color: 0xb07a45, buried: true }),
  frostbomb: (c) => buildBomb(c, { color: 0x7fd8f7, crystals: 6, r: 24 }),
  emberbomb: (c) => buildBomb(c, { color: 0xff7a3d, flames: 5, r: 24 }),
  boomnut: (c) => buildBomb(c, { color: 0xe04f5f, r: 30, doubleFuse: true }),
  giftbomb: (c) => buildBomb(c, { color: 0xff8fb8, ribbon: true, r: 25 }),

  // ── 特殊系 8:功能位,轮廓一眼能认出功能 ──
  magnetflower: (c) => buildFlower(c, {
    color: 0xf15bb5, center: PAL.iron, count: 6, shape: 'point', centerR: 16,
    decor: (g) => {
      // 马蹄磁铁吸着两颗小铁屑
      capsule(g, CX - 14, CY - 34, 8, 22, PAL.iron, { vertical: true, radius: 4 });
      capsule(g, CX + 14, CY - 34, 8, 22, PAL.iron, { vertical: true, radius: 4 });
      capsule(g, CX, CY - 44, 36, 8, 0xe05a6a, { radius: 4 });
      stripe(g, CX - 14, CY - 24, 8, 6, PAL.ice, 0.9);
      stripe(g, CX + 14, CY - 24, 8, 6, PAL.ice, 0.9);
      sphere(g, CX - 26, CY - 18, 3, PAL.iron, { gloss: 1 });
      sphere(g, CX + 27, CY - 22, 2.4, PAL.iron, { gloss: 1 });
    },
  }),
  torchwood: (c) => buildVine(c, { color: PAL.brown, top: 'flame', leafPairs: 1, beads: 5 }),
  healvine: (c) => buildVine(c, { color: 0x5cb840, top: 'heart', leafPairs: 3 }),
  springleaf: (c) => buildVine(c, { color: 0x4aa8e0, top: 'spring', leafPairs: 2 }),
  twinklestar: (c) => buildStar(c, { color: 0xffe14d, points: 5, orbit: 3 }),
  umbrellaleaf: (c) => buildVine(c, { color: 0x4fae3a, top: 'umbrella', leafPairs: 1, beads: 4 }),
  spikegrass: (c) => buildVine(c, { color: 0x2f7a26, top: 'spikes', leafPairs: 0, beads: 3 }),
  rainbowvine: (c) => buildVine(c, {
    color: 0xb07cf0, top: 'rainbow', leafPairs: 2,
    decor: (g) => {
      capsule(g, CX + 34, CY + 20, 22, 6, mix(PAL.magic, PAL.water, 0.5), { radius: 3 });
      sparkle(g, CX + 46, CY + 20, 3.5, PAL.white);
    },
  }),
};

/** 画一株植物。集成层负责 ctx.scale(SS, SS) 和 CanvasTexture 尺寸。 */
export function drawPlant(ctx: CanvasRenderingContext2D, id: PlantId): void {
  PLANT_DRAWERS[id](ctx);
}