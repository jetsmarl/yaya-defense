import type { Item, Level, SkillId, SkillState } from './types';
import { Rng } from './rng';

/**
 * 每个知识点独立的能力评估(Elo 变体)。
 * 核心目标:让孩子始终处在 ~80% 正确率 —— 5 岁孩子的最佳挫败阈值。
 * 降级必须是静默的:孩子感受到的永远是"我答对了大部分题"。
 */

export const TARGET_P = 0.8;
const SCALE = 0.9;
const K_UP = 0.35;
const K_DOWN = 0.45;

/**
 * 触底保护:即使孩子一路答错、掉到 L1,预测正确率仍不低于 FLOOR_P。
 * 若把 θ 下限放到 -3,L1 也会变成 20% 正确率 —— 那正好制造了我们要避免的挫败螺旋。
 * 下限直接由这个保证反解出来,改 SCALE 或难度间距时它会自动跟着走。
 */
export const FLOOR_P = 0.65;
export const THETA_MIN = itemDifficulty(1) + SCALE * Math.log(FLOOR_P / (1 - FLOOR_P));
/** 上限略高于 L6 的 80% 位置,给一年级预备内容留余量 */
export const THETA_MAX = 3.2;

/** 答对概率达到 TARGET_P 所需的 θ 偏移 */
const TARGET_OFFSET = SCALE * Math.log(TARGET_P / (1 - TARGET_P));

export function newSkillState(level: Level = 2): SkillState {
  return {
    theta: levelToTheta(level),
    mastery: 0,
    level,
    seen: 0,
    correct: 0,
    streak: 0,
    wrongStreak: 0,
  };
}

/** 题目难度 b:6 个难度阶均匀铺在 θ 量程中央 */
export function itemDifficulty(level: Level): number {
  return (level - 3.5) * 0.7;
}

/** 处在该难度阶、且预期正确率恰好 80% 的能力值 */
export function levelToTheta(level: Level): number {
  return itemDifficulty(level) + TARGET_OFFSET;
}

/** 预测答对概率 */
export function expected(theta: number, level: Level): number {
  return 1 / (1 + Math.exp(-(theta - itemDifficulty(level)) / SCALE));
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** 一次作答后更新能力值与掌握度。attempt: 1 一次对 / 2 提示后对 / 3 讲解后对 / 0 错 */
export function update(st: SkillState, attempt: 0 | 1 | 2 | 3): SkillState {
  const credit = attempt === 1 ? 1 : attempt === 2 ? 0.6 : attempt === 3 ? 0.25 : 0;
  const p = expected(st.theta, st.level);
  const k = credit >= p ? K_UP : K_DOWN;
  const theta = clamp(st.theta + k * (credit - p), THETA_MIN, THETA_MAX);

  const streak = credit >= 0.6 ? st.streak + 1 : 0;
  const wrongStreak = credit === 0 ? st.wrongStreak + 1 : 0;

  // 掌握度:指数滑动平均,一次对权重高,讲解后对权重低
  const mastery = clamp(st.mastery * 0.8 + credit * 0.2, 0, 1);

  let level = st.level;
  if (mastery >= 0.8 && st.correct + (credit > 0 ? 1 : 0) >= 6 && level < 6) {
    level = (level + 1) as Level;
  } else if (wrongStreak >= 3 && level > 1) {
    level = (level - 1) as Level;
  }

  return {
    theta,
    mastery: level !== st.level && level > st.level ? 0.5 : mastery,
    level,
    seen: st.seen + 1,
    correct: st.correct + (credit > 0 ? 1 : 0),
    streak,
    wrongStreak: level < st.level ? 0 : wrongStreak,
  };
}

/** 选最接近目标成功率的难度阶(带少量抖动,避免完全可预测) */
export function pickLevel(st: SkillState, rng: Rng): Level {
  let best: Level = st.level;
  let bestGap = Infinity;
  for (let l = 1 as number; l <= 6; l++) {
    const gap = Math.abs(expected(st.theta, l as Level) - TARGET_P);
    if (gap < bestGap - 1e-9) {
      bestGap = gap;
      best = l as Level;
    }
  }
  // 15% 概率给一道略简单的"巩固题",维持信心
  if (rng.bool(0.15) && best > 1) return (best - 1) as Level;
  return best;
}

export interface PickContext {
  skills: Record<SkillId, SkillState>;
  /** 本关允许的知识点 */
  pool: SkillId[];
  /** 最近出过的知识点,用于强制轮换防偏科 */
  recent: SkillId[];
  /** 到期需要复习的题 id */
  dueReview: string[];
  bank: Item[];
  rng: Rng;
  /** 本局 / 本次游玩已出过的题 id 与签名，防止短时间反复出重题 */
  excludeIds?: Set<string>;
  excludeSigs?: Set<string>;
}

/** 生成题目特征签名（相同题干+答案+主图视作同题去重） */
export function itemSignature(it: Pick<Item, 'skill' | 'kind' | 'answer' | 'stem' | 'visual'>): string {
  const ans = Array.isArray(it.answer) ? it.answer.join(',') : it.answer;
  const vis = it.visual?.kind === 'animals'
    ? it.visual.groups.map((g) => `${g.animal}:${g.n}`).join('+')
    : it.visual?.kind === 'battle'
      ? `${it.visual.mode ?? ''}:${it.visual.formula ?? ''}`
      : it.visual?.kind ?? '';
  return `${it.skill}|${it.kind}|${it.stem.text ?? ''}|${ans}|${vis}`;
}

/**
 * 选题:优先到期复习 → 轮换知识点 → 匹配难度（强力去重，不反复刷同一道题）。
 * 同一知识点连续 2 题后强制换域。
 */
export function pickItem(ctx: PickContext): Item | null {
  const { skills, pool, recent, dueReview, bank, rng, excludeIds, excludeSigs } = ctx;
  const isFresh = (it: Item) =>
    !excludeIds?.has(it.id) && !excludeSigs?.has(itemSignature(it));

  if (dueReview.length) {
    const freshDue = dueReview
      .map((id) => bank.find((i) => i.id === id))
      .filter((it): it is Item => Boolean(it && isFresh(it)));
    if (freshDue.length) return rng.pick(freshDue);
  }

  const lastTwo = recent.slice(-2);
  const blocked = lastTwo.length === 2 && lastTwo[0] === lastTwo[1] ? lastTwo[0] : null;
  const hasItems = new Set(bank.map((i) => i.skill));
  const stocked = pool.filter((s) => hasItems.has(s));
  if (!stocked.length) return null;
  const candidates = stocked.filter((s) => s !== blocked);
  const usable = candidates.length ? candidates : stocked;
  if (!usable.length) return null;

  // 越久没练、且还有新鲜未做题的知识点权重越高
  const weights = usable.map((s) => {
    const st = skills[s] ?? newSkillState();
    const sinceSeen = recent.lastIndexOf(s);
    const recency = sinceSeen === -1 ? 3 : Math.min(3, recent.length - sinceSeen);
    const hasFreshForSkill = bank.some((i) => i.skill === s && isFresh(i));
    return (1 + recency + (1 - st.mastery) * 2) * (hasFreshForSkill ? 1 : 0.25);
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = rng.next() * total;
  let skill = usable[0];
  for (let i = 0; i < usable.length; i++) {
    roll -= weights[i];
    if (roll <= 0) {
      skill = usable[i];
      break;
    }
  }

  const st = skills[skill] ?? newSkillState();
  const want = pickLevel(st, rng);
  const forSkill = bank.filter((i) => i.skill === skill);
  if (!forSkill.length) return null;

  // 优先挑同阶新题 → 邻阶新题 → 任意新题 → 再兜底全部题
  const freshItems = forSkill.filter(isFresh);
  const sourcePool = freshItems.length ? freshItems : forSkill;

  let closest: Item[] = [];
  let bestDist = Infinity;
  for (const it of sourcePool) {
    const d = Math.abs(it.level - want);
    if (d < bestDist) {
      bestDist = d;
      closest = [it];
    } else if (d === bestDist) closest.push(it);
  }
  return rng.pick(closest);
}

/**
 * 入学测评:每域二分探底,3 题定级。
 * 包装成"入学考试"小关,孩子不知道自己在被测评。
 */
export class Placement {
  private lo = 1;
  private hi = 6;
  private asked = 0;
  private current: Level = 3;

  nextLevel(): Level | null {
    if (this.asked >= 3) return null;
    return this.current;
  }

  answer(correct: boolean): void {
    this.asked++;
    if (correct) this.lo = this.current;
    else this.hi = Math.max(1, this.current - 1);
    this.current = Math.max(1, Math.min(6, Math.floor((this.lo + this.hi) / 2))) as Level;
  }

  result(): Level {
    return Math.max(1, Math.min(6, this.lo)) as Level;
  }
}