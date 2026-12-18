import type { SaveData, SkillId, SkillState } from './types';
import { newSkillState } from './adaptive';

export const SAVE_VERSION = 2;
export const DEFAULT_NICKNAME = '黄恩言';
const KEY = 'yaya-defense:save';

/** 极简存储适配:浏览器/WebView 用 localStorage,node 测试用内存 */
export interface Storage {
  get(k: string): string | null;
  set(k: string, v: string): void;
}

export class MemoryStorage implements Storage {
  private m = new Map<string, string>();
  get(k: string) {
    return this.m.get(k) ?? null;
  }
  set(k: string, v: string) {
    this.m.set(k, v);
  }
}

function defaultStorage(): Storage {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('__probe', '1');
      localStorage.removeItem('__probe');
      return {
        get: (k) => localStorage.getItem(k),
        set: (k, v) => localStorage.setItem(k, v),
      };
    }
  } catch {
    /* 隐私模式 / 配额满 → 退回内存,游戏仍可玩 */
  }
  return new MemoryStorage();
}

export function newSave(nickname = DEFAULT_NICKNAME): SaveData {
  return {
    version: SAVE_VERSION,
    child: { nickname, createdAt: Date.now() },
    skills: {},
    srs: {},
    progress: {
      stars: {},
      unlockedPlants: ['sunbean', 'peasprout'],
      skins: [],
      equippedSkin: null,
      tutorialDone: false,
      customDeck: [],
    },
    stats: { dailyPlayMs: {}, totalItems: 0, totalCorrect: 0 },
    settings: { eyeBreak: true, englishOn: false, traceOn: true, music: true, sfx: true },
  };
}

/**
 * 版本迁移:每次结构变更 +1。
 * 这是"覆盖安装不丢进度"的另一半保障(另一半是固定签名)。
 */
const migrations: Record<number, (s: Record<string, unknown>) => Record<string, unknown>> = {
  // 0 → 1:早期无版本存档补齐字段
  0: (s) => ({ ...newSave(), ...s, version: 1 }),
  // 1 → 2:新增小芽芽穿戴装扮、首关引导标记与自选阵容
  1: (s) => {
    const p = (s.progress && typeof s.progress === 'object' ? s.progress : {}) as Record<string, unknown>;
    return {
      ...s,
      progress: {
        stars: {},
        unlockedPlants: ['sunbean', 'peasprout'],
        skins: [],
        ...p,
        equippedSkin: typeof p.equippedSkin === 'string' ? p.equippedSkin : null,
        tutorialDone: Boolean(p.tutorialDone),
        customDeck: Array.isArray(p.customDeck) ? p.customDeck : [],
      },
      version: 2,
    };
  },
};

export function migrate(raw: unknown): SaveData {
  if (!raw || typeof raw !== 'object') return newSave();
  let s = raw as Record<string, unknown>;
  let v = typeof s.version === 'number' ? s.version : 0;
  while (v < SAVE_VERSION) {
    const fn = migrations[v];
    if (!fn) return newSave();
    s = fn(s);
    v = typeof s.version === 'number' ? s.version : v + 1;
  }
  // 防御性补齐:任何字段缺失都不该让游戏崩
  const base = newSave();
  const merged = {
    ...base,
    ...s,
    child: { ...base.child, ...(s.child as object) },
    progress: { ...base.progress, ...(s.progress as object) },
    stats: { ...base.stats, ...(s.stats as object) },
    settings: { ...base.settings, ...(s.settings as object) },
    skills: (s.skills as SaveData['skills']) ?? {},
    srs: (s.srs as SaveData['srs']) ?? {},
    version: SAVE_VERSION,
  } as SaveData;
  if (!merged.child.nickname || merged.child.nickname === '小芽芽') {
    merged.child.nickname = DEFAULT_NICKNAME;
  }
  return merged;
}

export class SaveStore {
  data: SaveData;
  private storage: Storage;
  private dirty = false;

  constructor(storage: Storage = defaultStorage()) {
    this.storage = storage;
    let parsed: unknown = null;
    try {
      const raw = storage.get(KEY);
      parsed = raw ? JSON.parse(raw) : null;
    } catch {
      parsed = null;
    }
    this.data = migrate(parsed);
  }

  skill(id: SkillId): SkillState {
    if (!this.data.skills[id]) this.data.skills[id] = newSkillState();
    return this.data.skills[id];
  }

  setSkill(id: SkillId, st: SkillState): void {
    this.data.skills[id] = st;
    this.dirty = true;
  }

  touch(): void {
    this.dirty = true;
  }

  flush(): void {
    if (!this.dirty) return;
    try {
      this.storage.set(KEY, JSON.stringify(this.data));
      this.dirty = false;
    } catch {
      /* 配额满:保持 dirty,下次再试 */
    }
  }

  /** 家长备份用 */
  export(): string {
    return JSON.stringify(this.data, null, 2);
  }

  import(json: string): boolean {
    try {
      this.data = migrate(JSON.parse(json));
      this.dirty = true;
      this.flush();
      return true;
    } catch {
      return false;
    }
  }
}

export function todayKey(now = Date.now()): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function playedTodayMs(save: SaveData, now = Date.now()): number {
  return save.stats.dailyPlayMs[todayKey(now)] ?? 0;
}

export function addPlayTime(save: SaveData, ms: number, now = Date.now()): number {
  const k = todayKey(now);
  save.stats.dailyPlayMs[k] = (save.stats.dailyPlayMs[k] ?? 0) + ms;
  return save.stats.dailyPlayMs[k];
}