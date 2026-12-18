import type { Item, Level, Option, SkillId, Visual, Voice } from '../core/types';
import { Rng } from '../core/rng';
import {
  HANZI, HANZI_MAP, HOMOPHONES, BY_INITIAL, BY_FINAL,
  SPLITTABLE, TONED, THREE_PART, JQX_U, type Hanzi,
} from './hanzi500';
import {
  INITIALS, FINALS, WHOLE_SYLLABLES, INITIAL_SOUND, FINAL_SOUND,
  CONFUSE_INITIALS, CONFUSE_FINALS, CONFUSE_HANZI, ANTONYMS, QUANTIFIERS,
  markTone,
} from './pinyin';

/**
 * 汉字与拼音题目模板 —— 把 500 字表和完整拼音引擎接进题库。
 *
 * 覆盖:23 声母 · 24 韵母 · 16 整体认读音节 · 四声与标调 · 两拼三拼与 jqx+ü ·
 *       500 常用字 · 形近字 · 同音字 · 反义词 · 量词 · 组词。
 * 每个知识点都有 L1~L6 六个难度阶。
 *
 * 三条纪律:
 *  1. 干扰项必须是「典型错误」(声调错 / 镜像声母 / 平翘舌 / 前后鼻 / 形近字 / 同音异调),
 *     不是随机值 —— 答错才能诊断出具体误区。
 *  2. 语音优先:每道题的 stem / hint / explain 同时给 atoms 和 text。
 *     韵母与整体认读音节的朗读文本在 data/atoms-hanzi.ts 里,不能让 TTS 读英文字母。
 *  3. 500 字全量轮转:han.freq 的 42 条「车道」按下标轮转,
 *     每题数 ≥ 12 时 42 × 12 = 504 ≥ 500,每个字都必然出现过。
 */

export interface HanziTemplate {
  skill: SkillId;
  level: Level;
  gen: (rng: Rng, seq: number) => Omit<Item, 'id' | 'skill' | 'level'>;
}

const LEVELS: Level[] = [1, 2, 3, 4, 5, 6];

// ══════════════════════════ 素材表 ══════════════════════════

/** 23 声母的图 + 例字。例字全部取自 500 字表,且声母与条目一致(校验脚本强制)。 */
const INITIAL_PIC: [string, string, string][] = [
  ['b', '👨', '爸'], ['p', '🏃', '跑'], ['m', '🐱', '猫'], ['f', '🌬️', '风'],
  ['d', '💡', '灯'], ['t', '🐰', '兔'], ['n', '🐮', '牛'], ['l', '🍐', '梨'],
  ['g', '🐶', '狗'], ['k', '👄', '口'], ['h', '🌸', '花'], ['j', '🐔', '鸡'],
  ['q', '⚽', '球'], ['x', '⭐', '星'], ['zh', '🐷', '猪'], ['ch', '🐛', '虫'],
  ['sh', '⛰️', '山'], ['r', '☀️', '日'], ['z', '🚶', '走'], ['c', '🥬', '菜'],
  ['s', '☂️', '伞'], ['y', '🦷', '牙'], ['w', '🐸', '蛙'],
];
const PIC_OF_INITIAL: Record<string, [string, string]> = Object.fromEntries(
  INITIAL_PIC.map(([i, pic, word]) => [i, [pic, word]]),
);

/** 24 韵母的图 + 例字(例字的韵母与条目一致) */
const FINAL_PIC: [string, string, string][] = [
  ['a', '👩', '妈'], ['o', '🌊', '波'], ['e', '🦢', '鹅'], ['i', '🍚', '米'],
  ['u', '🐰', '兔'], ['ü', '🟢', '绿'],
  ['ai', '❤️', '爱'], ['ei', '⬛', '黑'], ['ui', '💧', '水'], ['ao', '🐱', '猫'],
  ['ou', '🐶', '狗'], ['iu', '🐮', '牛'], ['ie', '👟', '鞋'], ['üe', '❄️', '雪'],
  ['er', '👂', '耳'],
  ['an', '⛰️', '山'], ['en', '🧍', '人'], ['in', '❤️', '心'], ['un', '🌱', '春'], ['ün', '👗', '裙'],
  ['ang', '🐑', '羊'], ['eng', '💡', '灯'], ['ing', '⭐', '星'], ['ong', '🐛', '虫'],
];
const PIC_OF_FINAL: Record<string, [string, string]> = Object.fromEntries(
  FINAL_PIC.map(([f, pic, word]) => [f, [pic, word]]),
);

/** 单韵母的口型 / 联想图(人教版口径:啊 · 公鸡喔喔 · 鹅 · 衣 · 乌龟 · 小鱼) */
const VOWELS = ['a', 'o', 'e', 'i', 'u', 'ü'];
const VOWEL_PIC: Record<string, string> = {
  a: '😮', o: '🐓', e: '🦢', i: '👕', u: '🐢', 'ü': '🐟',
};

/** 16 整体认读音节的代表字(必须是整体认读,且 plain 与条目一致) */
const WHOLE_CHAR: Record<string, string> = {
  zhi: '只', chi: '吃', shi: '十', ri: '日', zi: '字', ci: '词', si: '四',
  yi: '一', wu: '五', yu: '鱼', ye: '叶', yue: '月', yuan: '圆',
  yin: '音', yun: '云', ying: '影',
};

/** 常用字的图,用于 L1/L2 的图像支撑;没有图的字自动退化成「大号字 + 拼音」 */
const HANZI_EMOJI: Record<string, string> = {
  一: '1️⃣', 二: '2️⃣', 三: '3️⃣', 四: '4️⃣', 五: '5️⃣',
  六: '6️⃣', 七: '7️⃣', 八: '8️⃣', 九: '9️⃣', 十: '🔟',
  天: '🌤️', 人: '🧍', 口: '👄', 手: '✋', 目: '👁️', 耳: '👂', 头: '🗣️', 心: '❤️',
  日: '☀️', 月: '🌙', 水: '💧', 火: '🔥', 山: '⛰️', 石: '🪨', 田: '🌾', 土: '🟫',
  木: '🌳', 禾: '🌾', 上: '⬆️', 下: '⬇️', 左: '⬅️', 右: '➡️', 大: '🐘', 小: '🐜',
  风: '🌬️', 雨: '🌧️', 雪: '❄️', 云: '☁️', 雷: '⚡', 电: '🔌', 冰: '🧊',
  春: '🌱', 夏: '🌻', 秋: '🍂', 冬: '⛄', 早: '🌅', 晚: '🌆',
  江: '🏞️', 河: '🏞️', 海: '🌊', 星: '⭐', 光: '🔆', 阳: '🌞', 黑: '⬛', 白: '⬜',
  红: '🔴', 黄: '🟡', 蓝: '🔵', 绿: '🟢', 青: '🟩', 粉: '🩷',
  猫: '🐱', 狗: '🐶', 鸟: '🐦', 鱼: '🐟', 虫: '🐛', 马: '🐴', 牛: '🐮', 羊: '🐑',
  猪: '🐷', 鸡: '🐔', 鸭: '🦆', 鹅: '🦢', 兔: '🐰', 鼠: '🐭', 虎: '🐯', 狼: '🐺',
  熊: '🐻', 猴: '🐵', 象: '🐘', 鹿: '🦌', 蛇: '🐍', 蛙: '🐸', 蝶: '🦋', 蜂: '🐝',
  蚁: '🐜', 龟: '🐢', 虾: '🦐', 蟹: '🦀', 龙: '🐉', 蛋: '🥚', 肉: '🍖', 骨: '🦴',
  花: '🌸', 草: '🌿', 树: '🌳', 叶: '🍃', 果: '🍎', 桃: '🍑', 梨: '🍐', 苹: '🍎',
  蕉: '🍌', 橘: '🍊', 瓜: '🍉', 葡: '🍇', 莓: '🍓', 竹: '🎋', 松: '🌲',
  米: '🍚', 饭: '🍚', 面: '🍜', 包: '🍞', 饼: '🥞', 糖: '🍬', 盐: '🧂', 油: '🫗',
  茶: '🍵', 奶: '🥛', 汤: '🍲', 菜: '🥬', 豆: '🫘',
  爸: '👨', 妈: '👩', 爷: '👴', 婆: '👵', 哥: '👦', 姐: '👧', 弟: '🧒', 妹: '👶',
  儿: '🧒', 女: '👧', 男: '👦', 宝: '👶', 医: '🩺', 王: '👑',
  牙: '🦷', 鼻: '👃', 嘴: '👄', 舌: '👅', 脚: '🦶', 脸: '🙂',
  走: '🚶', 跑: '🏃', 跳: '🤸', 坐: '🪑', 飞: '🕊️', 游: '🏊', 看: '👀', 听: '👂',
  说: '💬', 读: '📖', 写: '✍️', 画: '🎨', 唱: '🎤', 笑: '😄', 哭: '😢', 吃: '🍽️',
  喝: '🥤', 抱: '🤗',
  学: '🎓', 校: '🏫', 书: '📖', 笔: '🖊️', 纸: '📄', 字: '🔤', 题: '❓',
  桌: '🪑', 门: '🚪', 窗: '🪟', 楼: '🏢', 屋: '🏠', 房: '🏠', 园: '🏡',
  衣: '👕', 裤: '👖', 裙: '👗', 鞋: '👟', 袜: '🧦', 帽: '🧢', 巾: '🧣', 被: '🛏️',
  床: '🛏️', 碗: '🥣', 盘: '🍽️', 杯: '🥛', 勺: '🥄', 筷: '🥢', 锅: '🍲', 刀: '🔪',
  瓶: '🍾', 盒: '📦', 车: '🚗', 船: '🚢', 机: '✈️', 桥: '🌉', 灯: '💡', 钟: '🕐',
  铃: '🔔', 伞: '☂️', 扇: '🪭', 球: '⚽', 棋: '♟️', 琴: '🎹', 鼓: '🥁', 梯: '🪜',
  钱: '💰', 买: '🛒', 店: '🏪', 爱: '❤️', 开: '🔓', 关: '🔒', 来: '➡️', 去: '⬅️',
};

/** 组词词库:形近字组词辨析用(每个词都含本字) */
const WORD_OF: Record<string, string> = {
  日: '日子', 目: '目光', 白: '白色', 田: '田地',
  木: '木头', 本: '本子', 禾: '禾苗', 术: '美术',
  人: '人们', 入: '入口', 八: '八个', 个: '一个',
  大: '大小', 太: '太阳', 天: '天空', 犬: '警犬',
  口: '口水', 回: '回家', 中: '中间',
  手: '手心', 毛: '毛衣', 丰: '丰收', 午: '中午',
  山: '高山', 出: '出来', 凸: '凸出', 仙: '仙女',
  月: '月亮', 用: '有用', 肉: '牛肉', 舟: '小舟',
  水: '喝水', 永: '永远', 泉: '泉水', 冰: '冰块',
  火: '火苗', 灭: '灭火', 炎: '炎热', 灰: '灰色',
  由: '由于', 甲: '甲虫', 申: '申报',
  土: '泥土', 士: '士兵', 干: '干净', 千: '一千',
  己: '自己', 已: '已经', 巳: '巳时',
  未: '未来', 末: '末尾',
  石: '石头', 右: '右边', 左: '左边',
  刀: '小刀', 力: '力气', 刃: '刀刃',
  牛: '牛奶', 生: '生日',
  马: '小马', 鸟: '小鸟', 乌: '乌云',
  贝: '宝贝', 见: '看见', 页: '一页',
  车: '汽车', 东: '东方', 乐: '快乐',
  百: '一百', 自: '自由',
  方: '方向', 万: '一万', 仿: '模仿',
  晴: '晴天', 睛: '眼睛', 清: '清水', 情: '心情',
};

/** 量词的语义类:同类量词互串才是孩子真正会犯的错 */
const QUANT_CLASS: string[][] = [
  ['头', '匹', '只', '条', '群'],
  ['朵', '棵', '片'],
  ['本', '支', '张'],
  ['把', '辆', '架', '座', '双'],
];

const TONE_NAME = ['第一声', '第二声', '第三声', '第四声'];
const VOWEL_SET = 'aoeiuü';

// ══════════════════════════ 轮转与索引 ══════════════════════════

/** 确定性轮转:同一 (seq, offset) 必定拿到同一个元素,不消耗 rng */
function rot<T>(arr: readonly T[], seq: number, offset = 0): T {
  const n = arr.length;
  return arr[(((offset + seq) % n) + n) % n];
}

/** han.freq 的车道总数:7 种题型 × 6 个难度阶 = 42。42 × 12 = 504 ≥ 500 */
const ROT_LANES = 42;

/** 500 字全量轮转:车道号 + seq × 42,遍历 0..503 覆盖全部 500 字 */
function laneHanzi(lane: number, seq: number): Hanzi {
  return HANZI[(lane + seq * ROT_LANES) % HANZI.length];
}

/** 真实音节集合:生成的干扰拼音必须是真音节,不能是 buang 这种不存在的组合 */
const VALID_PLAINS = new Set(HANZI.map((h) => h.syllable.plain));
const CHAR_BY_PINYIN: Record<string, string> = {};
const CHAR_BY_PLAIN: Record<string, string> = {};
for (const h of HANZI) {
  CHAR_BY_PINYIN[h.pinyin] ??= h.char;
  CHAR_BY_PLAIN[h.syllable.plain] ??= h.char;
}

/** 韵母题用字:非整体认读,且韵母就是 24 韵母之一(三拼的 iang/ua 等排除) */
const FINAL_POOL = HANZI.filter((h) => !h.syllable.whole && FINALS.includes(h.syllable.final));
/** 两拼字 */
const TWO_PART = SPLITTABLE.filter((h) => !h.syllable.threePart);
/** 三拼字:必须剔除整体认读(月/圆/远/园/元/院 被 decompose 同时标了 whole 和 threePart) */
const THREE_CLEAN = THREE_PART.filter((h) => !h.syllable.whole);
/** 标调位置题用字:带调 + 至少两个不同韵母字母 */
const CARRIER_POOL = TONED.filter(
  (h) => new Set([...h.syllable.plain].filter((c) => VOWEL_SET.includes(c))).size >= 2,
);
/** i u 并列标后的字 */
const IU_UI = TONED.filter((h) => ['iu', 'ui'].includes(h.syllable.final));
/** 轻声字 */
const NEUTRAL = HANZI.filter((h) => h.syllable.tone === 0);
/** 至少三个同音字的组:做「哪个读音不一样」 */
const HOMO3 = Object.entries(HOMOPHONES).filter(([, v]) => v.length >= 3);
/** 形近字组里可组词的字 */
const WORD_GROUPS = CONFUSE_HANZI.filter((g) => g.filter((c) => WORD_OF[c]).length >= 3);

// ══════════════════════════ 语音与选项 ══════════════════════════

const say = (atoms: string[], text: string): Voice => ({ atoms, text });

const cOpt = (c: string): Option => ({ id: `c${c}`, text: c, voice: say([`han_${c}`], c) });
const eOpt = (e: string): Option => ({ id: `e${e}`, emoji: e });
const wOpt = (w: string): Option => ({ id: `w${w}`, text: w, voice: say([`w_${w}`], w) });
const tOpt = (t: number): Option => ({
  id: `t${t}`, text: t === 0 ? '轻声' : TONE_NAME[t - 1],
  voice: say([`tone_${t}`], t === 0 ? '轻声' : TONE_NAME[t - 1]),
});

/** 拼音选项:能对上真实读音就给语音,对不上就只给文字(不让 TTS 读字母) */
function pOpt(p: string): Option {
  const ch = CHAR_BY_PINYIN[p] ?? CHAR_BY_PLAIN[p];
  const o: Option = { id: `p${p}`, text: p };
  if (ch) o.voice = say([`han_${ch}`], p);
  return o;
}

/** 组装选项:去重(按 id 和显示内容),保证正确答案一定在里面 */
function choose(rng: Rng, answer: Option, pool: Option[], count: number): Option[] {
  const out: Option[] = [answer];
  const ids = new Set([answer.id]);
  const shown = new Set([answer.text ?? answer.emoji ?? answer.id]);
  for (const d of rng.shuffle(pool)) {
    if (out.length >= count) break;
    const label = d.text ?? d.emoji ?? d.id;
    if (ids.has(d.id) || shown.has(label)) continue;
    ids.add(d.id);
    shown.add(label);
    out.push(d);
  }
  return rng.shuffle(out);
}

const optCount = (lv: Level): number => (lv === 1 ? 2 : lv === 2 ? 3 : 4);

/** 大号汉字(低阶可控制是否带拼音支撑，读音题不能泄题) */
const hanziVisual = (c: string, lv: Level, allowPinyin = true): Visual => ({
  kind: 'hanzi', chars: [c], showPinyin: allowPinyin && lv <= 2,
});
/** 有图就上图,没图就上大号字 */
function supportVisual(h: Hanzi, lv: Level, allowPinyin = true): Visual {
  const pic = HANZI_EMOJI[h.char];
  if (pic && lv <= 2) return { kind: 'emojiRow', cells: [pic] };
  return hanziVisual(h.char, lv, allowPinyin);
}

// ══════════════════════════ 典型错误生成 ══════════════════════════

/** j q x 后面的 ü 要写成 u */
function writtenFinal(final: string, initial: string): string {
  if (['j', 'q', 'x'].includes(initial) && final.startsWith('ü')) return 'u' + final.slice(1);
  return final;
}

/** 典型错读:声调错 / 易混声母 / 易混韵母。全部落在真实音节上。 */
function confusePinyins(h: Hanzi): string[] {
  const s = h.syllable;
  const out = new Set<string>();
  for (let t = 1; t <= 4; t++) if (t !== s.tone) out.add(markTone(s.plain, t));
  const wf = s.plain.slice(s.initial.length);
  for (const g of CONFUSE_INITIALS) {
    if (!g.includes(s.initial)) continue;
    for (const alt of g) {
      if (alt === s.initial) continue;
      const plain = alt + wf;
      if (VALID_PLAINS.has(plain)) out.add(markTone(plain, s.tone || 1));
    }
  }
  for (const g of CONFUSE_FINALS) {
    if (!g.includes(s.final)) continue;
    for (const alt of g) {
      if (alt === s.final) continue;
      const plain = s.initial + writtenFinal(alt, s.initial);
      if (VALID_PLAINS.has(plain)) out.add(markTone(plain, s.tone || 1));
    }
  }
  out.delete(h.pinyin);
  return [...out];
}

/**
 * 典型错字。near=true 优先形近 / 同音异调 / 易混声韵母(高阶);
 * near=false 优先同类别但读音差得远的字(低阶要让孩子答得出来)。
 * 一律排除与目标同音的字 —— 否则会出现两个正确答案。
 */
function confuseChars(h: Hanzi, rng: Rng, near: boolean): Hanzi[] {
  const out: Hanzi[] = [];
  const seen = new Set([h.char]);
  const push = (x: Hanzi | undefined) => {
    if (!x || seen.has(x.char) || x.pinyin === h.pinyin) return;
    seen.add(x.char);
    out.push(x);
  };
  const tier = (list: Hanzi[]) => rng.shuffle(list).forEach(push);

  const shape: Hanzi[] = [];
  for (const g of CONFUSE_HANZI) {
    if (g.includes(h.char)) for (const c of g) if (HANZI_MAP[c]) shape.push(HANZI_MAP[c]);
  }
  const sameToneDiff = HANZI.filter((x) => x.syllable.plain === h.syllable.plain);
  const sameInitial = BY_INITIAL[h.syllable.initial] ?? [];
  const sameFinal = BY_FINAL[h.syllable.final] ?? [];
  const sameTheme = HANZI.filter((x) => x.theme === h.theme);

  if (near) {
    tier(shape);
    tier(sameToneDiff);
    const ci = new Set(CONFUSE_INITIALS.filter((g) => g.includes(h.syllable.initial)).flat());
    tier(sameInitial.filter((x) => ci.has(x.syllable.initial)));
    const cf = new Set(CONFUSE_FINALS.filter((g) => g.includes(h.syllable.final)).flat());
    tier(sameFinal.filter((x) => cf.has(x.syllable.final)));
    tier(sameInitial);
    tier(sameFinal);
    tier(sameTheme);
  } else {
    tier(sameTheme);
    tier(sameInitial);
    tier(shape);
    tier(sameFinal);
  }
  return out;
}

/** 拼读干扰:换声母 / 换韵母 / 丢介母,全部是真实音节 */
function blendDistractors(h: Hanzi, rng: Rng): string[] {
  const s = h.syllable;
  const out = new Set<string>();
  const wf = s.plain.slice(s.initial.length);
  for (const g of CONFUSE_INITIALS) {
    if (!g.includes(s.initial)) continue;
    for (const alt of g) if (alt !== s.initial) out.add(alt + wf);
  }
  for (const g of CONFUSE_FINALS) {
    if (!g.includes(s.final)) continue;
    for (const alt of g) if (alt !== s.final) out.add(s.initial + writtenFinal(alt, s.initial));
  }
  if (s.threePart && s.medial) out.add(s.initial + s.final.slice(1)); // 丢介母
  const valid = [...out].filter((p) => VALID_PLAINS.has(p) && p !== s.plain);
  const more = (BY_INITIAL[s.initial] ?? []).map((x) => x.syllable.plain).filter((p) => p !== s.plain);
  return rng.shuffle([...new Set([...valid, ...rng.shuffle(more)])]);
}

/** 带调音节里「戴帽子」的那个字母 */
function toneCarrier(h: Hanzi): string | null {
  const marked = [...h.pinyin];
  const plain = [...h.syllable.plain];
  for (let i = 0; i < marked.length; i++) if (marked[i] !== plain[i]) return plain[i];
  return null;
}

/** 标调位置错误的干扰:把帽子戴到别的字母上 */
function wrongMarks(plain: string, tone: number): string[] {
  const correct = markTone(plain, tone);
  const out: string[] = [];
  for (let i = 0; i < plain.length; i++) {
    if (!VOWEL_SET.includes(plain[i])) continue;
    const bad = plain.slice(0, i) + markTone(plain[i], tone) + plain.slice(i + 1);
    if (bad !== correct && !out.includes(bad)) out.push(bad);
  }
  return out;
}

/** 与某整体认读音节形似、但需要拼读的音节 */
function blendableLike(whole: string, rng: Rng): string[] {
  const initial = whole.startsWith('zh') || whole.startsWith('ch') || whole.startsWith('sh')
    ? whole.slice(0, 2) : whole[0];
  const pool = HANZI.filter(
    (h) => !h.syllable.whole && h.syllable.initial === initial && h.syllable.plain !== whole,
  ).map((h) => h.syllable.plain);
  return rng.shuffle([...new Set(pool)]);
}

const ALL_WHOLE: string[] = [...WHOLE_SYLLABLES];
const NON_WHOLE = HANZI.filter((h) => !h.syllable.whole && h.syllable.initial);

// ══════════════════════════ py.initial 声母 ══════════════════════════

const MIRROR_GROUPS = [['b', 'd'], ['p', 'q'], ['z', 'zh'], ['c', 'ch'], ['s', 'sh'], ['n', 'l']];

function initialItem(rng: Rng, seq: number, lv: Level): Omit<Item, 'id' | 'skill' | 'level'> {
  // 三处赋值来源类型不同(声母表元组 / 易混组 string[][]),统一按 string 处理
  let ini: string = rot(INITIALS, seq, (lv - 1) * 4);
  if (lv === 4) ini = rot(CONFUSE_INITIALS, seq, 2)[rng.int(0, 1)];
  if (lv === 6) ini = rot(MIRROR_GROUPS, seq)[rng.int(0, 1)];
  const [pic, word] = PIC_OF_INITIAL[ini];
  const sound = INITIAL_SOUND[ini];

  const group = CONFUSE_INITIALS.find((g) => g.includes(ini)) ?? [];
  const nearPool = [...group, ...INITIALS].filter((x) => x !== ini).map((x) => `p${x}`);
  const farPool = INITIALS.filter((x) => x !== ini && !group.includes(x)).map((x) => `p${x}`);
  const pool = (lv <= 2 ? [...farPool, ...nearPool] : [...nearPool, ...farPool]).map(
    (id) => ({ id, text: id.slice(1), voice: say([`py_${id.slice(1)}`], INITIAL_SOUND[id.slice(1)]) }),
  );

  // L5 逆向:给声母,找它开头的字
  if (lv === 5) {
    const others = rng.shuffle(
      HANZI.filter((h) => h.syllable.initial && h.syllable.initial !== ini && !h.syllable.whole),
    ).slice(0, 6);
    return {
      kind: 'choice',
      stem: say([`py_${ini}`, 'q_initial_leads'], `${sound} 开头的是哪个字?`),
      options: choose(rng, cOpt(word), others.map((h) => cOpt(h.char)), 4),
      answer: `c${word}`,
      hint: say(['hint_say_slow'], `慢慢读一遍:${sound}`),
      explain: say([`han_${word}`, 'initial_is', `py_${ini}`], `${word} 的声母是 ${ini}`),
      distractorTags: ['声母与字音对不上'],
    };
  }

  // L3 听音选声母(纯符号,无图)
  if (lv === 3) {
    return {
      kind: 'choice',
      stem: say([`py_${ini}`, 'q_which_initial'], `${sound},这是哪个声母?`),
      options: choose(rng, { id: `p${ini}`, text: ini, voice: say([`py_${ini}`], sound) }, pool, 4),
      answer: `p${ini}`,
      hint: say(['hint_say_slow'], '慢慢再听一遍,嘴巴跟着动一动'),
      explain: say(['this_is', `py_${ini}`], `这个就是 ${ini}`),
      distractorTags: ['平翘舌混淆', '鼻边音混淆'],
    };
  }

  const answer: Option = { id: `p${ini}`, text: ini, voice: say([`py_${ini}`], sound) };
  return {
    kind: 'choice',
    stem: say([`han_${word}`, 'q_initial_suffix'], `${word} 开头的声母是哪个?`),
    visual: lv <= 2 ? { kind: 'emojiRow', cells: [pic] } : { kind: 'hanzi', chars: [word] },
    options: choose(rng, answer, pool, optCount(lv)),
    answer: `p${ini}`,
    hint: lv >= 4
      ? say([ini === 'n' || ini === 'l' ? 'hint_nasal_n' : 'hint_flat_curl'],
        ini === 'n' || ini === 'l' ? '捏住鼻子读一读,读不出来的那个是鼻音' : '舌头平放还是翘起来,慢慢读一读')
      : say(['hint_say_slow'], `慢慢读一遍:${word}`),
    explain: say([`han_${word}`, 'initial_is', `py_${ini}`], `${word} 的声母是 ${ini}`),
    distractorTags: lv >= 4 ? ['b/d 镜像', '平翘舌混淆', '鼻边音混淆'] : ['声母形近混淆'],
  };
}

// ══════════════════════════ py.vowel 单韵母与四声 ══════════════════════════

function vowelItem(rng: Rng, seq: number, lv: Level): Omit<Item, 'id' | 'skill' | 'level'> {
  const pool = lv === 1 ? ['a', 'o', 'e'] : lv === 2 ? ['i', 'u', 'ü'] : VOWELS;
  const base = rot(pool, seq);
  const vOpt = (v: string): Option => ({
    id: `p${v}`, text: v, voice: say([`py_${v}`], FINAL_SOUND[v] ?? v),
  });

  // L4 四声辨认
  if (lv === 4) {
    const t = (seq % 4) + 1;
    const marked = markTone(base, t);
    return {
      kind: 'choice',
      stem: say(['q_which_is', `tone_${t}`], `哪个是${TONE_NAME[t - 1]}?`),
      visual: { kind: 'emojiRow', cells: [VOWEL_PIC[base]] },
      options: rng.shuffle([1, 2, 3, 4].map((k) => {
        const m = markTone(base, k);
        return { id: `p${m}`, text: m, voice: say([`py_${base}`, `tone_${k}`], m) };
      })),
      answer: `p${marked}`,
      hint: say(['hint_tone_gesture'], '一声平,二声扬,三声拐弯,四声降'),
      explain: say(['this_is_tone', `tone_${t}`], `${marked} 是${TONE_NAME[t - 1]}`),
      distractorTags: ['二三声混淆'],
    };
  }

  // L5 逆向:看带调韵母,说第几声
  if (lv === 5) {
    const t = (seq % 4) + 1;
    const marked = markTone(base, t);
    return {
      kind: 'choice',
      stem: say(['q_which_tone'], '这是第几声?'),
      visual: { kind: 'pinyin', syllables: [marked], highlight: 'tone' },
      options: rng.shuffle([1, 2, 3, 4].map(tOpt)),
      answer: `t${t}`,
      hint: say(['hint_tone_gesture'], '一声平,二声扬,三声拐弯,四声降'),
      explain: say(['explain_tone_is', `tone_${t}`], `它是${TONE_NAME[t - 1]}`),
      distractorTags: ['二三声混淆', '一声四声混淆'],
    };
  }

  // L6 混合:听韵母 + 辨调
  if (lv === 6) {
    const t = rng.pick([2, 3]);
    const marked = markTone(base, t);
    return {
      kind: 'choice',
      stem: say([`py_${base}`, 'q_which_is', `tone_${t}`], `${FINAL_SOUND[base]} 的${TONE_NAME[t - 1]}是哪个?`),
      options: rng.shuffle([1, 2, 3, 4].map((k) => {
        const m = markTone(base, k);
        return { id: `p${m}`, text: m, voice: say([`py_${base}`, `tone_${k}`], m) };
      })),
      answer: `p${marked}`,
      hint: say(['hint_tone_gesture'], '二声往上扬,三声先下再上'),
      explain: say(['this_is_tone', `tone_${t}`], `${marked} 是${TONE_NAME[t - 1]}`),
      distractorTags: ['二三声混淆'],
    };
  }

  const others = pool.filter((v) => v !== base).map(vOpt);
  return {
    kind: 'choice',
    stem: say(['q_find_vowel_prefix', `py_${base}`], `找出韵母 ${base}`),
    visual: lv <= 2 ? { kind: 'emojiRow', cells: [VOWEL_PIC[base]] } : undefined,
    options: choose(rng, vOpt(base), others, optCount(lv)),
    answer: `p${base}`,
    hint: say(['hint_mouth_shape'], '看看嘴巴的形状,再读一读'),
    explain: say(['this_is', `py_${base}`], `这个就是 ${base}`),
    distractorTags: ['单韵母形近混淆'],
  };
}

// ══════════════════════════ py.final 24 韵母 ══════════════════════════

const FINAL_L1 = ['ai', 'ei', 'ui', 'ao', 'ou', 'iu'];
const FINAL_L2 = ['ie', 'üe', 'er'];
const FINAL_L3 = ['an', 'en', 'in', 'un', 'ün'];
const FINAL_L4 = ['ang', 'eng', 'ing', 'ong'];

function finalItem(rng: Rng, seq: number, lv: Level): Omit<Item, 'id' | 'skill' | 'level'> {
  const fOpt = (f: string): Option => ({
    id: `p${f}`, text: f, voice: say([`py_${f}`], FINAL_SOUND[f] ?? f),
  });
  const group = CONFUSE_FINALS.find((g) => g.includes('an')) ?? [];

  // L5 给字选韵母 / L6 前后鼻辨析
  if (lv >= 5) {
    let target: string;
    let h: Hanzi;
    if (lv === 5) {
      target = rot(FINALS, seq, 20);
      h = rot(BY_FINAL[target] ?? FINAL_POOL, seq);
    } else {
      const pair = rot(CONFUSE_FINALS, seq);
      target = pair[rng.int(0, pair.length - 1)];
      h = rot(BY_FINAL[target] ?? FINAL_POOL, seq);
    }
    const conf = CONFUSE_FINALS.filter((g) => g.includes(target)).flat().filter((f) => f !== target);
    const pool = [...conf, ...FINALS.filter((f) => f !== target)].map(fOpt);
    return {
      kind: 'choice',
      stem: say([`han_${h.char}`, 'q_final_of'], `${h.char} 的韵母是哪个?`),
      visual: lv === 5 ? hanziVisual(h.char, 2) : hanziVisual(h.char, 3),
      options: choose(rng, fOpt(target), pool, 4),
      answer: `p${target}`,
      hint: say(['hint_nasal_tail'], '舌尖顶上牙是前鼻音,嘴巴张开是后鼻音'),
      explain: say([`han_${h.char}`, 'explain_final_is', `py_${target}`], `${h.char} 的韵母是 ${target}`),
      distractorTags: ['前后鼻音混淆', '复韵母混淆'],
    };
  }

  const pool = lv === 1 ? FINAL_L1 : lv === 2 ? FINAL_L2 : lv === 3 ? FINAL_L3 : FINAL_L4;
  const target = rot(pool, seq);
  const [pic, word] = PIC_OF_FINAL[target];
  const conf = CONFUSE_FINALS.filter((g) => g.includes(target)).flat().filter((f) => f !== target);
  const near = [...conf, ...pool.filter((f) => f !== target)];
  const far = FINALS.filter((f) => f !== target && !conf.includes(f));
  const cands = (lv <= 2 ? [...far, ...near] : [...near, ...far]).map(fOpt);

  // L3 纯符号听音找韵母
  if (lv === 3) {
    return {
      kind: 'choice',
      stem: say(['q_find_vowel_prefix', `py_${target}`], `找出韵母 ${target}`),
      options: choose(rng, fOpt(target), cands, 4),
      answer: `p${target}`,
      hint: say(['hint_nasal_tail'], '听听尾巴:舌尖顶上牙是前鼻音'),
      explain: say(['this_is', `py_${target}`], `这个就是 ${target}`),
      distractorTags: ['前后鼻音混淆'],
    };
  }

  void group;
  return {
    kind: 'choice',
    stem: say([`han_${word}`, 'q_final_of'], `${word} 的韵母是哪个?`),
    visual: lv <= 2 ? { kind: 'emojiRow', cells: [pic] } : hanziVisual(word, 3),
    options: choose(rng, fOpt(target), cands, optCount(lv)),
    answer: `p${target}`,
    hint: lv === 4
      ? say(['hint_nasal_tail'], '嘴巴张开,声音从后面出来,是后鼻音')
      : say(['hint_say_slow'], `慢慢读一遍:${word}`),
    explain: say([`han_${word}`, 'explain_final_is', `py_${target}`], `${word} 的韵母是 ${target}`),
    distractorTags: lv === 4 ? ['前后鼻音混淆'] : ['复韵母混淆'],
  };
}

// ══════════════════════════ py.whole 16 整体认读 ══════════════════════════

const WHOLE_L1 = ['zhi', 'chi', 'shi', 'ri'];
const WHOLE_L2 = ['zi', 'ci', 'si'];
const WHOLE_L3 = ['yi', 'wu', 'yu'];
const WHOLE_L4 = ['ye', 'yue', 'yuan'];
const WHOLE_L5 = ['yin', 'yun', 'ying'];

function wholeItem(rng: Rng, seq: number, lv: Level): Omit<Item, 'id' | 'skill' | 'level'> {
  const pool = lv === 1 ? WHOLE_L1 : lv === 2 ? WHOLE_L2 : lv === 3 ? WHOLE_L3
    : lv === 4 ? WHOLE_L4 : lv === 5 ? WHOLE_L5 : ALL_WHOLE;
  const target = rot(pool, seq);
  const ch = WHOLE_CHAR[target];
  const h = HANZI_MAP[ch];
  const wOpt2 = (w: string): Option => ({
    id: `p${w}`, text: w, voice: say([`py_${w}`], FINAL_SOUND[w] ?? CHAR_BY_PLAIN[w] ?? w),
  });

  // L6 整体认读 ↔ 可拼读 辨析
  if (lv === 6) {
    const askWhole = rng.bool();
    if (askWhole) {
      const others = blendableLike(target, rng).slice(0, 6);
      const pool2 = others.length >= 3 ? others : NON_WHOLE.map((x) => x.syllable.plain);
      return {
        kind: 'choice',
        stem: say(['q_whole_pick'], '哪个音节不用拼,直接读出来?'),
        options: choose(rng, wOpt2(target), rng.shuffle(pool2).map(wOpt2), 4),
        answer: `p${target}`,
        hint: say(['hint_whole'], '整体认读音节不用拼,一口读出来'),
        explain: say([`py_${target}`, 'explain_whole'], `${target} 是整体认读音节,不用拼`),
        distractorTags: ['整体认读与拼读混淆'],
      };
    }
    const odd = rot(NON_WHOLE, seq, 7);
    const wholes = rng.sample(ALL_WHOLE.filter((w) => w !== odd.syllable.plain), 5);
    return {
      kind: 'choice',
      stem: say(['q_blend_pick'], '哪个音节要拼一拼才能读?'),
      options: choose(rng, wOpt2(odd.syllable.plain), wholes.map(wOpt2), 4),
      answer: `p${odd.syllable.plain}`,
      hint: say(['hint_whole'], '整体认读一口读出来,别的要拼'),
      explain: say([`han_${odd.char}`, 'explain_blend_needed'], `${odd.syllable.plain} 要拼一拼才能读`),
      distractorTags: ['整体认读与拼读混淆'],
    };
  }

  // L3 听音选音节
  if (lv === 3) {
    const others = ALL_WHOLE.filter((w) => w !== target).map(wOpt2);
    return {
      kind: 'choice',
      stem: say([`py_${target}`, 'q_which_syllable'], `${CHAR_BY_PLAIN[target]},是哪个音节?`),
      options: choose(rng, wOpt2(target), others, 4),
      answer: `p${target}`,
      hint: say(['hint_whole'], '整体认读音节不用拼,一口读出来'),
      explain: say(['this_is', `py_${target}`], `这个就是 ${target}`),
      distractorTags: ['整体认读形近混淆'],
    };
  }

  // L1/L2/L4/L5 看字选音节,干扰是「形似但要拼读」的音节
  const lookalike = blendableLike(target, rng);
  const cands = [...lookalike, ...ALL_WHOLE.filter((w) => w !== target)].map(wOpt2);
  return {
    kind: 'choice',
    stem: say(['q_char_read'], '这个字读什么?'),
    visual: supportVisual(h, lv, false),
    options: choose(rng, wOpt2(target), cands, optCount(lv)),
    answer: `p${target}`,
    hint: say(['hint_whole'], '它不用拼,一口读出来'),
    explain: say([`han_${ch}`, 'explain_read', `py_${target}`], `${ch} 读 ${target},是整体认读音节`),
    distractorTags: ['整体认读与拼读混淆', '声调错'],
  };
}

// ══════════════════════════ py.tone 声调与标调 ══════════════════════════

function toneItem(rng: Rng, seq: number, lv: Level): Omit<Item, 'id' | 'skill' | 'level'> {
  // L1/L2 四声辨认
  if (lv <= 2) {
    const base = rot(VOWELS, seq, (lv - 1) * 2);
    const t = (seq % 4) + 1;
    const ks = lv === 1 ? [1, 4] : [1, 2, 3];
    const use = ks.includes(t) ? ks : [t, ...ks].slice(0, lv === 1 ? 2 : 3);
    const marked = markTone(base, t);
    return {
      kind: 'choice',
      stem: say(['q_which_is', `tone_${t}`], `哪个是${TONE_NAME[t - 1]}?`),
      visual: { kind: 'emojiRow', cells: [VOWEL_PIC[base]] },
      options: rng.shuffle(use.map((k) => {
        const m = markTone(base, k);
        return { id: `p${m}`, text: m, voice: say([`py_${base}`, `tone_${k}`], m) };
      })),
      answer: `p${marked}`,
      hint: say(['hint_tone_gesture'], '一声平,二声扬,三声拐弯,四声降'),
      explain: say(['this_is_tone', `tone_${t}`], `${marked} 是${TONE_NAME[t - 1]}`),
      distractorTags: ['二三声混淆', '一声四声混淆'],
    };
  }

  // L3 给字选声调
  if (lv === 3) {
    const h = rot(TONED, seq);
    return {
      kind: 'choice',
      stem: say([`han_${h.char}`, 'q_which_tone'], `${h.char} 是第几声?`),
      visual: hanziVisual(h.char, 3),
      options: rng.shuffle([1, 2, 3, 4].map(tOpt)),
      answer: `t${h.syllable.tone}`,
      hint: say(['hint_tone_gesture'], '用手比一比:平、扬、拐弯、降'),
      explain: say([`han_${h.char}`, 'explain_tone_is', `tone_${h.syllable.tone}`],
        `${h.char} 读 ${h.pinyin},是${TONE_NAME[h.syllable.tone - 1]}`),
      distractorTags: ['二三声混淆'],
    };
  }

  // L4 标调位置:帽子戴在哪个字母上
  if (lv === 4) {
    const h = rot(CARRIER_POOL, seq);
    const carrier = toneCarrier(h) ?? 'a';
    const vowels = [...new Set([...h.syllable.plain].filter((c) => VOWEL_SET.includes(c)))];
    const letters = [...vowels, ...(h.syllable.initial ? [h.syllable.initial] : [])];
    const lOpt = (l: string): Option => ({ id: `p${l}`, text: l });
    return {
      kind: 'choice',
      stem: say(['q_tone_hat'], '声调帽子戴在哪个字母上?'),
      visual: { kind: 'pinyin', syllables: [h.pinyin], highlight: 'tone' },
      options: choose(rng, lOpt(carrier), letters.filter((l) => l !== carrier).map(lOpt), Math.min(4, letters.length)),
      answer: `p${carrier}`,
      hint: say(['hint_tone_rule'], '有啊找啊,没啊找喔鹅,衣乌并列标在后'),
      explain: say(['explain_hat_on', `w_${carrier}`], `帽子戴在 ${carrier} 上`),
      distractorTags: ['标调位置错', '给声母标调'],
    };
  }

  // L5 标调规则:给无调音节标调,选对的
  if (lv === 5) {
    const h = rot(CARRIER_POOL, seq, 13);
    const plain = h.syllable.plain;
    const t = h.syllable.tone;
    const correct = markTone(plain, t);
    const bad = wrongMarks(plain, t);
    const extra = [1, 2, 3, 4].filter((k) => k !== t).map((k) => markTone(plain, k));
    return {
      kind: 'choice',
      stem: say(['q_tone_mark', `tone_${t}`], `${plain} 标${TONE_NAME[t - 1]},哪个是对的?`),
      visual: { kind: 'pinyin', syllables: [plain] },
      options: choose(rng, pOpt(correct), [...bad, ...extra].map(pOpt), 4),
      answer: `p${correct}`,
      hint: say(['hint_tone_rule'], '有啊找啊,没啊找喔鹅,衣乌并列标在后'),
      explain: say(['explain_hat_on', `w_${toneCarrier(h) ?? 'a'}`], `正确的是 ${correct},帽子戴在 ${toneCarrier(h)} 上`),
      distractorTags: ['标调位置错', '声调错'],
    };
  }

  // L6 i u 并列标后 + 轻声
  if (seq % 3 === 0) {
    const n = rot(NEUTRAL, seq);
    const others = rng.sample(TONED, 6).map((h) => cOpt(h.char));
    return {
      kind: 'choice',
      stem: say(['q_neutral'], '哪个字读轻声?'),
      options: choose(rng, cOpt(n.char), others, 4),
      answer: `c${n.char}`,
      hint: say(['hint_neutral'], '轻声轻轻的短短的,不标调'),
      explain: say([`han_${n.char}`, 'explain_neutral'], `${n.char} 读轻声,不标调`),
      distractorTags: ['轻声与一声混淆'],
    };
  }
  const h = rot(IU_UI, seq);
  const plain = h.syllable.plain;
  const t = h.syllable.tone;
  const correct = markTone(plain, t);
  return {
    kind: 'choice',
    stem: say(['q_tone_mark', `tone_${t}`], `${plain} 标${TONE_NAME[t - 1]},哪个是对的?`),
    visual: { kind: 'pinyin', syllables: [plain] },
    options: choose(rng, pOpt(correct), wrongMarks(plain, t).map(pOpt), 4),
    answer: `p${correct}`,
    hint: say(['hint_iu_back'], '衣和乌并排站,帽子戴在后面那个'),
    explain: say(['explain_hat_on', `w_${toneCarrier(h) ?? 'u'}`], `正确的是 ${correct},衣乌并列标在后`),
    distractorTags: ['iu/ui 标调位置错'],
  };
}

// ══════════════════════════ py.blend 两拼 / 三拼 / jqx+ü ══════════════════════════

function blendItem(rng: Rng, seq: number, lv: Level): Omit<Item, 'id' | 'skill' | 'level'> {
  // L4 j q x + ü 去点
  if (lv === 4) {
    const h = rot(JQX_U, seq);
    const s = h.syllable;
    const rest = s.final.slice(1);
    const correct = s.plain;
    const forget = s.initial + 'ü' + rest;
    const wrongFinal = s.initial + (rest ? 'i' + rest : 'i');
    const cands = [forget, wrongFinal, ...blendDistractors(h, rng)].map(pOpt);
    return {
      kind: 'choice',
      stem: say(['q_blend_jqx'], '拼一拼,两点要去掉,读什么?'),
      visual: { kind: 'slots', labels: [s.initial, 'ü' + rest] },
      options: choose(rng, pOpt(correct), cands, 4),
      answer: `p${correct}`,
      hint: say(['hint_jqx'], '基欺希遇到迂,两点要去掉'),
      explain: say(['explain_jqx', `han_${h.char}`], `两点去掉了,写成 ${correct},像 ${h.char} 的读音`),
      distractorTags: ['jqx+ü 忘去点', '韵母错'],
    };
  }

  // L5 逆向补全:缺声母 / 缺介母
  if (lv === 5) {
    const three = rot(THREE_CLEAN, seq, 5);
    const s = three.syllable;
    if (s.medial) {
      const tail = s.final.slice(1);
      const meds = ['i', 'u', 'ü'].filter((m) => m !== s.medial);
      return {
        kind: 'choice',
        stem: say([`han_${three.char}`, 'q_missing_medial'], `「${three.char}」的拼音中间少了哪个音?`),
        visual: { kind: 'slots', labels: [s.initial, '□', tail] },
        options: choose(rng,
          { id: `p${s.medial}`, text: s.medial, voice: say([`py_${s.medial}`], FINAL_SOUND[s.medial]) },
          meds.map((m) => ({ id: `p${m}`, text: m, voice: say([`py_${m}`], FINAL_SOUND[m]) })),
          3),
        answer: `p${s.medial}`,
        hint: say(['hint_three_part'], '声母轻,介母快,韵母响'),
        explain: say([`han_${three.char}`, 'explain_three'], `${three.char} 是 ${s.initial}-${s.medial}-${tail} 三个音拼起来`),
        distractorTags: ['介母错'],
      };
    }
    const two = rot(TWO_PART, seq, 3);
    const ts = two.syllable;
    const cands = CONFUSE_INITIALS.filter((g) => g.includes(ts.initial)).flat()
      .filter((i) => i !== ts.initial);
    const pool = [...cands, ...INITIALS.filter((i) => i !== ts.initial)].map(
      (i) => ({ id: `p${i}`, text: i, voice: say([`py_${i}`], INITIAL_SOUND[i]) }),
    );
    return {
      kind: 'choice',
      stem: say([`han_${two.char}`, 'q_missing_initial'], `「${two.char}」的拼音前面少了哪个声母?`),
      visual: { kind: 'slots', labels: ['□', ts.final] },
      options: choose(rng,
        { id: `p${ts.initial}`, text: ts.initial, voice: say([`py_${ts.initial}`], INITIAL_SOUND[ts.initial]) },
        pool, 4),
      answer: `p${ts.initial}`,
      hint: say(['hint_syllable_parts'], '先读声母,再读韵母,连起来'),
      explain: say([`han_${two.char}`, 'initial_is', `py_${ts.initial}`], `${two.char} 的声母是 ${ts.initial}`),
      distractorTags: ['声母错', '平翘舌混淆'],
    };
  }

  // L3 三拼 / L6 混合
  if (lv === 3 || lv === 6) {
    const useJqx = lv === 6 && seq % 3 === 0;
    const h = useJqx ? rot(JQX_U, seq, 2) : rot(THREE_CLEAN, seq, lv === 6 ? 9 : 0);
    const s = h.syllable;
    const labels = s.threePart && s.medial
      ? [s.initial, s.medial, s.final.slice(1)]
      : [s.initial, writtenFinal(s.final, s.initial)];
    const cands = blendDistractors(h, rng).map(pOpt);
    return {
      kind: 'choice',
      stem: say([s.threePart ? 'q_blend3' : 'q_blend2'],
        s.threePart ? '三个音拼起来,读什么?' : '拼一拼,读什么?'),
      visual: { kind: 'slots', labels },
      options: choose(rng, pOpt(s.plain), cands, 4),
      answer: `p${s.plain}`,
      hint: say([s.threePart ? 'hint_three_part' : 'hint_blend'],
        s.threePart ? '声母轻,介母快,韵母响' : '前面的音轻又短,后面的音响又亮'),
      explain: say([`han_${h.char}`, 'explain_three'], `${labels.join('-')} 拼起来是 ${s.plain},像 ${h.char} 的读音`),
      distractorTags: ['丢介母', '声母错', '韵母错'],
    };
  }

  // L1/L2 两拼
  const simple = TWO_PART.filter((h) => h.syllable.final.length === 1);
  const h = lv === 1 ? rot(simple, seq) : rot(TWO_PART, seq);
  const s = h.syllable;
  const cands = blendDistractors(h, rng).map(pOpt);
  return {
    kind: 'choice',
    stem: say(['q_blend2'], '拼一拼,读什么?'),
    visual: { kind: 'slots', labels: [s.initial, s.final] },
    options: choose(rng, pOpt(s.plain), cands, optCount(lv)),
    answer: `p${s.plain}`,
    hint: say(['hint_blend'], '前面的音轻又短,后面的音响又亮'),
    explain: say([`han_${h.char}`, 'explain_read', `w_${s.plain}`], `${s.initial} 和 ${s.final} 拼起来是 ${s.plain}`),
    distractorTags: ['声母错', '韵母错'],
  };
}

// ══════════════════════════ py.syllable 音节词 ══════════════════════════

function syllableItem(rng: Rng, seq: number, lv: Level): Omit<Item, 'id' | 'skill' | 'level'> {
  const h = HANZI[(seq * 17 + (lv - 1) * 29) % HANZI.length];
  const pic = HANZI_EMOJI[h.char];

  // L2 音节 → 图
  if (lv === 2 && pic) {
    const others = rng.shuffle(
      HANZI.filter((x) => HANZI_EMOJI[x.char] && HANZI_EMOJI[x.char] !== pic),
    ).slice(0, 6);
    return {
      kind: 'choice',
      stem: say([`han_${h.char}`, 'q_syl_pic'], `${h.pinyin} 说的是哪幅图?`),
      visual: { kind: 'pinyin', syllables: [h.pinyin] },
      options: choose(rng, eOpt(pic), others.map((x) => eOpt(HANZI_EMOJI[x.char])), 3),
      answer: `e${pic}`,
      hint: say(['hint_say_slow'], `慢慢读一遍:${h.pinyin}`),
      explain: say([`han_${h.char}`, 'this_char_is', `han_${h.char}`], `${h.pinyin} 就是「${h.char}」`),
      distractorTags: ['音节与字义对不上'],
    };
  }

  // L4 补全音节
  if (lv === 4 && h.syllable.initial && !h.syllable.whole) {
    const s = h.syllable;
    const dropFinal = rng.bool();
    if (dropFinal) {
      const conf = CONFUSE_FINALS.filter((g) => g.includes(s.final)).flat().filter((f) => f !== s.final);
      const wf = writtenFinal(s.final, s.initial);
      const pool = [...conf.map((f) => writtenFinal(f, s.initial)), ...FINALS.filter((f) => f !== s.final)]
        .map((f) => ({ id: `p${f}`, text: f, voice: say([`py_${f}`], FINAL_SOUND[f] ?? f) }));
      return {
        kind: 'choice',
        stem: say([`han_${h.char}`, 'q_final_missing'], `「${h.char}」的拼音后面少了哪个韵母?`),
        visual: { kind: 'slots', labels: [s.initial, '□'] },
        options: choose(rng,
          { id: `p${wf}`, text: wf, voice: say([`py_${s.final}`], FINAL_SOUND[s.final] ?? wf) },
          pool, 4),
        answer: `p${wf}`,
        hint: say(['hint_syllable_parts'], '先读声母,再读韵母,连起来'),
        explain: say([`han_${h.char}`, 'explain_final_is', `py_${s.final}`], `${h.char} 的韵母是 ${s.final}`),
        distractorTags: ['前后鼻音混淆', '韵母错'],
      };
    }
    const conf = CONFUSE_INITIALS.filter((g) => g.includes(s.initial)).flat().filter((i) => i !== s.initial);
    const pool = [...conf, ...INITIALS.filter((i) => i !== s.initial)].map(
      (i) => ({ id: `p${i}`, text: i, voice: say([`py_${i}`], INITIAL_SOUND[i]) }),
    );
    return {
      kind: 'choice',
      stem: say([`han_${h.char}`, 'q_missing_initial'], `「${h.char}」的拼音前面少了哪个声母?`),
      visual: { kind: 'slots', labels: ['□', writtenFinal(s.final, s.initial)] },
      options: choose(rng,
        { id: `p${s.initial}`, text: s.initial, voice: say([`py_${s.initial}`], INITIAL_SOUND[s.initial]) },
        pool, 4),
      answer: `p${s.initial}`,
      hint: say(['hint_syllable_parts'], '先读声母,再读韵母,连起来'),
      explain: say([`han_${h.char}`, 'initial_is', `py_${s.initial}`], `${h.char} 的声母是 ${s.initial}`),
      distractorTags: ['平翘舌混淆', '声母错'],
    };
  }

  // L3/L6 字 → 音节
  if (lv === 3 || lv === 6) {
    const cands = confusePinyins(h).map(pOpt);
    const more = confuseChars(h, rng, lv === 6).map((x) => pOpt(x.pinyin));
    return {
      kind: 'choice',
      stem: say(['q_char_read'], '这个字读什么?'),
      visual: hanziVisual(h.char, lv === 3 ? 3 : 4),
      options: choose(rng, pOpt(h.pinyin), [...cands, ...more], 4),
      answer: `p${h.pinyin}`,
      hint: say(['hint_say_slow'], `慢慢读一遍:${h.char}`),
      explain: say([`han_${h.char}`, 'explain_read', `han_${h.char}`], `${h.char} 读 ${h.pinyin}`),
      distractorTags: ['声调错', '前后鼻音混淆', '平翘舌混淆'],
    };
  }

  // L1/L2/L5 音节 → 字
  const near = lv >= 5;
  const cands = confuseChars(h, rng, near).map((x) => cOpt(x.char));
  return {
    kind: 'choice',
    stem: say([`han_${h.char}`, 'q_syl_char'], `${h.pinyin} 是哪个字?`),
    visual: lv === 1 && pic
      ? { kind: 'emojiRow', cells: [pic] }
      : { kind: 'pinyin', syllables: [h.pinyin] },
    options: choose(rng, cOpt(h.char), cands, optCount(lv)),
    answer: `c${h.char}`,
    hint: say(['hint_say_slow'], `慢慢读一遍:${h.pinyin}`),
    explain: say([`han_${h.char}`, 'this_char_is', `han_${h.char}`], `${h.pinyin} 就是「${h.char}」`),
    distractorTags: near ? ['同音异调混淆', '形近字混淆'] : ['字音对不上'],
  };
}

// ══════════════════════════ han.freq 500 字(7 种题型 × 6 阶) ══════════════════════════

type HanVariant = (rng: Rng, lv: Level, h: Hanzi, seq: number) => Omit<Item, 'id' | 'skill' | 'level'>;

/** A 看字选拼音(L5 逆向:看拼音选字) */
const varCharToPinyin: HanVariant = (rng, lv, h, seq) => {
  void seq;
  const cands = confusePinyins(h).map(pOpt);
  const more = confuseChars(h, rng, lv >= 3).map((x) => pOpt(x.pinyin));
  if (lv === 5) {
    const chars = confuseChars(h, rng, true).map((x) => cOpt(x.char));
    return {
      kind: 'choice',
      stem: say([`han_${h.char}`, 'q_read_find_char'], `哪个字读 ${h.pinyin}?`),
      visual: { kind: 'pinyin', syllables: [h.pinyin] },
      options: choose(rng, cOpt(h.char), chars, 4),
      answer: `c${h.char}`,
      hint: say(['hint_syllable_parts'], '先读声母,再读韵母,连起来'),
      explain: say([`han_${h.char}`, 'explain_read', `han_${h.char}`], `${h.char} 读 ${h.pinyin}`),
      distractorTags: ['同音异调混淆', '形近字混淆'],
    };
  }
  return {
    kind: 'choice',
    stem: say(['q_char_read'], '这个字读什么?'),
    visual: supportVisual(h, lv, false),
    options: choose(rng, pOpt(h.pinyin), [...cands, ...more], optCount(lv)),
    answer: `p${h.pinyin}`,
    hint: say(['hint_say_slow'], '慢慢读一遍,先读声母再读韵母'),
    explain: say([`han_${h.char}`, 'explain_read', `han_${h.char}`], `${h.char} 读 ${h.pinyin}`),
    distractorTags: lv >= 4 ? ['声调错', '前后鼻音混淆', '平翘舌混淆'] : ['声调错'],
  };
};

/** B 看拼音选字(L5 逆向:看字选拼音) */
const varPinyinToChar: HanVariant = (rng, lv, h, seq) => {
  void seq;
  if (lv === 5) {
    const cands = confusePinyins(h).map(pOpt);
    return {
      kind: 'choice',
      stem: say(['q_char_read'], '这个字读什么?'),
      visual: hanziVisual(h.char, 4),
      options: choose(rng, pOpt(h.pinyin), cands, 4),
      answer: `p${h.pinyin}`,
      hint: say(['hint_syllable_parts'], '先读声母,再读韵母,连起来'),
      explain: say([`han_${h.char}`, 'explain_read', `han_${h.char}`], `${h.char} 读 ${h.pinyin}`),
      distractorTags: ['声调错', '平翘舌混淆'],
    };
  }
  const cands = confuseChars(h, rng, lv >= 3).map((x) => cOpt(x.char));
  return {
    kind: 'choice',
    stem: say([`han_${h.char}`, 'q_read_find_char'], `哪个字读 ${h.pinyin}?`),
    visual: lv <= 2 && HANZI_EMOJI[h.char]
      ? { kind: 'emojiRow', cells: [HANZI_EMOJI[h.char]] }
      : { kind: 'pinyin', syllables: [h.pinyin] },
    options: choose(rng, cOpt(h.char), cands, optCount(lv)),
    answer: `c${h.char}`,
    hint: say(['hint_say_slow'], `慢慢读一遍:${h.pinyin}`),
    explain: say([`han_${h.char}`, 'this_char_is', `han_${h.char}`], `${h.pinyin} 就是「${h.char}」`),
    distractorTags: lv >= 3 ? ['同音异调混淆', '形近字混淆'] : ['字音对不上'],
  };
};

/** C 听读音选字(L5 逆向:看字选读音) */
const varListenToChar: HanVariant = (rng, lv, h, seq) => {
  void seq;
  if (lv === 5) {
    const cands = confusePinyins(h).map(pOpt);
    return {
      kind: 'choice',
      stem: say([`han_${h.char}`, 'q_char_read'], `${h.char} 读什么?`),
      visual: hanziVisual(h.char, 4),
      options: choose(rng, pOpt(h.pinyin), cands, 4),
      answer: `p${h.pinyin}`,
      hint: say(['hint_say_slow'], `慢慢读一遍:${h.char}`),
      explain: say([`han_${h.char}`, 'explain_read', `han_${h.char}`], `${h.char} 读 ${h.pinyin}`),
      distractorTags: ['声调错', '前后鼻音混淆'],
    };
  }
  const cands = confuseChars(h, rng, lv >= 3).map((x) => cOpt(x.char));
  return {
    kind: 'choice',
    stem: say(['q_listen_find_char', `han_${h.char}`], `听一听,哪个字读 ${h.char}?`),
    visual: lv <= 2 && HANZI_EMOJI[h.char] ? { kind: 'emojiRow', cells: [HANZI_EMOJI[h.char]] } : undefined,
    options: choose(rng, cOpt(h.char), cands, optCount(lv)),
    answer: `c${h.char}`,
    hint: say(['hint_say_slow'], '再听一遍,嘴巴跟着动一动'),
    explain: say([`han_${h.char}`, 'this_char_is', `han_${h.char}`], `这个读音就是「${h.char}」`),
    distractorTags: lv >= 3 ? ['同音异调混淆', '平翘舌混淆'] : ['字音对不上'],
  };
};

/** D 找一模一样的字(形近干扰)(L5 逆向:给读音在形近组里选字) */
const varMatchChar: HanVariant = (rng, lv, h, seq) => {
  void seq;
  const group = CONFUSE_HANZI.find((g) => g.includes(h.char));
  const shape = (group ?? []).filter((c) => c !== h.char && HANZI_MAP[c]?.pinyin !== h.pinyin);
  const near = confuseChars(h, rng, true).map((x) => x.char);
  const cands = [...shape, ...near].map(cOpt);
  if (lv === 5) {
    return {
      kind: 'choice',
      stem: say([`han_${h.char}`, 'q_read_find_char'], `哪个字读 ${h.pinyin}?`),
      options: choose(rng, cOpt(h.char), cands, 4),
      answer: `c${h.char}`,
      hint: say(['hint_compare_stroke'], '一笔一笔比一比,哪里不一样'),
      explain: say([`han_${h.char}`, 'this_char_is', `han_${h.char}`], `${h.pinyin} 就是「${h.char}」`),
      distractorTags: ['形近字混淆'],
    };
  }
  return {
    kind: 'choice',
    stem: say(['q_find_same_prefix', `han_${h.char}`, 'q_find_same_suffix'], '找出和上面一模一样的字'),
    visual: { kind: 'chars', cells: [h.char] },
    options: choose(rng, cOpt(h.char), cands, optCount(lv)),
    answer: `c${h.char}`,
    hint: say(['hint_compare_stroke'], '一笔一笔比一比,哪里不一样'),
    explain: say(['this_one_is', `han_${h.char}`], `这个才是「${h.char}」`),
    distractorTags: ['形近字混淆', '笔画漏看'],
  };
};

/** E 同音字辨析(L5 逆向:哪一对读音一样) */
const varHomophone: HanVariant = (rng, lv, h, seq) => {
  const mates = (HOMOPHONES[h.pinyin] ?? []).filter((c) => c !== h.char);
  if (!mates.length) {
    // 这个字没有同音字:退化成看字选拼音,目标字照样出现
    return varCharToPinyin(rng, lv, h, seq);
  }
  const mate = rot(mates, seq);
  const others = confuseChars(h, rng, lv >= 3);
  if (lv === 5) {
    const pairs: Option[] = [];
    const answerId = `w${h.char}${mate}`;
    pairs.push({ id: answerId, text: `${h.char} · ${mate}`, voice: say([`han_${h.char}`, `han_${mate}`], `${h.char} 和 ${mate}`) });
    for (const x of others.slice(0, 6)) {
      pairs.push({
        id: `w${h.char}${x.char}`, text: `${h.char} · ${x.char}`,
        voice: say([`han_${h.char}`, `han_${x.char}`], `${h.char} 和 ${x.char}`),
      });
    }
    return {
      kind: 'choice',
      stem: say(['q_same_pair'], '哪一对读音一样?'),
      options: choose(rng, pairs[0], pairs.slice(1), 4),
      answer: answerId,
      hint: say(['hint_homophone'], '读音一样,字不一样,看看偏旁'),
      explain: say([`han_${h.char}`, `han_${mate}`, 'explain_same_read'], `${h.char} 和 ${mate} 读音一样,都读 ${h.pinyin}`),
      distractorTags: ['同音字与近音字混淆'],
    };
  }
  return {
    kind: 'choice',
    stem: say(['q_find_same_prefix', `han_${h.char}`, 'q_same_read'], `找出和「${h.char}」读音一样的字`),
    visual: hanziVisual(h.char, lv),
    options: choose(rng, cOpt(mate), others.map((x) => cOpt(x.char)), optCount(lv)),
    answer: `c${mate}`,
    hint: say(['hint_homophone'], '读音一样,字不一样,看看偏旁'),
    explain: say([`han_${h.char}`, `han_${mate}`, 'explain_same_read'], `${h.char} 和 ${mate} 都读 ${h.pinyin}`),
    distractorTags: ['同音字与近音字混淆', '声调错'],
  };
};

/** F 哪个读音不一样(目标字是那个「不一样」的) */
const varOddRead: HanVariant = (rng, lv, h, seq) => {
  const groups = HOMO3.filter(([p]) => p !== h.pinyin);
  const [py, chars] = rot(groups, seq, 3);
  const n = lv <= 2 ? 2 : 3;
  const same = rng.sample(chars, n).map(cOpt);
  if (lv === 5) {
    const threeSame = rng.sample(chars, 3).map(cOpt);
    return {
      kind: 'choice',
      stem: say([`han_${chars[0]}`, 'q_odd_read'], `哪个字的读音和 ${py} 不一样?`),
      options: rng.shuffle([cOpt(h.char), ...threeSame]),
      answer: `c${h.char}`,
      hint: say(['hint_homophone'], '读音一样的放一起,不一样的挑出来'),
      explain: say([`han_${h.char}`, 'explain_read', `han_${h.char}`], `别的都读 ${py},只有 ${h.char} 读 ${h.pinyin}`),
      distractorTags: ['同音字与近音字混淆'],
    };
  }
  void py;
  return {
    kind: 'choice',
    stem: say(['q_odd_read'], '哪个字的读音和别的不一样?'),
    visual: lv <= 2 ? { kind: 'pinyin', syllables: [py] } : undefined,
    options: rng.shuffle([cOpt(h.char), ...same]),
    answer: `c${h.char}`,
    hint: say(['hint_homophone'], '先读一读,读音一样的放一起'),
    explain: say([`han_${h.char}`, 'explain_read', `han_${h.char}`],
      `别的都读 ${py},只有 ${h.char} 读 ${h.pinyin}`),
    distractorTags: ['同音字与近音字混淆'],
  };
};

/** G 字音配对(L5 逆向:找出配错的一组) */
const varPairMatch: HanVariant = (rng, lv, h, seq) => {
  void seq;
  const pairOpt = (c: string, p: string): Option => ({
    id: `w${c}_${p}`, text: `${c} ${p}`, voice: say([`han_${c}`], `${c} ${p}`),
  });
  if (lv === 5) {
    const wrongPy = rot(confusePinyins(h), seq);
    const answer = pairOpt(h.char, wrongPy);
    const goods = confuseChars(h, rng, false).slice(0, 6).map((x) => pairOpt(x.char, x.pinyin));
    return {
      kind: 'choice',
      stem: say(['q_pair_wrong'], '哪一组的字和读音配错了?'),
      options: choose(rng, answer, goods, 4),
      answer: answer.id,
      hint: say(['hint_say_slow'], '一组一组慢慢读,听听对不对'),
      explain: say([`han_${h.char}`, 'explain_read', `han_${h.char}`], `${h.char} 应该读 ${h.pinyin},不是 ${wrongPy}`),
      distractorTags: ['声调错', '平翘舌混淆'],
    };
  }
  const wrongPys = confusePinyins(h);
  const cands: Option[] = wrongPys.map((p) => pairOpt(h.char, p));
  for (const x of confuseChars(h, rng, lv >= 3)) cands.push(pairOpt(x.char, h.pinyin));
  return {
    kind: 'choice',
    stem: say(['q_pair_right'], '哪一组的字和读音是对的?'),
    visual: lv <= 2 ? supportVisual(h, lv) : undefined,
    options: choose(rng, pairOpt(h.char, h.pinyin), cands, optCount(lv)),
    answer: `w${h.char}_${h.pinyin}`,
    hint: say(['hint_syllable_parts'], '先读声母,再读韵母,连起来'),
    explain: say([`han_${h.char}`, 'explain_read', `han_${h.char}`], `${h.char} 读 ${h.pinyin}`),
    distractorTags: ['声调错', '字音配错'],
  };
};

const HAN_VARIANTS: HanVariant[] = [
  varCharToPinyin, varPinyinToChar, varListenToChar, varMatchChar,
  varHomophone, varOddRead, varPairMatch,
];

// ══════════════════════════ han.confuse 形近字 ══════════════════════════

function confuseItem(rng: Rng, seq: number, lv: Level): Omit<Item, 'id' | 'skill' | 'level'> {
  const group = rot(CONFUSE_HANZI, seq, (lv - 1) * 3);
  const known = group.filter((c) => HANZI_MAP[c]);
  const target = rot(known.length ? known : group, seq);
  const th = HANZI_MAP[target];
  const others = group.filter((c) => c !== target);
  const fill = th ? confuseChars(th, rng, true).map((x) => x.char) : [];
  const cands = [...others, ...fill].map(cOpt);

  // L5 逆向:听读音,在形近组里选字
  if (lv === 5 && th) {
    return {
      kind: 'choice',
      stem: say(['q_listen_find_char', `han_${target}`], `听一听,哪个字读 ${target}?`),
      options: choose(rng, cOpt(target), cands, 4),
      answer: `c${target}`,
      hint: say(['hint_compare_stroke'], '一笔一笔比一比,哪里不一样'),
      explain: say([`han_${target}`, 'this_char_is', `han_${target}`], `${th.pinyin} 就是「${target}」`),
      distractorTags: ['形近字混淆', '同音异调混淆'],
    };
  }

  // L6 词语里辨形近
  const word = WORD_OF[target];
  if (lv === 6 && word) {
    const labels = [...word].map((c) => (c === target ? '□' : c));
    const diffTone = (c: string) => !HANZI_MAP[c] || !th || HANZI_MAP[c].pinyin !== th.pinyin;
    const worded = others.filter((c) => WORD_OF[c] && diffTone(c));
    const pool = [...worded, ...others.filter(diffTone), ...fill].map(cOpt);
    return {
      kind: 'choice',
      stem: say([`w_${word}`, 'q_word_fill'], `「${word}」里缺了哪个字?`),
      visual: { kind: 'slots', labels },
      options: choose(rng, cOpt(target), pool, 4),
      answer: `c${target}`,
      hint: say(['hint_word'], '读一读,哪个词听起来对'),
      explain: say([`w_${word}`, 'this_char_is', `han_${target}`], `${word} 里用的是「${target}」`),
      distractorTags: ['形近字混淆', '同音字混淆'],
    };
  }

  return {
    kind: 'choice',
    stem: say(['q_find_same_prefix', `han_${target}`, 'q_find_same_suffix'], '找出和上面一模一样的字'),
    visual: { kind: 'hanzi', chars: [target], showPinyin: lv <= 2 && !!th },
    options: choose(rng, cOpt(target), cands, optCount(lv)),
    answer: `c${target}`,
    hint: say(['hint_compare_stroke'], '一笔一笔比一比,哪里不一样'),
    explain: say(['this_one_is', `han_${target}`], `这个才是「${target}」`),
    distractorTags: ['形近字混淆', '笔画漏看'],
  };
}

// ══════════════════════════ han.word 反义词 / 量词 / 组词 ══════════════════════════

function antonymItem(rng: Rng, seq: number, lv: Level, reverse: boolean): Omit<Item, 'id' | 'skill' | 'level'> {
  const [a, b] = rot(ANTONYMS, seq, (lv - 1) * 5);
  const ask = reverse ? b : a;
  const ans = reverse ? a : b;
  const ha = HANZI_MAP[ask];
  const pool = ha ? confuseChars(ha, rng, lv >= 4) : [];
  const flat = ANTONYMS.flat().filter((c) => c !== ask && c !== ans);
  const cands = [...rng.shuffle(flat), ...pool.map((x) => x.char)].map(cOpt);
  return {
    kind: 'choice',
    stem: say([`han_${ask}`, 'q_antonym'], `${ask} 的反义词是哪个?`),
    visual: lv <= 2 && HANZI_EMOJI[ask]
      ? { kind: 'emojiRow', cells: [HANZI_EMOJI[ask]] }
      : hanziVisual(ask, lv),
    options: choose(rng, cOpt(ans), cands, optCount(lv)),
    answer: `c${ans}`,
    hint: say(['hint_antonym'], '想一想意思相反的那个字'),
    explain: say([`han_${ask}`, `han_${ans}`, 'explain_antonym'], `${ask} 和 ${ans} 是反义词`),
    distractorTags: ['反义词不熟', '形近字混淆'],
  };
}

function quantifierItem(rng: Rng, seq: number, lv: Level, reverse: boolean): Omit<Item, 'id' | 'skill' | 'level'> {
  const [q, noun, pic] = rot(QUANTIFIERS, seq, (lv - 1) * 3);
  const cls = QUANT_CLASS.find((g) => g.includes(q)) ?? [];
  const near = cls.filter((x) => x !== q && !(noun === '羊' && x === '只'));
  const far = QUANTIFIERS.map((x) => x[0]).filter((x) => x !== q && !near.includes(x) && !(noun === '羊' && x === '只'));

  if (reverse) {
    const others = QUANTIFIERS.filter((x) => x[0] !== q && !(q === '只' && x[1] === '羊'));
    return {
      kind: 'choice',
      stem: say([`han_一`, `han_${q}`, 'q_quant_thing'], `一${q}说的是哪一个?`),
      options: choose(rng, eOpt(pic), rng.shuffle(others).map((x) => eOpt(x[2])), 4),
      answer: `e${pic}`,
      hint: say(['hint_quantifier'], '想想平时怎么说:一头牛,一匹马'),
      explain: say(['explain_quant', `han_一`, `han_${q}`, `han_${noun}`], `我们说一${q}${noun}`),
      distractorTags: ['量词搭配不熟'],
    };
  }
  return {
    kind: 'choice',
    stem: say([`han_一`, 'q_quant_fill', `han_${noun}`], `一□${noun},中间填哪个字?`),
    visual: lv <= 2 ? { kind: 'emojiRow', cells: [pic] } : { kind: 'slots', labels: ['一', '□', noun] },
    options: choose(rng, cOpt(q), [...near, ...far].map(cOpt), optCount(lv)),
    answer: `c${q}`,
    hint: say(['hint_quantifier'], '想想平时怎么说:一头牛,一匹马'),
    explain: say(['explain_quant', `han_一`, `han_${q}`, `han_${noun}`], `我们说一${q}${noun}`),
    distractorTags: ['量词搭配不熟'],
  };
}

function wordItem(rng: Rng, seq: number, lv: Level): Omit<Item, 'id' | 'skill' | 'level'> {
  const group = rot(WORD_GROUPS, seq, (lv - 1) * 2);
  const usable = group.filter((c) => WORD_OF[c]);
  const target = rot(usable, seq);
  const word = WORD_OF[target];
  const others = usable.filter((c) => c !== target);
  const extra = Object.entries(WORD_OF).filter(([c]) => !group.includes(c)).map(([, w]) => w);
  const cands = [...rng.shuffle(others).map((c) => WORD_OF[c]), ...rng.shuffle(extra)].map(wOpt);
  return {
    kind: 'choice',
    stem: say([`han_${target}`, 'q_word_make'], `「${target}」能组哪个词?`),
    visual: lv <= 2 && HANZI_EMOJI[target]
      ? { kind: 'emojiRow', cells: [HANZI_EMOJI[target]] }
      : hanziVisual(target, lv),
    options: choose(rng, wOpt(word), cands, optCount(lv)),
    answer: `w${word}`,
    hint: say(['hint_word'], '读一读,哪个词听起来对'),
    explain: say([`han_${target}`, 'explain_quant', `w_${word}`], `${target} 可以组词:${word}`),
    distractorTags: ['形近字组词混淆', '同音字组词混淆'],
  };
}

function wordSkillItem(rng: Rng, seq: number, lv: Level): Omit<Item, 'id' | 'skill' | 'level'> {
  if (lv === 3) return quantifierItem(rng, seq, lv, false);
  if (lv === 4) return wordItem(rng, seq, lv);
  if (lv === 5) return quantifierItem(rng, seq, lv, true);
  if (lv === 6) {
    const mode = seq % 3;
    if (mode === 0) return antonymItem(rng, seq, lv, true);
    if (mode === 1) return quantifierItem(rng, seq, lv, false);
    return wordItem(rng, seq, lv);
  }
  return antonymItem(rng, seq, lv, false);
}

// ══════════════════════════ 装配 ══════════════════════════

function perLevel(
  skill: SkillId,
  make: (rng: Rng, seq: number, lv: Level) => Omit<Item, 'id' | 'skill' | 'level'>,
): HanziTemplate[] {
  return LEVELS.map((lv): HanziTemplate => ({
    skill,
    level: lv,
    gen: (rng, seq) => make(rng, seq, lv),
  }));
}

/** han.freq:7 题型 × 6 阶 = 42 条全量轮转车道 */
const HAN_FREQ: HanziTemplate[] = [];
for (let vi = 0; vi < HAN_VARIANTS.length; vi++) {
  const variant = HAN_VARIANTS[vi];
  for (const lv of LEVELS) {
    const lane = vi * LEVELS.length + (lv - 1);
    HAN_FREQ.push({
      skill: 'han.freq',
      level: lv,
      gen: (rng, seq) => variant(rng, lv, laneHanzi(lane, seq), seq),
    });
  }
}

export const TEMPLATES_HANZI: HanziTemplate[] = [
  ...perLevel('py.initial', initialItem),
  ...perLevel('py.vowel', vowelItem),
  ...perLevel('py.final', finalItem),
  ...perLevel('py.whole', wholeItem),
  ...perLevel('py.tone', toneItem),
  ...perLevel('py.blend', blendItem),
  ...perLevel('py.syllable', syllableItem),
  ...HAN_FREQ,
  ...perLevel('han.confuse', confuseItem),
  ...perLevel('han.word', wordSkillItem),
];

/** 生成汉字 / 拼音题库。同一 seed 必定得到同一套题。 */
export function buildHanziBank(rng: Rng, perTemplate = 12): Item[] {
  const out: Item[] = [];
  for (const t of TEMPLATES_HANZI) {
    for (let i = 0; i < perTemplate; i++) {
      out.push({
        ...t.gen(rng, i),
        id: `hz-${t.skill}-L${t.level}-${i}`,
        skill: t.skill,
        level: t.level,
      });
    }
  }
  return out;
}