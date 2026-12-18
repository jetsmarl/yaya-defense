import Phaser from 'phaser';
import { COLORS, H, W } from '../config';
import { CHAPTER_NAMES, LEVELS, isLevelUnlocked } from '../data/levels';
import { playedTodayMs, type SaveStore } from '../core/save';
import { audio } from '../audio/AudioDirector';
import {
  SKIN_CATALOG, bigButton, createYaya, drawStorybookBg, emojiText, label, setWrappedText, toast,
  viewportRect, type YayaWidget,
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
  private uiLayer!: Phaser.GameObjects.Container;
  private mapLayer!: Phaser.GameObjects.Container;
  private chapterBtns: Phaser.GameObjects.Container[] = [];
  private yaya!: YayaWidget;
  private bubbleText!: Phaser.GameObjects.Text;
  private bubbleWrapW = 356;
  private wardrobeModal: Phaser.GameObjects.Container | null = null;
  private welcomeSpoken = false;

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
    this.welcomeSpoken = false;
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
    this.uiLayer = this.add.container(0, 0);
    this.mapLayer = this.add.container(0, 0);
    this.buildResponsiveUi();

    const onResize = () => {
      if (!this.scene.isActive()) return;
      this.buildResponsiveUi();
    };
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => this.scale.off('resize', onResize));
    this.input.on('pointerdown', () => audio.unlock());
  }

  private buildResponsiveUi() {
    this.uiLayer.removeAll(true);
    this.chapterBtns = [];

    const vp = viewportRect(this);
    const xMin = vp.left + vp.safeX;
    const xMax = vp.right - vp.safeX;
    const usableW = xMax - xMin;

    // 草地装饰小花随视口左右舒展
    for (const s of [
      { x: xMin + 24, y: 652, c: '🌼' },
      { x: W / 2 - 40, y: 672, c: '🌸' },
      { x: xMax - 20, y: 658, c: '🌷' },
    ]) {
      this.uiLayer.add(emojiText(this, s.x, s.y, s.c, 30).setAlpha(0.85));
    }

    // ── 1. 顶部栏（左Logo标题 + 中央「黄恩言」小勇士荣誉铭牌 + 右今日时长 & 家长按钮） ──
    const heroName = this.store.data.child.nickname;
    const totalStars = Object.values(this.store.data.progress.stars).reduce<number>((s, n) => s + n, 0);
    const rankTitle = totalStars >= 100 ? '👑 植物大将军'
      : totalStars >= 45 ? '🌟 智多星队长'
        : totalStars >= 15 ? '🌻 阳光小卫士'
          : '🌱 见习小勇士';

    const hasLogo = this.textures.exists('app_logo');
    const titleW = Math.min(350, Math.max(300, Math.round(usableW * 0.27)));
    const titleBg = this.add.graphics();
    titleBg.fillStyle(0x000000, 0.12);
    titleBg.fillRoundedRect(xMin + 4, 18, titleW, 78, 24);
    titleBg.fillStyle(COLORS.cream, 1);
    titleBg.fillRoundedRect(xMin, 14, titleW, 78, 24);
    titleBg.lineStyle(4, COLORS.sun, 1);
    titleBg.strokeRoundedRect(xMin, 14, titleW, 78, 24);
    this.uiLayer.add(titleBg);
    if (hasLogo) {
      this.uiLayer.add(this.add.image(xMin + 42, 53, 'app_logo').setDisplaySize(58, 58));
    }
    const textCx = xMin + (hasLogo ? 36 + (titleW - 36) / 2 : titleW / 2);
    this.uiLayer.add(label(this, textCx, 41, '芽芽保卫战', 32, '#3a2d1f').setFontStyle('bold'));
    this.uiLayer.add(label(this, textCx, 72, '100 关幼升小大冒险', 17, '#5a7a42'));

    const badgeLeft = xMin + titleW + 14;
    const badgeRight = xMax - 282;
    const badgeW = Math.min(480, badgeRight - badgeLeft);
    if (badgeW >= 220) {
      const badgeX = Math.round((badgeLeft + badgeRight - badgeW) / 2);
      const badgeBg = this.add.graphics();
      badgeBg.fillStyle(0x000000, 0.12);
      badgeBg.fillRoundedRect(badgeX + 4, 18, badgeW, 78, 24);
      badgeBg.fillStyle(0xfff7dc, 1);
      badgeBg.fillRoundedRect(badgeX, 14, badgeW, 78, 24);
      badgeBg.lineStyle(4, 0xff9b42, 1);
      badgeBg.strokeRoundedRect(badgeX, 14, badgeW, 78, 24);
      this.uiLayer.add(badgeBg);

      const badgeCx = badgeX + badgeW / 2;
      this.uiLayer.add(
        label(this, badgeCx, 40, `👑 闯关小勇士 · ${heroName}`, 26, '#b85d00').setFontStyle('bold'),
      );
      this.uiLayer.add(
        label(this, badgeCx, 71, `${rankTitle} · ⭐ ${totalStars} 颗星`, 18, '#4a6b4f').setFontStyle('bold'),
      );
    }

    const mins = Math.floor(playedTodayMs(this.store.data) / 60000);
    this.uiLayer.add(
      label(this, xMax - 144, 54, `今日 ${mins} 分钟`, 20, '#2d526b').setOrigin(1, 0.5).setFontStyle('bold'),
    );
    this.uiLayer.add(
      bigButton(this, xMax - 60, 54, 120, 88, '⚙ 家长', () => {
        this.scene.start('Parent', { store: this.store });
      }, { fill: 0x7f9fb3, fontSize: 22, radius: 22 }).setAlpha(0.92),
    );

    // ── 2. 5 大章节宽标签（跨全屏均分铺满） ──
    const tabGap = usableW > 1360 ? 22 : 16;
    const tabW = Math.min(310, Math.floor((usableW - tabGap * 4) / 5));
    const totalTabsW = tabW * 5 + tabGap * 4;
    const tabStart = W / 2 - totalTabsW / 2 + tabW / 2;

    CHAPTER_NAMES.forEach((name, idx) => {
      const ch = idx + 1;
      const meta = CHAPTER_META[idx];
      const bx = tabStart + idx * (tabW + tabGap);
      const btn = bigButton(this, bx, 148, tabW, 84, `${meta.icon} ${meta.short}`, () => {
        this.chapter = ch;
        this.page = this.latestPageForChapter(ch);
        audio.speak(name);
        this.renderChapterMap();
      }, { fill: meta.color, fontSize: 26, radius: 22 });
      this.uiLayer.add(btn);
      this.chapterBtns.push(btn);
    });

    // ── 3. 底部陪伴区 + 儿童高频大按钮（自适应左右铺满） ──
    const hasPlacement = this.store.data.stats.totalItems === 0;
    const btnW = usableW > 1420 ? 228 : hasPlacement ? 202 : 228;
    const btnGap = 16;
    const btns: { text: string; fill: number; textColor?: string; onTap: () => void }[] = [];
    if (hasPlacement) {
      btns.push({
        text: '🎓 入学考试', fill: 0xffb703, textColor: '#5a3d00',
        onTap: () => this.scene.start('Placement', { store: this.store }),
      });
    }
    btns.push({ text: '👗 换装衣橱', fill: 0xff7aa2, onTap: () => this.openWardrobe() });
    btns.push({
      text: '📚 植物图鉴', fill: 0x4aa8e0,
      onTap: () => this.scene.start('Album', { store: this.store }),
    });

    const totalBtnW = btns.length * btnW + (btns.length - 1) * btnGap;
    const btnStartX = xMax - totalBtnW + btnW / 2;
    btns.forEach((b, idx) => {
      this.uiLayer.add(
        bigButton(this, btnStartX + idx * (btnW + btnGap), 724, btnW, 88, b.text, b.onTap, {
          fill: b.fill, textColor: b.textColor, fontSize: 25,
        }),
      );
    });

    const bubbleLeft = xMin + 106;
    const bubbleRight = Math.max(bubbleLeft + 260, xMax - totalBtnW - 22);
    const bubbleW = bubbleRight - bubbleLeft;
    this.bubbleWrapW = Math.max(220, bubbleW - 40);

    this.yaya = createYaya(this, xMin + 52, 728, this.store.data.progress.equippedSkin, 0.56);
    this.uiLayer.add(this.yaya.container);

    const bubble = this.add.graphics();
    bubble.fillStyle(COLORS.cream, 0.96);
    bubble.fillRoundedRect(bubbleLeft, 688, bubbleW, 76, 24);
    bubble.lineStyle(4, 0x8dd158, 1);
    bubble.strokeRoundedRect(bubbleLeft, 688, bubbleW, 76, 24);
    this.uiLayer.add(bubble);

    this.bubbleText = label(this, bubbleLeft + bubbleW / 2, 726, '', 21, '#3a2d1f').setFontStyle('bold');
    setWrappedText(
      this.bubbleText,
      hasPlacement ? `${heroName}，先点右边入学考试，或直接选关出发！` : `${heroName}，今天我们去闯哪一关呀？`,
      this.bubbleWrapW,
    );
    this.uiLayer.add(this.bubbleText);

    this.yaya.container.setSize(120, 120).setInteractive({ useHandCursor: true });
    this.yaya.container.on('pointerup', () => {
      audio.sfx('correct');
      this.yaya.setMood('happy');
      const lines = [
        `${heroName}，芽芽和你一起守草坪！`,
        `${heroName}答对题目就能收好多阳光！`,
        `${heroName}拿三颗星就能开盲盒换装哦！`,
      ];
      const msg = lines[Math.floor(Math.random() * lines.length)];
      setWrappedText(this.bubbleText, msg, this.bubbleWrapW);
      audio.speak(msg);
      this.tweens.add({ targets: this.yaya.container, scale: 1.12, duration: 130, yoyo: true });
      this.time.delayedCall(1200, () => this.yaya.container.active && this.yaya.setMood('idle'));
    });

    if (hasPlacement && !this.welcomeSpoken) {
      this.welcomeSpoken = true;
      this.time.delayedCall(400, () => {
        if (this.scene.isActive()) {
          audio.speak(`${heroName}，欢迎来到芽芽保卫战!先参加入学考试,或者直接点关卡玩`);
        }
      });
    }

    this.renderChapterMap();
  }

  private renderChapterMap() {
    this.mapLayer.removeAll(true);

    this.chapterBtns.forEach((b, idx) => {
      const active = idx + 1 === this.chapter;
      b.setAlpha(active ? 1 : 0.65);
      b.setScale(active ? 1.06 : 0.96);
    });

    const vp = viewportRect(this);
    const xMin = vp.left + vp.safeX;
    const xMax = vp.right - vp.safeX;
    const panelW = xMax - xMin;
    const meta = CHAPTER_META[this.chapter - 1];

    // 全宽冒险地图面板（按实际手机/平板宽度撑满）
    const panel = this.add.graphics();
    panel.fillStyle(0x000000, 0.12);
    panel.fillRoundedRect(xMin + 4, 210, panelW, 450, 32);
    panel.fillStyle(COLORS.cream, 0.95);
    panel.fillRoundedRect(xMin, 204, panelW, 450, 32);
    panel.lineStyle(5, meta.color, 1);
    panel.strokeRoundedRect(xMin, 204, panelW, 450, 32);
    this.mapLayer.add(panel);

    const list = LEVELS.filter((lv) => lv.chapter === this.chapter);
    const totalPages = Math.max(1, Math.ceil(list.length / PER_PAGE));
    this.page = Phaser.Math.Clamp(this.page, 0, totalPages - 1);
    const chStars = list.reduce((sum, lv) => sum + (this.store.data.progress.stars[lv.id] ?? 0), 0);

    const chTitle = label(
      this, xMin + 34, 244,
      `${meta.icon} 第 ${this.chapter} 章 · ${CHAPTER_NAMES[this.chapter - 1]}`,
      28, '#3a2d1f',
    ).setOrigin(0, 0.5).setFontStyle('bold');
    this.mapLayer.add(chTitle);

    this.mapLayer.add(
      label(this, xMin + 392, 244, `⭐ ${chStars} / ${list.length * 3}`, 22, '#c97a00').setOrigin(0, 0.5).setFontStyle('bold'),
    );

    // 4 段位分页胶囊靠右对齐
    const segW = Math.min(118, Math.max(90, Math.floor(panelW * 0.072)));
    const segGap = 12;
    for (let p = 0; p < totalPages; p++) {
      const px = xMax - 32 - segW / 2 - (totalPages - 1 - p) * (segW + segGap);
      const active = p === this.page;
      const startN = p * PER_PAGE + 1;
      const endN = Math.min(list.length, (p + 1) * PER_PAGE);
      const pill = this.add.container(px, 244);
      const bg = this.add.graphics();
      bg.fillStyle(active ? meta.color : 0xfff5db, 1);
      bg.fillRoundedRect(-segW / 2, -24, segW, 48, 16);
      bg.lineStyle(3, active ? 0xffffff : 0xdccaa5, 1);
      bg.strokeRoundedRect(-segW / 2, -24, segW, 48, 16);
      const tx = label(this, 0, 0, `${startN}-${endN}`, 20, active ? '#ffffff' : '#6d5c4d').setFontStyle('bold');
      pill.add([bg, tx]);
      pill.setSize(segW + 4, 56).setInteractive({ useHandCursor: true });
      pill.on('pointerup', () => {
        if (this.page === p) return;
        audio.sfx('tap');
        this.page = p;
        this.renderChapterMap();
      });
      this.mapLayer.add(pill);
    }

    // 当前页 5 张关卡卡在左右箭头之间全宽均分
    const prevBtn = bigButton(this, xMin + 52, 462, 74, 168, '◀', () => {
      if (this.page <= 0) return;
      this.page--;
      this.renderChapterMap();
    }, { fill: this.page > 0 ? 0x4aa8e0 : 0xcfd8dc, fontSize: 30, radius: 22 });
    prevBtn.setAlpha(this.page > 0 ? 1 : 0.45);
    this.mapLayer.add(prevBtn);

    const nextBtn = bigButton(this, xMax - 52, 462, 74, 168, '▶', () => {
      if (this.page >= totalPages - 1) return;
      this.page++;
      this.renderChapterMap();
    }, { fill: this.page < totalPages - 1 ? 0x4aa8e0 : 0xcfd8dc, fontSize: 30, radius: 22 });
    nextBtn.setAlpha(this.page < totalPages - 1 ? 1 : 0.45);
    this.mapLayer.add(nextBtn);

    const slice = list.slice(this.page * PER_PAGE, (this.page + 1) * PER_PAGE);
    const innerLeft = xMin + 106;
    const innerRight = xMax - 106;
    const innerW = innerRight - innerLeft;
    const step = innerW / PER_PAGE;
    const cardW = Math.min(244, Math.max(178, Math.floor(step - 18)));
    const cardH = 260;

    const positions = slice.map((_, i) => ({
      x: innerLeft + step * (i + 0.5),
      y: 462 + (i % 2 === 0 ? -14 : 14),
    }));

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
        const halo = this.add.circle(0, 0, Math.round(cardW * 0.58), COLORS.sun, 0.34);
        this.tweens.add({ targets: halo, scale: 1.09, alpha: 0.12, duration: 750, yoyo: true, repeat: -1 });
        node.add(halo);
      }

      const cardBg = this.add.graphics();
      cardBg.fillStyle(0x000000, 0.14);
      cardBg.fillRoundedRect(-cardW / 2 + 2, -cardH / 2 + 4, cardW, cardH, 26);
      cardBg.fillStyle(unlocked ? 0xffffff : 0xe6ebee, 1);
      cardBg.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 26);
      cardBg.lineStyle(5, unlocked ? meta.color : 0xb0bec5, 1);
      cardBg.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 26);
      node.add(cardBg);

      const pill = this.add.graphics();
      pill.fillStyle(unlocked ? COLORS.sun : 0xb0bec5, 1);
      pill.fillRoundedRect(-cardW / 2 + 12, -cardH / 2 + 12, 64, 30, 15);
      const num = label(this, -cardW / 2 + 44, -cardH / 2 + 27, `${lv.chapter}-${lv.index}`, 18, '#3a2d1f').setFontStyle('bold');
      node.add([pill, num]);

      const heroPlant = lv.plants[Math.min(1, lv.plants.length - 1)] ?? 'peasprout';
      const icon = addArt(this, 0, -28, plantKey(heroPlant)).setScale(0.54);
      if (!unlocked) icon.setTint(0x78909c).setAlpha(0.5);
      node.add(icon);

      if (!unlocked) {
        node.add(emojiText(this, 0, -28, '🔒', 44));
      }

      const nm = label(this, 0, 58, lv.name, 23, unlocked ? '#3a2d1f' : '#6c7a82').setFontStyle('bold');
      node.add(nm);

      const starStr = unlocked ? '⭐'.repeat(stars) + '☆'.repeat(3 - stars) : '待解锁';
      node.add(label(this, 0, 96, starStr, unlocked ? 26 : 18, unlocked ? '#ff9800' : '#90a4ae'));

      node.setSize(cardW, cardH);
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
        this.scene.start('Battle', { levelId: lv.id, store: this.store });
      });

      this.mapLayer.add(node);
    });
  }

  private openWardrobe() {
    this.wardrobeModal?.destroy();
    const modal = this.add.container(0, 0).setDepth(700);
    this.wardrobeModal = modal;

    modal.add(this.add.rectangle(W / 2, H / 2, W + 1400, H + 800, COLORS.dim, 0.58).setInteractive());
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
