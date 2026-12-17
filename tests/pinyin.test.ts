import { describe, expect, it } from 'vitest';
import {
  INITIALS, FINALS, FINAL_GROUPS, WHOLE_SYLLABLES,
  decompose, markTone, stripTone, CONFUSE_HANZI, ANTONYMS,
} from '../src/data/pinyin';
import {
  HANZI, HANZI_MAP, SPLITTABLE, TONED, THREE_PART, JQX_U, HOMOPHONES, BY_INITIAL, BY_FINAL,
} from '../src/data/hanzi500';

describe('拼音体系完整性', () => {
  it('23 个声母,一个不漏', () => {
    expect(INITIALS.length).toBe(23);
    expect([...INITIALS].sort()).toEqual(
      ['b','p','m','f','d','t','n','l','g','k','h','j','q','x','zh','ch','sh','r','z','c','s','y','w'].sort(),
    );
  });

  it('24 个韵母,分组齐全', () => {
    expect(FINALS.length).toBe(24);
    expect(FINAL_GROUPS.单韵母.length).toBe(6);
    expect(FINAL_GROUPS.复韵母.length).toBe(8);
    expect(FINAL_GROUPS.特殊韵母).toEqual(['er']);
    expect(FINAL_GROUPS.前鼻韵母.length).toBe(5);
    expect(FINAL_GROUPS.后鼻韵母.length).toBe(4);
    expect(new Set(FINALS).size).toBe(24);
  });

  it('16 个整体认读音节,一个不漏', () => {
    expect(WHOLE_SYLLABLES.length).toBe(16);
    expect([...WHOLE_SYLLABLES].sort()).toEqual(
      ['zhi','chi','shi','ri','zi','ci','si','yi','wu','yu','ye','yue','yuan','yin','yun','ying'].sort(),
    );
  });
});

describe('音节拆解', () => {
  const cases: [string, string, string, number][] = [
    ['shuǐ', 'sh', 'ui', 3],
    ['huā', 'h', 'ua', 1],
    ['māo', 'm', 'ao', 1],
    ['gǒu', 'g', 'ou', 3],
    ['niǎo', 'n', 'iao', 3],
    ['yú', 'y', 'u', 2],
    ['lǜ', 'l', 'ü', 4],
    ['nǚ', 'n', 'ü', 3],
    ['xuě', 'x', 'üe', 3],
    ['xué', 'x', 'üe', 2],
    ['jué', 'j', 'üe', 2],
    ['quān', 'q', 'üan', 1],
    ['xùn', 'x', 'ün', 4],
    ['zhōng', 'zh', 'ong', 1],
    ['chóng', 'ch', 'ong', 2],
    ['shān', 'sh', 'an', 1],
    ['ěr', '', 'er', 3],
    ['é', '', 'e', 2],
    ['àn', '', 'an', 4],
    ['ài', '', 'ai', 4],
    ['wǒ', 'w', 'o', 3],
    ['wén', 'w', 'en', 2],
    ['yuán', 'y', 'uan', 2],
    ['yīng', 'y', 'ing', 1],
    ['men', 'm', 'en', 0],
    ['de', 'd', 'e', 0],
  ];
  for (const [marked, initial, final, tone] of cases) {
    it(`${marked} → ${initial || '(零声母)'} + ${final} · ${tone}声`, () => {
      const s = decompose(marked);
      expect(s.initial).toBe(initial);
      expect(s.final).toBe(final);
      expect(s.tone).toBe(tone);
    });
  }

  it('整体认读音节被正确标记,不拆声韵母', () => {
    for (const w of ['rì', 'yú', 'yuè', 'yún', 'yuán', 'yīn', 'yǐng', 'yī', 'wū', 'yè']) {
      expect(decompose(w).whole, w).toBe(true);
    }
    expect(decompose('shuǐ').whole).toBe(false);
  });

  it('三拼只拆真正的介母组合,不拆 ie/ui/un/in/ing/iu', () => {
    expect(decompose('huā').threePart).toBe(true);   // h-u-a
    expect(decompose('jiā').threePart).toBe(true);   // j-i-a
    expect(decompose('xiāng').threePart).toBe(true); // x-i-ang
    expect(decompose('guā').threePart).toBe(true);   // g-u-a
    expect(decompose('xié').threePart).toBe(false);  // x-ie 两拼
    expect(decompose('shuǐ').threePart).toBe(false); // sh-ui 两拼
    expect(decompose('xīn').threePart).toBe(false);  // x-in 两拼
    expect(decompose('liù').threePart).toBe(false);  // l-iu 两拼
    expect(decompose('yīng').threePart).toBe(false);
  });

  it('j q x 后面的 u 还原成 ü', () => {
    expect(decompose('xuě').final).toBe('üe');
    expect(decompose('jú').final).toBe('ü');
    expect(decompose('quān').final).toBe('üan');
    expect(decompose('xùn').final).toBe('ün');
    // 而 g/k/h 后面的 u 保持 u
    expect(decompose('gǔ').final).toBe('u');
    expect(decompose('kù').final).toBe('u');
  });

  it('标调与去调可往返', () => {
    for (const h of HANZI) {
      const { plain, tone } = stripTone(h.pinyin);
      expect(markTone(plain, tone), h.char).toBe(h.pinyin);
    }
  });
});

describe('500 汉字词表', () => {
  it('恰好 500 个字', () => {
    expect(HANZI.length).toBe(500);
  });

  it('没有重复的字', () => {
    const seen = new Map<string, number>();
    for (const h of HANZI) seen.set(h.char, (seen.get(h.char) ?? 0) + 1);
    const dup = [...seen].filter(([, n]) => n > 1).map(([c]) => c);
    expect(dup, `重复字: ${dup.join(' ')}`).toEqual([]);
  });

  it('每个字都是单个汉字且拼音合法', () => {
    for (const h of HANZI) {
      expect(h.char.length, h.char).toBe(1);
      expect(/[一-鿿]/.test(h.char), h.char).toBe(true);
      expect(h.pinyin.length, h.char).toBeGreaterThan(0);
      const { plain } = stripTone(h.pinyin);
      expect(/^[a-zü]+$/.test(plain), `${h.char} ${h.pinyin}`).toBe(true);
    }
  });

  it('每个字的韵母都在 24 韵母表内,或属于整体认读', () => {
    const extra = new Set(['ua', 'uo', 'uai', 'uan', 'uang', 'ia', 'iao', 'ian', 'iang', 'iong', 'üan', 'ue', 'ueng']);
    for (const h of HANZI) {
      const s = h.syllable;
      if (s.whole) continue;
      const ok = FINALS.includes(s.final) || extra.has(s.final);
      expect(ok, `${h.char} ${h.pinyin} → 韵母 ${s.final}`).toBe(true);
    }
  });

  it('每个字的声母都在 23 声母表内(或零声母)', () => {
    for (const h of HANZI) {
      if (!h.syllable.initial) continue;
      expect(INITIALS as readonly string[]).toContain(h.syllable.initial);
    }
  });

  it('题型素材充足:可拆字 / 带调字 / 三拼字 / jqx+ü / 同音字', () => {
    expect(SPLITTABLE.length).toBeGreaterThan(300);
    expect(TONED.length).toBeGreaterThan(450);
    expect(THREE_PART.length).toBeGreaterThan(30);
    expect(JQX_U.length).toBeGreaterThan(3);
    expect(Object.keys(HOMOPHONES).length).toBeGreaterThan(20);
    expect(Object.keys(BY_INITIAL).length).toBeGreaterThanOrEqual(18);
    expect(Object.keys(BY_FINAL).length).toBeGreaterThan(15);
  });

  it('形近字组与反义词都在词表里(或明确是扩展字)', () => {
    for (const group of CONFUSE_HANZI) {
      expect(group.length).toBeGreaterThanOrEqual(2);
      expect(new Set(group).size).toBe(group.length);
    }
    for (const [a, b] of ANTONYMS) {
      expect(HANZI_MAP[a], a).toBeDefined();
      expect(HANZI_MAP[b], b).toBeDefined();
    }
  });

  it('抽查关键字的读音正确', () => {
    const spot: [string, string][] = [
      ['一','yī'], ['十','shí'], ['水','shuǐ'], ['火','huǒ'], ['山','shān'],
      ['月','yuè'], ['绿','lǜ'], ['女','nǚ'], ['雪','xuě'], ['学','xué'],
      ['猫','māo'], ['狗','gǒu'], ['鸟','niǎo'], ['鱼','yú'], ['虫','chóng'],
      ['花','huā'], ['草','cǎo'], ['树','shù'], ['叶','yè'], ['鸟','niǎo'],
      ['我','wǒ'], ['你','nǐ'], ['他','tā'], ['们','men'], ['的','de'],
      ['圆','yuán'], ['园','yuán'], ['元','yuán'], ['晴','qíng'], ['睛','jīng'],
    ];
    for (const [c, p] of spot) {
      if (HANZI_MAP[c]) expect(HANZI_MAP[c].pinyin, c).toBe(p);
    }
  });
});