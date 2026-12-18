import { describe, expect, it } from 'vitest';
import { GRID, cellAt, cellCenter, fitGridToViewport, resetGridLayout } from '../src/config';
import { Rng } from '../src/core/rng';
import {
  expected, itemSignature, newSkillState, pickItem, pickLevel, update, Placement, TARGET_P, FLOOR_P,
} from '../src/core/adaptive';
import {
  award, comboMultiplier, newEconomy, spend, starsFor, SUN_CAP, QUOTA_PER_LEVEL,
} from '../src/core/economy';
import { dueIds, graduated, schedule } from '../src/core/srs';
import { DEFAULT_NICKNAME, MemoryStorage, SaveStore, migrate, newSave, SAVE_VERSION } from '../src/core/save';
import { buildBank } from '../src/data/templates';
import { buildHanziBank } from '../src/data/templates-hanzi';
import { makeBattleItem } from '../src/data/templates-battle';
import { EMPTY_SNAPSHOT } from '../src/core/battle-types';
import { HANZI_MAP } from '../src/data/hanzi500';
import { atomText, atomsToSentence, numberText } from '../src/data/atoms';
import type { Level } from '../src/core/types';

describe('Rng', () => {
  it('同 seed 可复现', () => {
    const a = new Rng(42), b = new Rng(42);
    expect(Array.from({ length: 20 }, () => a.next())).toEqual(
      Array.from({ length: 20 }, () => b.next()),
    );
  });
  it('int 落在闭区间内', () => {
    const r = new Rng(7);
    for (let i = 0; i < 500; i++) {
      const v = r.int(3, 6);
      expect(v).toBeGreaterThanOrEqual(3);
      expect(v).toBeLessThanOrEqual(6);
    }
  });
});

describe('自适应引擎', () => {
  it('连续答对会提升能力值与难度阶', () => {
    let st = newSkillState(1);
    for (let i = 0; i < 30; i++) st = update(st, 1);
    expect(st.theta).toBeGreaterThan(0);
    expect(st.level).toBeGreaterThan(1);
  });

  it('连续答错会静默降级,不会卡在难题上', () => {
    let st = newSkillState(5);
    for (let i = 0; i < 12; i++) st = update(st, 0);
    expect(st.level).toBeLessThan(5);
    expect(st.level).toBeGreaterThanOrEqual(1);
  });

  it('每个难度阶起点的预测正确率都是 80%', () => {
    for (const lv of [1, 2, 3, 4, 5, 6] as Level[]) {
      const st = newSkillState(lv);
      expect(expected(st.theta, lv)).toBeCloseTo(TARGET_P, 5);
    }
  });

  it('投放难度让预测正确率接近 80%', () => {
    for (const start of [1, 2, 3, 4, 5] as Level[]) {
      const st = newSkillState(start);
      const p = expected(st.theta, pickLevel(st, new Rng(9)));
      expect(p).toBeGreaterThan(0.5);
      expect(p).toBeLessThan(0.99);
    }
    const st = newSkillState(2);
    const p = expected(st.theta, pickLevel(st, new Rng(1)));
    expect(Math.abs(p - TARGET_P)).toBeLessThan(0.35);
  });

  it('即使一路答错触底,最简单的题仍有 65% 以上成功率(不制造挫败螺旋)', () => {
    let st = newSkillState(6);
    for (let i = 0; i < 60; i++) st = update(st, 0);
    expect(st.level).toBe(1);
    expect(expected(st.theta, 1)).toBeGreaterThanOrEqual(FLOOR_P - 1e-9);
  });

  it('讲解后答对只给少量信用,不会虚假升级', () => {
    let st = newSkillState(2);
    const before = st.theta;
    for (let i = 0; i < 10; i++) st = update(st, 3);
    expect(st.theta).toBeLessThanOrEqual(before + 0.2);
    expect(st.level).toBe(2);
  });

  it('入学测评 3 题定级', () => {
    const p = new Placement();
    expect(p.nextLevel()).toBe(3);
    p.answer(true);
    p.answer(true);
    p.answer(true);
    expect(p.nextLevel()).toBeNull();
    expect(p.result()).toBeGreaterThanOrEqual(3);

    const q = new Placement();
    q.answer(false); q.answer(false); q.answer(false);
    expect(q.result()).toBeLessThanOrEqual(3);
  });
});

describe('阳光经济', () => {
  it('连击倍率递增且有上限', () => {
    expect(comboMultiplier(1)).toBe(1);
    expect(comboMultiplier(2)).toBe(1.2);
    expect(comboMultiplier(5)).toBe(2.5);
    expect(comboMultiplier(99)).toBe(2.5);
  });

  it('答错清零连击但不扣阳光', () => {
    const st = newEconomy();
    award(st, 1); award(st, 1);
    const sun = st.sun;
    const r = award(st, 0);
    expect(r.sun).toBe(0);
    expect(st.combo).toBe(0);
    expect(st.sun).toBe(sun);
  });

  it('每 5 连对触发一次知识爆发', () => {
    const st = newEconomy();
    const bursts = Array.from({ length: 10 }, () => award(st, 1).burst);
    expect(bursts.filter(Boolean).length).toBe(2);
  });

  it('配额用尽后收益递减,但 never 归零(不卡死)', () => {
    const st = newEconomy();
    for (let i = 0; i < QUOTA_PER_LEVEL; i++) award(st, 1);
    st.combo = 0; // 隔离连击倍率,单独验证疲劳系数
    const late = award(st, 1);
    expect(late.sun).toBeGreaterThan(0);
    expect(late.sun).toBeLessThan(25);
  });

  it('阳光不会溢出上限,也不会花成负数', () => {
    const st = newEconomy();
    for (let i = 0; i < 2000; i++) award(st, 1);
    expect(st.sun).toBeLessThanOrEqual(SUN_CAP);
    st.sun = 40;
    expect(spend(st, 100)).toBe(false);
    expect(st.sun).toBe(40);
  });

  it('星级:守住就有 1 星,答满 6 题且 80% 才 3 星', () => {
    expect(starsFor(false, 20, 20)).toBe(0);
    expect(starsFor(true, 0, 0)).toBe(1);
    expect(starsFor(true, 6, 4)).toBe(2);
    expect(starsFor(true, 6, 5)).toBe(3);
    expect(starsFor(true, 5, 5)).toBe(1);
  });
});

describe('错题间隔重复', () => {
  const now = 1_700_000_000_000;
  it('答错回到 box1 且当天到期', () => {
    const e = schedule({ box: 4, due: now }, false, now);
    expect(e.box).toBe(1);
    expect(e.due).toBe(now);
  });
  it('答对逐级升箱,封顶 5', () => {
    let e = schedule(undefined, true, now);
    for (let i = 0; i < 8; i++) e = schedule(e, true, now);
    expect(e.box).toBe(5);
    expect(graduated(e, true)).toBe(true);
  });
  it('只取到期的题,且按最紧急排序', () => {
    const srs = {
      a: { box: 1 as const, due: now - 100 },
      b: { box: 2 as const, due: now + 10_000 },
      c: { box: 1 as const, due: now - 500 },
    };
    expect(dueIds(srs, now)).toEqual(['c', 'a']);
  });
});

describe('存档', () => {
  it('新存档带默认设置与初始植物，默认主角为黄恩言', () => {
    const s = newSave();
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.child.nickname).toBe(DEFAULT_NICKNAME);
    expect(s.child.nickname).toBe('黄恩言');
    expect(s.settings.eyeBreak).toBe(true);
    expect(s.progress.unlockedPlants).toContain('peasprout');
  });
  it('旧默认昵称「小芽芽」会自动升级为「黄恩言」', () => {
    const m = migrate({ version: 2, child: { nickname: '小芽芽', createdAt: 100 } });
    expect(m.child.nickname).toBe('黄恩言');
  });
  it('损坏的 JSON 不会让游戏崩', () => {
    const store = new SaveStore(new MemoryStorage());
    expect(store.import('{ 坏掉的 json')).toBe(false);
    expect(store.data.version).toBe(SAVE_VERSION);
  });
  it('无版本号的老存档能迁移并补齐字段', () => {
    const m = migrate({ child: { nickname: '小明' } });
    expect(m.version).toBe(SAVE_VERSION);
    expect(m.child.nickname).toBe('小明');
    expect(m.settings.eyeBreak).toBe(true);
    expect(m.progress.equippedSkin).toBeNull();
    expect(m.progress.tutorialDone).toBe(false);
  });
  it('v1 存档能平滑迁移到 v2 并保留已有进度', () => {
    const m = migrate({
      version: 1,
      child: { nickname: '芽芽', createdAt: 100 },
      progress: { stars: { 'lawn-1': 3 }, unlockedPlants: ['sunbean', 'peasprout'], skins: ['👑'] },
    });
    expect(m.version).toBe(2);
    expect(m.progress.stars['lawn-1']).toBe(3);
    expect(m.progress.skins).toEqual(['👑']);
    expect(m.progress.equippedSkin).toBeNull();
    expect(m.progress.tutorialDone).toBe(false);
    expect(m.progress.customDeck).toEqual([]);
  });
  it('落盘后能读回进度', () => {
    const mem = new MemoryStorage();
    const a = new SaveStore(mem);
    a.data.progress.stars['lawn-1'] = 3;
    a.touch();
    a.flush();
    const b = new SaveStore(mem);
    expect(b.data.progress.stars['lawn-1']).toBe(3);
  });
});

describe('题库不变量', () => {
  const bank = buildBank(new Rng(20260901), 20);

  it('每道题的正确答案都在选项里', () => {
    for (const it of bank) {
      const ids = it.options.map((o) => o.id);
      const answers = Array.isArray(it.answer) ? it.answer : [it.answer];
      for (const a of answers) expect(ids).toContain(a);
    }
  });

  it('选项 id 不重复', () => {
    for (const it of bank) {
      const ids = it.options.map((o) => o.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('所有语音原子都有朗读文本', () => {
    for (const it of bank) {
      const voices = [it.stem, it.hint, it.explain, ...it.options.map((o) => o.voice)];
      for (const v of voices) {
        for (const a of v?.atoms ?? []) {
          expect(atomText(a), `${it.id} 缺原子 ${a}`).not.toBeNull();
        }
      }
    }
  });

  it('拼接出的整句没有缺失占位', () => {
    for (const it of bank) {
      expect(atomsToSentence(it.stem.atoms ?? [])).not.toContain('[缺失:');
    }
  });

  it('加减法题目的答案算得对', () => {
    for (const it of bank) {
      if (it.skill !== 'math.add' && it.skill !== 'math.sub') continue;
      const m = it.stem.text?.match(/^(\d+) ([+-]) (\d+) = \?$/);
      if (!m) continue;
      const a = Number(m[1]), b = Number(m[3]);
      const want = m[2] === '+' ? a + b : a - b;
      expect(it.answer).toBe(`n${want}`);
      expect(want).toBeGreaterThanOrEqual(0);
    }
  });

  it('20 以内进位加法真的进位,退位减法真的退位', () => {
    for (const it of bank) {
      const m = it.stem.text?.match(/^(\d+) ([+-]) (\d+) = \?$/);
      if (!m || it.level !== 5) continue;
      const a = Number(m[1]), b = Number(m[3]);
      if (it.skill === 'math.add') expect(a % 10 + b).toBeGreaterThan(10);
      if (it.skill === 'math.sub') expect(a % 10).toBeLessThan(b);
    }
  });

  it('中文数字读法正确', () => {
    expect(numberText(0)).toBe('零');
    expect(numberText(10)).toBe('十');
    expect(numberText(15)).toBe('十五');
    expect(numberText(20)).toBe('二十');
    expect(numberText(37)).toBe('三十七');
    expect(numberText(100)).toBe('一百');
  });

  it('新增 4 个知识点与排序/连线新题型均完整生成且合法', () => {
    const skills = new Set(bank.map((i) => i.skill));
    for (const s of ['math.shape', 'math.pattern', 'math.time', 'math.order']) {
      expect(skills.has(s), `缺少知识点 ${s}`).toBe(true);
    }
    const orderItems = bank.filter((i) => i.kind === 'order');
    const linkItems = bank.filter((i) => i.kind === 'link');
    expect(orderItems.length).toBeGreaterThan(0);
    expect(linkItems.length).toBeGreaterThan(0);
    for (const it of orderItems) {
      expect(Array.isArray(it.answer)).toBe(true);
      expect((it.answer as string[]).length).toBe(it.options.length);
    }
    for (const it of linkItems) {
      expect(it.visual?.kind).toBe('link');
      expect(Array.isArray(it.answer)).toBe(true);
    }
  });

  it('pickItem 配合 excludeIds / excludeSigs 时连续抽题不反复重复', () => {
    const rng = new Rng(42);
    const smallBank = bank.filter((i) => i.skill === 'math.count' || i.skill === 'math.add').slice(0, 14);
    const excludeIds = new Set<string>();
    const excludeSigs = new Set<string>();
    const pickedIds: string[] = [];
    for (let k = 0; k < 10; k++) {
      const it = pickItem({
        skills: { 'math.count': newSkillState(1), 'math.add': newSkillState(1) },
        pool: ['math.count', 'math.add'],
        recent: [],
        dueReview: smallBank.slice(0, 3).map((x) => x.id),
        bank: smallBank,
        rng,
        excludeIds,
        excludeSigs,
      });
      expect(it).not.toBeNull();
      pickedIds.push(it!.id);
      excludeIds.add(it!.id);
      excludeSigs.add(itemSignature(it!));
    }
    expect(new Set(pickedIds).size).toBe(10);
  });

  it('fitGridToViewport 在 20:9 宽屏手机拉宽草坪后格子坐标仍可精准反解，离开后能重置', () => {
    try {
      fitGridToViewport(-200, 1480);
      expect(GRID.cw).toBeGreaterThan(108);
      for (let r = 0; r < GRID.rows; r++) {
        for (let c = 0; c < GRID.cols; c++) {
          const pt = cellCenter(c, r);
          expect(cellAt(pt.x, pt.y)).toEqual({ col: c, row: r });
        }
      }
    } finally {
      resetGridLayout();
    }
    expect(GRID.cw).toBe(108);
  });

  it('战场数植物 3 种各 1 棵时视觉总数严格等于 3，且僵尸超限时不错配成植物答案', () => {
    const rng = new Rng(77);
    const snap3Plants = {
      ...EMPTY_SNAPSHOT,
      plantsAlive: 3,
      plantsByType: { sunbean: 1, peasprout: 1, puffshroom: 1 },
      zombiesAlive: 0,
      zombiesByType: {},
    };
    let checked = 0;
    for (let i = 0; i < 40; i++) {
      const it = makeBattleItem(rng, ['math.count'], () => snap3Plants);
      if (it?.visual?.kind === 'battle' && it.stem.text?.includes('植物')) {
        const shown = it.visual.plants.reduce((s, p) => s + p.n, 0);
        expect(shown).toBe(3);
        expect(it.answer).toBe('n3');
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);

    // 僵尸 12 只超出 L1 上限 10，回退问植物 3 棵时题干和视觉必须同步为植物
    const snapOverflow = {
      ...EMPTY_SNAPSHOT,
      plantsAlive: 3,
      plantsByType: { sunbean: 1, peasprout: 1, puffshroom: 1 },
      zombiesAlive: 12,
      zombiesByType: { basic: 6, cone: 6 },
    };
    for (let i = 0; i < 30; i++) {
      const it = makeBattleItem(rng, ['math.count'], () => snapOverflow);
      if (it?.level === 1 && it.visual?.kind === 'battle') {
        expect(it.stem.text).toContain('植物');
        expect(it.visual.plants.reduce((s, p) => s + p.n, 0)).toBe(3);
        expect(it.answer).toBe('n3');
      }
    }
  });

  it('varOddRead L5 异音辨析题目答案读音与其余三个同音字确实不同', () => {
    const hz = buildHanziBank(new Rng(20260901), 12);
    const l5Odd = hz.filter((it) => it.skill === 'han.freq' && it.level === 5 && it.stem.text?.includes('不一样'));
    expect(l5Odd.length).toBeGreaterThan(0);
    for (const it of l5Odd) {
      const ans = it.answer as string;
      const ansPy = HANZI_MAP[ans.slice(1)]?.pinyin;
      const othersPy = it.options.filter((o) => o.id !== ans).map((o) => HANZI_MAP[o.text ?? '']?.pinyin);
      expect(ansPy).toBeTruthy();
      expect(new Set(othersPy).size).toBe(1);
      expect(othersPy[0]).not.toBe(ansPy);
    }
  });
});