import Phaser from 'phaser';
import {
  ART, MOWER_KEY, SHOVEL_KEY, SS, YAYA_KEYS,
  animalKey, iconKey, plantKey, zombieKey,
} from './spec';
import { PAL, TAU, css, lighten } from './palette';
import { blush, capsule, contactShadow, dome, eye, leaf, smile, sphere, star } from './volume';
import { PLANT_ORDER } from '../data/plants';
import { PLANT_DRAWERS } from './plants';
import { ZOMBIE_ORDER } from '../data/zombies';
import { ZOMBIE_DRAWERS, drawZombieBare } from './zombies';
import { ANIMAL_IDS, ICON_IDS, ANIMAL_DRAWERS, ICON_DRAWERS } from './animals';

const ATLAS_SIZE = 2048;
const TILE = ART * SS; // 256
const GUTTER = 2;
const CELL = TILE + GUTTER; // 258
const COLS = Math.floor(ATLAS_SIZE / CELL); // 7
const PER_ATLAS = COLS * COLS; // 49

/** frameKey → 所属 atlasKey，用于合批渲染 */
const ATLAS_MAP = new Map<string, string>();

export function texArgs(key: string): [string, string?] {
  const atlas = ATLAS_MAP.get(key);
  return atlas ? [atlas, key] : [key];
}

export function addArt(
  scene: Phaser.Scene,
  x: number,
  y: number,
  key: string,
): Phaser.GameObjects.Image {
  const atlas = ATLAS_MAP.get(key);
  return atlas ? scene.add.image(x, y, atlas, key) : scene.add.image(x, y, key);
}

export function setArt(img: Phaser.GameObjects.Image, key: string): Phaser.GameObjects.Image {
  const atlas = ATLAS_MAP.get(key);
  return atlas ? img.setTexture(atlas, key) : img.setTexture(key);
}

interface DrawTask {
  key: string;
  draw: (ctx: CanvasRenderingContext2D) => void;
}

/**
 * 贴图工厂:在 Boot 阶段把所有角色合批画进 2048×2048 Canvas Atlas。
 *
 * 每个角色保持 256×256(2 倍超采样)画质，合批到 3 张大图集后，
 * 典型战场 draw call 可从几十个降到个位数级，大幅提升平板帧率。
 */
export class TextureFactory {
  constructor(private scene: Phaser.Scene) {}

  buildAll(): number {
    const tasks: DrawTask[] = [];

    for (const id of PLANT_ORDER) {
      tasks.push({ key: plantKey(id), draw: (c) => PLANT_DRAWERS[id]?.(c) });
    }
    for (const id of ZOMBIE_ORDER) {
      tasks.push({ key: zombieKey(id), draw: (c) => ZOMBIE_DRAWERS[id]?.(c) });
      tasks.push({ key: `${zombieKey(id)}_bare`, draw: (c) => drawZombieBare(c, id) });
    }
    for (const id of ANIMAL_IDS) {
      tasks.push({ key: animalKey(id), draw: (c) => ANIMAL_DRAWERS[id]?.(c) });
    }
    for (const id of ICON_IDS) {
      tasks.push({ key: iconKey(id), draw: (c) => ICON_DRAWERS[id]?.(c) });
    }

    tasks.push(
      { key: 'sun', draw: (c) => this.drawSun(c) },
      { key: 'pea', draw: (c) => this.drawPea(c, PAL.leaf) },
      { key: 'pea_ice', draw: (c) => this.drawPea(c, PAL.ice) },
      { key: 'pea_fire', draw: (c) => this.drawPea(c, PAL.fire) },
      { key: 'pea_star', draw: (c) => this.drawPea(c, PAL.thunder, true) },
      { key: 'shadow', draw: (c) => contactShadow(c, 64, 64, 46, 16, 0.35) },
      { key: YAYA_KEYS.idle, draw: (c) => this.drawYaya(c, 'idle') },
      { key: YAYA_KEYS.happy, draw: (c) => this.drawYaya(c, 'happy') },
      { key: YAYA_KEYS.think, draw: (c) => this.drawYaya(c, 'think') },
      { key: MOWER_KEY, draw: (c) => this.drawMower(c) },
      { key: SHOVEL_KEY, draw: (c) => this.drawShovel(c) },
    );

    ATLAS_MAP.clear();
    const totalAtlases = Math.ceil(tasks.length / PER_ATLAS);
    for (let a = 0; a < totalAtlases; a++) {
      const atlasKey = `yaya_atlas_${a}`;
      if (this.scene.textures.exists(atlasKey)) this.scene.textures.remove(atlasKey);

      const canvas = document.createElement('canvas');
      canvas.width = ATLAS_SIZE;
      canvas.height = ATLAS_SIZE;
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      const slice = tasks.slice(a * PER_ATLAS, (a + 1) * PER_ATLAS);
      const slots: { key: string; x: number; y: number }[] = [];

      slice.forEach((task, idx) => {
        const col = idx % COLS;
        const row = Math.floor(idx / COLS);
        const px = col * CELL + 1;
        const py = row * CELL + 1;

        ctx.save();
        ctx.beginPath();
        ctx.rect(px, py, TILE, TILE);
        ctx.clip();
        ctx.translate(px, py);
        ctx.scale(SS, SS);
        try {
          task.draw(ctx);
        } catch (err) {
          console.warn(`[art] ${task.key} 绘制失败`, err);
          sphere(ctx, 64, 66, 34, PAL.leaf);
        }
        ctx.restore();

        slots.push({ key: task.key, x: px, y: py });
        ATLAS_MAP.set(task.key, atlasKey);
      });

      const tex = this.scene.textures.addCanvas(atlasKey, canvas);
      if (tex) {
        for (const s of slots) {
          tex.add(s.key, 0, s.x, s.y, TILE, TILE);
        }
      }
    }

    return tasks.length;
  }

  private drawSun(ctx: CanvasRenderingContext2D) {
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    g.addColorStop(0, css(PAL.sun, 0.55));
    g.addColorStop(1, css(PAL.sun, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(64, 64, 60, 0, TAU);
    ctx.fill();
    star(ctx, 64, 64, 52, 8, PAL.gold);
    sphere(ctx, 64, 64, 30, PAL.sun, { gloss: 1, rim: 0.6 });
    ctx.fillStyle = css(lighten(PAL.sun, 0.7), 0.9);
    ctx.beginPath();
    ctx.arc(54, 54, 8, 0, TAU);
    ctx.fill();
  }

  private drawPea(ctx: CanvasRenderingContext2D, color: number, isStar = false) {
    contactShadow(ctx, 64, 100, 22, 7, 0.22);
    if (isStar) star(ctx, 64, 60, 34, 5, color);
    else sphere(ctx, 64, 60, 32, color, { gloss: 1, rim: 0.55 });
  }

  /** 陪伴吉祥物「小芽芽」：圆润嫩绿芽身 + 头顶双叶 + 大高光眼 + 腮红 */
  private drawYaya(ctx: CanvasRenderingContext2D, mood: 'idle' | 'happy' | 'think') {
    contactShadow(ctx, 64, 114, 30, 9, 0.28);
    // 可爱小脚丫
    capsule(ctx, 45, 101, 14, 14, 0x3f8f2d, { radius: 7 });
    capsule(ctx, 69, 101, 14, 14, 0x3f8f2d, { radius: 7 });
    // 头顶嫩芽双叶
    capsule(ctx, 61, 24, 6, 16, PAL.stem, { vertical: true });
    leaf(ctx, 64, 24, 26, 12, -2.55, 0x7ae254);
    leaf(ctx, 64, 24, 24, 11, -0.58, 0x5cc93c);
    // 圆润身体
    sphere(ctx, 64, 72, 34, 0x6dd64b, { gloss: 0.9, rim: 0.6, squash: 0.96 });
    // 小手摆动
    leaf(ctx, 30, 74, 14, 7, mood === 'happy' ? -2.4 : 2.6, 0x5cc93c);
    leaf(ctx, 98, 74, 14, 7, mood === 'happy' ? -0.7 : 0.5, 0x5cc93c);
    // 肚皮浅奶油斑
    ctx.fillStyle = css(PAL.cream, 0.55);
    ctx.beginPath();
    ctx.ellipse(64, 84, 18, 13, 0, 0, TAU);
    ctx.fill();
    // 眼睛与表情
    if (mood === 'happy') {
      eye(ctx, 50, 66, 7.5, { happy: true });
      eye(ctx, 78, 66, 7.5, { happy: true });
      smile(ctx, 64, 78, 11, true);
    } else if (mood === 'think') {
      eye(ctx, 50, 66, 7.5, { look: -0.6 });
      eye(ctx, 78, 66, 7.5, { look: -0.6 });
      ctx.strokeStyle = css(PAL.ink, 0.8);
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(66, 81, 4, 0, TAU);
      ctx.stroke();
    } else {
      eye(ctx, 50, 66, 7.5);
      eye(ctx, 78, 66, 7.5);
      smile(ctx, 64, 79, 9);
    }
    blush(ctx, 39, 75, 6);
    blush(ctx, 89, 75, 6);
  }

  /** 戴夫的卡通花园小铲车（高辨识度红黄配色 + 金色前铲 + 扶手） */
  private drawMower(ctx: CanvasRenderingContext2D) {
    contactShadow(ctx, 64, 110, 44, 10, 0.3);
    // 银色扶手（斜向左上）
    ctx.save();
    ctx.strokeStyle = css(0x475569, 0.95);
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(34, 72);
    ctx.lineTo(14, 28);
    ctx.lineTo(28, 22);
    ctx.stroke();
    ctx.strokeStyle = css(0xe2e8f0, 1);
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();

    // 顶部可爱小排气管
    capsule(ctx, 56, 46, 10, 18, 0x94a3b8, { vertical: true, radius: 4 });
    // 红橙流线引擎盖 + 白色赛道高光条
    dome(ctx, 66, 86, 74, 46, 0xf25c3b);
    capsule(ctx, 62, 62, 34, 7, 0xfff8e7, { radius: 3.5, outline: false });
    // 前方金色小铲斗 / 防护杠
    capsule(ctx, 102, 82, 22, 18, PAL.gold, { radius: 6 });
    // 底盘与大眼笑脸
    capsule(ctx, 64, 84, 72, 18, PAL.sun, { radius: 8 });
    eye(ctx, 76, 66, 6.5);
    eye(ctx, 92, 66, 6.5);
    smile(ctx, 84, 76, 7);
    // 粗纹前后轮
    sphere(ctx, 40, 96, 14, 0x334155, { gloss: 0.45 });
    sphere(ctx, 40, 96, 6, PAL.cream, { gloss: 0.8, outline: false });
    sphere(ctx, 88, 96, 13, 0x334155, { gloss: 0.45 });
    sphere(ctx, 88, 96, 5.5, PAL.cream, { gloss: 0.8, outline: false });
  }

  /** 小铲子道具：居中在 128×128，正数半径避免 ellipse 抛错 */
  private drawShovel(ctx: CanvasRenderingContext2D) {
    ctx.save();
    ctx.translate(64, 64);
    ctx.rotate(-0.68);
    // 木柄
    capsule(ctx, 0, -18, 12, 44, PAL.brown, { vertical: true, radius: 6 });
    // 顶部金色环形握把
    ctx.strokeStyle = css(PAL.gold, 1);
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, -44, 11, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = css(0x7a4100, 0.85);
    ctx.lineWidth = 1.8;
    ctx.stroke();
    // 金属铲头（翻转后用正数半径画向下圆弧）
    ctx.save();
    ctx.translate(0, 8);
    ctx.scale(1, -1);
    dome(ctx, 0, 0, 38, 30, PAL.iron);
    ctx.restore();
    // 金属高光
    ctx.fillStyle = css(lighten(PAL.iron, 0.55), 0.78);
    ctx.beginPath();
    ctx.ellipse(-6, 18, 4, 9, 0.15, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}
