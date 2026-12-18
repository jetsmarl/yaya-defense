import type { Item, Level, Option, SkillId, Visual, Voice } from '../core/types';
import type { BattleSnapshot } from '../core/battle-types';
import { Rng } from '../core/rng';
import { plantKey, zombieKey } from '../art/spec';
import {
  plantName, zombieName, plantCost, plantAttacks, plantAtom, zombieAtom, battleSentence,
} from './atoms-battle';

/**
 * 战场上下文出题:题目长在孩子刚做完的操作上。
 *
 * 「僵尸吃掉了几个」「植物打了多少个僵尸」——关键设计:
 * 题目必须在「点开书」的瞬间用实时快照生成,而不是开局预生成,
 * 否则预生成的数字和展示时的战场对不上。
 *
 * 所有用到的战况数字都要过 sanity 门:为 0 或不合理时降级成别的问法,
 * 绝不出「0 只僵尸里有几只」或负数答案。
 */

export interface BattleTemplate {
  skill: SkillId;
  levels: Level[];
  /** 返回 null 表示当前快照下这道题不成立,换下一道 */
  gen: (rng: Rng, lv: Level, snap: BattleSnapshot) => Omit<Item, 'id' | 'skill' | 'level'> | null;
}

const nOpt = (v: number): Option => ({ id: `n${v}`, text: String(v), voice: { atoms: [`n_${v}`], text: String(v) } });

function numericOptions(rng: Rng, answer: number, count: number, spread = 2): Option[] {
  const set = new Set<number>([answer]);
  let guard = 0;
  while (set.size < count && guard++ < 80) {
    const v = answer + rng.int(1, spread) * (rng.bool() ? 1 : -1);
    if (v >= 0) set.add(v);
  }
  let extra = answer + 1;
  while (set.size < count) set.add(extra++);
  return rng.shuffle([...set]).map(nOpt);
}

const say = (atoms: string[], text: string): Voice => ({ atoms, text });
const optCount = (lv: Level) => (lv === 1 ? 2 : lv === 2 ? 3 : 4);
const capFor = (lv: Level) => (lv <= 2 ? 10 : lv <= 4 ? 20 : lv === 5 ? 50 : 100);

/** 把快照里的计数压进难度区间;压不动返回 null */
function fit(v: number, lv: Level): number | null {
  const cap = capFor(lv);
  if (v <= 0) return null;
  return v <= cap ? v : null;
}

/** 快照计数 → battle 视觉(排排摆可点数,不截断任何种类保证与数量严格一致) */
function battleVisual(
  snap: BattleSnapshot,
  side: 'plants' | 'zombies' | 'both',
  mode: 'count' | 'compare' = 'count',
  formula?: string,
): Visual {
  const allEntries = (m: Record<string, number>) =>
    Object.entries(m).filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1])
      .map(([id, c]) => ({ id, n: c }));
  return {
    kind: 'battle',
    mode,
    plants: side === 'zombies' ? [] : allEntries(snap.plantsByType),
    zombies: side === 'plants' ? [] : allEntries(snap.zombiesByType),
    formula,
  };
}

const TEMPLATE_LIST: BattleTemplate[] = [
  // ══════════ 数一数(实时战况) ══════════
  {
    skill: 'math.count',
    levels: [1, 2, 3, 4, 5, 6],
    gen: (rng, lv, snap) => {
      const zN = fit(snap.zombiesAlive, lv);
      const pN = fit(snap.plantsAlive, lv);
      const useZombie = zN !== null && zN <= 16;
      const usePlant = !useZombie && pN !== null && pN <= 16;
      if (!useZombie && !usePlant) return null;
      const n = (useZombie ? zN : pN)!;
      const sideTotal = Object.values(useZombie ? snap.zombiesByType : snap.plantsByType)
        .filter((c) => c > 0)
        .reduce((s, c) => s + c, 0);
      if (sideTotal !== n) return null;
      return {
        kind: 'choice',
        stem: say([useZombie ? 'b_count_zombies' : 'b_count_plants'], useZombie ? '数一数,草坪上有几只僵尸?' : '数一数,草坪上种了几棵植物?'),
        visual: battleVisual(snap, useZombie ? 'zombies' : 'plants', 'count'),
        options: numericOptions(rng, n, optCount(lv), 2),
        answer: `n${n}`,
        hint: say(['hint_count_slow'], '用手指一只一只点着数,点过的会标数字'),
        explain: say(['answer_total_is', `n_${n}`, useZombie ? 'b_zhi_zombie' : 'b_ke_plant'],
          `一共是 ${n} ${useZombie ? '只' : '棵'}`),
        distractorTags: ['漏数', '重数'],
      };
    },
  },
  {
    skill: 'math.count',
    levels: [3, 4, 5, 6],
    gen: (rng, lv, snap) => {
      const zm = Object.entries(snap.zombiesByType).filter(([, c]) => c > 0);
      const pm = Object.entries(snap.plantsByType).filter(([, c]) => c > 0);
      const useZombie = snap.zombiesAlive > 0 && snap.zombiesAlive <= 16 && zm.length > 0;
      const usePlant = !useZombie && snap.plantsAlive > 0 && snap.plantsAlive <= 16 && pm.length > 0;
      if (!useZombie && !usePlant) return null;
      const valid = (useZombie ? zm : pm).filter(([, c]) => fit(c, lv) !== null);
      if (!valid.length) return null;
      const [id, n] = rng.pick(valid);
      return {
        kind: 'choice',
        stem: say(['b_count_type_pre', useZombie ? zombieAtom(id) : plantAtom(id), useZombie ? 'b_count_type_zombie_suf' : 'b_count_type_plant_suf'],
          `数一数,${useZombie ? zombieName(id) : plantName(id)}有几${useZombie ? '只' : '棵'}?`),
        visual: battleVisual(snap, useZombie ? 'zombies' : 'plants'),
        options: numericOptions(rng, n, optCount(lv), 2),
        answer: `n${n}`,
        hint: say(['hint_count_slow'], '只数这一种,别的不要数进去'),
        explain: say([useZombie ? zombieAtom(id) : plantAtom(id), 'answer_total_is', `n_${n}`],
          `${useZombie ? zombieName(id) : plantName(id)}一共 ${n}${useZombie ? '只' : '棵'}`),
        distractorTags: ['分类计数混淆'],
      };
    },
  },

  // ══════════ 加法:植物打僵尸 ══════════
  {
    skill: 'math.add',
    levels: [1, 2, 3, 4, 5, 6],
    gen: (rng, lv, snap) => {
      const attacker = Object.entries(snap.killedByPlant).filter(([id, c]) => c > 0 && plantAttacks(id))
        .sort((a, b) => b[1] - a[1])[0];
      let a: number, b: number;
      const cap = lv <= 4 ? Math.min(16, capFor(lv)) : capFor(lv);
      if (attacker && attacker[1] >= 1 && attacker[1] < cap) {
        a = attacker[1];
        const rest = snap.zombiesKilled - a;
        b = rest >= 1 && a + rest <= cap ? rest : rng.int(1, Math.max(1, Math.min(5, cap - a)));
      } else {
        a = rng.int(1, lv <= 2 ? 3 : 6);
        b = rng.int(1, Math.max(1, Math.min(lv <= 2 ? 3 : 6, cap - a)));
      }
      if (a + b > cap) return null;
      const pid = attacker?.[0] ?? snap.heroPlant;
      return {
        kind: 'choice',
        stem: say([plantAtom(pid), 'b_kill_first', `n_${a}`, 'b_kill_then', `n_${b}`, 'b_kill_sum_q'],
          `${plantName(pid)}先打倒了 ${a} 个僵尸,又打倒了 ${b} 个,一共打倒几个?`),
        visual: {
          kind: 'battle',
          mode: 'add',
          plants: [{ id: pid, n: 1 }],
          zombies: [],
          groups: [
            { art: zombieKey(snap.heroZombie), n: a },
            { art: zombieKey(snap.heroZombie), n: b },
          ],
          formula: `${a} + ${b} = ?`,
        },
        options: numericOptions(rng, a + b, optCount(lv), lv >= 4 ? 3 : 2),
        answer: `n${a + b}`,
        hint: lv >= 5
          ? say(['hint_make_ten'], '先凑成十,再算剩下的')
          : say(['hint_count_on'], `从 ${a} 接着往下数 ${b} 个`),
        explain: say(['calc_lets', `n_${a}`, 'op_plus', `n_${b}`, 'op_eq', `n_${a + b}`],
          `${a} 加 ${b} 等于 ${a + b},${plantName(pid)}真厉害`),
        distractorTags: lv >= 4 ? ['忘记进位'] : ['点数出错'],
      };
    },
  },

  // ══════════ 减法:僵尸吃植物 / 打僵尸还剩 ══════════
  {
    skill: 'math.sub',
    levels: [1, 2, 3, 4, 5, 6],
    gen: (rng, lv, snap) => {
      const cap = lv <= 4 ? Math.min(16, capFor(lv)) : capFor(lv);
      // 情境 A:僵尸吃掉了植物
      if (snap.plantsEaten >= 1 && snap.plantsAlive >= 0) {
        const had = snap.plantsEaten + snap.plantsAlive;
        if (had <= cap) {
          return {
            kind: 'choice',
            stem: say(['b_sub_had', `n_${had}`, 'b_sub_eaten', `n_${snap.plantsEaten}`, 'b_sub_left_q'],
              `原来有 ${had} 棵植物,僵尸吃掉了 ${snap.plantsEaten} 棵,还剩几棵?`),
            visual: {
              kind: 'battle',
              mode: 'sub',
              plants: [],
              zombies: [],
              groups: [{ art: plantKey(snap.heroPlant), n: had }],
              removed: snap.plantsEaten,
              formula: `${had} - ${snap.plantsEaten} = ?`,
            },
            options: numericOptions(rng, snap.plantsAlive, optCount(lv), 2),
            answer: `n${snap.plantsAlive}`,
            hint: say(['hint_count_back'], `从 ${had} 往回数 ${snap.plantsEaten} 个`),
            explain: say(['calc_lets', `n_${had}`, 'op_minus', `n_${snap.plantsEaten}`, 'op_eq', `n_${snap.plantsAlive}`],
              `${had} 减 ${snap.plantsEaten} 等于 ${snap.plantsAlive},别灰心,再种上`),
            distractorTags: ['把被吃掉的算成存活'],
          };
        }
      }
      // 情境 B:打僵尸还剩几只
      const had = snap.zombiesKilled + snap.zombiesAlive;
      if (snap.zombiesKilled >= 1 && had <= cap && snap.zombiesAlive >= 0) {
        return {
          kind: 'choice',
          stem: say(['b_sub_z_had', `n_${had}`, 'b_sub_z_killed', `n_${snap.zombiesKilled}`, 'b_sub_z_left_q'],
            `草坪上原来有 ${had} 只僵尸,你打倒了 ${snap.zombiesKilled} 只,还剩几只?`),
          visual: {
            kind: 'battle',
            mode: 'sub',
            plants: [],
            zombies: [],
            groups: [{ art: zombieKey(snap.heroZombie), n: had }],
            removed: snap.zombiesKilled,
            formula: `${had} - ${snap.zombiesKilled} = ?`,
          },
          options: numericOptions(rng, snap.zombiesAlive, optCount(lv), 2),
          answer: `n${snap.zombiesAlive}`,
          hint: say(['hint_count_back'], `从 ${had} 往回数 ${snap.zombiesKilled} 个`),
          explain: say(['calc_lets', `n_${had}`, 'op_minus', `n_${snap.zombiesKilled}`, 'op_eq', `n_${snap.zombiesAlive}`],
            `${had} 减 ${snap.zombiesKilled} 等于 ${snap.zombiesAlive}`),
          distractorTags: ['忘记退位'],
        };
      }
      // 情境 C:战况数字不合难度,合成一道战场减法
      const a = rng.int(3, Math.min(cap, 9));
      const b = rng.int(1, a - 1);
      return {
        kind: 'choice',
        stem: say(['b_sub_z_had', `n_${a}`, 'b_sub_z_killed', `n_${b}`, 'b_sub_z_left_q'],
          `草坪上原来有 ${a} 只僵尸,你打倒了 ${b} 只,还剩几只?`),
        visual: {
          kind: 'battle',
          mode: 'sub',
          plants: [],
          zombies: [],
          groups: [{ art: zombieKey(snap.heroZombie), n: a }],
          removed: b,
          formula: `${a} - ${b} = ?`,
        },
        options: numericOptions(rng, a - b, optCount(lv), 2),
        answer: `n${a - b}`,
        hint: say(['hint_count_back'], `从 ${a} 往回数 ${b} 个`),
        explain: say(['calc_lets', `n_${a}`, 'op_minus', `n_${b}`, 'op_eq', `n_${a - b}`],
          `${a} 减 ${b} 等于 ${a - b}`),
        distractorTags: ['倒数出错'],
      };
    },
  },

  // ══════════ 比较:植物 vs 僵尸 ══════════
  {
    skill: 'math.compare',
    levels: [1, 2, 3, 4, 5, 6],
    gen: (rng, lv, snap) => {
      const p = snap.plantsAlive, z = snap.zombiesAlive;
      const cap = Math.min(12, capFor(lv));
      if (p >= 1 && z >= 1 && p !== z && p <= cap && z <= cap) {
        const biggerZombie = z > p;
        return {
          kind: 'choice',
          stem: say(['b_cmp_plant_zombie'], '植物和僵尸,哪一边多?'),
          visual: battleVisual(snap, 'both', 'compare'),
          options: [
            { id: 'plant', text: '植物多', art: plantKey(snap.heroPlant), voice: say(['b_plant', 'b_more_word'], '植物多') },
            { id: 'zombie', text: '僵尸多', art: zombieKey(snap.heroZombie), voice: say(['b_zombie', 'b_more_word'], '僵尸多') },
          ],
          answer: biggerZombie ? 'zombie' : 'plant',
          hint: say(['hint_count_both'], '两边都数一数,再比一比'),
          explain: say([biggerZombie ? 'b_zombie' : 'b_plant', 'compare_more_than', `n_${Math.min(p, z)}`, 'more_suffix'],
            `${biggerZombie ? '僵尸' : '植物'}比 ${Math.min(p, z)} 多`),
          distractorTags: ['只比个头不比数量'],
        };
      }
      // 按类型比:展示哪两种植物就只让孩子在这两种里选
      const pm = Object.entries(snap.plantsByType).filter(([, c]) => c > 0);
      if (pm.length >= 2) {
        const sorted = pm.sort((a, b) => b[1] - a[1]);
        const [topId, topN] = sorted[0];
        const [secondId, secondN] = sorted[1];
        if (secondN !== topN && topN <= cap && secondN <= cap) {
          return {
            kind: 'choice',
            stem: say(['b_cmp_which_plant_more'], '哪种植物种得多?'),
            visual: {
              kind: 'battle',
              mode: 'compare',
              plants: sorted.slice(0, 2).map(([id, c]) => ({ id, n: c })),
              zombies: [],
              groups: sorted.slice(0, 2).map(([id, c]) => ({ art: plantKey(id), n: c })),
            },
            options: rng.shuffle([topId, secondId]).map((id) => ({
              id: `p_${id}`, text: plantName(id), art: plantKey(id), voice: say([plantAtom(id)], plantName(id)),
            })),
            answer: `p_${topId}`,
            hint: say(['hint_count_both'], '一种一种数,比比谁的数字大'),
            explain: say([plantAtom(topId), 'b_is_bigger_word'], `${plantName(topId)}种得最多`),
            distractorTags: ['扫视不彻底'],
          };
        }
      }
      return null;
    },
  },

  // ══════════ 阳光凑整(分解组成) ══════════
  {
    skill: 'math.compose',
    levels: [1, 2, 3, 4, 5, 6],
    gen: (rng, lv, _snap) => {
      const total = lv === 1 ? 5 : lv <= 3 ? 10 : lv === 4 ? 15 : 20;
      const known = rng.int(1, total - 1);
      const missing = total - known;
      return {
        kind: 'drag',
        stem: say(['q_drag_to_box', `n_${total}`, 'op_eq', `n_${known}`, 'op_plus', 'q_missing'],
          `把对的数字拖进方框:${total} = ${known} + □`),
        visual: { kind: 'slots', labels: ['□'] },
        options: numericOptions(rng, missing, lv === 1 ? 2 : 4, 3),
        answer: [`n${missing}`],
        hint: say(['hint_compose'], `${known} 再添几个就是 ${total}?`),
        explain: say([`n_${total}`, 'can_split_into', `n_${known}`, 'and', `n_${missing}`],
          `${total} 可以分成 ${known} 和 ${missing}`),
        distractorTags: ['分成不熟'],
      };
    },
  },
  {
    skill: 'math.compose',
    levels: [3, 4, 5, 6],
    gen: (rng, lv, snap) => {
      // 阳光够不够:用真实造价
      const pid = rng.pick(Object.keys(snap.plantsByType).length
        ? Object.keys(snap.plantsByType)
        : ['peasprout']);
      const cost = plantCost(pid);
      if (cost <= 0 || cost > capFor(lv) * 2) return null;
      const have = Math.floor(Math.min(snap.sunBank, cost - 5) / 5) * 5;
      if (have < 0 || have >= cost) return null;
      const missing = cost - have;
      return {
        kind: 'choice',
        stem: say(['b_word_sun_have', `n_${have}`, 'b_word_sun_plant_cost', plantAtom(pid), 'b_word_sun_need', `n_${cost}`, 'b_word_sun_gap_q'],
          `你有 ${have} 个阳光,种一株${plantName(pid)}要 ${cost} 个,还要几个阳光才够?`),
        visual: {
          kind: 'battle',
          mode: 'cost',
          plants: [{ id: pid, n: 1 }],
          zombies: [],
          formula: `已有 ${have} ☀  →  需要 ${cost} ☀`,
        },
        options: numericOptions(rng, missing, optCount(lv), 2),
        answer: `n${missing}`,
        hint: say(['hint_compose'], `${have} 再添几个就是 ${cost}?`),
        explain: say(['calc_lets', `n_${cost}`, 'op_minus', `n_${have}`, 'op_eq', `n_${missing}`],
          `${cost} 减 ${have} 等于 ${missing},答题就能赚到`),
        distractorTags: ['用加法算差值'],
      };
    },
  },

  // ══════════ 应用题 ══════════
  {
    skill: 'math.word',
    levels: [1, 2, 3, 4, 5, 6],
    gen: (rng, lv, snap) => {
      const cap = capFor(lv);
      // 空格子:草坪 45 格,还剩几个空位
      const total = snap.rows * snap.cols;
      if (snap.plantsAlive >= 1 && total - snap.plantsAlive >= 1 && total <= cap * 2) {
        const empty = total - snap.plantsAlive;
        return {
          kind: 'choice',
          stem: say(['b_lawn', 'answer_total_is', `n_${total}`, 'b_word_planted', `n_${snap.plantsAlive}`, 'b_word_empty_q'],
            `草坪一共有 ${total} 个格子,已经种了 ${snap.plantsAlive} 棵植物,还有几个空格子?`),
          visual: {
            kind: 'battle',
            mode: 'cost',
            plants: [{ id: snap.heroPlant, n: 1 }],
            zombies: [],
            formula: `${total} 格  −  ${snap.plantsAlive} 棵 = ?`,
          },
          options: numericOptions(rng, empty, optCount(lv), 3),
          answer: `n${empty}`,
          hint: say(['hint_count_back'], `从 ${total} 往回数 ${snap.plantsAlive} 个`),
          explain: say(['calc_lets', `n_${total}`, 'op_minus', `n_${snap.plantsAlive}`, 'op_eq', `n_${empty}`],
            `${total} 减 ${snap.plantsAlive} 等于 ${empty} 个空位`),
          distractorTags: ['理解错总数'],
        };
      }
      // 又走来几只:一共几只
      const a = rng.int(1, Math.max(1, Math.min(cap - 2, 6)));
      const b = rng.int(1, Math.max(1, Math.min(cap - a, 5)));
      return {
        kind: 'choice',
        stem: say(['b_word_zombie_had', `n_${a}`, 'b_word_zombie_come', `n_${b}`, 'b_word_zombie_sum_q'],
          `草坪上有 ${a} 只僵尸,又走来了 ${b} 只,一共有几只?`),
        visual: {
          kind: 'battle',
          mode: 'add',
          plants: [],
          zombies: [],
          groups: [
            { art: zombieKey(snap.heroZombie), n: a },
            { art: zombieKey(snap.heroZombie), n: b },
          ],
          formula: `${a} + ${b} = ?`,
        },
        options: numericOptions(rng, a + b, optCount(lv), 2),
        answer: `n${a + b}`,
        hint: say(['hint_count_on'], `从 ${a} 接着往下数 ${b} 个`),
        explain: say(['calc_lets', `n_${a}`, 'op_plus', `n_${b}`, 'op_eq', `n_${a + b}`],
          `${a} 加 ${b} 等于 ${a + b} 只`),
        distractorTags: ['漏加'],
      };
    },
  },

  // ══════════ 行列坐标:和塔防网格同构 ══════════
  {
    skill: 'math.space',
    levels: [1, 2, 3, 4, 5, 6],
    gen: (rng, lv, snap) => {
      const row = rng.int(1, snap.rows);
      const col = rng.int(1, snap.cols);
      const askRow = lv <= 3 || rng.bool();
      const range = askRow ? snap.rows : snap.cols;
      const target = askRow ? row : col;
      const distractors = rng.sample(
        Array.from({ length: range }, (_, i) => i + 1).filter((v) => v !== target),
        Math.min(optCount(lv), range) - 1,
      );
      return {
        kind: 'choice',
        stem: say([plantAtom(snap.heroPlant), askRow ? 'b_space_ask_row' : 'b_space_ask_col'],
          `看一看草坪,${plantName(snap.heroPlant)}种在${askRow ? '第几行' : '第几列'}?`),
        visual: {
          kind: 'battle',
          mode: 'grid',
          plants: [{ id: snap.heroPlant, n: 1 }],
          zombies: [],
          gridPos: { rows: snap.rows, cols: snap.cols, row, col, art: plantKey(snap.heroPlant) },
        },
        options: rng.shuffle([target, ...distractors]).map(nOpt),
        answer: `n${target}`,
        hint: say(['hint_row_first'], '先从上往下数行,再从左往右数列'),
        explain: say([askRow ? 'b_row_no' : 'b_col_no', `n_${target}`, askRow ? 'b_row_word' : 'b_col_word'],
          `是第 ${target}${askRow ? '行' : '列'}`),
        distractorTags: ['行列颠倒'],
      };
    },
  },

  // ══════════ 记忆:先看战况,再凭记忆回答 ══════════
  {
    skill: 'think.memory',
    levels: [1, 2, 3, 4, 5, 6],
    gen: (rng, lv, snap) => {
      const zm = Object.entries(snap.zombiesByType).filter(([, c]) => c > 0);
      const pm = Object.entries(snap.plantsByType).filter(([, c]) => c > 0);
      const useZombie = snap.zombiesAlive > 0 && snap.zombiesAlive <= 16 && zm.length > 0;
      const usePlant = !useZombie && snap.plantsAlive > 0 && snap.plantsAlive <= 16 && pm.length > 0;
      if (!useZombie && !usePlant) return null;
      const valid = (useZombie ? zm : pm).filter(([, n]) => n >= 1 && n <= capFor(lv));
      if (!valid.length) return null;
      const [id, c] = rng.pick(valid);
      return {
        kind: 'choice',
        stem: say(['b_remember_what', useZombie ? zombieAtom(id) : plantAtom(id), 'b_how_many'],
          `记住刚才的画面!${useZombie ? zombieName(id) : plantName(id)}有几${useZombie ? '只' : '棵'}?`),
        reveal: { visual: battleVisual(snap, useZombie ? 'zombies' : 'plants'), ms: lv === 1 ? 4200 : lv <= 3 ? 3200 : 2400 },
        options: numericOptions(rng, c, optCount(lv), 2),
        answer: `n${c}`,
        hint: say(['hint_recall_picture'], '在脑子里把刚才的画面再看一遍'),
        explain: say([useZombie ? zombieAtom(id) : plantAtom(id), 'answer_total_is', `n_${c}`, useZombie ? 'b_zhi_zombie' : 'b_ke_plant'],
          `${useZombie ? zombieName(id) : plantName(id)}一共 ${c}${useZombie ? '只' : '棵'}`),
        distractorTags: ['工作记忆容量'],
      };
    },
  },
];

/** 生成一道战场题;当前快照下所有模板都不成立时返回 null(调用方回退到普通题库) */
export function makeBattleItem(
  rng: Rng,
  skills: SkillId[],
  getSnapshot: () => BattleSnapshot,
): Item | null {
  const snap = getSnapshot();
  const eligible = TEMPLATE_LIST.filter((t) => skills.includes(t.skill));
  for (const t of rng.shuffle(eligible)) {
    const lv = rng.pick(t.levels);
    const body = t.gen(rng, lv, snap);
    if (!body) continue;
    const answers = Array.isArray(body.answer) ? body.answer : [body.answer];
    if (!body.options.length || !answers.every((a) => body.options.some((o) => o.id === a))) continue;
    return {
      ...body,
      id: `bt-${t.skill}-L${lv}`,
      skill: t.skill,
      level: lv,
    };
  }
  return null;
}

/** 导出模板形状,供静态题库/测试使用 */
export function battleTemplates(getSnapshot: () => BattleSnapshot) {
  return TEMPLATE_LIST.map((t) => ({
    skill: t.skill,
    levels: t.levels,
    gen: (rng: Rng, lv: Level) => t.gen(rng, lv, getSnapshot()),
  }));
}

/** audit 用:确认战场原子都能读出来 */
export function auditBattleSentence(atoms: string[]): string {
  return battleSentence(atoms);
}