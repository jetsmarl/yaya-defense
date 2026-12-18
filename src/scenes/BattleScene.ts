import Phaser from 'phaser';
import type { Item, QuizResult, SkillId } from '../core/types';
import type { BattleSnapshot, PlantTrait, ZombieDef } from '../core/battle-types';
import {
  COLORS, EYE_BREAK_MS, FONT, GRID, H, SHIELDS_PER_LEVEL, W,
  cellAt, cellCenter, cellCorners, colX, fitGridToViewport, plantScale, resetGridLayout,
  rowDepth, rowScale, rowTop, zombieScale,
} from '../config';
import { PLANT_ORDER, PLANTS, type PlantId, isUnlocked } from '../data/plants';
import { ZOMBIES, zombieById } from '../data/zombies';
import { type LevelDef, levelById } from '../data/levels';
import { bankForSkills } from '../data/templates';
import { getCachedStaticBank } from '../data/bank-cache';
import { makeBattleItem } from '../data/templates-battle';
import { animalKey, plantKey, zombieKey, MOWER_KEY, SHOVEL_KEY } from '../art/spec';
import { addArt, setArt } from '../art/TextureFactory';
import { Rng } from '../core/rng';
import { addPlayTime, playedTodayMs, type SaveStore } from '../core/save';
import {
  BURST_COMBO, addPassiveSun, award, newEconomy, spend, starsFor, type EconomyState,
} from '../core/economy';
import { itemSignature, pickItem, update as updateSkill } from '../core/adaptive';
import { dueIds, graduated, schedule } from '../core/srs';
import { audio, type SfxName } from '../audio/AudioDirector';
import { QuizOverlay } from '../quiz/QuizOverlay';
import { bigButton, emojiText, fitViewportCamera, label, toast, viewportRect } from '../ui/widgets';
import { bus } from '../core/bus';

const SESSION_ASKED_IDS: string[] = [];
const SESSION_ASKED_SIGS: string[] = [];

function rememberAsked(id: string, sig: string): void {
  SESSION_ASKED_IDS.push(id);
  SESSION_ASKED_SIGS.push(sig);
  if (SESSION_ASKED_IDS.length > 40) SESSION_ASKED_IDS.shift();
  if (SESSION_ASKED_SIGS.length > 40) SESSION_ASKED_SIGS.shift();
}

interface Plant {
  id: PlantId; col: number; row: number;
  sprite: Phaser.GameObjects.Image;
  hp: number; maxHp: number; cd: number; sunCd: number; abilityCd: number;
  armed: boolean;
  bar: Phaser.GameObjects.Graphics;
  lastBarHp: number;
  bobSeed: number;
}

interface Zombie {
  def: ZombieDef;
  sprite: Phaser.GameObjects.Image;
  row: number; hp: number; maxHp: number;
  armor: number; maxArmor: number;
  slowUntil: number; freezeUntil: number;
  burnUntil: number; burnDps: number;
  eating: Plant | null;
  bar: Phaser.GameObjects.Graphics;
  lastBarKey: string;
  flashMs: number;
  abilityCd: number;
  jumped: boolean; raged: boolean; dug: boolean; dir: -1 | 1;
  shielded: boolean; frozenForQuiz: boolean; phase: number;
}

interface Pea {
  sprite: Phaser.GameObjects.Image;
  row: number; dmg: number;
  slow: boolean; freeze: boolean; burn: boolean; knockback: boolean;
  pierce: number; chain: number; bounce: number;
  slowMs: number; freezeMs: number; burnDps: number; burnMs: number;
  boosted: boolean; hit: Set<Zombie>;
}

interface SunDrop {
  sprite: Phaser.GameObjects.Image;
  value: number;
  born: number;
}

interface SeedCardUI {
  root: Phaser.GameObjects.Container;
  ring: Phaser.GameObjects.Graphics;
  cdMask: Phaser.GameObjects.Rectangle;
  cd: number;
  home: { x: number; y: number };
  lastAffordable: boolean;
  lastSelected: boolean;
}

const cooldownOf = (cost: number) => Phaser.Math.Clamp(cost * 45, 4000, 25000);

export class BattleScene extends Phaser.Scene {
  private level!: LevelDef;
  private store!: SaveStore;
  private eco: EconomyState = newEconomy();
  private bank: Item[] = [];
  private rng = new Rng();
  private recent: SkillId[] = [];
  private deck: PlantId[] = [];

  private plants: Plant[] = [];
  private zombies: Zombie[] = [];
  private peas: Pea[] = [];
  private suns: SunDrop[] = [];

  private clock = 0;
  private waveIndex = 0;
  private waveStartMs = 0;
  private shields = SHIELDS_PER_LEVEL;
  private ended = false;
  private readyPhase = true;

  private quizOpen = false;
  private overlay: QuizOverlay | null = null;
  private paused = false;
  private frenzyUntil = 0;

  private selected: PlantId | null = null;
  private shovelMode = false;
  private shovelRing!: Phaser.GameObjects.Graphics;
  private cardsLayer!: Phaser.GameObjects.Container;
  private cards = new Map<PlantId, SeedCardUI>();

  // 放置预览虚影（复用单个对象，零每帧创建）
  private previewGfx!: Phaser.GameObjects.Graphics;
  private ghostSprite!: Phaser.GameObjects.Image;

  // 图形化 HUD 元素
  private sunText!: Phaser.GameObjects.Text;
  private mowerCountText!: Phaser.GameObjects.Text;
  private bottomHud!: Phaser.GameObjects.Container;
  private rowMowers: ({ sprite: Phaser.GameObjects.Image; used: boolean; row: number; idleTween: Phaser.Tweens.Tween } | null)[] = [];
  private waveFill!: Phaser.GameObjects.Rectangle;
  private waveHead!: Phaser.GameObjects.Text;
  private burstStars: Phaser.GameObjects.Text[] = [];
  private bookBadge!: Phaser.GameObjects.Container;
  private readyBar: Phaser.GameObjects.Container | null = null;
  private pickerModal: Phaser.GameObjects.Container | null = null;
  private tutContainer: Phaser.GameObjects.Container | null = null;
  private tutStep = 0;
  private sunTarget = { x: 100, y: 44 };
  private waveTrackLeft = 261;
  private waveTrackW = 250;
  private quizBtnPos = { x: 1152, y: 722 };
  private battleSpeed: 1 | 2 = 1;
  private askedIds = new Set<string>();
  private askedSigs = new Set<string>();

  private playMs = 0;
  private eyeMs = 0;

  // 战况计数，喂给出题层
  private plantsEaten = 0;
  private zombiesKilled = 0;
  private killedByPlant: Record<string, number> = {};
  private sunCollected = 0;
  private heroPlant = 'peasprout';
  private heroZombie = 'basic';

  constructor() {
    super('Battle');
  }

  init(data: { levelId: string; store: SaveStore; seed?: number }) {
    this.level = levelById(data.levelId);
    this.store = data.store;
    this.rng = new Rng(data.seed ?? Date.now() >>> 0);
    this.eco = newEconomy();

    // 从模块缓存取静态题库，消除进关同步生成顿挫
    this.bank = bankForSkills(getCachedStaticBank(), this.level.skills);
    this.recent = [];
    this.battleSpeed = 1;
    this.askedIds = new Set(SESSION_ASKED_IDS);
    this.askedSigs = new Set(SESSION_ASKED_SIGS);
    this.deck = this.buildRecommendedDeck();

    this.plants = []; this.zombies = []; this.peas = []; this.suns = [];
    this.clock = 0; this.waveIndex = 0; this.waveStartMs = 0;
    this.shields = SHIELDS_PER_LEVEL;
    this.ended = false; this.readyPhase = true;
    this.quizOpen = false; this.paused = false; this.frenzyUntil = 0;
    this.selected = null; this.shovelMode = false;
    this.cards.clear(); this.rowMowers = []; this.burstStars = [];
    this.readyBar = null; this.pickerModal = null; this.tutContainer = null; this.tutStep = 0;
    this.playMs = 0; this.eyeMs = 0;
    this.plantsEaten = 0; this.zombiesKilled = 0; this.killedByPlant = {};
    this.sunCollected = 0; this.heroPlant = 'peasprout'; this.heroZombie = 'basic';
  }

  private buildRecommendedDeck(): PlantId[] {
    const unlockedAll = PLANT_ORDER.filter((id) => isUnlocked(id, this.store.data.skills));
    const list: PlantId[] = [];
    for (const p of this.level.plants) {
      if (PLANTS[p] && isUnlocked(p, this.store.data.skills) && !list.includes(p)) {
        list.push(p);
      }
    }
    // 把已解锁的新强力植物也补进推荐栏（最多 8 张）
    for (const p of unlockedAll) {
      if (list.length >= 6) break;
      if (!list.includes(p)) list.push(p);
    }
    // 守住保底红线：必含至少 1 株产阳光植物
    if (!list.some((p) => PLANTS[p].trait === 'sun')) {
      list.unshift('sunbean');
    }
    return list.slice(0, 8);
  }

  create() {
    fitViewportCamera(this);
    const vp = viewportRect(this);
    fitGridToViewport(vp.left + vp.safeX, vp.right - vp.safeX);
    this.drawBackdrop();
    this.drawLawn();
    this.initMowers();
    this.drawHud();
    this.cardsLayer = this.add.container(0, 0).setDepth(452);
    this.drawSeedBar();
    this.drawShovel();
    this.drawSpeedButton();
    this.drawBook();
    this.initPlacementPreview();
    this.syncHud();
    this.showReadyBar();

    this.input.dragDistanceThreshold = 10;
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.selected || this.shovelMode) this.updatePlacementPreview(p.worldX, p.worldY);
    });
    this.input.on('pointerdown', () => audio.unlock());

    let lastCamW = this.cameras.main.width;
    const onResize = () => {
      const nextW = this.cameras.main.width;
      if (this.readyPhase && !this.ended && Math.abs(nextW - lastCamW) > 24) {
        lastCamW = nextW;
        this.scene.restart({ levelId: this.level.id, store: this.store });
      }
    };
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => {
      this.scale.off('resize', onResize);
      resetGridLayout();
      audio.stopVoice();
      bus.clear();
    });
  }

  // ══════════ 绘本级 4 套主题背景 ══════════
  private drawBackdrop() {
    const theme = this.level.theme ?? 'day';
    const night = theme === 'night';
    const roof = theme === 'roof';
    const pool = theme === 'pool';

    const g = this.add.graphics();
    const topCol = night ? 0x1e2c4a : roof ? 0xff9f68 : pool ? 0x4cc9f0 : 0x69bfff;
    const botCol = night ? 0x334770 : roof ? 0xffd194 : pool ? 0xb4ebff : 0xc2ebff;
    g.fillGradientStyle(topCol, topCol, botCol, botCol, 1);
    g.fillRect(-700, -400, W + 1400, GRID.backY + 440);

    if (night) {
      // 弯月与星点（含超宽屏延展区）
      g.fillStyle(0xffeaa7, 1);
      g.fillCircle(1040, 84, 34);
      g.fillStyle(0x233354, 1);
      g.fillCircle(1054, 78, 30);
      g.fillStyle(0xfff8d6, 0.9);
      for (let i = 0; i < 36; i++) {
        g.fillCircle(-360 + ((i * 173) % (W + 720)), 22 + ((i * 67) % 126), 1.8 + (i % 3) * 0.7);
      }
    } else {
      // 白云（向左右超宽屏延展）
      for (const cl of [{ x: -160, y: 138 }, { x: 260, y: 146 }, { x: 650, y: 134 }, { x: 1030, y: 148 }, { x: 1420, y: 136 }]) {
        g.fillStyle(0xffffff, 0.8);
        g.fillCircle(cl.x, cl.y, 22);
        g.fillCircle(cl.x - 20, cl.y + 5, 16);
        g.fillCircle(cl.x + 20, cl.y + 5, 16);
      }
    }

    // 远景绿坡
    g.fillStyle(night ? 0x26444a : roof ? 0x8db56c : 0x7bd363, 1);
    g.fillEllipse(-280, GRID.backY + 18, 720, 120);
    g.fillEllipse(280, GRID.backY + 18, 660, 110);
    g.fillEllipse(980, GRID.backY + 18, 720, 110);
    g.fillEllipse(1540, GRID.backY + 18, 720, 120);

    // 底部大草地（覆盖 20:9 手机及 4:3 平板全视口）
    g.fillStyle(night ? 0x26403c : pool ? 0x5dc488 : 0x62ba46, 1);
    g.fillRect(-700, GRID.backY + 14, W + 1400, H - GRID.backY + 500);

    // 泳池水波饰带 / 白色小栅栏
    if (pool) {
      g.fillStyle(0x4aa8e0, 0.45);
      g.fillRoundedRect(-400, H - 110, W + 800, 68, 28);
    }
    const fenceCol = night ? 0x9eb3c7 : 0xfff8e7;
    g.fillStyle(fenceCol, 0.92);
    g.fillRect(-700, GRID.backY - 14, W + 1400, 6);
    for (let fx = -660; fx < W + 660; fx += 44) {
      g.fillRoundedRect(fx, GRID.backY - 26, 12, 28, 4);
    }
  }

  private drawLawn() {
    const g = this.add.graphics();
    const frontLeft = colX(0, GRID.rows - 1) - (GRID.cw * rowScale(GRID.rows - 1)) / 2;
    const frontRight = colX(GRID.cols - 1, GRID.rows - 1) + (GRID.cw * rowScale(GRID.rows - 1)) / 2;
    const backLeft = colX(0, 0) - (GRID.cw * rowScale(0)) / 2;
    const backRight = colX(GRID.cols - 1, 0) + (GRID.cw * rowScale(0)) / 2;
    const yTop = rowTop(0);
    const yBottom = rowTop(GRID.rows - 1) + GRID.ch * rowScale(GRID.rows - 1);

    // 草坪柔和边界阴影
    g.fillStyle(0x000000, 0.16);
    g.fillPoints([
      { x: backLeft - 8, y: yTop + 10 }, { x: backRight + 8, y: yTop + 10 },
      { x: frontRight + 14, y: yBottom + 14 }, { x: frontLeft - 14, y: yBottom + 14 },
    ], true);

    const night = this.level.theme === 'night';
    const roof = this.level.theme === 'roof';
    for (let r = 0; r < GRID.rows; r++) {
      for (let c = 0; c < GRID.cols; c++) {
        const q = cellCorners(c, r);
        const light = (r + c) % 2 === 0;
        const depthT = 1 - r / (GRID.rows - 1);
        const base = roof
          ? (light ? 0xd99b66 : 0xc68550)
          : (light ? COLORS.lawnA : COLORS.lawnB);
        const shaded = Phaser.Display.Color.IntegerToColor(base);
        const f = 1 - depthT * 0.14 - (night ? 0.24 : 0);
        const col = Phaser.Display.Color.GetColor(
          Math.round(shaded.red * f),
          Math.round(shaded.green * f),
          Math.round(shaded.blue * (f + (night ? 0.08 : 0.02))),
        );
        g.fillStyle(col, 1);
        g.fillPoints([q.tl, q.tr, q.br, q.bl], true);
        g.lineStyle(2, 0xffffff, 0.16);
        g.beginPath();
        g.moveTo(q.tl.x, q.tl.y);
        g.lineTo(q.tr.x, q.tr.y);
        g.strokePath();
      }
    }

    // 小屋左侧延伸灌木小花带，宽屏手机不露空白边缘
    g.fillStyle(night ? 0x1e4a38 : 0x4ca83c, 1);
    for (let bx = -20; bx >= -420; bx -= 58) {
      g.fillCircle(bx, yBottom - 16, 36);
      g.fillCircle(bx - 22, yBottom - 40, 28);
    }

    // 左侧温润童话小屋（紧贴最左列小铲车，全宽手机屏幕不再甩在远处）
    const houseW = 110;
    const houseLeft = Math.round(frontLeft - 72 - houseW);
    const houseMid = houseLeft + houseW / 2;
    g.fillStyle(0xfff1d6, 1);
    g.fillRoundedRect(houseLeft, yTop + 44, houseW, yBottom - yTop - 44, 16);
    g.fillStyle(0xd98a5b, 1);
    g.fillRoundedRect(houseLeft + 74, yTop + 2, 18, 32, 6);
    g.fillStyle(0xf26b4f, 1);
    g.fillTriangle(houseLeft - 6, yTop + 52, houseMid, yTop - 8, houseLeft + houseW + 6, yTop + 52);
    g.fillStyle(0x8b6239, 1);
    g.fillRoundedRect(houseMid - 24, yBottom - 98, 48, 92, 24);
    g.fillStyle(0x7ec8f2, 1);
    g.fillCircle(houseMid, yTop + 106, 17);
    g.lineStyle(4, 0xffffff, 0.9);
    g.strokeCircle(houseMid, yTop + 106, 17);

    const hit = this.add.rectangle(W / 2, (yTop + yBottom) / 2, W + 1400, yBottom - yTop, 0xffffff, 0.001);
    hit.setInteractive({ useHandCursor: true }).setDepth(50);
    hit.on('pointerup', (p: Phaser.Input.Pointer) => {
      const cell = cellAt(p.worldX, p.worldY);
      if (!cell) return;
      if (this.shovelMode) {
        this.tryShovel(cell.col, cell.row);
      } else {
        this.tryPlant(cell.col, cell.row);
      }
    });
  }

  /** 每行门口常驻一辆戴夫小铲车 + 停车位底座，用过会留下空车位，一眼看清 */
  private initMowers() {
    const padGfx = this.add.graphics().setDepth(92);
    for (let r = 0; r < GRID.rows; r++) {
      const mx = this.mowerHomeX(r);
      const my = cellCenter(0, r).y + 6;
      const sc = rowScale(r);
      // 停车位底座 + 淡色虚线感外框
      padGfx.fillStyle(0x3a2d1f, 0.14);
      padGfx.fillEllipse(mx, my + 24 * sc, 54 * sc, 18 * sc);
      padGfx.lineStyle(2.5, 0xfff8e7, 0.55);
      padGfx.strokeRoundedRect(mx - 28 * sc, my - 18 * sc, 56 * sc, 48 * sc, 10);
      this.spawnMowerAtRow(r);
    }
  }

  private mowerHomeX(row: number): number {
    const leftEdge = colX(0, row) - (GRID.cw * rowScale(row)) / 2;
    return leftEdge - 36 * rowScale(row);
  }

  private spawnMowerAtRow(row: number) {
    const existing = this.rowMowers[row];
    if (existing && !existing.used && existing.sprite.active) return;
    const mx = this.mowerHomeX(row);
    const my = cellCenter(0, row).y + 4;
    const sprite = addArt(this, mx, my, MOWER_KEY)
      .setScale(0.42 * rowScale(row))
      .setDepth(rowDepth(row) + 5);
    const idleTween = this.tweens.add({
      targets: sprite,
      y: my - 2.5,
      duration: 900 + row * 110,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut',
    });
    this.rowMowers[row] = { sprite, used: false, row, idleTween };
  }

  private resetMowers() {
    for (let r = 0; r < GRID.rows; r++) {
      this.spawnMowerAtRow(r);
    }
    this.shields = this.rowMowers.filter((m) => m && !m.used).length;
  }

  private drawHud() {
    const vp = viewportRect(this);
    const xMin = vp.left + vp.safeX;
    const xMax = vp.right - vp.safeX;

    // ── 1. 左上独立大阳光牌（贴合屏幕左边安全区） ──
    const sunPanel = this.add.graphics().setDepth(450);
    sunPanel.fillStyle(0x000000, 0.16);
    sunPanel.fillRoundedRect(xMin + 2, 18, 148, 96, 22);
    sunPanel.fillStyle(COLORS.cream, 1);
    sunPanel.fillRoundedRect(xMin, 14, 148, 96, 22);
    sunPanel.lineStyle(4, COLORS.sun, 1);
    sunPanel.strokeRoundedRect(xMin, 14, 148, 96, 22);

    this.sunTarget = { x: xMin + 74, y: 44 };
    addArt(this, this.sunTarget.x, this.sunTarget.y, 'sun').setScale(0.22).setDepth(451);

    sunPanel.fillStyle(0xfff0c2, 1);
    sunPanel.fillRoundedRect(xMin + 12, 72, 124, 30, 15);
    sunPanel.lineStyle(2, 0xf2b705, 0.85);
    sunPanel.strokeRoundedRect(xMin + 12, 72, 124, 30, 15);
    this.sunText = this.add
      .text(xMin + 74, 87, String(this.eco.sun), {
        fontFamily: FONT, fontSize: '25px', fontStyle: 'bold', color: '#9c4e00',
      })
      .setOrigin(0.5)
      .setDepth(452);

    // ── 3. 右侧暂停按钮（贴合屏幕右边安全区） ──
    bigButton(this, xMax - 48, 62, 96, 96, '⏸', () => this.togglePause(), {
      fontSize: 32, fill: 0xff9b42, radius: 22,
    }).setDepth(452);

    // ── 4. 底部状态条（随实际屏幕宽度全宽舒展） ──
    const bHud = this.add.container(0, 0).setDepth(450).setVisible(false);
    this.bottomHud = bHud;
    const barLeft = xMin + 12;
    const barRight = xMax - 220;
    const barW = Math.max(660, barRight - barLeft);
    const barBg = this.add.graphics();
    barBg.fillStyle(0x000000, 0.14);
    barBg.fillRoundedRect(barLeft + 4, 706, barW, 66, 26);
    barBg.fillStyle(COLORS.cream, 0.96);
    barBg.fillRoundedRect(barLeft, 702, barW, 66, 26);
    barBg.lineStyle(4, 0xd4b483, 1);
    barBg.strokeRoundedRect(barLeft, 702, barW, 66, 26);
    bHud.add(barBg);

    this.waveTrackLeft = barLeft + 36;
    this.waveTrackW = Math.min(300, Math.round(barW * 0.36));
    bHud.add(this.add.rectangle(this.waveTrackLeft + this.waveTrackW / 2, 735, this.waveTrackW, 18, 0xdce7d5));
    this.waveFill = this.add.rectangle(this.waveTrackLeft, 735, 8, 18, 0x58c242).setOrigin(0, 0.5);
    bHud.add(this.waveFill);
    const totalW = this.level.waves.length;
    this.level.waves.forEach((_, idx) => {
      const fx = this.waveTrackLeft + ((idx + 1) / totalW) * this.waveTrackW;
      bHud.add(emojiText(this, fx, 733, '🚩', 20));
    });
    this.waveHead = emojiText(this, this.waveTrackLeft + 4, 734, '🧟', 24);
    bHud.add(this.waveHead);

    const mowerX = this.waveTrackLeft + this.waveTrackW + 64;
    bHud.add(addArt(this, mowerX, 735, MOWER_KEY).setScale(0.24));
    this.mowerCountText = label(this, mowerX + 44, 735, `×${this.shields}`, 24, '#9c4e00').setFontStyle('bold');
    bHud.add(this.mowerCountText);

    const starStartX = barRight - 38 - (BURST_COMBO - 1) * 34;
    bHud.add(label(this, starStartX - 36, 735, '⚡', 24, '#d97706'));
    for (let i = 0; i < BURST_COMBO; i++) {
      const st = emojiText(this, starStartX + i * 34, 735, '⭐', 24).setAlpha(0.24);
      this.burstStars.push(st);
      bHud.add(st);
    }
  }

  private drawSeedBar() {
    this.cardsLayer.removeAll(true);
    this.cards.clear();
    const vp = viewportRect(this);
    const xMin = vp.left + vp.safeX;
    const xMax = vp.right - vp.safeX;
    const usable = this.deck.filter((p) => PLANTS[p]).slice(0, 8);
    const n = Math.max(1, usable.length);
    const trayMinLeft = xMin + 162;
    const trayMaxRight = xMax - 324;
    const maxTrayW = Math.max(760, trayMaxRight - trayMinLeft);
    const trayCx = (trayMinLeft + trayMaxRight) / 2;

    const maxCardW = n <= 5 ? 122 : Math.floor((maxTrayW - 36 - (n - 1) * 10) / n);
    const cardW = Phaser.Math.Clamp(maxCardW, 92, 122);
    const cardH = 84;
    const gap = n <= 5 ? 14 : maxTrayW > 1000 ? 14 : 9;
    const totalSpan = n * cardW + (n - 1) * gap;
    const trayW = Math.min(maxTrayW, totalSpan + 32);
    const trayX = Math.round(trayCx - trayW / 2);
    const iconScale = cardW >= 112 ? 0.31 : cardW >= 102 ? 0.29 : 0.26;

    // ── 2. 动态贴合卡片数量的居中木质托盘（不再浪费大片空棕框） ──
    const tray = this.add.graphics();
    tray.fillStyle(0x000000, 0.18);
    tray.fillRoundedRect(trayX + 2, 18, trayW, 96, 24);
    tray.fillStyle(0x8b6239, 1);
    tray.fillRoundedRect(trayX, 14, trayW, 96, 24);
    tray.fillStyle(0xa6784b, 1);
    tray.fillRoundedRect(trayX + 6, 19, trayW - 12, 86, 20);
    tray.lineStyle(3, 0xe8c38e, 0.85);
    tray.strokeRoundedRect(trayX, 14, trayW, 96, 24);
    this.cardsLayer.add(tray);

    usable.forEach((id, i) => {
      const def = PLANTS[id];
      const x = trayCx + (i - (n - 1) / 2) * (cardW + gap);
      const y = 62;
      tray.fillStyle(0x7c5430, 0.45);
      tray.fillRoundedRect(x - cardW / 2 + 2, y - cardH / 2 + 2, cardW - 4, cardH - 4, 15);

      const root = this.add.container(x, y);
      const bg = this.add.graphics();
      bg.fillStyle(0x000000, 0.16);
      bg.fillRoundedRect(-cardW / 2 + 2, -cardH / 2 + 4, cardW, cardH, 15);
      bg.fillStyle(COLORS.cream, 1);
      bg.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 15);
      bg.fillStyle(0xe8f6e3, 1);
      bg.fillRoundedRect(-cardW / 2 + 4, -cardH / 2 + 4, cardW - 8, 50, 11);
      bg.lineStyle(2.5, 0xd4b483, 1);
      bg.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 15);
      bg.fillStyle(0xffe7a8, 1);
      bg.fillRoundedRect(-cardW / 2 + 8, 14, cardW - 16, 23, 11);

      const icon = addArt(this, 0, -15, plantKey(id)).setScale(iconScale);
      const cost = this.add
        .text(0, 25.5, String(def.cost), {
          fontFamily: FONT, fontSize: '20px', fontStyle: 'bold', color: '#7a4100',
        })
        .setOrigin(0.5);

      const cdMask = this.add.rectangle(0, cardH / 2, cardW, cardH, 0x1a2836, 0.45).setOrigin(0.5, 1).setVisible(false);

      const ring = this.add.graphics().setVisible(false);
      ring.lineStyle(5, COLORS.sun, 1);
      ring.strokeRoundedRect(-cardW / 2 - 2, -cardH / 2 - 2, cardW + 4, cardH + 4, 16);

      root.add([bg, icon, cost, cdMask, ring]);
      root.setSize(cardW, cardH);
      root.setInteractive({ useHandCursor: true, draggable: true });
      this.input.setDraggable(root);

      let dragged = false;
      root.on('pointerdown', () => {
        dragged = false;
      });
      root.on('pointerup', () => {
        if (dragged || this.quizOpen || this.paused || this.readyPhase) return;
        audio.sfx('tap');
        this.shovelMode = false;
        this.selected = this.selected === id ? null : id;
        this.refreshCards(true);
        if (!this.selected) this.hidePlacementPreview();
        else {
          audio.speak(`${def.name},点一块草坪种下去`);
          this.advanceTutorialOnSelect();
        }
      });

      root.on('dragstart', () => {
        if (this.quizOpen || this.paused || this.readyPhase) return;
        dragged = true;
        this.shovelMode = false;
        this.selected = id;
        this.refreshCards(true);
        root.setDepth(10);
      });
      root.on('drag', (p: Phaser.Input.Pointer, dx: number, dy: number) => {
        if (this.quizOpen || this.paused || this.readyPhase) return;
        root.x = dx; root.y = dy;
        this.updatePlacementPreview(p.worldX, p.worldY);
      });
      root.on('dragend', (p: Phaser.Input.Pointer) => {
        root.x = x; root.y = y; root.setDepth(0);
        this.hidePlacementPreview();
        if (!dragged || this.readyPhase || this.quizOpen || this.paused) return;
        const cell = cellAt(p.worldX, p.worldY);
        if (cell) { this.selected = id; this.tryPlant(cell.col, cell.row); }
      });

      this.cardsLayer.add(root);
      this.cards.set(id, {
        root, ring, cdMask, cd: 0, home: { x, y },
        lastAffordable: false, lastSelected: false,
      });
    });
    this.refreshCards(true);
  }

  private drawShovel() {
    const vp = viewportRect(this);
    const x = vp.right - vp.safeX - 264;
    const y = 62;
    const c = this.add.container(x, y).setDepth(452);

    const bg = this.add.graphics();
    bg.fillStyle(0x000000, 0.16);
    bg.fillRoundedRect(-46, -44, 96, 96, 22);
    bg.fillStyle(0xfff0d4, 1);
    bg.fillRoundedRect(-48, -48, 96, 96, 22);
    bg.lineStyle(3.5, 0xd49a52, 1);
    bg.strokeRoundedRect(-48, -48, 96, 96, 22);

    this.shovelRing = this.add.graphics().setVisible(false);
    this.shovelRing.lineStyle(5, 0xff9b42, 1);
    this.shovelRing.strokeRoundedRect(-50, -50, 100, 100, 24);

    const ico = addArt(this, 0, -10, SHOVEL_KEY).setScale(0.32);
    const tx = label(this, 0, 28, '铲子', 19, '#7a4100').setFontStyle('bold');
    c.add([bg, ico, tx, this.shovelRing]);
    c.setSize(96, 96).setInteractive({ useHandCursor: true });

    c.on('pointerup', () => {
      if (this.quizOpen || this.paused || this.readyPhase) return;
      audio.sfx('tap');
      this.shovelMode = !this.shovelMode;
      if (this.shovelMode) {
        this.selected = null;
        this.refreshCards(true);
        audio.speak('点一株植物可以铲掉并拿回一半阳光');
      } else {
        this.hidePlacementPreview();
      }
      this.shovelRing.setVisible(this.shovelMode);
    });
  }

  private drawSpeedButton() {
    const vp = viewportRect(this);
    const x = vp.right - vp.safeX - 156;
    const y = 62;
    const c = this.add.container(x, y).setDepth(452);
    const bg = this.add.graphics();
    const ico = emojiText(this, 0, -14, '⏩', 30);
    const tx = label(this, 0, 24, '', 19, '#ffffff').setFontStyle('bold');
    c.add([bg, ico, tx]);

    const paintSpeed = () => {
      const fast = this.battleSpeed === 2;
      bg.clear();
      bg.fillStyle(0x000000, 0.16);
      bg.fillRoundedRect(-46, -44, 96, 96, 22);
      bg.fillStyle(fast ? 0xffb703 : 0x4aa8e0, 1);
      bg.fillRoundedRect(-48, -48, 96, 96, 22);
      bg.lineStyle(3.5, 0xffffff, 0.9);
      bg.strokeRoundedRect(-48, -48, 96, 96, 22);
      tx.setText(fast ? '2倍速' : '1倍速').setColor(fast ? '#5a3d00' : '#ffffff');
    };
    paintSpeed();

    c.setSize(96, 96).setInteractive({ useHandCursor: true });
    c.on('pointerdown', () => this.tweens.add({ targets: c, scale: 0.94, duration: 70, yoyo: true }));
    c.on('pointerup', () => {
      audio.sfx('tap');
      this.battleSpeed = this.battleSpeed === 1 ? 2 : 1;
      paintSpeed();
      toast(this, this.battleSpeed === 2 ? '已切换 2 倍速！' : '已恢复 1 倍速', false);
    });
  }

  private drawBook() {
    const vp = viewportRect(this);
    const bx = vp.right - vp.safeX - 98;
    const by = 722;
    this.quizBtnPos = { x: bx, y: by };
    const c = this.add.container(bx, by).setDepth(460);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.2);
    g.fillRoundedRect(-96, -42, 196, 92, 28);
    g.fillStyle(0xffb703, 1);
    g.fillRoundedRect(-98, -46, 196, 92, 28);
    g.lineStyle(5, 0xffffff, 0.94);
    g.strokeRoundedRect(-98, -46, 196, 92, 28);
    c.add([
      g,
      emojiText(this, -52, 0, '📖', 44),
      label(this, 28, -13, '答题', 26, '#5a3d00').setFontStyle('bold'),
      label(this, 28, 17, '+☀ 赚阳光', 17, '#9c4e00').setFontStyle('bold'),
    ]);

    // 混淆小鬼盾牌提示徽章
    const badge = this.add.container(-84, -40).setVisible(false);
    const bBg = this.add.circle(0, 0, 22, 0x4aa8e0).setStrokeStyle(3, 0xffffff);
    badge.add([bBg, emojiText(this, 0, 0, '🛡️', 22)]);
    this.bookBadge = badge;
    c.add(badge);

    c.setSize(196, 92).setInteractive({ useHandCursor: true });
    this.tweens.add({ targets: c, scale: 1.05, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    c.on('pointerup', () => {
      if (this.readyPhase) return;
      this.openQuiz();
    });
  }

  private initPlacementPreview() {
    this.previewGfx = this.add.graphics().setDepth(95).setVisible(false);
    this.ghostSprite = addArt(this, 0, 0, plantKey('peasprout')).setDepth(350).setAlpha(0.58).setVisible(false);
  }

  private updatePlacementPreview(wx: number, wy: number) {
    const cell = cellAt(wx, wy);
    if (!cell || this.readyPhase || this.quizOpen || this.paused) {
      this.hidePlacementPreview();
      return;
    }
    const q = cellCorners(cell.col, cell.row);
    const occupied = this.plants.some((p) => p.col === cell.col && p.row === cell.row);

    this.previewGfx.clear().setVisible(true);
    if (this.shovelMode) {
      this.previewGfx.fillStyle(occupied ? 0xffb703 : 0x8fa8b8, 0.36);
      this.previewGfx.fillPoints([q.tl, q.tr, q.br, q.bl], true);
      this.ghostSprite.setVisible(false);
      return;
    }
    if (!this.selected) { this.hidePlacementPreview(); return; }
    const ok = !occupied && this.eco.sun >= PLANTS[this.selected].cost;
    this.previewGfx.fillStyle(ok ? 0xffe066 : 0x8fa8b8, 0.38);
    this.previewGfx.fillPoints([q.tl, q.tr, q.br, q.bl], true);
    this.previewGfx.lineStyle(3, ok ? 0xffffff : 0x607d8b, 0.9);
    this.previewGfx.strokePoints([q.tl, q.tr, q.br, q.bl], true);

    const pos = cellCenter(cell.col, cell.row);
    setArt(this.ghostSprite, plantKey(this.selected));
    this.ghostSprite.setPosition(pos.x, pos.y).setScale(plantScale(cell.row)).setVisible(true);
  }

  private hidePlacementPreview() {
    this.previewGfx.setVisible(false);
    this.ghostSprite.setVisible(false);
  }

  private refreshCards(force = false) {
    for (const [id, card] of this.cards) {
      const affordable = this.eco.sun >= PLANTS[id].cost && card.cd <= 0;
      const selected = this.selected === id;
      if (force || affordable !== card.lastAffordable) {
        card.root.setAlpha(affordable ? 1 : 0.48);
        card.lastAffordable = affordable;
      }
      if (force || selected !== card.lastSelected) {
        card.ring.setVisible(selected);
        card.lastSelected = selected;
      }
      if (card.cd > 0) {
        const ratio = Phaser.Math.Clamp(card.cd / cooldownOf(PLANTS[id].cost), 0, 1);
        card.cdMask.setVisible(true).setScale(1, ratio);
      } else if (card.cdMask.visible) {
        card.cdMask.setVisible(false);
      }
    }
    this.shovelRing?.setVisible(this.shovelMode);
  }

  // ══════════ 战前准备栏 & 换植物弹窗 ══════════
  private showReadyBar() {
    this.readyBar?.destroy();
    const vp = viewportRect(this);
    const xMin = vp.left + vp.safeX;
    const xMax = vp.right - vp.safeX;
    const bar = this.add.container(0, 0).setDepth(520);
    this.readyBar = bar;

    const barLeft = xMin + 12;
    const barRight = xMax - 220;
    const barW = Math.max(660, barRight - barLeft);

    const bg = this.add.graphics();
    bg.fillStyle(0x000000, 0.16);
    bg.fillRoundedRect(barLeft + 6, 678, barW, 96, 28);
    bg.fillStyle(COLORS.cream, 0.98);
    bg.fillRoundedRect(barLeft, 672, barW, 96, 28);
    bg.lineStyle(5, COLORS.sun, 1);
    bg.strokeRoundedRect(barLeft, 672, barW, 96, 28);
    bar.add(bg);

    bar.add(label(this, barLeft + 148, 704, this.level.name, 24, '#3a2d1f').setFontStyle('bold'));
    bar.add(label(this, barLeft + 148, 740, `🛡️ ${this.store.data.child.nickname} 正在备战 · 点出发`, 18, '#5a7a42'));

    bar.add(bigButton(this, barRight - 368, 720, 184, 80, '🌱 换植物', () => {
      this.openDeckPicker();
    }, { fill: 0xff9b42, fontSize: 24 }));

    bar.add(bigButton(this, barRight - 134, 720, 244, 80, '▶ 出发保卫！', () => {
      this.startBattle();
    }, { fill: 0x58c242, fontSize: 28 }));

    audio.speak(`准备保卫${this.level.name}，点绿色按钮出发`);
  }

  private openDeckPicker() {
    this.pickerModal?.destroy();
    const modal = this.add.container(0, 0).setDepth(700);
    this.pickerModal = modal;

    modal.add(this.add.rectangle(W / 2, H / 2, W + 1400, H + 800, COLORS.dim, 0.58).setInteractive());
    const box = this.add.graphics();
    box.fillStyle(COLORS.cream, 1);
    box.fillRoundedRect(120, 64, 1040, 672, 30);
    box.lineStyle(6, 0x58c242, 1);
    box.strokeRoundedRect(120, 64, 1040, 672, 30);
    modal.add(box);

    modal.add(label(this, W / 2, 114, '🌱 选择出战植物（最多 8 种）', 36, '#3a2d1f').setFontStyle('bold'));
    const countLabel = label(this, W / 2, 158, `已选 ${this.deck.length} / 8 种（已解锁植物都能带！）`, 22, '#5a7a42');
    modal.add(countLabel);

    const unlocked = PLANT_ORDER.filter((id) => isUnlocked(id, this.store.data.skills));
    let page = 0;
    const PER = 15;
    const grid = this.add.container(0, 0);
    modal.add(grid);

    const renderGrid = () => {
      grid.removeAll(true);
      const pages = Math.max(1, Math.ceil(unlocked.length / PER));
      page = Phaser.Math.Clamp(page, 0, pages - 1);
      const slice = unlocked.slice(page * PER, (page + 1) * PER);
      countLabel.setText(`已选 ${this.deck.length} / 8 种 · 第 ${page + 1} / ${pages} 页`);

      slice.forEach((id, i) => {
        const def = PLANTS[id];
        const col = i % 5;
        const row = Math.floor(i / 5);
        const cx = W / 2 + (col - 2) * 188;
        const cy = 264 + row * 134;
        const picked = this.deck.includes(id);

        const card = this.add.container(cx, cy);
        const bg = this.add.graphics();
        bg.fillStyle(picked ? 0xe7f9dc : 0xffffff, 1);
        bg.fillRoundedRect(-82, -56, 164, 112, 18);
        bg.lineStyle(picked ? 5 : 2, picked ? 0x58c242 : 0xcfd8dc, 1);
        bg.strokeRoundedRect(-82, -56, 164, 112, 18);
        card.add(bg);
        card.add(addArt(this, -34, -4, plantKey(id)).setScale(0.36));
        card.add(label(this, 26, -14, def.name, 20, '#3a2d1f').setFontStyle('bold'));
        card.add(label(this, 26, 20, `☀ ${def.cost}`, 20, '#d97706'));
        if (picked) card.add(emojiText(this, 62, -38, '✅', 24));

        card.setSize(164, 112).setInteractive({ useHandCursor: true });
        card.on('pointerup', () => {
          audio.sfx('tap');
          if (picked) {
            const next = this.deck.filter((x) => x !== id);
            if (!next.some((x) => PLANTS[x].trait === 'sun')) {
              toast(this, '至少留一朵产阳光的小花哦！');
              return;
            }
            this.deck = next;
          } else {
            if (this.deck.length >= 8) {
              toast(this, '最多带 8 种植物，先点掉一个吧');
              return;
            }
            this.deck = [...this.deck, id];
          }
          this.drawSeedBar();
          renderGrid();
        });
        grid.add(card);
      });
    };
    renderGrid();

    modal.add(bigButton(this, 224, 666, 120, 88, '◀', () => { page--; renderGrid(); }, { fill: 0x4aa8e0, fontSize: 30 }));
    modal.add(bigButton(this, W - 224, 666, 120, 88, '▶', () => { page++; renderGrid(); }, { fill: 0x4aa8e0, fontSize: 30 }));
    modal.add(bigButton(this, W / 2, 666, 260, 88, '选好了！', () => {
      modal.destroy();
      this.pickerModal = null;
      this.drawSeedBar();
    }, { fill: 0x58c242, fontSize: 30 }));
  }

  private startBattle() {
    this.readyPhase = false;
    this.readyBar?.destroy();
    this.readyBar = null;
    this.pickerModal?.destroy();
    this.pickerModal = null;
    this.bottomHud.setVisible(true);
    audio.sfx('correct');

    if (this.level.id === 'lawn-1' && !this.store.data.progress.tutorialDone) {
      this.startTutorial();
    } else {
      audio.speak('把植物拖到草坪上，点右下角的书回答问题就能收很多阳光');
      this.time.delayedCall(500, () => toast(this, '点书答题 = 收阳光！', false));
    }
  }

  // ══════════ 首关 3 步手势引导 ══════════
  private startTutorial() {
    this.tutStep = 1;
    this.tutContainer = this.add.container(0, 0).setDepth(470);
    const sunCard = this.cards.get('sunbean') ?? [...this.cards.values()][0];
    if (!sunCard) return;
    const finger = emojiText(this, sunCard.home.x, sunCard.home.y + 62, '👆', 52);
    const tip = label(this, sunCard.home.x + 120, sunCard.home.y + 66, '点一下阳光豆！', 24, '#3a2d1f').setFontStyle('bold');
    const pill = this.add.graphics();
    pill.fillStyle(COLORS.cream, 0.96);
    pill.fillRoundedRect(sunCard.home.x + 10, sunCard.home.y + 42, 220, 48, 20);
    pill.lineStyle(3, COLORS.sun, 1);
    pill.strokeRoundedRect(sunCard.home.x + 10, sunCard.home.y + 42, 220, 48, 20);
    this.tutContainer.add([pill, finger, tip]);
    this.tweens.add({ targets: finger, y: sunCard.home.y + 44, duration: 480, yoyo: true, repeat: -1 });
    audio.speak('先点一下左上角的阳光豆');
  }

  private advanceTutorialOnSelect() {
    if (this.tutStep !== 1 || !this.tutContainer) return;
    this.tutStep = 2;
    this.tutContainer.removeAll(true);
    const pos = cellCenter(1, 2);
    const q = cellCorners(1, 2);
    const g = this.add.graphics();
    g.lineStyle(5, COLORS.sun, 1);
    g.strokePoints([q.tl, q.tr, q.br, q.bl], true);
    const finger = emojiText(this, pos.x, pos.y + 38, '👆', 54);
    const tip = label(this, pos.x, pos.y - 54, '点这里种下！', 24, '#ffffff').setFontStyle('bold');
    this.tutContainer.add([g, finger, tip]);
    this.tweens.add({ targets: finger, y: pos.y + 18, duration: 480, yoyo: true, repeat: -1 });
    audio.speak('再点发光的草坪把它种下去');
  }

  private advanceTutorialOnPlant() {
    if (this.tutStep !== 2 || !this.tutContainer) return;
    this.tutStep = 3;
    this.tutContainer.removeAll(true);
    const qx = this.quizBtnPos.x;
    const qy = this.quizBtnPos.y;
    const finger = emojiText(this, qx, qy - 86, '👇', 54);
    const tip = label(this, qx - 108, qy - 130, '点这里答题收阳光！', 24, '#3a2d1f').setFontStyle('bold');
    const pill = this.add.graphics();
    pill.fillStyle(COLORS.cream, 0.96);
    pill.fillRoundedRect(qx - 232, qy - 154, 248, 48, 20);
    pill.lineStyle(3, COLORS.sun, 1);
    pill.strokeRoundedRect(qx - 232, qy - 154, 248, 48, 20);
    this.tutContainer.add([pill, tip, finger]);
    this.tweens.add({ targets: finger, y: qy - 64, duration: 480, yoyo: true, repeat: -1 });
    audio.speak('做得好！现在点右下角的书回答问题，赚好多阳光');
  }

  private finishTutorial() {
    if (this.tutStep === 0) return;
    this.tutStep = 0;
    this.tutContainer?.destroy(true);
    this.tutContainer = null;
    this.store.data.progress.tutorialDone = true;
    this.store.touch();
    this.store.flush();
  }

  // ══════════ 种植与铲子 ══════════
  private tryShovel(col: number, row: number) {
    if (this.quizOpen || this.paused || this.ended || this.readyPhase) return;
    const target = this.plants.find((p) => p.col === col && p.row === row);
    this.shovelMode = false;
    this.shovelRing.setVisible(false);
    this.hidePlacementPreview();
    if (!target) {
      toast(this, '这里没有植物哦', false);
      return;
    }
    const refund = Math.round(PLANTS[target.id].cost * 0.5);
    addPassiveSun(this.eco, refund);
    this.sparkle(target.sprite.x, target.sprite.y, 0xd49a52);
    this.removePlant(target, false);
    audio.sfx('plant');
    toast(this, `铲掉啦，拿回 ${refund} 阳光`, false);
    this.syncHud();
    this.refreshCards();
  }

  private tryPlant(col: number, row: number) {
    if (this.quizOpen || this.paused || this.ended || this.readyPhase || !this.selected) return;
    const id = this.selected;
    const def = PLANTS[id];
    const card = this.cards.get(id);
    if (!card || card.cd > 0) return;
    if (this.plants.some((p) => p.col === col && p.row === row)) {
      toast(this, '这里已经有植物啦');
      return;
    }
    if (!spend(this.eco, def.cost)) {
      audio.sfx('wrong');
      toast(this, '阳光不够,点书答题吧!');
      this.selected = null;
      this.hidePlacementPreview();
      this.refreshCards(true);
      return;
    }

    const { x, y } = cellCenter(col, row);
    const sprite = addArt(this, x, y, plantKey(id))
      .setScale(plantScale(row) * 0.3)
      .setDepth(rowDepth(row));
    this.tweens.add({ targets: sprite, scale: plantScale(row), duration: 240, ease: 'Back.out' });
    const bar = this.add.graphics().setDepth(rowDepth(row) + 1);
    this.plants.push({
      id, col, row, sprite, hp: def.hp, maxHp: def.hp, cd: 0, sunCd: def.sunMs,
      abilityCd: 0, armed: false, bar, lastBarHp: def.hp, bobSeed: this.rng.next() * 6.28,
    });
    card.cd = cooldownOf(def.cost);
    this.heroPlant = id;
    audio.sfx('plant');
    this.selected = null;
    this.hidePlacementPreview();
    this.refreshCards(true);
    this.syncHud();
    this.advanceTutorialOnPlant();

    if (def.trait === 'splash') {
      const boom = (p: Plant) => {
        this.explode(
          x, y, def.damage, def.splashRadius ?? 1, def.freezeMs ?? 0,
          def.sunOnBurst ?? 0, def.burnDps ?? 0, def.burnMs ?? 3000,
        );
        this.removePlant(p, false);
      };
      if ((def.armMs ?? 0) > 0) {
        this.time.delayedCall(def.armMs ?? 0, () => {
          const p = this.plants.find((q) => q.sprite === sprite);
          if (p) p.armed = true;
        });
      } else {
        this.time.delayedCall(def.attackMs || 520, () => {
          const p = this.plants.find((q) => q.sprite === sprite);
          if (p) boom(p);
        });
      }
    }
  }

  // ══════════ 答题 ══════════
  private openQuiz() {
    if (this.quizOpen || this.paused || this.ended || this.readyPhase) return;
    let battleItem: Item | null = null;
    if (this.rng.bool(0.3)) {
      for (let t = 0; t < 4; t++) {
        const cand = makeBattleItem(this.rng, this.level.skills, () => this.snapshot());
        if (cand && !this.askedSigs.has(itemSignature(cand))) {
          battleItem = cand;
          break;
        }
      }
    }
    const item = battleItem ?? pickItem({
      skills: this.store.data.skills,
      pool: this.level.skills,
      recent: this.recent,
      dueReview: dueIds(this.store.data.srs, Date.now()),
      bank: this.bank,
      rng: this.rng,
      excludeIds: this.askedIds,
      excludeSigs: this.askedSigs,
    });
    if (!item) { toast(this, '这一关的题目都练完啦'); return; }
    const sig = itemSignature(item);
    this.askedIds.add(item.id);
    this.askedSigs.add(sig);
    rememberAsked(item.id, sig);
    for (const s of this.level.skills) this.store.skill(s);

    this.quizOpen = true;
    this.hidePlacementPreview();
    this.tutContainer?.setVisible(false);
    audio.sfx('tap');
    bus.emit('quiz:open', { item });
    this.overlay = new QuizOverlay(this, item, {
      onResolve: (attempt, tags) => this.resolveQuiz(item, attempt, tags),
      onDismiss: () => {
        this.quizOpen = false;
        this.overlay = null;
        this.tutContainer?.setVisible(true);
      },
    }, this.store.data.progress.equippedSkin, this.store.data.child.nickname);
  }

  private resolveQuiz(item: Item, attempt: 0 | 1 | 2 | 3, tags: string[]) {
    this.quizOpen = false;
    this.overlay = null;
    this.recent.push(item.skill);
    this.finishTutorial();

    const gained = award(this.eco, attempt);
    this.store.setSkill(item.skill, updateSkill(this.store.skill(item.skill), attempt));

    const now = Date.now();
    const prev = this.store.data.srs[item.id];
    if (attempt === 1 && prev && graduated(prev, true)) delete this.store.data.srs[item.id];
    else if (attempt !== 1 || prev) this.store.data.srs[item.id] = schedule(prev, attempt === 1, now);

    this.store.data.stats.totalItems++;
    if (attempt > 0) this.store.data.stats.totalCorrect++;
    this.store.touch();
    this.store.flush();

    if (attempt > 0) {
      const shielded = this.zombies.find((z) => z.shielded);
      if (shielded) {
        shielded.shielded = false;
        shielded.sprite.clearTint();
        toast(this, '答对了！小鬼的护盾碎啦');
      }
      for (const z of this.zombies) z.frozenForQuiz = false;
    }

    const result: QuizResult = { item, attempt, correct: attempt > 0, chosenDistractorTags: tags, elapsedMs: 0 };
    bus.emit('quiz:resolved', result);
    bus.emit('sun:changed', { total: this.eco.sun, delta: gained.sun });
    bus.emit('combo:changed', { combo: gained.combo });
    if (gained.combo >= 2 && !gained.burst) toast(this, `连对 ${gained.combo} 题！`, false);
    if (gained.burst) {
      bus.emit('burst:knowledge', { combo: gained.combo });
      audio.sfx('burst');
      this.knowledgeBurst();
    }
    this.syncHud();
    this.refreshCards(true);
  }

  private knowledgeBurst() {
    const flash = this.add.rectangle(W / 2, H / 2, W + 1400, H + 800, 0xfff3b0, 0.5).setDepth(420);
    this.tweens.add({ targets: flash, alpha: 0, duration: 750, onComplete: () => flash.destroy() });

    // 8 秒植物狂暴加速
    this.frenzyUntil = this.clock + 8000;

    // 阳光彩虹雨（6 颗 +10 阳光飞进罐子）
    for (let i = 0; i < 6; i++) {
      const sx = 240 + i * 160;
      const s = addArt(this, sx, 160, 'sun').setScale(0.32).setDepth(465);
      this.tweens.add({
        targets: s, x: this.sunTarget.x, y: this.sunTarget.y, scale: 0.16, duration: 680, delay: i * 90, ease: 'Cubic.in',
        onComplete: () => {
          addPassiveSun(this.eco, 10);
          s.destroy();
          this.syncHud();
          this.refreshCards(true);
        },
      });
    }

    const locked = (Object.keys(PLANTS) as PlantId[]).find((p) => !isUnlocked(p, this.store.data.skills));
    if (locked) {
      const skill = PLANTS[locked].unlock?.skill;
      if (skill) {
        const s = this.store.skill(skill);
        this.store.setSkill(skill, { ...s, level: 6, mastery: 1 });
        this.store.flush();
      }
      toast(this, `⚡ 知识爆发！植物变超强，解锁新植物「${PLANTS[locked].name}」！`);
    } else {
      toast(this, '⚡ 知识爆发！植物超强加速 + 阳光彩虹雨！');
    }
  }

  // ══════════ 主循环 ══════════
  update(_time: number, delta: number) {
    if (this.ended) return;

    this.playMs += delta;
    this.eyeMs += delta;
    if (this.playMs >= 5000) {
      addPlayTime(this.store.data, this.playMs);
      this.playMs = 0;
      this.store.touch();
      this.store.flush();
      bus.emit('playtime:tick', { todayMs: playedTodayMs(this.store.data) });
    }
    if (this.store.data.settings.eyeBreak && this.eyeMs >= EYE_BREAK_MS) {
      this.eyeMs = 0;
      toast(this, '给眼睛放个假,看看远处');
    }

    if (this.paused || this.readyPhase || this.quizOpen) return;
    const dt = delta * this.battleSpeed;
    this.clock += dt;

    this.tickWaves();
    this.tickPlants(dt);
    this.tickZombies(dt);
    this.tickPeas(dt);
    this.tickSuns();
    this.tickCards(dt);
    this.updateWaveProgress();
    this.checkWin();
  }

  private tickCards(delta: number) {
    let anyCooling = false;
    for (const [, c] of this.cards) {
      if (c.cd > 0) {
        c.cd = Math.max(0, c.cd - delta);
        anyCooling = true;
      }
    }
    if (anyCooling) this.refreshCards();
  }

  private updateWaveProgress() {
    const lastAt = this.level.waves[this.level.waves.length - 1]?.atMs || 1;
    const pct = Phaser.Math.Clamp(this.clock / lastAt, 0, 1);
    this.waveFill.width = Math.max(8, this.waveTrackW * pct);
    this.waveHead.x = this.waveTrackLeft + this.waveTrackW * pct;
    const hasShielded = this.zombies.some((z) => z.shielded);
    if (this.bookBadge.visible !== hasShielded) this.bookBadge.setVisible(hasShielded);
  }

  private showWaveBanner(text: string) {
    const c = this.add.container(-320, 184).setDepth(510);
    const bg = this.add.graphics();
    bg.fillStyle(0xff9b42, 0.96);
    bg.fillRoundedRect(-230, -28, 460, 56, 26);
    bg.lineStyle(4, 0xffffff, 0.9);
    bg.strokeRoundedRect(-230, -28, 460, 56, 26);
    c.add([bg, label(this, 0, 0, text, 26, '#ffffff').setFontStyle('bold')]);

    this.tweens.add({
      targets: c, x: W / 2, duration: 360, ease: 'Back.out',
      onComplete: () => {
        this.time.delayedCall(1500, () => {
          this.tweens.add({ targets: c, x: W + 320, duration: 320, onComplete: () => c.destroy() });
        });
      },
    });
  }

  private tickWaves() {
    if (this.waveIndex >= this.level.waves.length) return;
    const w = this.level.waves[this.waveIndex];
    if (this.clock < w.atMs) return;
    this.waveStartMs = w.atMs;
    const wave = this.waveIndex + 1;
    const pool = w.types.filter((t) => ZOMBIES[t] && ZOMBIES[t].minWave <= wave);
    const usable = pool.length ? pool : ['basic'];
    for (let i = 0; i < w.count; i++) {
      const id = this.rng.pick(usable);
      this.spawnZombie(id, this.rng.int(0, GRID.rows - 1), Math.round((i * 900) / this.battleSpeed));
    }
    this.waveIndex++;
    bus.emit('wave:cleared', { wave: this.waveIndex });
    this.syncHud();
    if (this.waveIndex === this.level.waves.length) {
      this.showWaveBanner('⚠️ 最后一大波僵尸来啦！');
      audio.speak('最后一波来啦!');
    } else {
      this.showWaveBanner(`🌊 第 ${this.waveIndex} 波僵尸来啦！`);
    }
  }

  private spawnZombie(id: string, row: number, delay: number, atX?: number) {
    this.time.delayedCall(delay, () => {
      if (this.ended) return;
      if (this.quizOpen || this.paused) {
        this.spawnZombie(id, row, 400, atX);
        return;
      }
      const def = zombieById(id);
      const y = cellCenter(0, row).y;
      const viewRight = (W + this.cameras.main.width) / 2;
      const x = atX ?? Math.max(W + 40, viewRight + 30) + this.rng.int(0, 90);
      const sprite = addArt(this, x, y, zombieKey(def.id)).setScale(zombieScale(row)).setDepth(rowDepth(row) + 2);
      const bar = this.add.graphics().setDepth(rowDepth(row) + 3).setPosition(x, y - 54);
      const z: Zombie = {
        def, sprite, row, hp: def.hp, maxHp: def.hp,
        armor: def.armor, maxArmor: def.armor,
        slowUntil: 0, freezeUntil: 0, burnUntil: 0, burnDps: 0,
        eating: null, bar, lastBarKey: '', flashMs: 0,
        abilityCd: def.abilityMs ?? 0,
        jumped: false, raged: false, dug: false, dir: -1,
        shielded: def.behavior === 'quizShield', frozenForQuiz: false, phase: 0,
      };
      if (z.shielded) sprite.setTint(0x9fd8ff);
      if (def.behavior === 'fly') sprite.y -= 46;
      this.zombies.push(z);
      this.heroZombie = def.id;
    });
  }

  // ══════════ 植物特性 ══════════
  private tickPlants(dt: number) {
    const frenzy = this.clock < this.frenzyUntil;
    const pdt = frenzy ? dt * 2 : dt;

    for (const p of [...this.plants]) {
      const def = PLANTS[p.id];
      const { x, y } = cellCenter(p.col, p.row);
      p.cd -= pdt;
      p.abilityCd -= pdt;
      const t: PlantTrait = def.trait;

      // 低成本轻呼吸摆动（零 tween）
      p.sprite.angle = Math.sin(this.clock / 380 + p.bobSeed) * (frenzy ? 5 : 2.5);
      if (frenzy && p.sprite.tintTopLeft === 0xffffff) p.sprite.setTint(0xffeaa7);
      else if (!frenzy && p.sprite.tintTopLeft !== 0xffffff) p.sprite.clearTint();

      if ((def.regenHps ?? 0) > 0 && p.hp < p.maxHp) {
        p.hp = Math.min(p.maxHp, p.hp + (def.regenHps ?? 0) * (dt / 1000));
      }

      if (def.trait === 'splash' && p.armed) {
        const stepped = this.zombies.some((z) => z.row === p.row
          && Math.abs(z.sprite.x - x) < GRID.cw * rowScale(p.row) * 0.5);
        if (stepped) {
          this.explode(
            x, y, def.damage, def.splashRadius ?? 1, def.freezeMs ?? 0,
            def.sunOnBurst ?? 0, def.burnDps ?? 0, def.burnMs ?? 3000,
          );
          this.removePlant(p, false);
          continue;
        }
      }

      if (t === 'sun' && p.sunCd !== undefined) {
        p.sunCd -= pdt;
        if (p.sunCd <= 0) {
          p.sunCd = def.sunMs;
          this.tweens.add({ targets: p.sprite, scale: plantScale(p.row) * 1.14, duration: 130, yoyo: true });
          this.dropSun(x + this.rng.int(-20, 20), y - 30, def.sunAmount);
        }
      }

      if (t === 'autoSun' && p.abilityCd <= 0) {
        p.abilityCd = 1200;
        const near = this.suns.find((s) => Phaser.Math.Distance.Between(x, y, s.sprite.x, s.sprite.y) < 320);
        if (near) this.collectSun(near);
      }

      if (t === 'heal' && p.cd <= 0) {
        p.cd = def.attackMs || 1500;
        for (const q of this.plants) {
          if (q === p) continue;
          if (Math.abs(q.col - p.col) <= 1 && Math.abs(q.row - p.row) <= 1 && q.hp < q.maxHp) {
            q.hp = Math.min(q.maxHp, q.hp + (def.healHps ?? def.damage) * ((def.attackMs || 1500) / 1000));
            this.sparkle(q.sprite.x, q.sprite.y, 0x7bd389);
          }
        }
      }

      if (t === 'magnet' && p.cd <= 0) {
        p.cd = def.attackMs || 2500;
        const target = this.zombies.find((z) => z.armor > 0 && Phaser.Math.Distance.Between(x, y, z.sprite.x, z.sprite.y) < 320);
        if (target) {
          target.armor = 0;
          setArt(target.sprite, `${zombieKey(target.def.id)}_bare`);
          this.sparkle(target.sprite.x, target.sprite.y - 30, 0xf15bb5);
          audio.sfx('sun');
        }
      }

      if (t === 'divert' && p.abilityCd <= 0) {
        const adjacent = this.zombies.find((z) => z.row === p.row && Math.abs(z.sprite.x - x) < 60);
        if (adjacent) {
          p.abilityCd = def.attackMs || 4000;
          const to = adjacent.row === 0 ? 1 : adjacent.row === GRID.rows - 1 ? GRID.rows - 2 : adjacent.row + (this.rng.bool() ? 1 : -1);
          adjacent.row = to;
          adjacent.eating = null;
          this.tweens.add({ targets: adjacent.sprite, y: cellCenter(0, to).y, duration: 260 });
          adjacent.sprite.setDepth(rowDepth(to) + 2);
        }
      }

      const shooters: PlantTrait[] = ['shoot', 'multi', 'rapid', 'slow', 'freeze', 'pierce', 'chain', 'burn', 'knockback', 'bounce'];
      if (shooters.includes(t) && p.cd <= 0) {
        const range = (def.rangeCols ?? GRID.cols) * GRID.cw * rowScale(p.row);
        const lanes = def.lanes ?? (t === 'multi' ? 3 : 1);
        const inRange = (z: Zombie) => z.sprite.x > x - 20 && z.sprite.x - x < range;
        const hasTarget = this.zombies.some((z) => inRange(z)
          && (lanes >= 3 ? Math.abs(z.row - p.row) <= 1 : z.row === p.row));
        if (hasTarget) {
          p.cd = def.attackMs;
          this.fire(p, t);
          if (t === 'rapid') this.time.delayedCall(140, () => this.plants.includes(p) && this.fire(p, t));
        }
      }

      // 脏标记：只在 HP 真正变化时重绘血条
      const curHp = Math.round(p.hp);
      if (curHp !== p.lastBarHp) {
        p.lastBarHp = curHp;
        p.bar.clear();
        if (p.hp < p.maxHp) {
          p.bar.fillStyle(0x000000, 0.38);
          p.bar.fillRect(x - 30, y + 38, 60, 7);
          p.bar.fillStyle(0x58c242, 1);
          p.bar.fillRect(x - 30, y + 38, 60 * (p.hp / p.maxHp), 7);
        }
      }
    }
  }

  private shootSfxFor(t: PlantTrait): SfxName {
    switch (t) {
      case 'slow':
      case 'freeze':
        return 'shootIce';
      case 'burn':
        return 'shootFire';
      case 'chain':
        return 'shootVolt';
      case 'pierce':
        return 'shootPierce';
      case 'knockback':
        return 'shootPunch';
      case 'bounce':
        return 'shootBounce';
      case 'rapid':
        return 'shootRapid';
      default:
        return 'shootPea';
    }
  }

  private fire(p: Plant, t: PlantTrait) {
    if (!p.sprite.active) return;
    const def = PLANTS[p.id];
    this.tweens.add({ targets: p.sprite, scale: plantScale(p.row) * 1.1, duration: 75, yoyo: true });
    const lanes = def.lanes ?? (t === 'multi' ? 3 : 1);
    const rows = lanes >= 3
      ? [p.row - 1, p.row, p.row + 1].filter((r) => r >= 0 && r < GRID.rows)
      : [p.row];
    const shots = def.shots ?? 1;
    for (const row of rows) {
      for (let s = 0; s < shots; s++) {
        this.time.delayedCall(Math.round((s * 150) / this.battleSpeed), () => {
          if (!this.plants.includes(p) || this.ended || this.quizOpen || this.paused) return;
          const { x, y } = cellCenter(p.col, row);
          const key = t === 'slow' || t === 'freeze' ? 'pea_ice' : t === 'burn' ? 'pea_fire' : t === 'chain' ? 'pea_star' : 'pea';
          const sprite = addArt(this, x + 26, y - 10, key).setScale(0.28 * rowScale(row)).setDepth(rowDepth(row) + 4);
          if (row === rows[0]) audio.sfx(this.shootSfxFor(t));
          this.peas.push({
            sprite, row, dmg: def.damage,
            slow: t === 'slow', freeze: t === 'freeze', burn: t === 'burn' || (def.burnDps ?? 0) > 0,
            knockback: t === 'knockback',
            pierce: t === 'pierce' ? (def.pierceCount ?? 2) : 1,
            chain: t === 'chain' ? (def.chainCount ?? 3) : 0,
            bounce: t === 'bounce' ? (def.chainCount ?? 3) : 0,
            slowMs: def.slowMs ?? 3000, freezeMs: def.freezeMs ?? 1200,
            burnDps: def.burnDps ?? 14, burnMs: def.burnMs ?? 3000,
            boosted: false, hit: new Set(),
          });
        });
      }
    }
  }

  private explode(x: number, y: number, dmg: number, radiusCells = 1, freezeMs = 0, sunBonus = 0, burnDps = 0, burnMs = 3000) {
    const radius = radiusCells === 0 ? 52 : radiusCells * GRID.cw * 1.05;
    const boom = this.add.circle(x, y, 20, freezeMs ? 0x9fe8ff : 0xffd23f, 0.85).setDepth(320);
    this.tweens.add({ targets: boom, scale: radius / 20, alpha: 0, duration: 420, onComplete: () => boom.destroy() });
    audio.sfx(freezeMs > 0 ? 'boomIce' : 'boom');
    for (const z of [...this.zombies]) {
      if (Phaser.Math.Distance.Between(x, y, z.sprite.x, z.sprite.y) < radius) {
        if (freezeMs && z.def.behavior !== 'iceTrail') z.freezeUntil = this.clock + freezeMs;
        if (burnDps > 0) { z.burnUntil = this.clock + burnMs; z.burnDps = burnDps; }
        this.damageZombie(z, dmg, 'popcorn');
      }
    }
    if (sunBonus > 0) this.dropSun(x, y - 20, sunBonus);
  }

  private sparkle(x: number, y: number, color: number) {
    for (let i = 0; i < 4; i++) {
      const s = this.add.circle(x, y, 5, color).setDepth(330);
      this.tweens.add({
        targets: s, x: x + Phaser.Math.Between(-30, 30), y: y - Phaser.Math.Between(16, 42),
        alpha: 0, duration: 360, onComplete: () => s.destroy(),
      });
    }
  }

  // ══════════ 僵尸行为 ══════════
  private tickZombies(dt: number) {
    for (const z of [...this.zombies]) {
      if (z.flashMs > 0) {
        z.flashMs -= dt;
        if (z.flashMs <= 0 && z.sprite.active) {
          if (z.shielded) z.sprite.setTint(0x9fd8ff);
          else z.sprite.clearTint();
        }
      }

      const b = z.def.behavior;
      if (z.burnUntil > this.clock) this.damageZombie(z, z.burnDps * (dt / 1000), 'firebean');
      if (!this.zombies.includes(z)) continue;

      if (b === 'boss') {
        const frac = z.hp / z.maxHp;
        const want = frac <= 0.25 ? 3 : frac <= 0.5 ? 2 : frac <= 0.75 ? 1 : 0;
        if (want > z.phase) {
          z.phase = want;
          z.frozenForQuiz = true;
          toast(this, '粗心大王要考你一道题!');
          if (!this.quizOpen) this.time.delayedCall(400, () => this.openQuiz());
        }
      }
      if (z.frozenForQuiz || z.freezeUntil > this.clock) { this.drawZombieBar(z); continue; }

      if (b === 'dig' && !z.dug) {
        z.sprite.setAlpha(0.4);
        z.sprite.x -= z.def.speed * 3 * GRID.cw * (dt / 1000);
        const leftEdge = colX(0, z.row) - GRID.cw * rowScale(z.row);
        if (z.sprite.x <= leftEdge) {
          z.dug = true; z.dir = 1;
          z.sprite.setAlpha(1);
          this.sparkle(z.sprite.x, z.sprite.y, 0xb07a45);
        }
        this.drawZombieBar(z);
        continue;
      }

      if (b === 'summon') {
        z.abilityCd -= dt;
        if (z.abilityCd <= 0) {
          z.abilityCd = z.def.abilityMs ?? 9000;
          this.spawnZombie('basic', Phaser.Math.Clamp(z.row + this.rng.int(-1, 1), 0, GRID.rows - 1), 0, z.sprite.x + 30);
          this.sparkle(z.sprite.x, z.sprite.y - 20, 0xf15bb5);
        }
      }

      const immuneSlow = b === 'iceTrail';
      const slowed = !immuneSlow && this.clock < z.slowUntil;
      let speed = z.def.speed * (slowed ? 0.5 : 1);
      if (z.raged) speed *= 1.8;

      const flying = b === 'fly';
      const blocking = this.plants.find((p) => {
        if (flying && !PLANTS[p.id].blocksFly) return false;
        if (p.row !== z.row) return false;
        const px = cellCenter(p.col, p.row).x;
        const d = (z.sprite.x - px) * z.dir;
        return d < 46 && d > -22;
      });

      if (blocking) {
        if (b === 'jump' && !z.jumped) {
          z.jumped = true;
          this.tweens.add({ targets: z.sprite, y: z.sprite.y - 60, duration: 200, yoyo: true });
          z.sprite.x -= GRID.cw * rowScale(z.row) * 1.25;
          audio.sfx('tap');
        } else {
          z.eating = blocking;
          blocking.hp -= z.def.bite * (dt / 1000);
          const thorns = PLANTS[blocking.id].thornsDps ?? 0;
          if (thorns > 0) this.damageZombie(z, thorns * (dt / 1000), blocking.id);
          if (blocking.hp <= 0) this.removePlant(blocking, true);
        }
      } else {
        z.eating = null;
        z.sprite.x += z.dir * speed * GRID.cw * rowScale(z.row) * (dt / 1000);
        const baseY = cellCenter(0, z.row).y - (flying ? 46 : 0);
        z.sprite.y = baseY + Math.sin(this.clock / 220) * (flying ? 6 : 3);
      }

      this.drawZombieBar(z);

      if (z.dir === -1 && z.sprite.x < colX(0, z.row) - GRID.cw * rowScale(z.row) * 0.7) this.reachHouse(z);
      if (z.dir === 1 && z.sprite.x > W + 60) this.killZombie(z, 'left');
    }
  }

  /** 血条直接平移跟随，仅在血量/护甲真正变动时重绘 Graphics */
  private drawZombieBar(z: Zombie) {
    z.bar.setPosition(z.sprite.x, z.sprite.y - 54);
    const key = `${Math.round(z.hp)}:${Math.round(z.armor)}`;
    if (key === z.lastBarKey) return;
    z.lastBarKey = key;

    z.bar.clear();
    const total = z.maxHp + z.maxArmor;
    const cur = z.hp + z.armor;
    if (cur >= total) return;
    const w = 52;
    z.bar.fillStyle(0x000000, 0.35);
    z.bar.fillRect(-w / 2, 0, w, 7);
    if (z.armor > 0) {
      z.bar.fillStyle(0xa8b4bd, 1);
      z.bar.fillRect(-w / 2, 0, w * (z.armor / total), 7);
    }
    z.bar.fillStyle(0xff8fa3, 1);
    z.bar.fillRect(-w / 2 + w * (z.armor / total), 0, w * (z.hp / total), 7);
  }

  // ══════════ 子弹 ══════════
  private tickPeas(dt: number) {
    for (const pea of [...this.peas]) {
      pea.sprite.x += 470 * (dt / 1000);
      const peaLimit = (W + this.cameras.main.width) / 2 + 80;
      if (pea.sprite.x > peaLimit) { this.removePea(pea); continue; }

      if (!pea.boosted) {
        const torch = this.plants.find((p) => PLANTS[p.id].trait === 'boost' && p.row === pea.row
          && Math.abs(cellCenter(p.col, p.row).x - pea.sprite.x) < 26);
        if (torch) {
          pea.boosted = true;
          pea.dmg *= PLANTS[torch.id].boostMul ?? 2;
          pea.burn = true;
          pea.burnDps = PLANTS[torch.id].burnDps ?? pea.burnDps;
          pea.burnMs = PLANTS[torch.id].burnMs ?? pea.burnMs;
          setArt(pea.sprite, 'pea_fire');
          pea.sprite.setScale(pea.sprite.scale * 1.25);
          audio.sfx('shootFire');
        }
      }

      const hit = this.zombies.find((z) => z.row === pea.row && !pea.hit.has(z)
        && Math.abs(z.sprite.x - pea.sprite.x) < 30);
      if (!hit) continue;

      pea.hit.add(hit);
      this.damageZombie(hit, pea.dmg, this.heroPlant);
      audio.sfx('hit');

      if (pea.slow) hit.slowUntil = this.clock + pea.slowMs;
      if (pea.freeze && hit.def.behavior !== 'iceTrail') hit.freezeUntil = this.clock + pea.freezeMs;
      if (pea.burn) { hit.burnUntil = this.clock + pea.burnMs; hit.burnDps = pea.burnDps; }
      if (pea.knockback) hit.sprite.x += 42;

      if (pea.chain > 0) {
        pea.chain--;
        const near = this.zombies.filter((z) => z !== hit && !pea.hit.has(z)
          && Phaser.Math.Distance.Between(hit.sprite.x, hit.sprite.y, z.sprite.x, z.sprite.y) < 190);
        for (const z of near.slice(0, 2)) {
          pea.hit.add(z);
          this.damageZombie(z, pea.dmg * 0.6, this.heroPlant);
          this.lightning(hit.sprite.x, hit.sprite.y, z.sprite.x, z.sprite.y);
        }
      }

      if (pea.bounce > 0) {
        pea.bounce--;
        const next = this.zombies.find((z) => z !== hit && !pea.hit.has(z) && z.sprite.x > pea.sprite.x);
        if (next) {
          pea.row = next.row;
          this.tweens.add({ targets: pea.sprite, y: cellCenter(0, next.row).y - 10, duration: 140 });
          pea.sprite.setDepth(rowDepth(next.row) + 4);
          continue;
        }
      }

      pea.pierce--;
      if (pea.pierce <= 0) this.removePea(pea);
    }
  }

  private lightning(x1: number, y1: number, x2: number, y2: number) {
    const g = this.add.graphics().setDepth(330);
    g.lineStyle(3, 0xffe14d, 0.9);
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo((x1 + x2) / 2 + Phaser.Math.Between(-12, 12), (y1 + y2) / 2 + Phaser.Math.Between(-12, 12));
    g.lineTo(x2, y2);
    g.strokePath();
    this.tweens.add({ targets: g, alpha: 0, duration: 220, onComplete: () => g.destroy() });
  }

  private tickSuns() {
    for (const s of [...this.suns]) {
      if (this.clock - s.born > 10000) {
        // 10 秒未点自动帮忙收进阳光罐，避免小朋友手慢漏掉
        this.collectSun(s);
      }
    }
  }

  private dropSun(x: number, y: number, value: number) {
    const sprite = addArt(this, x, y, 'sun').setScale(0.38).setDepth(300);
    sprite.setInteractive({
      hitArea: new Phaser.Geom.Circle(128, 128, 145),
      hitAreaCallback: Phaser.Geom.Circle.Contains,
      useHandCursor: true,
    });
    this.tweens.add({ targets: sprite, y: y + 24, duration: 560, ease: 'Bounce.out' });
    this.tweens.add({ targets: sprite, angle: 360, duration: 6000, repeat: -1 });
    const drop: SunDrop = { sprite, value, born: this.clock };
    this.suns.push(drop);
    sprite.on('pointerup', () => { if (!this.quizOpen) this.collectSun(drop); });
  }

  private collectSun(drop: SunDrop) {
    if (!this.suns.includes(drop)) return;
    addPassiveSun(this.eco, drop.value);
    this.sunCollected += drop.value;
    audio.sfx('sun');
    this.suns = this.suns.filter((s) => s !== drop);
    this.tweens.add({
      targets: drop.sprite, x: this.sunTarget.x, y: this.sunTarget.y, scale: 0.16, duration: 380, ease: 'Cubic.in',
      onComplete: () => drop.sprite.destroy(),
    });
    this.tweens.add({ targets: this.sunText, scale: 1.2, duration: 100, yoyo: true });
    this.syncHud();
    this.refreshCards();
  }

  private damageZombie(z: Zombie, dmg: number, byPlant: string) {
    if (z.shielded) {
      this.sparkle(z.sprite.x, z.sprite.y - 20, 0x9fd8ff);
      return;
    }
    if (z.armor > 0) {
      z.armor -= dmg;
      if (z.armor <= 0) {
        z.armor = 0;
        setArt(z.sprite, `${zombieKey(z.def.id)}_bare`);
        if (z.def.behavior === 'rage') z.raged = true;
        this.sparkle(z.sprite.x, z.sprite.y - 30, 0xa8b4bd);
      }
    } else {
      z.hp -= dmg;
    }
    z.sprite.setTint(0xffffff);
    z.flashMs = 65;
    if (z.hp <= 0) this.killZombie(z, byPlant);
  }

  private killZombie(z: Zombie, byPlant: string) {
    if (!this.zombies.includes(z)) return;
    this.zombies = this.zombies.filter((x) => x !== z);
    this.zombiesKilled++;
    this.killedByPlant[byPlant] = (this.killedByPlant[byPlant] ?? 0) + 1;
    this.heroZombie = z.def.id;
    z.bar.destroy();
    this.tweens.add({
      targets: z.sprite, angle: 90, y: z.sprite.y + 30, alpha: 0, duration: 480, ease: 'Bounce.out',
      onComplete: () => z.sprite.destroy(),
    });
  }

  private removePlant(p: Plant, eaten: boolean) {
    this.plants = this.plants.filter((x) => x !== p);
    if (eaten) this.plantsEaten++;
    p.bar.destroy();
    this.tweens.add({ targets: p.sprite, scale: 0, alpha: 0, duration: 240, onComplete: () => p.sprite.destroy() });
  }

  private removePea(p: Pea) {
    this.peas = this.peas.filter((x) => x !== p);
    p.sprite.destroy();
  }

  /** 僵尸进屋：该行有常驻小铲车则原地发车清整行并留空位；该行已用过则本波重来并补回车位 */
  private reachHouse(z: Zombie) {
    const row = z.row;
    this.killZombie(z, 'house');
    const mower = this.rowMowers[row];
    if (mower && !mower.used) {
      mower.used = true;
      this.shields = this.rowMowers.filter((m) => m && !m.used).length;
      audio.sfx('shield');
      this.launchMower(mower);
      toast(this, '戴夫叔叔的小铲车帮你清场啦！');
    } else {
      this.clock = this.waveStartMs;
      this.waveIndex = Math.max(0, this.waveIndex - 1);
      for (const other of [...this.zombies]) this.killZombie(other, 'reset');
      this.resetMowers();
      toast(this, '再来一次，小铲车回来帮你的忙啦！');
    }
    this.syncHud();
  }

  private launchMower(mower: { sprite: Phaser.GameObjects.Image; used: boolean; row: number; idleTween: Phaser.Tweens.Tween }) {
    mower.idleTween.stop();
    const row = mower.row;
    for (const target of [...this.zombies].filter((q) => q.row === row)) {
      this.killZombie(target, 'mower');
    }
    this.tweens.add({
      targets: mower.sprite,
      x: (W + this.cameras.main.width) / 2 + 120,
      duration: 750,
      ease: 'Cubic.in',
      onComplete: () => mower.sprite.destroy(),
    });
  }

  // ══════════ 战况快照(喂给出题层) ══════════
  snapshot(): BattleSnapshot {
    const plantsByType: Record<string, number> = {};
    for (const p of this.plants) plantsByType[p.id] = (plantsByType[p.id] ?? 0) + 1;
    const zombiesByType: Record<string, number> = {};
    for (const z of this.zombies) zombiesByType[z.def.id] = (zombiesByType[z.def.id] ?? 0) + 1;
    return {
      plantsAlive: this.plants.length,
      plantsByType,
      plantsEaten: this.plantsEaten,
      zombiesAlive: this.zombies.length,
      zombiesByType,
      zombiesKilled: this.zombiesKilled,
      killedByPlant: { ...this.killedByPlant },
      sunCollected: this.sunCollected,
      sunBank: this.eco.sun,
      rows: GRID.rows,
      cols: GRID.cols,
      wave: Math.min(this.waveIndex + 1, this.level.waves.length),
      waves: this.level.waves.length,
      shieldsLeft: this.shields,
      frozenZombies: this.zombies.filter((z) => z.freezeUntil > this.clock || z.slowUntil > this.clock).length,
      heroPlant: this.heroPlant,
      heroZombie: this.heroZombie,
    };
  }

  private syncHud() {
    this.sunText.setText(String(this.eco.sun));
    this.mowerCountText.setText(`×${this.shields}`);
    const lit = this.eco.combo > 0 && this.eco.combo % BURST_COMBO === 0 ? BURST_COMBO : this.eco.combo % BURST_COMBO;
    this.burstStars.forEach((st, i) => st.setAlpha(i < lit ? 1 : 0.24));
  }

  private checkWin() {
    if (this.waveIndex < this.level.waves.length) return;
    if (this.zombies.length) return;
    if (this.clock < this.level.waves[this.level.waves.length - 1].atMs + 5000) return;
    this.finish(true);
  }

  private finish(defended: boolean) {
    if (this.ended) return;
    this.ended = true;
    this.overlay?.destroy();
    this.overlay = null;
    this.quizOpen = false;
    audio.stopVoice();
    audio.sfx('win');
    const stars = starsFor(defended, this.eco.answered, this.eco.correct);
    const prev = this.store.data.progress.stars[this.level.id] ?? 0;
    this.store.data.progress.stars[this.level.id] = Math.max(prev, stars) as 0 | 1 | 2 | 3;
    this.store.flush();
    const outcome = {
      levelId: this.level.id, defended,
      itemsAnswered: this.eco.answered, itemsCorrect: this.eco.correct,
      stars, shieldsLeft: this.shields,
    };
    bus.emit('battle:end', outcome);
    this.time.delayedCall(700, () => this.scene.start('Result', { outcome, store: this.store }));
  }

  private togglePause() {
    if (this.ended || this.quizOpen) return;
    this.paused = !this.paused;
    if (!this.paused) { this.children.getByName('pausePanel')?.destroy(); return; }
    const panel = this.add.container(0, 0).setDepth(800).setName('pausePanel');
    panel.add(this.add.rectangle(W / 2, H / 2, W + 1400, H + 800, COLORS.dim, 0.6).setInteractive());
    const box = this.add.graphics();
    box.fillStyle(COLORS.cream, 1);
    box.fillRoundedRect(340, 210, 600, 340, 30);
    box.lineStyle(5, COLORS.sun, 1);
    box.strokeRoundedRect(340, 210, 600, 340, 30);
    panel.add(box);
    panel.add(label(this, W / 2, 290, '休息一下', 48, '#3a2d1f').setFontStyle('bold'));
    panel.add(bigButton(this, W / 2 - 140, 430, 230, 104, '继续玩', () => this.togglePause(), { fill: 0x58c242 }));
    panel.add(bigButton(this, W / 2 + 140, 430, 230, 104, '回地图', () => {
      this.store.flush();
      this.scene.start('Home', { store: this.store });
    }, { fill: 0xff9b42 }));
  }
}

export const texFor = { plant: plantKey, zombie: zombieKey, animal: animalKey };
