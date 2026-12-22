# Cloud reviewer city-review-2 · Gameplay review (2026-12-21)

Scope: branch `origin/r16-z25` @ `84a0ff43` (Skyline) vs live `origin/master` @ `8026a0c9`. Read-only. Lens: game kits, variety, difficulty, fairness, hints, retry cost, mastery, replay, co-op, delight, story fit.

## Executive summary (10 lines)
1. Content does not use most of the kits that are built. The dispatcher wires **41 kit types** (`pages/playkit/components/playkit/index.wxml`), but the 20 paid routes use only **11**. Of their 193 stations, **86 are 4-option picks (45%)** and **41 are photo check-ins (21%)**.
2. Wrong answers cost nothing [LIVE]. The score depends only on hint level (`PuzzleScorePolicy.java:20-31`). Picks have unlimited tries (`maxTries:0`) with a 2 s cooldown, and options already judged wrong are locked (`playkit-qa/index.js:646`). Guessing through every option therefore always earns the full 100.
3. In 7 stations the wrong-answer reply contains the correct answer. A player who answers wrong gets the answer and still scores 100. Same in 9915142 [LIVE].
4. All 193 stations have the same hint ladder (3 levels, `cost.points:0`, `mistakeCooldownSec:2`). In 43 of them, hint 2 is already the answer. There is no difficulty curve and no per-route tuning.
5. Most quiz questions are general knowledge you could search online, not things you find on site. Only about 9 of 86 pick questions ask the player to look at something in front of them. This breaks the core promise of city orienteering.
6. Ten routes are weak or repetitive: 9914701 band, 9914801 second-hand bargaining, 9914101 newsroom, 9915101 deep freeze, 9913901 amnesia, 9914401 class reunion, 9914501 impostor, 9913401 / 9913501 / 9914201. Each is 60–80% picks, while kits that fit their stories (mixer / pricepair / barter / countdown / compare / typein) sit unused.
7. Only 9913001 has a deduction finale (accusation). The other 5 mystery or thriller routes end with a branch where every option counts as a win.
8. Branch choices write tags (37 ADD_TAG), and the engine can read them back (`HAS_TAG`, `ChapterBlockReadSupport.java:127`). But the 20 routes contain no HAS_TAG reads, so mid-route choices have no later effect.
9. Co-op shares only the hint pool. There is no shared timer, no shared skip and no team score (`coop-help.js:6`), and no role split or asymmetric clues. Team play falls back to one person holding the phone.
10. The Christmas carol routes are 55/55 photo check-ins (RECORD, auto-pass with skip allowed), and pickups are logged automatically when they pop up (`carol-pick/index.js` header). There are almost no decisions or puzzles. As a seasonal walk this is fine, but it should not be sold as a game.

Method: `docs/delivery/review-1221/cloud-2-kit-inventory.py` replays every repo `sql/**` UPDATE on `cms_member_template.advanced_config_json` in date order: applied files first, then drafts. It keeps the last value per station and groups by `id//100`. Caveats:
- The repo SQL is not the production database. Production may differ, and it was not accessed.
- Except for the hangman draft `draft_20261207_stopgames_content.sql`, every finding comes from `applied_*` files, so it affects both master and r16 → [LIVE].

Inventory, in station order:

| Topic | Voice | Stations | Kit sequence |
|---|---|---|---|
| 9913001 | Coastal-defence dispatch · thriller | 10 | qa match qa classify compass photo qa sort qa+**accusation** branch |
| 9913101 | Spy telegrams · thriller | 9 | compass qa photo sort match qa classify qa branch |
| 9913201 | Hong Kong film monologue | 10 | qa compass match classify photo qa sort qa qa branch |
| 9913301 | Old letters | 11 | qa match photo qa photo branch qa classify typeQA photo branch |
| 9913401 | Tianjin comic exposé | 11 | qa photo qa qa photo qa qa qa qa photo branch |
| 9913501 | Movable-type chronicle | 8 | qa photo qa qa photo qa qa branch |
| 9913601 | Postal oral history | 8 | qa hangman* sort branch match photo photo branch |
| 9913701 | Folk ghost tales · thriller | 7 | compass qa photo sort classify qa branch |
| 9913801 | Sea-voyage riddle poem · treasure hunt | 11 | compass photo match qa sort photo qa classify photo qa branch |
| 9913901 | Amnesia · thriller | 12 | qa qa photo qa photo compass qa qa qa note qa branch |
| 9914001 | Ink-wash slow walk | 11 | qa photo sort qa photo qa typeQA branch hangman photo branch |
| 9914101 | Newsroom dawn deadline · thriller | 10 | qa qa qa qa photo qa photo compass qa branch |
| 9914201 | Film continuity mystery | 8 | qa photo qa photo qa compass qa branch |
| 9914301 | Objects on strike | 8 | qa branch photo sort classify photo qa branch |
| 9914401 | Ten-year class reunion | 8 | qa qa qa photo qa qa photo branch |
| 9914501 | Group-chat impostor | 8 | qa photo qa qa qa qa photo branch |
| 9914601 | Cat patrol | 8 | photo hangman qa photo branch match typeQA branch |
| 9914701 | Band reunion | 8 | qa qa qa photo qa qa qa branch |
| 9914801 | Second-hand bargaining | 8 | photo qa qa qa qa photo qa branch |
| 9915101 | Deep freeze · survival | 19 | photo qa branch qa photo compass qa note photo qa qa qa qa qa photo compass qa qa branch |
| 9920001–9921601 | Christmas carol | 55 | all photoCheck(RECORD) |

(* draft, not confirmed applied)

---

## P0

### P0-1 Wrong-answer reply gives away the answer, and the score is not reduced [LIVE]
- **Where:**
  - `sql/applied_20261204_overhaul_part4_comedy_culture_tour.sql` lines 14 (9914442), 63 (9913541), 75 (9913547), 87 (9914541), 112 (9914842), 116 (9914844)
  - `sql/applied_20261204_overhaul_part2_podcast_film_music.sql:83` (9915142)
- **What the player experiences:** On the first wrong pick, the fail reply states the correct option. For example, at 9914541 it says "「扎台型」专门用来形容撑场面…再选一次看看", and at 9914842 it says "是不是很像「穿西装，戴斗笠」？". The player taps it and gets full marks. The hint button costs 30 points, so answering wrong is cheaper than asking for a hint.
- **Why it matters:** The score and ranking lose all meaning, and the hint ladder is defeated on the very first try. Nicholson's "Ask Why" asks whether every element is consistent ([Meaningful Play 2016](https://meaningfulplay.msu.edu/proceedings2016/abstract.php?paperid=29)). A system where getting it wrong is cheaper than asking for help contradicts itself.
- **Concrete fix:**
  - Content: rewrite these 7 `outcomeRules.fail.reply` values as nudges that point in a direction without the answer, in the style of hint 1 or weaker.
  - Add a content lint script (S) that flags a fail reply containing the first 4 characters of any `correct:true` option label.
- **Effort:** S. **Confidence:** High. The script output is reproducible.

### P0-2 Any pick can be guessed through for the full 100 points [LIVE]
- **Where:**
  - `chengyinhub-system/.../util/PuzzleScorePolicy.java:20-31`: the score depends only on `hintLevel`.
  - `GameSessionRuntimeServiceImpl.java:269`.
  - `playkit-qa/index.js:646` (master `:624`): options already judged wrong cannot be tapped again.
  - Content: all 86 picks have `maxTries:0` and `mistakeCooldownSec:2`.
- **What the player experiences:** With 4 options, at most 3 wrong taps and about 6 s of cooldown reach the answer, scoring the same 100 as solving it. One play-through teaches this.
- **Why it matters:** The central question of this review is whether a game feels earned. Room Escape Artist notes that guessing will always work if you have enough time, and that it is not fun ([brute force and escape games](https://roomescapeartist.com/2015/06/29/brute-force-and-escape-games)). Urban Adventure Quest, a comparable city-quest product, deducts 5 points per wrong answer and caps attempts at 4 ([scoring rules](https://www.urbanadventurequest.com/quest-scoring-details/default.aspx)).
- **Concrete fix:** Make the server score `solvedScore(hintLevel, wrongAttempts)`, for example 100 → 85 → 70 → 55 with a 40 floor, then apply the hint cap. Picks use exponential cooldown (2/5/10 s). Show the per-attempt deduction on the client the same way as `puzzle-hint-label.js`, for example "再错 −15". This is an RBAC/scoring change, so ask the owner first.
- **Effort:** M. **Confidence:** High.

## P1

### P1-1 Content uses only 11 of 41 kits, so most routes are a quiz with photos [LIVE]
- **Where:** The inventory table above, and the dispatcher at `pages/playkit/components/playkit/index.wxml`, which lists 41 `cy-playkit-*` tags.
- **What the player experiences:** Ten routes repeat "read paragraph → 4-option pick". In 9914701 band, 6 of 8 stations are music-history picks (`part2…sql:145-159`). In 9915101 deep freeze, 11 of 19 are picks (`part2…sql:77-113`).
- **Why it matters:** Variety is what makes a city game feel unlike a quiz app. A Questo review says its puzzles "use information from your surroundings" ([Room Escape Artist · Questo Hivemind](https://roomescapeartist.com/2023/03/08/questo-hivemind-review/)).
- **Concrete fix:** Swap mechanics per route. Change content and config only and reuse existing kits; this is allowed under AGENTS.md "主题与玩法复用":

| Route | Replace | With (existing kit) | Story hook |
|---|---|---|---|
| 9914701 band | qa ×2 | `playkit-mixer` / `playkit-musiccorner` | "Four final set lists": mix them into one set list |
| 9914801 bargaining | qa ×2 | `playkit-pricepair` / `playkit-barter` / `playkit-estimate` | "Old wallet resold at ten times the price": price-guessing and haggling |
| 9914101 newsroom | qa ×2 | `playkit-countdown` / `playkit-timewindow` + `playkit-typein` | "Hours until the press starts": pressure-timed headline writing |
| 9915101 deep freeze | qa ×3 | `playkit-countdown` / `playkit-timewindow` / `playkit-quiethold` | "05:40 maintenance window": hold the window, stay quiet to avoid the patrol |
| 9914201 film continuity | qa ×2 | `playkit-compare` / `playkit-hidden` | "Lead cut out of the frame": spot the difference between two stills |
| 9913801 riddle-poem treasure hunt | qa ×1 | `playkit-typein` (the poem extracts a word) | The tagline promises a "lopsided rhyme" riddle, but the route has no word puzzle |
| 9914501 impostor | qa ×2 | `playkit-predict` / `playkit-silentorder` | Guess which messages the impostor sent |

- **Effort:** M per route (content plus device test). **Confidence:** High for the kit usage counts. Medium for each kit's real-device maturity; check `routes16-1219-kits.test.js` and device walkthroughs first.

### P1-2 Questions are not "found on site": general knowledge that can be searched [LIVE]
- **Where:**
  - 9914741: "站在西影路 466 号：1988 年…金熊奖…是哪一部？" (`applied_20261203_zoucha2_genre_matched_gameplay.sql`)
  - 9914743 / 9914745 / 9914747; most of 9913441-9913451 and 9914141-9914150.
  - About 9 of 86 pick titles reference a sign, plaque or "抬头 / 眼前" (by keyword count).
- **What the player experiences:** The question can be answered on the sofa, so walking to the spot only serves the GPS check. Some wrong options are joke throwaways, for example 9914241 "记录当天剧组盒饭数量" and 9914644 "随便抽签决定的朝向", which leaves 2 real choices.
- **Why it matters:** Puzzle-hunt answers come from an aha plus extraction, not from recall ([Jay Lorch · How to write a fun puzzle](https://s3.amazonaws.com/jaylorch.us/puzzles/HowToWriteAFunPuzzle.pdf); [David Wilson · MIT puzzle writing](https://www.mit.edu/~dwilson/puzzles/puzzlewriting.html)). Nicholson's "Ask Why": why is this question at this spot?
- **Concrete fix:**
  - On every pick, reserve at least 1 on-site observation question per route segment, about one in three stations. Examples: "门匾第二个字", "门牌数字之和", "石狮朝向". 9913045/9913046 already do this with the "海防" plaque, so use it as the template.
  - Replace each throwaway wrong option with a plausible distractor.
  - Lint rule: per route, at least 30% of questions must be on-site.
- **Effort:** M (requires field survey). **Confidence:** High.

### P1-3 The same hint ladder everywhere: no difficulty curve or route tuning [LIVE]
- **Where:**
  - All 193 stations: `hintLadder` has 3 levels, all `cost.points:0`; `mistakeCooldownSec:2`.
  - 43 stations put the answer at level 2. All of them are from `applied_20261203_zoucha2_genre_matched_gameplay.sql`, which uses the "TEXT / ANSWER / SKIP" layout.
  - `mistake-cooldown.js` supports difficulty tiers (light 3 s / hard 8 s), but no content sets one.
- **What the player experiences:** Station 1 and the last station are equally hard. Hint 1 is often near-answer, for example 9914747 "1986 年工体首唱，四字歌名". Hardcore thrillers and cozy walks feel the same.
- **Why it matters:** Escape-room hint design treats nudge → direction → answer as a ladder. Hint pricing and cooldown are part of the gameplay ([Room Escape Artist · hint systems](https://roomescapeartist.com/2019/10/24/escape-room-hint-systems/); [Escape Effect · cooldown hints](https://theescapeeffect.com/blog/reinventing-the-escape-room-hints-system)).
- **Concrete fix:**
  - Use a fixed four-step template: H1 direction (where to look) → H2 method → H3 partial answer (LETTER/DIGIT types already exist in `coop-help.js` TYPE_TEXT) → ANSWER.
  - Set `difficulty` on hardcore_thriller routes so they get the 8 s cooldown.
  - Order each route easy-to-hard, with the hardest puzzle just before the finale.
- **Effort:** M. **Confidence:** High.

### P1-4 Mystery routes lack deduction and the finale is free [LIVE]
- **Where:**
  - Accusation appears only at 9913001 (`part1…sql:28`).
  - 9913101 spy, 9913701 ghost tales, 9913901 amnesia, 9914101 newsroom and 9915101 deep freeze all end with a branch whose hint reads "按你的判断选择任一终局落笔即可结案" (9913051 `part1…sql:30`).
- **What the player experiences:** After a thriller with clues building up, the ending is a choice with no wrong answer. The clues collected along the way are never tested.
- **Why it matters:** A puzzle hunt's metapuzzle is what makes the earlier puzzles "count" ([Wilson](https://www.mit.edu/~dwilson/puzzles/puzzlewriting.html)). 9913001 is the best route in this review precisely because it has an accusation.
- **Concrete fix:** Add a final `accusation`, or a `typein` metapuzzle combining earlier answers, before the branch on the 5 thriller routes. If the accusation fails, it still advances but with a tag, for example `tag.wrong_accuse`, which picks the bad-ending text. This works with P2-1.
- **Effort:** M. **Confidence:** High.

### P1-5 Co-op is only a "shared hint pool" [LIVE]
- **Where:** `pages/play/utils/coop-help.js:1-6`: "No shared timer, shared skip quota or single team score".
- **What the player experiences:** With 2–4 friends, one person holds the phone and the others watch the screen. There is no division of labour.
- **Why it matters:** Escape rooms are fun for groups because of parallel tasks and split information. Room Escape Artist observes that idle players are what break a game ([idle hands break escape room design](https://roomescapeartist.com/2024/09/29/idle-hands-break-💩-escape-room-design/)).
- **Concrete fix:** Start with content-level asymmetry at no cost. In the accusation and classify kits, issue different clue cards per team seat; the per-instance seat idea mirrors the existing `runtimeInstance` contract. As a medium step, add a team score and a shared timer. This changes the RBAC/co-op contract, so ask first.
- **Effort:** L. **Confidence:** Medium.

## P2

### P2-1 Branch tags are written but never read: choices have no consequence [LIVE]
- **Where:** 37 `ADD_TAG` and 29 `SET` effects across 119 branch options. The 20 routes' SQL contains no `HAS_TAG` (`grep -c HAS_TAG applied_20261204_overhaul_part*.sql` → 0). The engine supports it at `ChapterBlockReadSupport.java:127`.
- **What the player experiences:** Mid-route branches (9913301 #6, 9913601 #4, 9914301 #2, 9914601 #5, 9915101 #3) feel like decorative choices.
- **Concrete fix:** For each mid-route branch, add at least 1 `when:{op:HAS_TAG}` chapter block and 1 difference in the finale text.
- **Effort:** S–M. **Confidence:** Medium (production chapter blocks were not checked).

### P2-2 Photo check-ins and compass are universally "pass anyway / skippable" [LIVE]
- **Where:** All 41 photoChecks have `fallback:"pass", allowSkip:true` (e.g. 9913046 `part1…sql:22`). All 10 compasses have `allowSkip:true`.
- **What the player experiences:** Photos are a free pass, so they bring no tension or creativity.
- **Concrete fix:** Keep the skip for accessibility, but turn the photo into a "find" task: "拍到门匾上缺的那个字", feeding the kit's `requirement` field. Record SKIPPED separately and show it in the finale stats.
- **Effort:** S. **Confidence:** High.

### P2-3 Hangman letter pool barely exceeds the answer
- **Where:** 9913642 (draft `draft_20261207_stopgames_content.sql:30`): the answer is 6 characters and the pool is 10. The fail reply also spells out the structure ("报平安、说到了哪儿、叫家里别挂念").
- **Concrete fix:** Pool of at least 2× the answer length, including near-miss characters such as 到/抵 and 安/好. Fail replies should only say how many characters are correct.
- **Effort:** S. **Confidence:** Medium (draft, applied status unconfirmed).

### P2-4 "Everyone is right" mood questions sit inside the qa scoring
- **Where:** 9914646 and 9914445 (`applied_20261203_zoucha2_genre_matched_gameplay.sql`): all options `correct:true`.
- **What the player experiences:** It looks like a quiz, but any answer scores 100, which muddies the meaning of the score.
- **Concrete fix:** Switch to the existing `preference` submission path (`BASIC_ROUTE_KINDS` includes 'preference', `pages/play/index.js:96`), which does not count toward the puzzle score.
- **Effort:** S. **Confidence:** High.

### P2-5 Christmas carol: one mechanic, passive pickup
- **Where:** 55/55 photoCheck (RECORD) in 9920001–9921601. `carol-pick/index.js` header says "弹出那一刻就记拾到…没处理 = 自动放进背包".
- **Concrete fix:** For 1–2 of the 6 items, require an action: sing / hum with `playkit-shout`, or find with a `playkit-compass` bearing. Keep the rest as is so the seasonal route stays light.
- **Effort:** S–M. **Confidence:** Medium.

### P2-6 9915101 is 19 stations long with pacing gaps
- **Where:** `part2…sql:77-113`. Stations 10–14 are five picks in a row.
- **Concrete fix:** Cut to 12–14 stations, or break up the five-in-a-row with timewindow / quiethold (see P1-1).
- **Effort:** M. **Confidence:** Medium.

## IMPROVE (reference products, and what to copy)
1. **Urban Adventure Quest:** wrong answer −5, at most 4 attempts, hint −5, skip shows the answer and scores 0 ([rules](https://www.urbanadventurequest.com/quest-scoring-details/default.aspx)). Copy the visible and predictable costs; this backs P0-2.
2. **Questo:** questions come from what is on site, and players choose between "hint / directions / skip" ([Questo blog](https://questoapp.com/blog/the-all-new-questo-app-where-gems-are-born)). Copy separating directions (no point cost) from puzzle hints (point cost), which fixes "can't find it" being treated as "can't solve it".
3. **MIT Mystery Hunt metapuzzles:** each round's answers combine into a meta ([Wilson](https://www.mit.edu/~dwilson/puzzles/puzzlewriting.html)). Copy: in each route, extract one character from each station's answer and type the final password at the end. This uses the existing `playkit-typein` and backs P1-4.
4. **Escape Effect cooldown hints:** hints run on a cooldown instead of a count, making them a strategy ([source](https://theescapeeffect.com/blog/reinventing-the-escape-room-hints-system)). Copy: in the co-op hint pool, use a team-shared cooldown instead of "N free uses".
5. **Escape rooms with split clue cards** (Nicholson's "Ask Why" consistency, [paper](https://meaningfulplay.msu.edu/proceedings2016/abstract.php?paperid=29)): each player holds part of the information. Copy: in accusation, give each seat a different suspect profile (P1-5).
6. **Mastery and replay:** after finishing, unlock a hard mode for the route: no H3, 8 s cooldown, wrong answers reduce the score, and a "zero-hint" medal is added to `finish-medals.js`. That gives the paid routes a reason to be played twice.

## Notes on references
- Official WeChat docs (`developers.weixin.qq.com`) could not be fetched from this cloud session: DNS is not allowed by the network policy. Skyline compatibility is taken from the official links cited in the repo's `docs/delivery/routes16-1219/skyline-inventory-full.md`. This review makes no new Skyline API claims; every finding is about content and scoring logic, so it applies equally to master (WebView) and r16-z25 (Skyline).
- Known items were skipped as instructed: carol tree card tap, iOS icon frames, photo intent stuck, impostor sale window, wrong-reply counting, sort/classify wrapping.
