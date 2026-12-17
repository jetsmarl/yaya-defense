import { GROUND_Y, type DrawFn } from './spec';
import { PAL, TAU, css, darken, lighten } from './palette';
import {
  blush, capsule, contactShadow, dome, eye, leaf, membrane, smile, sphere, star, stripe, triangle,
  type Ctx,
} from './volume';
import { ZOMBIE_ORDER, type ZombieId } from '../data/zombies';

/**
 * 12 种僵尸的立体贴图 —— 全部用 volume 画笔堆出圆润球体(高光 / 边缘光 / 接触阴影),
 * 不是纯色填圆。逻辑坐标 128×128,主体中心约 (64,66),脚底落在 GROUND_Y=112。
 *
 * 基调:滑稽可爱,绝不恐怖 —— 大头、大眼、傻笑、腮红、伸出的小手,
 * 配色只用灰绿 / 藕荷 / 淡蓝这类柔和色,没有暗红黑紫,没有血和伤口。
 *
 * 每只僵尸 = 共同基底(身体+头+眼+笑+手) + 专属配件:
 *   gear  护甲配件,护甲被吸走/打碎时**不画**(drawZombieBare)
 *   trim  身份配件,没了护甲也保留(爷爷的眼镜、矿工的镐、舞王的亮片)
 *   back  身体之后的背景层(披风、土堆、跳跳杆、镐)
 * barePatch 去甲后的形体变化(气球落地、冰车弃车走路)
 */

interface Geom {
  /** 头中心 / 半径(已含离地高度) */
  hx: number; hy: number; hr: number;
  /** 身体中心 / 半径(已含离地高度) */
  bx: number; by: number; br: number;
  lift: number;
  skin: number;
}

type Part = (ctx: Ctx, g: Geom) => void;

interface Look {
  skin: number;
  coat?: number;
  hr?: number; hy?: number;
  br?: number; by?: number;
  /** 离地高度:蹦跳 / 飞行 */
  lift?: number;
  legs?: 'stand' | 'tuck' | 'none';
  pose?: 'reach' | 'disco';
  hair?: number;
  /** 两颗小牙(Boss) */
  teeth?: boolean;
  back?: Part;
  trim?: Part;
  gear?: Part;
  barePatch?: Partial<Look>;
}

/** 向左伸出的小手:胶囊手臂 + 球形手掌 */
function arm(ctx: Ctx, x: number, y: number, len: number, thick: number, angle: number, color: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  capsule(ctx, -len / 2, 0, len, thick, color, { radius: thick / 2 });
  sphere(ctx, -len, 0, thick * 0.72, color, { gloss: 0.65, rim: 0.35 });
  ctx.restore();
}

function face(g: Geom) {
  const er = g.hr * 0.31;
  return {
    er,
    x1: g.hx - g.hr * 0.42,
    x2: g.hx + g.hr * 0.20,
    ey: g.hy - g.hr * 0.11,
    mx: g.hx - g.hr * 0.11,
    my: g.hy + g.hr * 0.52,
    mw: g.hr * 0.74,
  };
}

/** 共同基底:卡通小马甲+小领带 + Q版大头小耳朵 + 滑稽高低眉 + 立体星光眼 + 白白小门牙 */
function drawBody(ctx: Ctx, g: Geom, look: Look) {
  const { hx, hy, hr, bx, by, br, skin } = g;
  const shade = darken(skin, 0.12);
  const coat = look.coat ?? 0x7c6a98;
  const shoe = 0x5c6878;
  const tuck = look.legs === 'tuck';

  if (look.legs !== 'none') {
    const legY = by + (tuck ? 10 : 14);
    const feetY = by + (tuck ? 18 : 24);
    for (const dx of [-11, 11]) {
      capsule(ctx, bx + dx, legY, 13, 20, darken(coat, 0.15), { vertical: true, radius: 6 });
      sphere(ctx, bx + dx - 3, feetY, 9, shoe, { squash: 0.62, gloss: 0.7, rim: 0.3 });
    }
  }

  // 后手（衣袖+小手）
  arm(ctx, bx - br * 0.35, by - 8, 25, 10, -0.08, coat);
  sphere(ctx, bx - br * 0.35 - 23, by - 6, 6.5, shade, { gloss: 0.7 });

  // 穿卡通小马甲/小西装的圆润身体
  sphere(ctx, bx, by, br, coat, { gloss: 0.7, rim: 0.4, squash: 1.02 });
  // 白色小衬衫领口 + 斜领带 + 纽扣
  triangle(ctx, bx - 4, by - br * 0.56, 16, 12, Math.PI, PAL.cream);
  triangle(ctx, bx - 4, by - br * 0.08, 9, 15, Math.PI + 0.08, 0xff7a59);
  sphere(ctx, bx + 4, by + 6, 2.2, PAL.gold, { gloss: 1, outline: false });

  // 小耳朵
  sphere(ctx, hx + hr * 0.92, hy + 2, hr * 0.24, shade, { gloss: 0.5 });
  sphere(ctx, hx - hr * 0.92, hy + 2, hr * 0.2, shade, { gloss: 0.5 });

  // 圆润 Q 版大头 + 俏皮呆毛
  sphere(ctx, hx, hy, hr, skin, { gloss: 0.85, rim: 0.45 });
  const hair = look.hair ?? darken(skin, 0.38);
  leaf(ctx, hx - 4, hy - hr + 2, 14, 5, -2.05, hair);
  leaf(ctx, hx + 2, hy - hr + 3, 12, 4.5, -1.25, hair);
  leaf(ctx, hx + 7, hy - hr + 6, 9, 3.5, -0.85, hair);

  // 立体星光眼 + 滑稽高低眉 + 粉嫩腮红 + 憨笑白门牙
  const f = face(g);
  eye(ctx, f.x1, f.ey, f.er, { look: -0.9 });
  eye(ctx, f.x2, f.ey, f.er, { look: -0.9 });

  ctx.save();
  ctx.strokeStyle = css(hair, 0.92);
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(f.x1 - f.er * 0.7, f.ey - f.er * 1.15);
  ctx.quadraticCurveTo(f.x1, f.ey - f.er * 1.55, f.x1 + f.er * 0.65, f.ey - f.er * 1.2);
  ctx.moveTo(f.x2 - f.er * 0.65, f.ey - f.er * 1.0);
  ctx.quadraticCurveTo(f.x2, f.ey - f.er * 1.25, f.x2 + f.er * 0.7, f.ey - f.er * 0.95);
  ctx.stroke();
  ctx.restore();

  blush(ctx, hx - hr * 0.72, hy + hr * 0.30, hr * 0.28);
  blush(ctx, hx + hr * 0.72, hy + hr * 0.30, hr * 0.28);
  smile(ctx, f.mx, f.my, f.mw, true);
  stripe(ctx, f.mx - f.mw * 0.16, f.my + f.mw * 0.05, f.mw * 0.22, f.mw * 0.24, PAL.white, 0.98);
  if (look.teeth) {
    stripe(ctx, f.mx + f.mw * 0.14, f.my + f.mw * 0.05, f.mw * 0.22, f.mw * 0.24, PAL.white, 0.98);
  }

  if (look.pose === 'disco') {
    arm(ctx, bx + br * 0.4, by - 10, 24, 10, 2.4, coat);
    sphere(ctx, bx + br * 0.4 - 16, by - 25, 6.5, skin, { gloss: 0.7 });
  } else {
    arm(ctx, bx - br * 0.3, by + 4, 27, 11, 0.1, coat);
    sphere(ctx, bx - br * 0.3 - 26, by + 7, 7, skin, { gloss: 0.7 });
  }
}

/* ────────────────────────── 专属配件 ────────────────────────── */

/** 路障锥:圆锥 + 底檐 + 两道白杠(宽度按锥面收窄,不会露到外面) */
const coneHat: Part = (ctx, g) => {
  const base = g.hy - g.hr + 10;
  const orange = 0xff9d5c;
  triangle(ctx, g.hx, base - 15, 44, 30, 0, orange);
  stripe(ctx, g.hx, base - 11, 24, 4.5, PAL.white, 0.92);
  stripe(ctx, g.hx, base - 4.5, 33, 5, PAL.white, 0.92);
  capsule(ctx, g.hx, base, 52, 8, darken(orange, 0.14), { radius: 4 });
  blush(ctx, g.hx - 6, base - 22, 6, PAL.white);
};

/** 路障小子的橙围脖:帽子被吸走了也还认得出是他 */
const coneScarf: Part = (ctx, g) => {
  const orange = 0xff9d5c;
  capsule(ctx, g.bx, g.by - g.br * 0.18, 34, 9, orange, { radius: 4 });
  triangle(ctx, g.bx + 15, g.by + 4, 12, 16, 2.5, darken(orange, 0.1));
};

/** 铁桶:倒扣的桶身 + 桶沿 + 提梁 + 铆钉 */
const bucketHat: Part = (ctx, g) => {
  const y = g.hy - g.hr - 3;
  capsule(ctx, g.hx, y, 50, 30, PAL.iron, { vertical: true, radius: 7 });
  capsule(ctx, g.hx, y - 14, 46, 9, lighten(PAL.iron, 0.2), { radius: 4 });
  ctx.strokeStyle = css(darken(PAL.iron, 0.32), 0.9);
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(g.hx, y, 30, -0.45, 0.45);
  ctx.stroke();
  capsule(ctx, g.hx, y + 15, 56, 7, darken(PAL.iron, 0.2), { radius: 3.5 });
  sphere(ctx, g.hx - 18, y + 2, 3, darken(PAL.iron, 0.28), { gloss: 0.9 });
  sphere(ctx, g.hx + 18, y + 2, 3, darken(PAL.iron, 0.28), { gloss: 0.9 });
  blush(ctx, g.hx - 13, y - 6, 10, PAL.white);
};

/** 跳跳杆:立在地上,身体在空中(lift) */
const pogo: Part = (ctx) => {
  const metal = 0x9fb0c4;
  capsule(ctx, 30, 78, 9, 62, metal, { radius: 4.5 });
  capsule(ctx, 30, 47, 30, 8, 0xff9d8a, { radius: 4 });
  capsule(ctx, 30, 92, 26, 7, darken(metal, 0.22), { radius: 3 });
  for (const y of [98, 103, 108]) stripe(ctx, 30, y, 16, 3.5, PAL.gold, 0.9);
  sphere(ctx, 30, 111, 5, darken(metal, 0.3), { squash: 0.6 });
  stripe(ctx, 100, 70, 15, 3, PAL.white, 0.5);
  stripe(ctx, 106, 84, 11, 3, PAL.white, 0.4);
};

/** 报纸:双手捧着,挡住小手 —— 破了就撒手加速 */
const newspaper: Part = (ctx, g) => {
  ctx.save();
  ctx.translate(34, 76);
  ctx.rotate(-0.1);
  capsule(ctx, 0, 0, 44, 46, PAL.cream, { vertical: true, radius: 3 });
  stripe(ctx, 0, -15, 34, 7, 0xb9c4b0, 0.9);
  for (let i = 0; i < 5; i++) {
    stripe(ctx, -2, -3 + i * 7, 30 - (i % 2) * 9, 3, 0xa8b4a4, 0.7);
  }
  ctx.strokeStyle = css(0xc8c4b0, 0.9);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -22);
  ctx.lineTo(0, 22);
  ctx.stroke();
  ctx.restore();
  sphere(ctx, 13, 70, 6.5, g.skin, { gloss: 0.6 });
  sphere(ctx, 55, 84, 6.5, g.skin, { gloss: 0.6 });
};

/** 爷爷的圆眼镜 + 白胡子(不是护甲,报纸没了也还在) */
const grandpa: Part = (ctx, g) => {
  const f = face(g);
  ctx.strokeStyle = css(0x8a94a8, 0.95);
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(f.x1, f.ey, f.er * 1.1, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(f.x2, f.ey, f.er * 1.1, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(f.x2 + f.er * 1.1, f.ey - 1);
  ctx.lineTo(g.hx + g.hr * 0.92, f.ey - 4);
  ctx.stroke();
  const hair = 0xeceae0;
  leaf(ctx, f.mx, f.my - 6, 9, 3.5, Math.PI * 0.93, hair);
  leaf(ctx, f.mx, f.my - 6, 9, 3.5, Math.PI * 0.07, hair);
};

/** 橄榄球头盔 + 面罩(护甲) */
const helmet: Part = (ctx, g) => {
  const blue = 0x7fa8d8;
  const y = g.hy - 6;
  dome(ctx, g.hx, y, 58, 32, blue);
  capsule(ctx, g.hx, y - 18, 7, 26, PAL.white, { vertical: true, radius: 3 });
  sphere(ctx, g.hx + 24, y, 6, darken(blue, 0.22), { gloss: 0.8 });
  capsule(ctx, g.hx - 24, y + 12, 4.5, 24, 0xd8e0e8, { radius: 2 });
  capsule(ctx, g.hx - 20, y + 22, 12, 3.5, 0xd8e0e8, { radius: 1.7 });
  blush(ctx, g.hx - 12, y - 20, 9, PAL.white);
};

/** 护肩 + 夹在腋下的球(不是护甲) */
const pads: Part = (ctx, g) => {
  const blue = 0x7fa8d8;
  sphere(ctx, g.bx - 22, g.by - 4, 11, blue, { squash: 0.75, gloss: 0.7 });
  sphere(ctx, g.bx + 22, g.by - 4, 11, blue, { squash: 0.75, gloss: 0.7 });
  ctx.save();
  ctx.translate(g.bx + 28, g.by + 12);
  ctx.rotate(-0.4);
  sphere(ctx, 0, 0, 9, PAL.brown, { squash: 0.7, gloss: 0.7 });
  stripe(ctx, 0, 0, 9, 2.2, PAL.white, 0.9);
  ctx.restore();
};

/** 舞王:亮片外套 + 立领 + 麦克风 + 满地星星 */
const disco: Part = (ctx, g) => {
  ctx.save();
  ctx.beginPath();
  ctx.arc(g.bx, g.by, g.br, 0, TAU);
  ctx.clip();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const rr = g.br * (i % 2 ? 0.45 : 0.78);
    sphere(ctx, g.bx + Math.cos(a) * rr, g.by + Math.sin(a) * rr, 2.4,
      i % 3 === 0 ? PAL.pink : PAL.gold, { gloss: 1, rim: 0.6, ao: 0.1 });
  }
  ctx.restore();
  triangle(ctx, g.bx - 10, g.by - 8, 18, 14, 0.35, PAL.magic);
  triangle(ctx, g.bx + 10, g.by - 8, 18, 14, -0.35, PAL.magic);
  ctx.save();
  ctx.translate(28, 82);
  ctx.rotate(0.35);
  capsule(ctx, 0, 0, 7, 20, 0x8a94a8, { radius: 3 });
  sphere(ctx, 0, -12, 7.5, 0xc9d2dc, { gloss: 0.9 });
  ctx.restore();
  star(ctx, 24, 36, 6, 4, PAL.gold);
  star(ctx, 102, 30, 5, 4, PAL.pink);
  star(ctx, 98, 62, 4.5, 4, PAL.thunder);
  star(ctx, 20, 92, 4, 4, PAL.white);
  star(ctx, 92, 48, 5, 4, PAL.gold);
};

/** 气球(护甲):破了就落地走路 */
const balloon: Part = (ctx) => {
  ctx.strokeStyle = css(0x9aa8b0, 0.9);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(30, 50);
  ctx.quadraticCurveTo(37, 57, 30, 64);
  ctx.stroke();
  sphere(ctx, 30, 26, 19, PAL.pink, { gloss: 0.95, rim: 0.5, squash: 1.12 });
  triangle(ctx, 30, 47, 8, 7, Math.PI, darken(PAL.pink, 0.12));
  blush(ctx, 22, 16, 8, PAL.white);
};

/** 土堆 + 土块:矿工从地里钻出来 */
const dirt: Part = (ctx) => {
  dome(ctx, 64, GROUND_Y, 74, 12, PAL.brown);
  sphere(ctx, 28, 108, 5, darken(PAL.brown, 0.1), { gloss: 0.5 });
  sphere(ctx, 100, 106, 4.5, darken(PAL.brown, 0.1), { gloss: 0.5 });
  sphere(ctx, 44, 110, 4, lighten(PAL.brown, 0.15), { gloss: 0.5 });
};

/** 镐:扛在右肩后(不是护甲,头盔没了照样挖) */
const pickaxe: Part = (ctx) => {
  ctx.save();
  ctx.translate(102, 72);
  ctx.rotate(-0.22);
  capsule(ctx, 0, 0, 6.5, 52, PAL.brown, { radius: 3 });
  capsule(ctx, 0, -26, 28, 8, PAL.iron, { radius: 4 });
  triangle(ctx, -17, -26, 9, 8, -Math.PI / 2, PAL.iron);
  triangle(ctx, 17, -26, 9, 8, Math.PI / 2, PAL.iron);
  ctx.restore();
};

/** 矿工头盔 + 头灯(护甲) */
const hardHat: Part = (ctx, g) => {
  const y = g.hy - g.hr - 4;
  dome(ctx, g.hx, y + 22, 56, 26, PAL.sun);
  stripe(ctx, g.hx, y + 10, 48, 4, darken(PAL.sun, 0.28), 0.8);
  capsule(ctx, g.hx, y + 22, 62, 6.5, darken(PAL.sun, 0.16), { radius: 3 });
  membrane(ctx, g.hx - 27, y + 14, 12, 9, 0, PAL.sun, 0.3);
  sphere(ctx, g.hx - 20, y + 14, 7, PAL.cream, { gloss: 1, rim: 0.6 });
};

/** 混淆小鬼的字符牌:镜像 b/d + 己/已(不是护甲,泡泡破了牌子还在) */
const plaque: Part = (ctx, g) => {
  ctx.save();
  ctx.translate(34, 78);
  ctx.rotate(-0.08);
  capsule(ctx, 0, 0, 46, 44, PAL.brown, { vertical: true, radius: 5 });
  capsule(ctx, 0, 0, 40, 38, PAL.cream, { vertical: true, radius: 4 });
  ctx.fillStyle = css(PAL.ink);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 17px "PingFang SC","Noto Sans SC",sans-serif';
  ctx.fillText('b', -9, -9);
  // 镜像的 b —— 看起来就是 d,这正是要辨析的坑
  ctx.save();
  ctx.translate(9, -9);
  ctx.scale(-1, 1);
  ctx.fillText('b', 0, 0);
  ctx.restore();
  ctx.font = 'bold 15px "PingFang SC","Noto Sans SC",sans-serif';
  ctx.fillText('己', -9, 10);
  ctx.fillText('已', 9, 10);
  ctx.restore();
  sphere(ctx, 12, 72, 6.5, g.skin, { gloss: 0.6 });
  sphere(ctx, 56, 86, 6.5, g.skin, { gloss: 0.6 });
  membrane(ctx, 98, 26, 13, 13, 0, PAL.white, 0.8);
  ctx.fillStyle = css(PAL.magic);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 18px "PingFang SC",sans-serif';
  ctx.fillText('?', 98, 27);
};

/** 答题泡泡盾:子弹打不破,答对题才破 */
const quizBubble: Part = (ctx, g) => {
  membrane(ctx, g.hx, g.hy + 14, 50, 54, 0, PAL.ice, 0.32);
  ctx.strokeStyle = css(lighten(PAL.ice, 0.35), 0.75);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(g.hx, g.hy + 14, 50, 54, 0, 0, TAU);
  ctx.stroke();
  membrane(ctx, g.hx - 20, g.hy - 18, 12, 8, -0.5, PAL.white, 0.6);
  star(ctx, g.hx + 36, g.hy + 40, 4, 4, PAL.white);
  star(ctx, g.hx - 38, g.hy + 34, 3.5, 4, PAL.white);
};

/** 冰车(护甲):打散之后失去减速免疫,下车走路 */
const iceCart: Part = (ctx, g) => {
  stripe(ctx, 106, 108, 26, 5, 0xdff2ff, 0.8);
  star(ctx, 110, 98, 5, 4, PAL.white);
  star(ctx, 118, 90, 4, 4, PAL.ice);
  capsule(ctx, g.bx - 2, 92, 78, 28, PAL.ice, { vertical: true, radius: 9 });
  capsule(ctx, g.bx - 30, 80, 30, 16, lighten(PAL.ice, 0.18), { radius: 6 });
  membrane(ctx, g.bx - 24, 76, 14, 10, -0.2, PAL.white, 0.5);
  ctx.save();
  ctx.translate(18, 100);
  ctx.rotate(0.3);
  capsule(ctx, 0, 0, 9, 26, 0xeaf7ff, { radius: 4 });
  ctx.restore();
  for (const x of [40, 86]) {
    sphere(ctx, x, 106, 8, 0x6f8fa8, { squash: 0.85, gloss: 0.6 });
    sphere(ctx, x, 106, 3.4, PAL.white, { gloss: 0.9 });
  }
  blush(ctx, g.bx - 16, 86, 12, PAL.white);
};

/** Boss 披风 */
const cape: Part = (ctx, g) => {
  triangle(ctx, g.bx, g.by + 6, 78, 62, 0, 0xd79ac4);
  triangle(ctx, g.bx, g.by + 10, 52, 52, 0, lighten(0xd79ac4, 0.22));
};

/** Boss:歪皇冠 + 绶带 + 大铅笔权杖 + 两颗小牙 */
const royal: Part = (ctx, g) => {
  const top = g.hy - g.hr;
  ctx.save();
  ctx.translate(g.hx, top + 8);
  ctx.rotate(-0.12);
  ctx.translate(-g.hx, -(top + 8));
  triangle(ctx, g.hx - 18, top - 2, 14, 16, 0, PAL.gold);
  triangle(ctx, g.hx, top - 2, 16, 16, 0, PAL.gold);
  triangle(ctx, g.hx + 18, top - 2, 14, 16, 0, PAL.gold);
  capsule(ctx, g.hx, top + 8, 52, 10, PAL.gold, { radius: 3 });
  sphere(ctx, g.hx, top + 8, 4, PAL.pink, { gloss: 1 });
  sphere(ctx, g.hx - 16, top + 8, 3, PAL.ice, { gloss: 1 });
  sphere(ctx, g.hx + 16, top + 8, 3, PAL.leaf, { gloss: 1 });
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(g.bx, g.by, g.br, 0, TAU);
  ctx.clip();
  ctx.translate(g.bx, g.by);
  ctx.rotate(-0.5);
  stripe(ctx, 0, 0, 70, 12, PAL.cream, 0.95);
  ctx.restore();
  star(ctx, g.bx, g.by, 8, 5, PAL.gold);

  capsule(ctx, 22, 76, 10, 44, PAL.sun, { radius: 2 });
  triangle(ctx, 22, 52, 10, 12, 0, PAL.cream);
  triangle(ctx, 22, 48, 5, 6, 0, PAL.ink);
  stripe(ctx, 22, 94, 10, 4, PAL.iron);
  capsule(ctx, 22, 100, 10, 8, PAL.pink, { radius: 3 });
  sphere(ctx, 27, 84, 7, g.skin, { gloss: 0.6 });
};

/* ────────────────────────── 12 种外形 ────────────────────────── */

const LOOKS: Record<ZombieId, Look> = {
  basic: { skin: 0x90d99c, coat: 0x7a6594 },
  cone: { skin: 0x9ce0a4, coat: 0x5c85b8, trim: coneScarf, gear: coneHat },
  bucket: { skin: 0x96d4b2, coat: 0x6b7f99, hr: 26, br: 26, gear: bucketHat },
  pole: { skin: 0xaee29b, coat: 0xe67e6e, lift: 8, legs: 'tuck', back: pogo },
  newspaper: { skin: 0xb8d4b0, coat: 0x8f745c, hair: 0xf4f1e6, trim: grandpa, gear: newspaper },
  football: { skin: 0x95c7db, coat: 0x5d82b6, trim: pads, gear: helmet },
  dancer: { skin: 0xd0a8e6, coat: 0x9b5de5, pose: 'disco', trim: disco },
  balloon: {
    skin: 0x94d8cc, coat: 0xf284b6, lift: 12, legs: 'tuck', gear: balloon,
    barePatch: { lift: 0, legs: 'stand' },
  },
  digger: {
    skin: 0xaad498, coat: 0xa67c52,
    back: (ctx, g) => { dirt(ctx, g); pickaxe(ctx, g); },
    gear: hardHat,
  },
  confuse: { skin: 0xc2a8e8, coat: 0x7868b8, hr: 28, br: 18, hy: 52, trim: plaque, gear: quizBubble },
  icecar: { skin: 0x9ed8f2, coat: 0x5899c4, legs: 'none', gear: iceCart, barePatch: { legs: 'stand' } },
  boss: { skin: 0xbda4e8, coat: 0x7b4ca8, hr: 31, hy: 46, br: 28, teeth: true, back: cape, trim: royal },
};

function geomOf(look: Look): Geom {
  const lift = look.lift ?? 0;
  return {
    hx: 64, hy: (look.hy ?? 50) - lift, hr: look.hr ?? 27,
    bx: 64, by: (look.by ?? 82) - lift, br: look.br ?? 22,
    lift, skin: look.skin,
  };
}

function render(ctx: Ctx, look: Look, bare: boolean) {
  const L = bare && look.barePatch ? { ...look, ...look.barePatch } : look;
  const g = geomOf(L);
  const air = g.lift > 0;
  contactShadow(ctx, 64, GROUND_Y, air ? 26 : 34, air ? 6 : 9, air ? 0.2 : 0.32);
  L.back?.(ctx, g);
  drawBody(ctx, g, L);
  L.trim?.(ctx, g);
  if (!bare) L.gear?.(ctx, g);
}

const lookOf = (id: string): Look => LOOKS[id as ZombieId] ?? LOOKS.basic;

/** 完整外形(带护甲) */
export function drawZombie(ctx: CanvasRenderingContext2D, id: string): void {
  render(ctx, lookOf(id), false);
}

/** 去掉护甲的本体:磁力花吸走 / 护甲打碎时换这张 */
export function drawZombieBare(ctx: CanvasRenderingContext2D, id: string): void {
  render(ctx, lookOf(id), true);
}

export const ZOMBIE_DRAWERS: Record<string, DrawFn> = Object.fromEntries(
  ZOMBIE_ORDER.map((id) => [id, (ctx: CanvasRenderingContext2D) => drawZombie(ctx, id)]),
);

export const ZOMBIE_BARE_DRAWERS: Record<string, DrawFn> = Object.fromEntries(
  ZOMBIE_ORDER.map((id) => [id, (ctx: CanvasRenderingContext2D) => drawZombieBare(ctx, id)]),
);

/** 本体贴图 key,和 spec.zombieKey(id) 配成一对 */
export const zombieBareKey = (id: string) => `zombie_${id}_bare`;