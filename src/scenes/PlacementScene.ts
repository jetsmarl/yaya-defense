import Phaser from 'phaser';
import type { Item } from '../core/types';
import { COLORS, H, W } from '../config';
import { Placement, newSkillState } from '../core/adaptive';
import { Rng } from '../core/rng';
import { getCachedStaticBank } from '../data/bank-cache';
import { SKILLS, DOMAIN_NAMES, type Domain } from '../data/skills';
import type { SaveStore } from '../core/save';
import { audio } from '../audio/AudioDirector';
import { QuizOverlay } from '../quiz/QuizOverlay';
import { bigButton, createYaya, drawStorybookBg, label, setWrappedText, viewportRect } from '../ui/widgets';

/**
 * 入学测评:每个域 3 题二分探底，包装成「入学小闯关」。
 */
export class PlacementScene extends Phaser.Scene {
  private store!: SaveStore;
  private rng = new Rng();
  private bank: Item[] = [];
  private domains: Domain[] = ['math', 'hanzi', 'think', 'pinyin'];
  private di = 0;
  private placement = new Placement();
  private overlay: QuizOverlay | null = null;
  private title!: Phaser.GameObjects.Text;
  private sub!: Phaser.GameObjects.Text;
  private btnLayer!: Phaser.GameObjects.Container;
  private busy = false;
  private pendingTimer: Phaser.Time.TimerEvent | null = null;

  constructor() {
    super('Placement');
  }

  init(data: { store: SaveStore }) {
    this.store = data.store;
    this.rng = new Rng(Date.now() >>> 0);
    this.bank = getCachedStaticBank();
    this.di = 0;
    this.placement = new Placement();
    this.busy = false;
    this.overlay = null;
    this.pendingTimer = null;
  }

  private clearPending() {
    this.pendingTimer?.remove(false);
    this.pendingTimer = null;
  }

  private scheduleNext(delayMs: number) {
    this.clearPending();
    this.pendingTimer = this.time.delayedCall(delayMs, () => {
      this.pendingTimer = null;
      if (this.scene.isActive()) this.askNext();
    });
  }

  private goHome() {
    this.clearPending();
    this.overlay?.destroy();
    this.overlay = null;
    this.busy = false;
    audio.stopVoice();
    this.scene.start('Home', { store: this.store });
  }

  create() {
    drawStorybookBg(this, 580);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.14);
    g.fillRoundedRect(226, 176, 840, 440, 32);
    g.fillStyle(COLORS.cream, 1);
    g.fillRoundedRect(220, 170, 840, 440, 32);
    g.lineStyle(6, COLORS.sun, 1);
    g.strokeRoundedRect(220, 170, 840, 440, 32);

    const heroName = this.store.data.child.nickname;
    createYaya(this, 310, 390, this.store.data.progress.equippedSkin, 0.95);
    this.title = label(this, W / 2 + 70, 256, `🎓 ${heroName}的入学小闯关`, 46, '#3a2d1f').setFontStyle('bold');
    this.sub = label(this, W / 2 + 70, 344, '', 28, '#5a7a42');
    this.btnLayer = this.add.container(0, 0);

    this.btnLayer.add(bigButton(this, W / 2 + 70, 496, 280, 102, '开始闯关！', () => this.askNext(), {
      fill: 0x58c242, fontSize: 34,
    }));
    const vp = viewportRect(this);
    bigButton(this, vp.left + vp.safeX + 90, 64, 160, 88, '回地图', () => {
      this.goHome();
    }, { fill: 0xff9b42, fontSize: 24 });
    this.events.once('shutdown', () => {
      this.clearPending();
      this.overlay?.destroy();
      this.overlay = null;
    });

    audio.speak(`${heroName}，我们来参加入学小闯关，答对就有小星星`);
    setWrappedText(this.sub, '先玩数学、识字和思维（每科 3 题），拼音放在最后，可以自由选择！', 520);
  }

  private currentDomain(): Domain {
    return this.domains[this.di];
  }

  private askNext() {
    if (this.busy) return;
    this.btnLayer.removeAll(true);
    const lv = this.placement.nextLevel();
    if (lv === null) { this.finishDomain(); return; }

    const domain = this.currentDomain();
    const skillIds = SKILLS.filter((s) => s.domain === domain && s.implemented).map((s) => s.id);
    const pool = this.bank.filter((i) => skillIds.includes(i.skill) && i.level === lv);
    const fallback = this.bank.filter((i) => skillIds.includes(i.skill));
    const candidates = pool.length ? pool : fallback;
    if (!candidates.length) { this.finishDomain(); return; }

    const item = this.rng.pick(candidates);
    this.title.setText(`${DOMAIN_NAMES[domain]} 小闯关`);
    setWrappedText(this.sub, '认真听题目，点你觉得对的那个', 520);
    this.busy = true;
    this.overlay = new QuizOverlay(this, item, {
      onResolve: (attempt) => {
        this.overlay = null;
        this.busy = false;
        this.placement.answer(attempt > 0);
        this.scheduleNext(350);
      },
      onDismiss: () => {
        this.clearPending();
        this.overlay = null;
        this.busy = false;
        this.title.setText(`🎓 ${this.store.data.child.nickname}的入学小闯关`);
        setWrappedText(this.sub, '先休息一下，可以随时点下面继续闯关或回地图！', 520);
        this.btnLayer.removeAll(true);
        this.btnLayer.add(bigButton(this, 576, 496, 240, 96, '继续闯关！', () => this.askNext(), {
          fill: 0x58c242, fontSize: 30,
        }));
        this.btnLayer.add(bigButton(this, 856, 496, 220, 96, '回地图', () => this.goHome(), {
          fill: 0xff9b42, fontSize: 30,
        }));
      },
    }, this.store.data.progress.equippedSkin, this.store.data.child.nickname);
  }

  private finishDomain() {
    const domain = this.currentDomain();
    const level = this.placement.result();
    for (const s of SKILLS.filter((x) => x.domain === domain && x.implemented)) {
      const prev = this.store.data.skills[s.id];
      this.store.setSkill(s.id, { ...newSkillState(level), seen: prev?.seen ?? 0, correct: prev?.correct ?? 0 });
    }
    this.store.flush();
    this.di++;
    if (this.di >= this.domains.length) { this.finishAll(); return; }
    if (this.currentDomain() === 'pinyin') {
      this.promptPinyinChoice(domain, level);
      return;
    }
    this.placement = new Placement();
    this.title.setText(`${DOMAIN_NAMES[domain]} 定好啦！`);
    setWrappedText(this.sub, `从第 ${level} 阶开始。下一科：${DOMAIN_NAMES[this.currentDomain()]}`, 520);
    audio.speak(`${DOMAIN_NAMES[domain]}过关啦，接下来玩${DOMAIN_NAMES[this.currentDomain()]}`);
    this.scheduleNext(1400);
  }

  private promptPinyinChoice(prevDomain: Domain, prevLevel: number) {
    this.placement = new Placement();
    this.btnLayer.removeAll(true);
    this.title.setText('🌟 基础三科定好啦！');
    setWrappedText(
      this.sub,
      `${DOMAIN_NAMES[prevDomain]}从第 ${prevLevel} 阶开始。拼音对小朋友有点难，可以先跳过直接守草坪，也可以挑战 3 道拼音题！`,
      520,
    );
    audio.speak('数学、识字和思维定好啦！拼音有点难，你可以先跳过，也可以挑战一下');

    this.btnLayer.add(bigButton(this, 576, 496, 268, 96, '先跳过，去守草坪！', () => {
      for (const s of SKILLS.filter((x) => x.domain === 'pinyin' && x.implemented)) {
        const prev = this.store.data.skills[s.id];
        this.store.setSkill(s.id, { ...newSkillState(1), seen: prev?.seen ?? 0, correct: prev?.correct ?? 0 });
      }
      this.store.flush();
      this.finishAll();
    }, { fill: 0x58c242, fontSize: 24 }));

    this.btnLayer.add(bigButton(this, 864, 496, 268, 96, '挑战拼音加试', () => {
      this.btnLayer.removeAll(true);
      this.askNext();
    }, { fill: 0x4aa8e0, fontSize: 24 }));
  }

  private finishAll() {
    this.overlay?.destroy();
    this.btnLayer.removeAll(true);
    this.title.setText('🎉 闯关完成！');
    setWrappedText(this.sub, '已经帮你选好最合适的小题目啦，快去守草坪吧！', 520);
    audio.speak('闯关完成，去守草坪吧');
    for (let i = 0; i < 30; i++) {
      const c = this.add.rectangle(
        Phaser.Math.Between(240, 1040), 200,
        Phaser.Math.Between(8, 15), Phaser.Math.Between(8, 15),
        [0xffd23f, 0xff8fa3, 0x58c242, 0x4aa8e0][i % 4],
      ).setDepth(700);
      this.tweens.add({
        targets: c, y: H + 40, angle: Phaser.Math.Between(-360, 360),
        duration: Phaser.Math.Between(1100, 1900), ease: 'Cubic.in',
        onComplete: () => c.destroy(),
      });
    }
    this.btnLayer.add(bigButton(this, W / 2 + 70, 496, 280, 102, '去守草坪！', () => {
      this.goHome();
    }, { fill: 0x58c242, fontSize: 34 }));
  }
}
