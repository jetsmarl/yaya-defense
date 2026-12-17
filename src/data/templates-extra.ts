import type { Level, Option, ShapeKind, Visual } from '../core/types';
import type { Template } from './templates';
import { ANIMAL_NAMES } from '../art/animals';

const SHAPES: { kind: ShapeKind; name: string; atom: string; color: number; obj: string }[] = [
  { kind: 'circle', name: '圆形', atom: 'shape_circle', color: 0xff7aa2, obj: '⚽' },
  { kind: 'square', name: '正方形', atom: 'shape_square', color: 0x4aa8e0, obj: '🎁' },
  { kind: 'triangle', name: '三角形', atom: 'shape_triangle', color: 0xffb703, obj: '🍕' },
  { kind: 'rect', name: '长方形', atom: 'shape_rect', color: 0x58c242, obj: '📕' },
  { kind: 'star', name: '五角星', atom: 'shape_star', color: 0xff9b42, obj: '⭐' },
  { kind: 'oval', name: '椭圆形', atom: 'shape_oval', color: 0x48cae4, obj: '🥚' },
  { kind: 'diamond', name: '菱形', atom: 'shape_diamond', color: 0x9b72e8, obj: '🪁' },
];

const PATTERN_ANIMALS = ['cat', 'dog', 'rabbit', 'chick', 'panda', 'frog', 'duck'] as const;

const PICTO_LINKS: [string, string, string][] = [
  ['日', '☀️', '太阳'],
  ['月', '🌙', '月亮'],
  ['水', '💧', '水'],
  ['火', '🔥', '火'],
  ['山', '⛰️', '山'],
  ['木', '🌳', '树'],
  ['花', '🌸', '花'],
  ['鱼', '🐟', '鱼'],
];

const LEVELS: Level[] = [1, 2, 3, 4, 5, 6];

export const EXTRA_TEMPLATES: Template[] = [
  // ══════════ 图形认知 (math.shape，全程零识字：听音点图形 + 形状实物连线) ══════════
  ...LEVELS.map((lv): Template => ({
    skill: 'math.shape',
    level: lv,
    gen: (rng, seq) => {
      const poolCount = lv === 1 ? 3 : lv === 2 ? 4 : lv === 3 ? 5 : lv === 4 ? 6 : 7;
      const pool = SHAPES.slice(0, poolCount);
      // L3 起穿插「图形 ↔ 生活中的物品」连线题（无需认字）
      if (lv >= 3 && seq % 3 === 1) {
        const pairCount = lv <= 4 ? 2 : 3;
        const picked = rng.sample(pool, pairCount);
        const left = picked.map((s) => ({ id: s.kind, shape: s.kind, color: s.color }));
        const right = rng.shuffle(picked).map((s) => ({
          id: s.kind, emoji: s.obj, voice: { atoms: [s.atom], text: s.name },
        }));
        return {
          kind: 'link',
          stem: { atoms: ['q_find_shape_obj'], text: '把形状一样的好朋友连起来' },
          visual: { kind: 'link', left } as Visual,
          options: right,
          answer: left.map((l) => l.id),
          hint: { atoms: ['hint_link'], text: '先点左边的图形，再点右边长得很像的东西' },
          explain: { atoms: ['explain_link'], text: '每对好朋友都连好啦' },
          distractorTags: ['图形与实物配对'],
        };
      }

      const target = rng.pick(pool);
      const optCount = lv === 1 ? 2 : lv <= 3 ? 3 : 4;
      const others = rng.sample(pool.filter((s) => s.kind !== target.kind), optCount - 1);
      const options: Option[] = rng.shuffle([target, ...others]).map((s) => ({
        id: s.kind,
        shape: s.kind,
        color: s.color,
        voice: { atoms: [s.atom], text: s.name },
      }));
      return {
        kind: 'choice',
        stem: { atoms: ['q_find_shape', target.atom], text: `听一听，找出「${target.name}」` },
        options,
        answer: target.kind,
        hint: { atoms: ['hint_shape'], text: '数一数有几条边、几个尖尖的角' },
        explain: { atoms: ['this_is', target.atom], text: `这个就是${target.name}` },
        distractorTags: ['正方形与长方形混淆', '形状认知混淆'],
      };
    },
  })),

  // ══════════ 找规律 (math.pattern) ══════════
  ...LEVELS.map((lv): Template => ({
    skill: 'math.pattern',
    level: lv,
    gen: (rng) => {
      const pickTwo = rng.sample([...PATTERN_ANIMALS], 3);
      const [a, b, c] = pickTwo;
      let seqAnimals: string[];
      if (lv <= 2) {
        // ABAB? -> A
        seqAnimals = [a, b, a, b, a];
      } else if (lv <= 4) {
        // AABBAA? -> B 或 ABCAB? -> C
        seqAnimals = rng.bool() ? [a, a, b, b, a, a] : [a, b, c, a, b, c];
      } else {
        // AABAAB? -> A
        seqAnimals = [a, a, b, a, a, b];
      }
      const answerAnimal = seqAnimals[seqAnimals.length - 1];
      const cells = seqAnimals.slice(0, -1).map((animal) => ({ animal }));
      cells.push({ unknown: true } as unknown as { animal: string });

      const optCount = lv <= 2 ? 2 : 3;
      const pool = lv <= 2 ? [a, b] : [a, b, c];
      const opts: Option[] = rng.shuffle(pool.slice(0, optCount)).map((id) => ({
        id,
        animal: id,
        voice: { text: ANIMAL_NAMES[id] ?? id },
      }));
      if (!opts.some((o) => o.id === answerAnimal)) {
        opts[0] = { id: answerAnimal, animal: answerAnimal, voice: { text: ANIMAL_NAMES[answerAnimal] ?? answerAnimal } };
      }

      return {
        kind: 'choice',
        stem: { atoms: ['q_find_pattern'], text: '想一想，问号处应该放哪一个？' },
        visual: { kind: 'pattern', cells },
        options: rng.shuffle(opts),
        answer: answerAnimal,
        hint: { atoms: ['hint_pattern'], text: '读一读前面的顺序，看看怎么重复' },
        explain: { atoms: ['explain_pattern'], text: '按前面的顺序重复排下去就对啦' },
        distractorTags: ['周期规律混淆'],
      };
    },
  })),

  // ══════════ 时间认知 (math.time) ══════════
  ...LEVELS.map((lv): Template => ({
    skill: 'math.time',
    level: lv,
    gen: (rng) => {
      const hour = rng.int(1, 12);
      const isHalf = lv >= 3 && lv <= 4;
      const isPlusOne = lv >= 5;
      const minute = isHalf ? 30 : 0;
      const ansHour = isPlusOne ? ((hour % 12) + 1) : hour;
      const labelFor = (h: number, half: boolean) => (half ? `${h}:30` : `${h}:00`);
      const atomsFor = (h: number, half: boolean) => [`n_${h}`, half ? 'time_half' : 'time_oclock'];

      const wrongHours = new Set<number>([ansHour]);
      const optCount = lv === 1 ? 2 : lv <= 3 ? 3 : 4;
      let guard = 0;
      while (wrongHours.size < optCount && guard++ < 40) {
        const cand = ((ansHour - 1 + rng.int(1, 5)) % 12) + 1;
        wrongHours.add(cand);
      }

      const options: Option[] = rng.shuffle([...wrongHours]).map((h) => ({
        id: `t_${h}_${minute}`,
        text: labelFor(h, isHalf),
        voice: { atoms: atomsFor(h, isHalf), text: labelFor(h, isHalf) },
      }));

      return {
        kind: 'choice',
        stem: isPlusOne
          ? { atoms: ['q_time_plus_one'], text: '再过 1 小时是几点？' }
          : { atoms: ['q_what_time'], text: '钟面上现在是几点？' },
        visual: { kind: 'clock', hour, minute },
        options,
        answer: `t_${ansHour}_${minute}`,
        hint: { atoms: ['hint_clock'], text: '短针看几点，长针指着 12 是整点、指着 6 是半点' },
        explain: {
          atoms: ['this_is', ...atomsFor(ansHour, isHalf)],
          text: `答案是 ${labelFor(ansHour, isHalf)}`,
        },
        distractorTags: ['时针分针混淆'],
      };
    },
  })),

  // ══════════ 数序与排队 (math.order) ══════════
  ...LEVELS.map((lv): Template => ({
    skill: 'math.order',
    level: lv,
    gen: (rng) => {
      const count = lv <= 3 ? 3 : 4;
      const maxN = lv <= 2 ? 10 : lv <= 4 ? 15 : 20;
      const desc = lv >= 5 && rng.bool();
      const picked = rng.sample(Array.from({ length: maxN }, (_, i) => i + 1), count);
      const sorted = [...picked].sort((a, b) => (desc ? b - a : a - b));
      let shuffled = rng.shuffle([...sorted]);
      if (shuffled.every((v, idx) => v === sorted[idx])) {
        shuffled = [...sorted.slice(1), sorted[0]];
      }

      return {
        kind: 'order',
        stem: {
          atoms: [desc ? 'q_order_desc' : 'q_order_asc'],
          text: desc ? '按从大到小给数字排排队！' : '按从小到大给数字排排队！',
        },
        options: shuffled.map((n) => ({
          id: `n${n}`,
          text: String(n),
          voice: { atoms: [`n_${n}`], text: String(n) },
        })),
        answer: sorted.map((n) => `n${n}`),
        hint: { atoms: ['hint_order'], text: desc ? '先找最大的数放第 1 个' : '先找最小的数放第 1 个' },
        explain: {
          atoms: ['explain_order', ...sorted.map((n) => `n_${n}`)],
          text: `正确顺序是 ${sorted.join('、')}`,
        },
        distractorTags: ['大小顺序颠倒'],
      };
    },
  })),

  // ══════════ 象形字连线拓展 (han.pictograph L2-L3) ══════════
  ...([2, 3] as Level[]).map((lv): Template => ({
    skill: 'han.pictograph',
    level: lv,
    gen: (rng) => {
      const pairCount = lv === 2 ? 2 : 3;
      const picked = rng.sample(PICTO_LINKS, pairCount);
      const left = picked.map(([ch]) => ({ id: ch, text: ch }));
      const right = rng.shuffle(picked).map(([ch, pic, word]) => ({
        id: ch,
        emoji: pic,
        voice: { atoms: [`han_${ch}`], text: word },
      }));
      return {
        kind: 'link',
        stem: { atoms: ['q_link_pair'], text: '把汉字和对应的图画连起来' },
        visual: { kind: 'link', left },
        options: right,
        answer: left.map((l) => l.id),
        hint: { atoms: ['hint_link'], text: '先点左边的汉字，再点右边对应的图画' },
        explain: { atoms: ['explain_link'], text: '每对汉字和图画都连对啦' },
        distractorTags: ['象形字配对不熟'],
      };
    },
  })),
];
