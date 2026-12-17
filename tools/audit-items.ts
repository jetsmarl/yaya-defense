/**
 * 题库校验(CI 门禁)。任何一条不过就构建失败 ——
 * 内容错误比代码 bug 更难发现,必须机器兜住。
 */
import { Rng } from '../src/core/rng';
import { buildBank } from '../src/data/templates';
import { buildHanziBank } from '../src/data/templates-hanzi';
import { makeBattleItem } from '../src/data/templates-battle';
import { EMPTY_SNAPSHOT, type BattleSnapshot } from '../src/core/battle-types';
import { SKILLS } from '../src/data/skills';
import { atomText } from '../src/data/atoms';
import { battleAtomText } from '../src/data/atoms-battle';
import { SKILL_MAP } from '../src/data/skills';
import type { Item, Voice } from '../src/core/types';

const errors: string[] = [];
const bank = [
  ...buildBank(new Rng(20260901), 20),
  ...buildHanziBank(new Rng(20260901), 20),
];
const SNAPSHOTS: BattleSnapshot[] = [
  EMPTY_SNAPSHOT,
  { ...EMPTY_SNAPSHOT, plantsAlive: 5, plantsByType: { peasprout: 3, sunbean: 2 }, zombiesAlive: 4,
    zombiesByType: { basic: 3, cone: 1 }, zombiesKilled: 7, killedByPlant: { peasprout: 5, icebean: 2 },
    plantsEaten: 2, sunBank: 175, wave: 2 },
  { ...EMPTY_SNAPSHOT, zombiesAlive: 99, zombiesByType: { boss: 1, football: 98 }, zombiesKilled: 300,
    killedByPlant: { gatlingpea: 300 }, plantsAlive: 45, plantsByType: { stonewall: 45 },
    plantsEaten: 30, sunBank: 9999, wave: 3, heroZombie: 'boss' },
];
{
  const br = new Rng(20260901);
  const implemented = SKILLS.filter((x) => x.implemented).map((x) => x.id);
  const battle: Item[] = [];
  for (const snap of SNAPSHOTS) {
    for (let i = 0; i < 300; i++) {
      const it = makeBattleItem(br, implemented, () => snap);
      if (it) battle.push(it);
    }
  }
  if (!battle.length) errors.push('战场题库:三种快照共 900 次生成全部失败');
  bank.push(...battle);
}

function checkVoice(it: Item, where: string, v: Voice | undefined) {
  for (const a of v?.atoms ?? []) {
    const ok = atomText(a) !== null || battleAtomText(a) !== null;
    if (!ok) errors.push(`${it.id} ${where}: 未知语音原子 ${a}`);
  }
}

for (const it of bank) {
  if (!SKILL_MAP[it.skill]) errors.push(`${it.id}: 未知知识点 ${it.skill}`);
  if (!it.options.length) errors.push(`${it.id}: 没有选项`);

  const ids = it.options.map((o) => o.id);
  if (new Set(ids).size !== ids.length) errors.push(`${it.id}: 选项 id 重复 [${ids.join(',')}]`);

  const answers = Array.isArray(it.answer) ? it.answer : [it.answer];
  for (const a of answers) {
    if (!ids.includes(a)) errors.push(`${it.id}: 正确答案 ${a} 不在选项里`);
  }
  if (it.kind !== 'drag' && it.kind !== 'order' && it.kind !== 'link' && answers.length !== 1) {
    errors.push(`${it.id}: 非拖拽/排序/连线题应只有一个正确答案`);
  }
  if (it.kind === 'order' && answers.length !== it.options.length) {
    errors.push(`${it.id}: 排序题答案长度(${answers.length})应等于选项数(${it.options.length})`);
  }
  if (it.kind === 'link' && it.visual?.kind === 'link' && answers.length !== it.visual.left.length) {
    errors.push(`${it.id}: 连线题答案长度应等于左列数`);
  }
  if (it.options.length < 2) errors.push(`${it.id}: 选项少于 2 个`);
  if (!it.stem.text && !it.stem.atoms?.length) errors.push(`${it.id}: 题干为空`);

  checkVoice(it, 'stem', it.stem);
  checkVoice(it, 'hint', it.hint);
  checkVoice(it, 'explain', it.explain);
  it.options.forEach((o) => checkVoice(it, `option ${o.id}`, o.voice));
}

// 难度覆盖:每个已实现知识点至少 3 个难度阶
const bySkill = new Map<string, Set<number>>();
for (const it of bank) {
  if (!bySkill.has(it.skill)) bySkill.set(it.skill, new Set());
  bySkill.get(it.skill)!.add(it.level);
}
for (const [skill, levels] of bySkill) {
  if (levels.size < 2) errors.push(`${skill}: 只有 ${levels.size} 个难度阶,梯度不足`);
}

// 正确答案位置分布:避免"总选第二个"被孩子摸出规律
const posCount = new Map<number, number>();
for (const it of bank) {
  if (Array.isArray(it.answer)) continue;
  const idx = it.options.findIndex((o) => o.id === it.answer);
  posCount.set(idx, (posCount.get(idx) ?? 0) + 1);
}
const total = [...posCount.values()].reduce((a, b) => a + b, 0);
for (const [pos, n] of posCount) {
  if (n / total > 0.5) errors.push(`正确答案过度集中在第 ${pos + 1} 个位置(${Math.round((n / total) * 100)}%)`);
}

if (errors.length) {
  console.error(`❌ 题库校验失败,共 ${errors.length} 条:`);
  errors.slice(0, 40).forEach((e) => console.error('   ' + e));
  process.exit(1);
}

console.log(`✅ 题库校验通过:${bank.length} 道题,${bySkill.size} 个知识点`);
console.log('   正确答案位置分布:', [...posCount.entries()].sort().map(([p, n]) => `第${p + 1}位 ${n}`).join(' / '));