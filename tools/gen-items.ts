/**
 * 生成题库 + 语音原子 + UI 引导语离线语音清单。
 *   src/data/generated/items.json  —— 供 audit 与调试
 *   src/data/generated/atoms.json  —— 供 AI TTS 预生成
 * 固定 seed 与确定性排序，保证 CI 缓存精准命中。
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Rng } from '../src/core/rng';
import { buildBank } from '../src/data/templates';
import { buildHanziBank } from '../src/data/templates-hanzi';
import { makeBattleItem } from '../src/data/templates-battle';
import { EMPTY_SNAPSHOT, type BattleSnapshot } from '../src/core/battle-types';
import { atomText, atomsToSentence } from '../src/data/atoms';
import { ATOMS_BATTLE, battleAtomText, plantAtom, zombieAtom } from '../src/data/atoms-battle';
import { CHAPTER_NAMES, LEVELS } from '../src/data/levels';
import { PLANTS, PLANT_ORDER } from '../src/data/plants';
import { ZOMBIE_ORDER } from '../src/data/zombies';
import type { Item, Voice } from '../src/core/types';

const SKIN_NAMES = ['魔术帽', '酷墨镜', '小皇冠', '蝴蝶结', '太阳帽', '小彩虹', '樱花发卡', '星星发箍'];
const HERO_NAME = '黄恩言';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'src/data/generated');
mkdirSync(outDir, { recursive: true });

const SEED = 20260901; // 幼升小目标学期
const bank = [
  ...buildBank(new Rng(SEED), 12),
  ...buildHanziBank(new Rng(SEED), 12),
];

const SNAPSHOTS: BattleSnapshot[] = [
  EMPTY_SNAPSHOT,
  {
    ...EMPTY_SNAPSHOT, plantsAlive: 5, plantsByType: { peasprout: 3, sunbean: 2 }, zombiesAlive: 4,
    zombiesByType: { basic: 3, cone: 1 }, zombiesKilled: 7, killedByPlant: { peasprout: 5, icebean: 2 },
    plantsEaten: 2, sunBank: 175, wave: 2,
  },
  {
    ...EMPTY_SNAPSHOT, zombiesAlive: 6, zombiesByType: { bucket: 2, football: 4 }, zombiesKilled: 30,
    killedByPlant: { gatlingpea: 30 }, plantsAlive: 20, plantsByType: { stonewall: 12, tallnut: 8 },
    plantsEaten: 9, sunBank: 420, wave: 3, heroZombie: 'bucket',
  },
];
const battleRng = new Rng(SEED);
const battleSeen = new Map<string, Item>();
const implemented = (await import('../src/data/skills')).SKILLS.filter((x) => x.implemented).map((x) => x.id);
for (const snap of SNAPSHOTS) {
  for (let i = 0; i < 200; i++) {
    const it = makeBattleItem(battleRng, implemented, () => snap);
    if (it && !battleSeen.has(it.id + JSON.stringify(it.stem.text))) {
      battleSeen.set(it.id + JSON.stringify(it.stem.text), it);
    }
  }
}
bank.push(...battleSeen.values());

function collect(v: Voice | undefined, into: Set<string>) {
  v?.atoms?.forEach((a) => into.add(a));
}

const atoms = new Set<string>();
for (const it of bank as Item[]) {
  collect(it.stem, atoms);
  collect(it.hint, atoms);
  collect(it.explain, atoms);
  it.options.forEach((o) => collect(o.voice, atoms));
}

// 补全运行时动态题 / 实物点数 / 植物僵尸名涉及的全部原子，杜绝静默缺音
for (let n = 0; n <= 45; n++) atoms.add(`n_${n}`);
for (let n = 50; n <= 200; n += 5) atoms.add(`n_${n}`);
for (let n = 225; n <= 500; n += 25) atoms.add(`n_${n}`);
for (const pid of PLANT_ORDER) atoms.add(plantAtom(pid));
for (const zid of ZOMBIE_ORDER) atoms.add(zombieAtom(zid));
for (const bKey of Object.keys(ATOMS_BATTLE)) atoms.add(bKey);
for (const extraAtom of [
  'q_find_shape', 'q_find_shape_obj',
  'shape_circle', 'shape_square', 'shape_rect', 'shape_triangle', 'shape_star', 'shape_diamond', 'shape_oval',
]) {
  atoms.add(extraAtom);
}

const missing = [...atoms].filter((a) => atomText(a) === null && battleAtomText(a) === null);
if (missing.length) {
  console.error('❌ 以下语音原子在 atoms.ts 里没有文本:');
  missing.forEach((a) => console.error('   ' + a));
  process.exit(1);
}

const atomEntries = [...atoms].sort().map((id) => ({ id, text: (atomText(id) ?? battleAtomText(id))! }));

// 高频界面引导语 / 鼓励语 / 关卡名 / 植物种下提示，一并纳入离线 AI 语音
const uiPhrases = new Set<string>([
  '记住它们',
  '太棒了',
  '太棒了！',
  `${HERO_NAME}太棒啦！`,
  '答对啦！',
  '你学会了！',
  '欢迎来到芽芽保卫战!先参加入学考试,或者直接点关卡玩',
  `${HERO_NAME}，欢迎来到芽芽保卫战!先参加入学考试,或者直接点关卡玩`,
  '芽芽和你一起守草坪！',
  `${HERO_NAME}，芽芽和你一起守草坪！`,
  '答对题目就能收好多阳光！',
  `${HERO_NAME}答对题目就能收好多阳光！`,
  '拿三颗星可以开盲盒换装哦！',
  `${HERO_NAME}拿三颗星就能开盲盒换装哦！`,
  '我们来参加入学小闯关，答对就有小星星',
  `${HERO_NAME}，我们来参加入学小闯关，答对就有小星星`,
  `${HERO_NAME}太厉害了，拿到三颗星！`,
  `${HERO_NAME}守住草坪啦，你真棒！`,
  `${HERO_NAME}别灰心，下次一定能守住！`,
  '数学过关啦，接下来玩识字写字',
  '识字写字过关啦，接下来玩思维专注',
  '数学、识字和思维定好啦！拼音有点难，你可以先跳过，也可以挑战一下',
  '闯关完成，去守草坪吧',
  '点一株植物可以铲掉并拿回一半阳光',
  '把植物拖到草坪上，点右下角的书回答问题就能收很多阳光',
  '先点一下左上角的阳光豆',
  '再点发光的草坪把它种下去',
  '做得好！现在点右下角的书回答问题，赚好多阳光',
  '最后一波来啦!',
  ...CHAPTER_NAMES,
  ...LEVELS.flatMap((lv) => [lv.name, `准备保卫${lv.name}，点绿色按钮出发`]),
  ...PLANT_ORDER.map((id) => `${PLANTS[id].name},点一块草坪种下去`),
  ...SKIN_NAMES.flatMap((name) => [`恭喜获得${name}`, `小芽芽戴上${name}啦`, `戴上${name}真好看`]),
]);

function hashId(text: string, prefix = 'ui'): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${prefix}_${(h >>> 0).toString(16).padStart(8, '0')}`;
}

const uiEntries = [...uiPhrases]
  .sort()
  .map((text) => ({ id: hashId(text, 'ui'), text }));

// 静态题库的多原子题干整句预生成，播放一气呵成不再拼读断续
const seqPhrases = new Map<string, string>();
for (const it of bank as Item[]) {
  if (it.id.startsWith('bt-')) continue;
  const arr = it.stem.atoms;
  if (!arr || arr.length <= 1) continue;
  const seqKey = arr.join('|');
  if (seqPhrases.has(seqKey)) continue;
  const sentence = atomsToSentence(arr);
  if (!sentence.includes('[缺失:')) seqPhrases.set(seqKey, sentence);
}
const seqEntries = [...seqPhrases.entries()]
  .sort((a, b) => a[0].localeCompare(b[0]))
  .map(([seqKey, text]) => ({ id: hashId(seqKey, 'seq'), seqKey, text }));

const combined = [...atomEntries, ...uiEntries, ...seqEntries];

writeFileSync(resolve(outDir, 'items.json'), JSON.stringify(bank, null, 2));
writeFileSync(resolve(outDir, 'atoms.json'), JSON.stringify(combined, null, 2));

console.log(`✅ 题库 ${bank.length} 道(含战场采样 ${battleSeen.size} 道),覆盖 ${new Set(bank.map((i) => i.skill)).size} 个知识点`);
console.log(`✅ 语音条目 ${combined.length} 条(原子 ${atomEntries.length} + 界面 ${uiEntries.length} + 整句 ${seqEntries.length}) → atoms.json`);
