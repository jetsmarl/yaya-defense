import type { BattleOutcome, Item, QuizResult } from './types';

/**
 * 战斗 ↔ 答题 的唯一通信通道。
 * 战斗系统不知道题目存在,答题层不知道僵尸存在 —— 两边都能独立测试。
 */
export interface Events {
  'quiz:open': { item: Item };
  'quiz:resolved': QuizResult;
  'sun:changed': { total: number; delta: number };
  'combo:changed': { combo: number };
  'burst:knowledge': { combo: number };
  'wave:cleared': { wave: number };
  'battle:end': BattleOutcome;
  'playtime:tick': { todayMs: number };
}

type Handler<K extends keyof Events> = (payload: Events[K]) => void;

export class Bus {
  private map = new Map<keyof Events, Set<(p: never) => void>>();

  on<K extends keyof Events>(key: K, fn: Handler<K>): () => void {
    let set = this.map.get(key);
    if (!set) {
      set = new Set();
      this.map.set(key, set);
    }
    set.add(fn as (p: never) => void);
    return () => set!.delete(fn as (p: never) => void);
  }

  emit<K extends keyof Events>(key: K, payload: Events[K]): void {
    const set = this.map.get(key);
    if (!set) return;
    for (const fn of [...set]) (fn as Handler<K>)(payload);
  }

  clear(): void {
    this.map.clear();
  }
}

export const bus = new Bus();