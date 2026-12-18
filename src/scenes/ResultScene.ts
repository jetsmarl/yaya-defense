import Phaser from 'phaser';
import type { BattleOutcome } from '../core/types';
import { COLORS, H, W } from '../config';
import { levelById, nextLevelId } from '../data/levels';
import type { SaveStore } from '../core/save';
import { audio } from '../audio/AudioDirector';
import { SKIN_CATALOG, bigButton, createYaya, drawStorybookBg, emojiText, label } from '../ui/widgets';

/** 结算：先肯定答对的成就，再温和激励。3 星可开一次盲盒并一键穿戴。 */
export class ResultScene extends Phaser.Scene {
  private outcome!: BattleOutcome;
  private store!: SaveStore;

  constructor() {
    super('Result');
  }

  init(data: { outcome: BattleOutcome; store: SaveStore }) {
    this.outcome = data.outcome;
    this.store = data.store;
  }

  create() {
    const o = this.outcome;
    drawStorybookBg(this, 590);

    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.14);
    g.fillRoundedRect(176, 62, 936, 650, 34);
    g.fillStyle(COLORS.cream, 1);
    g.fillRoundedRect(170, 56, 936, 650, 34);
    g.lineStyle(6, COLORS.sun, 1);
    g.strokeRoundedRect(170, 56, 936, 650, 34);

    // 左侧小芽芽加油
    const yaya = createYaya(this, 290, 290, this.store.data.progress.equippedSkin, 1.0);
    yaya.setMood(o.stars >= 1 ? 'happy' : 'idle');

    const heroName = this.store.data.child.nickname;
    const headline = !o.defended
      ? `💪 ${heroName}下次一定行！`
      : o.stars >= 3
        ? `🏆 ${heroName}大获全胜！`
        : `🎉 ${heroName}守住草坪啦！`;
    label(this, W / 2 + 40, 122, headline, 50, '#3a2d1f').setFontStyle('bold');

    // 星星逐颗弹出
    for (let i = 0; i < 3; i++) {
      const got = i < o.stars;
      const t = label(this, W / 2 + 40 + (i - 1) * 124, 224, got ? '⭐' : '☆', 84, got ? '#ffb703' : '#b0bec5');
      t.setScale(0);
      this.tweens.add({
        targets: t,
        scale: 1,
        duration: 320,
        delay: 240 + i * 240,
        ease: 'Back.out',
        onStart: () => got && audio.sfx('correct'),
      });
    }

    const acc = o.itemsAnswered ? Math.round((o.itemsCorrect / o.itemsAnswered) * 100) : 0;
    label(this, W / 2 + 40, 326, `${heroName}答对了 ${o.itemsCorrect} 道题！`, 38, '#3a2d1f').setFontStyle('bold');
    label(this, W / 2 + 40, 376, `一共答了 ${o.itemsAnswered} 道 · 正确率 ${acc}%`, 26, '#5a7a42');
    const resultVoice = !o.defended
      ? `${heroName}别灰心，下次一定能守住！`
      : o.stars >= 3
        ? `${heroName}太厉害了，拿到三颗星！`
        : `${heroName}守住草坪啦，你真棒！`;
    audio.speak(resultVoice);

    if (o.stars >= 3) {
      let boxOpened = false;
      const box = emojiText(this, W / 2 + 40, 466, '🎁', 86).setInteractive({ useHandCursor: true });
      const tip = label(this, W / 2 + 40, 534, '点一下开盲盒！(每次限开 1 个)', 24, '#d97706').setFontStyle('bold');
      const wobble = this.tweens.add({ targets: box, angle: { from: -8, to: 8 }, duration: 480, yoyo: true, repeat: -1 });

      box.on('pointerup', () => {
        if (boxOpened) return;
        boxOpened = true;
        wobble.stop();
        box.setAngle(0);
        box.disableInteractive();
        audio.sfx('burst');

        const owned = new Set(this.store.data.progress.skins);
        const unowned = SKIN_CATALOG.filter((s) => !owned.has(s.id));
        const pool = unowned.length ? unowned : [...SKIN_CATALOG];
        const prize = pool[Math.floor(Math.random() * pool.length)];

        box.setText(prize.id);
        tip.setText(`获得「${prize.name}」！`);
        this.tweens.add({ targets: box, scale: 1.45, duration: 280, yoyo: true });

        if (!owned.has(prize.id)) {
          this.store.data.progress.skins.push(prize.id);
        }
        this.store.touch();
        this.store.flush();
        audio.speak(`恭喜获得${prize.name}`);
        this.confetti();

        const wearBtn = bigButton(this, W / 2 + 250, 480, 190, 88, '马上戴上', () => {
          this.store.data.progress.equippedSkin = prize.id;
          this.store.touch();
          this.store.flush();
          yaya.setSkin(prize.id);
          yaya.setMood('happy');
          audio.sfx('correct');
          audio.speak(`小芽芽戴上${prize.name}啦`);
          wearBtn.destroy();
        }, { fill: 0xff7aa2, fontSize: 26 });
      });
    } else {
      label(this, W / 2 + 40, 476, '答满 6 道题、正确率 80% 就能拿 3 星盲盒哦！', 25, '#5a7a42');
    }

    const next = nextLevelId(o.levelId);
    const actions: { label: string; fill: number; fn: () => void }[] = [
      { label: '再玩一次', fill: 0x4aa8e0, fn: () => this.scene.start('Battle', { levelId: o.levelId, store: this.store }) },
    ];
    if (next && o.stars >= 1) {
      actions.push({ label: '下一关 ▶', fill: 0x58c242, fn: () => this.scene.start('Battle', { levelId: next, store: this.store }) });
    }
    actions.push({ label: '回地图', fill: 0xff9b42, fn: () => this.scene.start('Home', { store: this.store }) });
    actions.forEach((act, idx) => {
      const bx = W / 2 + (idx - (actions.length - 1) / 2) * 268;
      bigButton(this, bx, 636, 236, 92, act.label, act.fn, { fill: act.fill, fontSize: 28 });
    });

    label(this, W / 2, 748, levelById(o.levelId).name, 24, '#3a2d1f').setFontStyle('bold');
  }

  private confetti() {
    const colors = [0xffd23f, 0xff8fa3, 0x58c242, 0x4aa8e0, 0xf15bb5];
    for (let i = 0; i < 40; i++) {
      const c = this.add.rectangle(
        Phaser.Math.Between(200, 1080), 100,
        Phaser.Math.Between(8, 16), Phaser.Math.Between(8, 16),
        colors[i % colors.length],
      ).setDepth(600);
      this.tweens.add({
        targets: c,
        y: H + 40,
        x: c.x + Phaser.Math.Between(-140, 140),
        angle: Phaser.Math.Between(-360, 360),
        duration: Phaser.Math.Between(1100, 2000),
        ease: 'Cubic.in',
        onComplete: () => c.destroy(),
      });
    }
  }
}
