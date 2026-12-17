/**
 * 动物 & 自然图形贴图 —— 答题界面用(数一数 / 象形字识字)。
 *
 * 全部遵守 spec.ts 的 128×128 逻辑画布契约:主体围绕 CX/CY,脚踩 GROUND_Y。
 * 所有形体都走 volume.ts 的体积画笔(径向渐变 + 高光 + 边缘光 + 接触阴影),
 * 不做纯色平涂,观感是圆润的 2.5D 立体卡通。
 *
 * 造型原则:头大身小、眼睛大、尖角一律圆钝处理(bluntTri),5 岁孩子一眼能认出剪影。
 */

import { CX, CY, GROUND_Y, type DrawFn } from './spec';
import {
  blush, capsule, type Ctx, contactShadow, dome, eye, leaf, membrane,
  petals, smile, sphere, star, stripe, triangle,
} from './volume';
import { PAL, TAU, css, darken, lighten, mix, shift } from './palette';

/* ------------------------------------------------------------------ *
 * 毛色:从主题色派生,保证和植物/僵尸同一套光照与饱和度
 * ------------------------------------------------------------------ */

const FUR = {
  cat: mix(PAL.gold, PAL.brown, 0.28),
  dog: mix(PAL.brown, PAL.cream, 0.2),
  dogEar: shift(mix(PAL.brown, PAL.ink, 0.3), 8, 0, -4),
  rabbit: mix(PAL.white, PAL.pink, 0.1),
  chick: mix(PAL.sun, PAL.white, 0.14),
  fish: mix(PAL.water, PAL.magic, 0.22),
  bee: PAL.sun,
  pandaWhite: mix(PAL.white, PAL.cream, 0.22),
  pandaBlack: mix(PAL.ink, 0x000000, 0.4),
  frog: mix(PAL.leaf, PAL.sun, 0.2),
  pig: mix(PAL.pink, PAL.white, 0.24),
  duck: mix(PAL.sun, PAL.white, 0.06),
  bird: mix(PAL.ice, PAL.water, 0.34),
  bug: mix(PAL.leaf, PAL.sun, 0.32),
  belly: mix(PAL.cream, PAL.white, 0.3),
};

/* ------------------------------------------------------------------ *
 * 共享小零件:13 种动物反复用这几个,避免每个函数都重写一遍
 * ------------------------------------------------------------------ */

/** 接触阴影:统一画在地面线上 */
function shadow(ctx: Ctx, rx: number, ry = 8, alpha = 0.3) {
  contactShadow(ctx, CX, GROUND_Y, rx, ry, alpha);
}

/** 一对腮红 */
function blushPair(ctx: Ctx, x: number, y: number, dx: number, r: number, color = PAL.pink) {
  blush(ctx, x - dx, y, r, color);
  blush(ctx, x + dx, y, r, color);
}

/** 标准脸:立体双眼 + 腮红 + 笑嘴。dx 是眼距的一半 */
function face(
  ctx: Ctx, x: number, y: number, r: number, dx: number,
  o: { look?: number; happy?: boolean; mouth?: number; blushR?: number; noMouth?: boolean } = {},
) {
  const look = o.look ?? 0;
  eye(ctx, x - dx, y, r, { look });
  eye(ctx, x + dx, y, r, { look });
  blushPair(ctx, x, y + r * 1.15, dx + r * 0.95, o.blushR ?? r * 0.95);
  if (!o.noMouth) smile(ctx, x, y + r * 1.75, o.mouth ?? r * 1.5);
}

/** 两只小脚:压扁的球,踩在地面上 */
function feet(ctx: Ctx, y: number, dx: number, r: number, color: number) {
  sphere(ctx, CX - dx, y, r, color, { squash: 0.62, gloss: 0.55 });
  sphere(ctx, CX + dx, y, r, color, { squash: 0.62, gloss: 0.55 });
}

/**
 * 圆钝三角形:volume.triangle 的尖顶上补一个小球,
 * 尖耳 / 尖喙 / 尾鳍都不扎手,符合幼态造型。
 */
function bluntTri(ctx: Ctx, x: number, y: number, w: number, h: number, angle: number, color: number) {
  triangle(ctx, x, y, w, h, angle, color);
  const tx = x + Math.sin(angle) * (h / 2);
  const ty = y - Math.cos(angle) * (h / 2);
  sphere(ctx, tx, ty, w * 0.17, lighten(color, 0.14), { gloss: 0.3, rim: 0.2, ao: 0.1 });
}

/** 立耳(猫 / 猪 / 熊猫):外耳 + 内耳粉 */
function pointEars(ctx: Ctx, x: number, y: number, dx: number, w: number, h: number, color: number, inner = PAL.pink) {
  for (const s of [-1, 1]) {
    bluntTri(ctx, x + s * dx, y, w, h, s * 0.34, color);
    bluntTri(ctx, x + s * dx, y + h * 0.12, w * 0.5, h * 0.56, s * 0.34, mix(inner, color, 0.25));
  }
}

/** 垂耳(狗):旋转的胶囊,贴在头两侧 */
function floppyEars(ctx: Ctx, x: number, y: number, dx: number, w: number, h: number, color: number) {
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.translate(x + s * dx, y);
    ctx.rotate(s * 0.28);
    capsule(ctx, 0, 0, w, h, color, { gloss: 0.5 });
    ctx.restore();
  }
}

/** 胡须:每侧三根,圆头细线 */
function whiskers(ctx: Ctx, x: number, y: number, len: number, color = PAL.ink) {
  ctx.save();
  ctx.strokeStyle = css(color, 0.5);
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(x + s * 8, y + i * 3);
      ctx.quadraticCurveTo(x + s * (8 + len * 0.6), y + i * 5, x + s * (8 + len), y + i * 7);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** 卷尾巴:一串渐小的球沿弧线排开,自然就有体积 */
function tailCurl(ctx: Ctx, x: number, y: number, r: number, color: number, dir = 1, sweep = 1.5) {
  const n = 7;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const a = -0.5 + t * sweep;
    const px = x + dir * Math.sin(a) * r * 2.1;
    const py = y - (1 - Math.cos(a)) * r * 2.1;
    sphere(ctx, px, py, r * (1 - t * 0.42), color, { gloss: 0.5, rim: 0.3 });
  }
}

/** 鼻头:压扁球 + 高光 */
function nose(ctx: Ctx, x: number, y: number, r: number, color: number) {
  sphere(ctx, x, y, r, color, { squash: 0.78, gloss: 0.95, rim: 0.25 });
}

/** 喙:上下两片圆钝三角,幼鸟的短尖嘴 */
function beak(ctx: Ctx, x: number, y: number, w: number, h: number, color: number) {
  bluntTri(ctx, x, y - h * 0.16, w, h * 0.72, Math.PI, color);
  bluntTri(ctx, x, y + h * 0.3, w * 0.82, h * 0.5, 0, darken(color, 0.16));
}

/** 泡泡:半透明膜,小鱼用 */
function bubbles(ctx: Ctx, x: number, y: number, color = PAL.ice) {
  membrane(ctx, x, y, 6, 6, 0, color, 0.5);
  membrane(ctx, x + 9, y - 13, 4.2, 4.2, 0, color, 0.45);
  membrane(ctx, x + 3, y - 24, 2.8, 2.8, 0, color, 0.4);
}

/** 触角:细弯线 + 顶端小球(蝴蝶 / 蜜蜂 / 毛毛虫) */
function antenna(ctx: Ctx, x: number, y: number, dx: number, h: number, color: number) {
  ctx.save();
  ctx.strokeStyle = css(color, 0.85);
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x + s * dx * 0.4, y);
    ctx.quadraticCurveTo(x + s * dx * 1.5, y - h * 0.7, x + s * dx, y - h);
    ctx.stroke();
    sphere(ctx, x + s * dx, y - h, 3.2, lighten(color, 0.3), { gloss: 0.8 });
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ *
 * 13 种小动物
 * ------------------------------------------------------------------ */

/** 小猫:尖耳 + 虎斑 + 胡须 + 卷尾 */
const cat: DrawFn = (ctx) => {
  shadow(ctx, 30);
  tailCurl(ctx, 88, 96, 8, FUR.cat, 1, 1.7);
  sphere(ctx, CX, 90, 23, FUR.cat, { squash: 0.94 });
  sphere(ctx, CX, 94, 14, FUR.belly, { squash: 0.9, gloss: 0.5 });
  feet(ctx, 106, 12, 8, lighten(FUR.cat, 0.12));
  pointEars(ctx, CX, 32, 20, 21, 23, FUR.cat);
  sphere(ctx, CX, 58, 29, FUR.cat);
  stripe(ctx, CX, 36, 16, 4, darken(FUR.cat, 0.32), 0.5);
  stripe(ctx, CX - 12, 41, 8, 3.4, darken(FUR.cat, 0.32), 0.42);
  stripe(ctx, CX + 12, 41, 8, 3.4, darken(FUR.cat, 0.32), 0.42);
  face(ctx, CX, 58, 7.6, 11, { noMouth: true });
  nose(ctx, CX, 67, 4, PAL.pink);
  smile(ctx, CX - 4.5, 72, 8);
  smile(ctx, CX + 4.5, 72, 8);
  whiskers(ctx, CX, 68, 16);
};

/** 小狗:垂耳 + 大口鼻 + 吐舌 */
const dog: DrawFn = (ctx) => {
  shadow(ctx, 31);
  tailCurl(ctx, 89, 92, 7, FUR.dogEar, 1, 1.2);
  sphere(ctx, CX, 91, 23, FUR.dog, { squash: 0.95 });
  sphere(ctx, CX, 95, 14, FUR.belly, { squash: 0.9, gloss: 0.5 });
  feet(ctx, 106, 12, 8, lighten(FUR.dog, 0.14));
  sphere(ctx, CX, 57, 28, FUR.dog);
  floppyEars(ctx, CX, 58, 27, 17, 40, FUR.dogEar);
  sphere(ctx, CX, 72, 15, FUR.belly, { squash: 0.8, gloss: 0.6 });
  face(ctx, CX, 54, 7.6, 11, { noMouth: true });
  nose(ctx, CX, 67, 5.4, PAL.ink);
  smile(ctx, CX, 76, 13, true);
  sphere(ctx, CX, 80, 4.6, PAL.pink, { squash: 1.1, gloss: 0.85 });
};

/** 蝴蝶:四片半透明渐变翅 + 触角 */
const butterfly: DrawFn = (ctx) => {
  shadow(ctx, 26, 7, 0.24);
  const wA = mix(PAL.magic, PAL.pink, 0.35);
  const wB = mix(PAL.ice, PAL.magic, 0.4);
  for (const s of [-1, 1]) {
    membrane(ctx, CX + s * 26, 52, 25, 20, s * 0.5, wA, 0.62);
    membrane(ctx, CX + s * 22, 82, 19, 16, s * -0.4, wB, 0.58);
  }
  for (const s of [-1, 1]) {
    sphere(ctx, CX + s * 30, 48, 6, lighten(wA, 0.5), { gloss: 0.85, rim: 0.2 });
    sphere(ctx, CX + s * 22, 84, 4.4, lighten(wB, 0.55), { gloss: 0.85 });
  }
  capsule(ctx, CX, 74, 15, 46, mix(PAL.ink, PAL.magic, 0.35), { vertical: true, gloss: 0.6 });
  sphere(ctx, CX, 46, 15, mix(PAL.ink, PAL.magic, 0.25));
  antenna(ctx, CX, 34, 13, 20, PAL.ink);
  face(ctx, CX, 46, 5.2, 7, { mouth: 8, blushR: 4.5 });
};

/** 兔子:长耳 + 绒球尾 + 门牙 */
const rabbit: DrawFn = (ctx) => {
  shadow(ctx, 28);
  sphere(ctx, 92, 96, 9, FUR.belly, { gloss: 0.7 });
  sphere(ctx, CX, 92, 22, FUR.rabbit, { squash: 0.95 });
  feet(ctx, 106, 13, 8.5, lighten(FUR.rabbit, 0.06));
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.translate(CX + s * 12, 30);
    ctx.rotate(s * 0.16);
    capsule(ctx, 0, 0, 15, 46, FUR.rabbit, { vertical: true, gloss: 0.6 });
    membrane(ctx, 0, 2, 4.6, 17, 0, PAL.pink, 0.5);
    ctx.restore();
  }
  sphere(ctx, CX, 62, 27, FUR.rabbit);
  face(ctx, CX, 60, 7.8, 11, { noMouth: true });
  nose(ctx, CX, 71, 4, PAL.pink);
  smile(ctx, CX - 4.5, 76, 8);
  smile(ctx, CX + 4.5, 76, 8);
  capsule(ctx, CX, 80, 7, 8, PAL.white, { radius: 2, gloss: 0.6 });
};

/** 小鸡:圆滚滚 + 尖喙 + 小翅 + 呆毛 */
const chick: DrawFn = (ctx) => {
  shadow(ctx, 25, 7);
  feet(ctx, 107, 10, 6.5, PAL.gold);
  sphere(ctx, CX, 84, 24, FUR.chick, { squash: 0.95 });
  leaf(ctx, CX - 22, 82, 20, 9, 2.5, darken(FUR.chick, 0.12));
  leaf(ctx, CX + 22, 82, 20, 9, 0.64, darken(FUR.chick, 0.12));
  sphere(ctx, CX, 52, 26, FUR.chick);
  bluntTri(ctx, CX - 4, 24, 8, 14, -0.3, darken(FUR.chick, 0.1));
  bluntTri(ctx, CX + 5, 26, 7, 12, 0.35, darken(FUR.chick, 0.1));
  face(ctx, CX, 50, 7.6, 10.5, { noMouth: true });
  beak(ctx, CX, 64, 14, 13, PAL.gold);
};

/** 小鱼:尾鳍 + 背鳍 + 泡泡(侧脸,单只大眼) */
const fish: DrawFn = (ctx) => {
  shadow(ctx, 27, 7, 0.26);
  const fin = mix(FUR.fish, PAL.magic, 0.28);
  bluntTri(ctx, 96, 74, 30, 30, Math.PI / 2, fin);
  membrane(ctx, 97, 74, 15, 12, 0, PAL.ice, 0.4);
  bluntTri(ctx, CX + 2, 46, 22, 18, 0, fin);
  bluntTri(ctx, CX + 6, 98, 16, 14, Math.PI, fin);
  sphere(ctx, CX, 74, 30, FUR.fish, { squash: 0.82 });
  sphere(ctx, CX - 2, 84, 18, FUR.belly, { squash: 0.6, gloss: 0.5 });
  membrane(ctx, CX + 10, 82, 12, 8, 0.5, PAL.ice, 0.5);
  eye(ctx, CX - 12, 66, 9, { look: -0.4 });
  blush(ctx, CX - 22, 80, 7);
  smile(ctx, CX - 24, 78, 10);
  bubbles(ctx, 24, 46);
};

/** 蜜蜂:黄黑条纹 + 透明膜翅 + 触角 */
const bee: DrawFn = (ctx) => {
  shadow(ctx, 24, 7, 0.26);
  for (const s of [-1, 1]) {
    membrane(ctx, CX + s * 17, 50, 20, 12, s * 0.6, PAL.ice, 0.42);
    membrane(ctx, CX + s * 13, 62, 14, 9, s * 0.35, PAL.white, 0.34);
  }
  bluntTri(ctx, CX, 102, 11, 12, Math.PI, FUR.pandaBlack);
  sphere(ctx, CX, 80, 26, FUR.bee, { squash: 0.92 });
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(CX, 80, 26, 26 * 0.92, 0, 0, TAU);
  ctx.clip();
  stripe(ctx, CX, 74, 60, 9, PAL.ink, 0.82);
  stripe(ctx, CX, 92, 60, 9, PAL.ink, 0.82);
  ctx.restore();
  blush(ctx, CX - 11, 66, 13, PAL.white);
  sphere(ctx, CX, 46, 18, mix(FUR.bee, PAL.gold, 0.3));
  antenna(ctx, CX, 32, 12, 18, PAL.ink);
  face(ctx, CX, 45, 6, 8, { mouth: 9, blushR: 5 });
};

/** 熊猫:黑眼圈 + 黑耳 + 黑四肢 */
const panda: DrawFn = (ctx) => {
  shadow(ctx, 30);
  sphere(ctx, CX - 22, 96, 11, FUR.pandaBlack, { squash: 0.9 });
  sphere(ctx, CX + 22, 96, 11, FUR.pandaBlack, { squash: 0.9 });
  feet(ctx, 106, 13, 9, FUR.pandaBlack);
  sphere(ctx, CX, 90, 23, FUR.pandaWhite, { squash: 0.95 });
  sphere(ctx, CX - 22, 34, 11, FUR.pandaBlack, { gloss: 0.7 });
  sphere(ctx, CX + 22, 34, 11, FUR.pandaBlack, { gloss: 0.7 });
  sphere(ctx, CX, 58, 29, FUR.pandaWhite);
  for (const s of [-1, 1]) {
    sphere(ctx, CX + s * 12, 57, 11, FUR.pandaBlack, { squash: 1.15, gloss: 0.45, rim: 0.25 });
    eye(ctx, CX + s * 12, 57, 6.4, { look: 0.1 });
  }
  blushPair(ctx, CX, 71, 23, 7);
  nose(ctx, CX, 68, 4.6, PAL.ink);
  smile(ctx, CX, 75, 12);
};

/** 青蛙:头顶鼓眼 + 宽嘴 + 后腿 */
const frog: DrawFn = (ctx) => {
  shadow(ctx, 32);
  sphere(ctx, CX - 26, 98, 12, darken(FUR.frog, 0.1), { squash: 0.7 });
  sphere(ctx, CX + 26, 98, 12, darken(FUR.frog, 0.1), { squash: 0.7 });
  feet(ctx, 107, 20, 8, lighten(FUR.frog, 0.1));
  sphere(ctx, CX, 84, 28, FUR.frog, { squash: 0.8 });
  sphere(ctx, CX, 92, 18, mix(FUR.belly, PAL.sun, 0.2), { squash: 0.62, gloss: 0.5 });
  sphere(ctx, CX - 17, 48, 14, FUR.frog, { gloss: 0.7 });
  sphere(ctx, CX + 17, 48, 14, FUR.frog, { gloss: 0.7 });
  sphere(ctx, CX, 66, 26, FUR.frog, { squash: 0.78 });
  eye(ctx, CX - 17, 46, 9.5);
  eye(ctx, CX + 17, 46, 9.5);
  blushPair(ctx, CX, 72, 24, 7);
  nose(ctx, CX - 6, 58, 2.2, PAL.ink);
  nose(ctx, CX + 6, 58, 2.2, PAL.ink);
  ctx.save();
  ctx.strokeStyle = css(PAL.ink, 0.8);
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(CX, 62, 20, Math.PI * 0.12, Math.PI * 0.88);
  ctx.stroke();
  ctx.restore();
};

/** 小猪:圆鼻盘 + 两鼻孔 + 卷尾 */
const pig: DrawFn = (ctx) => {
  shadow(ctx, 30);
  tailCurl(ctx, 90, 90, 5.5, mix(FUR.pig, PAL.pink, 0.4), 1, 2.6);
  sphere(ctx, CX, 91, 23, FUR.pig, { squash: 0.95 });
  feet(ctx, 106, 12, 8, darken(FUR.pig, 0.1));
  pointEars(ctx, CX, 34, 20, 20, 20, darken(FUR.pig, 0.06));
  sphere(ctx, CX, 60, 28, FUR.pig);
  face(ctx, CX, 56, 7.4, 11, { noMouth: true });
  sphere(ctx, CX, 74, 13, mix(FUR.pig, PAL.pink, 0.45), { squash: 0.78, gloss: 0.85 });
  nose(ctx, CX - 5, 74, 3, darken(PAL.pink, 0.42));
  nose(ctx, CX + 5, 74, 3, darken(PAL.pink, 0.42));
  smile(ctx, CX, 86, 12);
};

/** 鸭子:扁宽喙 + 蹼足 + 翘尾 */
const duck: DrawFn = (ctx) => {
  shadow(ctx, 27, 7);
  feet(ctx, 107, 11, 7.5, PAL.gold);
  sphere(ctx, CX, 86, 25, FUR.duck, { squash: 0.9 });
  leaf(ctx, CX + 20, 84, 22, 10, 0.5, darken(FUR.duck, 0.14));
  leaf(ctx, CX + 24, 74, 18, 8, -0.5, darken(FUR.duck, 0.08));
  sphere(ctx, CX, 52, 25, FUR.duck);
  bluntTri(ctx, CX, 24, 9, 14, 0.15, darken(FUR.duck, 0.1));
  face(ctx, CX, 48, 7.4, 10.5, { noMouth: true });
  capsule(ctx, CX, 66, 30, 11, PAL.gold, { gloss: 0.7 });
  capsule(ctx, CX, 72, 25, 8, darken(PAL.gold, 0.16), { gloss: 0.5 });
  blushPair(ctx, CX, 58, 20, 6);
};

/** 小鸟:羽冠 + 尾羽 + 圆肚 */
const bird: DrawFn = (ctx) => {
  shadow(ctx, 25, 7);
  const crest = mix(FUR.bird, PAL.magic, 0.4);
  for (let i = -1; i <= 1; i++) leaf(ctx, 86, 92, 26, 7, 0.35 + i * 0.3, crest);
  feet(ctx, 107, 9, 6, PAL.gold);
  sphere(ctx, CX, 82, 24, FUR.bird, { squash: 0.95 });
  sphere(ctx, CX - 2, 88, 15, FUR.belly, { squash: 0.8, gloss: 0.5 });
  leaf(ctx, CX + 16, 80, 24, 11, 0.55, darken(FUR.bird, 0.16));
  sphere(ctx, CX, 50, 25, FUR.bird);
  bluntTri(ctx, CX - 8, 24, 9, 16, -0.4, crest);
  bluntTri(ctx, CX, 20, 10, 20, 0, crest);
  bluntTri(ctx, CX + 8, 24, 9, 16, 0.4, crest);
  face(ctx, CX, 48, 7.4, 10.5, { noMouth: true });
  beak(ctx, CX, 62, 13, 12, PAL.gold);
};

/** 毛毛虫:一串球体 + 触角 + 一排小脚 */
const caterpillar: DrawFn = (ctx) => {
  shadow(ctx, 40);
  for (let i = 4; i >= 0; i--) {
    const t = i / 4;
    const px = 40 + i * 16;
    const py = 94 - Math.sin(t * Math.PI) * 8;
    const r = 14 - i * 1.6;
    sphere(ctx, px, 106, 4, darken(FUR.bug, 0.22), { squash: 0.6, gloss: 0.4 });
    sphere(ctx, px, py, r, mix(FUR.bug, PAL.leaf, t * 0.5), { gloss: 0.78 });
    sphere(ctx, px - r * 0.3, py - r * 0.45, r * 0.24, PAL.white, { gloss: 0.9, rim: 0.1, ao: 0 });
  }
  sphere(ctx, 34, 74, 20, lighten(FUR.bug, 0.1));
  antenna(ctx, 34, 58, 11, 16, darken(FUR.bug, 0.3));
  face(ctx, 34, 72, 6.4, 8.5, { mouth: 9, blushR: 5 });
};

/** 未知 id 兜底:通用圆球 + 立体眼睛,绝不抛异常 */
const fallback: DrawFn = (ctx) => {
  shadow(ctx, 26);
  sphere(ctx, CX, CY + 14, 26, mix(PAL.ice, PAL.magic, 0.3), { squash: 0.95 });
  face(ctx, CX, CY + 8, 8, 11, { mouth: 12 });
  blush(ctx, CX - 13, CY - 2, 10, PAL.white);
};

/* ------------------------------------------------------------------ *
 * 9 个自然图形 —— 象形字识字用(日 月 水 火 山 木 花 雨 田)
 * 造型刻意贴近汉字的象形来源,孩子能把「字」和「图」对上。
 * ------------------------------------------------------------------ */

/** 日:圆轮 + 光芒 + 中间一横 */
const sun: DrawFn = (ctx) => {
  shadow(ctx, 28, 7, 0.26);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    bluntTri(ctx, CX + Math.cos(a) * 40, CY + Math.sin(a) * 40, 11, 18, a + Math.PI / 2, PAL.sun);
  }
  sphere(ctx, CX, CY, 33, PAL.sun, { gloss: 0.85 });
  blush(ctx, CX - 12, CY - 14, 14, PAL.white);
  stripe(ctx, CX, CY + 20, 26, 4.5, darken(PAL.gold, 0.18), 0.5);
  face(ctx, CX, CY - 4, 7, 11, { mouth: 12 });
};

/** 月:挖出月牙 + 环形山 + 星星 */
const moon: DrawFn = (ctx) => {
  shadow(ctx, 26, 7, 0.24);
  ctx.save();
  sphere(ctx, CX - 2, CY, 34, mix(PAL.sun, PAL.cream, 0.5), { gloss: 0.7 });
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = 'rgba(0,0,0,1)';
  ctx.beginPath();
  ctx.arc(CX + 20, CY - 10, 31, 0, TAU);
  ctx.fill();
  ctx.restore();
  sphere(ctx, 40, 46, 4.2, darken(mix(PAL.sun, PAL.cream, 0.5), 0.16), { gloss: 0.4, ao: 0.2 });
  sphere(ctx, 42, 86, 3.4, darken(mix(PAL.sun, PAL.cream, 0.5), 0.16), { gloss: 0.4, ao: 0.2 });
  blush(ctx, 44, 54, 10, PAL.white);
  face(ctx, 44, 64, 5.2, 6.5, { mouth: 8, blushR: 4 });
  star(ctx, 98, 34, 9, 5, PAL.sun);
  star(ctx, 108, 62, 5.5, 5, PAL.thunder);
};

/** 水:一颗大水滴 + 两侧小水珠 */
const drop: DrawFn = (ctx) => {
  shadow(ctx, 24, 7, 0.26);
  bluntTri(ctx, CX, 44, 34, 46, 0, PAL.water);
  sphere(ctx, CX, 78, 27, PAL.water, { squash: 0.95 });
  blush(ctx, CX - 10, 66, 12, PAL.white);
  face(ctx, CX, 74, 7, 10, { mouth: 11 });
  membrane(ctx, 26, 62, 7, 9, -0.3, PAL.ice, 0.7);
  membrane(ctx, 102, 62, 7, 9, 0.3, PAL.ice, 0.7);
};

/** 火:外焰 + 内焰 + 两点火星 */
const flame: DrawFn = (ctx) => {
  shadow(ctx, 24, 7, 0.26);
  bluntTri(ctx, CX, 46, 40, 56, 0, PAL.fire);
  dome(ctx, CX, 92, 56, 30, PAL.fire);
  sphere(ctx, CX, 84, 26, PAL.fire, { squash: 0.9 });
  bluntTri(ctx, CX, 62, 22, 32, 0, PAL.sun);
  sphere(ctx, CX, 86, 15, mix(PAL.sun, PAL.white, 0.3), { squash: 0.9, gloss: 0.9 });
  blush(ctx, CX - 11, 72, 10, PAL.white);
  face(ctx, CX, 84, 6, 9, { mouth: 10 });
  star(ctx, 24, 70, 7, 4, PAL.gold);
  star(ctx, 104, 70, 7, 4, PAL.gold);
};

/** 山:三座峰并排 —— 就是「山」的三竖 */
const mountain: DrawFn = (ctx) => {
  shadow(ctx, 42);
  const rock = mix(PAL.stone, PAL.iron, 0.35);
  bluntTri(ctx, CX - 30, 78, 40, 52, 0, darken(rock, 0.14));
  bluntTri(ctx, CX + 30, 78, 40, 52, 0, darken(rock, 0.14));
  bluntTri(ctx, CX, 66, 52, 76, 0, rock);
  bluntTri(ctx, CX, 34, 14, 20, 0, PAL.white);
  capsule(ctx, CX, 106, 92, 12, PAL.leaf, { gloss: 0.6 });
  blush(ctx, CX - 12, 56, 10, PAL.white);
  face(ctx, CX, 72, 6, 9, { mouth: 10 });
};

/** 木:树干 + 上枝 + 下根 + 树冠 */
const tree: DrawFn = (ctx) => {
  shadow(ctx, 34);
  capsule(ctx, CX, 84, 18, 52, PAL.brown, { vertical: true, gloss: 0.6 });
  leaf(ctx, CX - 6, 76, 26, 8, Math.PI + 0.5, PAL.brown);
  leaf(ctx, CX + 6, 76, 26, 8, -0.5, PAL.brown);
  leaf(ctx, CX - 4, 104, 20, 6, Math.PI - 0.4, darken(PAL.brown, 0.22));
  leaf(ctx, CX + 4, 104, 20, 6, 0.4, darken(PAL.brown, 0.22));
  sphere(ctx, CX - 20, 52, 20, PAL.leaf);
  sphere(ctx, CX + 20, 52, 20, PAL.leaf);
  sphere(ctx, CX, 38, 26, lighten(PAL.leaf, 0.08));
  blush(ctx, CX - 12, 30, 12, PAL.white);
  sphere(ctx, CX - 24, 48, 5, PAL.pink, { gloss: 0.9 });
  sphere(ctx, CX + 23, 58, 5, PAL.pink, { gloss: 0.9 });
  face(ctx, CX, 42, 6.4, 10, { mouth: 11 });
};

/** 花:花瓣环 + 花心 + 茎叶 */
const flower: DrawFn = (ctx) => {
  shadow(ctx, 24, 7);
  capsule(ctx, CX, 90, 9, 42, PAL.stem, { vertical: true, gloss: 0.6 });
  leaf(ctx, CX - 3, 92, 24, 10, Math.PI - 0.35, PAL.leaf);
  leaf(ctx, CX + 3, 84, 24, 10, 0.35, PAL.leaf);
  petals(ctx, CX, 52, 30, 8, PAL.pink, { len: 20, wid: 11 });
  sphere(ctx, CX, 52, 17, PAL.sun, { gloss: 0.85 });
  blush(ctx, CX - 7, 44, 8, PAL.white);
  face(ctx, CX, 50, 5.4, 8, { mouth: 9, blushR: 4.5 });
};

/** 雨:顶上一横 + 云 + 四滴雨(「雨」框里的四点) */
const rain: DrawFn = (ctx) => {
  shadow(ctx, 30, 7, 0.24);
  capsule(ctx, CX, 16, 78, 8, mix(PAL.iron, PAL.white, 0.2), { gloss: 0.6 });
  sphere(ctx, CX - 20, 48, 17, PAL.white);
  sphere(ctx, CX + 20, 48, 17, PAL.white);
  sphere(ctx, CX, 42, 22, mix(PAL.white, PAL.ice, 0.12));
  capsule(ctx, CX, 56, 74, 24, mix(PAL.white, PAL.ice, 0.18), { gloss: 0.55 });
  blush(ctx, CX - 14, 36, 9, PAL.white);
  face(ctx, CX, 48, 6, 10, { mouth: 10 });
  for (let i = 0; i < 4; i++) {
    const px = CX - 27 + i * 18;
    const py = 84 + (i % 2) * 10;
    bluntTri(ctx, px, py - 8, 11, 16, 0, PAL.water);
    sphere(ctx, px, py, 7, PAL.water, { squash: 0.95, gloss: 0.85 });
  }
};

/** 田:方框 + 十字土埂分出四块田 */
const field: DrawFn = (ctx) => {
  shadow(ctx, 40);
  capsule(ctx, CX, 72, 88, 76, mix(PAL.brown, PAL.stone, 0.4), { radius: 12, gloss: 0.5 });
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const plot = mix(PAL.leaf, PAL.sun, 0.16 + (sx + sy) * 0.05);
      capsule(ctx, CX + sx * 21, 72 + sy * 19, 34, 30, plot, { radius: 8, gloss: 0.6 });
    }
  }
  leaf(ctx, 34, 100, 12, 5, -0.7, PAL.leafDark);
  leaf(ctx, 94, 100, 12, 5, Math.PI + 0.7, PAL.leafDark);
  blushPair(ctx, CX, 64, 33, 7);
  eye(ctx, CX - 21, 53, 8);
  eye(ctx, CX + 21, 53, 8);
  smile(ctx, CX, 94, 20);
};

/* ------------------------------------------------------------------ *
 * 导出:集成层按这套接口建 CanvasTexture / 出题
 * ------------------------------------------------------------------ */

export const ANIMAL_IDS: string[] = [
  'cat', 'dog', 'butterfly', 'rabbit', 'chick', 'fish', 'bee',
  'panda', 'frog', 'pig', 'duck', 'bird', 'caterpillar',
];

export const ICON_IDS: string[] = [
  'sun', 'moon', 'drop', 'flame', 'mountain', 'tree', 'flower', 'rain', 'field',
];

export const ANIMAL_DRAWERS: Record<string, DrawFn> = {
  cat, dog, butterfly, rabbit, chick, fish, bee,
  panda, frog, pig, duck, bird, caterpillar,
};

export const ICON_DRAWERS: Record<string, DrawFn> = {
  sun, moon, drop, flame, mountain, tree, flower, rain, field,
};

/** 未知 id 走兜底圆球,不抛异常 —— 题目数据出错也不该白屏 */
export function drawAnimal(ctx: CanvasRenderingContext2D, id: string): void {
  (ANIMAL_DRAWERS[id] ?? fallback)(ctx);
}

export function drawIcon(ctx: CanvasRenderingContext2D, id: string): void {
  (ICON_DRAWERS[id] ?? fallback)(ctx);
}

/** 动物中文名:出题文案和语音朗读用 */
export const ANIMAL_NAMES: Record<string, string> = {
  cat: '小猫',
  dog: '小狗',
  butterfly: '蝴蝶',
  rabbit: '兔子',
  chick: '小鸡',
  fish: '小鱼',
  bee: '蜜蜂',
  panda: '熊猫',
  frog: '青蛙',
  pig: '小猪',
  duck: '鸭子',
  bird: '小鸟',
  caterpillar: '毛毛虫',
};

/** 量词:语文「一只猫 / 一条鱼」题用 */
export const ANIMAL_QUANTIFIER: Record<string, string> = {
  cat: '只',
  dog: '只',
  butterfly: '只',
  rabbit: '只',
  chick: '只',
  fish: '条',
  bee: '只',
  panda: '只',
  frog: '只',
  pig: '头',
  duck: '只',
  bird: '只',
  caterpillar: '条',
};