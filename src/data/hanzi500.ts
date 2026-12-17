import { decompose, type Syllable } from './pinyin';

/**
 * 500 个常用汉字 + 准确拼音(带调)。
 * 覆盖人教版一年级上册识字表,并向常用 500 字扩展。
 *
 * 由这 500 字可以程序化生成:
 *   字→拼音 / 拼音→字 / 声母提取 / 韵母提取 / 声调判断 / 同音字 / 形近字 / 组词
 * 单元测试强制校验:恰好 500 个、无重复、每个都能拆出合法声韵母。
 */

const GROUPS: { theme: string; raw: string }[] = [
  {
    theme: '数字与基础',
    raw: `一 yī 二 èr 三 sān 四 sì 五 wǔ 六 liù 七 qī 八 bā 九 jiǔ 十 shí
百 bǎi 千 qiān 万 wàn 零 líng 半 bàn 双 shuāng 两 liǎng 个 gè 只 zhī 些 xiē
天 tiān 地 dì 人 rén 口 kǒu 手 shǒu 足 zú 目 mù 耳 ěr 头 tóu 心 xīn
日 rì 月 yuè 水 shuǐ 火 huǒ 山 shān 石 shí 田 tián 土 tǔ 木 mù 禾 hé
上 shàng 下 xià 左 zuǒ 右 yòu 中 zhōng 大 dà 小 xiǎo 多 duō 少 shǎo 前 qián`,
  },
  {
    theme: '自然与天气',
    raw: `后 hòu 里 lǐ 外 wài 东 dōng 南 nán 西 xī 北 běi 方 fāng 边 biān 旁 páng
风 fēng 雨 yǔ 雪 xuě 云 yún 雷 léi 电 diàn 冰 bīng 霜 shuāng 露 lù 雾 wù
春 chūn 夏 xià 秋 qiū 冬 dōng 年 nián 季 jì 早 zǎo 晚 wǎn 明 míng 暗 àn
江 jiāng 河 hé 湖 hú 海 hǎi 池 chí 泉 quán 波 bō 浪 làng 沙 shā 岸 àn
星 xīng 空 kōng 光 guāng 影 yǐng 阳 yáng 阴 yīn 晴 qíng 亮 liàng 黑 hēi 白 bái`,
  },
  {
    theme: '颜色与形状',
    raw: `红 hóng 黄 huáng 蓝 lán 绿 lǜ 青 qīng 灰 huī 粉 fěn 色 sè 圆 yuán 直 zhí
长 cháng 短 duǎn 高 gāo 矮 ǎi 宽 kuān 窄 zhǎi 厚 hòu 薄 báo 轻 qīng 重 zhòng
深 shēn 浅 qiǎn 远 yuǎn 近 jìn 快 kuài 慢 màn 新 xīn 旧 jiù 干 gān 湿 shī
冷 lěng 热 rè 暖 nuǎn 凉 liáng 香 xiāng 甜 tián 苦 kǔ 硬 yìng 软 ruǎn 平 píng
真 zhēn 假 jiǎ 对 duì 错 cuò 好 hǎo 坏 huài 美 měi 丑 chǒu 净 jìng 脏 zāng`,
  },
  {
    theme: '动物',
    raw: `猫 māo 狗 gǒu 鸟 niǎo 鱼 yú 虫 chóng 马 mǎ 牛 niú 羊 yáng 猪 zhū 鸡 jī
鸭 yā 鹅 é 兔 tù 鼠 shǔ 虎 hǔ 狼 láng 熊 xióng 猴 hóu 象 xiàng 鹿 lù
蛇 shé 蛙 wā 蝶 dié 蜂 fēng 蚁 yǐ 蜘 zhī 蛛 zhū 龟 guī 虾 xiā 蟹 xiè
鲸 jīng 鲨 shā 豚 tún 燕 yàn 雀 què 鹰 yīng 鸽 gē 鹤 hè 孔 kǒng 龙 lóng
毛 máo 羽 yǔ 翅 chì 爪 zhǎo 尾 wěi 巴 bā 皮 pí 骨 gǔ 肉 ròu 蛋 dàn`,
  },
  {
    theme: '植物与食物',
    raw: `花 huā 草 cǎo 树 shù 叶 yè 根 gēn 茎 jīng 芽 yá 果 guǒ 实 shí 种 zhǒng
桃 táo 李 lǐ 杏 xìng 梨 lí 苹 píng 蕉 jiāo 橘 jú 橙 chéng 瓜 guā 枣 zǎo
葡 pú 萄 táo 莓 méi 柿 shì 榴 liú 莲 lián 荷 hé 竹 zhú 松 sōng 柏 bǎi
米 mǐ 饭 fàn 面 miàn 包 bāo 饼 bǐng 糖 táng 盐 yán 油 yóu 醋 cù 茶 chá
奶 nǎi 汤 tāng 菜 cài 豆 dòu 麦 mài 谷 gǔ 苗 miáo 藤 téng 枝 zhī 森 sēn`,
  },
  {
    theme: '家庭与人物',
    raw: `爸 bà 妈 mā 爷 yé 婆 pó 哥 gē 姐 jiě 弟 dì 妹 mèi 叔 shū 姨 yí
舅 jiù 姑 gū 儿 ér 女 nǚ 子 zǐ 孩 hái 宝 bǎo 娃 wá 男 nán 朋 péng
友 yǒu 师 shī 生 shēng 医 yī 护 hù 兵 bīng 农 nóng 工 gōng 商 shāng 警 jǐng
王 wáng 主 zhǔ 客 kè 你 nǐ 我 wǒ 他 tā 她 tā 它 tā 谁 shuí 们 men
姓 xìng 名 míng 岁 suì 家 jiā 乡 xiāng 国 guó 城 chéng 村 cūn 街 jiē 路 lù`,
  },
  {
    theme: '身体与动作',
    raw: `身 shēn 体 tǐ 脸 liǎn 鼻 bí 嘴 zuǐ 牙 yá 舌 shé 唇 chún 眉 méi 发 fà
颈 jǐng 肩 jiān 背 bèi 腰 yāo 肚 dù 腿 tuǐ 膝 xī 脚 jiǎo 指 zhǐ 掌 zhǎng
走 zǒu 跑 pǎo 跳 tiào 站 zhàn 坐 zuò 卧 wò 爬 pá 飞 fēi 游 yóu 滚 gǔn
看 kàn 听 tīng 说 shuō 读 dú 写 xiě 画 huà 唱 chàng 笑 xiào 哭 kū 叫 jiào
吃 chī 喝 hē 咬 yǎo 闻 wén 摸 mō 拿 ná 放 fàng 推 tuī 拉 lā 抱 bào`,
  },
  {
    theme: '学习与学校',
    raw: `学 xué 校 xiào 班 bān 级 jí 课 kè 本 běn 书 shū 笔 bǐ 纸 zhǐ 字 zì
词 cí 句 jù 文 wén 语 yǔ 音 yīn 声 shēng 调 diào 拼 pīn 韵 yùn 母 mǔ
题 tí 答 dá 问 wèn 考 kǎo 试 shì 练 liàn 习 xí 记 jì 算 suàn 数 shù
加 jiā 减 jiǎn 乘 chéng 除 chú 等 děng 号 hào 图 tú 表 biǎo 形 xíng 状 zhuàng
桌 zhuō 椅 yǐ 板 bǎn 窗 chuāng 门 mén 墙 qiáng 楼 lóu 屋 wū 房 fáng 园 yuán`,
  },
  {
    theme: '生活与物品',
    raw: `衣 yī 裤 kù 裙 qún 鞋 xié 袜 wà 帽 mào 巾 jīn 被 bèi 枕 zhěn 床 chuáng
碗 wǎn 盘 pán 杯 bēi 勺 sháo 筷 kuài 锅 guō 刀 dāo 瓶 píng 罐 guàn 盒 hé
车 chē 船 chuán 机 jī 轮 lún 桥 qiáo 灯 dēng 钟 zhōng 铃 líng 伞 sǎ 扇 shàn
球 qiú 棋 qí 牌 pái 琴 qín 鼓 gǔ 笛 dí 玩 wán 具 jù 绳 shéng 梯 tī
钱 qián 元 yuán 币 bì 买 mǎi 卖 mài 店 diàn 市 shì 场 chǎng 院 yuàn 厅 tīng`,
  },
  {
    theme: '常用词与虚词',
    raw: `是 shì 有 yǒu 在 zài 和 hé 与 yǔ 的 de 了 le 吗 ma 呢 ne 吧 ba
不 bù 没 méi 很 hěn 太 tài 最 zuì 更 gèng 也 yě 都 dōu 就 jiù 才 cái
会 huì 能 néng 要 yào 想 xiǎng 爱 ài 喜 xǐ 怕 pà 急 jí 忙 máng 闲 xián
开 kāi 关 guān 来 lái 去 qù 出 chū 入 rù 回 huí 到 dào 过 guò 起 qǐ
落 luò 升 shēng 变 biàn 成 chéng 做 zuò 用 yòng 找 zhǎo 给 gěi 帮 bāng 谢 xiè`,
  },
];

export interface Hanzi {
  char: string;
  pinyin: string;
  theme: string;
  syllable: Syllable;
}

function parse(): Hanzi[] {
  const out: Hanzi[] = [];
  for (const g of GROUPS) {
    const tokens = g.raw.split(/\s+/).filter(Boolean);
    for (let i = 0; i + 1 < tokens.length; i += 2) {
      const char = tokens[i];
      const pinyin = tokens[i + 1];
      out.push({ char, pinyin, theme: g.theme, syllable: decompose(pinyin) });
    }
  }
  return out;
}

export const HANZI: Hanzi[] = parse();

export const HANZI_MAP: Record<string, Hanzi> = Object.fromEntries(HANZI.map((h) => [h.char, h]));

/** 同音字(含声调相同):做「同音字辨析」题 */
export const HOMOPHONES: Record<string, string[]> = (() => {
  const m: Record<string, string[]> = {};
  for (const h of HANZI) (m[h.pinyin] ??= []).push(h.char);
  return Object.fromEntries(Object.entries(m).filter(([, v]) => v.length > 1));
})();

/** 同声母的字:做「声母归类」题 */
export const BY_INITIAL: Record<string, Hanzi[]> = (() => {
  const m: Record<string, Hanzi[]> = {};
  for (const h of HANZI) {
    if (h.syllable.whole || !h.syllable.initial) continue;
    (m[h.syllable.initial] ??= []).push(h);
  }
  return m;
})();

/** 同韵母的字:做「韵母归类」题 */
export const BY_FINAL: Record<string, Hanzi[]> = (() => {
  const m: Record<string, Hanzi[]> = {};
  for (const h of HANZI) {
    if (h.syllable.whole) continue;
    (m[h.syllable.final] ??= []).push(h);
  }
  return m;
})();

/** 可拆声韵母的字(排除整体认读),用于声母/韵母提取题 */
export const SPLITTABLE = HANZI.filter((h) => !h.syllable.whole && h.syllable.initial);

/** 带声调的字,用于声调题 */
export const TONED = HANZI.filter((h) => h.syllable.tone > 0);

/** 三拼音节的字,如 花 huā / 家 jiā / 虾 xiā */
export const THREE_PART = HANZI.filter((h) => h.syllable.threePart);

/** j q x + ü 去点规则的字,如 雪 xuě / 学 xué */
export const JQX_U = HANZI.filter(
  (h) => ['j', 'q', 'x'].includes(h.syllable.initial) && h.syllable.final.startsWith('ü'),
);