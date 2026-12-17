import { describe, expect, it } from 'vitest';
import {
  GRID, QUIZ_TIME_SCALE, cellAt, cellCenter, colX, rowCenterY, rowDepth, rowScale, rowTop,
} from '../src/config';
import { getCachedStaticBank } from '../src/data/bank-cache';
import { atomText } from '../src/data/atoms';
import { battleAtomText } from '../src/data/atoms-battle';
import { PLANTS, PLANT_ORDER, isUnlocked, type PlantId } from '../src/data/plants';
import { ZOMBIES, ZOMBIE_ORDER, zombieById } from '../src/data/zombies';
import { LEVELS } from '../src/data/levels';
import { IMPLEMENTED_SKILLS, SKILL_MAP } from '../src/data/skills';
import type { PlantTrait, ZombieBehavior } from '../src/core/battle-types';

describe('透视草坪几何', () => {
  it('45 个格子的中心点都能反解回原格子', () => {
    for (let r = 0; r < GRID.rows; r++) {
      for (let c = 0; c < GRID.cols; c++) {
        const { x, y } = cellCenter(c, r);
        expect(cellAt(x, y), `第${r}行第${c}列`).toEqual({ col: c, row: r });
      }
    }
  });

  it('格子边缘内侧仍命中本格,外侧不命中', () => {
    for (let r = 0; r < GRID.rows; r++) {
      const half = (GRID.cw * rowScale(r)) / 2;
      for (let c = 0; c < GRID.cols; c++) {
        const x = colX(c, r), y = rowCenterY(r);
        expect(cellAt(x + half * 0.9, y)).toEqual({ col: c, row: r });
        expect(cellAt(x - half * 0.9, y)).toEqual({ col: c, row: r });
      }
    }
    expect(cellAt(10, rowCenterY(2))).toBeNull();
    expect(cellAt(640, 10)).toBeNull();
    expect(cellAt(640, 790)).toBeNull();
  });

  it('远排更小、更靠上,深度递增(近排盖住远排)', () => {
    for (let r = 1; r < GRID.rows; r++) {
      expect(rowScale(r)).toBeGreaterThan(rowScale(r - 1));
      expect(rowTop(r)).toBeGreaterThan(rowTop(r - 1));
      expect(rowDepth(r)).toBeGreaterThan(rowDepth(r - 1));
    }
  });

  it('草坪在画面内,不压到 HUD 和答题书', () => {
    const bottom = rowTop(GRID.rows - 1) + GRID.ch * rowScale(GRID.rows - 1);
    expect(rowTop(0)).toBeGreaterThan(140);
    expect(bottom).toBeLessThan(700);
    const frontHalf = (GRID.cw * rowScale(GRID.rows - 1)) / 2;
    expect(colX(0, GRID.rows - 1) - frontHalf).toBeGreaterThan(120);
    expect(colX(GRID.cols - 1, GRID.rows - 1) + frontHalf).toBeLessThan(1200);
  });
});

describe('46 种植物', () => {
  it('至少 40 种,id 无重复,定义与顺序一致', () => {
    expect(PLANT_ORDER.length).toBeGreaterThanOrEqual(40);
    expect(new Set(PLANT_ORDER).size).toBe(PLANT_ORDER.length);
    expect(Object.keys(PLANTS).length).toBe(PLANT_ORDER.length);
    for (const id of PLANT_ORDER) expect(PLANTS[id].id, id).toBe(id);
  });

  it('18 种特性全部被用到,不是换颜色的同一招', () => {
    const used = new Set(PLANT_ORDER.map((id) => PLANTS[id].trait));
    const all: PlantTrait[] = [
      'sun', 'shoot', 'multi', 'rapid', 'slow', 'freeze', 'splash', 'pierce', 'chain',
      'burn', 'magnet', 'heal', 'boost', 'divert', 'autoSun', 'wall', 'knockback', 'bounce',
    ];
    for (const t of all) expect(used.has(t), `缺少特性 ${t}`).toBe(true);
  });

  it('数值在合理区间,不会出现负数或零成本', () => {
    for (const id of PLANT_ORDER) {
      const d = PLANTS[id];
      expect(d.cost, id).toBeGreaterThan(0);
      expect(d.cost, id).toBeLessThanOrEqual(500);
      expect(d.hp, id).toBeGreaterThan(0);
      expect(d.attackMs, id).toBeGreaterThanOrEqual(0);
      expect(d.damage, id).toBeGreaterThanOrEqual(0);
      expect(d.name.length, id).toBeGreaterThan(0);
      expect(d.desc.length, id).toBeGreaterThan(0);
    }
  });

  it('保底经济:阳光豆免费解锁且会产阳光(不答题也不卡死)', () => {
    const sun = PLANTS.sunbean;
    expect(sun.unlock).toBeNull();
    expect(sun.trait).toBe('sun');
    expect(sun.sunMs).toBeGreaterThan(0);
    expect(sun.sunAmount).toBeGreaterThan(0);
    expect(isUnlocked('sunbean', {})).toBe(true);
    expect(isUnlocked('peasprout', {})).toBe(true);
  });

  it('解锁条件指向真实知识点,且覆盖多个学科域', () => {
    const domains = new Set<string>();
    for (const id of PLANT_ORDER) {
      const u = PLANTS[id].unlock;
      if (!u?.skill) continue;
      const sk = SKILL_MAP[u.skill];
      expect(sk, `${id} 指向不存在的知识点 ${u.skill}`).toBeDefined();
      domains.add(sk.domain);
      // 未达标不能解锁
      expect(isUnlocked(id, {}), id).toBe(false);
    }
    expect(domains.size).toBeGreaterThanOrEqual(3);
  });

  it('达标后能解锁', () => {
    for (const id of PLANT_ORDER) {
      const u = PLANTS[id].unlock;
      if (!u?.skill) continue;
      const skills = { [u.skill]: { level: 6, mastery: 1 } };
      expect(isUnlocked(id, skills), id).toBe(true);
    }
  });
});

describe('12 种僵尸', () => {
  it('至少 10 种,id 无重复', () => {
    expect(ZOMBIE_ORDER.length).toBeGreaterThanOrEqual(10);
    expect(new Set(ZOMBIE_ORDER).size).toBe(ZOMBIE_ORDER.length);
    for (const id of ZOMBIE_ORDER) expect(ZOMBIES[id], id).toBeDefined();
  });

  it('11 种行为全部被用到', () => {
    const used = new Set(ZOMBIE_ORDER.map((id) => ZOMBIES[id].behavior));
    const all: ZombieBehavior[] = [
      'walk', 'armor', 'jump', 'rage', 'fast', 'summon', 'fly', 'dig', 'quizShield', 'iceTrail', 'boss',
    ];
    for (const b of all) expect(used.has(b), `缺少行为 ${b}`).toBe(true);
  });

  it('节奏够慢:5 岁孩子反应得过来', () => {
    for (const id of ZOMBIE_ORDER) {
      const d = ZOMBIES[id];
      expect(d.speed, id).toBeGreaterThan(0);
      expect(d.speed, id).toBeLessThanOrEqual(0.7);
      expect(d.hp, id).toBeGreaterThan(0);
      expect(d.bite, id).toBeGreaterThan(0);
    }
    // 走完 9 格至少 13 秒
    expect(9 / ZOMBIES.basic.speed).toBeGreaterThan(13);
  });

  it('第一波不会出重甲和 Boss', () => {
    for (const id of ZOMBIE_ORDER) {
      const d = ZOMBIES[id];
      if (d.behavior === 'boss' || d.armor >= 400) expect(d.minWave, id).toBeGreaterThan(1);
    }
  });

  it('zombieById 对未知 id 有兜底,不抛异常', () => {
    expect(() => zombieById('不存在')).not.toThrow();
    expect(zombieById('不存在').hp).toBeGreaterThan(0);
  });
});

describe('关卡配置', () => {
  it('种子栏不超过 8 张,且引用的植物都存在', () => {
    for (const lv of LEVELS) {
      expect(lv.plants.length, lv.id).toBeLessThanOrEqual(8);
      for (const p of lv.plants) expect(PLANTS[p as PlantId], `${lv.id} 引用了不存在的植物 ${p}`).toBeDefined();
    }
  });

  it('每关引用的僵尸都存在,波次时间递增、数量不减', () => {
    for (const lv of LEVELS) {
      let prev = 0;
      for (const w of lv.waves) {
        expect(w.atMs, lv.id).toBeGreaterThan(prev);
        prev = w.atMs;
        expect(w.count, lv.id).toBeGreaterThan(0);
        for (const t of w.types) expect(ZOMBIES[t], `${lv.id} 引用了不存在的僵尸 ${t}`).toBeDefined();
      }
    }
  });

  it('第一关只有轻量僵尸,难度逐关上升', () => {
    const first = LEVELS[0];
    for (const w of first.waves) {
      for (const t of w.types) {
        expect(ZOMBIES[t].behavior, `第一关不该出 ${t}`).not.toBe('boss');
        expect(ZOMBIES[t].armor, `第一关不该出重甲 ${t}`).toBeLessThan(400);
      }
    }
    const totalOf = (i: number) => LEVELS[i].waves.reduce((a, w) => a + w.count, 0);
    expect(totalOf(LEVELS.length - 1)).toBeGreaterThan(totalOf(0));
  });

  it('5 大章节共 100 关（每章 20 关），难度温和递增且每关含保底产能植物', () => {
    expect(LEVELS.length).toBe(100);
    expect(new Set(LEVELS.map((l) => l.id)).size).toBe(100);
    const expectedIdx = Array.from({ length: 20 }, (_, i) => i + 1);
    for (let ch = 1; ch <= 5; ch++) {
      const chLevels = LEVELS.filter((l) => l.chapter === ch);
      expect(chLevels.length, `第 ${ch} 章关卡数`).toBe(20);
      expect(chLevels.map((l) => l.index)).toEqual(expectedIdx);
    }
    for (const lv of LEVELS) {
      expect(lv.skills.length, lv.id).toBeGreaterThan(0);
      for (const sk of lv.skills) {
        expect(SKILL_MAP[sk]?.implemented, `${lv.id} 包含未实现知识点 ${sk}`).toBe(true);
      }
      expect(lv.waves[0].atMs, `${lv.id} 首波应留足答题准备时间`).toBeGreaterThanOrEqual(14000);
      const total = lv.waves.reduce((sum, w) => sum + w.count, 0);
      expect(total, `${lv.id} 僵尸总量需温和`).toBeLessThanOrEqual(18);
      const hasSun = lv.plants.some((p) => PLANTS[p as PlantId].trait === 'sun');
      expect(hasSun, `${lv.id} 没有产能植物`).toBe(true);
    }
  });

  it('拼音全部放到第 4–5 章，前 3 章不含拼音且 100 关覆盖全部已上线知识点', () => {
    const earlySkills = LEVELS.filter((l) => l.chapter <= 3).flatMap((l) => l.skills);
    expect(earlySkills.some((s) => s.startsWith('py.'))).toBe(false);

    const lateSkills = new Set(LEVELS.filter((l) => l.chapter >= 4).flatMap((l) => l.skills));
    const pinyinSkills = IMPLEMENTED_SKILLS.filter((s) => s.startsWith('py.'));
    for (const py of pinyinSkills) {
      expect(lateSkills.has(py), `第 4–5 章缺少拼音知识点 ${py}`).toBe(true);
    }

    const allCovered = new Set(LEVELS.flatMap((l) => l.skills));
    for (const sk of IMPLEMENTED_SKILLS) {
      expect(allCovered.has(sk), `100 关未覆盖知识点 ${sk}`).toBe(true);
    }
  });

  it('答题时战场完全静止，题库原子 100% 完整且图形题无需认字', () => {
    expect(QUIZ_TIME_SCALE).toBe(0);
    const bank = getCachedStaticBank();
    for (const it of bank) {
      for (const a of it.stem.atoms ?? []) {
        const ok = atomText(a) !== null || battleAtomText(a) !== null;
        expect(ok, `${it.id} 缺少题干语音原子 ${a}`).toBe(true);
      }
      if (it.skill === 'math.shape' && it.kind === 'choice') {
        expect(it.options.every((o) => Boolean(o.shape)), `${it.id} 图形题选项必须直接画图形`).toBe(true);
      }
    }
  });
});