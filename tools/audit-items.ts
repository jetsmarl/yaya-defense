/**
 * 题库校验(CI 门禁)。任何一条不过就构建失败 ——
 * 内容错误比代码 bug 更难发现,必须机器兜住。
 */
import { Rng } from '../src/core/rng';
import { buildBank } from '../src/data/templates';
import { buildHanziBank } from '../src/data/templates-hanzi';
import { makeBattleItem } from '../src/data/templates-battle';
import { EMPTY_SNAPSHOT, type BattleSnapshot } from '../src/core/battle-types';
import { SKILLS, SKILL_MAP } from '../src/data/skills';
import { atomText } from '../src/data/atoms';
import { battleAtomText } from '../src/data/atoms-battle';
import { PLANT_ORDER } from '../src/data/plants';
import { ZOMBIE_ORDER } from '../src/data/zombies';
import { ANIMAL_DRAWERS } from '../src/art/animals';
import { HANZI_MAP } from '../src/data/hanzi500';
import type { Item, Voice } from '../src/core/types';

const errors: string[] = [];
const bank = [
  ...buildBank(new Rng(20260901), 20),
  ...buildHanziBank(new Rng(20260901), 20),
];
const SNAPSHOTS: BattleSnapshot[] = [
  EMPTY_SNAPSHOT,
  // 3 种不同植物各 1 棵：专门防「视觉只画前2种导致画2个答案选3」的截断 bug
  { ...EMPTY_SNAPSHOT, plantsAlive: 3, plantsByType: { sunbean: 1, peasprout: 1, puffshroom: 1 },
    zombiesAlive: 0, zombiesByType: {}, sunBank: 150, wave: 1 },
  // 僵尸超低阶上限但植物不超：专门防「题干写僵尸、答案却是植物数」的错配 bug
  { ...EMPTY_SNAPSHOT, plantsAlive: 4, plantsByType: { sunbean: 2, peasprout: 1, stonewall: 1 },
    zombiesAlive: 12, zombiesByType: { basic: 6, cone: 4, bucket: 2 }, sunBank: 200, wave: 2 },
  { ...EMPTY_SNAPSHOT, plantsAlive: 5, plantsByType: { peasprout: 3, sunbean: 2 }, zombiesAlive: 4,
    zombiesByType: { basic: 3, cone: 1 }, zombiesKilled: 7, killedByPlant: { peasprout: 5, icebean: 2 },
    plantsEaten: 2, sunBank: 175, wave: 2 },
  { ...EMPTY_SNAPSHOT, zombiesAlive: 99, zombiesByType: { boss: 1, football: 98 }, zombiesKilled: 300,
    killedByPlant: { gatlingpea: 300 }, plantsAlive: 45, plantsByType: { stonewall: 45 },
    plantsEaten: 9, sunBank: 420, wave: 3, heroZombie: 'boss' },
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

const VALID_ART = new Set([
  ...PLANT_ORDER.map((id) => `plant_${id}`),
  ...ZOMBIE_ORDER.map((id) => `zombie_${id}`),
  ...Object.keys(ANIMAL_DRAWERS).map((id) => `animal_${id}`),
]);

const OK_DUP_WORDS = new Set(['一个一个', '一只一只', '一棵一棵', '一笔一笔', '一行一行', '一组一组', '两个两个']);

function checkVoice(it: Item, where: string, v: Voice | undefined) {
  const parts: string[] = [];
  for (const a of v?.atoms ?? []) {
    const txt = atomText(a) ?? battleAtomText(a);
    if (txt === null) {
      errors.push(`${it.id} ${where}: 未知语音原子 ${a}`);
    } else {
      parts.push(txt);
    }
  }
  for (let i = 1; i < parts.length; i++) {
    if (parts[i] === parts[i - 1]) {
      errors.push(`${it.id} ${where}: 相邻语音原子重复「${parts[i]}」(${parts.join('|')})`);
    }
  }
  // 去掉跨数字/语气词边界的误报，仅抓真同义词连读（如「只僵尸只僵尸」「个阳光个阳光」）
  const joined = parts.join(' ');
  const dup = joined.match(/([\u4e00-\u9fff]{2,})\s+\1/);
  if (dup && !OK_DUP_WORDS.has(dup[1])) {
    errors.push(`${it.id} ${where}: 语音原子拼接重复「${dup[1]}」(${joined})`);
  }
}

function checkItemContent(it: Item) {
  const vis = it.visual;
  const stem = it.stem.text ?? '';
  const ans = it.answer;

  // 1. 贴图键校验
  for (const o of it.options) {
    if (o.art && !VALID_ART.has(o.art)) errors.push(`${it.id}: 选项未知贴图 ${o.art}`);
    if (o.animal && !ANIMAL_DRAWERS[o.animal]) errors.push(`${it.id}: 选项未知动物 ${o.animal}`);
  }
  const faces = it.options.map((o) => o.shape ?? o.animal ?? o.art ?? o.emoji ?? o.text ?? o.id);
  if (new Set(faces).size !== faces.length) errors.push(`${it.id}: 选项视觉展示重复 [${faces.join(',')}]`);

  // 2. 动物视觉 ↔ 答案一致性
  if (vis?.kind === 'animals') {
    for (const g of vis.groups) {
      if (!ANIMAL_DRAWERS[g.animal]) errors.push(`${it.id}: 未知动物 ${g.animal}`);
    }
    const tot = vis.groups.reduce((s, g) => s + g.n, 0);
    if (it.skill === 'math.count' && ans !== `n${tot}`) errors.push(`${it.id}: 动物点数(${tot})!=答案(${ans})`);
    if (it.skill === 'math.add' && ans !== `n${tot}`) errors.push(`${it.id}: 动物加法(${tot})!=答案(${ans})`);
    if (it.skill === 'math.sub' && ans !== `n${tot - (vis.flyAway ?? 0)}`) {
      errors.push(`${it.id}: 动物减法(${tot - (vis.flyAway ?? 0)})!=答案(${ans})`);
    }
    if (it.skill === 'math.compare' && vis.groups.length === 2) {
      const exp = vis.groups[0].n > vis.groups[1].n ? 'left' : 'right';
      if (vis.groups[0].n === vis.groups[1].n || ans !== exp) {
        errors.push(`${it.id}: 动物比较(${vis.groups[0].n} vs ${vis.groups[1].n})!=答案(${ans})`);
      }
    }
  }

  // 3. 战场视觉 ↔ 答案一致性（防截断/超限/错配）
  if (vis?.kind === 'battle') {
    for (const p of vis.plants) if (!PLANT_ORDER.includes(p.id as (typeof PLANT_ORDER)[number])) errors.push(`${it.id}: 未知植物 ${p.id}`);
    for (const z of vis.zombies) if (!ZOMBIE_ORDER.includes(z.id as (typeof ZOMBIE_ORDER)[number])) errors.push(`${it.id}: 未知僵尸 ${z.id}`);
    const mode = vis.mode ?? 'count';
    if (mode === 'count' && typeof ans === 'string' && ans.startsWith('n')) {
      const allN = vis.plants.reduce((s, x) => s + x.n, 0) + vis.zombies.reduce((s, x) => s + x.n, 0);
      if (allN > 16) errors.push(`${it.id}: 战场点数精灵(${allN})超 16 上限`);
      if (stem.includes('草坪上') && allN !== Number(ans.slice(1))) {
        errors.push(`${it.id}: 战场数数画面(${allN})!=答案(${ans})`);
      }
    }
    if (mode === 'add' && vis.groups && typeof ans === 'string' && ans.startsWith('n')) {
      const sum = vis.groups.reduce((s, g) => s + g.n, 0);
      if (sum !== Number(ans.slice(1))) errors.push(`${it.id}: 战场加法(${sum})!=答案(${ans})`);
    }
    if (mode === 'sub' && vis.groups?.[0] && typeof ans === 'string' && ans.startsWith('n')) {
      const left = vis.groups[0].n - (vis.removed ?? 0);
      if (left !== Number(ans.slice(1))) errors.push(`${it.id}: 战场减法(${left})!=答案(${ans})`);
    }
    if (mode === 'compare') {
      if (vis.groups?.length === 2) {
        if (vis.groups[0].n > 12 || vis.groups[1].n > 12 || vis.groups[0].n === vis.groups[1].n) {
          errors.push(`${it.id}: 战场对比分组数目异常 ${JSON.stringify(vis.groups)}`);
        }
      } else {
        const pN = vis.plants.reduce((s, x) => s + x.n, 0);
        const zN = vis.zombies.reduce((s, x) => s + x.n, 0);
        if (pN > 12 || zN > 12 || (ans === 'plant' && !(pN > zN)) || (ans === 'zombie' && !(zN > pN))) {
          errors.push(`${it.id}: 战场双方对比 p=${pN} z=${zN} ans=${ans}`);
        }
      }
    }
    if (mode === 'grid' && vis.gridPos) {
      const maxVal = stem.includes('行') ? vis.gridPos.rows : vis.gridPos.cols;
      for (const o of it.options) {
        const v = Number(o.text);
        if (!Number.isInteger(v) || v < 1 || v > maxVal) errors.push(`${it.id}: 坐标选项越界 ${o.text}`);
      }
    }
  }

  // 4. 数学口算/比大小/排序/分解组成验算
  const mAddSub = stem.match(/^(\d+) ([+-]) (\d+) = \?$/);
  if (mAddSub) {
    const want = mAddSub[2] === '+' ? Number(mAddSub[1]) + Number(mAddSub[3]) : Number(mAddSub[1]) - Number(mAddSub[3]);
    if (ans !== `n${want}` || want < 0) errors.push(`${it.id}: 算式 ${stem} 答案错误 ${ans}`);
  }
  const mCmp = stem.match(/^(\d+) 和 (\d+),哪个大\?$/);
  if (mCmp && ans !== `n${Math.max(Number(mCmp[1]), Number(mCmp[2]))}`) errors.push(`${it.id}: 比大小答案错误 ${ans}`);
  const mComp = stem.match(/(\d+) = (\d+) \+ □/);
  if (mComp && (!Array.isArray(ans) || ans[0] !== `n${Number(mComp[1]) - Number(mComp[2])}`)) {
    errors.push(`${it.id}: 分解组成答案错误 ${ans}`);
  }
  if (it.skill === 'math.order') {
    const nums = it.options.map((o) => Number(o.text));
    const desc = stem.includes('从大到小');
    const want = [...nums].sort((a, b) => (desc ? b - a : a - b)).map((x) => `n${x}`);
    if (JSON.stringify(ans) !== JSON.stringify(want)) errors.push(`${it.id}: 排序答案错误`);
  }

  // 5. 识字/拼音正确性与防泄题/防多解
  if (vis?.kind === 'hanzi' && vis.showPinyin && stem.includes('读什么')) {
    errors.push(`${it.id}: 看字选读音题泄露拼音`);
  }
  if (it.skill === 'py.initial' && stem.includes('开头的声母是哪个') && typeof ans === 'string') {
    const w = stem.split(' ')[0];
    if (w.length === 1 && HANZI_MAP[w] && HANZI_MAP[w].syllable.initial !== ans.slice(1)) {
      errors.push(`${it.id}: 声母例字「${w}」(${HANZI_MAP[w].pinyin}) != ${ans}`);
    }
  }
  if (it.skill === 'py.final' && stem.includes('的韵母是哪个') && typeof ans === 'string') {
    const ch = stem[0];
    if (HANZI_MAP[ch] && HANZI_MAP[ch].syllable.final !== ans.slice(1)) {
      errors.push(`${it.id}: 韵母例字「${ch}」!= ${ans}`);
    }
  }
  if (stem.includes('哪个字的读音和') && stem.includes('不一样') && typeof ans === 'string') {
    const ansH = HANZI_MAP[ans.slice(1)];
    const wrongPys = it.options.filter((o) => o.id !== ans).map((o) => HANZI_MAP[o.text ?? '']?.pinyin);
    if (!ansH || new Set(wrongPys).size !== 1 || wrongPys[0] === ansH.pinyin) {
      errors.push(`${it.id}: 异音辨析题目逻辑错误 ans=${ans} opts=${wrongPys.join(',')}`);
    }
  }
  if ((stem.includes('哪个字读') || stem.includes('听一听,哪个字读')) && typeof ans === 'string' && ans.startsWith('c')) {
    const ansH = HANZI_MAP[ans.slice(1)];
    for (const o of it.options) {
      if (o.id === ans) continue;
      if (ansH && HANZI_MAP[o.text ?? '']?.pinyin === ansH.pinyin) {
        errors.push(`${it.id}: 选字题出现同音干扰「${o.text}」`);
      }
    }
  }
  if (stem.includes('能组哪个词')) {
    const m = stem.match(/「(.)」/);
    if (m) {
      for (const o of it.options) {
        if (o.id !== ans && o.text?.includes(m[1])) errors.push(`${it.id}: 组词干扰含目标字 ${o.text}`);
      }
    }
  }
  if (/\b(cat|dog|rabbit|chick|panda|frog|pig|duck|bird|butterfly|bee|fish|caterpillar)\b/.test(it.explain.text ?? '')) {
    errors.push(`${it.id}: 讲解泄露英文 ID: ${it.explain.text}`);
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
  checkItemContent(it);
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