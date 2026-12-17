/**
 * 阳光经济:阳光 = 知识。
 * 答对题是最高效的产出方式,但阳光豆保底产出 —— 保证不答题也能玩,永不卡死。
 */

export const SUN_START = 150;
export const SUN_CAP = 9999;

/** 答对基础阳光 */
export const SUN_BASE = 25;
/** 提示后答对 / 讲解后答对 */
export const SUN_SECOND_TRY = 15;
export const SUN_AFTER_EXPLAIN = 8;

/** 连击倍率:第 2/3/4/5+ 连对 */
export function comboMultiplier(combo: number): number {
  if (combo >= 5) return 2.5;
  if (combo === 4) return 2.0;
  if (combo === 3) return 1.5;
  if (combo === 2) return 1.2;
  return 1;
}

/** 连对 5 题触发知识爆发,送一张稀有植物卡 */
export const BURST_COMBO = 5;

export interface EconomyState {
  sun: number;
  combo: number;
  bestCombo: number;
  answered: number;
  correct: number;
  /** 本关知识配额,答满后收益递减,防止只答题不布阵 */
  quotaLeft: number;
}

export const QUOTA_PER_LEVEL = 12;

export function newEconomy(): EconomyState {
  return {
    sun: SUN_START,
    combo: 0,
    bestCombo: 0,
    answered: 0,
    correct: 0,
    quotaLeft: QUOTA_PER_LEVEL,
  };
}

export interface SunAward {
  sun: number;
  combo: number;
  burst: boolean;
}

/** 结算一次作答,返回应发阳光。attempt 语义同 adaptive.update */
export function award(st: EconomyState, attempt: 0 | 1 | 2 | 3): SunAward {
  st.answered++;
  if (attempt > 0) st.correct++;

  if (attempt === 0) {
    st.combo = 0;
    return { sun: 0, combo: 0, burst: false };
  }

  st.combo++;
  st.bestCombo = Math.max(st.bestCombo, st.combo);

  const base =
    attempt === 1 ? SUN_BASE : attempt === 2 ? SUN_SECOND_TRY : SUN_AFTER_EXPLAIN;
  const fatigue = st.quotaLeft > 0 ? 1 : 0.4; // 配额用尽后进入复习模式
  if (st.quotaLeft > 0) st.quotaLeft--;

  const sun = Math.round(base * comboMultiplier(st.combo) * fatigue);
  st.sun = Math.min(SUN_CAP, st.sun + sun);

  return { sun, combo: st.combo, burst: st.combo > 0 && st.combo % BURST_COMBO === 0 };
}

export function addPassiveSun(st: EconomyState, amount: number): number {
  const before = st.sun;
  st.sun = Math.min(SUN_CAP, st.sun + amount);
  return st.sun - before;
}

export function spend(st: EconomyState, cost: number): boolean {
  if (st.sun < cost) return false;
  st.sun -= cost;
  return true;
}

/**
 * 星级:⭐守住 ⭐⭐答题≥6 ⭐⭐⭐正确率≥80%
 * 解锁下一关只需 1 星 —— 孩子永远不会因为"学不会"被锁关。
 */
export function starsFor(defended: boolean, answered: number, correct: number): 0 | 1 | 2 | 3 {
  if (!defended) return 0;
  let s = 1;
  if (answered >= 6) s++;
  if (answered >= 6 && correct / answered >= 0.8) s++;
  return s as 0 | 1 | 2 | 3;
}