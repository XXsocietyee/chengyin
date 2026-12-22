# Cloud review 2 · 玩法（gameplay）· 2026-12-21

Reviewer: city-review-2 (gameplay lens) · branch reviewed `origin/r16-z25` @ `84a0ff43` · live `origin/master` · read-only, no production access.

> **Second pass of the same routine.** `cloud-2-gameplay.md` on this branch is an earlier run of this routine. This file adds what it does not cover and records where the two disagree; please reconcile before acting.
> - **New here:** P0-1, the correct option is first in 99/100 paid picks and qa options are not shuffled server-side.
> - **Disagreement on scoring:** the other file says scoring depends on hint level (`PuzzleScorePolicy`). This pass found kit stations go through `completeGate` and are reported `NOT_SCORED` (`PlayHelpApplication.java:306-323`). Verify on device which of the two applies.
> - **Disagreement on carol photos:** the other file says RECORD auto-pass. The 12-18 migrations (`migration_20261218_xmas_station_photo_ai.sql`, `migration_20261218_xmas_photo_plain_ai.sql`) switch carol stations to an AI check with `fallback=pass` after 5 tries. Production state was not queried.
> - **Different counts:** pick count (86 vs 99) and kit count (11 vs 9) differ because this pass counts only `applied_*` files and excludes the unapplied stopgames draft.

## Executive summary (10 lines)

1. **[LIVE] P0 — the answer is always option A.** In 99 of the 100 paid 选项题 (qa PICK) stations the correct answer is the first option. The server sends options in authored order with no shuffle, so a player who notices wins every quiz on the first tap.
2. **[LIVE] There are no stakes anywhere.** All 193 paid stations have unlimited tries (`maxTries:0`), a 2 s cooldown that only the client enforces, and a 3-step hint ladder that is free and ends in the ANSWER (579/579 hint rows cost 0 points). Kit stations are not scored, so using hints or guessing changes nothing.
3. **The kit mix is thin.** About 50 playkit components exist, but the 20 paid routes use 9 of them: qa 99 (51%), photoCheck 41, branch 26, compass 10, sort 5, classify 5, match 4, note 2, accusation 1.
4. **14 of 20 routes are just "trivia + photo + final choice".** Only 9913001/101/201/701/801 have real variety. The draft `draft_20261207_stopgames_content.sql`, which moves 14 stations onto hangman/match/sort/classify, is still not applied.
5. **78 of 100 qa questions can be answered from the sofa.** They are encyclopedia trivia (e.g. route 9914701 asks "who sang 《蓝莲花》" in front of a water tower), not site observation. That breaks the core promise of on-site orienteering and fails Nicholson's "Ask Why" test.
6. **Puzzles that are solved by their own clue.** Compass stations print the exact bearing in the hint ("约 184°"). Every photoCheck has `fallback:pass` and `allowSkip`. 10 of 26 branch stations have no effects.
7. **Endings can't be lost.** An accusation with `maxTries 0` can never fail (`remaining` is always 1), and `_openMedalScreen(){}` is empty, so the mastery payoff never shows.
8. **Carol is a photo check-in with no skill.** It has 17 topics, uses only photoCheck + branch, has one shared branch config and the same ~41k-character story in every city, and can be finished off-site. Its two tree systems (station photos and the 5-tree lottery) don't connect.
9. **Strengths to keep:** route 9913001 (大鹏所城, "check the file against the real wall") is genuinely earned by its story; answers never leak in payloads; co-op sessions and endings exist in code; the vision-model photo check is real.
10. **Top fixes, mostly config:** shuffle qa options server-side (S); turn on a real hint cost/score and a first-try bonus (S/M); rewrite trivia into observe-and-extract stations using the existing kits (M/L); give each route a meta-puzzle finale (M).

Method: I replayed the paid-route seed SQL (overhaul part 1–4 plus the genre and audio patches, applied files only) into per-station configs with a parser in the session scratchpad, and verified the counts twice. Carol configs were replayed from `sql/xmas-*` and `chengyinhub-admin/sql/migration_20261218_xmas_*`. Code paths were read on r16-z25 and diffed against master. "LIVE" means the seed rows are applied (`applied_*`) and the code path is unchanged on master.

---

## P0

### P0-1 [LIVE] The correct answer is option A in 99 of 100 paid 选项题
- **Where:** seed rows, e.g. `sql/applied_20261204_overhaul_part1_podcast_mysteries_a.sql:12` (9913041, `opt_1 … "correct":true`) and `sql/applied_20261204_overhaul_part2_podcast_film_music.sql:145` (9914741 《红高粱》 first).
  - The server copies options in authored order: `chengyinhub-system/.../util/AdvancedGamePublicProjection.java:419-428` (copyQa) and `.../service/impl/AdvancedGameRuntimeServiceImpl.java:3240-3254` (runtime view).
  - sort and match *are* shuffled (`displayOrder`, `AdvancedGamePublicProjection.java:554-565`); qa is not.
  - The client only shuffles hangman letter pools (`playkit-qa/index.js:542`).
- **Player experience:** after two or three stations, players notice A is always right and stop reading. In teams, one person says "just tap the first one".
- **Why it matters:** about half of all paid gameplay becomes a single tap. This is the largest fairness and value hole in a paid product, and it is the kind of thing that becomes a public review ("答案永远是第一个").
- **Fix:** in both projections, order qa options with the existing seeded `displayOrder(items)` helper (seed from option ids plus the session id). Judging is by optionId, so nothing else changes. Optionally add a content lint to the publish check: the correct option must not sit at the same index in more than 60% of a topic's stations.
- **Effort:** S. **Confidence:** high (counted 99/100; code read).

### P0-2 [LIVE] No stakes on any paid station: free ANSWER hint, unlimited tries, client-only cooldown, no scoring
- **Where:**
  - All 193 stations have `hintLadder` = TEXT, TEXT, ANSWER, each with `cost.points:0`, plus `mistakeCooldownSec:2`; every qa has `maxTries:0` (parsed from overhaul part 1–4).
  - Unlimited tries: `AdvancedActionJudgement.java:891-897`.
  - The cooldown is client-only and cleared when the component detaches: `pages/playkit/utils/mistake-cooldown.js:36-41`, `playkit-qa/index.js:357-358`; the server only clamps it (`AdvancedGameRuntimeServiceImpl.java:3770-3772`).
  - Kit stations are `NOT_SCORED` (`chengyinhub-admin/.../play/PlayHelpApplication.java:306-323`) and finish through `completeGate` without a score (`PlayBasicCommandApplication.java:850-860`).
  - The ANSWER level opens with one tap and no confirm (`pages/play/utils/play-help-panel.js:272-285`).
- **Player experience:** wrong answers cost nothing (tap the next option after 2–4 s); the answer is three taps away before even trying; the finish screen's 解谜分 is missing or meaningless.
- **Why it matters:** puzzle-hunt and escape-room practice treats hints as a pacing tool that should feel like a cost or a choice, never a free bypass.
  - [Room Escape Artist, hint systems](https://roomescapeartist.com/2019/10/24/escape-room-hint-systems/) treats hints as pacing, not the puzzle's exit.
  - [Puzzled Pint](https://puzzledpint.com/?p=1079) recommends a gentle nudge first and the direct answer last.
  - Without any cost, the hint ladder is just "show answer", and there is no mastery to aim for (see P1-5).
- **Fix (config plus small code, no new engine):**
  1. Score kit stations with the existing linear-station formula (100/70/40/0 by hint level, `PlayHelpOutcomeSupport.java:184-205`): enable it for kit gates, award full marks only on a first-try correct answer, and deduct for each wrong pick.
  2. Gate the ANSWER level: it unlocks only after ≥1 attempt or ≥90 s on the station, with a confirm ("这一站记 0 分").
  3. Enforce the cooldown on the server (reject submits inside the window, keyed on session and node).
  4. Set `qa.maxTries` to options−1 for PICK.
- **Effort:** M. **Confidence:** high.

---

## P1

### P1-1 [LIVE] Kit monoculture: 9 of about 50 kits used; 14 of 20 routes are qa + photo + branch only
- **Where:** per-route sequences from the parsed seed:
  - 9914701 (乐队重聚): qa qa qa photo qa qa qa branch.
  - 9914401, 9914501, 9914601, 9914801: same shape.
  - 9915101: 19 stations, 12 of them qa.
  - Unused kits that exist and are reachable: `hangman, estimate, predict, hidden, typein, pricepair, compare, timewindow, stopwatch, reaction, scan, journey-check, blindtaste, silentorder, shout, steps/walk`. The dispatcher is `pages/play/utils/playkit-view.js:26-102` and `pages/playkit/components/playkit/index.wxml:19-319`.
- **Player experience:** "选一个 → 拍一张 → 选一个" for 75–90 minutes, and every route feels the same after the first one.
- **Why it matters:** variety of interaction is the main replay driver in city-game products. Questo-style apps rotate observation, counting, code-entry and photo tasks, and puzzle hunts vary mechanic per puzzle (see [Lorch, How to Write a Fun Puzzle](https://s3.amazonaws.com/jaylorch.us/puzzles/HowToWriteAFunPuzzle.pdf)).
- **Fix:**
  1. Apply (after review) `sql/draft_20261207_stopgames_content.sql`, which converts 14 stations to hangman×3, match×3, sort×3, classify×2 and qa TYPE×3 and is still unapplied.
  2. Then add a content rule: no kit more than 40% of a route, at most two of the same kit in a row, and at least four distinct kits per route.
  3. Map trivia to on-site kits:
     - "数一数 / 门牌号" → `typein` / qa TYPE.
     - "估多高" → `estimate`.
     - "按年代排" → `sort`.
     - "找细节" → `hidden`.
     - "静站 30 秒听" → `quiethold`.
- **Effort:** M (content). **Confidence:** high.

### P1-2 [LIVE] 78 of 100 qa questions are armchair trivia, not on-site observation; the game isn't earned by the place
- **Where:**
  - 9914741–9914747: Xi'an rock-music trivia asked in front of a water tower (`part2…:145-157`).
  - 9913441–9913448: Tianjin facts; hint 2 *is* the answer text in 27 of 100 qa stations, e.g. 9913444 "答案：六条（…）" at L2.
  - 9913221: identify a film soundtrack.
  - By contrast, 9913001 *is* earned: paper vs. real wall (`part1…:12-28`).
- **Player experience:** you could answer at home, so being there adds nothing. A search engine beats walking.
- **Why it matters:** Nicholson's "Ask Why" asks of every puzzle why it is here and whether it fits the concept ([Meaningful Play 2016](https://meaningfulplay.msu.edu/proceedings2016/abstract.php?paperid=29); summary in [Room Escape Artist](https://roomescapeartist.com/2025/09/21/escape-room-players-should-be-asking-why-too/)). Puzzles should advance the narrative instead of following "escape room logic" ([Tampere PlayLab](https://www.tuni.fi/playlab/?p=8716)). City orienteering's unique selling point is site-locked information.
- **Fix:**
  1. Rewrite each qa so the answer is visible on site (plaque text, count of columns, colour of a door, date on a cornerstone) and ties to a story beat. Pattern: "the forged file says X; the wall says Y; enter Y".
  2. Move L2 hints from "the answer" to "where to look".
  3. Use 9913001 as the house template.
- **Effort:** L (content per route; start with the five worst: 9914401/4501/4601/4701/4801). **Confidence:** high on the count (keyword heuristic over title text; sampled rows read by hand for route 9914701 and 9913441-9913448).

### P1-3 [LIVE] Puzzles that solve themselves: compass bearing printed in the hint, photoCheck always passes, cosmetic branches
- **Where:**
  - Compass: 9913045 `"hint":"…面朝正南略偏西（约 184°）…"`, `bearing:184, tolerance:30, allowSkip:true` (`part1…:20`); 9913121 "约 347°" (`part1…:40`). All 10 compass stations follow this pattern.
  - photoCheck: 41/41 have `fallback:pass` and `allowSkip:true`, `minConfidence` 50–60. Hint 3 is "若光线较暗…可点击跳过" (9914744, `part2…:151`).
  - branch: 10/26 have no effects; 9914748 says in its own hint "没有对错之分".
- **Player experience:**
  - Compass: "turn to the number on screen", with no deduction from the map, the story or the sun.
  - Photo: tap skip.
  - Final choice: changes nothing.
- **Why it matters:** an "aha" is the insight the player brings ([puzzles.wiki](https://www.puzzles.wiki/wiki/Aha)). Putting the extraction in the prompt removes it. A choice that doesn't matter teaches players to stop caring about the story.
- **Fix:**
  - Compass: express the target diegetically ("the old granary lies where the shadow of the 天后宫 roof points at 4 pm", "face the gate the 家书 names") and keep the numeric bearing for hint L2.
  - photoCheck: drop `allowSkip` where the target is permanent architecture, keep `fallback:pass` (fine as an anti-stuck valve) but award no stamp or card, which is already the behaviour in `AdvancedGameRuntimeServiceImpl.java:2704-2761`, and say so in the UI.
  - branch: every final branch must set a tag that some ending `when` reads (`PlayJourneyStoryServiceImpl.java:483-507`); fail publish if a terminal branch has no effects.
- **Effort:** M. **Confidence:** high.

### P1-4 [LIVE] An accusation can never be lost; the deduction finale has no stakes
- **Where:** 9913050 (qa PICK + accusation, `maxTries:0`, `part1…:28`); `AdvancedGameRuntimeServiceImpl.java:4465-4467` (`remaining = maxTries<=0 ? 1 : …`); `AccusationOutcomePolicy.java:107-141`.
- **Player experience:** in the only whodunit finale, you can accuse all three suspects in turn, and the "failed" ending is unreachable.
- **Why it matters:** the accusation is the payoff of the whole 大鹏 case. Murder-mystery (剧本杀) and Detective-board games such as *Sherlock Holmes Consulting Detective* score you against the real answer, and that tension is the point.
- **Fix:** set `qa.maxTries:1` (or 2 with a "second accusation" penalty) on accusation stations; require evidence citation (pick a suspect plus one archived clue, which classify/match can already express); write a wrong-accusation ending.
- **Effort:** S (config) + M (ending copy). **Confidence:** high.

### P1-5 Mastery payoff is missing: the medal screen is a no-op and there are no per-route grades
- **Where:** `chengyinhub-xcx/pages/play/index.js:10626` `_openMedalScreen() {},` called at `:9749` and `:10722`. The `medal-screen` component exists but never opens. The finish screen shows 探索值 (fixed per-node XP, `PlayNodeCompletionApplication.java:458-460`), which ignores hints and mistakes.
- **Player experience:** the end of a 90-minute route looks the same whether you used zero hints or every answer.
- **Why it matters:** no mastery signal means no reason to play well, and no reason to tell friends "I got 3 stars without hints".
- **Fix:** after P0-2 scoring exists, show a per-route grade (S/A/B by hints and mistakes), "无提示通关" and "一次答对 N/N" badges, and an anonymised percentile ("超过 72% 的侦探"). Reuse `medal-screen` rather than building a new view.
- **Effort:** M. **Confidence:** high on the code; medium on intent (it may have been emptied deliberately for g20 — the comment at `:9749` suggests the finale *is* the card).

### P1-6 Carol: a check-in with no skill, copy-pasted across 17 cities, finishable off-site; two tree systems that don't connect
- **Where:**
  - Kit mix: carol topics 9920001–9921501 plus 9921601 use photoCheck (58) and branch (17) only. There is one distinct branch config (template 9920044) and three photo configs.
  - Station names are 第一棵树…最后一棵树 with no coordinates (`chengyinhub-admin/sql/migration_20261218_xmas_areas.sql`).
  - `migration_20261218_xmas_photo_fallback_pass.sql:1-3`: after 5 misses the station passes.
  - The 5-tree lottery is a separate geofenced `/tree-verify` (`XmasCardClaimApplication.verifyTree` ~:726-818), and share stays locked until 5 lottery trees are found (`carol-end/index.js:195-213`).
  - Routes with only 2 station trees (9920901, 9921001, 9921101, 9921201) still need 5 lottery trees.
- **Player experience:**
  - You photograph trees for the story, then again for the lottery.
  - Any tree at home completes the story.
  - The future/past ending is an unconditioned tap.
  - The storeroom key "不改变结局".
- **Why it matters:** this is the seasonal acquisition product, and a group or family on a cold evening gets reading, not play. The season ends on 01-03 (`sql/xmas-routes-20261213-applied/part-3-end-date-0103.sql`).
- **Fix (for this season, config only):**
  1. Let a station photo pass count toward the lottery (or rename the lottery "含故事里的树").
  2. Add one observation qa per chapter at the tree ("树顶是什么", "数铃铛") using the existing qa kit.
  3. Make the ending read tags: found 5 trees or opened the door → "future" unlocked.
  4. Next season: one local detail per city.
- **Effort:** S–M. **Confidence:** high (configs replayed from SQL; production state not queried).

---

## P2

### P2-1 [LIVE] The client tries counter disagrees with the server
`playkit-qa/index.js:76-80` shows `min(maxTries, options-1)` tries, while the server's unlimited rule is at `AdvancedActionJudgement.java:891`. With `maxTries:0` the client may say "还剩 3 次" while the server never ends. **Fix:** show the server's `remaining`. **Effort** S · **Confidence** medium.

### P2-2 [LIVE] Sort has no ties
`AdvancedActionJudgement.java:1007-1011` requires an exact single `answerOrder`. Any sort with two items of equal date or height is unfair. **Fix:** support `answerGroups` (sets that may permute) or lint the authoring for ties. **Effort** S · **Confidence** medium.

### P2-3 [LIVE] Compass without a sensor
Compass on a device with no sensor and no `allowSkip`, leader or solo grant depends on the help-ladder SKIP (`AdvancedActionJudgement.java:1736-1751`). All paid compass stations set `allowSkip`, so the risk is limited to future content. Android-only accuracy detection (`playkit-compass/index.js:83-86`) is consistent with the official API: iOS reports a numeric accuracy and Android an enum ([wx.onCompassChange](https://developers.weixin.qq.com/miniprogram/en/dev/api/device/compass/wx.onCompassChange.html)). **Fix:** make `allowSkip` the default for compass, or fall back to the manual dial submitting with no XP. **Effort** S · **Confidence** medium.

### P2-4 photoCheck with the AI service down: re-shoot until try 3
`AdvancedGameRuntimeServiceImpl.java:2714-2721` (r16-z25 RETRY logic; on master the first fail was REJECT). When the vision service is degraded, fall back on the first try with a clear "审核暂不可用，已先放行" message. **Effort** S · **Confidence** medium.

### P2-5 [LIVE] Flat difficulty curve
Every station has an identical 3-step free ladder and a 2 s cooldown; route length runs 7–19 stations with no warm-up, peak or finale shape (9915101 has 19 stations, 12 of them qa). **Fix:** tag each station with difficulty 1–3, in the spirit of [Geocaching's D/T ratings](https://www.geocaching.com/blog/2022/05/dt-ratings/). Shape every route as easy → medium → one hard set-piece → meta finale, and show the rating on the topic page. **Effort** M · **Confidence** medium.

### P2-6 Co-op exists but isn't designed into content
Team sessions, leader roles and shared arrivals exist (`AdvancedGameRuntimeServiceImpl.java:296-311, 1902-1925`; `GameSessionRuntimeServiceImpl.java:246-276`), but only inside activity sessions. Personal paid routes are per member, and no paid station uses split-information or role tasks. The carol team run only swaps "你" for "你们". **Fix:** see IMPROVE-3. **Effort** M · **Confidence** medium.

---

## IMPROVE (reference product → what to copy)

1. **MIT Mystery Hunt / Puzzled Pint → a meta-puzzle finale per route.**
   - Each station yields one character or word (extraction). The finale asks for the phrase they spell, through an existing `hangman` or qa TYPE kit.
   - This makes every station "earned" and turns the route into one puzzle.
   - Sources: [Puzzle Hunt 101](https://roomescapeartist.com/2020/02/26/puzzle-hunt-101/), [What escape rooms can learn from puzzle hunts](https://roomescapeartist.com/2025/08/28/what-escape-rooms-can-learn-from-puzzle-hunts/).
   - **Effort** M.
2. **EXIT: The Game (KOSMOS) hint cards → a three-tier ladder with honest cost.**
   - Tier 1 says *where to look*, tier 2 *what to do*, tier 3 the solution, and the score reflects tiers used.
   - That is exactly the existing ladder plus P0-2 scoring.
   - **Effort** S after P0-2.
3. **Sherlock Holmes Consulting Detective / 剧本杀 → split information for 2–4 players.**
   - Use the existing team session: each phone sees a different clue fragment at the same station (role-tagged chapter blocks via `HAS_TAG`), and the qa answer needs all of them.
   - Score the accusation against "how many leads you followed".
   - **Effort** M–L.
4. **Pokémon GO Field Research / Geocaching souvenirs → a collect-the-city meta layer.**
   - Per-city stamp book across routes, already half-present as the carol 图鉴, which is local storage only (`xmas-play.js:15`).
   - Persist it server-side and reward a full city.
   - **Effort** M.
5. **Escape-room "Ask Why" content checklist → a lint applied at publish.**
   - Blocking checks:
     - Answer position spread.
     - Kit share ≤ 40%.
     - Hint L2 ≠ answer text.
     - Terminal branch has effects.
     - Accusation `maxTries ≥ 1`.
     - Compass hint without a numeric bearing at L1.
   - These are cheap static checks that would have caught P0-1, P1-1, P1-3 and P1-4.
   - **Effort** S.

## Kits: weak, repetitive and replacement ideas

| Kit | Use in paid routes | Verdict | Replace or upgrade with |
|---|---|---|---|
| qa PICK | 99 (51%) | Repetitive, answer always A, trivia | On-site qa TYPE / `typein` (read the plaque), `estimate`, `hidden` |
| photoCheck | 41 | Fine as a keepsake; weak as a puzzle (always passes) | Keep 1–2 per route as souvenirs; puzzle photos need a story-specific requirement and no skip |
| branch | 26 | 10 cosmetic | Endings read tags; drop the choice if nothing depends on it |
| compass | 10 | Bearing printed, so no puzzle | Diegetic direction clue; number moves to hint L2 |
| sort / classify / match | 14 | Good variety; underused | Apply the stopgames draft; add tie support |
| accusation | 1 | Great idea, no stakes | `maxTries 1`, evidence citation, lose ending |
| note | 2 | Fine for reflective routes | — |
| Unused: hangman, estimate, predict, quiethold, reaction, silentorder, timewindow, scan… | 0 | Built and dispatchable but unused | Pick 1–2 per genre: casual → estimate/quiethold, couple → silentorder, comedy → shout/reaction |

## Out of scope / not re-reported
Carol tree card tap, iOS icon frames, photo intent stuck, 替身/冒牌货 sale window, wrong-reply counting (`draft_20261220_match_fail_reply_count_neutral.sql`), sort/classify wrapping.

## 中文摘要
约 50 个玩法组件只用到 9 个，付费路线一半是选项题；100 道选项题里 99 道正确答案都是第一个（服务端不打乱，线上即如此，P0）。所有站提示免费且第三级直接给答案，答题无限次，冷却只在客户端，套件站不计分，因此没有难度、没有成就感。78% 的题在家就能答，指南针提示里直接写度数，拍照必过可跳，10 个结局分支不改变任何东西，指认凶手永远输不了，勋章页是空函数。圣诞颂歌只有拍照打卡加一次二选一，17 城同一套内容，可离线完成。建议：先打乱选项、给提示和失误计分（S/M），再把百科题改成现场观察加末站汇总谜题（M/L），并加发布前内容检查。
