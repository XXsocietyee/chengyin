# Translator brief — Chein official content, zh → en (2026-12-09)

Input: `scripts/i18n/tm/batch-NN.zh.json` — an array of `{k, topic, topicName, ctx, flag, zh}`.
Output: `scripts/i18n/tm/batch-NN.en.json` — ONE JSON object mapping every `k` (as a string) to the English text:
`{"0": "…", "1": "…", …}`. Every `k` in the input must appear exactly once. Valid UTF-8 JSON, no comments.
Also write `scripts/i18n/tm/batch-NN.notes.md` (review list, see below).

Work in chunks (e.g. 80–120 items at a time) by writing partial files `batch-NN.en.part01.json`, `part02` …
and merge them at the end with a small `python3 -I` one-liner; then delete the part files. Validate:
`python3 -I scripts/i18n/check_batch.py NN` must print `OK`.

## What the strings are
Player-facing copy for city-walk story games in the Chein (城瘾) app: topic titles/intros, chapters,
story blocks read aloud, stop (station) names/descriptions, mini-game copy (questions, options, option
feedback `fb`, hints, pass/fail replies, photo-task requirements), endings and badges. `ctx` tells you the
field (e.g. `template.advanced_config_json.qa.options.label`, `topic_chapter.blocks.content`). Items of one
topic are in story order, so read neighbours for context.

## Glossary (use consistently)
主题 topic · 章节 chapter · 站 stop · 漫游 roam · 自由探索 free exploration · 城市定向 city orienteering ·
迷雾 City Fog · 城市大富翁 City Monopoly · 俱乐部 club · 声望 reputation · 背包 backpack · 同伴 companion ·
徽章 badge · 打卡 check in · 结局 ending · 提示 hint · 线索 clue · 图鉴 collection (log).

## Style
- Warm, playful, literary for story lines; crisp and clear for UI-ish strings (titles, options, hints, buttons).
- Natural English, not word-for-word. Keep paragraph breaks (`\n`) where the Chinese has them.
- Place names: pinyin, adding the Chinese in parentheses on first mention in a topic only when it helps a
  player find it on the ground, e.g. "Nanluoguxiang (南锣鼓巷)". Use established English names where they
  exist (the Bund, Victoria Harbour, Garden Bridge, Suzhou Creek, Peninsula Hotel, Sanlitun…). Street
  addresses: pinyin ("No. 32 Zhongshan East 1st Road, Huangpu District").
- People's names in stories: pinyin (Mei Gu → "Aunt Mei" is fine if it reads better; be consistent within a topic).
- Keep numbers, years, distances, times, prices, compass degrees exactly. Keep `·`, `—` separators where they
  act as title separators (use " · ").
- Never invent facts, dates, history, or details that are not in the Chinese. If the Chinese is vague, stay vague.
- Riddles/puzzles must stay solvable in English. If a riddle, hint or option depends on Chinese characters,
  radicals, homophones, pinyin or character counts, write the best English-adapted version (so it still works
  in English, consistent with the answer and options) and list it in notes.
- Items with `flag: REVIEW_ONLY(server-judged)` are answers/letter pools the server checks in Chinese. Still give
  an English suggestion (for the review list) but they will NOT be shown to players yet; note them.
- Do not translate URLs, media ids, codes. If a string is a credit line ("照片：X / Wikimedia Commons / CC BY-SA 4.0")
  translate only the Chinese words ("Photo: X / Wikimedia Commons / CC BY-SA 4.0").

## Notes file (`batch-NN.notes.md`)
Markdown list, grouped by topic name: every item where you adapted wordplay/character riddles, every
REVIEW_ONLY item with your suggested English answer, anything ambiguous you had to guess, and the
name/term choices you made per topic (so later batches stay consistent). Keep it short.
