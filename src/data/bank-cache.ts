import type { Item } from '../core/types';
import { Rng } from '../core/rng';
import { buildBank } from './templates';
import { buildHanziBank } from './templates-hanzi';

let cachedBank: Item[] | null = null;

/**
 * 模块级静态题库缓存：避免每次进关重建 1500+ 道题带来的进关顿挫。
 * 战场实时题仍在点开书时用实时快照生成，不走此缓存。
 */
export function getCachedStaticBank(): Item[] {
  if (!cachedBank) {
    const rng = new Rng(20260901);
    cachedBank = [
      ...buildBank(rng, 10),
      ...buildHanziBank(rng, 12),
    ];
  }
  return cachedBank;
}

export function resetCachedStaticBank(): void {
  cachedBank = null;
}
