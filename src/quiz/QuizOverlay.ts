import Phaser from 'phaser';
import type { Item, Option, ShapeKind } from '../core/types';
import { COLORS, EMOJI_FONT, FONT, H, W } from '../config';
import { audio } from '../audio/AudioDirector';
import { bigButton, createYaya, drawDots, emojiText, label, setWrappedText, viewportRect, type YayaWidget } from '../ui/widgets';
import { animalKey, plantKey, zombieKey } from '../art/spec';
import { addArt } from '../art/TextureFactory';
import { HANZI_MAP } from '../data/hanzi500';
import { decompose } from '../data/pinyin';
import { numberText } from '../data/atoms';
import { DEFAULT_NICKNAME } from '../core/save';

export interface QuizCallbacks {
  /** attempt: 1 一次对 / 2 提示后对 / 3 讲解后对 / 0 放弃 */
  onResolve: (attempt: 0 | 1 | 2 | 3, distractorTags: string[]) => void;
  onDismiss: () => void;
}

/**
 * 答题层：儿童友好版。
 *   - 左上大🔊重听按钮 + 右上≥88px关闭按钮
 *   - 底部小芽芽伴读气泡（不遮挡选项）
 *   - 永不出现大红叉与惩罚：1次错排除干扰+提示，2次错讲解+保底阳光
 */
export class QuizOverlay {
  private scene: Phaser.Scene;
  private item: Item;
  private cb: QuizCallbacks;
  private root: Phaser.GameObjects.Container;
  private tries = 0;
  private locked = false;
  private cards = new Map<string, Phaser.GameObjects.Container>();
  private slotRect: Phaser.Geom.Rectangle | null = null;
  private tags: string[] = [];
  private yaya!: YayaWidget;
  private bubbleText!: Phaser.GameObjects.Text;
  private bubbleWrapW = 860;
  private modalW = 1112;
  private sunFlyTarget = { x: 100, y: 44 };
  private playerName = DEFAULT_NICKNAME;

  constructor(
    scene: Phaser.Scene,
    item: Item,
    cb: QuizCallbacks,
    yayaSkin: string | null = null,
    playerName = DEFAULT_NICKNAME,
  ) {
    this.scene = scene;
    this.item = item;
    this.cb = cb;
    this.playerName = playerName || DEFAULT_NICKNAME;

    const vp = viewportRect(scene);
    this.modalW = Math.min(Math.max(1060, Math.round(vp.width - vp.safeX * 2)), 1480);
    const modalL = W / 2 - this.modalW / 2;
    const modalR = W / 2 + this.modalW / 2;
    this.sunFlyTarget = { x: vp.left + vp.safeX + 74, y: 44 };

    this.root = scene.add.container(0, 0).setDepth(950);

    const dim = scene.add.rectangle(W / 2, H / 2, W + 1400, H + 800, COLORS.dim, 0.58);
    dim.setInteractive();
    this.root.add(dim);

    const panel = scene.add.graphics();
    panel.fillStyle(0x000000, 0.2);
    panel.fillRoundedRect(modalL + 6, 40, this.modalW, 732, 32);
    panel.fillStyle(COLORS.cream, 1);
    panel.fillRoundedRect(modalL, 34, this.modalW, 732, 32);
    panel.lineStyle(6, COLORS.sun, 1);
    panel.strokeRoundedRect(modalL, 34, this.modalW, 732, 32);
    this.root.add(panel);

    // 左上超大听题按钮（图标文字对齐，手机好点）
    const replayBtn = bigButton(scene, modalL + 100, 92, 152, 84, '🔊 听题', () => {
      audio.speak(this.item.stem);
    }, { fill: 0x4aa8e0, fontSize: 24, radius: 22 });
    this.root.add(replayBtn);

    // 右上≥88px高对比关闭按钮
    const closeBtn = bigButton(scene, modalR - 70, 92, 88, 84, '✕', () => {
      this.destroy();
      this.cb.onDismiss();
    }, { fill: 0xdce7ec, textColor: '#37515f', fontSize: 34, radius: 22 });
    this.root.add(closeBtn);

    // 底部小芽芽伴读气泡区（留足底部安全距，字号放大便于手机阅读）
    this.yaya = createYaya(scene, modalL + 84, 696, yayaSkin, 0.66);
    this.root.add(this.yaya.container);

    const bubbleX = modalL + 144;
    const bubbleW = this.modalW - 188;
    this.bubbleWrapW = Math.max(600, bubbleW - 60);
    const bubble = scene.add.graphics();
    bubble.fillStyle(0xffffff, 1);
    bubble.fillRoundedRect(bubbleX, 656, bubbleW, 80, 26);
    bubble.lineStyle(4, 0x8dd158, 1);
    bubble.strokeRoundedRect(bubbleX, 656, bubbleW, 80, 26);
    this.root.add(bubble);

    this.bubbleText = label(scene, bubbleX + bubbleW / 2, 696, '', 26, '#3a2d1f').setFontStyle('bold');
    setWrappedText(this.bubbleText, '听一听题目，选出你觉得对的答案！', this.bubbleWrapW);
    this.root.add(this.bubbleText);

    this.root.setAlpha(0);
    scene.tweens.add({ targets: this.root, alpha: 1, duration: 160 });

    if (item.reveal) this.runReveal();
    else this.renderQuestion();
  }

  private setBubble(text: string, mood: 'idle' | 'happy' | 'think' = 'idle') {
    this.yaya.setMood(mood);
    setWrappedText(this.bubbleText, text, this.bubbleWrapW);
  }

  private addStageBackdrop(cy = 280, h = 264): Phaser.GameObjects.Graphics {
    const stageW = this.modalW - 88;
    const stage = this.scene.add.graphics();
    stage.fillStyle(0xfffdf6, 1);
    stage.fillRoundedRect(W / 2 - stageW / 2, cy - h / 2, stageW, h, 26);
    stage.lineStyle(3, 0xf0ddb8, 1);
    stage.strokeRoundedRect(W / 2 - stageW / 2, cy - h / 2, stageW, h, 26);
    this.root.add(stage);
    return stage;
  }

  /** 记忆题：先展示，再遮住提问 */
  private runReveal(): void {
    const rev = this.item.reveal!;
    const tip = label(this.scene, W / 2, 118, '记住它们！', 42, '#3a2d1f').setFontStyle('bold');
    this.root.add(tip);
    this.setBubble('睁大眼睛记住这些小动物哦！');
    audio.speak('记住它们');
    const stage = this.addStageBackdrop(320, 290);
    const vis = this.renderVisual(rev.visual, W / 2, 320);
    this.root.add(vis);

    const total = rev.ms;
    const bar = this.scene.add.graphics();
    this.root.add(bar);
    const tick = this.scene.time.addEvent({
      delay: 50,
      repeat: Math.floor(total / 50),
      callback: () => {
        const left = 1 - tick.getElapsed() / total;
        bar.clear();
        bar.fillStyle(0xdce7d5, 1);
        bar.fillRoundedRect(W / 2 - 220, 514, 440, 22, 11);
        bar.fillStyle(COLORS.sun, 1);
        bar.fillRoundedRect(W / 2 - 220, 514, Math.max(0, 440 * left), 22, 11);
      },
    });

    this.scene.time.delayedCall(total, () => {
      tick.remove();
      bar.destroy();
      tip.destroy();
      stage.destroy();
      vis.destroy();
      this.renderQuestion();
    });
  }

  private renderQuestion(): void {
    const stem = label(this.scene, W / 2, 92, '', 40, '#3a2d1f').setFontStyle('bold');
    setWrappedText(stem, this.item.stem.text ?? '', 760);
    this.root.add(stem);
    audio.speak(this.item.stem);

    if (this.item.visual && this.item.visual.kind !== 'link') {
      if (this.item.visual.kind !== 'battle') {
        this.addStageBackdrop(280, 264);
      }
      this.root.add(this.renderVisual(this.item.visual, W / 2, 280));
    } else if (!this.item.visual && this.item.options.some((o) => o.shape)) {
      this.root.add(
        label(this.scene, W / 2, 236, '👇 听一听题目，点出对的图形！', 34, '#5a7a42').setFontStyle('bold'),
      );
    }

    if (this.item.kind === 'drag') {
      this.setBubble('用手指把小卡片拖到上面的方框里！');
      this.renderDrag();
    } else if (this.item.kind === 'order') {
      this.setBubble('按顺序点下面的数字卡片，排进上面的方框！');
      this.renderOrder();
    } else if (this.item.kind === 'link') {
      this.setBubble('先点左边的卡片，再点右边配对的好朋友！');
      this.renderLink();
    } else {
      const vis = this.item.visual;
      const countableBattle = vis?.kind === 'battle' && (!vis.mode || ['count', 'add', 'sub', 'compare'].includes(vis.mode));
      this.setBubble(
        vis?.kind === 'animals' && vis.countable
          ? '点一点小动物，一个一个数一数，再选答案！'
          : countableBattle
            ? '点一点画面里的小僵尸或小植物，一个一个数一数！'
            : '想一想，点你觉得对的卡片！',
      );
      this.renderChoice();
    }
  }

  private renderVisual(v: NonNullable<Item['visual']>, cx: number, cy: number) {
    const c = this.scene.add.container(cx, cy);
    if (v.kind === 'dots') {
      const gap = 420;
      v.groups.forEach((n, i) => {
        const x = v.groups.length === 1 ? 0 : (i - (v.groups.length - 1) / 2) * gap;
        c.add(drawDots(this.scene, x, 0, n, 360));
      });
    } else if (v.kind === 'emojiRow') {
      v.cells.forEach((e, i) => {
        c.add(emojiText(this.scene, (i - (v.cells.length - 1) / 2) * 130, 0, e, 92));
      });
    } else if (v.kind === 'chars') {
      v.cells.forEach((t, i) => {
        c.add(
          this.scene.add
            .text((i - (v.cells.length - 1) / 2) * 150, 0, t, {
              fontFamily: FONT, fontSize: '104px', color: '#3a2d1f', fontStyle: 'bold',
            })
            .setOrigin(0.5),
        );
      });
    } else if (v.kind === 'emojiGrid') {
      v.cells.forEach((e, i) => {
        const col = i % v.cols;
        const row = Math.floor(i / v.cols);
        c.add(emojiText(this.scene, (col - (v.cols - 1) / 2) * 110, (row - 1) * 100, e, 76));
      });
    } else if (v.kind === 'animals') {
      let badge = 0;
      const placeAnimal = (animal: string, ax: number, ay: number, sc: number, delayIdx: number, fly: boolean) => {
        const img = addArt(this.scene, ax, ay, animalKey(animal)).setScale(sc);
        img.setInteractive({ useHandCursor: true });
        c.add(img);
        this.scene.tweens.add({
          targets: img, y: ay - 5, duration: 700 + delayIdx * 60,
          yoyo: true, repeat: -1, ease: 'Sine.inOut',
        });
        if (v.countable) {
          img.on('pointerup', () => {
            if (img.getData('counted')) return;
            img.setData('counted', true);
            badge++;
            audio.sfx('tap');
            audio.speak(numberText(badge));
            this.scene.tweens.add({ targets: img, scale: sc * 1.28, duration: 110, yoyo: true });
            const off = Math.round(sc * 82);
            const bg = this.scene.add.circle(ax + off, ay - off * 0.9, 18, 0xffb703).setStrokeStyle(2.5, 0xffffff);
            const num = label(this.scene, ax + off, ay - off * 0.9, String(badge), 22, '#5a3d00').setFontStyle('bold');
            c.add([bg, num]);
          });
        }
        if (fly) {
          this.scene.time.delayedCall(900 + delayIdx * 160, () => {
            this.scene.tweens.add({
              targets: img, x: ax + 520, y: ay - 180, alpha: 0, angle: 24,
              duration: 900, ease: 'Cubic.in', onComplete: () => img.destroy(),
            });
          });
        }
      };

      if (v.groups.length === 1 && v.groups[0].n > 10) {
        // 超过 10 只拆成「左 10 只 + 右余数」，保持两排大间距不缩小
        const g = v.groups[0];
        const drawCluster = (start: number, count: number, cxCluster: number) => {
          const perRow = Math.min(5, count);
          const rows = Math.ceil(count / perRow);
          for (let j = 0; j < count; j++) {
            const idx = start + j;
            const row = Math.floor(j / perRow);
            const col = j % perRow;
            const inRow = Math.min(perRow, count - row * perRow);
            const ax = cxCluster + (col - (inRow - 1) / 2) * 86;
            const ay = (row - (rows - 1) / 2) * 98;
            placeAnimal(g.animal, ax, ay, 0.34, idx, Boolean(v.flyAway && idx >= g.n - v.flyAway));
          }
        };
        drawCluster(0, 10, -225);
        drawCluster(10, g.n - 10, 235);
      } else {
        const single = v.groups.length === 1;
        const groupGap = 470;
        const dx = single ? 120 : 86;
        const dy = single ? 100 : 86;
        const sc = single ? 0.37 : 0.31;
        v.groups.forEach((g, gi) => {
          const gx = single ? 0 : (gi - (v.groups.length - 1) / 2) * groupGap;
          const perRow = Math.min(5, g.n);
          const rows = Math.ceil(g.n / perRow);
          for (let i = 0; i < g.n; i++) {
            const row = Math.floor(i / perRow);
            const col = i % perRow;
            const inRow = Math.min(perRow, g.n - row * perRow);
            const ax = gx + (col - (inRow - 1) / 2) * dx;
            const ay = (row - (rows - 1) / 2) * dy;
            placeAnimal(g.animal, ax, ay, sc, i, Boolean(v.flyAway && i >= g.n - v.flyAway));
          }
        });
      }
    } else if (v.kind === 'animalRow') {
      v.animals.forEach((a, i) => {
        c.add(addArt(this.scene, (i - (v.animals.length - 1) / 2) * 118, 0, animalKey(a)).setScale(0.36));
      });
    } else if (v.kind === 'battle') {
      this.renderBattleVisual(c, v);
    } else if (v.kind === 'hanzi') {
      v.chars.forEach((ch, i) => {
        const x = (i - (v.chars.length - 1) / 2) * 160;
        if (v.showPinyin) {
          const py = HANZI_MAP[ch]?.pinyin ?? '';
          c.add(label(this.scene, x, -74, py, 38, '#5a7a42'));
        }
        c.add(this.scene.add.text(x, 10, ch, {
          fontFamily: FONT, fontSize: '112px', color: '#3a2d1f', fontStyle: 'bold',
        }).setOrigin(0.5));
      });
    } else if (v.kind === 'pinyin') {
      v.syllables.forEach((s, i) => {
        const x = (i - (v.syllables.length - 1) / 2) * 200;
        const d = decompose(s);
        if (v.highlight === 'initial' && d.initial) {
          c.add(this.scene.add.text(x - s.length * 22, 0, d.initial, {
            fontFamily: FONT, fontSize: '78px', color: '#e07a3c', fontStyle: 'bold',
          }).setOrigin(0, 0.5));
          c.add(this.scene.add.text(x - s.length * 22 + d.initial.length * 44, 0, s.slice(d.initial.length), {
            fontFamily: FONT, fontSize: '78px', color: '#3a2d1f', fontStyle: 'bold',
          }).setOrigin(0, 0.5));
        } else {
          c.add(this.scene.add.text(x, 0, s, {
            fontFamily: FONT, fontSize: '82px', color: '#3a2d1f', fontStyle: 'bold',
          }).setOrigin(0.5));
        }
      });
    } else if (v.kind === 'slots') {
      const labels = v.labels.length ? v.labels : ['□'];
      const count = labels.length;
      const boxW = count === 1 ? 148 : 126;
      const boxH = count === 1 ? 148 : 126;
      const gap = boxW + 26;
      this.slotRect = null;
      labels.forEach((txt, i) => {
        const sx = (i - (count - 1) / 2) * gap;
        const isBlank = txt === '□';
        const g = this.scene.add.graphics();
        g.fillStyle(isBlank ? 0xffffff : 0xf4fbf0, 1);
        g.fillRoundedRect(sx - boxW / 2, -boxH / 2, boxW, boxH, 24);
        g.lineStyle(6, isBlank ? 0x4aa8e0 : 0x8dd158, 1);
        g.strokeRoundedRect(sx - boxW / 2, -boxH / 2, boxW, boxH, 24);
        c.add(g);
        c.add(
          label(this.scene, sx, 0, txt, isBlank ? 60 : 56, isBlank ? '#8fa8b8' : '#3a2d1f')
            .setFontStyle('bold'),
        );
        if (isBlank || !this.slotRect) {
          this.slotRect = new Phaser.Geom.Rectangle(cx + sx - boxW / 2, cy - boxH / 2, boxW, boxH);
        }
      });
    } else if (v.kind === 'shape') {
      c.add(this.drawShape(v.shape, v.color ?? 0x4aa8e0, 74));
    } else if (v.kind === 'clock') {
      c.add(this.drawClock(v.hour, v.minute));
    } else if (v.kind === 'pattern') {
      const gap = 104;
      v.cells.forEach((cell, i) => {
        const x = (i - (v.cells.length - 1) / 2) * gap;
        const box = this.scene.add.graphics();
        box.fillStyle(cell.unknown ? 0xfff3b0 : 0xffffff, 1);
        box.fillRoundedRect(x - 42, -44, 84, 88, 18);
        box.lineStyle(4, cell.unknown ? 0xffb703 : 0x88d468, 1);
        box.strokeRoundedRect(x - 42, -44, 84, 88, 18);
        c.add(box);
        if (cell.unknown) {
          const q = label(this.scene, x, 0, '？', 44, '#d97706').setFontStyle('bold');
          this.scene.tweens.add({ targets: q, scale: 1.18, duration: 500, yoyo: true, repeat: -1 });
          c.add(q);
        } else if (cell.animal) {
          c.add(addArt(this.scene, x, 0, animalKey(cell.animal)).setScale(0.24));
        } else if (cell.shape) {
          const s = this.drawShape(cell.shape, cell.color ?? 0x4aa8e0, 26);
          s.setPosition(x, 0);
          c.add(s);
        } else if (cell.text) {
          c.add(label(this.scene, x, 0, cell.text, 34, '#3a2d1f').setFontStyle('bold'));
        }
      });
    }
    return c;
  }

  /** 战场实景视觉：彻底取消误导角标，全部改用可点数实物排排摆 / 减法倒下动画 / 迷你网格 */
  private renderBattleVisual(c: Phaser.GameObjects.Container, v: Extract<NonNullable<Item['visual']>, { kind: 'battle' }>) {
    const mode = v.mode ?? 'count';
    const boxFrame = (cx: number, cy: number, w: number, h: number, stroke = 0x8dd158, fill = 0xffffff) => {
      const g = this.scene.add.graphics();
      g.fillStyle(fill, 0.96);
      g.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 24);
      g.lineStyle(4, stroke, 1);
      g.strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, 24);
      c.add(g);
    };

    const expandKeys = (entries: { id: string; n: number }[], fn: (id: string) => string) => {
      const out: string[] = [];
      for (const e of entries) for (let i = 0; i < e.n; i++) out.push(fn(e.id));
      return out;
    };

    const drawQueue = (
      keys: string[],
      cx: number,
      cy: number,
      maxW: number,
      badgeRef: { n: number },
      removedCount = 0,
    ) => {
      const total = keys.length;
      if (!total) return;
      const perRow = total <= 5 ? total : total <= 10 ? Math.ceil(total / 2) : Math.min(8, Math.ceil(total / 2));
      const rows = Math.ceil(total / perRow);
      const cellW = Math.min(78, (maxW - 28) / perRow);
      const cellH = rows === 1 ? 80 : 72;
      const sc = total <= 4 ? 0.27 : total <= 10 ? 0.22 : 0.18;

      for (let i = 0; i < total; i++) {
        const r = Math.floor(i / perRow);
        const col = i % perRow;
        const inRow = Math.min(perRow, total - r * perRow);
        const ax = cx + (col - (inRow - 1) / 2) * cellW;
        const ay = cy + (r - (rows - 1) / 2) * cellH;
        const willRemove = removedCount > 0 && i >= total - removedCount;

        if (willRemove) {
          const ghost = this.scene.add.circle(ax, ay + 6, 18, 0xcfd8dc, 0.35).setStrokeStyle(2, 0x90a4ae, 0.5);
          c.add(ghost);
        }

        const img = addArt(this.scene, ax, ay, keys[i]).setScale(sc);
        c.add(img);

        if (willRemove) {
          this.scene.time.delayedCall(750 + (i - (total - removedCount)) * 180, () => {
            if (!img.active) return;
            this.scene.tweens.add({
              targets: img,
              angle: 85,
              y: ay + 24,
              alpha: 0.18,
              duration: 550,
              ease: 'Cubic.out',
            });
          });
        } else {
          this.scene.tweens.add({
            targets: img, y: ay - 4, duration: 680 + i * 50, yoyo: true, repeat: -1, ease: 'Sine.inOut',
          });
          img.setInteractive({ useHandCursor: true });
          img.on('pointerup', () => {
            if (img.getData('counted')) return;
            img.setData('counted', true);
            badgeRef.n++;
            audio.sfx('tap');
            audio.speak(numberText(badgeRef.n));
            this.scene.tweens.add({ targets: img, scale: sc * 1.28, duration: 110, yoyo: true });
            const bg = this.scene.add.circle(ax + 20, ay - 20, 15, 0xffb703).setStrokeStyle(2, 0xffffff);
            const num = label(this.scene, ax + 20, ay - 20, String(badgeRef.n), 19, '#5a3d00').setFontStyle('bold');
            c.add([bg, num]);
          });
        }
      }
    };

    if (mode === 'grid' && v.gridPos) {
      const gp = v.gridPos;
      const cw = 52, ch = 32;
      const gw = gp.cols * cw, gh = gp.rows * ch;
      boxFrame(0, 6, gw + 86, gh + 62, 0x58c242, 0xf2fbee);
      for (let cIdx = 1; cIdx <= gp.cols; cIdx++) {
        c.add(label(this.scene, (cIdx - (gp.cols + 1) / 2) * cw, -gh / 2 - 12, String(cIdx), 16, '#5a7a42').setFontStyle('bold'));
      }
      for (let rIdx = 1; rIdx <= gp.rows; rIdx++) {
        const ry = (rIdx - (gp.rows + 1) / 2) * ch + 10;
        c.add(label(this.scene, -gw / 2 - 20, ry, `第${rIdx}行`, 15, '#5a7a42').setFontStyle('bold'));
        for (let cIdx = 1; cIdx <= gp.cols; cIdx++) {
          const rx = (cIdx - (gp.cols + 1) / 2) * cw;
          const hit = rIdx === gp.row && cIdx === gp.col;
          const g = this.scene.add.graphics();
          g.fillStyle(hit ? 0xffe066 : (rIdx + cIdx) % 2 === 0 ? 0xa3e66b : 0x8ad653, 1);
          g.fillRoundedRect(rx - cw / 2 + 2, ry - ch / 2 + 2, cw - 4, ch - 4, 6);
          if (hit) {
            g.lineStyle(3, 0xff9b42, 1);
            g.strokeRoundedRect(rx - cw / 2 + 2, ry - ch / 2 + 2, cw - 4, ch - 4, 6);
          }
          c.add(g);
          if (hit) c.add(addArt(this.scene, rx, ry - 2, gp.art).setScale(0.14));
        }
      }
      return;
    }

    if (mode === 'cost') {
      boxFrame(0, 0, 620, 160, 0xffb703, 0xffffff);
      const art = v.plants[0]?.id ? plantKey(v.plants[0].id) : zombieKey(v.zombies[0]?.id ?? 'basic');
      c.add(addArt(this.scene, -190, 0, art).setScale(0.38));
      c.add(label(this.scene, 75, 0, v.formula ?? '', 42, '#3a2d1f').setFontStyle('bold'));
      return;
    }

    if (mode === 'add' && v.groups?.length === 2) {
      const total = v.groups[0].n + v.groups[1].n;
      if (total <= 16) {
        const keysA = Array.from({ length: v.groups[0].n }, () => v.groups![0].art);
        const keysB = Array.from({ length: v.groups[1].n }, () => v.groups![1].art);
        boxFrame(-230, 0, 380, 178, 0x8dd158, 0xf7fcf4);
        boxFrame(230, 0, 380, 178, 0x8dd158, 0xf7fcf4);
        c.add(label(this.scene, 0, 0, '＋', 54, '#ff9b42').setFontStyle('bold'));
        const shared = { n: 0 };
        drawQueue(keysA, -230, 0, 360, shared, 0);
        drawQueue(keysB, 230, 0, 360, shared, 0);
      } else {
        boxFrame(0, 0, 640, 160, 0xffb703, 0xffffff);
        c.add(addArt(this.scene, -200, 0, v.groups[0].art).setScale(0.34));
        c.add(label(this.scene, 60, 0, v.formula ?? '', 48, '#3a2d1f').setFontStyle('bold'));
      }
      return;
    }

    if (mode === 'sub' && v.groups?.length) {
      const total = v.groups[0].n;
      if (total <= 16) {
        const keys = Array.from({ length: total }, () => v.groups![0].art);
        boxFrame(0, 0, 820, 180, 0x8dd158, 0xf7fcf4);
        drawQueue(keys, 0, 0, 790, { n: 0 }, v.removed ?? 0);
      } else {
        boxFrame(0, 0, 640, 160, 0xffb703, 0xffffff);
        c.add(addArt(this.scene, -200, 0, v.groups[0].art).setScale(0.34));
        c.add(label(this.scene, 60, 0, v.formula ?? '', 48, '#3a2d1f').setFontStyle('bold'));
      }
      return;
    }

    if (mode === 'compare') {
      const leftKeys = v.groups?.length
        ? Array.from({ length: v.groups[0].n }, () => v.groups![0].art)
        : expandKeys(v.plants, plantKey);
      const rightKeys = v.groups?.length && v.groups[1]
        ? Array.from({ length: v.groups[1].n }, () => v.groups![1].art)
        : expandKeys(v.zombies, zombieKey);
      if (leftKeys.length <= 12 && rightKeys.length <= 12) {
        boxFrame(-236, 0, 376, 178, 0x58c242, 0xf4fbf0);
        boxFrame(236, 0, 376, 178, 0x9b72e8, 0xf8f5ff);
        c.add(label(this.scene, 0, 0, 'VS', 34, '#ff9b42').setFontStyle('bold'));
        drawQueue(leftKeys, -236, 0, 356, { n: 0 }, 0);
        drawQueue(rightKeys, 236, 0, 356, { n: 0 }, 0);
      } else {
        boxFrame(0, 0, 660, 160, 0x4aa8e0, 0xffffff);
        c.add(label(this.scene, 0, 0, v.formula ?? '数一数哪边多', 40, '#3a2d1f').setFontStyle('bold'));
      }
      return;
    }

    // 默认点数模式：实打实排排摆出来可点数
    const allKeys = [...expandKeys(v.plants, plantKey), ...expandKeys(v.zombies, zombieKey)];
    if (allKeys.length <= 16) {
      boxFrame(0, 0, 820, 180, 0x8dd158, 0xf7fcf4);
      drawQueue(allKeys, 0, 0, 790, { n: 0 }, 0);
    } else {
      boxFrame(0, 0, 640, 160, 0xffb703, 0xffffff);
      c.add(label(this.scene, 0, 0, v.formula ?? `一共 ${allKeys.length} 个`, 42, '#3a2d1f').setFontStyle('bold'));
    }
  }

  private drawShape(kind: ShapeKind, color: number, r: number): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    g.fillStyle(color, 1);
    g.lineStyle(5, 0x3a2d1f, 0.85);
    if (kind === 'circle') {
      g.fillCircle(0, 0, r);
      g.strokeCircle(0, 0, r);
    } else if (kind === 'square') {
      g.fillRoundedRect(-r, -r, r * 2, r * 2, 12);
      g.strokeRoundedRect(-r, -r, r * 2, r * 2, 12);
    } else if (kind === 'rect') {
      g.fillRoundedRect(-r * 1.35, -r * 0.72, r * 2.7, r * 1.44, 12);
      g.strokeRoundedRect(-r * 1.35, -r * 0.72, r * 2.7, r * 1.44, 12);
    } else if (kind === 'oval') {
      g.fillEllipse(0, 0, r * 2.5, r * 1.5);
      g.strokeEllipse(0, 0, r * 2.5, r * 1.5);
    } else if (kind === 'triangle') {
      const pts = [{ x: 0, y: -r }, { x: r * 1.05, y: r * 0.85 }, { x: -r * 1.05, y: r * 0.85 }];
      g.fillPoints(pts, true);
      g.strokePoints(pts, true);
    } else if (kind === 'diamond') {
      const pts = [{ x: 0, y: -r * 1.1 }, { x: r * 0.9, y: 0 }, { x: 0, y: r * 1.1 }, { x: -r * 0.9, y: 0 }];
      g.fillPoints(pts, true);
      g.strokePoints(pts, true);
    } else {
      // five-point star
      const pts: { x: number; y: number }[] = [];
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rad = i % 2 === 0 ? r * 1.05 : r * 0.48;
        pts.push({ x: Math.cos(a) * rad, y: Math.sin(a) * rad });
      }
      g.fillPoints(pts, true);
      g.strokePoints(pts, true);
    }
    return g;
  }

  private drawClock(hour: number, minute: number): Phaser.GameObjects.Container {
    const c = this.scene.add.container(0, 10);
    const r = 92;
    const g = this.scene.add.graphics();
    g.fillStyle(0xffb703, 1);
    g.fillCircle(0, 0, r + 10);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(0, 0, r);
    g.lineStyle(4, 0x3a2d1f, 0.85);
    g.strokeCircle(0, 0, r + 10);
    c.add(g);

    for (let h = 1; h <= 12; h++) {
      const a = -Math.PI / 2 + (h * Math.PI) / 6;
      const nx = Math.cos(a) * (r - 20);
      const ny = Math.sin(a) * (r - 20);
      c.add(label(this.scene, nx, ny, String(h), 18, '#3a2d1f').setFontStyle('bold'));
    }

    const hands = this.scene.add.graphics();
    // 分针（长蓝）
    const mAng = -Math.PI / 2 + (minute / 60) * Math.PI * 2;
    hands.lineStyle(6, 0x4aa8e0, 1);
    hands.beginPath();
    hands.moveTo(0, 0);
    hands.lineTo(Math.cos(mAng) * (r - 24), Math.sin(mAng) * (r - 24));
    hands.strokePath();

    // 时针（短红橙）
    const hAng = -Math.PI / 2 + (((hour % 12) + minute / 60) / 12) * Math.PI * 2;
    hands.lineStyle(9, 0xf26b4f, 1);
    hands.beginPath();
    hands.moveTo(0, 0);
    hands.lineTo(Math.cos(hAng) * (r - 44), Math.sin(hAng) * (r - 44));
    hands.strokePath();

    hands.fillStyle(0x3a2d1f, 1);
    hands.fillCircle(0, 0, 8);
    c.add(hands);
    return c;
  }

  private optionCard(o: Option, x: number, y: number, w: number, h = w) {
    const c = this.scene.add.container(x, y);
    const bg = this.scene.add.graphics();
    bg.fillStyle(0x000000, 0.12);
    bg.fillRoundedRect(-w / 2 + 2, -h / 2 + 6, w, h, 24);
    bg.fillStyle(0xffffff, 1);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 24);
    bg.lineStyle(5, 0x8dd158, 1);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 24);
    c.add(bg);

    const minDim = Math.min(w, h);
    const face = o.shape
      ? this.drawShape(o.shape, o.color ?? 0x4aa8e0, Math.round(minDim * 0.34))
      : o.animal
        ? addArt(this.scene, 0, 0, animalKey(o.animal)).setScale(minDim / 270)
        : o.art
          ? addArt(this.scene, 0, 0, o.art).setScale(minDim / 270)
          : o.emoji
            ? this.scene.add.text(0, 0, o.emoji, { fontFamily: EMOJI_FONT, fontSize: `${minDim * 0.54}px` }).setOrigin(0.5)
            : this.scene.add.text(0, 0, o.text ?? '', {
                fontFamily: FONT,
                fontSize: `${Math.round(minDim * (o.text && o.text.length > 2 ? 0.25 : 0.42))}px`,
                fontStyle: 'bold',
                color: '#3a2d1f',
              }).setOrigin(0.5);
    c.add(face);
    c.setSize(w, h);
    c.setData('bg', bg);
    c.setData('size', minDim);
    c.setData('w', w);
    c.setData('h', h);
    this.cards.set(o.id, c);
    this.root.add(c);
    return c;
  }

  private renderChoice(): void {
    const opts = this.item.options;
    const n = opts.length;
    const cols = n <= 4 ? n : 3;
    const rows = Math.ceil(n / cols);
    const hasVisual = Boolean(this.item.visual);
    const maxPerRowW = Math.floor((this.modalW - 120 - (cols - 1) * 28) / cols);
    const cardW = rows === 1 ? Math.min(hasVisual ? 236 : 260, maxPerRowW) : Math.min(220, maxPerRowW);
    const cardH = rows === 1 ? (hasVisual ? 152 : 210) : 112;
    const gapX = cardW + (this.modalW > 1250 ? 32 : 24);
    const gapY = cardH + 18;
    const yBase = rows === 1 ? (hasVisual ? 524 : 444) : 472;

    opts.forEach((o, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const inRow = Math.min(cols, n - row * cols);
      const x = W / 2 + (col - (inRow - 1) / 2) * gapX;
      const y = yBase + row * gapY;
      const c = this.optionCard(o, x, y, cardW, cardH);
      c.setInteractive({ useHandCursor: true });
      c.on('pointerdown', () => {
        if (this.locked) return;
        this.scene.tweens.add({ targets: c, scale: 0.93, duration: 70, yoyo: true });
      });
      c.on('pointerup', () => {
        if (this.locked || c.getData('dead')) return;
        this.judge(o.id, c);
      });
    });
  }

  private renderDrag(): void {
    const opts = this.item.options;
    const size = 144;
    const gap = size + 30;
    opts.forEach((o, i) => {
      const x = W / 2 + (i - (opts.length - 1) / 2) * gap;
      const y = 516;
      const c = this.optionCard(o, x, y, size);
      c.setData('home', { x, y });
      c.setInteractive({ useHandCursor: true, draggable: true });
      this.scene.input.setDraggable(c);

      c.on('dragstart', () => {
        if (this.locked) return;
        c.setDepth(600);
        this.scene.tweens.add({ targets: c, scale: 1.08, duration: 90 });
        audio.sfx('tap');
      });
      c.on('drag', (_p: Phaser.Input.Pointer, dx: number, dy: number) => {
        if (this.locked) return;
        c.x = dx;
        c.y = dy;
      });
      c.on('dragend', () => {
        if (this.locked) return;
        c.setDepth(0);
        this.scene.tweens.add({ targets: c, scale: 1, duration: 90 });
        const r = this.slotRect;
        if (r && Phaser.Geom.Rectangle.Contains(r, c.x, c.y)) {
          this.judge(o.id, c);
        } else {
          const home = c.getData('home') as { x: number; y: number };
          this.scene.tweens.add({ targets: c, x: home.x, y: home.y, duration: 180, ease: 'Back.out' });
        }
      });
    });
  }

  /** 排序互动：点选数字卡片飞入顶部顺序槽，支持点击槽位撤回，填满自动判分 */
  private renderOrder(): void {
    const opts = this.item.options;
    const answer = Array.isArray(this.item.answer) ? this.item.answer : [this.item.answer];
    const n = opts.length;
    const slotSize = 128;
    const gap = 168;
    const slotY = 278;
    const cardY = 508;

    const slots: { x: number; y: number; filled: string | null }[] = [];
    for (let i = 0; i < n; i++) {
      const sx = W / 2 + (i - (n - 1) / 2) * gap;
      const g = this.scene.add.graphics();
      g.fillStyle(0xffffff, 0.9);
      g.fillRoundedRect(sx - slotSize / 2, slotY - slotSize / 2, slotSize, slotSize, 22);
      g.lineStyle(5, 0x4aa8e0, 1);
      g.strokeRoundedRect(sx - slotSize / 2, slotY - slotSize / 2, slotSize, slotSize, 22);
      this.root.add(g);
      this.root.add(label(this.scene, sx, slotY - slotSize / 2 - 22, `第 ${i + 1}`, 20, '#5a7a42').setFontStyle('bold'));
      if (i < n - 1) {
        this.root.add(label(this.scene, sx + gap / 2, slotY, '➡', 28, '#ffb703'));
      }
      slots.push({ x: sx, y: slotY, filled: null });
    }

    const checkFilled = () => {
      if (slots.some((s) => !s.filled)) return;
      this.tries++;
      const allRight = slots.every((s, idx) => s.filled === answer[idx]);
      if (allRight) {
        this.locked = true;
        audio.sfx(this.tries === 1 ? 'correct' : 'sun');
        slots.forEach((s) => {
          const card = this.cards.get(s.filled!)!;
          this.paint(card, COLORS.right);
        });
        this.setBubble(`排得真整齐！${this.playerName}太棒啦！`, 'happy');
        audio.speak(`${this.playerName}太棒啦！`);
        this.sunBurst(W / 2, slotY);
        const attempt = (this.tries === 1 ? 1 : 2) as 1 | 2;
        this.scene.time.delayedCall(900, () => {
          this.destroy();
          this.cb.onResolve(attempt, this.tags);
        });
        return;
      }

      audio.sfx('wrong');
      this.tags = [...new Set([...this.tags, ...(this.item.distractorTags ?? [])])];

      if (this.tries === 1) {
        this.setBubble(this.item.hint.text ?? '再比比大小，重新排一次！', 'think');
        audio.speak(this.item.hint);
        // 把错位的卡片弹回下方
        slots.forEach((s, idx) => {
          if (s.filled && s.filled !== answer[idx]) {
            const card = this.cards.get(s.filled)!;
            const home = card.getData('home') as { x: number; y: number };
            this.paint(card, COLORS.wrong);
            this.scene.time.delayedCall(350, () => card.active && this.paint(card, 0xffffff));
            this.scene.tweens.add({ targets: card, x: home.x, y: home.y, duration: 240, ease: 'Back.out' });
            card.setData('slotIdx', -1);
            s.filled = null;
          }
        });
        return;
      }

      // 第二次错：自动排成正确顺序并讲解
      this.locked = true;
      answer.forEach((id, idx) => {
        const card = this.cards.get(id)!;
        this.paint(card, COLORS.right);
        this.scene.tweens.add({ targets: card, x: slots[idx].x, y: slots[idx].y, duration: 300, ease: 'Back.out' });
      });
      this.setBubble(this.item.explain.text ?? '', 'think');
      audio.speak(this.item.explain);
      this.scene.time.delayedCall(2600, () => {
        this.destroy();
        this.cb.onResolve(3, this.tags);
      });
    };

    opts.forEach((o, i) => {
      const cx = W / 2 + (i - (n - 1) / 2) * gap;
      const card = this.optionCard(o, cx, cardY, slotSize);
      card.setData('home', { x: cx, y: cardY });
      card.setData('slotIdx', -1);
      card.setInteractive({ useHandCursor: true });
      card.on('pointerup', () => {
        if (this.locked) return;
        audio.sfx('tap');
        const curSlot = card.getData('slotIdx') as number;
        if (curSlot >= 0) {
          slots[curSlot].filled = null;
          card.setData('slotIdx', -1);
          const home = card.getData('home') as { x: number; y: number };
          this.scene.tweens.add({ targets: card, x: home.x, y: home.y, duration: 200, ease: 'Back.out' });
          return;
        }
        const freeIdx = slots.findIndex((s) => !s.filled);
        if (freeIdx < 0) return;
        slots[freeIdx].filled = o.id;
        card.setData('slotIdx', freeIdx);
        this.scene.tweens.add({
          targets: card, x: slots[freeIdx].x, y: slots[freeIdx].y, duration: 220, ease: 'Back.out',
          onComplete: () => checkFilled(),
        });
      });
    });
  }

  /** 连线配对互动：点左列卡片再点右列卡片连出彩色丝带 */
  private renderLink(): void {
    const vis = this.item.visual;
    if (vis?.kind !== 'link') return;
    const leftItems = vis.left;
    const rightItems = this.item.options;
    const answer = Array.isArray(this.item.answer) ? this.item.answer : [];
    const n = leftItems.length;
    const cardW = 196;
    const cardH = 108;
    const leftX = 360;
    const rightX = 920;
    const gapY = n <= 2 ? 166 : 126;
    const baseY = n <= 2 ? 290 : 236;

    const lineLayer = this.scene.add.graphics();
    this.root.add(lineLayer);

    const leftCards: { id: string; container: Phaser.GameObjects.Container; x: number; y: number; matched: boolean }[] = [];
    const rightCards: { id: string; container: Phaser.GameObjects.Container; x: number; y: number; matched: boolean }[] = [];
    let activeLeft: number | null = null;
    let mistakes = 0;

    const drawCard = (x: number, y: number, opts: { text?: string; emoji?: string; animal?: string; shape?: ShapeKind; color?: number }) => {
      const c = this.scene.add.container(x, y);
      const bg = this.scene.add.graphics();
      bg.fillStyle(0xffffff, 1);
      bg.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 22);
      bg.lineStyle(5, 0x8dd158, 1);
      bg.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 22);
      c.add(bg);

      if (opts.shape) {
        c.add(this.drawShape(opts.shape, opts.color ?? 0x4aa8e0, 34));
      } else if (opts.animal) {
        c.add(addArt(this.scene, 0, 0, animalKey(opts.animal)).setScale(0.32));
      } else if (opts.emoji) {
        c.add(emojiText(this.scene, 0, 0, opts.emoji, 56));
      } else {
        c.add(label(this.scene, 0, 0, opts.text ?? '', 34, '#3a2d1f').setFontStyle('bold'));
      }
      c.setSize(cardW, cardH).setInteractive({ useHandCursor: true });
      c.setData('bg', bg);
      this.root.add(c);
      return c;
    };

    const paintRect = (c: Phaser.GameObjects.Container, fill: number, stroke: number) => {
      const bg = c.getData('bg') as Phaser.GameObjects.Graphics;
      bg.clear();
      bg.fillStyle(fill, 1);
      bg.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 22);
      bg.lineStyle(5, stroke, 1);
      bg.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 22);
    };

    const ribbonColors = [0x58c242, 0x4aa8e0, 0xff9b42];

    leftItems.forEach((it, idx) => {
      const y = baseY + idx * gapY;
      const c = drawCard(leftX, y, it);
      leftCards.push({ id: it.id, container: c, x: leftX + cardW / 2, y, matched: false });
      c.on('pointerup', () => {
        if (this.locked || leftCards[idx].matched) return;
        audio.sfx('tap');
        leftCards.forEach((lc, j) => {
          if (!lc.matched) paintRect(lc.container, 0xffffff, j === idx ? 0xffb703 : 0x8dd158);
        });
        activeLeft = idx;
      });
    });

    rightItems.forEach((opt, rIdx) => {
      const y = baseY + rIdx * gapY;
      const c = drawCard(rightX, y, opt);
      rightCards.push({ id: opt.id, container: c, x: rightX - cardW / 2, y, matched: false });
      c.on('pointerup', () => {
        if (this.locked || rightCards[rIdx].matched || activeLeft === null) return;
        const lIdx = activeLeft;
        const lc = leftCards[lIdx];
        const rc = rightCards[rIdx];

        if (answer[lIdx] === rc.id) {
          lc.matched = true;
          rc.matched = true;
          activeLeft = null;
          audio.sfx('sun');
          paintRect(lc.container, 0xfff3b0, 0xffb703);
          paintRect(rc.container, 0xfff3b0, 0xffb703);
          lineLayer.lineStyle(8, ribbonColors[lIdx % ribbonColors.length], 0.95);
          lineLayer.beginPath();
          lineLayer.moveTo(lc.x, lc.y);
          lineLayer.lineTo(rc.x, rc.y);
          lineLayer.strokePath();

          if (leftCards.every((x) => x.matched)) {
            this.locked = true;
            this.setBubble(`全部好朋友都连对啦！${this.playerName}太棒啦！`, 'happy');
            audio.speak(`${this.playerName}太棒啦！`);
            this.sunBurst(W / 2, baseY + gapY / 2);
            const attempt = (mistakes === 0 ? 1 : 2) as 1 | 2;
            this.scene.time.delayedCall(900, () => {
              this.destroy();
              this.cb.onResolve(attempt, this.tags);
            });
          }
        } else {
          mistakes++;
          audio.sfx('wrong');
          this.tags = [...new Set([...this.tags, ...(this.item.distractorTags ?? [])])];
          paintRect(rc.container, COLORS.wrong, 0x607d8b);
          this.scene.tweens.add({
            targets: rc.container, x: rc.container.x - 10, duration: 60, yoyo: true, repeat: 2,
            onComplete: () => !rc.matched && paintRect(rc.container, 0xffffff, 0x8dd158),
          });
          if (mistakes === 1) {
            this.setBubble(this.item.hint.text ?? '再仔细看一看，换一个好朋友试试！', 'think');
            audio.speak(this.item.hint);
          } else {
            // 第二次错：自动补连其余正确线并讲解
            this.locked = true;
            leftCards.forEach((lItem, i) => {
              if (lItem.matched) return;
              const matchR = rightCards.find((r) => r.id === answer[i]);
              if (!matchR) return;
              paintRect(lItem.container, COLORS.right, 0xffb703);
              paintRect(matchR.container, COLORS.right, 0xffb703);
              lineLayer.lineStyle(8, 0xffb703, 0.95);
              lineLayer.beginPath();
              lineLayer.moveTo(lItem.x, lItem.y);
              lineLayer.lineTo(matchR.x, matchR.y);
              lineLayer.strokePath();
            });
            this.setBubble(this.item.explain.text ?? '', 'think');
            audio.speak(this.item.explain);
            this.scene.time.delayedCall(2600, () => {
              this.destroy();
              this.cb.onResolve(3, this.tags);
            });
          }
        }
      });
    });
  }

  private isCorrect(id: string): boolean {
    const a = this.item.answer;
    return Array.isArray(a) ? a[0] === id : a === id;
  }

  private judge(id: string, card: Phaser.GameObjects.Container): void {
    this.tries++;
    if (this.isCorrect(id)) {
      this.locked = true;
      audio.sfx(this.tries === 1 ? 'correct' : 'sun');
      this.paint(card, COLORS.right);
      this.scene.tweens.add({ targets: card, scale: 1.15, duration: 130, yoyo: true });
      const praise = this.tries === 1 ? `${this.playerName}太棒啦！` : this.tries === 2 ? '答对啦！' : '你学会了！';
      this.setBubble(praise, 'happy');
      audio.speak(praise);
      this.sunBurst(card.x, card.y);
      const attempt = (this.tries === 1 ? 1 : this.tries === 2 ? 2 : 3) as 1 | 2 | 3;
      this.scene.time.delayedCall(900, () => {
        this.destroy();
        this.cb.onResolve(attempt, this.tags);
      });
      return;
    }

    audio.sfx('wrong');
    this.tags = [...new Set([...this.tags, ...(this.item.distractorTags ?? [])])];
    this.paint(card, COLORS.wrong);
    this.scene.tweens.add({
      targets: card, x: card.x - 12, duration: 60, yoyo: true, repeat: 2,
      onComplete: () => {
        const home = card.getData('home') as { x: number; y: number } | undefined;
        if (home) this.scene.tweens.add({ targets: card, x: home.x, y: home.y, duration: 160 });
      },
    });

    if (this.tries === 1) {
      const wrongId = this.item.options.find(
        (o) => o.id !== id && !this.isCorrect(o.id) && !this.cards.get(o.id)?.getData('dead'),
      )?.id;
      if (wrongId) {
        const dead = this.cards.get(wrongId)!;
        dead.setData('dead', true);
        dead.setAlpha(0.32);
        dead.disableInteractive();
      }
      card.setData('dead', true);
      card.setAlpha(0.45);
      card.disableInteractive();
      audio.speak(this.item.hint);
      this.setBubble(this.item.hint.text ?? '再想一想，你可以的！', 'think');
      return;
    }

    this.locked = true;
    const answerId = Array.isArray(this.item.answer) ? this.item.answer[0] : this.item.answer;
    const right = this.cards.get(answerId);
    if (right) {
      this.paint(right, COLORS.right);
      this.scene.tweens.add({ targets: right, scale: 1.12, duration: 260, yoyo: true, repeat: 2 });
    }
    audio.speak(this.item.explain);
    this.setBubble(this.item.explain.text ?? '', 'think');
    this.scene.time.delayedCall(2600, () => {
      this.destroy();
      this.cb.onResolve(3, this.tags);
    });
  }

  private paint(card: Phaser.GameObjects.Container, color: number): void {
    const bg = card.getData('bg') as Phaser.GameObjects.Graphics;
    const size = card.getData('size') as number;
    const w = (card.getData('w') as number | undefined) ?? size;
    const h = (card.getData('h') as number | undefined) ?? size;
    bg.clear();
    bg.fillStyle(color, 1);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 24);
    bg.lineStyle(5, 0x8dd158, 1);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 24);
  }

  private sunBurst(x: number, y: number): void {
    for (let i = 0; i < 7; i++) {
      const s = this.scene.add.circle(x, y, 14, COLORS.sun).setDepth(960);
      s.setStrokeStyle(3, 0xffffff, 0.85);
      this.scene.tweens.add({
        targets: s,
        x: this.sunFlyTarget.x + Phaser.Math.Between(-14, 14),
        y: this.sunFlyTarget.y + Phaser.Math.Between(-10, 10),
        scale: 0.5,
        duration: 520 + i * 45,
        delay: i * 55,
        ease: 'Cubic.in',
        onComplete: () => {
          s.destroy();
          audio.sfx('sun');
        },
      });
    }
  }

  destroy(): void {
    audio.stopVoice();
    this.root.destroy(true);
  }
}
