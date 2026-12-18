/**
 * 战场语音原子 + 植物 / 僵尸中文名。
 *
 * 和 data/atoms.ts 的关系:这里只放「战场专属」的新短语,数字 / 运算符 / 通用提示
 * 一律复用主词典(battleAtomText 会回落到 atoms.atomText),避免两份词典打架。
 * 合并进主词典时:把 ATOMS_BATTLE 的键值并进 FIXED,pname_ / zname_ 两个前缀
 * 按 plantName / zombieName 的规则解析即可。
 *
 * 纪律:题目里出现的每个原子都必须能解析出中文朗读文本,否则 CI audit 会失败。
 * 未知 id 也要有兜底中文名('植物' / '僵尸'),保证句子永远读得通,不会漏出英文 id。
 */
import { atomText } from './atoms';
import { PLANTS } from './plants';

/**
 * 植物中文名兜底表。PLANTS 里有的优先用 PLANTS(和游戏内显示保持一致),
 * 这里覆盖 levels.ts 已经排进关卡、但 plants.ts 可能还没补上的新植物。
 */
const PLANT_NAMES: Record<string, string> = {
  sunbean: '阳光豆',
  peasprout: '豆芽射手',
  stonewall: '石坚果',
  twinbean: '双管豆',
  icebean: '冰豆',
  popcorn: '爆米花',
  gatlingpea: '连发菇',
  magnetflower: '磁力花',
  firebean: '火豆',
  torchwood: '火炬木',
  moonflower: '月光花',
  puffshroom: '喷喷菇',
  goldsun: '金阳光',
  ironwall: '铁坚果',
};

/**
 * 僵尸中文名兜底表。zombies.ts 可能还不存在,所以这里不 import 它:
 * id 取自 levels.ts 各波次的 types,另有几个按 ZombieBehavior 命名的别名。
 * 快照里出现表外的 id 时统一读作「僵尸」,句子依然通顺。
 */
const ZOMBIE_NAMES: Record<string, string> = {
  basic: '迷糊僵尸',
  cone: '尖帽僵尸',
  pole: '撑杆僵尸',
  bucket: '铁桶胖',
  newspaper: '报纸僵尸',
  football: '冲锋僵尸',
  confuse: '混淆小鬼',
  dancer: '跳舞僵尸',
  balloon: '气球僵尸',
  digger: '挖洞僵尸',
  icecar: '冰车僵尸',
  boss: '僵尸大王',
  // 行为别名(战斗层若用行为名当 id 也能读出来)
  fast: '飞毛腿僵尸',
  runner: '飞毛腿僵尸',
  jump: '跳跳僵尸',
  jumper: '跳跳僵尸',
  rage: '暴走僵尸',
  armor: '铁甲僵尸',
  summon: '召唤僵尸',
  summoner: '召唤僵尸',
  fly: '飞行僵尸',
  flyer: '飞行僵尸',
  dig: '挖洞僵尸',
  shield: '护盾僵尸',
  quizShield: '护盾僵尸',
  iceTrail: '滑冰僵尸',
};

/** plants.ts 里还没有的植物,阳光造价兜底(只在 PLANTS 缺项时用到) */
const PLANT_COST_FALLBACK: Record<string, number> = {
  sunbean: 50,
  peasprout: 100,
  stonewall: 50,
  twinbean: 200,
  icebean: 175,
  popcorn: 150,
  gatlingpea: 350,
  magnetflower: 200,
  firebean: 150,
  torchwood: 175,
  moonflower: 50,
  puffshroom: 75,
  goldsun: 150,
  ironwall: 125,
};

/** 不攻击的植物:不能当「打倒僵尸」的主角,否则题目和孩子的操作对不上 */
const NO_ATTACK = new Set([
  'sunbean', 'stonewall', 'magnetflower', 'goldsun', 'ironwall', 'torchwood', 'moonflower',
]);

interface PlantLike {
  name?: unknown;
  cost?: unknown;
  damage?: unknown;
  attackMs?: unknown;
}

/**
 * 结构化视图:plants.ts 正在被并行扩写,这里只取用得到的字段,
 * 字段缺失 / 改名都不会让本文件编译失败或运行崩溃。
 */
const PLANT_TABLE = PLANTS as unknown as Record<string, PlantLike | undefined>;

/** 植物中文名(未知 id 读作「植物」) */
export function plantName(id: string): string {
  const d = PLANT_TABLE[id];
  if (d && typeof d.name === 'string' && d.name) return d.name;
  return PLANT_NAMES[id] ?? '植物';
}

/** 僵尸中文名(未知 id 读作「僵尸」) */
export function zombieName(id: string): string {
  return ZOMBIE_NAMES[id] ?? '僵尸';
}

/** 阳光造价:优先 plants.ts 的真实值,缺失时用兜底表 */
export function plantCost(id: string): number {
  const d = PLANT_TABLE[id];
  const raw = d && typeof d.cost === 'number' ? d.cost : PLANT_COST_FALLBACK[id];
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 100;
}

/** 这种植物会不会打僵尸(阳光豆 / 石坚果之流不会) */
export function plantAttacks(id: string): boolean {
  if (NO_ATTACK.has(id)) return false;
  const d = PLANT_TABLE[id];
  if (d && typeof d.damage === 'number' && typeof d.attackMs === 'number') {
    return d.damage > 0 || d.attackMs > 0;
  }
  return true;
}

/** 造价可信的植物 id(用于阳光应用题,保证数字和游戏一致) */
export const COST_KNOWN_PLANTS: string[] = Object.keys(PLANT_COST_FALLBACK);

export const plantAtom = (id: string): string => `pname_${id}`;
export const zombieAtom = (id: string): string => `zname_${id}`;

/** 战场专属短语。键前缀 b_,避免和主词典撞名。 */
export const ATOMS_BATTLE: Record<string, string> = {
  // ── 名词与量词 ──
  // 行列坐标(和塔防网格同构)
  b_planted_at: '种在',
  b_row_word: '行',
  b_col_no: '第',
  b_col_word: '列',
  b_which_row: '问的是第几行',
  b_which_col: '问的是第几列',
  b_space_ask_row: '种在第几行',
  b_space_ask_col: '种在第几列',
  hint_row_first: '先从上往下数行,再从左往右数列',
  b_word_sun_missing_q: '还差几个阳光',
  b_and_word: '和',
  b_more_word: '多',
  b_is_bigger_word: '种得最多',
  b_remember_what: '记住刚才的画面',
  b_how_many: '有几个',
  b_plant: '植物',
  b_zombie: '僵尸',
  b_ke_plant: '棵植物',
  b_zhi_zombie: '只僵尸',
  b_ge_zombie: '个僵尸',
  b_sun_unit: '个阳光',
  b_ge_cell: '个格子',
  b_row: '行',
  b_col: '列',
  b_row_no: '第',
  b_your: '你的',
  b_lawn: '草坪上',

  // ── 点数题干 ──
  b_count_zombies: '数一数,草坪上有几只僵尸',
  b_count_plants: '数一数,草坪上种了几棵植物',
  b_count_both: '植物和僵尸合起来,一共有几个',
  b_count_type_pre: '数一数,',
  b_count_type_zombie_suf: '有几只',
  b_count_type_plant_suf: '有几棵',
  b_count_newwave: '又来了一小队僵尸,数一数有几只',
  b_count_newplants: '你想再种一小队植物,数一数有几棵',
  b_count_other_pre: '这一小队一共',
  b_count_other_mid: '只僵尸,其中',
  b_count_other_suf: '只是',
  b_count_other_q: '。别的僵尸有几只',
  b_count_plant_other_pre: '这一小队一共',
  b_count_plant_other_mid: '棵植物,其中',
  b_count_plant_other_suf: '棵是',
  b_count_plant_other_q: '。别的植物有几棵',

  // ── 加法题干 ──
  b_kill_first: '先打倒了',
  b_kill_already: '已经打倒了',
  b_kill_then: '个僵尸,又打倒了',
  b_kill_last: '个僵尸,最后打倒了',
  b_kill_sum_q: '个僵尸,一共打倒几个',
  b_kill_and_plant: '个僵尸,',
  b_kill_by: '打倒了',
  b_plant_first: '你先种了',
  b_plant_then: '棵植物,又种了',
  b_plant_sum_q: '棵,现在一共有几棵',

  // ── 减法题干 ──
  b_sub_had: '原来有',
  b_sub_eaten: '棵植物,僵尸吃掉了',
  b_sub_left_q: '棵,还剩几棵',
  b_sub_z_had: '草坪上原来有',
  b_sub_z_killed: '只僵尸,你打倒了',
  b_sub_z_left_q: '只,还剩几只',
  b_sub_z_first: '只僵尸,先打倒了',
  b_sub_z_then: '只,又打倒了',
  b_sub_z_now_left_q: '只,现在还剩几只',

  // ── 比较题干 ──
  b_cmp_plant_zombie: '植物和僵尸,哪一边多',
  b_cmp_which_plant_more: '哪种植物种得多',
  b_cmp_which_zombie_more: '哪种僵尸多',
  b_cmp_which_most: '哪一种最多',
  b_cmp_row_q: ',哪一行的僵尸多',
  b_cmp_row_mid: '只僵尸,第',
  b_more_how_many_zhi: '多几只',
  b_more_how_many_ke: '多几棵',
  b_cmp_sum_than_pre: '和',
  b_cmp_sum_than_mid: '合起来,比',
  b_cmp_sum_than_suf: '多几个',

  // ── 应用题题干 ──
  b_word_zombie_had: '草坪上有',
  b_word_zombie_come: '只僵尸,又走来',
  b_word_zombie_sum_q: '只,一共有几只',
  b_word_row_has: '一行有',
  b_word_planted: '个格子,已经种了',
  b_word_empty_q: '棵植物,还有几个空格子',
  b_word_zombie_killed: '只僵尸,打倒了',
  b_word_zombie_more_come: '只,又走来',
  b_word_zombie_now_q: '只,现在有几只',
  b_word_sun_have: '你有',
  b_word_sun_plant_cost: '个阳光,种一株',
  b_word_sun_need: '要',
  b_word_sun_left_q: '个阳光,种完还剩几个',
  b_word_sun_gap_q: '个阳光,还要几个阳光才够',
  b_word_sun_enough_q: '个阳光,够不够',
  b_word_sun_two_cost: '个阳光,再种一株',
  b_word_sun_two_left_q: '个阳光,种完两株还剩几个',
  b_word_sun_pair_pre: '种一株',
  b_word_sun_pair_mid: '要',
  b_word_sun_pair_and: '个阳光,种一株',
  b_word_sun_pair_q: '个阳光,一共要几个阳光',
  b_word_sun_first_cost: '个阳光,先种一株',
  b_enough: '够',
  b_not_enough: '不够',

  // ── 空间方位题干 ──
  b_space_from_top: '从上往下数,',
  b_space_from_left: '从左往右数,',
  b_space_compare_pre: '在',
  b_space_updown_q: '的上面还是下面',
  b_space_leftright_q: '的左边还是右边',
  b_space_up: '上面',
  b_space_down: '下面',
  b_space_put: '把',
  b_space_at: '种在',
  b_space_left_cells_q: '。它左边有几个格子',
  b_space_right_cells_q: '。它右边有几个格子',
  b_space_up_rows_q: '。它上面有几行',
  b_space_down_rows_q: '。它下面有几行',
  b_space_drag_rowcol: '。先拖行号,再拖列号',
  b_space_zombie_from: '僵尸从哪边走过来',
  b_space_neighbor_pre: '在',
  b_space_neighbor_mid: '。',
  b_space_neighbor_step: '在它下面一行、右边一列',
  b_space_neighbor_q: '在第几行第几列?先拖行号,再拖列号',
  b_space_row_slot: '行',
  b_space_col_slot: '列',

  // ── 分解组成题干 ──
  b_comp_want: '想种',
  b_comp_have: ',已经种了',
  b_comp_gap_plant_q: ',还要种几棵',
  b_comp_want_kill: '想打倒',
  b_comp_have_kill: '只僵尸,已经打倒了',
  b_comp_gap_kill_q: '只,还要打倒几只',
  b_comp_sun_mid: '个阳光,凑成',
  b_comp_sun_gap_q: '个,还要几个阳光',
  b_comp_sun_plant_pre: '种一株',
  b_comp_sun_plant_mid: '要',
  b_comp_sun_plant_have: '个阳光,你有',
  b_comp_sun_plant_gap_q: '个,还要几个才够',
  b_comp_split_pre: '一百个阳光分成两堆,一堆',
  b_comp_split_q: '个,另一堆几个',
  b_comp_two_plant_pre: '一株',
  b_comp_two_plant_mid: '个阳光,一株',
  b_comp_two_plant_sum: '个阳光,一共',
  b_comp_two_plant_have: '个。你有',
  b_comp_two_plant_gap_q: '个,还要几个才够两株',
  b_comp_slot: '□',

  // ── 记忆题干 ──
  b_mem_watch_wave: '看好啦,这一波僵尸来了',
  b_mem_watch_next: '记住下一波要来的僵尸',
  b_mem_q_total: '刚才那一波一共有几只僵尸',
  b_mem_q_type_pre: '刚才那一波,',
  b_mem_q_type_suf: '有几只',
  b_mem_q_most: '刚才那一波,哪种僵尸最多',
  b_mem_sum_suf: '一共几只',
  b_mem_diff_pre: '刚才那一波,',

  // ── 提示 ──
  b_hint_count_zombie: '用手指着僵尸,一只一只慢慢数',
  b_hint_count_plant: '指着植物,一棵一棵慢慢数',
  b_hint_count_type: '只数这一种,别把别的数进来',
  b_hint_count_other: '先把这一种去掉,再数剩下的',
  b_hint_count_both: '先数植物,再接着数僵尸',
  b_hint_add_kill: '先数先打倒的,再接着往下数',
  b_hint_add_three: '先把前两次加起来,记住得数,再加最后一次',
  b_hint_sub_eaten: '被吃掉的不算剩下的',
  b_hint_sub_two: '先减第一次,记住得数,再减第二次',
  b_hint_cmp_both: '两边都数一数,再比谁多',
  b_hint_cmp_diff: '从小的数往上数到大的,数了几步就多几个',
  b_hint_cmp_row: '一行一行数清楚,再比哪行多',
  b_hint_cmp_sum: '先把两种合起来,再和第三种比',
  b_hint_row_col: '先说行,再说列。行从上往下,列从左往右',
  b_hint_space_updown: '从上往下数,数字越大越靠下',
  b_hint_space_leftright: '从左往右数,数字越大越靠右',
  b_hint_space_left_cells: '它自己那一格不算,只数左边的',
  b_hint_space_up_rows: '它自己那一行不算,只数上面的',
  b_hint_space_step: '下面一行行数加一,右边一列列数加一',
  b_hint_sun_gap: '从有的往上数,数到要用的那个数',
  b_hint_sun_enough: '比一比,有的比要用的多就够',
  b_hint_sun_left: '从有的里面去掉要用的',
  b_hint_compose_sun: '想一想,再添几个十就凑成一百',
  b_hint_compose_plant: '已经种好的不算,只数还要种的',
  b_hint_recall: '在脑子里把刚才那一波再看一遍',
  b_hint_recall_type: '只想那一种僵尸,别把别的想起来',
  b_hint_two_step: '先算第一步,把得数记住,再算第二步',

  // ── 讲解 ──
  b_exp_zombie_total: '草坪上一共有',
  b_exp_plant_total: '草坪上一共有',
  b_exp_both_total: '植物和僵尸合起来一共',
  b_exp_type_has: '有',
  b_exp_other_has: '别的僵尸有',
  b_exp_other_plant_has: '别的植物有',
  b_exp_you_killed: '你种的',
  b_exp_killed_total: '一共打倒了',
  b_exp_eaten_not_left: '被吃掉的不算剩下的,',
  b_exp_left: '还剩',
  b_exp_zombie_left: '草坪上还剩',
  b_exp_more: '多',
  b_exp_row_more: '的僵尸多',
  b_exp_cell_is: '就是第',
  b_exp_left_cells: '它左边有',
  b_exp_up_rows: '它上面有',
  b_exp_rowcol: '先读行,再读列:',
  b_exp_sun_enough: '有的阳光比要用的多,够了',
  b_exp_sun_not_enough: '阳光还不够,再答几道题就攒够了',
  b_exp_sun_gap: '还要',
  b_exp_sun_left: '种完还剩',
  b_exp_sun_pair: '两株一共要',
  b_exp_mem_total: '刚才那一波一共',
  b_exp_mem_type: '刚才那一波,',
  b_exp_mem_most: '刚才那一波最多的是',
  b_exp_comp_gap: '还要',
  b_exp_comp_add: '再添',
  b_exp_comp_ok: '就凑够了',
};

/**
 * 战场原子的朗读文本。先查战场词典,再解析 pname_ / zname_,
 * 最后回落到主词典(数字、运算符、通用提示都在那边)。
 */
export function battleAtomText(atom: string): string | null {
  const own = ATOMS_BATTLE[atom];
  if (own) return own;
  if (atom.startsWith('pname_')) return plantName(atom.slice(6));
  if (atom.startsWith('zname_')) return zombieName(atom.slice(6));
  return atomText(atom);
}

/** 拼句(开发期 TTS 回退 / audit 抽查用),缺失原子会显式标出来 */
export function battleSentence(atoms: string[]): string {
  return atoms.map((a) => battleAtomText(a) ?? `[缺失:${a}]`).join('');
}