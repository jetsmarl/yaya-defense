import Phaser from 'phaser';
import { COLORS, H, W } from '../config';
import { DOMAIN_NAMES, SKILLS, SKILL_MAP, type Domain } from '../data/skills';
import { playedTodayMs, type SaveStore } from '../core/save';
import { audio } from '../audio/AudioDirector';
import { bigButton, fitViewportCamera, label, setWrappedText, toast } from '../ui/widgets';

/** 家长面板：先过家长门(两位数乘法)，防止孩子误入。 */
export class ParentScene extends Phaser.Scene {
  private store!: SaveStore;
  private gateA = 0;
  private gateB = 0;
  private entry = '';
  private gateRoot!: Phaser.GameObjects.Container;
  private reportRoot!: Phaser.GameObjects.Container;
  private entryText!: Phaser.GameObjects.Text;
  private questionText!: Phaser.GameObjects.Text;

  constructor() {
    super('Parent');
  }

  init(data: { store: SaveStore }) {
    this.store = data.store;
  }

  create() {
    fitViewportCamera(this);
    this.add.rectangle(W / 2, H / 2, W + 1400, H + 800, 0x263849);
    this.buildGate();
    this.reportRoot = this.add.container(0, 0).setVisible(false);
  }

  private buildGate() {
    this.gateA = Phaser.Math.Between(12, 19);
    this.gateB = Phaser.Math.Between(6, 9);
    this.entry = '';
    this.gateRoot = this.add.container(0, 0);

    const card = this.add.graphics();
    card.fillStyle(COLORS.cream, 1);
    card.fillRoundedRect(260, 46, 760, 690, 30);
    this.gateRoot.add(card);

    this.gateRoot.add(label(this, W / 2, 100, '家长验证', 44, '#3a2d1f').setFontStyle('bold'));
    this.gateRoot.add(label(this, W / 2, 150, '请算出下面这道乘法题（小朋友答不出就不会误入）', 24, '#5a7a42'));
    this.questionText = label(this, W / 2, 222, `${this.gateA} × ${this.gateB} = ?`, 54, '#3a2d1f').setFontStyle('bold');
    this.entryText = label(this, W / 2, 296, '_', 50, '#d97706').setFontStyle('bold');
    this.gateRoot.add([this.questionText, this.entryText]);

    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
    keys.forEach((k, i) => {
      const col = i % 5;
      const row = Math.floor(i / 5);
      this.gateRoot.add(
        bigButton(this, 400 + col * 120, 400 + row * 110, 100, 96, k, () => {
          if (this.entry.length < 4) {
            this.entry += k;
            this.entryText.setText(this.entry);
          }
        }, { fontSize: 36, fill: 0x4aa8e0 }),
      );
    });

    this.gateRoot.add(bigButton(this, 400, 630, 200, 96, '删除', () => {
      this.entry = this.entry.slice(0, -1);
      this.entryText.setText(this.entry || '_');
    }, { fontSize: 30, fill: 0x8fa8b8 }));

    this.gateRoot.add(bigButton(this, 640, 630, 200, 96, '确认', () => this.checkGate(), { fill: 0x58c242, fontSize: 30 }));
    this.gateRoot.add(bigButton(this, 880, 630, 200, 96, '返回', () => {
      this.scene.start('Home', { store: this.store });
    }, { fontSize: 30, fill: 0xff9b42 }));
  }

  private checkGate() {
    if (Number(this.entry) === this.gateA * this.gateB) {
      this.gateRoot.destroy(true);
      this.buildReport();
      this.reportRoot.setVisible(true);
      return;
    }
    audio.sfx('wrong');
    this.entry = '';
    this.entryText.setText('_');
    this.gateA = Phaser.Math.Between(12, 19);
    this.gateB = Phaser.Math.Between(6, 9);
    this.questionText.setText(`${this.gateA} × ${this.gateB} = ?`);
  }

  private buildReport() {
    const add = (o: Phaser.GameObjects.GameObject) => this.reportRoot.add(o);
    add(label(this, W / 2, 56, `${this.store.data.child.nickname}的学习报告与家长设置`, 42, '#ffd23f').setFontStyle('bold'));

    const skills = this.store.data.skills;
    const domains: Domain[] = ['math', 'pinyin', 'hanzi', 'think', 'english', 'ready'];

    add(label(this, 260, 120, '各域掌握度', 30, '#e2f1ff'));
    domains.forEach((d, i) => {
      const list = SKILLS.filter((s) => s.domain === d);
      const seen = list.filter((s) => skills[s.id]?.seen);
      const avg = seen.length
        ? seen.reduce((a, s) => a + skills[s.id].mastery, 0) / seen.length
        : 0;
      const y = 170 + i * 62;
      add(label(this, 130, y, DOMAIN_NAMES[d], 26, '#ffffff').setOrigin(0, 0.5));
      const g = this.add.graphics();
      g.fillStyle(0xffffff, 0.16);
      g.fillRoundedRect(240, y - 14, 300, 28, 14);
      g.fillStyle(avg > 0.6 ? 0x58c242 : avg > 0.3 ? 0xffd23f : 0x8fa8b8, 1);
      g.fillRoundedRect(240, y - 14, Math.max(8, 300 * avg), 28, 14);
      add(g);
      add(label(this, 570, y, seen.length ? `${Math.round(avg * 100)}%` : '未开始', 24, '#cfe8c9'));
    });

    const total = this.store.data.stats.totalItems;
    const correct = this.store.data.stats.totalCorrect;
    add(label(this, 300, 566, `累计答题 ${total} 道 · 正确 ${correct} 道`, 26, '#e2f1ff'));
    add(label(this, 300, 608, `今天已玩 ${Math.floor(playedTodayMs(this.store.data) / 60000)} 分钟`, 26, '#e2f1ff'));

    add(label(this, 900, 120, '薄弱点与线下练习建议', 30, '#e2f1ff'));
    const weak = SKILLS.filter((s) => skills[s.id]?.seen)
      .sort((a, b) => skills[a.id].mastery - skills[b.id].mastery)
      .slice(0, 4);

    if (!weak.length) {
      add(label(this, 900, 200, '还没有答题记录', 26, '#b0c4d4'));
    }
    weak.forEach((s, i) => {
      const y = 170 + i * 78;
      const st = skills[s.id];
      add(label(this, 660, y, `${s.name}  L${st.level}`, 26, '#ffd23f').setOrigin(0, 0.5));
      const tip = label(this, 660, y + 32, '', 22, '#e2f1ff').setOrigin(0, 0.5);
      setWrappedText(tip, `▸ ${s.offlineTip}`, 540);
      add(tip);
    });

    const s = this.store.data.settings;
    add(label(this, 900, 496, '设置', 30, '#e2f1ff'));
    add(label(this, 900, 540, '游戏时长请用平板自带的家长模式管理', 22, '#b0c4d4'));

    const toggles: [string, keyof typeof s][] = [
      ['护眼提醒', 'eyeBreak'], ['英语', 'englishOn'], ['描红', 'traceOn'], ['音乐', 'music'], ['音效', 'sfx'],
    ];
    toggles.forEach(([name, key], i) => {
      const b = bigButton(this, 664 + i * 112, 620, 104, 88, name, () => {
        (s[key] as boolean) = !s[key];
        audio.sfxOn = s.sfx;
        this.store.touch();
        this.store.flush();
        this.refreshSettings();
      }, { fontSize: 22, fill: 0x4aa8e0 });
      b.setName(`toggle${key}`);
      add(b);
    });
    this.refreshSettings();

    add(bigButton(this, 170, 700, 240, 88, '导出存档', () => {
      const json = this.store.export();
      void navigator.clipboard?.writeText(json).then(
        () => toast(this, '存档已复制,可粘贴保存', false),
        () => toast(this, '复制失败,请用浏览器打开', false),
      );
    }, { fontSize: 26, fill: 0x4aa8e0 }));

    add(bigButton(this, 430, 700, 200, 88, '回地图', () => {
      this.scene.start('Home', { store: this.store });
    }, { fontSize: 26, fill: 0xff9b42 }));

    const implemented = SKILLS.filter((x) => x.implemented).length;
    add(label(this, W / 2, 770, `已开放 ${implemented} / ${SKILLS.length} 个知识点 · 其余按里程碑陆续开放`, 20, '#9fb6c7'));
  }

  private refreshSettings() {
    const s = this.store.data.settings;
    for (const key of ['eyeBreak', 'englishOn', 'traceOn', 'music', 'sfx'] as const) {
      const b = this.reportRoot.getByName(`toggle${key}`) as Phaser.GameObjects.Container | null;
      b?.setAlpha(s[key] ? 1 : 0.45);
    }
  }
}

export function explainTags(tags: string[]): string[] {
  return tags.map((t) => (SKILL_MAP[t] ? SKILL_MAP[t].name : t));
}
