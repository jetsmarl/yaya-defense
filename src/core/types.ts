/** 核心数据契约。本目录严禁 import Phaser —— 全部逻辑必须能在 node 里单测。 */

export type SkillId = string;
export type Level = 1 | 2 | 3 | 4 | 5 | 6;

export type ItemKind = 'choice' | 'drag' | 'link' | 'order' | 'trace' | 'memory';

export type ShapeKind = 'circle' | 'square' | 'rect' | 'triangle' | 'star' | 'diamond' | 'oval';

/** 视觉素材:全部程序化绘制的立体贴图,不依赖二进制美术资源 */
export type Visual =
  | { kind: 'dots'; groups: number[]; color?: string }
  | { kind: 'emojiGrid'; cells: string[]; cols: number }
  | { kind: 'emojiRow'; cells: string[] }
  | { kind: 'chars'; cells: string[] }
  | { kind: 'slots'; labels: string[] }
  /** 一群小动物,可点数(点一个标记一个序号,教一一对应) */
  | { kind: 'animals'; groups: { animal: string; n: number }[]; countable?: boolean; flyAway?: number }
  | { kind: 'animalRow'; animals: string[] }
  /** 战场实景:题目直接用草坪上的植物和僵尸(全部排排摆可点数,绝不用角标剧透答案) */
  | {
      kind: 'battle';
      plants: { id: string; n: number }[];
      zombies: { id: string; n: number }[];
      mode?: 'count' | 'add' | 'sub' | 'compare' | 'grid' | 'cost';
      groups?: { art: string; n: number }[];
      removed?: number;
      gridPos?: { rows: number; cols: number; row: number; col: number; art: string };
      formula?: string;
    }
  /** 大号汉字,可带拼音 */
  | { kind: 'hanzi'; chars: string[]; showPinyin?: boolean }
  /** 大号拼音音节 */
  | { kind: 'pinyin'; syllables: string[]; highlight?: 'initial' | 'final' | 'tone' }
  /** 彩色几何图形认知 */
  | { kind: 'shape'; shape: ShapeKind; color?: number }
  /** 卡通大表盘时钟 */
  | { kind: 'clock'; hour: number; minute: number }
  /** 找规律序列(最后或中间含 unknown) */
  | { kind: 'pattern'; cells: { animal?: string; shape?: ShapeKind; color?: number; text?: string; unknown?: boolean }[] }
  /** 连线配对题的左列卡片(右列放在 options,answer[i] 对应 left[i] 匹配的 option.id) */
  | { kind: 'link'; left: { id: string; text?: string; emoji?: string; animal?: string; shape?: ShapeKind; color?: number }[] };

export interface Voice {
  /** 语音原子序列,如 ['q_how_many'] —— 生产环境拼接预生成 mp3 */
  atoms?: string[];
  /** 开发期浏览器 speechSynthesis 回退用的整句 */
  text?: string;
}

export interface Option {
  id: string;
  voice?: Voice;
  text?: string;
  emoji?: string;
  /** 画出来的小动物贴图 id */
  animal?: string;
  /** 植物 / 僵尸贴图 id */
  art?: string;
  /** 程序化绘制的彩色几何图形 */
  shape?: ShapeKind;
  color?: number;
}

export interface Item {
  id: string;
  skill: SkillId;
  level: Level;
  kind: ItemKind;
  stem: Voice;
  visual?: Visual;
  options: Option[];
  /** choice: 单个 option.id;drag: 按 slot 顺序的 option.id 数组 */
  answer: string | string[];
  hint: Voice;
  explain: Voice;
  /** 干扰项对应的典型错误,用于家长面板诊断 */
  distractorTags?: string[];
  /** memory 题型的展示阶段 */
  reveal?: { visual: Visual; ms: number };
}

export interface SkillState {
  theta: number;
  mastery: number;
  level: Level;
  seen: number;
  correct: number;
  streak: number;
  wrongStreak: number;
}

export interface SrsEntry {
  box: 1 | 2 | 3 | 4 | 5;
  due: number;
}

export interface SaveData {
  version: number;
  child: { nickname: string; createdAt: number };
  skills: Record<SkillId, SkillState>;
  srs: Record<string, SrsEntry>;
  progress: {
    stars: Record<string, 0 | 1 | 2 | 3>;
    unlockedPlants: string[];
    skins: string[];
    equippedSkin: string | null;
    tutorialDone: boolean;
    customDeck: string[];
  };
  stats: { dailyPlayMs: Record<string, number>; totalItems: number; totalCorrect: number };
  settings: {
    /** 时长由平板自带的家长模式管,游戏内不再设上限 */
    eyeBreak: boolean;
    englishOn: boolean;
    traceOn: boolean;
    music: boolean;
    sfx: boolean;
  };
}

export interface QuizResult {
  item: Item;
  /** 第几次尝试答对:1 一次对,2 提示后对,3 讲解后对,0 未答对 */
  attempt: 0 | 1 | 2 | 3;
  correct: boolean;
  chosenDistractorTags: string[];
  elapsedMs: number;
}

export interface BattleOutcome {
  levelId: string;
  defended: boolean;
  itemsAnswered: number;
  itemsCorrect: number;
  stars: 0 | 1 | 2 | 3;
  shieldsLeft: number;
}