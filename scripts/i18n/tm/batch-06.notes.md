# Batch 06 — review notes (843 items)

## General
- **Runtime tokens kept literally:** `{玩家}` and `{身份}` (substituted by `cast-play.js` / `CastRunRules.java`) are left untouched in 21 items (641, 645, 655, 683, 694, 695, 712, 725, 739, 757, 761, 774, 779, 780, 790, 798, 800, 807, 812, 819, 832). `check_batch.py` flags these as `chineseLeft`; everything else passes. The checker needs to whitelist the two tokens, or the runtime needs English token aliases.
- Shanghai "里" lanes → "Lane" (Shencheng Lane, Bugao Lane); "弄" numbers → "Lane 291 Yongjia Road".
- Chinese 「」 quotes → English “ ”.
- Some `hint1/hint2/answer_reveal` fields don't match the question on the same template (e.g. 16–18 compass hints on the slang quiz; 50–52, 66–68, 85–87, 104–106 refer to other puzzles). I translated them as written. Worth checking whether the zh data is misaligned.

## 冒牌货 → "The Impostor"
- Names: 顾舟 Gu Zhou, 陈谨 Chen Jin, 阿棠 A-Tang. 延武胶 → "Yan-Wu-Jiao" (quarter). 宝总 → "Boss Bao". 至真园 → Zhizhenyuan. 黄河路 → Huanghe Road.
- Works: 《繁花》 Blossoms Shanghai, 《爱情神话》 B for Busy, 《上海滩》 The Bund, 《股疯》 Stock Fever (each with the Chinese title in parentheses on first use).
- 4–15: the Shanghainese slang options are given as pinyin with the Chinese in parentheses (zā tái xíng / mén kǎn jīng / lǎo kè lēi / chī shēng huó). The hint "三个字" became "three syllables".
- 72–84: explains 闸 as "sluice". Laozha/Xinzha are glossed as "Old Sluice"/"New Sluice".
- 233: "回了三个字" became "replied in three words". This keeps the mystery but doesn't keep any particular Chinese phrase.
- 52 / 173: 伞套 → "umbrella cover", 书签 → "bookmark".

## 一猫三主 → "One Cat, Three Owners"
- Names: 周伯 Uncle Zhou, 林眠 Lin Mian, 小苏 Xiao Su, 陆眉 Lu Mei, cat 点点 Diandian. Cat titles: 团长 Captain, 模特 Model, 领导 Boss.
- Places: 嘉澜庭 Jialan Court, 慎成里 Shencheng Lane, 步高里 Bugao Lane (Cité Bourgogne), 衡复风貌区 Hengshan Road–Fuxing Road Historic Area.
- **REVIEW_ONLY hangman 259–271:** answer 西爱咸斯路 → suggested "Route Sieyès (Xi'aixiansi Road)". Format 路 → "Road". The letter pool is Chinese characters, so I gave pinyin for each character. An English hangman would need a new letter pool, e.g. letters of SIEYES plus decoys from JOFFRE/PETAIN.
- 272: identifies the decoys with established French Concession names: 霞飞 Route Joffre, 福开森 Route Ferguson, 贝当 Avenue Pétain. 411: 亚尔培路 → Route Albert.
- 273/274: these hints reference the Chinese characters "西爱". They are only usable while the answer stays server-judged in Chinese.
- **281–294 wordplay:** 石库门 ← Shanghainese homophone 石箍门 (库/箍). This is explained as "shi-gu-men, stone-hooped door", with the Chinese kept in parentheses/quotes. Please check that it reads clearly.
- 341/349: 悬铃木 → "Plane tree (悬铃木, 'hanging-bell tree')" so that the hint "the name describes how it looks" still works.
- **REVIEW_ONLY 359:** "1930、1930年" → "1930, the year 1930".
- 426: 阿科米星 → Atelier Archmixing, 亚洲建筑师协会 → ARCASIA.

## 乐队重聚 → "Band Reunion"
- Names: 阿柴 A-Chai, 姜栀 Jiang Zhi, 乔屿 Qiao Yu. 量子晨 → "Liangzichen" (pinyin; please confirm whether the venue has an official English name). 西影厂 → Xi'an Film Studio. 西影路 → Xiying Road. 太阳锅巴 → "Taiyang Rice Crisps".
- 临时协调员 → "Temporary Coordinator". 602 is a character-pool spelling answer ("pick five characters"); I kept 临时协调员 in quotes. If that pool becomes English, it needs a new design. 762 "五个字" → "the title … character by character".
- "那算了" → "Forget it then". Song/group titles: 魔岩三杰 "Three Heroes of Magic Stone"; 曾经的你 "The You of Before"; 蓝莲花 "Blue Lotus"; 赤裸裸 "Naked"; 一生所爱 "Love of a Lifetime"; 大话西游 A Chinese Odyssey (Pandora's Box / Cinderella); 黑撒 Black Head; 飞乐队 the band Fei; 万能青年旅店 Omnipotent Youth Society; 二手玫瑰 Second Hand Rose; 五条人 Wutiaoren; 痛仰 Miserable Faith.
- Hints that say "两个字 (two-character name)" (496, 516, 553, 556) are kept as "two-character name". For 594/598, 黑撒 became "two syllables". Consider whether these hints are still useful in English.
- 587: "黑撒" glossed as "black head" → "bad boy", as in the source.
- 669: "1.8亿元" → "180 million yuan". 768: "3.5万平方米" → "35,000 square metres".
