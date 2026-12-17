/**
 * 战斗契约 —— 植物特性 / 僵尸行为 / 战场快照。
 * 数据模块(植物、僵尸、题目)和战斗实现层都依赖这里,先钉死再并行开发。
 */

/** 植物特性。战斗层必须为每一种实现真实行为,不能只改数值。 */
export type PlantTrait =
  | 'sun'        // 定时产阳光
  | 'shoot'      // 单发直线
  | 'multi'      // 同时打三行(本行 + 上下行)
  | 'rapid'      // 高频连发
  | 'slow'       // 命中减速
  | 'freeze'     // 命中定身一小会
  | 'splash'     // 范围爆炸,自毁
  | 'pierce'     // 子弹穿透,可连续命中
  | 'chain'      // 闪电跳跃到附近敌人
  | 'burn'       // 命中后持续掉血
  | 'magnet'     // 吸走僵尸护甲
  | 'heal'       // 治疗相邻植物
  | 'boost'      // 经过的子弹增伤并点燃
  | 'divert'     // 把僵尸赶到相邻行
  | 'autoSun'    // 自动收集掉落的阳光
  | 'wall'       // 不攻击,高血肉盾
  | 'knockback'  // 命中击退
  | 'bounce';    // 子弹在敌人之间弹跳

/** 僵尸行为 */
export type ZombieBehavior =
  | 'walk'       // 普通推进
  | 'armor'      // 带护甲,护甲破了才掉本体血
  | 'jump'       // 跳过第一棵植物
  | 'rage'       // 护甲破损后加速
  | 'fast'       // 高速高血
  | 'summon'     // 定期召唤小弟
  | 'fly'        // 飞行,越过植物
  | 'dig'        // 挖地道到最左侧再反向推进
  | 'quizShield' // 护盾:答对一道题才能破防
  | 'iceTrail'   // 免疫减速
  | 'boss';      // 巨量血 + 阶段答题

export interface ZombieDef {
  id: string;
  name: string;
  hp: number;
  /** 护甲血量,0 = 无护甲 */
  armor: number;
  /** 格/秒。5 岁孩子需要慢节奏,基准 0.35 */
  speed: number;
  /** 每秒啃食伤害 */
  bite: number;
  behavior: ZombieBehavior;
  /** 召唤/挖洞等行为的间隔 ms */
  abilityMs?: number;
  color: number;
  /** 出场最早波次,避免第一关就上铁桶 */
  minWave: number;
  desc: string;
  /** 对应的易错点(混淆小鬼用) */
  confuseSkill?: string;
}

/**
 * 战场快照 —— 出题时读取真实战况,让题目和孩子的操作直接相关:
 * 「豆芽射手打了 3 个僵尸,又打了 2 个,一共打了几个?」
 */
export interface BattleSnapshot {
  plantsAlive: number;
  plantsByType: Record<string, number>;
  plantsEaten: number;
  zombiesAlive: number;
  zombiesByType: Record<string, number>;
  zombiesKilled: number;
  killedByPlant: Record<string, number>;
  sunCollected: number;
  sunBank: number;
  rows: number;
  cols: number;
  wave: number;
  waves: number;
  shieldsLeft: number;
  frozenZombies: number;
  /** 最近一次种植/击杀的植物 id,用于出题主角 */
  heroPlant: string;
  heroZombie: string;
}

export const EMPTY_SNAPSHOT: BattleSnapshot = {
  plantsAlive: 0, plantsByType: {}, plantsEaten: 0,
  zombiesAlive: 0, zombiesByType: {}, zombiesKilled: 0, killedByPlant: {},
  sunCollected: 0, sunBank: 150, rows: 5, cols: 9,
  wave: 1, waves: 3, shieldsLeft: 3, frozenZombies: 0,
  heroPlant: 'peasprout', heroZombie: 'basic',
};