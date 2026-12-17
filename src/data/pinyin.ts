/**
 * 完整拼音体系(人教版一年级上册口径),一个都不漏:
 *   23 声母 · 24 韵母 · 16 整体认读音节 · 4 声调
 * 以及拼读规则:两拼 / 三拼 / j q x + ü 去点 / 标调规则。
 */

export const INITIALS = [
  'b', 'p', 'm', 'f', 'd', 't', 'n', 'l', 'g', 'k', 'h',
  'j', 'q', 'x', 'zh', 'ch', 'sh', 'r', 'z', 'c', 's', 'y', 'w',
] as const;

export const FINAL_GROUPS = {
  单韵母: ['a', 'o', 'e', 'i', 'u', 'ü'],
  复韵母: ['ai', 'ei', 'ui', 'ao', 'ou', 'iu', 'ie', 'üe'],
  特殊韵母: ['er'],
  前鼻韵母: ['an', 'en', 'in', 'un', 'ün'],
  后鼻韵母: ['ang', 'eng', 'ing', 'ong'],
} as const;

export const FINALS: string[] = Object.values(FINAL_GROUPS).flat();

export const WHOLE_SYLLABLES = [
  'zhi', 'chi', 'shi', 'ri', 'zi', 'ci', 'si',
  'yi', 'wu', 'yu', 'ye', 'yue', 'yuan', 'yin', 'yun', 'ying',
] as const;

/** 声母拟音(避免 TTS 把 b 读成英文 bee) */
export const INITIAL_SOUND: Record<string, string> = {
  b: '播', p: '坡', m: '摸', f: '佛', d: '得', t: '特', n: '呢', l: '勒',
  g: '哥', k: '科', h: '喝', j: '基', q: '欺', x: '希',
  zh: '知', ch: '吃', sh: '诗', r: '日', z: '资', c: '疵', s: '思', y: '衣', w: '乌',
};

export const FINAL_SOUND: Record<string, string> = {
  a: '啊', o: '喔', e: '鹅', i: '衣', u: '乌', 'ü': '迂',
  ai: '哀', ei: '诶', ui: '威', ao: '熬', ou: '欧', iu: '优', ie: '耶', 'üe': '约',
  er: '儿', an: '安', en: '恩', in: '因', un: '温', 'ün': '晕',
  ang: '昂', eng: '鞥', ing: '英', ong: '轰的韵母',
};

/** 带调字符 → 基础字母 + 声调 */
const MARKS: Record<string, [string, number]> = {};
const MARK_ROWS: [string, string][] = [
  ['a', 'āáǎà'], ['o', 'ōóǒò'], ['e', 'ēéěè'],
  ['i', 'īíǐì'], ['u', 'ūúǔù'], ['ü', 'ǖǘǚǜ'],
];
for (const [base, marks] of MARK_ROWS) {
  [...marks].forEach((ch, i) => { MARKS[ch] = [base, i + 1]; });
}

const TONE_CHARS: Record<string, string[]> = Object.fromEntries(
  MARK_ROWS.map(([base, marks]) => [base, [...marks]]),
);

export function stripTone(s: string): { plain: string; tone: number } {
  let tone = 0;
  let plain = '';
  for (const ch of s) {
    const hit = MARKS[ch];
    if (hit) {
      plain += hit[0];
      if (hit[1]) tone = hit[1];
    } else {
      plain += ch;
    }
  }
  return { plain, tone };
}

/** 给基础音节标调(用标调规则:有 a 找 a,没 a 找 o e,i u 并列标在后) */
export function markTone(plain: string, tone: number): string {
  if (!tone) return plain;
  let idx = -1;
  for (const v of ['a', 'o', 'e']) {
    idx = plain.indexOf(v);
    if (idx >= 0) break;
  }
  if (idx < 0) {
    const i = plain.lastIndexOf('i');
    const u = plain.lastIndexOf('u');
    const ü = plain.lastIndexOf('ü');
    idx = Math.max(i, u, ü);
  }
  if (idx < 0) return plain;
  const base = plain[idx];
  const marked = TONE_CHARS[base]?.[tone - 1];
  return marked ? plain.slice(0, idx) + marked + plain.slice(idx + 1) : plain;
}

export interface Syllable {
  /** 带调写法,如 shuǐ */
  marked: string;
  /** 去调写法,如 shui */
  plain: string;
  initial: string;
  final: string;
  tone: number;
  /** 整体认读音节:不拆声母韵母 */
  whole: boolean;
  /** 三拼音节:声母 + 介母 + 韵母,如 g-u-a */
  threePart: boolean;
  /** 介母(i/u/ü),三拼时存在 */
  medial?: string;
}

const MEDIALS = ['i', 'u', 'ü'];

export function decompose(marked: string): Syllable {
  const { plain, tone } = stripTone(marked);
  const whole = (WHOLE_SYLLABLES as readonly string[]).includes(plain);

  let initial = '';
  for (const cand of ['zh', 'ch', 'sh']) {
    if (plain.startsWith(cand)) { initial = cand; break; }
  }
  if (!initial) {
    const one = plain[0];
    if ((INITIALS as readonly string[]).includes(one) && !['a', 'o', 'e'].includes(one)) initial = one;
  }

  let final = plain.slice(initial.length);

  // j q x 后面的 u 实际是 ü(去点规则)
  if (['j', 'q', 'x'].includes(initial) && final.startsWith('u')) {
    final = 'ü' + final.slice(1);
  }

  // 三拼:声母 + 介母 + 韵尾。
  // 关键:韵母表里本来就有的(ie / ui / un / in / ing / iu / üe …)是两拼,不能拆。
  // 只有 ia / iao / ian / iang / iong / ua / uo / uai / uan / uang / üan 这类才是三拼。
  let threePart = false;
  let medial: string | undefined;
  if (initial && final.length > 1 && MEDIALS.includes(final[0]) && !FINALS.includes(final)) {
    threePart = true;
    medial = final[0];
  }

  return { marked, plain, initial, final, tone, whole, threePart, medial };
}

/** 标调规则口诀,做成题目讲解 */
export const TONE_RULE_TIP = '有 a 找 a,没 a 找 o e,i u 并列标在后';
export const JQX_RULE_TIP = 'j q x 遇到 ü,两点要去掉';
export const TONE_GESTURE = ['一声平', '二声扬', '三声拐弯', '四声降'];

/** 易混声母组:形近镜像 / 平翘舌 / 鼻边音 */
export const CONFUSE_INITIALS: string[][] = [
  ['b', 'd'], ['p', 'q'], ['b', 'p'], ['d', 't'], ['n', 'l'],
  ['z', 'zh'], ['c', 'ch'], ['s', 'sh'], ['f', 'h'], ['g', 'k'], ['j', 'q'],
];

export const CONFUSE_FINALS: string[][] = [
  ['an', 'ang'], ['en', 'eng'], ['in', 'ing'], ['un', 'ong'],
  ['ai', 'ei'], ['ao', 'ou'], ['ie', 'ei'], ['iu', 'ui'], ['üe', 'ie'], ['ün', 'un'],
];

/** 形近字组:识字阶段最真实的错误来源 */
export const CONFUSE_HANZI: string[][] = [
  ['日', '目', '白', '田'], ['木', '本', '禾', '术'], ['人', '入', '八', '个'],
  ['大', '太', '天', '犬'], ['口', '回', '中', '日'], ['手', '毛', '丰', '午'],
  ['山', '出', '凸', '仙'], ['月', '用', '肉', '舟'], ['水', '永', '泉', '冰'],
  ['火', '灭', '炎', '灰'], ['田', '由', '甲', '申'], ['土', '士', '干', '千'],
  ['己', '已', '巳'], ['未', '末'], ['石', '右', '左'], ['刀', '力', '刃'],
  ['牛', '午', '生'], ['马', '鸟', '乌'], ['贝', '见', '页'], ['车', '东', '乐'],
  ['白', '百', '自'], ['方', '万', '仿'], ['晴', '睛', '清', '情'],
];

/** 反义词对:词语域 */
export const ANTONYMS: [string, string][] = [
  ['大', '小'], ['多', '少'], ['上', '下'], ['左', '右'], ['前', '后'],
  ['高', '矮'], ['长', '短'], ['宽', '窄'], ['厚', '薄'], ['轻', '重'],
  ['深', '浅'], ['远', '近'], ['快', '慢'], ['新', '旧'], ['干', '湿'],
  ['冷', '热'], ['暖', '凉'], ['硬', '软'], ['真', '假'], ['对', '错'],
  ['好', '坏'], ['美', '丑'], ['净', '脏'], ['明', '暗'], ['黑', '白'],
  ['开', '关'], ['来', '去'], ['出', '入'], ['早', '晚'], ['甜', '苦'],
];

/** 量词搭配 */
export const QUANTIFIERS: [string, string, string][] = [
  ['头', '牛', '🐮'], ['匹', '马', '🐴'], ['只', '猫', '🐱'], ['条', '鱼', '🐟'],
  ['朵', '花', '🌸'], ['棵', '树', '🌳'], ['本', '书', '📖'], ['支', '笔', '🖊️'],
  ['张', '纸', '📄'], ['把', '伞', '☂️'], ['辆', '车', '🚗'], ['架', '飞机', '✈️'],
  ['座', '山', '⛰️'], ['片', '叶', '🍃'], ['群', '羊', '🐑'], ['双', '手', '✋'],
];