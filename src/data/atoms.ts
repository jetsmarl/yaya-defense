/**
 * 语音原子词典。
 *
 * 生产环境:CI 为每个原子预生成一条 mp3,运行时按序拼接 → 离线、体积可控(~1350 条 / 20MB)。
 * 开发环境:没有 mp3 时 AudioDirector 回退到浏览器 TTS 读整句。
 *
 * 纪律:题目里出现的每个原子都必须在这里有文本,否则 CI 的 audit 会失败。
 */

const FIXED: Record<string, string> = {
  // 题干
  q_how_many: '一共有几个',
  q_add_visual: '合起来一共有几个',
  q_which_more: '哪一边的小动物多',
  q_which_bigger_suffix: '，哪个大',
  q_which_absent: '刚才没有出现的是哪一个',
  q_which_char: '这是哪个字',
  q_which_pic_suffix: '是哪一幅图',
  q_find_vowel_prefix: '找出韵母',
  q_which_is: '哪个是',
  q_initial_suffix: '开头的声母是哪个',
  q_find_same_prefix: '找出和',
  q_find_same_suffix: '一模一样的字',
  q_drag_to_box: '把对的数字拖进方框，',
  q_missing: '几',
  q_have: '有',
  q_take: '个,拿走',
  q_left: '个,还剩几个',

  // 运算与连接
  op_plus: '加',
  op_minus: '减',
  op_eq: '等于',
  op_eq_q: '等于几',
  and: '和',
  unit_ge: '个',
  w_left: '左边',
  w_right: '右边',

  // 讲解
  calc_lets: '我们算一算',
  answer_total_is: '一共是',
  compare_more_than: '比',
  more_suffix: '多',
  is_bigger: '更大',
  can_split_into: '可以分成',
  this_is: '这个就是',
  this_is_tone: '这个是',
  initial_is: '的声母是',
  this_char_is: '这个字是',
  this_one_is: '这个才是',
  that_one_absent: '它刚才没有出现',

  // 提示
  hint_count_slow: '我们用手指一个一个慢慢数',
  hint_count_both: '两边都数一数,再比一比',
  hint_number_order: '数数的时候,后面数到的更大',
  hint_count_on: '从大的那个数接着往下数',
  hint_count_back: '往回数一数',
  hint_make_ten: '先凑成十,再算剩下的',
  hint_break_ten: '先把十几分成十和几,用十去减',
  hint_compose: '再添几个就够了呢',
  hint_mouth_shape: '看看嘴巴的形状,再读一读',
  hint_tone_gesture: '一声平,二声扬,三声拐弯,四声降',
  hint_say_slow: '慢慢读一遍',
  hint_look_shape: '看看它的样子像什么',
  hint_compare_stroke: '一笔一笔比一比,哪里不一样',
  hint_recall_picture: '在脑子里把刚才的画面再看一遍',

  // 反馈
  praise_great: '太棒了',
  praise_right: '答对啦',
  praise_learned: '你学会了',

  // 图形 / 规律 / 时钟 / 排序 / 连线
  q_what_shape: '这是什么图形',
  q_find_shape: '听一听，请找出',
  q_find_shape_obj: '把形状一样的好朋友连起来',
  q_find_pattern: '问号处应该放哪一个',
  q_what_time: '钟面上现在是几点',
  q_time_plus_one: '再过一小时是几点',
  q_order_asc: '按从小到大排一排',
  q_order_desc: '按从大到小排一排',
  q_link_pair: '把好朋友连起来',
  shape_circle: '圆形',
  shape_square: '正方形',
  shape_rect: '长方形',
  shape_triangle: '三角形',
  shape_star: '五角星',
  shape_diamond: '菱形',
  shape_oval: '椭圆形',
  hint_shape: '数一数有几条边、几个角',
  hint_pattern: '两个两个一组或者三个一组找重复',
  hint_clock: '短针指着几就是几点，长针指着十二是整点，指着六是半点',
  hint_order: '先找最小或最大的数，按顺序点进方框',
  hint_link: '先点左边的卡片，再点右边配对的卡片',
  explain_shape: '记住它的边和角的样子哦',
  explain_pattern: '按前面的重复规律接着排下去',
  explain_clock: '看短时针和长分针指向的数字',
  explain_order: '排好队就像爬楼梯一样',
  explain_link: '每对好朋友都连好啦',
  time_oclock: '点整',
  time_half: '点半',
};

const TONES = ['第一声', '第二声', '第三声', '第四声'];

// 声母/韵母读音统一来自 pinyin.ts;整体认读来自 atoms-hanzi.ts
import { FINAL_SOUND, INITIAL_SOUND, decompose } from './pinyin';
import { FIXED_HANZI, WHOLE_SOUND } from './atoms-hanzi';
import { HANZI } from './hanzi500';
const CN_NUM = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

export function numberText(n: number): string {
  if (n <= 10) return CN_NUM[n];
  if (n < 20) return `十${CN_NUM[n - 10]}`;
  if (n < 100) {
    const t = Math.floor(n / 10), o = n % 10;
    return `${CN_NUM[t]}十${o ? CN_NUM[o] : ''}`;
  }
  if (n === 100) return '一百';
  return String(n);
}

/** 音节 → 示范汉字(取 500 字表里同音的字),懒加载 */
const sylCache = new Map<string, string>();
function sylToChar(): Map<string, string> {
  if (!sylCache.size) {
    for (const h of HANZI) {
      const { plain, tone } = h.syllable;
      if (tone > 0 && !sylCache.has(plain)) sylCache.set(plain, h.char);
    }
  }
  return sylCache;
}

/** 返回原子的朗读文本;未知原子返回 null(CI audit 会据此报错) */
export function atomText(atom: string): string | null {
  if (FIXED[atom]) return FIXED[atom];
  if (FIXED_HANZI[atom]) return FIXED_HANZI[atom];

  if (atom.startsWith('n_')) {
    const n = Number(atom.slice(2));
    return Number.isFinite(n) ? numberText(n) : null;
  }
  if (atom.startsWith('han_')) return atom.slice(4) || null;
  if (atom.startsWith('tone_')) {
    const i = Number(atom.slice(5));
    return TONES[i - 1] ?? null;
  }
  if (atom.startsWith('py_')) {
    const key = atom.slice(3);
    const direct = INITIAL_SOUND[key] ?? FINAL_SOUND[key] ?? WHOLE_SOUND[key]
      // jqx 后面写作 u 的实为 ü(uan→üan / un→ün / ue→üe)
      ?? (key.startsWith('u') ? FINAL_SOUND['ü' + key.slice(1)] : undefined);
    if (direct) return direct;
    // 复合音节(ban / zhai 这类拼读题用):优先读 500 字表里的真实字音,
    // 表里没有就回退到「声母+韵母」连读 —— 这正是教拼读的口诀。
    const ch = sylToChar().get(key);
    if (ch) return ch;
    const d = decompose(key);
    const blend = (d.initial ? INITIAL_SOUND[d.initial] : '') + (FINAL_SOUND[d.final] ?? '');
    return blend || null;
  }
  if (atom.startsWith('w_')) return atom.slice(2) || null;
  return null;
}

/** 把原子序列拼成整句(开发期 TTS 回退 / audit 抽查用) */
export function atomsToSentence(atoms: string[]): string {
  return atoms.map((a) => atomText(a) ?? `[缺失:${a}]`).join('');
}