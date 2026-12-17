import type { SkillId } from '../core/types';
import type { PlantId } from './plants';

export interface WaveDef {
  /** 距关卡开始的 ms */
  atMs: number;
  count: number;
  /** 本波可出的僵尸种类,按权重随机 */
  types: string[];
}

export interface LevelDef {
  id: string;
  chapter: number;
  index: number;
  name: string;
  /** 本关投放的知识点 */
  skills: SkillId[];
  /** 种子栏最多 8 张卡 */
  plants: PlantId[];
  waves: WaveDef[];
  /** 拿到 2 星需要的答题数 */
  itemTarget: number;
  /** 夜间/屋顶/泳池场景色调 */
  theme?: 'day' | 'night' | 'roof' | 'pool';
}

interface LevelSeed {
  name: string;
  skills: SkillId[];
  plants: PlantId[];
  counts: [number, number, number];
  types: [string[], string[], string[]];
  itemTarget: number;
  theme: 'day' | 'night' | 'roof' | 'pool';
}

function buildChapter(
  chapter: number,
  prefix: string,
  atMs: [number, number, number],
  seeds: LevelSeed[],
): LevelDef[] {
  return seeds.map((s, idx) => ({
    id: `${prefix}-${idx + 1}`,
    chapter,
    index: idx + 1,
    name: s.name,
    skills: s.skills,
    plants: s.plants,
    waves: [
      { atMs: atMs[0], count: s.counts[0], types: s.types[0] },
      { atMs: atMs[1], count: s.counts[1], types: s.types[1] },
      { atMs: atMs[2], count: s.counts[2], types: s.types[2] },
    ],
    itemTarget: s.itemTarget,
    theme: s.theme,
  }));
}

/**
 * 5 大章共 100 关（每章 20 关）：
 * - 第 1–3 章（1–60 关）完全不含拼音，专注数感、加减、图形、规律、时钟、记忆与识字；
 * - 第 4–5 章（61–100 关）循序渐进学拼音并全科总复习；
 * - 节奏温和留足答题时间，让小朋友通过答题收阳光轻松守住草坪。
 */
export const LEVELS: LevelDef[] = [
  // ══════════ 第 1 章：阳光草坪 (20 关，启蒙数感与加减，无拼音) ══════════
  ...buildChapter(1, 'lawn', [18000, 68000, 122000], [
    {
      name: '第一片草坪', skills: ['math.count', 'math.compare', 'math.shape', 'han.pictograph'],
      plants: ['sunbean', 'peasprout', 'stonewall'],
      counts: [2, 3, 3], types: [['basic'], ['basic', 'cone'], ['basic', 'cone']], itemTarget: 5, theme: 'day',
    },
    {
      name: '数数小花朵', skills: ['math.count', 'math.shape'],
      plants: ['sunbean', 'peasprout', 'stonewall', 'popcorn'],
      counts: [2, 3, 3], types: [['basic'], ['basic', 'cone'], ['basic', 'cone']], itemTarget: 5, theme: 'day',
    },
    {
      name: '图形小花园', skills: ['math.shape', 'math.count', 'han.pictograph'],
      plants: ['sunbean', 'honeycup', 'peasprout', 'stonewall'],
      counts: [2, 3, 4], types: [['basic'], ['basic', 'cone'], ['basic', 'cone']], itemTarget: 5, theme: 'day',
    },
    {
      name: '蜜杯晒太阳', skills: ['math.count', 'math.compare', 'math.shape'],
      plants: ['sunbean', 'honeycup', 'peasprout', 'stonewall', 'popcorn'],
      counts: [2, 3, 4], types: [['basic', 'cone'], ['basic', 'cone'], ['basic', 'cone', 'pole']], itemTarget: 5, theme: 'day',
    },
    {
      name: '比比谁更多', skills: ['math.compare', 'math.order', 'math.count'],
      plants: ['sunbean', 'honeycup', 'peasprout', 'twinbean', 'stonewall'],
      counts: [2, 4, 4], types: [['basic', 'cone'], ['basic', 'cone'], ['cone', 'pole']], itemTarget: 5, theme: 'day',
    },
    {
      name: '数字排排坐', skills: ['math.order', 'math.compare'],
      plants: ['sunbean', 'honeycup', 'peasprout', 'twinbean', 'jellyblock'],
      counts: [3, 3, 4], types: [['basic', 'cone'], ['basic', 'cone', 'pole'], ['cone', 'pole']], itemTarget: 5, theme: 'day',
    },
    {
      name: '相邻好朋友', skills: ['math.order', 'math.count', 'math.shape'],
      plants: ['sunbean', 'peasprout', 'twinbean', 'jellyblock', 'popcorn'],
      counts: [3, 3, 4], types: [['basic', 'cone'], ['cone', 'newspaper'], ['cone', 'pole']], itemTarget: 5, theme: 'day',
    },
    {
      name: '象形小苗圃', skills: ['han.pictograph', 'math.count', 'math.compare'],
      plants: ['sunbean', 'honeycup', 'peasprout', 'twinbean', 'thornnut'],
      counts: [3, 4, 4], types: [['basic', 'cone'], ['cone', 'pole'], ['cone', 'newspaper']], itemTarget: 5, theme: 'day',
    },
    {
      name: '加法初体验', skills: ['math.add', 'math.count'],
      plants: ['sunbean', 'honeycup', 'peasprout', 'twinbean', 'stonewall'],
      counts: [3, 4, 4], types: [['basic', 'cone'], ['cone', 'pole'], ['cone', 'pole', 'newspaper']], itemTarget: 5, theme: 'day',
    },
    {
      name: '加法小花坛', skills: ['math.add', 'math.order', 'math.shape'],
      plants: ['sunbean', 'honeycup', 'peasprout', 'twinbean', 'stonewall', 'minebean'],
      counts: [3, 4, 4], types: [['basic', 'cone'], ['cone', 'newspaper'], ['cone', 'pole', 'bucket']], itemTarget: 5, theme: 'day',
    },
    {
      name: '减法小水洼', skills: ['math.sub', 'math.count'],
      plants: ['sunbean', 'peasprout', 'twinbean', 'puffshroom', 'thornnut'],
      counts: [3, 4, 4], types: [['basic', 'cone'], ['cone', 'pole'], ['cone', 'newspaper', 'bucket']], itemTarget: 5, theme: 'day',
    },
    {
      name: '减法捉迷藏', skills: ['math.sub', 'math.add', 'math.compare'],
      plants: ['sunbean', 'honeycup', 'peasprout', 'twinbean', 'jellyblock', 'popcorn'],
      counts: [3, 4, 4], types: [['basic', 'cone', 'newspaper'], ['cone', 'pole'], ['cone', 'bucket']], itemTarget: 5, theme: 'day',
    },
    {
      name: '加减好搭档', skills: ['math.add', 'math.sub', 'math.order'],
      plants: ['sunbean', 'honeycup', 'twinbean', 'puffshroom', 'stonewall', 'minebean'],
      counts: [3, 4, 4], types: [['basic', 'cone'], ['cone', 'newspaper', 'pole'], ['pole', 'bucket']], itemTarget: 5, theme: 'day',
    },
    {
      name: '分分小豆子', skills: ['math.compose', 'math.add'],
      plants: ['sunbean', 'honeycup', 'twinbean', 'tribud', 'stonewall'],
      counts: [3, 4, 4], types: [['basic', 'cone'], ['cone', 'pole'], ['cone', 'newspaper', 'bucket']], itemTarget: 6, theme: 'day',
    },
    {
      name: '分解小积木', skills: ['math.compose', 'math.sub', 'math.compare'],
      plants: ['sunbean', 'honeycup', 'twinbean', 'tribud', 'thornnut', 'healvine'],
      counts: [3, 4, 4], types: [['basic', 'cone', 'pole'], ['cone', 'newspaper'], ['pole', 'bucket']], itemTarget: 6, theme: 'day',
    },
    {
      name: '故事小草地', skills: ['math.word', 'math.add'],
      plants: ['sunbean', 'honeycup', 'twinbean', 'punchbean', 'stonewall', 'popcorn'],
      counts: [3, 4, 4], types: [['basic', 'cone'], ['cone', 'pole', 'newspaper'], ['bucket', 'newspaper']], itemTarget: 6, theme: 'day',
    },
    {
      name: '图画应用题', skills: ['math.word', 'math.sub', 'han.pictograph'],
      plants: ['sunbean', 'honeycup', 'twinbean', 'punchbean', 'thornnut', 'minebean'],
      counts: [3, 4, 4], types: [['cone', 'newspaper'], ['cone', 'pole', 'bucket'], ['bucket', 'pole']], itemTarget: 6, theme: 'day',
    },
    {
      name: '草坪小能手', skills: ['math.add', 'math.sub', 'math.compose', 'math.shape'],
      plants: ['sunbean', 'honeycup', 'twinbean', 'tribud', 'jellyblock', 'healvine'],
      counts: [3, 4, 5], types: [['basic', 'cone', 'pole'], ['cone', 'bucket'], ['bucket', 'pole', 'newspaper']], itemTarget: 6, theme: 'day',
    },
    {
      name: '阳光大丰收', skills: ['math.count', 'math.order', 'math.word', 'han.pictograph'],
      plants: ['sunbean', 'honeycup', 'twinbean', 'punchbean', 'thornnut', 'popcorn'],
      counts: [3, 4, 5], types: [['cone', 'pole'], ['cone', 'newspaper', 'bucket'], ['bucket', 'newspaper', 'pole']], itemTarget: 6, theme: 'day',
    },
    {
      name: '草坪毕业礼', skills: ['math.count', 'math.compare', 'math.add', 'math.sub', 'math.compose', 'math.word', 'math.shape', 'han.pictograph'],
      plants: ['sunbean', 'honeycup', 'twinbean', 'tribud', 'punchbean', 'thornnut', 'popcorn'],
      counts: [3, 4, 5], types: [['cone', 'pole'], ['cone', 'bucket', 'newspaper'], ['bucket', 'pole', 'newspaper']], itemTarget: 6, theme: 'day',
    },
  ]),

  // ══════════ 第 2 章：魔法花坛 (20 关，规律空间与思维，无拼音) ══════════
  ...buildChapter(2, 'garden', [17000, 66000, 118000], [
    {
      name: '规律小花径', skills: ['math.pattern', 'math.shape'],
      plants: ['sunbean', 'honeycup', 'peasprout', 'bouncebean', 'stonewall'],
      counts: [3, 4, 4], types: [['basic', 'cone'], ['cone', 'confuse'], ['cone', 'bucket', 'confuse']], itemTarget: 6, theme: 'day',
    },
    {
      name: '花瓣排排队', skills: ['math.pattern', 'math.order'],
      plants: ['sunbean', 'honeycup', 'twinbean', 'bouncebean', 'jellyblock', 'popcorn'],
      counts: [3, 4, 4], types: [['basic', 'cone', 'confuse'], ['cone', 'bucket'], ['bucket', 'pole', 'confuse']], itemTarget: 6, theme: 'day',
    },
    {
      name: '记忆魔法屋', skills: ['think.memory', 'math.count'],
      plants: ['sunbean', 'wishbloom', 'twinbean', 'bouncebean', 'jellyblock'],
      counts: [3, 4, 4], types: [['basic', 'cone'], ['cone', 'dancer'], ['bucket', 'dancer', 'pole']], itemTarget: 6, theme: 'day',
    },
    {
      name: '小动物躲猫', skills: ['think.memory', 'math.shape', 'math.pattern'],
      plants: ['sunbean', 'wishbloom', 'twinbean', 'bouncebean', 'springleaf', 'stonewall'],
      counts: [3, 4, 4], types: [['cone', 'newspaper'], ['cone', 'confuse', 'dancer'], ['bucket', 'dancer']], itemTarget: 6, theme: 'day',
    },
    {
      name: '前后左右路', skills: ['math.space', 'math.order'],
      plants: ['sunbean', 'honeycup', 'longbean', 'twinbean', 'stonewall', 'spikegrass'],
      counts: [3, 4, 4], types: [['cone', 'pole'], ['cone', 'bucket', 'digger'], ['bucket', 'digger', 'confuse']], itemTarget: 6, theme: 'day',
    },
    {
      name: '方向小指南', skills: ['math.space', 'math.pattern', 'math.shape'],
      plants: ['sunbean', 'honeycup', 'longbean', 'bouncebean', 'tallnut', 'spikegrass'],
      counts: [3, 4, 5], types: [['cone', 'confuse'], ['bucket', 'digger'], ['bucket', 'dancer', 'digger']], itemTarget: 6, theme: 'day',
    },
    {
      name: '凑十魔法泉', skills: ['math.compose', 'math.add'],
      plants: ['sunbean', 'twinsun', 'skewerbean', 'twinbean', 'tallnut', 'giftbomb'],
      counts: [3, 4, 5], types: [['cone', 'newspaper'], ['bucket', 'dancer'], ['bucket', 'football', 'dancer']], itemTarget: 6, theme: 'day',
    },
    {
      name: '花心凑一凑', skills: ['math.compose', 'math.sub', 'math.add'],
      plants: ['sunbean', 'twinsun', 'skewerbean', 'tribud', 'thornnut', 'giftbomb'],
      counts: [3, 4, 5], types: [['cone', 'pole'], ['bucket', 'confuse', 'dancer'], ['bucket', 'football']], itemTarget: 6, theme: 'day',
    },
    {
      name: '弹力豆乐园', skills: ['math.word', 'math.add', 'math.space'],
      plants: ['sunbean', 'honeycup', 'bouncebean', 'punchbean', 'tallnut', 'boomnut'],
      counts: [3, 4, 5], types: [['cone', 'confuse'], ['bucket', 'digger', 'confuse'], ['football', 'dancer', 'bucket']], itemTarget: 6, theme: 'day',
    },
    {
      name: '算数游乐场', skills: ['math.word', 'math.sub', 'math.compare'],
      plants: ['sunbean', 'twinsun', 'bouncebean', 'longbean', 'ironwall', 'boomnut'],
      counts: [3, 4, 5], types: [['cone', 'newspaper', 'bucket'], ['bucket', 'dancer', 'digger'], ['football', 'bucket', 'dancer']], itemTarget: 6, theme: 'day',
    },
    {
      name: '涟漪水花池', skills: ['math.pattern', 'think.memory'],
      plants: ['sunbean', 'twinsun', 'tribud', 'sleepshroom', 'jellyblock', 'fanfungus'],
      counts: [3, 4, 5], types: [['cone', 'bucket'], ['bucket', 'digger', 'confuse'], ['football', 'dancer', 'digger']], itemTarget: 6, theme: 'pool',
    },
    {
      name: '荷叶跳跳乐', skills: ['math.order', 'math.space', 'math.pattern'],
      plants: ['sunbean', 'twinsun', 'bouncebean', 'sleepshroom', 'tallnut', 'fanfungus'],
      counts: [3, 4, 5], types: [['cone', 'dancer'], ['bucket', 'confuse', 'digger'], ['football', 'dancer', 'bucket']], itemTarget: 6, theme: 'pool',
    },
    {
      name: '双阳照花盆', skills: ['math.add', 'math.word', 'math.compare'],
      plants: ['sunbean', 'twinsun', 'longbean', 'skewerbean', 'thornnut', 'magnetflower'],
      counts: [3, 4, 5], types: [['cone', 'bucket', 'pole'], ['bucket', 'football', 'dancer'], ['football', 'bucket', 'confuse']], itemTarget: 6, theme: 'pool',
    },
    {
      name: '菇菇小方阵', skills: ['math.space', 'math.shape', 'math.pattern'],
      plants: ['sunbean', 'wishbloom', 'puffshroom', 'glowshroom', 'healshroom', 'tallnut', 'popcorn'],
      counts: [3, 4, 5], types: [['cone', 'digger', 'confuse'], ['bucket', 'dancer', 'digger'], ['football', 'dancer', 'confuse']], itemTarget: 6, theme: 'pool',
    },
    {
      name: '小星星闪闪', skills: ['think.memory', 'math.compose', 'math.order'],
      plants: ['sunbean', 'twinsun', 'glowshroom', 'bouncebean', 'ironwall', 'twinklestar'],
      counts: [3, 4, 5], types: [['cone', 'confuse', 'bucket'], ['bucket', 'football', 'digger'], ['football', 'dancer', 'confuse']], itemTarget: 6, theme: 'pool',
    },
    {
      name: '清点小花苞', skills: ['math.count', 'math.add', 'math.sub'],
      plants: ['twinsun', 'sunbean', 'tribud', 'skewerbean', 'thornnut', 'healshroom'],
      counts: [4, 4, 5], types: [['cone', 'bucket'], ['bucket', 'dancer', 'confuse'], ['football', 'bucket', 'digger']], itemTarget: 6, theme: 'pool',
    },
    {
      name: '心算小达人', skills: ['math.add', 'math.sub', 'math.word'],
      plants: ['twinsun', 'sunbean', 'tribud', 'bouncebean', 'ironwall', 'twinklestar', 'giftbomb'],
      counts: [4, 4, 5], types: [['bucket', 'digger', 'newspaper'], ['football', 'dancer', 'confuse'], ['football', 'bucket', 'dancer']], itemTarget: 6, theme: 'pool',
    },
    {
      name: '魔法连连看', skills: ['math.shape', 'math.pattern', 'think.memory'],
      plants: ['twinsun', 'wishbloom', 'longbean', 'bouncebean', 'ironwall', 'magnetflower'],
      counts: [4, 4, 5], types: [['cone', 'confuse', 'digger'], ['bucket', 'football', 'dancer'], ['football', 'dancer', 'confuse']], itemTarget: 7, theme: 'pool',
    },
    {
      name: '花坛智慧星', skills: ['math.compose', 'math.space', 'math.word', 'math.order'],
      plants: ['twinsun', 'sunbean', 'gatlingpea', 'longbean', 'tallnut', 'twinklestar', 'boomnut'],
      counts: [4, 4, 5], types: [['bucket', 'dancer', 'confuse'], ['football', 'digger', 'bucket'], ['football', 'bucket', 'dancer']], itemTarget: 7, theme: 'pool',
    },
    {
      name: '花坛大庆典', skills: ['math.add', 'math.sub', 'math.compose', 'math.pattern', 'math.space', 'think.memory'],
      plants: ['twinsun', 'sunbean', 'tribud', 'longbean', 'ironwall', 'magnetflower', 'boomnut'],
      counts: [4, 4, 5], types: [['cone', 'bucket', 'dancer'], ['football', 'digger', 'confuse'], ['football', 'bucket', 'dancer', 'confuse']], itemTarget: 7, theme: 'pool',
    },
  ]),

  // ══════════ 第 3 章：童话屋顶 (20 关，汉字与时钟认知，无拼音) ══════════
  ...buildChapter(3, 'roof', [16000, 64000, 115000], [
    {
      name: '象形小屋顶', skills: ['han.pictograph', 'math.shape'],
      plants: ['sunbean', 'honeycup', 'peasprout', 'firebean', 'stonewall', 'torchwood'],
      counts: [3, 4, 5], types: [['cone', 'bucket'], ['bucket', 'balloon'], ['football', 'balloon', 'bucket']], itemTarget: 6, theme: 'roof',
    },
    {
      name: '看画认汉字', skills: ['han.pictograph', 'han.freq'],
      plants: ['sunbean', 'honeycup', 'twinbean', 'firebean', 'umbrellaleaf', 'stonewall'],
      counts: [3, 4, 5], types: [['cone', 'confuse'], ['bucket', 'balloon', 'digger'], ['football', 'balloon', 'confuse']], itemTarget: 6, theme: 'roof',
    },
    {
      name: '钟表小瓦片', skills: ['math.time', 'math.order'],
      plants: ['sunbean', 'honeycup', 'twinbean', 'firebean', 'umbrellaleaf', 'tallnut'],
      counts: [3, 4, 5], types: [['cone', 'balloon', 'newspaper'], ['bucket', 'balloon', 'dancer'], ['football', 'balloon', 'digger']], itemTarget: 6, theme: 'roof',
    },
    {
      name: '整点报时声', skills: ['math.time', 'han.pictograph'],
      plants: ['sunbean', 'twinsun', 'firebean', 'torchwood', 'tallnut', 'umbrellaleaf'],
      counts: [3, 5, 5], types: [['cone', 'balloon'], ['bucket', 'dancer', 'balloon'], ['football', 'confuse', 'balloon']], itemTarget: 6, theme: 'roof',
    },
    {
      name: '常用字城堡', skills: ['han.freq', 'math.time'],
      plants: ['sunbean', 'twinsun', 'firebean', 'torchwood', 'hugmelon', 'umbrellaleaf'],
      counts: [3, 5, 5], types: [['cone', 'confuse', 'balloon'], ['bucket', 'digger', 'balloon'], ['football', 'confuse', 'balloon']], itemTarget: 6, theme: 'roof',
    },
    {
      name: '故事屋识字', skills: ['han.freq', 'han.word'],
      plants: ['sunbean', 'twinsun', 'skewerbean', 'firebean', 'hugmelon', 'popcorn'],
      counts: [4, 4, 5], types: [['cone', 'newspaper', 'balloon'], ['bucket', 'confuse', 'digger'], ['football', 'dancer', 'balloon']], itemTarget: 6, theme: 'roof',
    },
    {
      name: '双胞胎汉字', skills: ['han.confuse', 'han.freq'],
      plants: ['sunbean', 'twinsun', 'twinbean', 'skewerbean', 'hugmelon', 'emberbomb'],
      counts: [4, 4, 5], types: [['cone', 'confuse', 'dancer'], ['bucket', 'confuse', 'balloon'], ['football', 'icecar', 'confuse']], itemTarget: 6, theme: 'roof',
    },
    {
      name: '火眼金睛屋', skills: ['han.confuse', 'think.memory'],
      plants: ['sunbean', 'wishbloom', 'firebean', 'torchwood', 'ironwall', 'umbrellaleaf'],
      counts: [4, 4, 5], types: [['cone', 'confuse', 'balloon'], ['bucket', 'digger', 'icecar'], ['football', 'icecar', 'confuse']], itemTarget: 6, theme: 'roof',
    },
    {
      name: '量词连连看', skills: ['han.word', 'han.pictograph'],
      plants: ['sunbean', 'honeycup', 'tribud', 'firebean', 'ironwall', 'umbrellaleaf', 'popcorn'],
      counts: [4, 5, 5], types: [['bucket', 'balloon', 'newspaper'], ['dancer', 'balloon', 'digger'], ['football', 'balloon', 'icecar']], itemTarget: 6, theme: 'roof',
    },
    {
      name: '词语好朋友', skills: ['han.word', 'han.freq', 'math.count'],
      plants: ['twinsun', 'sunbean', 'tribud', 'bouncebean', 'hugmelon', 'giftbomb'],
      counts: [4, 5, 5], types: [['cone', 'confuse', 'balloon'], ['bucket', 'dancer', 'icecar'], ['football', 'balloon', 'dancer']], itemTarget: 7, theme: 'roof',
    },
    {
      name: '半点钟叮咚', skills: ['math.time', 'math.pattern'],
      plants: ['twinsun', 'sunbean', 'voltbean', 'bouncebean', 'tallnut', 'twinklestar'],
      counts: [4, 5, 5], types: [['bucket', 'digger', 'balloon'], ['football', 'icecar', 'balloon'], ['football', 'icecar', 'dancer']], itemTarget: 7, theme: 'roof',
    },
    {
      name: '屋顶认方向', skills: ['math.space', 'math.time', 'han.word'],
      plants: ['twinsun', 'sunbean', 'longbean', 'voltbean', 'tallnut', 'umbrellaleaf'],
      counts: [4, 5, 5], types: [['bucket', 'balloon', 'confuse'], ['icecar', 'digger', 'balloon'], ['football', 'icecar', 'balloon']], itemTarget: 7, theme: 'roof',
    },
    {
      name: '火苗照屋檐', skills: ['han.confuse', 'han.word'],
      plants: ['twinsun', 'sunbean', 'firebean', 'torchwood', 'gatlingpea', 'hugmelon', 'emberbomb'],
      counts: [4, 5, 5], types: [['bucket', 'confuse', 'balloon'], ['icecar', 'balloon', 'digger'], ['football', 'icecar', 'confuse']], itemTarget: 7, theme: 'roof',
    },
    {
      name: '字形小侦探', skills: ['han.confuse', 'han.pictograph', 'han.freq'],
      plants: ['twinsun', 'sunbean', 'firebean', 'torchwood', 'ironwall', 'umbrellaleaf', 'emberbomb'],
      counts: [4, 5, 5], types: [['bucket', 'confuse', 'digger'], ['football', 'icecar', 'balloon'], ['football', 'icecar', 'confuse']], itemTarget: 7, theme: 'roof',
    },
    {
      name: '记忆小阁楼', skills: ['think.memory', 'han.freq', 'math.time'],
      plants: ['twinsun', 'wishbloom', 'voltbean', 'longbean', 'ironwall', 'umbrellaleaf', 'giftbomb'],
      counts: [4, 5, 5], types: [['bucket', 'digger', 'confuse'], ['icecar', 'dancer', 'balloon'], ['football', 'icecar', 'balloon']], itemTarget: 7, theme: 'roof',
    },
    {
      name: '烟囱小故事', skills: ['math.word', 'han.word', 'math.time'],
      plants: ['twinsun', 'sunbean', 'gatlingpea', 'bouncebean', 'hugmelon', 'twinklestar'],
      counts: [4, 5, 5], types: [['bucket', 'balloon', 'dancer'], ['icecar', 'confuse', 'balloon'], ['football', 'icecar', 'dancer']], itemTarget: 7, theme: 'roof',
    },
    {
      name: '彩虹爬屋顶', skills: ['han.word', 'han.confuse', 'math.pattern'],
      plants: ['twinsun', 'sunbean', 'gatlingpea', 'firebean', 'torchwood', 'rainbowvine', 'emberbomb'],
      counts: [4, 5, 5], types: [['bucket', 'balloon', 'icecar'], ['football', 'dancer', 'balloon'], ['football', 'icecar', 'confuse']], itemTarget: 7, theme: 'roof',
    },
    {
      name: '花灯猜字谜', skills: ['han.pictograph', 'han.confuse', 'think.memory'],
      plants: ['twinsun', 'wishbloom', 'voltbean', 'firebean', 'torchwood', 'ironwall', 'rainbowvine'],
      counts: [4, 5, 6], types: [['bucket', 'confuse', 'balloon'], ['icecar', 'dancer', 'digger'], ['football', 'icecar', 'balloon']], itemTarget: 7, theme: 'roof',
    },
    {
      name: '时光小精灵', skills: ['math.time', 'math.pattern', 'math.space', 'han.freq'],
      plants: ['twinsun', 'sunbean', 'gatlingpea', 'voltbean', 'ironwall', 'twinklestar', 'umbrellaleaf'],
      counts: [4, 5, 6], types: [['bucket', 'icecar', 'balloon'], ['football', 'dancer', 'confuse'], ['football', 'icecar', 'balloon']], itemTarget: 7, theme: 'roof',
    },
    {
      name: '屋顶识字王', skills: ['han.pictograph', 'han.freq', 'han.confuse', 'han.word', 'math.time', 'think.memory'],
      plants: ['twinsun', 'sunbean', 'gatlingpea', 'voltbean', 'ironwall', 'umbrellaleaf', 'emberbomb', 'torchwood'],
      counts: [4, 5, 6], types: [['bucket', 'football', 'balloon'], ['icecar', 'dancer', 'confuse'], ['football', 'icecar', 'balloon', 'dancer']], itemTarget: 7, theme: 'roof',
    },
  ]),

  // ══════════ 第 4 章：星夜拼音 (20 关，系统拼音启蒙到拼读) ══════════
  ...buildChapter(4, 'pool', [16000, 64000, 115000], [
    {
      name: '单韵母初见', skills: ['py.vowel', 'math.count'],
      plants: ['sunbean', 'dewdrop', 'peasprout', 'icebean', 'stonewall'],
      counts: [3, 4, 5], types: [['cone', 'confuse'], ['cone', 'dancer', 'confuse'], ['bucket', 'dancer', 'confuse']], itemTarget: 6, theme: 'pool',
    },
    {
      name: '嘴巴圆又圆', skills: ['py.vowel', 'math.shape'],
      plants: ['sunbean', 'dewdrop', 'twinbean', 'icebean', 'jellyblock'],
      counts: [3, 4, 5], types: [['cone', 'confuse'], ['bucket', 'confuse', 'dancer'], ['bucket', 'confuse', 'pole']], itemTarget: 6, theme: 'pool',
    },
    {
      name: '露珠唱四声', skills: ['py.vowel', 'han.pictograph', 'math.pattern'],
      plants: ['sunbean', 'dewdrop', 'twinbean', 'icebean', 'jellyblock', 'frostbomb'],
      counts: [3, 5, 5], types: [['cone', 'confuse', 'digger'], ['bucket', 'confuse', 'dancer'], ['bucket', 'football', 'confuse']], itemTarget: 7, theme: 'pool',
    },
    {
      name: '声母小火车', skills: ['py.initial', 'py.vowel'],
      plants: ['sunbean', 'dewdrop', 'goldbell', 'icebean', 'twinbean', 'stonewall'],
      counts: [3, 5, 5], types: [['cone', 'bucket', 'confuse'], ['bucket', 'dancer', 'balloon'], ['football', 'dancer', 'confuse']], itemTarget: 7, theme: 'pool',
    },
    {
      name: '声母排队走', skills: ['py.initial', 'math.add'],
      plants: ['sunbean', 'dewdrop', 'goldbell', 'icebean', 'tribud', 'thornnut'],
      counts: [4, 4, 5], types: [['cone', 'confuse', 'digger'], ['bucket', 'confuse', 'balloon'], ['football', 'confuse', 'dancer']], itemTarget: 7, theme: 'pool',
    },
    {
      name: '冰豆找朋友', skills: ['py.initial', 'py.vowel', 'math.order'],
      plants: ['goldbell', 'dewdrop', 'icebean', 'frostbell', 'tribud', 'tallnut'],
      counts: [4, 5, 5], types: [['bucket', 'confuse', 'digger'], ['dancer', 'balloon', 'icecar'], ['football', 'icecar', 'confuse']], itemTarget: 7, theme: 'pool',
    },
    {
      name: '复韵母花圃', skills: ['py.final', 'py.vowel'],
      plants: ['goldbell', 'sunbean', 'frostbell', 'bouncebean', 'thornnut', 'magnetflower'],
      counts: [4, 5, 5], types: [['bucket', 'confuse', 'balloon'], ['dancer', 'icecar', 'digger'], ['football', 'icecar', 'confuse']], itemTarget: 7, theme: 'pool',
    },
    {
      name: '鼻韵母泡泡', skills: ['py.final', 'math.sub', 'han.freq'],
      plants: ['goldbell', 'dewdrop', 'frostbell', 'bouncebean', 'jellyblock', 'frostbomb'],
      counts: [4, 5, 5], types: [['cone', 'confuse', 'icecar'], ['bucket', 'digger', 'confuse'], ['football', 'icecar', 'balloon']], itemTarget: 7, theme: 'pool',
    },
    {
      name: '韵母变变变', skills: ['py.final', 'py.initial', 'math.pattern'],
      plants: ['goldbell', 'twinsun', 'icebean', 'frostbell', 'tallnut', 'magnetflower'],
      counts: [4, 5, 5], types: [['bucket', 'confuse', 'digger'], ['dancer', 'icecar', 'confuse'], ['football', 'icecar', 'dancer']], itemTarget: 7, theme: 'pool',
    },
    {
      name: '荷塘拼音歌', skills: ['py.vowel', 'py.initial', 'py.final'],
      plants: ['goldbell', 'dewdrop', 'twinbean', 'frostbell', 'ironwall', 'frostbomb'],
      counts: [4, 5, 5], types: [['bucket', 'confuse', 'balloon'], ['icecar', 'dancer', 'confuse'], ['football', 'icecar', 'confuse']], itemTarget: 7, theme: 'pool',
    },
    {
      name: '整体认读夜', skills: ['py.whole', 'py.initial'],
      plants: ['moonflower', 'dewdrop', 'puffshroom', 'glowshroom', 'icebean', 'tallnut'],
      counts: [4, 5, 5], types: [['cone', 'confuse', 'digger'], ['bucket', 'dancer', 'icecar'], ['football', 'digger', 'confuse']], itemTarget: 7, theme: 'night',
    },
    {
      name: '萤火认读娃', skills: ['py.whole', 'think.memory'],
      plants: ['moonflower', 'dewdrop', 'puffshroom', 'glowshroom', 'fanfungus', 'ironwall'],
      counts: [4, 5, 5], types: [['bucket', 'confuse', 'digger'], ['icecar', 'dancer', 'confuse'], ['football', 'icecar', 'confuse']], itemTarget: 7, theme: 'night',
    },
    {
      name: '声调小滑梯', skills: ['py.tone', 'py.vowel'],
      plants: ['moonflower', 'goldbell', 'voltbean', 'frostbell', 'ironwall', 'frostbomb'],
      counts: [4, 5, 5], types: [['bucket', 'confuse', 'balloon'], ['dancer', 'football', 'icecar'], ['football', 'icecar', 'balloon']], itemTarget: 7, theme: 'night',
    },
    {
      name: '标调小帽子', skills: ['py.tone', 'py.final', 'math.time'],
      plants: ['moonflower', 'goldbell', 'voltbean', 'icebean', 'hugmelon', 'frostbomb'],
      counts: [4, 5, 6], types: [['bucket', 'confuse', 'icecar'], ['dancer', 'icecar', 'balloon'], ['football', 'icecar', 'confuse']], itemTarget: 7, theme: 'night',
    },
    {
      name: '拼读小灯笼', skills: ['py.blend', 'py.initial'],
      plants: ['moonflower', 'twinsun', 'gatlingpea', 'icebean', 'ironwall', 'fanfungus'],
      counts: [4, 5, 6], types: [['bucket', 'digger', 'confuse'], ['icecar', 'football', 'dancer'], ['football', 'icecar', 'confuse']], itemTarget: 7, theme: 'night',
    },
    {
      name: '拼读大草地', skills: ['py.blend', 'py.tone', 'han.confuse'],
      plants: ['moonflower', 'twinsun', 'gatlingpea', 'frostbell', 'ironwall', 'frostbomb'],
      counts: [4, 5, 6], types: [['bucket', 'confuse', 'balloon'], ['icecar', 'football', 'digger'], ['football', 'icecar', 'confuse', 'balloon']], itemTarget: 7, theme: 'night',
    },
    {
      name: '音节词星空', skills: ['py.syllable', 'py.blend'],
      plants: ['moonflower', 'goldbell', 'voltbean', 'gatlingpea', 'hugmelon', 'twinklestar'],
      counts: [4, 5, 6], types: [['bucket', 'football', 'confuse'], ['icecar', 'balloon', 'digger'], ['football', 'icecar', 'dancer']], itemTarget: 7, theme: 'night',
    },
    {
      name: '拼词小夜曲', skills: ['py.syllable', 'py.whole', 'math.space'],
      plants: ['moonflower', 'goldbell', 'voltbean', 'frostbell', 'ironwall', 'twinklestar', 'frostbomb'],
      counts: [4, 5, 6], types: [['bucket', 'confuse', 'digger'], ['football', 'icecar', 'balloon'], ['football', 'icecar', 'confuse']], itemTarget: 8, theme: 'night',
    },
    {
      name: '月夜双拼秀', skills: ['py.blend', 'py.tone', 'py.syllable', 'han.word'],
      plants: ['moonflower', 'twinsun', 'gatlingpea', 'frostbell', 'ironwall', 'magnetflower', 'frostbomb'],
      counts: [4, 5, 6], types: [['bucket', 'football', 'confuse'], ['icecar', 'dancer', 'balloon'], ['football', 'icecar', 'confuse']], itemTarget: 8, theme: 'night',
    },
    {
      name: '拼音小博士', skills: ['py.vowel', 'py.initial', 'py.final', 'py.whole', 'py.blend', 'py.tone', 'py.syllable'],
      plants: ['moonflower', 'goldbell', 'gatlingpea', 'frostbell', 'icebean', 'ironwall', 'twinklestar', 'frostbomb'],
      counts: [4, 5, 6], types: [['bucket', 'confuse', 'dancer'], ['football', 'icecar', 'balloon'], ['football', 'icecar', 'digger', 'confuse']], itemTarget: 8, theme: 'night',
    },
  ]),

  // ══════════ 第 5 章：智慧城堡 (20 关，全科综合总复习与大Boss) ══════════
  ...buildChapter(5, 'castle', [15000, 62000, 112000], [
    {
      name: '城堡吊桥门', skills: ['math.add', 'math.sub', 'py.vowel'],
      plants: ['goldsun', 'sunbean', 'twinbean', 'icebean', 'ironwall', 'popcorn'],
      counts: [4, 5, 5], types: [['bucket', 'football', 'dancer'], ['icecar', 'balloon', 'confuse'], ['football', 'icecar', 'dancer']], itemTarget: 7, theme: 'night',
    },
    {
      name: '石狮守门神', skills: ['math.count', 'math.compare', 'han.pictograph'],
      plants: ['goldsun', 'sunbean', 'tribud', 'firebean', 'tallnut', 'torchwood'],
      counts: [4, 5, 5], types: [['bucket', 'confuse', 'digger'], ['football', 'icecar', 'balloon'], ['football', 'icecar', 'confuse']], itemTarget: 7, theme: 'night',
    },
    {
      name: '数字回廊道', skills: ['math.compose', 'math.order', 'py.initial'],
      plants: ['goldsun', 'moonflower', 'gatlingpea', 'longbean', 'tallnut', 'magnetflower', 'emberbomb'],
      counts: [4, 5, 5], types: [['bucket', 'digger', 'confuse'], ['football', 'icecar', 'balloon'], ['football', 'digger', 'dancer']], itemTarget: 7, theme: 'night',
    },
    {
      name: '加法骑士团', skills: ['math.add', 'math.word', 'py.final'],
      plants: ['goldsun', 'twinsun', 'gatlingpea', 'bouncebean', 'ironwall', 'emberbomb'],
      counts: [4, 5, 6], types: [['bucket', 'football', 'dancer'], ['icecar', 'confuse', 'balloon'], ['football', 'icecar', 'dancer']], itemTarget: 7, theme: 'night',
    },
    {
      name: '图形水晶厅', skills: ['math.shape', 'math.pattern', 'py.vowel'],
      plants: ['goldsun', 'twinsun', 'bouncebean', 'voltbean', 'ironwall', 'twinklestar', 'frostbomb'],
      counts: [4, 5, 6], types: [['bucket', 'football', 'balloon'], ['icecar', 'dancer', 'confuse'], ['football', 'icecar', 'balloon']], itemTarget: 7, theme: 'night',
    },
    {
      name: '空间迷宫阵', skills: ['math.space', 'math.order', 'py.whole'],
      plants: ['goldsun', 'wishbloom', 'longbean', 'frostbell', 'hugmelon', 'twinklestar'],
      counts: [4, 5, 6], types: [['bucket', 'digger', 'confuse'], ['football', 'icecar', 'digger'], ['football', 'icecar', 'confuse']], itemTarget: 7, theme: 'night',
    },
    {
      name: '时钟古塔楼', skills: ['math.time', 'han.freq', 'py.tone'],
      plants: ['goldsun', 'wishbloom', 'gatlingpea', 'frostbell', 'hugmelon', 'emberbomb', 'magnetflower'],
      counts: [4, 5, 6], types: [['bucket', 'icecar', 'confuse'], ['football', 'balloon', 'digger'], ['football', 'icecar', 'dancer', 'confuse']], itemTarget: 7, theme: 'night',
    },
    {
      name: '滴答音乐钟', skills: ['math.time', 'math.pattern', 'think.memory'],
      plants: ['goldsun', 'twinsun', 'voltbean', 'bouncebean', 'ironwall', 'twinklestar', 'frostbomb'],
      counts: [4, 5, 6], types: [['bucket', 'balloon', 'dancer'], ['icecar', 'football', 'confuse'], ['football', 'icecar', 'balloon']], itemTarget: 7, theme: 'night',
    },
    {
      name: '汉字藏书阁', skills: ['han.confuse', 'han.word', 'py.whole'],
      plants: ['goldsun', 'twinsun', 'firebean', 'torchwood', 'gatlingpea', 'ironwall', 'umbrellaleaf'],
      counts: [4, 5, 6], types: [['bucket', 'confuse', 'balloon'], ['football', 'icecar', 'digger'], ['football', 'icecar', 'confuse', 'balloon']], itemTarget: 7, theme: 'night',
    },
    {
      name: '绘本魔法书', skills: ['han.pictograph', 'han.freq', 'han.confuse'],
      plants: ['goldsun', 'moonflower', 'firebean', 'torchwood', 'crownbean', 'hugmelon', 'emberbomb'],
      counts: [4, 5, 6], types: [['bucket', 'confuse', 'digger'], ['football', 'icecar', 'balloon'], ['football', 'icecar', 'confuse']], itemTarget: 7, theme: 'night',
    },
    {
      name: '拼音星空台', skills: ['py.blend', 'py.syllable', 'py.tone', 'math.word'],
      plants: ['goldsun', 'moonflower', 'voltbean', 'frostbell', 'tribud', 'ironwall', 'frostbomb'],
      counts: [4, 5, 6], types: [['bucket', 'football', 'confuse'], ['icecar', 'dancer', 'balloon'], ['football', 'icecar', 'digger', 'confuse']], itemTarget: 8, theme: 'night',
    },
    {
      name: '音节魔法阵', skills: ['py.initial', 'py.final', 'py.blend', 'py.syllable'],
      plants: ['goldsun', 'moonflower', 'gatlingpea', 'icebean', 'frostbell', 'ironwall', 'twinklestar'],
      counts: [4, 5, 6], types: [['bucket', 'confuse', 'dancer'], ['icecar', 'football', 'confuse'], ['football', 'icecar', 'balloon']], itemTarget: 8, theme: 'night',
    },
    {
      name: '火炬照王庭', skills: ['math.add', 'math.sub', 'han.word', 'py.tone'],
      plants: ['goldsun', 'twinsun', 'firebean', 'torchwood', 'gatlingpea', 'ironwall', 'emberbomb'],
      counts: [4, 6, 6], types: [['bucket', 'football', 'dancer'], ['icecar', 'balloon', 'digger'], ['football', 'icecar', 'dancer']], itemTarget: 8, theme: 'night',
    },
    {
      name: '豆王大阅兵', skills: ['math.add', 'math.sub', 'math.time', 'han.confuse', 'py.blend'],
      plants: ['goldsun', 'crownbean', 'gatlingpea', 'icebean', 'ironwall', 'rainbowvine', 'emberbomb'],
      counts: [4, 6, 6], types: [['bucket', 'football', 'dancer'], ['icecar', 'balloon', 'digger', 'confuse'], ['football', 'icecar', 'dancer', 'balloon']], itemTarget: 8, theme: 'night',
    },
    {
      name: '彩虹守护塔', skills: ['math.compose', 'math.space', 'han.word', 'py.syllable'],
      plants: ['goldsun', 'twinsun', 'crownbean', 'voltbean', 'rainbowvine', 'ironwall', 'frostbomb'],
      counts: [4, 6, 6], types: [['bucket', 'confuse', 'balloon'], ['football', 'icecar', 'digger'], ['football', 'icecar', 'dancer', 'confuse']], itemTarget: 8, theme: 'night',
    },
    {
      name: '智慧试炼场', skills: ['think.memory', 'math.pattern', 'math.compare', 'han.word', 'py.syllable'],
      plants: ['goldsun', 'twinsun', 'crownbean', 'voltbean', 'frostbell', 'ironwall', 'magnetflower', 'frostbomb'],
      counts: [5, 5, 6], types: [['bucket', 'football', 'confuse'], ['icecar', 'dancer', 'balloon', 'digger'], ['football', 'icecar', 'dancer', 'confuse']], itemTarget: 8, theme: 'night',
    },
    {
      name: '数理小殿堂', skills: ['math.add', 'math.sub', 'math.word', 'math.time', 'math.shape', 'think.memory'],
      plants: ['goldsun', 'crownbean', 'gatlingpea', 'bouncebean', 'ironwall', 'umbrellaleaf', 'emberbomb', 'twinklestar'],
      counts: [5, 5, 6], types: [['bucket', 'digger', 'balloon'], ['football', 'icecar', 'dancer'], ['football', 'icecar', 'balloon', 'confuse']], itemTarget: 8, theme: 'night',
    },
    {
      name: '语拼大擂台', skills: ['han.pictograph', 'han.freq', 'han.confuse', 'han.word', 'py.blend', 'py.syllable'],
      plants: ['goldsun', 'moonflower', 'crownbean', 'firebean', 'torchwood', 'frostbell', 'ironwall', 'frostbomb'],
      counts: [5, 5, 6], types: [['bucket', 'confuse', 'dancer'], ['football', 'icecar', 'balloon'], ['football', 'icecar', 'confuse', 'digger']], itemTarget: 8, theme: 'night',
    },
    {
      name: '王冠守卫战', skills: ['math.add', 'math.sub', 'math.order', 'math.time', 'han.confuse', 'py.blend', 'py.tone'],
      plants: ['goldsun', 'twinsun', 'crownbean', 'gatlingpea', 'firebean', 'torchwood', 'ironwall', 'emberbomb'],
      counts: [5, 5, 6], types: [['bucket', 'football', 'dancer'], ['icecar', 'balloon', 'digger', 'confuse'], ['football', 'icecar', 'dancer', 'balloon']], itemTarget: 8, theme: 'night',
    },
    {
      name: '粗心大王', skills: ['math.add', 'math.sub', 'math.word', 'math.time', 'han.confuse', 'py.blend', 'py.syllable', 'think.memory'],
      plants: ['goldsun', 'gatlingpea', 'crownbean', 'icebean', 'ironwall', 'emberbomb', 'magnetflower', 'torchwood'],
      counts: [5, 6, 5], types: [['bucket', 'football', 'dancer'], ['icecar', 'balloon', 'digger', 'confuse'], ['football', 'bucket', 'boss']], itemTarget: 8, theme: 'night',
    },
  ]),
];

export const CHAPTER_NAMES = ['阳光草坪', '魔法花坛', '童话屋顶', '星夜拼音', '智慧城堡'];

export function levelById(id: string): LevelDef {
  return LEVELS.find((l) => l.id === id) ?? LEVELS[0];
}

/** 解锁下一关只需 1 星 —— 不卡关是硬规则 */
export function nextLevelId(id: string): string | null {
  const i = LEVELS.findIndex((l) => l.id === id);
  return i >= 0 && i + 1 < LEVELS.length ? LEVELS[i + 1].id : null;
}

export function isLevelUnlocked(id: string, stars: Record<string, number>): boolean {
  const i = LEVELS.findIndex((l) => l.id === id);
  if (i <= 0) return true;
  return (stars[LEVELS[i - 1].id] ?? 0) >= 1;
}
