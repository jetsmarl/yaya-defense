/**
 * 汉字 / 拼音题库的语音原子词典(纯数据,零 import —— 主词典 atoms.ts 直接引用它)。
 * 每条都是题面原子序列里的「片段」,位置语义见各条注释。
 */

export const FIXED_HANZI: Record<string, string> = {
  // ── 题干 ──
  q_which_initial: '这是哪个声母',        // [py_g, q_which_initial]
  q_initial_leads: '开头的是哪个字',      // [py_sh, q_initial_leads]
  q_final_of: '的韵母是哪个',             // [han_爱, q_final_of]
  q_final_missing: '后面少了哪个韵母',
  q_missing_initial: '前面少了哪个声母',
  q_missing_medial: '中间少了哪个介母',
  q_char_read: '这个字读什么',
  q_read_find_char: '读的是哪个字',       // [han_五, q_read_find_char] → 「五,读的是哪个字」
  q_listen_find_char: '听一听,哪个字读', // [q_listen_find_char, han_万]
  q_which_syllable: '是哪个音节',         // [py_yi, q_which_syllable]
  q_syl_char: '是哪个字',
  q_syl_pic: '说的是哪幅图',
  q_which_tone: '这是第几声',
  q_tone_hat: '声调帽子戴在哪个字母上',
  q_tone_mark: '标',                      // [q_tone_mark, tone_3] → 「标第三声,哪个对」
  q_neutral: '哪个字读轻声',
  q_whole_pick: '哪个音节不用拼,直接读出来',
  q_blend_pick: '哪个音节要拼一拼才能读',
  q_blend2: '拼一拼,读什么',
  q_blend3: '三个音拼起来,读什么',
  q_blend_jqx: '拼一拼,两点要去掉,读什么',
  q_odd_read: '哪个字的读音和别的不一样',
  q_same_pair: '哪一对读音一样',
  q_same_read: '读音一样的字',            // [q_find_same_prefix, han_冰, q_same_read]
  q_antonym: '的反义词是哪个',            // [han_大, q_antonym]
  q_word_make: '能组哪个词',              // [han_山, q_word_make]
  q_word_fill: '这个词里缺了哪个字',
  q_quant_fill: '什么',                   // [han_一, q_quant_fill, han_书] → 「一,什么,书」
  q_quant_thing: '说的是哪一个',          // [han_一, han_座, q_quant_thing]
  q_pair_right: '哪一组的字和读音是对的',
  q_pair_wrong: '哪一组的字和读音配错了',

  // ── 提示 ──
  hint_whole: '它不用拼,一口读出来',
  hint_blend: '前面的音轻又短,后面的音响又亮',
  hint_three_part: '声母轻,介母快,韵母响',
  hint_jqx: '基欺希遇到迂,两点要去掉',
  hint_tone_rule: '有啊找啊,没啊找喔鹅,衣乌并列标在后',
  hint_iu_back: '衣和乌并排站,帽子戴在后面那个',
  hint_neutral: '轻声轻轻的短短的,不标调',
  hint_flat_curl: '舌头平放还是翘起来,慢慢读一读',
  hint_nasal_n: '捏住鼻子读一读,读不出来的那个是鼻音',
  hint_nasal_tail: '舌尖顶上牙是前鼻音,舌根抬起来是后鼻音',
  hint_syllable_parts: '先读声母,再读韵母,连起来',
  hint_antonym: '想一想意思相反的那个字',
  hint_homophone: '读音一样,字不一样,看看偏旁',
  hint_quantifier: '想想平时怎么说:一头牛,一匹马',
  hint_word: '读一读,哪个词听起来对',

  // ── 讲解 ──
  explain_whole: '是整体认读音节,不用拼,直接读',
  explain_read: '读作',                   // [han_只, explain_read, py_zhi]
  explain_final_is: '的韵母是',           // [han_爱, explain_final_is, py_ai]
  explain_tone_is: '它是',                // [explain_tone_is, tone_1]
  explain_hat_on: '声调帽子戴在',         // [explain_hat_on, w_u]
  explain_neutral: '读轻声,不标调',
  explain_blend_needed: '要拼一拼才能读',
  explain_three: '的读音是三个音拼起来的',
  explain_jqx: '两点去掉了,读音就像',     // [explain_jqx, han_雪]
  explain_antonym: '是反义词',            // [han_大, han_小, explain_antonym]
  explain_same_read: '读音相同',          // [han_冰, han_兵, explain_same_read]
  explain_quant: '我们说',                // [explain_quant, han_一, han_本, han_书]
};

/** 16 个整体认读音节的正确读法(否则 TTS 会读成英文字母) */
export const WHOLE_SOUND: Record<string, string> = {
  zhi: '知', chi: '吃', shi: '诗', ri: '日',
  zi: '资', ci: '疵', si: '思',
  yi: '衣', wu: '乌', yu: '迂',
  ye: '耶', yue: '约', yuan: '冤',
  yin: '因', yun: '晕', ying: '英',
  // jqx 后 üan 的「去点写法」,拼读题里作为独立原子出现
  uan: '冤',
};