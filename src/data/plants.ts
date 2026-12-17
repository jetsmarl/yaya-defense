import type { SkillId } from '../core/types';
import type { PlantTrait } from '../core/battle-types';

/**
 * 46 种植物,全部原创命名与造型,不使用 PvZ 任何美术或名称。
 * 解锁条件绑定知识点掌握度 —— 让"学得好"直接变成"玩得强"。
 *
 * 六个族(图鉴分组,也是美术原型分组,见 src/art/plants.ts):
 *   shooter  射手系   12   豆荚 + 炮管,靠炮管数量/枪口形状/头冠区分
 *   flower   产能花系  8   花瓣环 + 花心,靠花瓣数与瓣形区分
 *   wall     墙系      6   高血肉盾,靠外壳/尖刺/叠层区分
 *   mushroom 菇系      6   伞盖 + 菇柄,靠伞盖弧度与斑点区分
 *   bomb     炸弹范围系 6   引信 + 火花,一次性
 *   special  特殊系    8   藤 / 星 / 伞等功能位
 *
 * 数值体系(战斗层按这套基准调平衡):
 *   cost 50~450 / hp 1~1800 / attackMs 400~2200 / damage 15~900
 *   基准射手 = 豆芽射手:100 阳光,20 伤害 / 1.5 秒 ≈ 13 dps。
 *   越贵越强,但攻击间隔也越长(手感慢,5 岁孩子看得清每一发)。
 *   产能花系是保底经济:阳光豆初始免费且不答题也产阳光 —— 硬规则,别改。
 */

export type PlantFamily = 'shooter' | 'flower' | 'wall' | 'mushroom' | 'bomb' | 'special';

export const FAMILY_NAMES: Record<PlantFamily, string> = {
  shooter: '射手系',
  flower: '产能花系',
  wall: '墙系',
  mushroom: '菇系',
  bomb: '炸弹范围系',
  special: '特殊系',
};

export type PlantId =
  // ── 射手系 12 ──
  | 'peasprout' | 'twinbean' | 'tribud' | 'icebean' | 'frostbell' | 'skewerbean'
  | 'firebean' | 'voltbean' | 'bouncebean' | 'punchbean' | 'longbean' | 'crownbean'
  // ── 产能花系 8 ──
  | 'sunbean' | 'dewdrop' | 'honeycup' | 'goldbell' | 'moonflower' | 'twinsun'
  | 'goldsun' | 'wishbloom'
  // ── 墙系 6 ──
  | 'stonewall' | 'ironwall' | 'thornnut' | 'jellyblock' | 'tallnut' | 'hugmelon'
  // ── 菇系 6 ──
  | 'puffshroom' | 'gatlingpea' | 'sleepshroom' | 'glowshroom' | 'healshroom' | 'fanfungus'
  // ── 炸弹范围系 6 ──
  | 'popcorn' | 'minebean' | 'frostbomb' | 'emberbomb' | 'boomnut' | 'giftbomb'
  // ── 特殊系 8 ──
  | 'magnetflower' | 'torchwood' | 'healvine' | 'springleaf' | 'twinklestar'
  | 'umbrellaleaf' | 'spikegrass' | 'rainbowvine';

export interface PlantDef {
  id: PlantId;
  name: string;
  /** 图鉴分组 + 美术原型选择 */
  family: PlantFamily;
  cost: number;
  hp: number;
  /**
   * 攻击 / 主动能力的间隔 ms;0 = 没有主动行为(纯被动:wall / sun / heal / magnet / boost / autoSun)。
   * 炸弹这里表示「种下到引爆」的引信时间。
   */
  attackMs: number;
  /** 单发伤害(不是一轮的总和);0 = 不造成伤害,只做功能 */
  damage: number;
  /** 产阳光间隔 ms;0 = 不产 */
  sunMs: number;
  sunAmount: number;
  /** 主特性,战斗层必须为它实现真实行为 */
  trait: PlantTrait;
  color: number;
  unlock: { skill?: SkillId; level?: number; mastery?: number } | null;
  desc: string;

  // ── 可选参数:不写就是下面的默认值,战斗层读的时候记得兜底 ──
  /** 一次攻击发射几发(同一条直线),默认 1。双管豆 2、豆豆王 3 */
  shots?: number;
  /** 行为覆盖几行,默认 1(本行);3 = 本行 + 上下行。multi 必为 3,弹跳/吹拂也可跨行 */
  lanes?: number;
  /** pierce:一发最多穿过几个敌人,默认 2 */
  pierceCount?: number;
  /** chain / bounce:最多跳跃或弹跳几次,默认 3 */
  chainCount?: number;
  /** splash:爆炸半径(格),默认 1;0 = 只炸自己这一格 */
  splashRadius?: number;
  /** burn:命中后每秒持续掉血,默认 0(不点燃) */
  burnDps?: number;
  /** burn:持续掉血的时间 ms,默认 3000 */
  burnMs?: number;
  /** slow:减速持续 ms,默认 3000;减速幅度战斗层统一取 0.5 倍速 */
  slowMs?: number;
  /** freeze:定身 ms,默认 1200。splash 带上它就是范围冰冻 */
  freezeMs?: number;
  /** heal:每秒治疗相邻植物的血量,默认 0 */
  healHps?: number;
  /** wall:被啃时反弹给啃食者的每秒伤害,默认 0 */
  thornsDps?: number;
  /** 每秒自我回血,默认 0 */
  regenHps?: number;
  /** boost:穿过它的子弹伤害倍率,默认 2 */
  boostMul?: number;
  /** 炸弹出土/arming 时间 ms,默认 0(立刻可炸)。埋埋豆要等 6 秒才武装 */
  armMs?: number;
  /** 爆炸时额外送出的阳光,默认 0 */
  sunOnBurst?: number;
  /** 能否挡住飞行 / 跳跃僵尸,默认 false */
  blocksFly?: boolean;
  /** 射程格数,默认 9(整行)。喷喷菇只有 4 格,所以便宜 */
  rangeCols?: number;
}

export const PLANTS: Record<PlantId, PlantDef> = {
  // ══════════ 射手系 12 ══════════
  peasprout: {
    id: 'peasprout', name: '豆芽射手', family: 'shooter', cost: 100, hp: 300,
    attackMs: 1500, damage: 20, sunMs: 0, sunAmount: 0, trait: 'shoot',
    color: 0x6abe30, unlock: null, desc: '最可靠的小射手,一颗一颗打僵尸',
  },
  twinbean: {
    id: 'twinbean', name: '双管豆', family: 'shooter', cost: 200, hp: 300,
    attackMs: 1500, damage: 20, sunMs: 0, sunAmount: 0, trait: 'shoot', shots: 2,
    color: 0x3fa34d, unlock: { skill: 'math.add', level: 3 }, desc: '两根炮管,一次吐两颗豆子',
  },
  tribud: {
    id: 'tribud', name: '三头芽', family: 'shooter', cost: 325, hp: 300,
    attackMs: 1600, damage: 20, sunMs: 0, sunAmount: 0, trait: 'multi', lanes: 3,
    color: 0x7ac943, unlock: { skill: 'math.count', level: 3 }, desc: '三个脑袋,上中下三行一起打',
  },
  icebean: {
    id: 'icebean', name: '冰豆', family: 'shooter', cost: 175, hp: 300,
    attackMs: 1700, damage: 20, sunMs: 0, sunAmount: 0, trait: 'slow', slowMs: 3000,
    color: 0x66d9ef, unlock: { skill: 'py.initial', level: 2 }, desc: '冰豆子让僵尸走得慢一半',
  },
  frostbell: {
    id: 'frostbell', name: '霜铃豆', family: 'shooter', cost: 300, hp: 300,
    attackMs: 2200, damage: 15, sunMs: 0, sunAmount: 0, trait: 'freeze', freezeMs: 1500,
    color: 0x9fe8ff, unlock: { skill: 'py.initial', level: 3 }, desc: '叮!铃一响,僵尸原地冻住一小会',
  },
  skewerbean: {
    id: 'skewerbean', name: '签签豆', family: 'shooter', cost: 250, hp: 300,
    attackMs: 1800, damage: 25, sunMs: 0, sunAmount: 0, trait: 'pierce', pierceCount: 3,
    color: 0x8fd14f, unlock: { skill: 'math.numeral', level: 2 }, desc: '尖尖的竹签豆,一串穿过三个僵尸',
  },
  firebean: {
    id: 'firebean', name: '火苗豆', family: 'shooter', cost: 225, hp: 300,
    attackMs: 1600, damage: 18, sunMs: 0, sunAmount: 0, trait: 'burn', burnDps: 12, burnMs: 3000,
    color: 0xff7a3d, unlock: { skill: 'han.radical', level: 2 }, desc: '火字旁的豆子,打中以后还要烧一会',
  },
  voltbean: {
    id: 'voltbean', name: '电光豆', family: 'shooter', cost: 350, hp: 300,
    attackMs: 2000, damage: 30, sunMs: 0, sunAmount: 0, trait: 'chain', chainCount: 3,
    color: 0xffe14d, unlock: { skill: 'think.logic', level: 3 }, desc: '闪电从一个僵尸跳到下一个身上',
  },
  bouncebean: {
    id: 'bouncebean', name: '弹力豆', family: 'shooter', cost: 275, hp: 300,
    attackMs: 1700, damage: 22, sunMs: 0, sunAmount: 0, trait: 'bounce', chainCount: 4,
    color: 0xff8fb8, unlock: { skill: 'math.pattern', level: 3 }, desc: '弹力豆在僵尸之间弹来弹去',
  },
  punchbean: {
    id: 'punchbean', name: '拳拳豆', family: 'shooter', cost: 250, hp: 320,
    attackMs: 1900, damage: 25, sunMs: 0, sunAmount: 0, trait: 'knockback',
    color: 0xe8613c, unlock: { skill: 'math.compare', level: 3 }, desc: '一拳把僵尸打退一格',
  },
  longbean: {
    id: 'longbean', name: '长筒豆', family: 'shooter', cost: 300, hp: 300,
    attackMs: 2200, damage: 70, sunMs: 0, sunAmount: 0, trait: 'shoot',
    color: 0x2f7a26, unlock: { skill: 'math.space', level: 3 }, desc: '长长的炮筒,一发就很疼,但是要等',
  },
  crownbean: {
    id: 'crownbean', name: '豆豆王', family: 'shooter', cost: 450, hp: 400,
    attackMs: 2100, damage: 45, sunMs: 0, sunAmount: 0, trait: 'shoot', shots: 3,
    color: 0xffb020, unlock: { skill: 'math.add', level: 6 }, desc: '戴王冠的豆王,一次三发,最贵的射手',
  },

  // ══════════ 产能花系 8 ══════════
  // 硬规则:阳光豆免费 + 不答题也产阳光,保证任何时候都不会卡死没资源。
  sunbean: {
    id: 'sunbean', name: '阳光豆', family: 'flower', cost: 50, hp: 300,
    attackMs: 0, damage: 0, sunMs: 8000, sunAmount: 5, trait: 'sun',
    color: 0xffd23f, unlock: null, desc: '慢慢产阳光,不答题也永远不会没资源',
  },
  dewdrop: {
    id: 'dewdrop', name: '露珠花', family: 'flower', cost: 75, hp: 260,
    attackMs: 0, damage: 0, sunMs: 8000, sunAmount: 6, trait: 'sun',
    color: 0x7fd8f7, unlock: { skill: 'py.vowel', level: 2 }, desc: '花瓣上结露珠,一颗露珠一点阳光',
  },
  honeycup: {
    id: 'honeycup', name: '蜜杯花', family: 'flower', cost: 150, hp: 320,
    attackMs: 0, damage: 0, sunMs: 7000, sunAmount: 10, trait: 'sun',
    color: 0xffc93c, unlock: { skill: 'math.count', level: 2 }, desc: '小杯子装满蜜,产阳光又快又多',
  },
  goldbell: {
    id: 'goldbell', name: '金铃花', family: 'flower', cost: 200, hp: 300,
    attackMs: 0, damage: 0, sunMs: 7500, sunAmount: 15, trait: 'sun',
    color: 0xffb020, unlock: { skill: 'py.vowel', level: 3 }, desc: '金铃铛一摇,掉出一大把阳光',
  },
  moonflower: {
    id: 'moonflower', name: '月光花', family: 'flower', cost: 100, hp: 250,
    attackMs: 0, damage: 0, sunMs: 9000, sunAmount: 8, trait: 'sun',
    color: 0x6f7fd0, unlock: { skill: 'py.vowel', level: 4 }, desc: '安安静静的月亮花,夜里也产阳光',
  },
  twinsun: {
    id: 'twinsun', name: '双阳花', family: 'flower', cost: 350, hp: 320,
    attackMs: 0, damage: 0, sunMs: 8000, sunAmount: 30, trait: 'sun',
    color: 0xffd23f, unlock: { skill: 'math.compose', level: 4 }, desc: '两朵花一起开,阳光加倍',
  },
  goldsun: {
    id: 'goldsun', name: '阳冠花', family: 'flower', cost: 425, hp: 400,
    attackMs: 0, damage: 0, sunMs: 7500, sunAmount: 40, trait: 'sun',
    color: 0xffe14d, unlock: { skill: 'math.money', level: 3 }, desc: '戴皇冠的大花,产阳光冠军',
  },
  wishbloom: {
    id: 'wishbloom', name: '许愿花', family: 'flower', cost: 200, hp: 300,
    attackMs: 0, damage: 0, sunMs: 0, sunAmount: 0, trait: 'autoSun',
    color: 0xb07cf0, unlock: { skill: 'think.memory', level: 3 }, desc: '许个愿,掉下的阳光自己飞进口袋',
  },

  // ══════════ 墙系 6 ══════════
  stonewall: {
    id: 'stonewall', name: '石坚果', family: 'wall', cost: 50, hp: 1600,
    attackMs: 0, damage: 0, sunMs: 0, sunAmount: 0, trait: 'wall',
    color: 0xc8a165, unlock: { skill: 'math.compare', mastery: 0.5 }, desc: '厚厚的石头果,替你挡住僵尸',
  },
  ironwall: {
    id: 'ironwall', name: '铁壳果', family: 'wall', cost: 125, hp: 1800,
    attackMs: 0, damage: 0, sunMs: 0, sunAmount: 0, trait: 'wall',
    color: 0xa8b4bd, unlock: { skill: 'math.shape', level: 3 }, desc: '包着铁壳,最硬的一堵墙',
  },
  thornnut: {
    id: 'thornnut', name: '刺刺果', family: 'wall', cost: 100, hp: 1200,
    attackMs: 0, damage: 0, sunMs: 0, sunAmount: 0, trait: 'wall', thornsDps: 30,
    color: 0x8a6f3a, unlock: { skill: 'han.pictograph', level: 3 }, desc: '谁啃它,谁扎嘴',
  },
  jellyblock: {
    id: 'jellyblock', name: '果冻墩', family: 'wall', cost: 75, hp: 900,
    attackMs: 0, damage: 0, sunMs: 0, sunAmount: 0, trait: 'wall', regenHps: 20,
    color: 0xff8fb8, unlock: { skill: 'han.freq', level: 2 }, desc: '软软的果冻,被啃了会自己长回来',
  },
  tallnut: {
    id: 'tallnut', name: '高高果', family: 'wall', cost: 125, hp: 1500,
    attackMs: 0, damage: 0, sunMs: 0, sunAmount: 0, trait: 'wall', blocksFly: true,
    color: 0xb07a45, unlock: { skill: 'math.compare', level: 4 }, desc: '长脖子高高果,飞过去的僵尸也挡得住',
  },
  hugmelon: {
    id: 'hugmelon', name: '抱抱瓜', family: 'wall', cost: 150, hp: 1700,
    attackMs: 0, damage: 0, sunMs: 0, sunAmount: 0, trait: 'wall', regenHps: 8,
    color: 0x4fae3a, unlock: { skill: 'han.word', level: 2 }, desc: '大胖瓜张开叶子抱住路,谁也过不去',
  },

  // ══════════ 菇系 6 ══════════
  puffshroom: {
    id: 'puffshroom', name: '喷喷菇', family: 'mushroom', cost: 50, hp: 200,
    attackMs: 1400, damage: 15, sunMs: 0, sunAmount: 0, trait: 'shoot', rangeCols: 4,
    color: 0xd9a7e8, unlock: null, desc: '夜里也醒着的便宜小菇,只打得近',
  },
  gatlingpea: {
    id: 'gatlingpea', name: '连发菇', family: 'mushroom', cost: 350, hp: 300,
    attackMs: 500, damage: 20, sunMs: 0, sunAmount: 0, trait: 'rapid',
    color: 0x9b5de5, unlock: { skill: 'math.add', level: 5 }, desc: '答对进位加法才拿得到,哒哒哒哒',
  },
  sleepshroom: {
    id: 'sleepshroom', name: '困困菇', family: 'mushroom', cost: 125, hp: 220,
    attackMs: 2200, damage: 15, sunMs: 0, sunAmount: 0, trait: 'freeze',
    freezeMs: 2000, rangeCols: 5,
    color: 0x7f6fd0, unlock: { skill: 'math.sub', level: 3 }, desc: '打哈欠的菇,让僵尸站着睡着',
  },
  glowshroom: {
    id: 'glowshroom', name: '灯灯菇', family: 'mushroom', cost: 75, hp: 200,
    attackMs: 0, damage: 0, sunMs: 9000, sunAmount: 5, trait: 'sun',
    color: 0x7ff0c0, unlock: { skill: 'han.freq', level: 3 }, desc: '会发光的小灯菇,晚上也帮你产阳光',
  },
  healshroom: {
    id: 'healshroom', name: '甜甜菇', family: 'mushroom', cost: 150, hp: 300,
    attackMs: 0, damage: 0, sunMs: 0, sunAmount: 0, trait: 'heal', healHps: 25,
    color: 0xffb3d0, unlock: { skill: 'han.freq', level: 4 }, desc: '甜甜的菇,给旁边的植物补身体',
  },
  fanfungus: {
    id: 'fanfungus', name: '扇扇菇', family: 'mushroom', cost: 150, hp: 300,
    attackMs: 1800, damage: 0, sunMs: 0, sunAmount: 0, trait: 'divert',
    color: 0x9fd8c0, unlock: { skill: 'ready.listen', level: 2 }, desc: '呼——把僵尸吹到隔壁那一行去',
  },

  // ══════════ 炸弹范围系 6 ══════════
  // hp 1 = 引爆即消失;attackMs = 引信时间;armMs = 引爆前的武装等待。
  popcorn: {
    id: 'popcorn', name: '爆米花', family: 'bomb', cost: 150, hp: 1,
    attackMs: 600, damage: 900, sunMs: 0, sunAmount: 0, trait: 'splash', splashRadius: 1,
    color: 0xff6b6b, unlock: { skill: 'math.compose', level: 3 }, desc: '砰!周围一圈全清空,自己也没了',
  },
  minebean: {
    id: 'minebean', name: '埋埋豆', family: 'bomb', cost: 50, hp: 200,
    attackMs: 600, damage: 900, sunMs: 0, sunAmount: 0, trait: 'splash',
    splashRadius: 0, armMs: 6000,
    color: 0xb07a45, unlock: { skill: 'math.sub', level: 2 }, desc: '埋在土里等一等,僵尸踩到就轰',
  },
  frostbomb: {
    id: 'frostbomb', name: '霜爆果', family: 'bomb', cost: 200, hp: 1,
    attackMs: 800, damage: 250, sunMs: 0, sunAmount: 0, trait: 'splash',
    splashRadius: 1, freezeMs: 3000,
    color: 0x7fd8f7, unlock: { skill: 'py.tone', level: 3 }, desc: '炸开一片冰,周围僵尸全冻住',
  },
  emberbomb: {
    id: 'emberbomb', name: '焰爆果', family: 'bomb', cost: 225, hp: 1,
    attackMs: 800, damage: 300, sunMs: 0, sunAmount: 0, trait: 'splash',
    splashRadius: 1, burnDps: 25, burnMs: 4000,
    color: 0xff7a3d, unlock: { skill: 'math.add', level: 4 }, desc: '炸开一团火,烧到的僵尸一直掉血',
  },
  boomnut: {
    id: 'boomnut', name: '轰轰果', family: 'bomb', cost: 300, hp: 1,
    attackMs: 900, damage: 900, sunMs: 0, sunAmount: 0, trait: 'splash', splashRadius: 2,
    color: 0xe04f5f, unlock: { skill: 'math.compose', level: 5 }, desc: '最大的炸弹,两格以内一起轰',
  },
  giftbomb: {
    id: 'giftbomb', name: '礼盒果', family: 'bomb', cost: 175, hp: 1,
    attackMs: 700, damage: 500, sunMs: 0, sunAmount: 0, trait: 'splash',
    splashRadius: 1, sunOnBurst: 50,
    color: 0xff8fb8, unlock: { skill: 'math.compose', level: 2 }, desc: '拆开礼物:炸一下,还送你 50 阳光',
  },

  // ══════════ 特殊系 8 ══════════
  magnetflower: {
    id: 'magnetflower', name: '磁力花', family: 'special', cost: 200, hp: 300,
    attackMs: 0, damage: 0, sunMs: 0, sunAmount: 0, trait: 'magnet',
    color: 0xf15bb5, unlock: { skill: 'han.confuse', level: 3 }, desc: '吸走僵尸的铁桶和帽子',
  },
  torchwood: {
    id: 'torchwood', name: '火炬芽', family: 'special', cost: 175, hp: 300,
    attackMs: 0, damage: 0, sunMs: 0, sunAmount: 0, trait: 'boost',
    boostMul: 2, burnDps: 10, burnMs: 2000,
    color: 0xff9a3d, unlock: { skill: 'han.radical', level: 3 }, desc: '豆子飞过火炬变大火球,伤害翻倍',
  },
  healvine: {
    id: 'healvine', name: '抱抱藤', family: 'special', cost: 150, hp: 400,
    attackMs: 0, damage: 0, sunMs: 0, sunAmount: 0, trait: 'heal', healHps: 25,
    color: 0x5cb840, unlock: { skill: 'think.memory', level: 2 }, desc: '藤蔓抱抱旁边的植物,慢慢治好它们',
  },
  springleaf: {
    id: 'springleaf', name: '弹弹叶', family: 'special', cost: 325, hp: 350,
    attackMs: 1600, damage: 20, sunMs: 0, sunAmount: 0, trait: 'bounce',
    chainCount: 5, lanes: 3,
    color: 0x4aa8e0, unlock: { skill: 'think.maze', level: 3 }, desc: '弹簧叶把子弹弹到上下行,能弹五个',
  },
  twinklestar: {
    id: 'twinklestar', name: '眨眨星', family: 'special', cost: 300, hp: 280,
    attackMs: 450, damage: 15, sunMs: 0, sunAmount: 0, trait: 'rapid',
    color: 0xffe14d, unlock: { skill: 'think.memory', level: 4 }, desc: '小星星眨眼睛,眨一下就打一发',
  },
  umbrellaleaf: {
    id: 'umbrellaleaf', name: '伞伞叶', family: 'special', cost: 125, hp: 800,
    attackMs: 0, damage: 0, sunMs: 0, sunAmount: 0, trait: 'wall', blocksFly: true,
    color: 0x4fae3a, unlock: { skill: 'han.pictograph', level: 4 }, desc: '大叶子撑成伞,飞来的僵尸被挡下',
  },
  spikegrass: {
    id: 'spikegrass', name: '尖尖草', family: 'special', cost: 100, hp: 600,
    attackMs: 0, damage: 0, sunMs: 0, sunAmount: 0, trait: 'wall', thornsDps: 45,
    color: 0x2f7a26, unlock: { skill: 'han.pictograph', level: 2 }, desc: '一地尖尖草,僵尸走过去脚就疼',
  },
  rainbowvine: {
    id: 'rainbowvine', name: '彩虹藤', family: 'special', cost: 325, hp: 350,
    attackMs: 1800, damage: 30, sunMs: 0, sunAmount: 0, trait: 'pierce', pierceCount: 5,
    color: 0xb07cf0, unlock: { skill: 'think.puzzle', level: 3 }, desc: '彩虹光穿过一整行,五个僵尸一起疼',
  },
};

/**
 * 图鉴 / 卡槽顺序 = PLANTS 的书写顺序(按族分组,族内便宜的在前)。
 * 用 Object.keys 派生,避免手写数组和 PLANTS 漂移。
 */
export const PLANT_ORDER: PlantId[] = Object.keys(PLANTS) as PlantId[];

export function isUnlocked(
  id: PlantId,
  skills: Record<SkillId, { level: number; mastery: number }>,
): boolean {
  const def = PLANTS[id];
  if (!def.unlock) return true;
  const { skill, level, mastery } = def.unlock;
  if (!skill) return true;
  const st = skills[skill];
  if (!st) return false;
  if (level !== undefined && st.level < level) return false;
  if (mastery !== undefined && st.mastery < mastery) return false;
  return true;
}