import Phaser from 'phaser';
import { COLORS, H, W } from '../config';
import { CHAPTER_NAMES, LEVELS, isLevelUnlocked } from '../data/levels';
import { playedTodayMs, type SaveStore } from '../core/save';
import { audio } from '../audio/AudioDirector';
import {
  SKIN_CATALOG, bigButton, createYaya, drawStorybookBg, emojiText, label, setWrappedText, toast,
  type YayaWidget,
} from '../ui/widgets';
import { addArt } from '../art/TextureFactory';
import { plantKey } from '../art/spec';

const CHAPTER_META = [
  { icon: '🌱', color: 0x43a832, short: '草坪' },
  { icon: '🌸', color: 0xe86c9a, short: '花坛' },
  { icon: '🏠', color: 0xeb8428, short: '屋顶' },
  { icon: '🌙', color: 0x3293cf, short: '拼音' },
  { icon: '🏰', color: 0x845bd6, short: '城堡' },
];

const PER_PAGE = 5;

export class HomeScene extends Phaser.Scene {
  private store!: SaveStore;
  private chapter = 1;
  private page = 0;
  private mapLayer!: Phaser.GameObjects.Container;
  private chapterBtns: Phaser.GameObjects.Container[] = [];
  private yaya!: YayaWidget;
  private bubbleText!: Phaser.GameObjects.Text;
  private wardrobeModal: Phaser.GameObjects.Container | null = null;

  constructor() {
    super('Home');
  }

  init(data: { store: SaveStore; chapter?: number }) {
    this.store = data.store;
    if (data.chapter) {
      this.chapter = data.chapter;
    } else {
      let latest = LEVELS[0];
      for (const lv of LEVELS) {
        if (isLevelUnlocked(lv.id, this.store.data.progress.stars)) latest = lv;
      }
      this.chapter = latest.chapter;
    }
    this.page = this.latestPageForChapter(this.chapter);
    this.chapterBtns = [];
    this.wardrobeModal = null;
  }

  private latestPageForChapter(ch: number): number {
    const list = LEVELS.filter((lv) => lv.chapter === ch);
    let latestIdx = 0;
    list.forEach((lv, i) => {
      if (isLevelUnlocked(lv.id, this.store.data.progress.stars)) latestIdx = i;
    });
    return Math.floor(latestIdx / PER_PAGE);
  }

  create() {
    drawStorybookBg(this, 560);
    this.drawDecorations();

    // ── 1. 紧凑单行顶栏（手机挖孔安全留白） ──
    const titleBg = this.add.graphics();
    titleBg.fillStyle(0x000000, 0.12);
    titleBg.fillRoundedRect(36, 18, 404, 78, 24);
    titleBg.fillStyle(COLORS.cream, 1);
    titleBg.fillRoundedRect(32, 14, 404, 78, 24);
    titleBg.lineStyle(4, COLORS.sun, 1);
    titleBg.strokeRoundedRect(32, 14, 404, 78, 24);
    label(this, 234, 42, '芽芽保卫战', 36, '#3a2d1f').setFontStyle('bold');
    label(this, 234, 74, '100 关幼升小大冒险', 18, '#5a7a42');

    const mins = Math.floor(playedTodayMs(this.store.data) / 60000);
    label(this, W - 224, 54, `今日 ${mins} 分钟`, 20, '#2d526b').setFontStyle('bold');
    bigButton(this, W - 92, 54, 120, 88, '⚙ 家长', () => {
      this.scene.start('Parent', { store: this.store });
    }, { fill: 0x7f9fb3, fontSize: 22, radius: 22 }).setAlpha(0.92);

    // ── 2. 宽大高对比 5 章节切换栏 ──
    CHAPTER_NAMES.forEach((name, idx) => {
      const ch = idx + 1;
      const meta = CHAPTER_META[idx];
      const bx = W / 2 + (idx - 2) * 234;
      const btn = bigButton(this, bx, 148, 216, 84, `${meta.icon} ${meta.short}`, () => {
        this.chapter = ch;
        this.page = this.latestPageForChapter(ch);
        audio.speak(name);
        this.renderChapterMap();
      }, { fill: meta.color, fontSize: 25, radius: 22 });
      this.chapterBtns.push(btn);
    });

    this.mapLayer = this.add.container(0, 0);
    this.renderChapterMap();

    // ── 3. 底部陪伴区 + 儿童高频大按钮（离底边留足安全区） ──
    this.yaya = createYaya(this, 88, 728, this.store.data.progress.equippedSkin, 0.56);
    const bubble = this.add.graphics();
    bubble.fillStyle(COLORS.cream, 0.96);
    bubble.fillRoundedRect(146, 688, 396, 76, 24);
    bubble.lineStyle(4, 0x8dd158, 1);
    bubble.strokeRoundedRect(146, 688, 396, 76, 24);
    this.bubbleText = label(this, 344, 726, '', 20, '#3a2d1f').setFontStyle('bold');
    setWrappedText(this.bubbleText, '点我陪你玩！选一关出发吧', 356);

    this.yaya.container.setSize(120, 120).setInteractive({ useHandCursor: true });
    this.yaya.container.on('pointerup', () => {
      audio.sfx('correct');
      this.yaya.setMood('happy');
      const lines = [
        '芽芽和你一起守草坪！',
        '答对题目就能收好多阳光！',
        '拿三颗星可以开盲盒换装哦！',
      ];
      const msg = lines[Math.floor(Math.random() * lines.length)];
      setWrappedText(this.bubbleText, msg, 356);
      audio.speak(msg);
      this.tweens.add({ targets: this.yaya.container, scale: 1.12, duration: 130, yoyo: true });
      this.time.delayedCall(1200, () => this.yaya.container.active && this.yaya.setMood('idle'));
    });

    const hasPlacement = this.store.data.stats.totalItems === 0;
    if (hasPlacement) {
      bigButton(this, 678, 724, 204, 88, '🎓 入学考试', () => {
        this.scene.start('Placement', { store: this.store });
      }, { fill: 0xffb703, fontSize: 24, textColor: '#5a3d00' });
      this.time.delayedCall(400, () => {
        audio.speak('欢迎来到芽芽保卫战!先参加入学考试,或者直接点关卡玩');
        setWrappedText(this.bubbleText, '先点右边入学考试，或直接选关出发！', 356);
      });
    }

    bigButton(this, hasPlacement ? 900 : 876, 724, hasPlacement ? 204 : 232, 88, '👗 换装衣橱', () => {
      this.openWardrobe();
    }, { fill: 0xff7aa2, fontSize: 25 });

    bigButton(this, hasPlacement ? 1122 : 1124, 724, hasPlacement ? 204 : 232, 88, '📚 植物图鉴', () => {
      this.scene.start('Album', { store: this.store });
    }, { fill: 0x4aa8e0, fontSize: 25 });

    this.input.on('pointerdown', () => audio.unlock());
  }

  private drawDecorations() {
    const spots = [
      { x: 48, y: 650, c: '🌼' },
      { x: 562, y: 672, c: '🌸' },
      { x: 1236, y: 660, c: '🌷' },
    ];
    for (const s of spots) {
      emojiText(this, s.x, s.y, s.c, 30).setAlpha(0.85);
    }
  }

  private renderChapterMap() {
    this.mapLayer.removeAll(true);

    this.chapterBtns.forEach((b, idx) => {
      const active = idx + 1 === this.chapter;
      b.setAlpha(active ? 1 : 0.65);
      b.setScale(active ? 1.06 : 0.96);
    });

    const meta = CHAPTER_META[this.chapter - 1];
    // 全宽冒险地图面板 (x: 36..1244, y: 204..654)
    const panel = this.add.graphics();
    panel.fillStyle(0x000000, 0.12);
    panel.fillRoundedRect(40, 210, 1208, 450, 32);
    panel.fillStyle(COLORS.cream, 0.95);
    panel.fillRoundedRect(36, 204, 1208, 450, 32);
    panel.lineStyle(5, meta.color, 1);
    panel.strokeRoundedRect(36, 204, 1208, 450, 32);
    this.mapLayer.add(panel);

    const list = LEVELS.filter((lv) => lv.chapter === this.chapter);
    const totalPages = Math.max(1, Math.ceil(list.length / PER_PAGE));
    this.page = Phaser.Math.Clamp(this.page, 0, totalPages - 1);
    const chStars = list.reduce((sum, lv) => sum + (this.store.data.progress.stars[lv.id] ?? 0), 0);

    const chTitle = label(
      this, 72, 244,
      `${meta.icon} 第 ${this.chapter} 章 · ${CHAPTER_NAMES[this.chapter - 1]}`,
      28, '#3a2d1f',
    ).setOrigin(0, 0.5).setFontStyle('bold');
    this.mapLayer.add(chTitle);

    this.mapLayer.add(
      label(this, 434, 244, `⭐ ${chStars} / ${list.length * 3}`, 22, '#c97a00').setOrigin(0, 0.5).setFontStyle('bold'),
    );

    // 4 段位分页胶囊 (1-5 / 6-10 / 11-15 / 16-20)
    for (let p = 0; p < totalPages; p++) {
      const px = 838 + p * 106;
      const active = p === this.page;
      const startN = p * PER_PAGE + 1;
      const endN = Math.min(list.length, (p + 1) * PER_PAGE);
      const pill = this.add.container(px, 244);
      const bg = this.add.graphics();
      bg.fillStyle(active ? meta.color : 0xfff5db, 1);
      bg.fillRoundedRect(-46, -24, 92, 48, 16);
      bg.lineStyle(3, active ? 0xffffff : 0xdccaa5, 1);
      bg.strokeRoundedRect(-46, -24, 92, 48, 16);
      const tx = label(this, 0, 0, `${startN}-${endN}`, 20, active ? '#ffffff' : '#6d5c4d').setFontStyle('bold');
      pill.add([bg, tx]);
      pill.setSize(96, 56).setInteractive({ useHandCursor: true });
      pill.on('pointerup', () => {
        if (this.page === p) return;
        audio.sfx('tap');
        this.page = p;
        this.renderChapterMap();
      });
      this.mapLayer.add(pill);
    }

    // 当前页 5 关（超大绘本卡，手机端也宽松好点）
    const slice = list.slice(this.page * PER_PAGE, (this.page + 1) * PER_PAGE);
    const positions = slice.map((_, i) => ({
      x: 240 + i * 200,
      y: 462 + (i % 2 === 0 ? -14 : 14),
    }));

    // 左右大翻页箭头
    const prevBtn = bigButton(this, 86, 462, 74, 156, '◀', () => {
      if (this.page <= 0) return;
      this.page--;
      this.renderChapterMap();
    }, { fill: this.page > 0 ? 0x4aa8e0 : 0xcfd8dc, fontSize: 30, radius: 22 });
    prevBtn.setAlpha(this.page > 0 ? 1 : 0.45);
    this.mapLayer.add(prevBtn);

    const nextBtn = bigButton(this, 1194, 462, 74, 156, '▶', () => {
      if (this.page >= totalPages - 1) return;
      this.page++;
      this.renderChapterMap();
    }, { fill: this.page < totalPages - 1 ? 0x4aa8e0 : 0xcfd8dc, fontSize: 30, radius: 22 });
    nextBtn.setAlpha(this.page < totalPages - 1 ? 1 : 0.45);
    this.mapLayer.add(nextBtn);

    // 温暖绘本花园虚线路径
    if (positions.length > 1) {
      const road = this.add.graphics();
      road.lineStyle(18, 0xe8d4ad, 1);
      road.beginPath();
      road.moveTo(positions[0].x, positions[0].y);
      for (let i = 1; i < positions.length; i++) {
        road.lineTo(positions[i].x, positions[i].y);
      }
      road.strokePath();
      for (let i = 0; i < positions.length - 1; i++) {
        const a = positions[i], b = positions[i + 1];
        for (let t = 0.25; t <= 0.75; t += 0.25) {
          road.fillStyle(0xffffff, 0.92);
          road.fillCircle(Phaser.Math.Linear(a.x, b.x, t), Phaser.Math.Linear(a.y, b.y, t), 5);
        }
      }
      this.mapLayer.add(road);
    }

    let focusId = list[0]?.id;
    for (const lv of list) {
      if (isLevelUnlocked(lv.id, this.store.data.progress.stars)) focusId = lv.id;
    }

    slice.forEach((lv, i) => {
      const { x, y } = positions[i];
      const unlocked = isLevelUnlocked(lv.id, this.store.data.progress.stars);
      const stars = this.store.data.progress.stars[lv.id] ?? 0;
      const isFocus = unlocked && lv.id === focusId && stars === 0;

      const node = this.add.container(x, y);
      if (isFocus) {
        const halo = this.add.circle(0, 0, 108, COLORS.sun, 0.34);
        this.tweens.add({ targets: halo, scale: 1.09, alpha: 0.12, duration: 750, yoyo: true, repeat: -1 });
        node.add(halo);
      }

      const cardBg = this.add.graphics();
      cardBg.fillStyle(0x000000, 0.14);
      cardBg.fillRoundedRect(-89, -125, 182, 258, 26);
      cardBg.fillStyle(unlocked ? 0xffffff : 0xe6ebee, 1);
      cardBg.fillRoundedRect(-91, -129, 182, 258, 26);
      cardBg.lineStyle(5, unlocked ? meta.color : 0xb0bec5, 1);
      cardBg.strokeRoundedRect(-91, -129, 182, 258, 26);
      node.add(cardBg);

      // 左上关卡编号胶囊
      const pill = this.add.graphics();
      pill.fillStyle(unlocked ? COLORS.sun : 0xb0bec5, 1);
      pill.fillRoundedRect(-79, -117, 64, 30, 15);
      const num = label(this, -47, -102, `${lv.chapter}-${lv.index}`, 18, '#3a2d1f').setFontStyle('bold');
      node.add([pill, num]);

      // 放大植物图标（手机屏一目了然）
      const heroPlant = lv.plants[Math.min(1, lv.plants.length - 1)] ?? 'peasprout';
      const icon = addArt(this, 0, -28, plantKey(heroPlant)).setScale(0.52);
      if (!unlocked) icon.setTint(0x78909c).setAlpha(0.5);
      node.add(icon);

      if (!unlocked) {
        node.add(emojiText(this, 0, -28, '🔒', 44));
      }

      const nm = label(this, 0, 58, lv.name, 22, unlocked ? '#3a2d1f' : '#6c7a82').setFontStyle('bold');
      node.add(nm);

      const starStr = unlocked ? '⭐'.repeat(stars) + '☆'.repeat(3 - stars) : '待解锁';
      node.add(label(this, 0, 96, starStr, unlocked ? 26 : 18, unlocked ? '#ff9800' : '#90a4ae'));

      node.setSize(182, 258);
      node.setInteractive({ useHandCursor: true });
      node.on('pointerdown', () => {
        audio.unlock();
        audio.sfx('tap');
        this.tweens.add({ targets: node, scale: 0.94, duration: 70, yoyo: true });
      });
      node.on('pointerup', () => {
        if (!unlocked) {
          toast(this, '先通过前一关就能玩啦！');
          return;
        }
        audio.speak(lv.name);
        this.scene.start('Battle', { levelId: lv.id, store: this.store });
      });

      this.mapLayer.add(node);
    });
  }

  private openWardrobe() {
    this.wardrobeModal?.destroy();
    const modal = this.add.container(0, 0).setDepth(700);
    this.wardrobeModal = modal;

    modal.add(this.add.rectangle(W / 2, H / 2, W, H, COLORS.dim, 0.58).setInteractive());
    const box = this.add.graphics();
    box.fillStyle(COLORS.cream, 1);
    box.fillRoundedRect(210, 96, 860, 608, 32);
    box.lineStyle(6, 0xff7aa2, 1);
    box.strokeRoundedRect(210, 96, 860, 608, 32);
    modal.add(box);

    modal.add(label(this, W / 2, 148, '👗 小芽芽的换装衣橱', 38, '#3a2d1f').setFontStyle('bold'));
    modal.add(label(this, W / 2, 194, '拿 3 颗星开盲盒，就能收集好看的小装扮！', 22, '#6d5c4d'));

    const owned = new Set(this.store.data.progress.skins);
    const equipped = this.store.data.progress.equippedSkin;

    SKIN_CATALOG.forEach((sk, i) => {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const x = W / 2 + (col - 1.5) * 186;
      const y = 304 + row * 158;
      const has = owned.has(sk.id);
      const active = equipped === sk.id;

      const card = this.add.container(x, y);
      const bg = this.add.graphics();
      bg.fillStyle(active ? 0xfff0b3 : has ? 0xffffff : 0xebeff2, 1);
      bg.fillRoundedRect(-78, -68, 156, 136, 22);
      bg.lineStyle(active ? 6 : 3, active ? 0xffb703 : has ? 0x88d468 : 0xcfd8dc, 1);
      bg.strokeRoundedRect(-78, -68, 156, 136, 22);
      card.add(bg);

      const ico = emojiText(this, 0, -16, sk.id, 56);
      if (!has) ico.setAlpha(0.28);
      card.add(ico);
      card.add(label(this, 0, 42, has ? (active ? '已戴上' : sk.name) : '未收集', 20, active ? '#b86b00' : '#3a2d1f'));

      card.setSize(156, 136).setInteractive({ useHandCursor: true });
      card.on('pointerup', () => {
        if (!has) {
          audio.sfx('wrong');
          toast(this, '在关卡拿 3 颗星开盲盒就能获得！');
          return;
        }
        audio.sfx('correct');
        this.store.data.progress.equippedSkin = sk.id;
        this.store.touch();
        this.store.flush();
        this.yaya.setSkin(sk.id);
        this.yaya.setMood('happy');
        audio.speak(`戴上${sk.name}真好看`);
        this.openWardrobe();
      });
      modal.add(card);
    });

    modal.add(bigButton(this, W / 2 - 140, 636, 220, 88, '摘下装扮', () => {
      this.store.data.progress.equippedSkin = null;
      this.store.touch();
      this.store.flush();
      this.yaya.setSkin(null);
      this.openWardrobe();
    }, { fill: 0x8fa8b8, fontSize: 26 }));

    modal.add(bigButton(this, W / 2 + 140, 636, 220, 88, '好啦', () => {
      modal.destroy();
      this.wardrobeModal = null;
    }, { fill: 0x58c242, fontSize: 28 }));
  }
}
