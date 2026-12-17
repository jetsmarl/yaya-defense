import Phaser from 'phaser';
import { COLORS, FONT, H, W } from '../config';
import { FAMILY_NAMES, PLANTS, PLANT_ORDER, type PlantFamily, type PlantId, isUnlocked } from '../data/plants';
import { ZOMBIES, ZOMBIE_ORDER } from '../data/zombies';
import { ANIMAL_IDS, ANIMAL_NAMES } from '../art/animals';
import { animalKey, plantKey, zombieKey } from '../art/spec';
import { SKILL_MAP } from '../data/skills';
import type { SaveStore } from '../core/save';
import { audio } from '../audio/AudioDirector';
import { bigButton, drawStorybookBg, label, setWrappedText } from '../ui/widgets';
import { addArt } from '../art/TextureFactory';

type Tab = 'plant' | 'zombie' | 'animal';
const PER_PAGE = 18;

/**
 * 图鉴:46 种植物 / 12 种僵尸 / 13 种小动物。
 */
export class AlbumScene extends Phaser.Scene {
  private store!: SaveStore;
  private tab: Tab = 'plant';
  private page = 0;
  private grid!: Phaser.GameObjects.Container;
  private detail: Phaser.GameObjects.Container | null = null;
  private pageText!: Phaser.GameObjects.Text;

  constructor() {
    super('Album');
  }

  init(data: { store: SaveStore }) {
    this.store = data.store;
    this.tab = 'plant';
    this.page = 0;
  }

  create() {
    drawStorybookBg(this, 640);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.12);
    g.fillRoundedRect(46, 118, W - 80, H - 150, 30);
    g.fillStyle(COLORS.cream, 0.96);
    g.fillRoundedRect(40, 112, W - 80, H - 150, 30);
    g.lineStyle(5, COLORS.sun, 1);
    g.strokeRoundedRect(40, 112, W - 80, H - 150, 30);

    label(this, W / 2, 54, '📚 植物小图鉴', 44, '#3a2d1f').setFontStyle('bold');

    const tabs: [Tab, string][] = [['plant', '🌼 植物'], ['zombie', '👾 僵尸'], ['animal', '🐾 小动物']];
    tabs.forEach(([t, name], i) => {
      const b = bigButton(this, W / 2 + (i - 1) * 200, 168, 178, 88, name, () => {
        this.tab = t; this.page = 0; this.render();
      }, { fontSize: 26, fill: 0x4db83b });
      b.setName(`tab_${t}`);
    });

    this.grid = this.add.container(0, 0);
    this.pageText = label(this, W / 2, 698, '', 26, '#3a2d1f').setFontStyle('bold');

    bigButton(this, 164, 698, 120, 88, '◀', () => { this.page--; this.render(); }, { fontSize: 32, fill: 0x4aa8e0 });
    bigButton(this, W - 164, 698, 120, 88, '▶', () => { this.page++; this.render(); }, { fontSize: 32, fill: 0x4aa8e0 });
    bigButton(this, W - 134, 52, 168, 88, '回地图', () => {
      this.scene.start('Home', { store: this.store });
    }, { fontSize: 26, fill: 0xff9b42 });

    this.render();
  }

  private entries(): { key: string; name: string; locked: boolean }[] {
    if (this.tab === 'plant') {
      return PLANT_ORDER.map((id) => ({
        key: plantKey(id),
        name: PLANTS[id].name,
        locked: !isUnlocked(id, this.store.data.skills),
      }));
    }
    if (this.tab === 'zombie') {
      return ZOMBIE_ORDER.map((id) => ({ key: zombieKey(id), name: ZOMBIES[id].name, locked: false }));
    }
    return ANIMAL_IDS.map((id) => ({ key: animalKey(id), name: ANIMAL_NAMES[id] ?? id, locked: false }));
  }

  private render() {
    this.grid.removeAll(true);
    this.detail?.destroy();
    this.detail = null;

    for (const [t] of [['plant'], ['zombie'], ['animal']] as [Tab][]) {
      const b = this.children.getByName(`tab_${t}`) as Phaser.GameObjects.Container | null;
      b?.setAlpha(this.tab === t ? 1 : 0.78);
      b?.setScale(this.tab === t ? 1.04 : 0.96);
    }

    const all = this.entries();
    const pages = Math.max(1, Math.ceil(all.length / PER_PAGE));
    this.page = Phaser.Math.Clamp(this.page, 0, pages - 1);
    const slice = all.slice(this.page * PER_PAGE, this.page * PER_PAGE + PER_PAGE);

    slice.forEach((e, i) => {
      const col = i % 6;
      const row = Math.floor(i / 6);
      const x = W / 2 + (col - 2.5) * 178;
      const y = 296 + row * 136;
      const card = this.add.container(x, y);
      const bg = this.add.graphics();
      bg.fillStyle(0x000000, 0.1);
      bg.fillRoundedRect(-76, -56, 156, 122, 18);
      bg.fillStyle(0xffffff, 1);
      bg.fillRoundedRect(-78, -60, 156, 122, 18);
      bg.lineStyle(3, e.locked ? 0xcfd8dc : 0x88d468, 1);
      bg.strokeRoundedRect(-78, -60, 156, 122, 18);

      const img = addArt(this, 0, -15, e.key).setScale(0.42);
      const nm = this.add.text(0, 42, e.locked ? '???' : e.name, {
        fontFamily: FONT, fontSize: '20px', color: '#3a2d1f', fontStyle: 'bold',
      }).setOrigin(0.5);
      card.add([bg, img, nm]);
      if (e.locked) {
        img.setTint(0x78909c).setAlpha(0.5);
        card.add(this.add.text(0, -15, '🔒', { fontSize: '40px' }).setOrigin(0.5));
      }
      card.setSize(156, 122);
      card.setInteractive({ useHandCursor: true });
      card.on('pointerup', () => {
        audio.sfx('tap');
        this.showDetail(this.page * PER_PAGE + i);
      });
      this.grid.add(card);
    });

    const unlocked = this.tab === 'plant'
      ? PLANT_ORDER.filter((id) => isUnlocked(id, this.store.data.skills)).length
      : all.length;
    this.pageText.setText(
      `第 ${this.page + 1} / ${pages} 页 · 已收集 ${unlocked} / ${all.length}`,
    );
  }

  private showDetail(index: number) {
    this.detail?.destroy();
    const c = this.add.container(0, 0).setDepth(600);
    this.detail = c;
    c.add(this.add.rectangle(W / 2, H / 2, W + 1400, H + 800, COLORS.dim, 0.58).setInteractive());
    const panel = this.add.graphics();
    panel.fillStyle(COLORS.cream, 1);
    panel.fillRoundedRect(260, 140, 760, 520, 32);
    panel.lineStyle(6, COLORS.sun, 1);
    panel.strokeRoundedRect(260, 140, 760, 520, 32);
    c.add(panel);

    let key = '', name = '', lines: string[] = [];
    if (this.tab === 'plant') {
      const id = PLANT_ORDER[index] as PlantId;
      const d = PLANTS[id];
      key = plantKey(id);
      name = d.name;
      const fam = FAMILY_NAMES[d.family as PlantFamily];
      lines = [`${fam} · ${d.cost} 阳光`, d.desc];
      if (d.unlock?.skill) {
        const sk = SKILL_MAP[d.unlock.skill];
        const need = d.unlock.level ? `第 ${d.unlock.level} 阶` : `掌握度 ${Math.round((d.unlock.mastery ?? 0) * 100)}%`;
        lines.push(isUnlocked(id, this.store.data.skills)
          ? '✅ 已解锁！可以带去战斗啦'
          : `解锁条件：${sk?.name ?? d.unlock.skill} ${need}`);
      } else lines.push('✅ 一开始就可以用');
      audio.speak(`${d.name}。${d.desc}`);
    } else if (this.tab === 'zombie') {
      const id = ZOMBIE_ORDER[index];
      const d = ZOMBIES[id];
      key = zombieKey(id); name = d.name;
      lines = [`本体 ${d.hp} 血${d.armor ? ` · 护甲 ${d.armor}` : ''}`, d.desc];
      audio.speak(`${d.name}。${d.desc}`);
    } else {
      const id = ANIMAL_IDS[index];
      key = animalKey(id); name = ANIMAL_NAMES[id] ?? id;
      lines = ['数一数、比一比，题目里经常遇到它！'];
      audio.speak(name);
    }

    c.add(addArt(this, 420, 330, key).setScale(0.85));
    c.add(label(this, 730, 224, name, 44, '#3a2d1f').setFontStyle('bold'));
    lines.forEach((t, i) => {
      const tx = label(this, 730, 300 + i * 68, '', 25, '#5a7a42');
      setWrappedText(tx, t, 430);
      c.add(tx);
    });
    c.add(bigButton(this, W / 2, 594, 220, 88, '知道啦', () => {
      c.destroy();
      this.detail = null;
    }, { fill: 0x58c242, fontSize: 28 }));
  }
}
