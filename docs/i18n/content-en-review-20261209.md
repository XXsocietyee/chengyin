# Official content in English — review list and apply guide (content-en, 2026-12-09)

Scope: the 20 official topics (production export `docs/handoff/official-20-topics-snapshot.json`, 12-04, plus the 12-07 drafts
`theme_fixes` / `stopgames_content` / `stop_copy_fixes`), the 16 Christmas Tree Hunt topics (`sql/draft_20261207_xmas_tree_hunt_31_topics.sql`,
master version 12-08) and the 18 seeded growth badges. Every Chinese display string in those rows has English: 4,208 fields,
6,429 unique strings (~270k Chinese characters), plus badges.

## How it works

- Storage: one nullable JSON column `i18n` on `cms_topic`, `cms_topic_chapter`, `cms_topic_node`, `cms_member_template`, `growth_badge`,
  `cms_preset_route`, `cms_preset_route_node`, `cms_preset_theme_style`:
  `{"en": {"<column>": "<text>" | <text-only overlay of a JSON column>}, "zhHash": {"<column>": "<sha1(zh)[:8]>"}}`.
  `growth_badge.name_en` (existing) still works; it fills `badge_name` when `i18n` has none.
- API: `Accept-Language: en` or `lang=en` on `/api/**` ⇒ every topic / chapter / stop / kit / badge / preset-route object in the
  response gets its English text and a `contentLang` field (`en` = translated, `zh` = Chinese only, label it in the app).
  `/api/play/nodes` (map-shaped) is localized explicitly, including frozen run snapshots (chapter blocks, kit config by template id).
  No language requested ⇒ response byte-for-byte unchanged. WeChat mini-program requests (Referer `servicewechat.com`) ignore
  `Accept-Language`, so a phone set to English still gets Chinese there.
- Safety: English is display-only. Keys the server judges or uses as identifiers (`answer`, `answerText`, `pool`, `format`, `correct`,
  `id`, `key`, `code`, `when`, `effects`, `mode`, …) and the `question_answer` / `correct_answer` columns are never overlaid.
  If the Chinese text of a plain field is edited later, its `zhHash` no longer matches and that field falls back to Chinese.
  Nothing is written to the database at read time.

## How to apply (owner)

1. DDL: `chengyinhub-admin/sql/migration_content_i18n_20261209.sql` (8 × `ADD COLUMN i18n JSON NULL`, INSTANT). Rollback:
   `bak_content_i18n_20261209_rollback.sql` (manual; the `bak_` prefix keeps it out of the migration batch). The jar can go first or second: before the column exists, English requests fall back to Chinese.
2. Translations (pure DML on `i18n`, `JSON_MERGE_PATCH`, idempotent, missing rows = 0 rows):
   - `sql/draft_20261209_content_en_official_1.sql` … `_official_4.sql` — the 20 official topics
   - `sql/draft_20261209_content_en_xmas.sql` — the 16 Christmas topics; **run after** the xmas seed itself
   - `sql/draft_20261209_content_en_badges.sql` — 18 seeded badges
3. Read back: `SELECT id, JSON_EXTRACT(i18n,'$.en.name') FROM cms_topic WHERE i18n IS NOT NULL;` then
   `curl -H 'Accept-Language: en' '<host>/api/topic/info-to-user?id=9913001'` and check `contentLang":"en"`.
4. If the Chinese changes later: rerun `scripts/i18n/extract_content_zh.py` → `make_batches.py`, translate only the new strings
   (the old `tm/batch-NN.en.json` still cover unchanged text), `build_content_en_sql.py`. See `scripts/i18n/TRANSLATOR_BRIEF.md`.

## Per topic

| topic id | 中文 | English | translated fields by table | fields | SQL file |
|---|---|---|---|---|---|
| 9913001 | 夜巡 | Night Watch | fields: topic 4 · chapter 18 · stop 30 · kit 81 | 133 | official_1 |
| 9913101 | 密信 | Secret Letter | fields: topic 4 · chapter 21 · stop 27 · kit 72 | 124 | official_1 |
| 9913201 | 消失的她 | She Who Vanished | fields: topic 4 · chapter 18 · stop 30 · kit 80 | 132 | official_1 |
| 9913301 | 迟到情书 | The Late Love Letter | fields: topic 5 · chapter 21 · stop 33 · kit 94 | 153 | official_1 |
| 9913401 | 震惊体 | SHOCKING! Headlines | fields: topic 4 · chapter 18 · stop 33 · kit 88 | 143 | official_1 |
| 9913501 | 铅字 | Lead Type | fields: topic 4 · chapter 15 · stop 24 · kit 63 | 106 | official_1 |
| 9913601 | 七封信 | Seven Letters | fields: topic 5 · chapter 18 · stop 24 · kit 64 | 111 | official_2 |
| 9913701 | 洋楼怪谈 | Strange Tales of the Old Villas | fields: topic 4 · chapter 9 · stop 21 · kit 56 | 90 | official_2 |
| 9913801 | 蓝宝石 | The Sapphire | fields: topic 4 · chapter 9 · stop 33 · kit 90 | 136 | official_2 |
| 9913901 | 失忆之夜 | Night of Forgetting | fields: topic 4 · chapter 21 · stop 36 · kit 96 | 157 | official_2 |
| 9914001 | 爷爷的画 | Grandpa's Painting | fields: topic 5 · chapter 18 · stop 33 · kit 88 | 144 | official_2 |
| 9914101 | 抢稿 | The Missing Front Page | fields: topic 4 · chapter 18 · stop 30 · kit 80 | 132 | official_2 |
| 9914201 | 替身 | The Stand-in | fields: topic 4 · chapter 9 · stop 24 · kit 64 | 101 | official_3 |
| 9914301 | 旧物罢工 | Old Things on Strike | fields: topic 5 · chapter 18 · stop 24 · kit 64 | 111 | official_3 |
| 9914401 | 陌生同学 | The Unfamiliar Classmate | fields: topic 4 · chapter 18 · stop 24 · kit 64 | 110 | official_3 |
| 9914501 | 冒牌货 | The Impostor | fields: topic 4 · chapter 21 · stop 24 · kit 64 | 113 | official_3 |
| 9914601 | 一猫三主 | One Cat, Three Owners | fields: topic 5 · chapter 18 · stop 24 · kit 65 | 112 | official_3 |
| 9914701 | 乐队重聚 | Band Reunion | fields: topic 4 · chapter 27 · stop 24 · kit 64 | 119 | official_3 |
| 9914801 | 毕业清仓 | Graduation Clear-Out | fields: topic 4 · chapter 18 · stop 24 · kit 64 | 110 | official_4 |
| 9915101 | 末日寒冬 | Doomsday Winter | fields: topic 4 · chapter 35 · stop 57 · kit 151 | 247 | official_4 |
| 9920001 | 圣诞寻树 · 上海 · 北外滩到外滩源 · 江边市集 | Christmas Tree Hunt · Shanghai · North Bund to Rockbund · Riverside Market | fields: topic 7 · chapter 18 · stop 22 · kit 42 | 89 | xmas |
| 9920101 | 圣诞寻树 · 香港 · 中环 · 广场与老建筑 | Christmas Tree Hunt · Hong Kong · Central · Squares and Heritage Buildings | fields: topic 7 · chapter 18 · stop 22 · kit 42 | 89 | xmas |
| 9920201 | 圣诞寻树 · 香港 · 湾仔到铜锣湾 · 利东街到希慎 | Christmas Tree Hunt · Hong Kong · Wan Chai to Causeway Bay · Lee Tung Avenue to Hysan | fields: topic 7 · chapter 18 · stop 27 · kit 54 | 106 | xmas |
| 9920301 | 圣诞寻树 · 香港 · 西九到尖沙咀 · 海滨树线 | Christmas Tree Hunt · Hong Kong · West Kowloon to Tsim Sha Tsui · Waterfront Tree Trail | fields: topic 7 · chapter 18 · stop 22 · kit 42 | 89 | xmas |
| 9920401 | 圣诞寻树 · 香港 · 尖沙咀 · 酒店与尖东星光 | Christmas Tree Hunt · Hong Kong · Tsim Sha Tsui · Hotels and TST East Starlight | fields: topic 7 · chapter 18 · stop 27 · kit 54 | 106 | xmas |
| 9920501 | 圣诞寻树 · 澳门 · 路氹西 · 度假村巨树线 | Christmas Tree Hunt · Macau · West Cotai · Resort Giant-Tree Trail | fields: topic 7 · chapter 18 · stop 32 · kit 66 | 123 | xmas |
| 9920601 | 圣诞寻树 · 澳门 · 路氹东 · 金树与复古树 | Christmas Tree Hunt · Macau · East Cotai · Golden Trees and Retro Trees | fields: topic 7 · chapter 18 · stop 22 · kit 42 | 89 | xmas |
| 9920701 | 圣诞寻树 · 澳门 · 澳门半岛 · 前地到新口岸 | Christmas Tree Hunt · Macau · Macau Peninsula · Senado Square to NAPE | fields: topic 7 · chapter 18 · stop 22 · kit 42 | 89 | xmas |
| 9920801 | 圣诞寻树 · 北京 · 三里屯到亮马河 · 礼盒与蓝杉 | Christmas Tree Hunt · Beijing · Sanlitun to Liangma River · Gift Boxes and Blue Spruce | fields: topic 7 · chapter 18 · stop 22 · kit 42 | 89 | xmas |
| 9920901 | 圣诞寻树 · 深圳 · 福田CBD · 屋顶花火 | Christmas Tree Hunt · Shenzhen · Futian CBD · Rooftop Fireworks | fields: topic 7 · chapter 18 · stop 16 · kit 30 | 71 | xmas |
| 9921001 | 圣诞寻树 · 深圳 · 宝安 · 星光街到星愿树 | Christmas Tree Hunt · Shenzhen · Bao'an · Starlight Street to the Star-Wish Tree | fields: topic 7 · chapter 18 · stop 16 · kit 30 | 71 | xmas |
| 9921101 | 圣诞寻树 · 广州 · 天河路到珠江新城 · 声音树到天德树 | Christmas Tree Hunt · Guangzhou · Tianhe Road to Zhujiang New Town · Sound Tree to Tiande Tree | fields: topic 7 · chapter 18 · stop 32 · kit 66 | 123 | xmas |
| 9921201 | 圣诞寻树 · 成都 · 东大街到建设路 · 三棵星光树 | Christmas Tree Hunt · Chengdu · Dongda Street to Jianshe Road · Three Starlight Trees | fields: topic 7 · chapter 18 · stop 22 · kit 42 | 89 | xmas |
| 9921301 | 圣诞寻树 · 青岛 · 银鱼巷到琴屿路 · 树塔到考拉树 | Christmas Tree Hunt · Qingdao · Yinyu Lane to Qinyu Road · Tree Tower to Koala Tree | fields: topic 7 · chapter 18 · stop 32 · kit 66 | 123 | xmas |
| 9921401 | 圣诞寻树 · 天津 · 五大道到泰安道 · 小店树到格纹树 | Christmas Tree Hunt · Tianjin · Wudadao to Tai'an Road · Shop Trees to the Plaid Tree | fields: topic 7 · chapter 18 · stop 43 · kit 87 | 155 | xmas |
| 9921501 | 圣诞寻树 · 西安 · 海德小镇到老城根 · 巨树到落雪广场 | Christmas Tree Hunt · Xi'an · Haide Town to Laochenggen · Giant Tree to Snowfall Square | fields: topic 7 · chapter 18 · stop 32 · kit 66 | 123 | xmas |

Badges: 18/18 (names, statements, unlock hints) in `draft_20261209_content_en_badges.sql`.

**Not covered (no source in the repo):** official topics that exist only in production and are not in the 12-04 export; club-made badges;
`cms_preset_route*` / `cms_preset_theme_style` rows (storage and API are ready). Read-only export to translate next:
`SELECT id, name FROM cms_topic WHERE member_id = 100000 AND del_flag = 0 AND i18n IS NULL;` and
`SELECT id, city, name FROM cms_preset_route WHERE del_flag = 0;`. Look/theme names are client enums (no server text).

## Needs a human (wordplay, character riddles, server-judged answers)

Full per-item lists with item numbers: `scripts/i18n/tm/batch-01.notes.md` … `batch-10.notes.md` (item `k` = index in `batch-NN.zh.json`).

### Server-judged answers — still Chinese in English mode
These are checked by the server in Chinese, so the English overlay deliberately does not touch them. An English player sees English
prompts/hints but must still enter Chinese characters. To make them playable in English, the judge needs a per-language answer
(e.g. `hangman.i18n.en.answer/pool`), not a display overlay.
- 七封信 Seven Letters — hangman 平安抵沪勿念 (suggest "SAFE IN SHANGHAI DON'T WORRY"; needs a Latin letter pool).
- 爷爷的画 Grandpa's Painting — hangman 城隍山 (suggest "CITY GOD HILL").
- 一猫三主 One Cat, Three Owners — hangman 西爱咸斯路 (suggest "Route Sieyès").
- 迟到情书 / 震惊体 / 铅字 — typed answers (`qa.answerText`): suggestions Circle, Former Site, Shield, Mercantile, Overland, Star (batch-02 notes).
- 乐队重聚 Band Reunion — character-pool answer 临时协调员 ("Temporary Coordinator").
- 消失的她 She Who Vanished — password 天星 → "Star" (check the input that hint belongs to).

### Character / homophone riddles adapted for English (check they still work on site)
- 夜巡 — plaque 振威将军第 radicals: Chinese kept in brackets (players read the real plaque).
- 消失的她 — 4×4 character grid rebuilt as an English word grid ("Things Return to True Names"); any structured grid data must match.
- 失忆之夜 — 窑匠, couplet → 回声 "Echo", 金陵第一园, 氵+刃+木 = 梁: Chinese kept with English meanings.
- 爷爷的画 — couplet characters → 湖山图画; plaque 鼓楼 read right to left.
- 抢稿 — 朝花夕拾 acrostic: English version with Dawn / Blossoms / Dusk / Gather; 左联 initials; 窦 → Darroch Road.
- 蓝宝石 — 岸桥下的钟 pun rebuilt as "clock = look"; 新天安堂 idiom riddle rebuilt ("New Heaven Peace Hall" → Union Church).
- 洋楼怪谈 — pinyin code puzzles kept as pinyin with explanations; mirror-text clue only works if the card is in English.
- 陌生同学 — 程予 vs 陈宇/程宇/程雨 name riddle ("the Yu that means 'to give'"); letter pool / evidence cards need their own design.
- 替身 — letter-pool answer "bends down for the pen"; keep "Don't wait for me" vs "Don't — wait for me" exactly.
- 震惊体 / 铅字 — 故事 hidden word, 旧址/旧纸, "___ for ___" slogan (Chinese type tray won't match English hints); 万册 slider unit needs localizing.
- 毕业清仓 — 林早 name pool; "six-character phrase" only true in Chinese.
- 一猫三主 — 石库门/石箍门 Shanghainese pun; 悬铃木 "hanging-bell tree".
- Several hints say "two-character name" / "three characters": consider "two-syllable" in a copy pass.

### Source problems found while translating (fix the Chinese first, then regenerate)
- Hints/answer reveals that belong to a different mini-game than the stop they sit on: 毕业清仓, 冒牌货, 替身, 失忆之夜, 爷爷的画 (item lists in notes).
- Compass bearing contradictions: 失忆之夜 stop 06 (115° vs 64°), 抢稿 (325° vs 349°), 替身 (245° vs 283°).
- 末日寒冬: chief engineer 林岚 vs 周启明; window 05:40 vs 06:00; "38 people" vs 24 + 14.
- 抢稿: autumn 1933 (topic) vs spring 1931 (chapters). 密信: building completed 1933 vs 1932.
- Christmas story: 马力 typo for 马利; repeated lines; Fezziwig calls the apprentice "Fan" (the sister's name); one block ends mid-sentence;
  the stage direction "— 拍照点 1 · 徽章 … —" is inside read-aloud text.
- Cross-topic mentions use old titles: 《给后来的人》 (in 密信) and 《津门未寄》 (in 七封信) — translated literally; align with current titles.
- Runtime tokens `{玩家}` / `{身份}` (Band Reunion) are kept in Chinese on purpose: `cast-play.js` / `CastRunRules.java` replace them verbatim.

### Names to confirm
Okitsu vs Aojin (奥津); Grape (提子) HK mascot; Opal Lobby (Galaxy Macau); Qianhai Uniwalk; Spectacle (MGM Cotai); IAM Building;
Artyzen Grand Lapa; Liangzichen (量子晨); Rongguang / Shanghai Theatre (1930s); bank and firm names in 迟到情书 (batch-02 notes);
coinages "Starlight Honeyland", "Starry Sky Market". Story names: Vance (万斯, the Scrooge figure), Marley, Fezziwig, Belle, Fan, Cratchit, Tiny Tim.
