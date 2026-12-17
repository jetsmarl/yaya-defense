import type { SrsEntry } from './types';

/** 错题间隔重复:当天 → 1天 → 3天 → 7天 → 21天 */
const INTERVAL_DAYS = [0, 1, 3, 7, 21];
const DAY_MS = 86400000;

export function schedule(entry: SrsEntry | undefined, correct: boolean, now: number): SrsEntry {
  if (!entry) {
    return { box: 1, due: now + (correct ? DAY_MS : 0) };
  }
  const box = correct ? (Math.min(5, entry.box + 1) as SrsEntry['box']) : 1;
  return { box, due: now + INTERVAL_DAYS[box - 1] * DAY_MS };
}

export function dueIds(srs: Record<string, SrsEntry>, now: number, limit = 4): string[] {
  return Object.entries(srs)
    .filter(([, e]) => e.due <= now)
    .sort((a, b) => a[1].due - b[1].due)
    .slice(0, limit)
    .map(([id]) => id);
}

/** 毕业:box5 且已过期复习通过 → 移出错题本 */
export function graduated(entry: SrsEntry, correct: boolean): boolean {
  return entry.box === 5 && correct;
}