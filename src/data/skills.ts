import type { SkillId } from '../core/types';

export type Domain = 'math' | 'pinyin' | 'hanzi' | 'think' | 'english' | 'ready';

export interface SkillDef {
  id: SkillId;
  domain: Domain;
  name: string;
  /** 首版是否已有题目模板 */
  implemented: boolean;
  /** 家长面板的线下练习建议 */
  offlineTip: string;
}

export const DOMAIN_NAMES: Record<Domain, string> = {
  math: '数学',
  pinyin: '拼音',
  hanzi: '识字写字',
  think: '思维专注',
  english: '英语',
  ready: '入学准备',
};

/** 44 个知识点。implemented=false 的先在家长面板显示为"即将开放"。 */
export const SKILLS: SkillDef[] = [
  // ── 数学 15 ──
  { id: 'math.count', domain: 'math', name: '点数与基数', implemented: true, offlineTip: '数楼梯、数葡萄,边指边数' },
  { id: 'math.numeral', domain: 'math', name: '数字认读', implemented: false, offlineTip: '找门牌号、电梯按钮上的数字' },
  { id: 'math.compare', domain: 'math', name: '比较大小多少', implemented: true, offlineTip: '分水果时问"谁的多"' },
  { id: 'math.order', domain: 'math', name: '数序与相邻数', implemented: true, offlineTip: '接数游戏:我说 7,你说 8' },
  { id: 'math.compose', domain: 'math', name: '数的分解组成', implemented: true, offlineTip: '10 颗糖分成两堆,有几种分法' },
  { id: 'math.add', domain: 'math', name: '加法', implemented: true, offlineTip: '实物合起来数一数,再过渡到凑十' },
  { id: 'math.sub', domain: 'math', name: '减法', implemented: true, offlineTip: '吃掉几颗还剩几颗' },
  { id: 'math.word', domain: 'math', name: '应用题', implemented: true , offlineTip: '生活中编题:买了 3 个又买 2 个' },
  { id: 'math.shape', domain: 'math', name: '图形认知', implemented: true, offlineTip: '找家里的圆形和长方形' },
  { id: 'math.pattern', domain: 'math', name: '找规律', implemented: true, offlineTip: '串珠子按红蓝红蓝排' },
  { id: 'math.space', domain: 'math', name: '空间方位', implemented: true , offlineTip: '"把书放在桌子左边"' },
  { id: 'math.classify', domain: 'math', name: '分类与统计', implemented: false, offlineTip: '一起整理玩具,按类别放' },
  { id: 'math.time', domain: 'math', name: '时间认知', implemented: true, offlineTip: '看钟说整点,聊昨天今天明天' },
  { id: 'math.money', domain: 'math', name: '人民币', implemented: false, offlineTip: '给零钱让他自己买一样小东西' },
  { id: 'math.measure', domain: 'math', name: '测量比较', implemented: false, offlineTip: '用手掌量桌子有多长' },

  // ── 拼音 7 ──
  { id: 'py.vowel', domain: 'pinyin', name: '单韵母与四声', implemented: true, offlineTip: '对着镜子看口型读 a o e' },
  { id: 'py.initial', domain: 'pinyin', name: '声母', implemented: true, offlineTip: '声母卡片配对,每天 5 张' },
  { id: 'py.final', domain: 'pinyin', name: '复韵母鼻韵母', implemented: true , offlineTip: 'ai ei ui 编成顺口溜' },
  { id: 'py.whole', domain: 'pinyin', name: '整体认读音节', implemented: true , offlineTip: '16 个整体认读做成小卡' },
  { id: 'py.blend', domain: 'pinyin', name: '拼读', implemented: true , offlineTip: '拼读家里的物品名' },
  { id: 'py.tone', domain: 'pinyin', name: '声调与标调', implemented: true , offlineTip: '用手势比划四声走向' },
  { id: 'py.syllable', domain: 'pinyin', name: '音节词', implemented: true , offlineTip: '看拼音说出物品' },

  // ── 识字写字 9 ──
  { id: 'han.pictograph', domain: 'hanzi', name: '象形独体字', implemented: true, offlineTip: '画一画"山"和"水"的样子' },
  { id: 'han.freq', domain: 'hanzi', name: '高频常用字', implemented: true, offlineTip: '亲子共读时用手指点字' },
  { id: 'han.radical', domain: 'hanzi', name: '偏旁与部件', implemented: false, offlineTip: '找带三点水的字' },
  { id: 'han.confuse', domain: 'hanzi', name: '形近同音辨析', implemented: true , offlineTip: '把易混字写在一起对比' },
  { id: 'han.stroke', domain: 'hanzi', name: '笔画笔顺', implemented: false, offlineTip: '真实纸笔练握笔,游戏替代不了' },
  { id: 'han.word', domain: 'hanzi', name: '词语与量词', implemented: true , offlineTip: '玩"一头牛一匹马"接龙' },
  { id: 'han.sentence', domain: 'hanzi', name: '句子', implemented: false, offlineTip: '把 words 卡排成一句话' },
  { id: 'han.poem', domain: 'hanzi', name: '古诗儿歌', implemented: false, offlineTip: '睡前一起念一首五言' },
  { id: 'han.reading', domain: 'hanzi', name: '阅读与看图说话', implemented: false, offlineTip: '看完绘本请他讲给你听' },

  // ── 思维专注 7 ──
  // 「哪个和别的不一样」太简单,已去掉。若日后要练视觉追踪,应做成两幅图找细微差异。
  { id: 'think.spot', domain: 'think', name: '找不同(双图细辨)', implemented: false, offlineTip: '玩纸质找不同,练视觉追踪' },
  { id: 'think.memory', domain: 'think', name: '记忆与回忆', implemented: true, offlineTip: '托盘盖布记忆游戏' },
  { id: 'think.maze', domain: 'think', name: '迷宫路径', implemented: false, offlineTip: '画迷宫让他用手指走' },
  { id: 'think.puzzle', domain: 'think', name: '拼图七巧板', implemented: false, offlineTip: '实体七巧板拼动物' },
  { id: 'think.logic', domain: 'think', name: '推理', implemented: false, offlineTip: '"小明比小红高,谁最矮"' },
  { id: 'think.sudoku', domain: 'think', name: '数独数阵', implemented: false, offlineTip: '4×4 图形数独打印一张' },
  { id: 'think.focus', domain: 'think', name: '专注力', implemented: false, offlineTip: '舒尔特方格,每天 1 分钟' },

  // ── 英语(可选)3 ──
  { id: 'en.letter', domain: 'english', name: '字母', implemented: false, offlineTip: '字母歌 + 大小写配对' },
  { id: 'en.phonics', domain: 'english', name: '自然拼读首音', implemented: false, offlineTip: 'apple 的开头音是什么' },
  { id: 'en.vocab', domain: 'english', name: '主题高频词', implemented: false, offlineTip: '贴标签在家里的物品上' },

  // ── 入学准备(可选)3 ──
  { id: 'ready.listen', domain: 'ready', name: '听指令执行', implemented: false, offlineTip: '"先拿杯子再拿书"两步指令' },
  { id: 'ready.safety', domain: 'ready', name: '安全常识', implemented: false, offlineTip: '走失了怎么办,演练一次' },
  { id: 'ready.habit', domain: 'ready', name: '整理与时间观念', implemented: false, offlineTip: '自己整理书包,认识课间 10 分钟' },
];

export const SKILL_MAP: Record<SkillId, SkillDef> = Object.fromEntries(
  SKILLS.map((s) => [s.id, s]),
);

export const IMPLEMENTED_SKILLS = SKILLS.filter((s) => s.implemented).map((s) => s.id);