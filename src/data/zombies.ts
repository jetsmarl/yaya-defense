import type { ZombieDef } from '../core/battle-types';

/**
 * 12 种僵尸 —— 全部滑稽可爱,不恐怖:圆润身形、大眼睛、傻笑,被打倒时滑稽摔倒。
 * 本文件只有数据,严禁 import Phaser(见 core/types.ts 的约定)。
 *
 * ⚠ id 是与关卡配置约定的固定契约,不可改名:
 *   basic / cone / bucket / pole / newspaper / football / dancer / balloon /
 *   digger / confuse / icecar / boss
 * 贴图 key 对应 `zombie_<id>` 与 `zombie_<id>_bare`(见 art/zombies.ts)。
 *
 * ────────────────────────────────────────────────────────────────────────────
 * 出场梯度(minWave = 档位,与关卡梯度一一对应,不是"第几波"的字面意思)
 * ────────────────────────────────────────────────────────────────────────────
 *   档 1  第一关(前院草坪)   basic / cone
 *   档 2  第二关             + pole / bucket
 *   档 3  第三关             + newspaper / football
 *   档 4  拼音关             + confuse / dancer
 *   档 5  屋顶关             + balloon / digger / icecar
 *   档 6  Boss 综合测评关     boss
 * 战斗层按关卡配置投放;同一关内建议波次越靠后才放档位越高的,
 * 第一波永远只有 basic / cone,给 5 岁孩子留足布阵时间。
 *
 * ────────────────────────────────────────────────────────────────────────────
 * 战斗层行为契约(11 种 ZombieBehavior 全覆盖,每种都必须实现真实行为)
 * ────────────────────────────────────────────────────────────────────────────
 * walk       正常向左推进,遇到同行植物停下啃食(bite = 每秒伤害)。
 * armor      armor 先扣光才扣 hp。磁力花(magnet)可直接吸走护甲 → 立刻切 bare 贴图。
 *            护甲破碎/被吸走时换 `zombie_<id>_bare`,外形要能一眼看出"帽子没了"。
 * jump       只对**遇到的第一棵**植物起跳:滞空 abilityMs,落到该植物左侧一格,
 *            之后按 walk 处理,不再重复跳。滞空中仍可被子弹命中(别做成无敌)。
 * rage       护甲(报纸)清零后 speed × 2(0.30 → 0.60,仍 ≤ 0.7),bite 不变。
 *            表情可以气鼓鼓,但不要变凶恶。
 * fast       高速高血,0.65 格/秒走完 9 格约 14 秒。建议同屏最多 1 只,
 *            且只在关卡最后一段投放,给孩子留出反应时间。
 * summon     每 abilityMs 在**相邻上下行**各召唤 1 只 basic(血量取 basic 的 60%),
 *            小弟自己不再召唤(防指数增长);同屏总数建议上限 12;
 *            舞王被击倒后立即停止召唤。
 * fly        飞行时**忽略植物碰撞**(不啃食,直接从植物头顶飘过),但仍可被子弹命中
 *            —— 不要做成"打不到的敌人",孩子会挫败。护甲(气球)清零 → 落地转 walk。
 * dig        入场后下潜 abilityMs(潜行中不吃植物;建议此时也不受伤害),
 *            以 speed 向左穿过整排植物,在**第 0 列格内**出土,然后**转向右**反向推进,
 *            从背后啃植物(反向速度建议 speed × 0.8)。
 *            ⚠ 出土点在草坪内,绝不能触发 reachHouse / 戴夫护盾;
 *            反向走到右边界就安静离场,同样不扣护盾。
 * quizShield 盾(armor)存在时本体免疫伤害,子弹最多把盾削到 1 点,**永远打不破**;
 *            答对一道 confuseSkill 对应的辨析题才能破盾(破盾给阳光奖励)。
 *            建议触发时机:走到第 6 列时弹一次题,别一入场就打断布阵。
 *            答错不惩罚,给提示后可再答(不卡关是硬规则)。破盾后按 walk 处理。
 * iceTrail   免疫 slow / freeze(冰豆对它无效),走过的格子留冰痕(纯视觉,不惩罚植物)。
 *            冰车(armor)被打碎后失去免疫,退回 walk —— 让孩子看到"打车有用"。
 * boss       每掉 25% 血弹一道综合题(阶段题),两次阶段题最短间隔 abilityMs;
 *            答对给额外伤害或阳光,答错只给提示不掉血惩罚。走得极慢(0.22),
 *            只在综合测评关投放。进屋同样走戴夫护盾,不判失败。
 *
 * 节奏:基准 0.35 格/秒(9 格约 26 秒),全场最快 0.65,rage 后 0.60,都不超过 0.7。
 * 本体 hp 都压在 80..220(Boss 除外),硬的是护甲 —— 让孩子有"打掉了!"的成就感。
 */

export type ZombieId =
  | 'basic'
  | 'cone'
  | 'bucket'
  | 'pole'
  | 'newspaper'
  | 'football'
  | 'dancer'
  | 'balloon'
  | 'digger'
  | 'confuse'
  | 'icecar'
  | 'boss';

const DEFS = {
  basic: {
    id: 'basic', name: '迷糊僵尸',
    hp: 100, armor: 0, speed: 0.35, bite: 30,
    behavior: 'walk', color: 0x9dbfa0, minWave: 1,
    desc: '走得慢吞吞,还老是走神。被打倒会一屁股坐下,一点都不吓人。',
  },
  cone: {
    id: 'cone', name: '路障小子',
    hp: 100, armor: 200, speed: 0.35, bite: 30,
    behavior: 'armor', color: 0xa9c3a2, minWave: 1,
    desc: '把路障锥当帽子戴,神气得很。帽子掉了就只剩普通的小身板。',
  },
  pole: {
    id: 'pole', name: '蹦跳鬼',
    hp: 90, armor: 0, speed: 0.45, bite: 25,
    behavior: 'jump', abilityMs: 900, color: 0xb8c9a0, minWave: 2,
    desc: '踩着跳跳杆,一下跳过你的第一棵植物。跳过之后就只能乖乖啃啦。',
  },
  bucket: {
    id: 'bucket', name: '铁桶胖',
    hp: 120, armor: 500, speed: 0.30, bite: 35,
    behavior: 'armor', color: 0xa6bdb2, minWave: 2,
    desc: '圆圆胖胖,头上扣着大铁桶。桶很硬,磁力花一吸就飞走啦。',
  },
  newspaper: {
    id: 'newspaper', name: '报纸爷爷',
    hp: 110, armor: 120, speed: 0.30, bite: 30,
    behavior: 'rage', color: 0xc6c2ac, minWave: 3,
    desc: '一边走一边看报纸。报纸被撕掉就气鼓鼓地加快脚步 —— 但也就快一点点。',
  },
  football: {
    id: 'football', name: '橄榄球小子',
    hp: 220, armor: 160, speed: 0.65, bite: 45,
    behavior: 'fast', color: 0xa8b8c8, minWave: 3,
    desc: '抱着球冲刺,是全场跑得最快的家伙。多放几棵射手一起打才拦得住。',
  },
  confuse: {
    id: 'confuse', name: '混淆小鬼',
    hp: 120, armor: 150, speed: 0.30, bite: 25,
    behavior: 'quizShield', color: 0xbfa8c8, minWave: 4,
    confuseSkill: 'han.confuse',
    desc: '举着写反的 b / d 和 己 / 已,躲在答题泡泡里。子弹打不破泡泡,答对一道辨析题才行!',
  },
  dancer: {
    id: 'dancer', name: '舞王',
    hp: 140, armor: 0, speed: 0.30, bite: 25,
    behavior: 'summon', abilityMs: 9000, color: 0xc9a2c4, minWave: 4,
    desc: '穿着亮片外套边走边跳,每跳一段就喊来两个小弟。先请他下场,小弟就不来了。',
  },
  balloon: {
    id: 'balloon', name: '气球小子',
    hp: 80, armor: 60, speed: 0.40, bite: 20,
    behavior: 'fly', color: 0xa9c8c4, minWave: 5,
    desc: '牵着大气球从植物头顶飘过去。气球一破就"噗"地落到地上走路。',
  },
  digger: {
    id: 'digger', name: '矿工',
    hp: 120, armor: 160, speed: 0.40, bite: 30,
    behavior: 'dig', abilityMs: 2600, color: 0xb0b89c, minWave: 5,
    desc: '戴着头灯挖地道,一直挖到草坪最左边,再探出头往回走。记得在最左边也种一棵!',
  },
  icecar: {
    id: 'icecar', name: '冰车',
    hp: 150, armor: 300, speed: 0.40, bite: 40,
    behavior: 'iceTrail', color: 0xa8c8dc, minWave: 5,
    desc: '开着小车压过草坪,身后留下一条冰痕。冰豆冻不住它,先把小车打散吧。',
  },
  boss: {
    id: 'boss', name: '粗心大王',
    hp: 1200, armor: 0, speed: 0.22, bite: 50,
    behavior: 'boss', abilityMs: 12000, color: 0xb0a8c8, minWave: 6,
    desc: '戴着歪歪的皇冠,走得慢但特别结实。每打掉四分之一血就弹一道综合题,答对就能狠狠打他一下!',
  },
} satisfies Record<ZombieId, ZombieDef>;

export const ZOMBIES: Record<string, ZombieDef> = DEFS;

/** 图鉴顺序 = 出场梯度顺序,从最弱到 Boss */
export const ZOMBIE_ORDER: ZombieId[] = [
  'basic', 'cone', 'pole', 'bucket', 'newspaper', 'football',
  'confuse', 'dancer', 'balloon', 'digger', 'icecar', 'boss',
];

export function zombieById(id: string): ZombieDef {
  return ZOMBIES[id] ?? ZOMBIES.basic;
}