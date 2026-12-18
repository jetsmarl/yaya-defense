import type { Item, Level, Option, SkillId, Visual } from '../core/types';
import { Rng } from '../core/rng';
import { EXTRA_TEMPLATES } from './templates-extra';
import { ANIMAL_NAMES } from '../art/animals';

/**
 * 题目模板:约 60 个模板覆盖 264 个难度节点。
 *
 * 两条纪律:
 *  1. 干扰项必须是「典型错误」,不是随机数字 —— 答错才能诊断出具体误区。
 *  2. 每个语音原子都必须在 data/atoms.ts 里有文本 —— CI 的 audit 会强制校验。
 */

export interface Template {
  skill: SkillId;
  level: Level;
  gen: (rng: Rng, seq: number) => Omit<Item, 'id' | 'skill' | 'level'>;
}

const num = (n: number): Option => ({
  id: `n${n}`, text: String(n), voice: { atoms: [`n_${n}`], text: String(n) },
});
const chr = (c: string): Option => ({
  id: `c${c}`, text: c, voice: { atoms: [`han_${c}`], text: c },
});
const emo = (e: string): Option => ({ id: `e${e}`, emoji: e });

function numericOptions(rng: Rng, answer: number, count: number, spread = 2): Option[] {
  const set = new Set<number>([answer]);
  let guard = 0;
  while (set.size < count && guard++ < 80) {
    const v = answer + rng.int(1, spread) * (rng.bool() ? 1 : -1);
    if (v >= 0) set.add(v);
  }
  let extra = answer + 1;
  while (set.size < count) set.add(extra++);
  return rng.shuffle([...set]).map(num);
}

/** 题目里出镜的小动物(立体贴图,见 art/animals.ts),孩子可以一只一只点着数 */
const ANIMALS = ['cat', 'dog', 'rabbit', 'chick', 'panda', 'frog', 'pig', 'duck', 'bird', 'butterfly', 'bee'] as const;
type AnimalId = (typeof ANIMALS)[number];
const pickAnimal = (rng: Rng): AnimalId => rng.pick(ANIMALS);
const animalGroup = (animal: string, n: number, countable = true): Visual =>
  ({ kind: 'animals', groups: [{ animal, n }], countable });

/** 象形字 ↔ 图像:首版用 emoji,零美术资源依赖 */
const PICTO: [string, string, string][] = [
  ['日', '☀️', '太阳'], ['月', '🌙', '月亮'], ['水', '💧', '水'], ['火', '🔥', '火'],
  ['山', '⛰️', '山'], ['人', '🧍', '人'], ['口', '👄', '嘴'], ['手', '✋', '手'],
  ['目', '👁️', '眼睛'], ['木', '🌳', '树'], ['田', '🌾', '田'], ['雨', '🌧️', '雨'],
  ['花', '🌸', '花'], ['鸟', '🐦', '鸟'], ['鱼', '🐟', '鱼'], ['虫', '🐛', '虫'],
];

const INITIAL_PIC: [string, string, string][] = [
  ['b', '👨', '爸'], ['p', '🏃', '跑'], ['m', '🚪', '门'], ['f', '🌬️', '风'],
  ['d', '💡', '灯'], ['t', '🐰', '兔'], ['n', '🐮', '牛'], ['l', '🍐', '梨'],
];

/** 形近字干扰项:这是识字阶段最真实的错误来源 */
const CONFUSE: Record<string, string[]> = {
  木: ['本', '禾', '术'], 日: ['目', '白', '田'], 人: ['入', '八', '个'],
  口: ['日', '回', '中'], 手: ['毛', '丰', '午'], 山: ['出', '凸', '仙'],
  月: ['用', '肉', '舟'], 水: ['永', '氷', '泉'], 火: ['灭', '炎', '灰'],
  田: ['由', '甲', '申'], 花: ['化', '华', '草'],
};

export const TEMPLATES: Template[] = [
  // ══════════ 点数与基数 (L1-L5 循序从 1-5 过渡到 11-20) ══════════
  ...([1, 2, 3, 4, 5] as Level[]).map((lv): Template => ({
    skill: 'math.count',
    level: lv,
    gen: (rng) => {
      const n = lv === 1 ? rng.int(1, 5)
        : lv === 2 ? rng.int(4, 8)
          : lv === 3 ? rng.int(6, 10)
            : lv === 4 ? rng.int(11, 15)
              : rng.int(11, 20);
      const count = lv === 1 ? 2 : lv <= 3 ? 3 : 4;
      return {
        kind: 'choice',
        stem: { atoms: ['q_how_many'], text: '一共有几个?' },
        visual: animalGroup(pickAnimal(rng), n),
        options: numericOptions(rng, n, count, 2),
        answer: `n${n}`,
        hint: { atoms: ['hint_count_slow'], text: '我们用手指一个一个慢慢数' },
        explain: { atoms: ['answer_total_is', `n_${n}`, 'unit_ge'], text: `一共是 ${n} 个` },
        distractorTags: ['漏数', '重数'],
      };
    },
  })),

  // ══════════ 比较大小多少 ══════════
  ...([1, 2, 3] as Level[]).map((lv): Template => ({
    skill: 'math.compare',
    level: lv,
    gen: (rng) => {
      if (lv <= 2) {
        const small = rng.int(2, 5);
        const big = small + (lv === 1 ? rng.int(3, 5) : 1);
        const leftBig = rng.bool();
        return {
          kind: 'choice',
          stem: { atoms: ['q_which_more'], text: '哪一边的小动物多?' },
          visual: { kind: 'animals', groups: [{ animal: pickAnimal(rng), n: leftBig ? big : small }, { animal: 'cat', n: leftBig ? small : big }], countable: true },
          options: [
            { id: 'left', text: '⬅️ 左边', voice: { atoms: ['w_left'], text: '左边' } },
            { id: 'right', text: '➡️ 右边', voice: { atoms: ['w_right'], text: '右边' } },
          ],
          answer: leftBig ? 'left' : 'right',
          hint: { atoms: ['hint_count_both'], text: '两边都数一数,再比一比' },
          explain: {
            atoms: [`n_${big}`, 'compare_more_than', `n_${small}`, 'more_suffix'],
            text: `${big} 比 ${small} 多`,
          },
          distractorTags: ['只比长度不比数量'],
        };
      }
      const a = rng.int(2, 10);
      let b = rng.int(2, 10);
      if (b === a) b = a === 10 ? 9 : a + 1;
      const bigger = Math.max(a, b);
      return {
        kind: 'choice',
        stem: {
          atoms: [`n_${a}`, 'and', `n_${b}`, 'q_which_bigger_suffix'],
          text: `${a} 和 ${b},哪个大?`,
        },
        options: rng.shuffle([num(a), num(b)]),
        answer: `n${bigger}`,
        hint: { atoms: ['hint_number_order'], text: '数数的时候,后面数到的更大' },
        explain: { atoms: [`n_${bigger}`, 'is_bigger'], text: `${bigger} 更大` },
        distractorTags: ['数序不熟'],
      };
    },
  })),

  // ══════════ 加法:L1 实物 → L5 凑十进位 ══════════
  ...([1, 2, 3, 4, 5] as Level[]).map((lv): Template => ({
    skill: 'math.add',
    level: lv,
    gen: (rng) => {
      let a: number, b: number;
      if (lv === 1) { a = rng.int(1, 2); b = rng.int(1, 3 - a); }
      else if (lv === 2) { a = rng.int(1, 4); b = rng.int(1, 5 - a); }
      else if (lv === 3) { a = rng.int(1, 8); b = rng.int(1, 10 - a); }
      else if (lv === 4) { a = 10; b = rng.int(1, 9); }
      else { a = rng.int(6, 9); b = rng.int(11 - a, 9); } // 保证进位
      const sum = a + b;
      const visualStage = lv <= 3;
      return {
        kind: 'choice',
        stem: visualStage
          ? { atoms: ['q_add_visual'], text: '合起来一共有几个?' }
          : { atoms: [`n_${a}`, 'op_plus', `n_${b}`, 'op_eq_q'], text: `${a} + ${b} = ?` },
        visual: visualStage ? { kind: 'animals', groups: [{ animal: pickAnimal(rng), n: a }, { animal: pickAnimal(rng), n: b }], countable: true } : undefined,
        options: numericOptions(rng, sum, lv === 1 ? 2 : lv <= 3 ? 3 : 4, lv >= 4 ? 3 : 2),
        answer: `n${sum}`,
        hint: lv >= 5
          ? { atoms: ['hint_make_ten'], text: `先凑成十:${a} 差 ${10 - a} 到 10` }
          : { atoms: ['hint_count_on'], text: `从 ${a} 接着往下数 ${b} 个` },
        explain: {
          atoms: ['calc_lets', `n_${a}`, 'op_plus', `n_${b}`, 'op_eq', `n_${sum}`],
          text: `${a} 加 ${b} 等于 ${sum}`,
        },
        distractorTags: lv >= 5 ? ['忘记进位', '凑十不熟'] : ['点数出错'],
      };
    },
  })),

  // ══════════ 减法:L1 拿走 → L5 破十退位 ══════════
  ...([1, 2, 3, 4, 5] as Level[]).map((lv): Template => ({
    skill: 'math.sub',
    level: lv,
    gen: (rng) => {
      let a: number, b: number;
      if (lv === 1) { a = rng.int(2, 3); b = rng.int(1, a - 1); }
      else if (lv === 2) { a = rng.int(3, 5); b = rng.int(1, a - 1); }
      else if (lv === 3) { a = rng.int(5, 10); b = rng.int(1, a - 1); }
      else if (lv === 4) { a = rng.int(11, 19); b = rng.int(1, 9); }
      else { a = rng.int(11, 18); b = rng.int(a - 9, 9); } // 保证退位
      const diff = a - b;
      const visualStage = lv <= 3;
      return {
        kind: 'choice',
        stem: visualStage
          ? {
              atoms: ['q_have', `n_${a}`, 'q_take', `n_${b}`, 'q_left'],
              text: `有 ${a} 个,拿走 ${b} 个,还剩几个?`,
            }
          : { atoms: [`n_${a}`, 'op_minus', `n_${b}`, 'op_eq_q'], text: `${a} - ${b} = ?` },
        visual: visualStage
          ? { kind: 'animals', groups: [{ animal: pickAnimal(rng), n: a }], countable: true, flyAway: b }
          : undefined,
        options: numericOptions(rng, diff, lv === 1 ? 2 : lv <= 3 ? 3 : 4, 2),
        answer: `n${diff}`,
        hint: lv >= 5
          ? { atoms: ['hint_break_ten'], text: '先把十几分成 10 和几,用 10 去减' }
          : { atoms: ['hint_count_back'], text: `从 ${a} 往回数 ${b} 个` },
        explain: {
          atoms: ['calc_lets', `n_${a}`, 'op_minus', `n_${b}`, 'op_eq', `n_${diff}`],
          text: `${a} 减 ${b} 等于 ${diff}`,
        },
        distractorTags: lv >= 5 ? ['忘记退位'] : ['倒数出错'],
      };
    },
  })),

  // ══════════ 数的分解组成(拖拽题型) ══════════
  ...([1, 2, 3] as Level[]).map((lv): Template => ({
    skill: 'math.compose',
    level: lv,
    gen: (rng) => {
      const total = lv === 1 ? rng.int(2, 3) : lv === 2 ? rng.int(4, 5) : 10;
      const known = rng.int(1, total - 1);
      const missing = total - known;
      return {
        kind: 'drag',
        stem: {
          atoms: ['q_drag_to_box', `n_${total}`, 'op_eq', `n_${known}`, 'op_plus', 'q_missing'],
          text: `把对的数字拖进方框:${total} = ${known} + □`,
        },
        visual: { kind: 'slots', labels: ['□'] },
        options: numericOptions(rng, missing, lv === 1 ? 2 : 4, 3),
        answer: [`n${missing}`],
        hint: { atoms: ['hint_compose'], text: `${known} 再添几个就是 ${total}?` },
        explain: {
          atoms: [`n_${total}`, 'can_split_into', `n_${known}`, 'and', `n_${missing}`],
          text: `${total} 可以分成 ${known} 和 ${missing}`,
        },
        distractorTags: ['分成不熟'],
      };
    },
  })),

  // ══════════ 单韵母与四声 ══════════
  ...([1, 2, 3] as Level[]).map((lv): Template => ({
    skill: 'py.vowel',
    level: lv,
    gen: (rng) => {
      if (lv <= 2) {
        const pool = lv === 1 ? ['a', 'o', 'e'] : ['i', 'u', 'ü'];
        const target = rng.pick(pool);
        return {
          kind: 'choice',
          stem: { atoms: ['q_find_vowel_prefix', `py_${target}`], text: `找出韵母 ${target}` },
          options: rng.shuffle(pool).map((c) => ({
            id: `p${c}`, text: c, voice: { atoms: [`py_${c}`], text: c },
          })),
          answer: `p${target}`,
          hint: { atoms: ['hint_mouth_shape'], text: '看看嘴巴的形状,再读一读' },
          explain: { atoms: ['this_is', `py_${target}`], text: `这个就是 ${target}` },
          distractorTags: ['形近混淆'],
        };
      }
      const tones: Record<string, string[]> = {
        a: ['ā', 'á', 'ǎ', 'à'], o: ['ō', 'ó', 'ǒ', 'ò'], e: ['ē', 'é', 'ě', 'è'],
        i: ['ī', 'í', 'ǐ', 'ì'], u: ['ū', 'ú', 'ǔ', 'ù'],
      };
      const base = rng.pick(Object.keys(tones));
      const idx = rng.int(0, 3);
      const names = ['第一声', '第二声', '第三声', '第四声'];
      return {
        kind: 'choice',
        stem: { atoms: ['q_which_is', `tone_${idx + 1}`], text: `哪个是${names[idx]}?` },
        options: rng.shuffle(tones[base]).map((c) => ({ id: `p${c}`, text: c })),
        answer: `p${tones[base][idx]}`,
        hint: { atoms: ['hint_tone_gesture'], text: '一声平,二声扬,三声拐弯,四声降' },
        explain: { atoms: ['this_is_tone', `tone_${idx + 1}`], text: `${tones[base][idx]} 是${names[idx]}` },
        distractorTags: ['二三声混淆'],
      };
    },
  })),

  // ══════════ 声母 ══════════
  ...([1, 2] as Level[]).map((lv): Template => ({
    skill: 'py.initial',
    level: lv,
    gen: (rng) => {
      const pool = lv === 1 ? INITIAL_PIC.slice(0, 4) : INITIAL_PIC;
      const [letter, pic, word] = rng.pick(pool);
      const others = rng.sample(pool.filter((p) => p[0] !== letter), lv === 1 ? 2 : 3).map((p) => p[0]);
      return {
        kind: 'choice',
        stem: { atoms: [`w_${word}`, 'q_initial_suffix'], text: `${word} 开头的声母是哪个?` },
        visual: { kind: 'emojiRow', cells: [pic] },
        options: rng.shuffle([letter, ...others]).map((c) => ({ id: `p${c}`, text: c })),
        answer: `p${letter}`,
        hint: { atoms: ['hint_say_slow'], text: `慢慢读一遍:${word}` },
        explain: { atoms: [`w_${word}`, 'initial_is', `py_${letter}`], text: `${word} 的声母是 ${letter}` },
        distractorTags: ['b/d 镜像', '平翘舌混淆'],
      };
    },
  })),

  // ══════════ 象形独体字 ══════════
  ...([1, 2, 3] as Level[]).map((lv): Template => ({
    skill: 'han.pictograph',
    level: lv,
    gen: (rng) => {
      const pool = lv === 1 ? PICTO.slice(0, 5) : lv === 2 ? PICTO.slice(0, 10) : PICTO;
      const [char, pic] = rng.pick(pool);
      const n = lv === 1 ? 2 : lv === 2 ? 3 : 4;
      const otherRows = rng.sample(pool.filter((p) => p[0] !== char), n - 1);
      const reverse = lv === 1 || (lv >= 2 && rng.bool());
      return {
        kind: 'choice',
        stem: reverse
          ? { atoms: [`han_${char}`, 'q_which_pic_suffix'], text: `「${char}」是哪一幅图?` }
          : { atoms: ['q_which_char'], text: '这是哪个字?' },
        visual: reverse ? undefined : { kind: 'emojiRow', cells: [pic] },
        options: reverse
          ? rng.shuffle([pic, ...otherRows.map((p) => p[1])]).map(emo)
          : rng.shuffle([char, ...otherRows.map((p) => p[0])]).map(chr),
        answer: reverse ? `e${pic}` : `c${char}`,
        hint: { atoms: ['hint_look_shape'], text: '看看它的样子像什么?' },
        explain: { atoms: ['this_char_is', `han_${char}`], text: `${pic} 就是「${char}」` },
        distractorTags: ['字形不熟'],
      };
    },
  })),

  // ══════════ 高频常用字(形近辨析) ══════════
  ...([1, 2, 3] as Level[]).map((lv): Template => ({
    skill: 'han.freq',
    level: lv,
    gen: (rng) => {
      const [char] = rng.pick(PICTO.filter((p) => CONFUSE[p[0]]));
      const conf = CONFUSE[char];
      const n = lv === 1 ? 2 : lv === 2 ? 3 : 4;
      const others = rng.sample(conf, Math.min(n - 1, conf.length));
      let fill = 0;
      while (others.length < n - 1) others.push(conf[fill++ % conf.length]);
      return {
        kind: 'choice',
        stem: {
          atoms: ['q_find_same_prefix', `han_${char}`, 'q_find_same_suffix'],
          text: '找出和上面一模一样的字',
        },
        visual: { kind: 'chars', cells: [char] },
        options: rng.shuffle([char, ...others]).map(chr),
        answer: `c${char}`,
        hint: { atoms: ['hint_compare_stroke'], text: '一笔一笔比一比,哪里不一样?' },
        explain: { atoms: ['this_one_is', `han_${char}`], text: `这个才是「${char}」` },
        distractorTags: ['形近字混淆', '笔画漏看'],
      };
    },
  })),

  // ══════════ 记忆与回忆(带展示阶段) ══════════
  ...([1, 2, 3] as Level[]).map((lv): Template => ({
    skill: 'think.memory',
    level: lv,
    gen: (rng) => {
      const all = [...ANIMALS, 'fish', 'caterpillar'];
      const n = lv === 1 ? 2 : lv === 2 ? 3 : 4;
      const shown = rng.sample(all, n);
      const absent = rng.pick(all.filter((e) => !shown.includes(e)));
      return {
        kind: 'choice',
        stem: { atoms: ['q_which_absent'], text: '刚才没有出现的是哪一个?' },
        reveal: { visual: { kind: 'animalRow', animals: shown }, ms: lv === 1 ? 4000 : 3000 },
        options: rng.shuffle([...shown.slice(0, n - 1), absent]).map((a) => ({ id: `e${a}`, animal: a })),
        answer: `e${absent}`,
        hint: { atoms: ['hint_recall_picture'], text: '在脑子里把刚才的画面再看一遍' },
        explain: { atoms: ['that_one_absent'], text: `${ANIMAL_NAMES[absent] ?? absent} 刚才没有出现` },
        distractorTags: ['工作记忆容量'],
      };
    },
  })),
  ...EXTRA_TEMPLATES,
];

/** 生成题库。同一 seed 必定得到同一套题。 */
export function buildBank(rng: Rng, perTemplate = 6): Item[] {
  const out: Item[] = [];
  for (const t of TEMPLATES) {
    for (let i = 0; i < perTemplate; i++) {
      out.push({
        ...t.gen(rng, i),
        id: `${t.skill}-L${t.level}-${i}`,
        skill: t.skill,
        level: t.level,
      });
    }
  }
  return out;
}

export function bankForSkills(bank: Item[], skills: SkillId[]): Item[] {
  const set = new Set(skills);
  return bank.filter((i) => set.has(i.skill));
}