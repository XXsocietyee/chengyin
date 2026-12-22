# City review 1221 · cloud-3 · Story and puzzle content (20 routes + carol)

Read-only review, 2026-12-21 (first run 05:13 UTC covered 10 routes; **second run ~06:00 UTC completed the other 10 routes and carol: Appendices D–F**). Branch reviewed: `origin/r16-z25` @ `84a0ff43`. Live is `origin/master` @ `8026a0c9`. **The route content is byte-identical on both branches**: the r16-z25 diff touches only client code and `draft_20261220_match_fail_reply_count_neutral.sql`. Every content item below is therefore **[LIVE]**.
Source of truth: `docs/handoff/official-20-topics-snapshot.json` (production export after the 12-04 overhaul, last changed 12-14), cross-checked against `sql/applied_2026120{3,4}_*.sql` and the reveal/hint code paths.

## Executive summary (10 lines)

1. **P0 [LIVE], systemic: 76 of the 100 multiple-choice (`qa PICK`) stations across all 20 routes give the player an answer to a different puzzle.** This shows on the done card, on 「看提示」 and on give-up. Example: 迟到情书 #1 asks for the street's nickname (东方华尔街), and the card says 「拨到 8 根」.
2. Root cause, confirmed in code. `sql/applied_20261204_overhaul_part1-4` replaced `question_name` and `advanced_config_json` with trivia multiple choice. They **never write `hint1` / `hint2` / `answer_reveal`** (grep count 0 in all four files). The client still shows those columns: `PuzzlePlayServiceImpl.java:200` and `chengyinhub-xcx/pages/play/index.js:5418,7919`.
3. The **chapter blocks** were not rewritten either. Chapters still say 「举起罗盘」 / 「拖滑块」 / 「排回顺序」 / 「拼出名字」 for games that no longer exist. Most routes promise on-site observation, but they now play as quiz questions you could answer at home.
4. The unapplied EN drafts (`draft_20261209_content_en_official_*.sql`) already translate the stale hints, so applying them would spread the bug into English. Fix the Chinese source first.
5. The **trivia is generic and repeats across routes**: 《阮玲玉》/《葬心》 in 蓝宝石 and 替身, 《繁花》 in 旧物罢工 and 冒牌货. Four stations play copyrighted commercial recordings in a paid product (licence unknown).
6. **Story contradictions** inside routes: 冒牌货 #6 overturns the chapter's key evidence. 陌生同学 #1 shouts the hidden real name 「程予」 five stations early. 毕业清仓 #7 reveals the culprit W03 = 林早 before you deduce it. 蓝宝石's finale hinges on a line the player never says.
7. **Factual errors in "real history" copy**: 震惊体 #1 credits the 茂根大楼 to an Austrian architect, while its own sources card says 阎子亨/陈炎仲. 洋楼怪谈 #3 says 《雷雨》 was written in Tianjin (it was written at 清华, Beijing). 密信 #2 swaps east and west for 河南中路/江西中路.
8. Writing quality is genuinely good: 密信, 夜巡, 震惊体 and 陌生同学 all have strong hooks and endings. Pacing is the other weakness: 7 routes have a chapter of more than 1,800 Chinese characters, and several make the player read about 1,100–1,300 characters before the first interaction.
9. **Weakest routes (all 20 now read): 末日寒冬, 冒牌货, 毕业清仓** (rewrites in §4, Appendix D3, B). 消失的她 is next (rewrites kept in Appendix A). Strongest: 密信, 夜巡, 七封信.
10. **Coverage complete (2nd run, 12-21 ~06:00 UTC):** the 10 routes the first run could not read are now fully read (Appendices D, E). The **carol route is reviewed too (Appendix F)**: it is on sale until 01-03, and its shared script, used by all 16 cities and recorded as narration, has crude asides (「意淫」「吗的」), duplicated passages, name errors (小芳 at Fezziwig's ball) and an unresolved Tiny Tim. Fix that first, because the season ends in 12 days.

**Fastest high-value fix (S–M, one SQL draft):** for each of the 76 stations in Appendix C, set `hint1` = `hintLadder[0]`, `hint2` = `hintLadder[1]` and `answer_reveal` = the correct option text from `advanced_config_json`. That fixes the visible "wrong answer" on every route in one migration. A follow-up should delete or rewrite the stale kit instructions in chapter blocks (M) and restore real kits per `draft_20261207_stopgames_content.sql` (L).

## 1. Method and coverage

| Scope | How |
|---|---|
| 夜巡 9913001, 密信 9913101, 消失的她 9913201, 洋楼怪谈 9913701, 蓝宝石 9913801 | Full read of every chapter block and station. Appendix A. |
| 震惊体 9913401, 铅字 9913501, 陌生同学 9914401, 冒牌货 9914501, 毕业清仓 9914801 | Full read. Appendix B. |
| All 20 routes | Automated check. For every `qa PICK` station, the correct option is compared with `answer_reveal` by bigram overlap. Zero overlap means a mismatch, and spot checks confirmed each one (Appendix C). The heuristic gave exactly the same 6 stations the full read found in the part-1 routes. Also counted: chapter length, game-kind mix, and repeated answers. |
| 失忆之夜 9913901, 抢稿 9914101, 末日寒冬 9915101, 替身 9914201, 乐队重聚 9914701 | Full read, 2nd run. Appendix D. |
| 迟到情书 9913301, 七封信 9913601, 爷爷的画 9914001, 旧物罢工 9914301, 一猫三主 9914601 | Full read, 2nd run. Appendix E. |
| Carol 圣诞颂歌 (9920001–9921601) | Full read, 2nd run: shared script parsed from `sql/xmas-script-20261212-applied/` and diffed across the 16 topics, plus per-city stops after the `xmas-routes-20261213-applied` rewrites. Appendix F. |

`sql/draft_20261207_stopgames_content.sql` and `draft_20261207_stop_copy_fixes.sql` are listed in `ops/xfer-20261207/RUNBOOK.md:28`, but they were never renamed `applied_`, so whether they are live is **unknown**. They touch 14 stations in 一猫三主, 迟到情书, 七封信, 爷爷的画 and 旧物罢工, and they *do* rewrite `answer_reveal` for those. If they are live, those stations are already fixed. Check with one read-only query before writing the fix SQL.
The `SKILL-DRAFT.md` and review checklist named in the brief (`docs/game-design-skill-draft/`) do not exist on master or r16-z25, so the criteria in the brief were used instead.

## 2. Per-route scores (hook / clarity / puzzles / ending, 1–5)

`PICK→reveal mismatch` = stations where the done card, hint and give-up text answer a different question (Appendix C).

| Route | Hook | Clarity | Puzzles | Ending | PICK→reveal mismatch | Game mix (adv) | Note |
|---|---|---|---|---|---|---|---|
| 9913001 夜巡 | 4 | 4 | 3 | 4 | 1/4 | 4 PICK + match/classify/compass/sort/photo/accusation | Strongest. Culprit fairly clued. |
| 9913101 密信 | 5 | 3 | 4 | 5 | 0/3 | compass/sort/match/classify + 3 PICK | Best prose. Real-world direction/name errors at #1–2. |
| 9913201 消失的她 | 3 | 2 | 2 | 3 | 2/4 | mixed | **Weak.** #1 and #8 broken; finale recap lists answers never given. |
| 9913401 震惊体 | 4 | 2 | 1 | 5 | 6/7 | 7 PICK + 3 photo | Great script; puzzles disconnected; factual error at #1. |
| 9913501 铅字 | 4 | 2 | 1 | 4 | 5/5 | 5 PICK + 2 photo | Final answer 金城银行保险库 leaked at #2 and #6. |
| 9913701 洋楼怪谈 | 4 | 2 | 2 | 4 | 1/2 | mixed | 《雷雨》 fact error; lines quote text never shown. |
| 9913801 蓝宝石 | 4 | 3 | 2 | 5 | 2/3 | mixed | Finale hinges on a line the player never says. |
| 9914401 陌生同学 | 4 | 2 | 1 | 5 | 5/5 | 5 PICK + 2 photo | Real name 程予 leaked at #1; intro contradicts chapters. |
| 9914501 冒牌货 | 3 | 2 | 1 | 4 | 5/5 | 5 PICK + 2 photo | **Weak.** Intro tells another story; #6 overturns evidence. |
| 9914801 毕业清仓 | 4 | 1 | 1 | 3 | 5/5 | 5 PICK + 2 photo | **Weakest.** Culprit revealed at #7; endings spoil 陌生同学. |
| 9913301 迟到情书 | 4 | 2 | 2 | 4 | 5/6 | 6 PICK + 3 photo | Deduction spine replaced by trivia (E). |
| 9913601 七封信 | 5 | 2 | 3 | 4 | 3/4 | 4 PICK + 2 photo | Best story; postcards differ between chapter and station (E). |
| 9913901 失忆之夜 | 4 | 2 | 2 | 4 | 4/7 | 7 PICK, compass, note, 2 photo | 曾国藩 fact error; compass direction reversed in chapter (D). |
| 9914001 爷爷的画 | 4 | 2 | 2 | 4 | 5/6 | 6 PICK + 3 photo | 戒欺 and 城隍山 fact errors; ending clues never played (E). |
| 9914101 抢稿 | 4 | 1 | 2 | 4 | 3/6 | 6 PICK, compass, 2 photo | Two mutually exclusive plots (D). |
| 9914201 替身 | 4 | 2 | 2 | 4 | 4/4 | 4 PICK, compass, 2 photo | Core question no longer asked; compass reversed (D). |
| 9914301 旧物罢工 | 4 | 2 | 2 | 5 | 4/4 | 4 PICK + 2 photo | Best endings; recap lists six actions never done (E). |
| 9914601 一猫三主 | 4 | 2 | 2 | 4 | 3/4 | 4 PICK + 2 photo | Wrong person moving away at #5/#8 (E). |
| 9914701 乐队重聚 | 4 | 2 | 2 | 4 | 6/6 | 6 PICK + 1 photo | 《黄土地》 fact error; 6 promised deductions gone (D). |
| 9915101 末日寒冬 | 3 | 1 | 2 | 2 | 7/10 | 10 PICK, 2 compass, note, 4 photo | **Weakest of 20.** Headcount, names, deadline and branch system contradict (D). |

(Scores for the 10 routes read in the 2nd run come from that full read.)

## 3. Findings

Severity: **P0** = player sees a wrong answer or contradiction, a factual error presented as real history, or is blocked. **P1** = serious confusion, a spoiler, a missing next step, a licensing risk. **P2** = polish. Each per-route item, with full file:line, player experience, fix text, effort and confidence, is in Appendix A or B. The cross-cutting items are here.

### P0

**P0-1 [LIVE] The hint, done-card answer and give-up answer belong to a different puzzle (76/100 PICK stations, all 20 routes)**
- Where: every node in Appendix C. Written by `sql/applied_20261204_overhaul_part1_podcast_mysteries_a.sql`, `_part2_podcast_film_music.sql`, `_part3_casual_stroll_couple.sql` and `_part4_comedy_culture_tour.sql`. Each `UPDATE cms_member_template` row sets `title, description, story_text, question_name, question_audio, advanced_config_json` and nothing else (`grep -c answer_reveal` = 0 in all four). The stale texts live only in production; the repo has them in `scripts/i18n/tm/content_zh.json` and the snapshot.
- Display path (re-verified in the 2nd run): the story-flow done card `chengyinhub-xcx/pages/play/utils/flow-walk.js:164` (`doneStopCard`, master :161) prints `node.reveal` (= `answerReveal`, via `index.js:1081`) as 「答案」 on **every** completed station, kit stations included, even when the new hint panel hides the legacy hints. `PuzzlePlayServiceImpl.revealText()` returns `template.getAnswerReveal()` first (`chengyinhub-system/.../PuzzlePlayServiceImpl.java:200`). `pages/play/index.js:5418` feeds `hint1/hint2/answerReveal` into the station sheet, and `:7919` shows `answerReveal` on give-up.
- Player experience: 迟到情书 #1 (9913321) asks for the street's nickname, and the done card says 「拨到 8 根（7–9 根容差内）即可核验通过」. 毕业清仓 #7 (9914827) asks which poem names 南薰楼, and the card says 「从字池点选拼出「林早」」, which also spoils the culprit. 末日寒冬 9915132 asks why 林岚 kept the BP-2 valve, and the card says 「投入 1 份燃料并完成 6 次摇动打火」.
- Why it matters: on a paid product, the core loop contradicts itself on three of every four quiz stations. Players read it as broken or sloppy, and some reveals also spoil later plot.
- Fix: one SQL draft (`sql/draft_2026122x_fix_stale_hints_reveal.sql`) that, per template id, sets `hint1 = hintLadder[0].payload`, `hint2 = hintLadder[1].payload` and `answer_reveal = correct option label`. Generate the values offline from the snapshot, guard on the current `advanced_config_json` MD5, and back up first. Fix the EN drafts the same way before they are applied. Add a unit test over the snapshot that asserts the reveal mentions the correct option.
- Effort: S–M. Confidence: high (code path read; 6/6 agreement with the manual read).

**P0-2 [LIVE] Chapter blocks instruct games that no longer exist**
- Where: chapter `blocks` of most routes. Examples: 震惊体 chapter c2b06 says 「凭步感与参照尺替他量一量……走了多远」 before a 煎饼果子 PICK question. 消失的她 chapter 9913213 c3b02 says to add dial numbers (13 + 5 = 18), but the game asks for 域多利监狱. 夜巡 #1's hints and reveal count generations (十六辈 × 三十年, slider), but the game asks for the founding date as a PICK question. Details: Appendix A §2 and Appendix B P0-1.
- Player experience: told to raise a compass or drag a slider, then shown a four-option quiz. The on-site observation the chapter set up is never used.
- Why it matters: this breaks the "the city is the puzzle" promise that distinguishes the product from a quiz app.
- Fix: stopgap (M): replace each kit instruction with one sentence that frames the PICK question (wording proposals in A and B). Proper fix (L): put back the kit the chapter describes using the existing engines (`sort / match / classify / hangman / compass / slider`), following `draft_20261207_stopgames_content.sql`. No theme-specific judging branches (AGENTS.md reuse rule).
- Effort: M / L. Confidence: high for the 10 fully read routes, medium for the other 10.

**P0-3 [LIVE] Story contradictions that break the deduction:** 冒牌货 #6 (9914526) storyText turns the 「愿望小票」 into an authorisation note, which overturns the chapter evidence (B P0-2). The fix text is in B. Effort S, confidence high.

**P0-4 [LIVE] False "real history" in a route whose theme is debunking:** 震惊体 #1 (9913421, overhaul_part4 line 35) credits the 茂根大楼 to an 「奥地利建筑师」, against the route's own sources card (B P0-3). Also P1: 洋楼怪谈 #3 《雷雨》「在天津写就」 (A), and 密信 #2 east and west swapped (A). Effort S, confidence high.

**P0-5 [LIVE] More false "real history" found in the 2nd run** (all S, high confidence; details in D and E):
- 失忆之夜 9913928 says 曾国藩 sat the exam at 江南贡院. He was from Hunan and sat it in Changsha (part2:26).
- 乐队重聚 9914726 says 「陈凯歌执导、张艺谋掌镜的《黄土地》和《红高粱》」, presented as 西影 films. 《黄土地》 was made by 广西厂, and 张艺谋 directed 《红高粱》 rather than shooting it (part2:154). The topic description repeats the error.
- 爷爷的画 9914024: the scored correct answer says 「戒欺」 was painted on the outer wall for customers. The route's own lore, and the real plaque, face the staff inside (part3:71).
- 爷爷的画 9914029: the fail reply and hint L1 say 吴山 is named after 城隍阁, which was built around 2000. The name comes from the 城隍庙 that honours 周新 (part3:81).

**P0-6 [LIVE] Carol (on sale until 01-03): crude or sexual asides in the shared paid narration script, used by all 16 cities.** Examples: ch1 `t123` 「意淫」, `t151` 「吗的」, `t125` 「（这个马利实在太丑了 ）」, ch2 「戴上绿色帽子」. Found in every `sql/xmas-script-20261212-applied/part-NNb1-*.sql` at L15/L19. This is the owner's own reading script, so confirm intent; but it is a brand and WeChat-review risk in a couples and family product. Rewrite in Appendix F4. Effort S text, M re-record. Confidence high.

### P1
- **Spoilers ahead of the reveal [LIVE]:**
  - 陌生同学 #1 names 「程予」, and #5 gives a second, conflicting reason for the missing name.
  - 毕业清仓 #7 storyText says 「W03 就是林早」, and #6's pass reply also spoils it.
  - 铅字 #2 and #6 give away the final 金城银行保险库.
  - 毕业清仓's three endings spoil 陌生同学's twist (cross-route).
  - Details: B P1-4 to P1-6. Effort S.
- **Topic intro contradicts the route [LIVE]:**
  - 冒牌货's intro (撤回超时 / 饭局) describes a different plot from the chapters (伞 / 朗读会 / 橙子).
  - 陌生同学's intro calls the stranger 「老同学 程予」, but the chapters say 余白 and that he was not a student.
  - The intro copy also lives client-side in `chengyinhub-xcx/pages/topic/utils/topic-story-copy.js`; check both.
  - Effort S.
- **Finale hinges on an unsaid line [LIVE]:** in 蓝宝石 the ending needs 「我已经走到这里了」, which the player never says. Fix: one-line change to #7's pass reply (A). Effort S.
- **Duplicate trivia across routes [LIVE]:** 《阮玲玉》 is the answer in 蓝宝石 9913827 and 替身 9914227. 《繁花》 is the answer in 旧物罢工 9914327 and 冒牌货 9914524. Someone who buys several routes meets the same question twice. Replace with route-specific, on-site questions. Effort M.
- **Copyrighted recordings in a paid product [LIVE]:**
  - Audio quiz stations: 失忆之夜 9913929 (《秦淮景》), 替身 9914225 (《天涯歌女》), 替身 9914227 (《葬心》) and 冒牌货 9914524 (《繁花》 theme).
  - Background tracks: 梅林茂's "Yumeji's Theme" and 黄莺莺 in the part-1 routes.
  - If there is no licence on file, swap in licensed or original music.
  - Effort M. Confidence medium (licence status unknown to the reviewer).
- **Unsignposted on-site dependence, or the reverse:**
  - Chapters say 「抬头看」 / 「数柱子」, but the PICK answers are pure trivia, so nothing actually needs the player to be on site, and nothing tells them they could play from home.
  - Conversely, 夜巡 #8's sort depends on a clue that appears only in the hints.
  - Fix: tag each station 「现场观察」 or 「知识题」 in its lead line.
  - Effort S.
- **Route direction errors:** 消失的她 毕打街→德己立街 likely doubles back, against the 「全程单向不折返」 promise. 消失的她 #6 puts trams on 皇后大道中. Medium confidence; verify on site.

- **2nd-run P1 highlights [LIVE]** (full list in D, E and F):
  - **Compass contradictions:** the chapter says one direction and the kit expects another. 失忆之夜 `t07` says 「东偏北」 but the kit wants 115° ±30; 替身 says 「283°」 but the kit wants 245° ±30. A player who follows the chapter fails unless they read the kit hint.
  - **Plot contradictions:** 一猫三主 #5/#8 have the wrong neighbour (陆眉 instead of 小苏) moving away. 旧物罢工 #2's clock complains about running slow, but the chapter's clock runs 17 min fast. 抢稿 tells two plots (1931 bookshop with nine pages vs 1933 newsroom with a swapped front page). 末日寒冬 says 38 people are the 内区 quota in the stations but the whole district in the chapters, uses 林岚 vs 周启明, and gives 05:40 vs 06:00.
  - **Endings may ignore the player's choice:** the final-branch options in 5 routes (part 3) carry no `ADD_TAG`, and 9914616 has an array-shaped `when`. Both are fixed by unapplied `draft_20261207_theme_fixes.sql`.
  - **Carol:** duplicated passages and name errors (小芳 replaces 万斯 at Fezziwig's ball; 小丁姆/小提姆); Tiny Tim's fate is never resolved in either ending; the final stop's reply says 「下一站」; no walking directions between stops; a Macau tip on the wrong routes; trees taken down before 01-03 are warned only at the stop; 9921601 is in the client list but in no applied SQL.

### P2
- **Walls of text:**
  - 7 routes have a chapter of more than 1,800 Chinese characters: 密信 2,558, 铅字 2,230, 替身 2,120, 陌生同学 1,909, 七封信 1,876, 乐队重聚 1,857, 爷爷的画 1,851.
  - Chapter 1 of 夜巡, 密信 and 蓝宝石 is about 1,100–1,300 characters before the first interaction.
  - Target 300–500 characters between interactions while walking. Move lore into a collapsible 「档案」 card.
  - Effort M.
- **Cross-route easter eggs that confuse:** a cat at 永嘉路 309 号 turns up in 陌生同学 and 冒牌货 and points into 一猫三主. 毕业清仓's endings contain a work-order number (B). Effort S.
- **Names and typos:** 铅字 「庆顺里」 may be 「顺庆里」 (medium). 冒牌货's compass bearing 「东南 148°」 may be reversed (check on a map). Other wording fixes are in A §P2 and B §P2.
- **Low game variety:** 10 of 20 routes are PICK + photo only, although the product advertises ~14 kit types. Covered by the P0-2 proper fix.

### IMPROVE (reference products)
- **Questo / Agent Hunt (city-exploration story games):** every puzzle *requires* reading something physically present (a plaque, a count, a bearing), and each answer is entered as free text or a number, not picked from four options. Copy: one observation question per station, answered with `qa TYPE` or the existing slider/compass kits. Keep PICK for at most one knowledge station per route.
- **Unlock / Exit-style escape-room apps (e.g. "Unlock!" companion app):** a three-step hint ladder where step 3 shows the *answer to this exact puzzle*, generated from the same data as the checker. Copy: derive hint and reveal fields from `advanced_config_json` at publish time (`TopicRoutePublicationCompiler`), so they can never drift from the game again. This removes the root cause of P0-1.
- **80 Days (inkle) / Sherlock-style podcasts:** short beats of 2–4 lines with a clear 「下一步：走到 X，找 Y」 line at the end of each beat. Copy: a mandatory one-line next-step footer on every station pass reply (already done well in 夜巡: 「穿过南门城洞，我们拐进赖府巷，核对第二份档案」). Lint it in the content tests.

## 4. The 3 weakest routes: worst passages and rewrites

With all 20 routes read, the three weakest are **末日寒冬 9915101**, **冒牌货 9914501** and **毕业清仓 9914801**. 消失的她, which the first run picked, comes 4th; its rewrites remain in Appendix A §3.

1. **末日寒冬 9915101:** two worst passages, verbatim, with full rewrites in **Appendix D3**: the ch3 `c3open` backpack and branch rules for a system that doesn't exist, and 9915132's 林岚 voicemail with the wrong headcount and name.
2. **冒牌货 9914501:** the worst passage is #6's storyText (overhaul_part4 line 97). Verbatim: 「你喘着气随手在便利贴上写的一句玩笑：「以后凡是陈谨约饭，我不好意思回的时候，准你替我回个好。」」 Rewrite:
   「顾舟发来一张照片：一张便利店小票，背面是你五年前的字——“十三圈之后：总有一天，我想把那个很糟糕的开头念给朋友听；也想在朋友离开一座城市的时候，能陪他好好走一段。”没有日期，没有写给谁，也没有一个字写着“替我答应”。可他一直把它夹在钱包里，当成了你的委托。」
   Set the PICK correct option to 「那张纸只是写给自己的愿望，他却把它当成了替你答应的许可」. The intro (topic-story-copy.js `9914501`, which currently says 「撤回早过了两分钟……冒牌货顾舟正顶着你的名号到处应局」) should match the chapters: 「一把不是你的伞、一场你没报名的朗读会、一兜你没买的橙子——有人顶着你的名字，替你把每一个“好”都答应了。你得在今晚之前找到他。」
3. **毕业清仓 9914801:** three full Chinese rewrites in Appendix B §3 (chapter 1's missing setup, the #7 storyText that names the culprit, and the endings with a cross-route spoiler and the work-order number).

## 5. Next steps (owner)
1. Run one read-only query to confirm that production `hint1` / `answer_reveal` for template 9913341 match the snapshot, and whether the 12-07 stopgames draft is live.
2. Approve the P0-1 migration draft (offline generator + guarded SQL + unit test). It is the biggest win for the least effort.
3. Carol, before 01-03: owner decides on the crude asides, then fix and re-record the shared script blocks (F2 #1–#5), and fix the 「下一站」 finish replies and the wrong Macau tip (S). Confirm with one read-only query whether 9921601 is listed.
4. Ship `draft_20261207_theme_fixes.sql` (ending routing) together with the P0-1 migration after the read-only precheck.


---

> Note: `dump/<id>_<name>.txt:N` citations in Appendices A and B point to per-route text exports generated from `docs/handoff/official-20-topics-snapshot.json` during this review. Search the snapshot for the quoted text to find the same passage.

# Appendix A: full review, 夜巡 / 密信 / 消失的她 / 洋楼怪谈 / 蓝宝石

# Content review, part 1: 夜巡 / 密信 / 消失的她 / 洋楼怪谈 / 蓝宝石

Reviewer stance: Chinese narrative/puzzle designer. Read only. Source is the production export dump (`docs/handoff/official-20-topics-snapshot.json`, which matches live master). SQL citations point to `sql/applied_20261204_overhaul_part1_podcast_mysteries_a.sql`, written as **part1:LINE**. That file writes one `cms_member_template` row per station on one line; the line map is at the end of this report.

## Root cause behind most P0s (read this first)

`applied_20261204_overhaul_part1` replaced each station's `question_name` and `advanced_config_json`, but it **did not touch `hint1` / `hint2` / `answer_reveal`** (part1:12 sets only `title, description, story_text, question_name, question_audio, advanced_config_json`). It also left the **chapter story blocks** alone, and those still introduce the old puzzle. Neither the chapter blocks nor the stale hint texts can be found anywhere in `sql/`. They exist only in the production export and in `scripts/i18n/tm/content_zh.json`.

The mini program shows these stale fields to players:
- 「看提示」 reads `node.hint1/hint2` (`chengyinhub-xcx/pages/play/index.js:5418`, `:7258`).
- Giving up or finishing shows `answerReveal` (`index.js:1081`, `:7919`).

So on 6 stations a player who asks for a hint, or gives up, gets clues and an "answer" for a different puzzle. The same stale text has already been translated into the unapplied EN drafts (`sql/draft_20261209_content_en_official_1.sql` contains "13 + 5 = 18" and "HANKOU"; `_2.sql` contains "73 km" and "72 m"). Those drafts will spread the bug unless they are fixed too.

Drafts check: `draft_20261207_stopgames_content.sql` and `draft_20261207_stop_copy_fixes.sql` change **no station in these 5 routes**. Only `draft_20261220_match_fail_reply_count_neutral.sql` touches two of them (templates 9913125 密信 station 5 and 9913843 蓝宝石 station 3), and only their match fail-replies. None of my findings overlap it.

---

## 1. Scores (1–5)

| Route | Hook | Clarity | Puzzles | Ending | Verdict |
|---|---|---|---|---|---|
| 9913001 夜巡 | 4 | 4 | 3 | 4 | The strongest route. The culprit is fairly clued (the 米酒 sweetness, "纸上有墙上无"). Station 1 carries a stale slider hint set, and the 梅姑 timeline sort depends on a clue that appears only in hints. |
| 9913101 密信 | 5 | 3 | 4 | 5 | The best writing in the set: the 灰鹭 reveal and the "他一个字也没说" payoff land. Real-world errors in stations 1–2 (wrong twin building, 江西/河南 east-west swapped) and answers printed in story text weaken it. |
| 9913201 消失的她 | 3 | 2 | 2 | 3 | **Weakest.** Two of ten stations (including the very first) have hints/answerReveal for a different puzzle. The finale recap lists obsolete answers. The 毕打街→德己立街 leg likely doubles back, against the "不折返" promise. |
| 9913701 洋楼怪谈 | 4 | 2 | 2 | 4 | The emotional twist (外公's memory loss; the winged lion "kept her company") is lovely. Station 6 is stale (海河 slider), several chapter lines refer to text the player never saw, and station 3 claims 《雷雨》 was written in Tianjin. |
| 9913801 蓝宝石 | 4 | 3 | 2 | 5 | The 秦墨-as-hired-chaser reveal is fair and moving. Stations 4 and 7 carry stale hints/reveals. The "那句话" thread that the finale hinges on is never actually triggered by the player. |

---

## 2. Findings (25)

### P0: player gets wrong hints or a wrong "answer"

**F1 · P0 · 夜巡 station 1 hints and reveal describe a slider; the game is multiple choice**
- Where: 第一令 · 南门外 (node 9913021, tpl 9913041), part1:12. Chapter 9913011 block `t01`.
- What the player sees: the question is a PICK ("明洪武二十七年…防倭"), but 看提示 says 「一辈按三十年算，数清证据卡里老辈说送走了几辈人……（上下差六十年内都算对）」. Giving up shows 「参考答案约 480 年（十六辈 × 三十年；滑块落在 420–540 年之间即可通过）」. The chapter lead-in also says 「对照老辈口述的代际尺度，把城墙守海的年岁拨回原位」.
- Why it matters: this is the first station. The player cannot map "480 年" onto four dated options, which reads as broken from minute one.
- Fix:
  - hint1 → 「抄本说“乾隆年间、为收税而筑”。可大鹏所城全称“守御千户所城”——“卫所”是哪个朝代的海防制度？」
  - hint2 → 「明太祖洪武年间沿海设卫所防倭；选那个“明初、防倭”的选项。」
  - answerReveal → 「明洪武二十七年（1394 年），为防倭、拱卫海防而筑。」
  - Chapter `t01` → 「你站定在南门青砖城楼外。翻开第一令，册里夹着一页墨迹簇新的守城旧录，竟说这座城“乾隆年间为收税而筑”——先把它真正的年代与用途找回来。」
- Effort S · Confidence high.

**F2 · P0 · 消失的她 station 1 hints and reveal answer 「天星」; the game asks for a film title**
- Where: 第 1 站 · 港片旋律暗号 (node 9913231, tpl 9913221), part1:65. Chapter 9913211 block `c1b02`.
- What the player sees: the question is an audio quiz with options 《花样年华》/《重庆森林》…. 看提示 says 「抬头看闸口招牌和渡轮船身上的中文名号，开头两个字就是」, and the reveal says 「答案是「天星」」. The chapter intro sets up 「第一张船期暗签就在眼前——别让奥津先把我们脚下这座码头从城里抹掉」, which is a different puzzle.
- Why it matters: opening station of a paid route, and the hints contradict the options.
- Fix: rewritten text is in §3, passages 1–2. Effort S · Confidence high.

**F3 · P0 · 消失的她 station 8: chapter and hints describe a rotated-dial sum (=18); the game asks "域多利 what?"**
- Where: 第 8 站 · 大馆入口 (node 9913238, tpl 9913228), part1:79. Chapter 9913213 blocks `c3b02` and `c3b04`.
- What the player sees:
  - Chapter `c3b02`: 「术盘内盘也被转倒了整整半圈！……把北、东两数相加！」
  - hint1/hint2: 「北红箭头指向 13，东红箭头指向 5，两数相加 13 + 5 = 18」. Reveal: 「答案是 18」.
  - The actual question: 「前中区警署、中央裁判司署以及哪一座以“域多利”命名的…」 → 域多利监狱.
  - Then `c3b04` recaps the answers as 「天星、十点、宝灵海旁中、天平、铜狮、1946、D'AGUILAR、十八」. Two of those ("天星", "十八") are answers the player never gave.
- Why it matters: this is the climax approach. The player is told to add numbers that don't exist on screen.
- Fix: rewritten text is in §3, passages 3–4. Effort S · Confidence high.

**F4 · P0 · 洋楼怪谈 station 6 hints and reveal describe a 海河-length slider; the game asks which concession**
- Where: 第 6 站 · 海河北岸步道 (node 9913726, tpl 9913746), part1:99. Chapter 9913713 block `c3b02`.
- What the player sees:
  - Chapter: 「对照档案卡上的路程参照，先估算这条天津母亲河干流的全长」.
  - hint2: 「京津城际铁路全长约 120 公里，海河干流比它的一半再长十几公里」. Reveal: 「海河干流全长约 73 公里（滑块拨在 55 至 91 公里区间内皆可通过）」.
  - The actual question is a PICK: 「1902 年后…是哪一国租界？」 → 意大利租界.
- Why it matters: the hints are useless and the "answer" is a number the game doesn't accept. The real question is also nearly a giveaway, since the district is called 意风区.
- Fix:
  - hint1 → 「这片街区今天叫“意风区”，一路走过的但丁像、马可波罗广场都来自同一个国家。」
  - hint2 → 「九国租界里，只有这一国把租界开在海河东岸今河北区这一片。」
  - answerReveal → 「答案是意大利租界（1902 年开辟）。」
  - Chapter `c3b02`, last sentence → 「我停在北岸步道栏杆旁望向宽阔的河面，先替外公把这片街区的来历核准——是哪一国在这里修起了圆池和飞狮柱？」
  - Better still: make it on-site, e.g. "飞狮柱基/铭牌上写的城市名".
- Effort S · Confidence high.

**F5 · P0 · 蓝宝石 station 4 hints and reveal describe a bridge-length slider; the game is a 谐音 PICK**
- Where: 第四页 · 远眺乍浦路桥 (node 9913824, tpl 9913844), part1:113.
- What the player sees: hint1 says 「先量脚下：外白渡桥全长一百多米……」. hint2 says 「约两个半篮球场（一个篮球场长 28 米）」. Reveal: 「全长约 72 米（50 到 94 米内皆通过）」. The game asks what 「岸桥下的钟」 really means → 「看桥下的孔」.
- Fix:
  - hint1 → 「把“岸”和“钟”各换一个同韵的字，变成看桥时会说的一句话。」
  - hint2 → 「“岸”换“看”，“钟”换“孔”——数数上游那座桥底下有几个桥洞。」
  - answerReveal → 「“看桥下的孔”：乍浦路桥是三孔钢筋混凝土桥。」
- Effort S · Confidence high.

**F6 · P0 · 蓝宝石 station 7 hints and reveal answer 「光陆大楼」; the game is an audio quiz for 《阮玲玉》**
- Where: 第七页 · 光陆大楼转角 (node 9913827, tpl 9913847), part1:119.
- What the player sees: hint1 says 「抬头看…弧形转角大楼的外墙中部」. hint2 says 「Capitol 的音译…」. Reveal: 「答案是“光陆大楼”」. The options are film titles.
- Fix:
  - hint1 → 「这部 1991 年的传记片由关锦鹏执导，张曼玉凭它拿下柏林影后。」
  - hint2 → 「片名就是那位联华默片女星的名字，三个字。」
  - answerReveal → 「答案是《阮玲玉》，主题曲《葬心》。」
- Effort S · Confidence high.

### P1: serious confusion, factual errors, unguessable clues

**F7 · P1 · 密信 station 1 names the wrong twin building, and the 信封 first line contradicts the opening**
- Where: 第 1 站 · 镜像双楼 (node 9913131), part1:40.
- What's wrong:
  - storyText says 「东侧隔街矗立的两栋经典弧角大楼——建设大楼与都城饭店」. The route's own lore card (chapter block `s01-lore`) correctly names the mirrored pair as 「汉弥登大楼和都城饭店」. 建设大楼 is a different corner building. A player standing at the corner, lore open, sees the contradiction.
  - The same storyText says 「双层信封第一行只写了四个字：“弃江走巷。”」, but the opening block `c1-o5` says 外层第一行 is 「别走江边，他们在江边等你。走第二排的街。」
- Fix:
  - Building → 「看看东侧隔着福州路南北相望的两栋弧角大楼——汉弥登大楼（今福州大楼）与都城饭店，像一对互为镜像的守门人。」
  - Envelope line → 「抄写员信封外层第一行写着：“别走江边，走第二排的街。”」
- Effort S · Confidence high on the internal contradiction, med on the real-world corner names.

**F8 · P1 · 密信 station 2 swaps east and west, and the hint corner contradicts the address**
- Where: 第 2 站 · 工部局街区 (node 9913132), part1:42.
- What's wrong:
  - storyText: 「东侧河南中路、西侧江西中路、南侧福州路」. 河南中路 is the **west** side of the 工部局 block and 江西中路 the **east** side (Shanghai's north-south roads run 四川–江西–河南–山东 from the Bund westward).
  - hintLadder level 1 says 「站在江西中路老市府大楼西北转角」, but the station address is 「老市府大楼东北角」. The 江西中路 corner is the NE corner.
  - answerReveal 「答案是 HANKOU（汉口路）」 is left over from an old pinyin-input version; the option is 「汉口路」.
- Fix:
  - storyText → 「西侧河南中路、东侧江西中路、南侧福州路」
  - Ladder level 1 → 「东北转角」
  - answerReveal → 「答案是汉口路（旧称三马路）。」
  - Also fix the EN draft (`draft_20261209_content_en_official_1.sql`, HANKOU).
- Effort S · Confidence high.

**F9 · P1 · 洋楼怪谈 station 3 claims 《雷雨》 was written in Tianjin, and its explanation contradicts the chapter's**
- Where: 第 3 站 · 民主道红砖旧居 (node 9913723), part1:93. Chapter 9913711 blocks `c1b07` and `c1b12`.
- What's wrong:
  - storyText: 「背起他在天津写就的代表作《雷雨》的台词」. 《雷雨》 was finished in 1933 while 曹禺 was at 清华 in Beijing. The route's own lore card is careful: 「《雷雨》的种子，也是在天津埋下的」.
  - The storyText's explanation of the "thunder" (fans reciting lines) also contradicts the chapter's: a sound engineer recorded thunder, and 外公 asked 「那天在排什么戏」, i.e. stage thunder from a 《雷雨》 rehearsal; cap-end: 「晴天的雷是一出戏」.
- Fix: replace the storyText's second paragraph with 「外公手记第三页夹着剧场老音效师的证词：大晴天在民主道录到一声闷雷。外公没问雷，只问那天排什么戏——答案就在门外铭牌上：这栋楼的旧主人，写过一出名叫《雷雨》的戏。舞台上的雷，是用铁皮抖出来的。」
- Effort S · Confidence high.

**F10 · P1 · 洋楼怪谈 chapter lines refer to text the player never saw**
- Where: chapter 9913711 block `c1b11`, chapter 9913713 block `c3b04`, chapter 9913712 block `c2b04`.
- What's wrong:
  - `c1b11` opens with 「“箭头记的未必是它的脚步……”林澄把这句念了两遍」, but no station or block ever shows this sentence. Station 3's mirror note decodes to 「他的名字在门外的铭牌上」.
  - `c3b04`: 「她又把外公那行歪字念了一遍…“他怎么会觉得我不记得他。”」 — that slanted page is only revealed later, in `c3b07`.
  - The big twist in `c2b04` (「箭头不是它的路，是外公的路」) isn't earned by any puzzle.
- Fix:
  - Make station 3's mirror note carry both lines: 「他的名字在门外的铭牌上。箭头记的未必是它的脚步。」 Update answerReveal to match.
  - In `c3b04`, change 「那行歪字」 to 「第七页上那行发抖的字」, which the player did see in the DESC and `c1b01`.
- Effort S–M · Confidence high.

**F11 · P1 · 消失的她 毕打街→德己立街 leg likely doubles back; trams placed on the wrong street**
- Where: chapter 9913212 blocks `c2b06`, `c2b08`, `c2b10`. Station 6 storyText (node 9913236), part1:75. Topic DESC.
- What's wrong:
  - Along 皇后大道中, D'Aguilar St lies **east** of Pedder St, between Pedder and HSBC. So 「往前百余米便是德己立街口」 after 毕打街 sends the player back east.
  - `c2b10` then says 「顺着半山扶梯或砵典乍街石阶上去」; both start further west of Pedder. Net effect: two reversals, against the DESC promise 「全程单向不折返」.
  - Station 6 storyText puts 「川流不息的叮叮车」 at 毕打街/皇后大道中, but trams run on 德辅道中, not 皇后大道中.
- Fix:
  - `c2b08` → 「从毕打街口沿皇后大道中折回东行一个路口，就是德己立街口……」
  - `c2b10` → 「沿德己立街上坡，穿过兰桂坊接云咸街，左转荷李活道西行几分钟，就是大馆。」 Drop the escalator / 10:00 advice, or keep it only as an alternative.
  - DESC → 「全程约 2.1 公里，毕打街一段需短暂折返」.
  - Station 6 storyText → 「眼前是毕打行与中环站 D1 出口的人潮」.
  - Verify on site.
- Effort M · Confidence med.

**F12 · P1 · 蓝宝石: the finale hinges on "那句话", which the player never says**
- Where: chapter 9913812 `cap-end`; chapter 9913813 block `f11`; station 7 pass reply (node 9913827), part1:119.
- What's wrong:
  - `f11` reveals the father told 秦墨 to chase 「催到他说‘我已经走到这里了’，就别再出声」.
  - ch2 `cap-end` claims 「光陆大楼的弧形转角前，你已经替他把那句话说了出去」 and asks why 秦墨 went silent 「在你说出那句话之后」.
  - But the player's only line at station 7 is the pass reply 「这次，你在我后面。」 So the payoff points at a beat that doesn't exist. Players will also confuse "那句话" with the forgotten phone sentence in `o03`.
- Fix: station 7 pass reply → 「《阮玲玉》解码成功！你给秦墨回了一句：“我已经走到这里了。这次，你在我后面。”对话框跳出一串一闪而灭的“对方正在输入”，随后彻底安静。」
- Effort S · Confidence high.

**F13 · P1 · Two commercial recordings are hosted on own OSS for a paid product (licensing risk)**
- Where:
  - 消失的她 station 1 `audioUrl …/hongkong-yumeji-9913241.mp3`: 梅林茂 "Yumeji's Theme" (part1:65).
  - 蓝宝石 station 7 `…/shanghai-zangxin-9913847.mp3`: 黄莺莺《葬心》 (part1:119).
- Why it matters: both are copyrighted soundtrack/song recordings used in a paid experience. Unless they are licensed, this is a takedown and complaint risk on WeChat.
- Fix: confirm licences. Otherwise swap in an on-site observation puzzle, or use a short self-made/licensed cue and describe the film in text.
- Effort M · Confidence med (licence status unknown to me).

**F14 · P1 · 夜巡 station 8: the key ordering clue appears only in hints, and its logic doesn't hold**
- Where: 第八令 · 西北村巷 (node 9913028), part1:26.
- What's wrong: the sort needs 将军第落成 placed before 父亲接第四路. The only support is hintLadder level 1, 「你小时候骑在赖府石狮上看父亲接哨」, which never appears in story text. Even then, riding the lion while watching your father go on duty doesn't prove he took the post after 1844.
- Fix: add one line to the 家书 in storyText: 「你爹是在振威将军第落成那年后才接的第四路——那年你还没出生，他总说，是赖将军的石狮子看着他第一夜上哨。」 Hint1 can then point to it.
- Effort S · Confidence high.

### P2: polish, consistency, pacing

**F15 · P2 · 夜巡 small inconsistencies and a typo**
- Where: part1:24, 26; chapters 9913016 `e3b01` and 9913012 `cap-end`.
- What's wrong:
  - Ending `e3b01`: 「替阿廉巡完第四路——你爹守过的那一路」. CDESC and the branch `end_home` both say 「替父亲守…第四路」.
  - Station 8 pass reply says 「她涂墨只是不忍你触景伤情」; ch2 cap-end says 「是不忍把你爹的名字划透」.
  - Station 7 storyText 「拜一柱香」 should be 「拜一炷香」.
- Fix:
  - `e3b01` → 「替你爹巡完第四路」
  - Station 8 pass → 「她涂墨，是不忍把你爹的名字划透。」
  - 「一柱香」 → 「一炷香」
- Effort S · Confidence high.

**F16 · P2 · 密信 story text gives away the on-site answers, and invented tradecraft is presented as history**
- Where: part1:52 (station 7), part1:44 (station 3), part1:46 (station 4).
- What's wrong:
  - Station 7 storyText: 「沿着最外层石框数一圈，每扇窗刚好是 8 条直边，两扇加起来正是“16”」. Station 3: 「两条红砖弧线明明在顶端利落地收成一个尖」. Both kill the "go look" moment the chapter blocks set up.
  - Station 4: 「当年地下交通员碰头，常不说全称，只报“从四到一”的步数」 is invented history stated as fact.
- Fix:
  - Station 7 → 「沿最外层石框数一圈直边——两扇加起来，就是密页的页码。」
  - Station 3 → 「隔着院墙抬头，看清窗顶那条线：是半圆，还是收成一个尖？」
  - Station 4 → 「抄写员爱拿马路序数当密码——他说，路名人人看得见，顺序只有走过的人知道。」
- Effort S · Confidence high.

**F17 · P2 · 密信 station 6 gives the RAS building three different years**
- Where: part1:50.
- What's wrong: storyText says 「1933 年落成」 and option fb says 「1933 年改建」, while lore `s06-lore` says 「1932 年建成」 and `s05-lore` says 「1932 年迁入此街新楼」.
- Fix: pick one, e.g. 「1933 年落成」, and align both lore cards.
- Effort S · Confidence high on the inconsistency.

**F18 · P2 · 密信 station 5 storyText has the wrong walking geometry**
- Where: part1:48.
- What's wrong: 「沿着四川中路往北来到北京东路与虎丘路口」. 虎丘路 does not meet 四川中路; the chapter (`s05-text`) correctly says walk east one block on 北京东路. Also 「石库门」 is not the fabric of this 外滩源 block.
- Fix: 「跨过南京东路、经过滇池路口，在四川中路北京东路口右转东行一个路口，来到虎丘路口。洋行砖墙重新合拢过来。」
- Effort S · Confidence med-high.

**F19 · P2 · 消失的她 timeline and clock-tower wording**
- Where: part1:65, 67; chapter 9913211 block `c1b01`.
- What's wrong:
  - `c1b01` has 戴宁 say 「现在九点五十二」 and 阿岚 already missing. Station 1 storyText opens 「上午十点零七分…阿岚失约了」 and says the voice memo was set 「在十点整」.
  - Station 2 calls the tower 「2006 年随新码头重建的复刻」. The project's own lore says it imitates the Edwardian-era pier style, not that it replicates the demolished 1957 tower.
- Fix:
  - `c1b01` → 「现在十点零七分」
  - Station 2 → 「并不是老天星码头那座钟楼，而是 2006 年随新码头新建、仿爱德华时代样式的钟楼」
- Effort S · Confidence high.

**F20 · P2 · 消失的她 small fact and logic slips**
- Where: part1:81 (station 9), part1:77 / 79 (stations 7 and 8).
- What's wrong:
  - Station 9 wrong-option fb: 「归去无名」 → 「行列数反了」. Reading column-first gives 「名原归物」, not 「归去无名」, so the fb is wrong.
  - Station 7 says 大馆 = 1864, later than 德己立街 (1840s). The next station says 域多利监狱 「始建于 1841 年」 and is part of 大馆, so an attentive player sees a contradiction.
- Fix:
  - Station 9 fb → 「这不是坐标读出来的字，回到第 2 行第 3 列重新数。」
  - Station 7 item → 「大馆现存最老的建筑：警署营房（1864）」
- Effort S · Confidence high.

**F21 · P2 · 洋楼怪谈 station 4 gives away the sort and misattributes a quote**
- Where: part1:95.
- What's wrong:
  - The chapter (`c2b02`) says the years are 「全被外公用红笔涂掉了，只在边上记下它们彼此隔了几年」, yet storyText prints 1914 / 1924 / 2004. The sort becomes reading, not reasoning.
  - The pass reply attributes 「十年饮冰，难凉热血」 to 梁任公. It is a modern internet phrase, not his. It is also glossed as "冷静", the opposite of its meaning.
- Fix:
  - storyText → 「……只留了彼此间隔：起造旧宅后第九年，广场立柱；再隔一年，旁边起书斋；八十年后，桥墩铸龙。旧宅起造于民国三年。」 That makes the player compute.
  - Pass reply → 「他想起梁任公取“饮冰”二字的出处：朝受命而夕饮冰——心里再急，也要先把事情看清。」
- Effort S · Confidence high on giveaway, med-high on quote.

**F22 · P2 · 洋楼怪谈 cipher spoiled in the next line; "七个怪影" count muddled**
- Where: part1:91 (station 2), part1:97 (station 5); chapter 9913713 `cap-end`.
- What's wrong:
  - The chapter poses 「Tx Dx MxNGZx?」, then station 2 storyText immediately prints 「TA DE MINGZI?（他的名字？）」.
  - The title promises 7 怪影, the DESC lists 5, and the station 5 pass says 「五桩洋楼怪谈已经被你拆了四个」. The ending counts 「海河长水」 as a 怪影, but it is just 周伯's correction.
- Fix:
  - Station 2 → 「外公在纸页底下用暗号记了一句问话。」 Drop the decoded line.
  - Pick one count and say it the same way everywhere (station 5 pass → 「七个怪影已落了五个」).
- Effort S · Confidence high.

**F23 · P2 · 蓝宝石 continuity nits**
- Where: part1:127 (branch `ask`), part1:115 (station 5), part1:111 (station 3); chapter 9913813 `cap-end`.
- What's wrong:
  - 秦墨 says 「那是老陆临走前花钱请我演的局」, but `f11` says the arrangement was made 「卖海图那天」, which suggests 秦墨 bought something rather than being paid.
  - In the 'donate' path the child does sell to 秦墨, yet `f12` has him say 「我没输，是让着你」 (the rule was 「孩子不卖，你就认输」).
  - Station 5 hint2 points to 「第二页…你几岁第一次走上外白渡桥」, but no age is given there.
  - ch3 cap-end says 「一场叫“划船”的生日」, but station 5 never mentions a birthday.
  - In 1984 the hotel had been 浦江饭店 for 25 years, so the father's own letter calling it 礼查饭店 is odd.
- Fix:
  - Branch → 「是老陆卖我海图那天托我演的局」
  - Station 5 hint2 → 「每段记忆都标了你的岁数，按岁数排，托付沈舟放最后。」
  - cap-end → 「一场叫“划船”的午后」
  - Letter → 「在浦江饭店（老礼查）彻夜未眠」
- Effort S · Confidence high.

**F24 · P2 · 蓝宝石 station 4 "谐音" is weak in Mandarin**
- Where: part1:113.
- What's wrong: 岸/看 and 钟/孔 are rhyme swaps, not homophones. The storyText's 「念快了明明就是“看桥下的孔”」 will make players feel cheated. The chapter itself calls it 「故意写歪一句押韵」.
- Fix: storyText → 「父亲最爱玩“换韵脚”：每个错字都换成同韵的另一个字。“岸”换“看”，“钟”换哪个字？望向乍浦路桥，答案就在水面上。」 Alternatively use true homophones, e.g. 「看桥下的空」→孔.
- Effort S · Confidence high.

**F25 · P2 · Pacing: walls of text before the first interaction, and chapter blocks duplicating station text**
- Where: chapter 1 of 夜巡 (about 1,250 chars before the first station), 密信 (about 1,290), 蓝宝石 (about 1,140), plus each station's storyText (about 250–350 more).
- What's wrong: someone standing outdoors on a phone reads about 1,500 chars before tapping anything. Voice audio mitigates this but doesn't cover silent readers. Each station is also introduced twice: once by the chapter `t0x` block and once by node storyText. That duplication is exactly where F1–F6 contradictions come from.
- Fix:
  - Cap the pre-station-1 prose at about 600 chars by moving backstory into later stations: 夜巡 `o05`/`o06`, 密信 `c1-o3`/`c1-o7`, 蓝宝石 `o03`/`o08`.
  - Make chapter `t0x` blocks only "where to walk + one line of mood", and let node storyText carry the puzzle setup.
- Effort M · Confidence high.

---

## 3. Weakest route, 9913201 消失的她: worst passages and full rewrites

### Passage 1: chapter 9913211 `c1b02` (sets up a puzzle that no longer exists)
> “第一张船期暗签就在眼前——别让奥津先把我们脚下这座码头从城里抹掉。”

**Rewrite (whole block):**
> 钟楼下人来人往。柴油和海水的气息混在维港的风里，一艘绿白渡轮缓缓靠岸，引擎声低闷地响。一只麻雀落在你鞋尖前，像一滴还没干的墨。
> 手机亮起，是阿岚预先设好的定时消息。她本来打算站在你旁边，看着你把这一路的签逐张拆完。
> “师父，今天不许你一路走一路讲古。我出题，你答。答不出来，回头请我吃两只热菠萝包。”
> “第一题不用看路，用耳朵。我来工坊那年，你带我看的第一部港片，你说那段配乐像有人在楼梯口一直等。点开录音，把片名告诉我——答对了，我才把第一张船期暗签给你。”

### Passage 2: station 1 hint and reveal fields (node 9913231, part1:65)
> hint1: 暗签说一个字在夜空发亮、一个字落进海里。抬头看闸口招牌和渡轮船身上的中文名号，开头两个字就是。
> answerReveal: 答案是「天星」。

**Rewrite:**
- hint1 → 「这是王家卫 2000 年的电影，梁朝伟演周慕云，张曼玉演苏丽珍。」
- hint2 → 「片名四个字，讲 1960 年代香港一对邻居在窄梯和面摊间反复擦肩；第一个字是“花”。」
- answerReveal → 「答案是《花样年华》。暗签展开，上面写着两个字：天星。」

### Passage 3: chapter 9913213 `c3b02` and station 8 hints (node 9913238, part1:79)
> 阿岚倒着发来的字迹在屏幕里发抖：“奥津把大馆里的回声翻过来了，术盘内盘也被转倒了整整半圈！外框北、东红箭头不动，只在心里把内盘转正 180 度，把北、东两数相加！”
> hint2: 校正后北红箭头指向 13，东红箭头指向 5，两数相加 13 + 5 = 18。 answerReveal: 答案是 18（13 + 5）。

**Rewrite `c3b02`:**
> 麻雀落在广场砖缝上，歪头朝相反方向跳了两步。阿岚的语音是倒着放的，你倒回去听了三遍，杂音里只剩一个词：“域多利……”
> 戴宁替你把话接完：“大馆不是一栋楼。警署抓人，裁判司署审案，还有第三处——关人的地方。她就困在那一处的回声里。先叫准它的名字。”

**Rewrite station 8 fields:**
- hint1 → 「大馆三处法定古迹各管一段：抓人、审案，还有一段管什么？」
- hint2 → 「第三处始建于 1841 年，是香港最早的一座监狱。」
- answerReveal → 「答案是「域多利监狱」。」

### Passage 4: chapter 9913213 `c3b04` recap (lists answers the player never gave)
> 你把账本在掌心摊开：天星、十点、宝灵海旁中、天平、铜狮、1946、D'AGUILAR、十八，一路读准的字墨色深沉。

**Rewrite:**
> 广场上的风骤然一滞。你把账本在掌心摊开：花样年华、十点、宝灵海旁中、天平、铜狮、1946、D'AGUILAR、域多利——一路读准的字墨色深沉。只剩奥津亲手藏起的失名母本横在最后。
> 阿岚的声音清晰而笃定：“戴宁说过，奥津的规矩他自己也得守！别顺着熟语去蒙——这张四行四列的母本，先找行、再找列，把四组坐标一格一格查清，一字不差地念出来。师父，你的名字也在这一页上！”

(Also apply the F11 route fix to `c2b08` and `c2b10`, and the F19 time fix to `c1b01`.)

---

## Appendix: template row line map in part1
夜巡 9913041–9913051 → lines 12,14,16,18,20,22,24,26,28,30 · 密信 9913121–9913129 → 40–56 (even lines) · 消失的她 9913221–9913230 → 65–83 (odd lines) · 洋楼怪谈 9913741–9913747 → 89–101 (odd) · 蓝宝石 9913841–9913851 → 107–127 (odd). Chapter names/descriptions are on part1:5–10, 32–38, 58–63, 85–87, 103–105. Chapter story blocks and node hint1/hint2/answer_reveal are not in any `sql/` file (they exist only in the export and in `scripts/i18n/tm/content_zh.json`).


---

# Appendix B: full review, 震惊体 / 铅字 / 陌生同学 / 冒牌货 / 毕业清仓

# 内容评审 · part4（震惊体 / 铅字 / 陌生同学 / 冒牌货 / 毕业清仓）

范围：只读评审。数据来源是 `docs/handoff/official-20-topics-snapshot.json`（最后一次改动在 12-14 的 815bda9d），以及按路线导出的文本（下文写作 `dump/<id>_<名>.txt:行号`，目录 `dump/`）。
站点行（questionName / storyText / adv / outcomeRules）写入自 `sql/applied_20261204_overhaul_part4_comedy_culture_tour.sql`，下文简称 **P4.sql:行号**。
**章节 blocks 和站点 hint1/hint2/answerReveal 的现行文本在仓库里找不到对应 SQL**，在 P4.sql、jubensha、intros 三个文件里都 grep 不到（如“两百来米”“0130030”“把滑块拨到 370”）。目前只在 snapshot 和 `scripts/i18n/tm/*.json` 里出现，推测是后来走后台写进生产的。所以这部分只能引用 dump 行号。
两份草稿 `draft_20261207_stopgames_content.sql` 和 `draft_20261207_stop_copy_fixes.sql` **都没碰这 5 条路线的任何节点**，涉及的是一猫三主、迟到情书、七封信、爷爷的画、旧物罢工。

---

## 1. 路线评分

| 路线 | 开场钩子 | 清晰度 | 谜题 | 结局 | 一句话结论 |
|---|---|---|---|---|---|
| 9913401 震惊体 | 4 | 2 | 1 | 5 | 章节剧本是这批里最好的：标题党笑点最后落到“老周去年冬天走了”，催泪很成功。但 11 站里有 9 站，玩家看到的题目和章节、提示说的不是一回事，站内文案还写错了茂根大楼的设计者。 |
| 9913501 铅字 | 4 | 2 | 1 | 4 | 史料扎实、情感克制。但老周到底是守摊还是全程陪走，章节和站点各写一套；“小锁”这个谜底在第 2 站和第 6 站就提前公布了；8 站里有 6 站题目和提示错位。 |
| 9914401 陌生同学 | 4 | 2 | 1 | 5 | 结构最完整，“你回头那一刻被拍下”的反转很漂亮。可主题简介和站点 storyText 把真名“程予”和“他是同学”提前说破，而且跟章节设定（余白、非学生、学号规则）互相打架。 |
| 9914501 冒牌货 | 3 | 2 | 1 | 4 | 后半段“陈谨早就识破”写得好。但主题简介讲的是另一个故事（撤回超时、饭局），第 6 站 storyText 直接推翻了章节核心证据（愿望小票变成“授权便利贴”），全程还在用《繁花》原声。 |
| 9914801 毕业清仓 | 4 | 1 | 1 | 3 | 人设和群聊笑点都好，但第一章关键情节缺失（杯子的来历、私密相册），只能靠证据图片硬撑；第 7 站一开口就公布了 W03 是谁；三个结局都夹着别的路线的剧透和工单编号。**本批最弱。** |

---

## 2. 问题清单

### P0-1【五条路线通病】33/43 个站：题目和提示、答案、章节指引说的是两种玩法
- **位置**（站点 hint/answerReveal 与 adv 对不上；章节文本见 dump）：
  - 震惊体 9 站：9913421（分类 vs PICK 路名题，P4.sql:35）、9913422（罗盘 vs 拍照，:37）、9913423（填四字 vs PICK，:39）、9913424（藏字和连线 vs PICK「五大道几条道」，:41）、9913426（滑块量距离 vs PICK 煎饼，:45）、9913427（剪报排序 vs PICK 万国建筑，:47）、9913428（数 0 vs PICK 矮墙，:49）、9913429（选字母 MIN vs PICK「倍儿耐人儿」，:51）、9913430（写眉批 vs 拍照，:53）。
  - 铅字 6 站：9913521（排序 vs PICK 华英初阶，:63）、9913523（连线 vs PICK 福州路，:67）、9913524（罗盘 vs PICK 开天窗，:69）、9913525（剪报分类 vs 拍照）、9913526（滑块 46 万 vs PICK 金城银行，:73）、9913527（拣字“为国难而牺牲” vs PICK 反字，:75）。
  - 陌生同学 6 站：9914421 / 22 / 23 / 25 / 26 / 27（排序、连线、滑块 700 米、分类、逐字拼名、留言墙，对应 PICK、PICK、PICK、PICK、PICK、拍照；P4.sql:12–22）。
  - 冒牌货 6 站：9914521 / 23 / 24 / 25 / 26 / 27（罗盘、连线、校时排序、滑块 13 圈、判断、写纸条，对应 PICK 扎台型、PICK 延武胶、音频《繁花》、PICK 新闸、PICK 搭台子、拍照；P4.sql:87–99）。
  - 毕业清仓 6 站：9914822 / 23 / 24 / 25 / 26 / 27（照片排序、罗盘换物、连线、分类、滑块 7 亭、拼名“林早”，对应 PICK 穿西装戴斗笠、PICK 四果汤、PICK 学村、PICK 龙舟池、拍照、PICK 南薰楼；P4.sql:110–122）。
- **玩家实际遇到什么**（以震惊体 9913426 为例）：章节 c2b06 写着“凭步感与参照尺替他量一量：从 121 号走到这儿我到底走了多远”。题目却是“一套正宗天津煎饼果子最核心的灵魂搭配是？”。点“看提示（1/2）”（游玩页读的是节点 hint1/hint2），看到的是“想想刚才一共走了几分钟……每分钟大约走七八十米”。答完后完成卡显示 `node.reveal`，内容是“把滑块拨到 370 米左右”。三段内容互相对不上。冒牌货 9914521 更糟：章节要求“举起罗盘朝东南方（约 148°）”，屏幕上却是一道沪语四选一。
- **影响**：付费产品的核心玩法当面自相矛盾，玩家会以为出了 bug 或者提示发错。所有“现场观察”的设计（数窗以外的数 0、读英文落款、量步距）实际上都没有生效，整条路线变成了在家就能答的常识选择题。另外，提示和章节里写好的答案（“0130030”“为国难而牺牲”“程予”）没有对应的判题。
- **修复**：
  - A（推荐，L）：按 `draft_20261207_stopgames_content.sql` 的写法，把这 33 站的 `advanced_config_json` 换成章节和提示描述的玩法。全部复用现有引擎：sort / match / classify / hangman / qa TYPE，以及已有的罗盘和滑块能力。不新增主题专属的判题分支。
  - B（止血，M）：用每站 adv.hintLadder 第 1 级和正确选项，重写节点 hint1 / hint2 / answerReveal。同时删掉章节 blocks 里“举起罗盘 / 排回顺序 / 连线 / 拖滑块 / 写眉批”这类操作指令，改成一句“回答老岔这一条”。
- **工作量** L（A）/ M（B）。**置信度：高**。前提是线上和 snapshot 一致；建议先用只读查询核对任一站点的 `advanced_config_json` 与 `hint1`。

### P0-2 冒牌货 第 6 站的 storyText 推翻了章节核心证据
- **位置**：9914526「五年前的玩笑字条」，P4.sql:97；章节证据见 dump/9914501_冒牌货.txt:62（材料 B）、58。
- **玩家体验**：章节材料 B 写的是“便利店小票背面……没写日期，也没写给谁”，是一份写给自己的愿望；hint 的答案也是“那只是写给自己的愿望，没托谁替你答应”。站点 storyText 却说：“你喘着气随手在便利贴上写的一句玩笑：「以后凡是陈谨约饭，我不好意思回的时候，准你替我回个好。」……原来这两年你和陈谨因为一点小误会谁都不肯先低头”。这等于说顾舟确实拿到过授权，整章“愿望不等于许可”的推理被推翻。PICK 的正确项“把两年前的误会当面说开”同样是在编造一个章节里不存在的“误会”。
- **修复（替换 storyText）**：
  「顾舟发来一张照片：一张便利店小票，背面是你五年前的字——“十三圈之后：总有一天，我想把那个很糟糕的开头念给朋友听；也想在朋友离开一座城市的时候，能陪他好好走一段。”\n没有日期，没有写给谁，也没有一个字写着“替我答应”。可他一直把它夹在钱包里，当成了你的委托。」
  PICK 正确项改为「那张纸只是写给自己的愿望，他却把它当成了替你答应的许可」，删除“误会”。
- **工作量** S。**置信度：高**。

### P0-3 震惊体 第 1 站写错了茂根大楼的设计者，和本路线自己的“延伸阅读”冲突
- **位置**：9913421 storyText，P4.sql:35（“这座由奥地利建筑师设计的现代感公寓楼”）；对照 dump/9913401_震惊体.txt:66（d4-sources：“茂根大楼……由中国工程司阎子亨、陈炎仲设计”）。
- **影响**：这条路线的主题就是“辟谣”，站内文案自己却在传谣，同一屏下方的延伸阅读还写着相反的说法。
- **修复**：「您站在茂根大楼外的人行道上抬头一看，差点乐出声：这座 1937 年由中国工程司阎子亨、陈炎仲设计的现代风格公寓楼端庄大气，和武林大会八竿子打不着。」
- **工作量** S。**置信度：高**（站内自相矛盾是确定的）。

### P1-4 陌生同学 站点 storyText 提前说破真名，还和章节机制矛盾
- **位置**：P4.sql:12（9914421“十年前咱们在大学路吃散伙饭，哪有叫程予的？”），:14（9914422 头像备注「帮拍合影的」），:18（9914424“毕业那晚四十多张照片”；章节里是“四千一百张……只出现过三次”，dump:34），:20（9914425“最后一行因为没敲回车漏选了……手滑”；章节里是“一条只认学号的规则漏了他”，dump:55），:22（9914426“借书卡上写得明明白白是‘程予’……少了个禾木旁还换了姓”）。
- **玩家体验**：章节第一屏说名单末行是“余白”，真名要到第 6 站拼字才揭晓。可第 1 站的卡片里沈川已经喊出“程予”。第 5 站给了第二种漏名原因（手滑），和章节“学号规则”的主题冲突。第 6 站的“少了个禾木旁还换了姓”本身逻辑也不通：从“陈宇”到“程予”，姓多了禾旁，名换了字，并不是“少了禾旁”。
- **修复**：
  - 9914421：「刚站到大学路与智星路口，群里已经刷了几十条未读。沈川：“1. 散伙饭我在场。2. 没有叫余白的。3. 我不会记错。”唐麦回了个白眼：“你连大学路怎么来的都记不清。”」
  - 9914425：「走到大学路与伟德路口，沈川把导出记录拖进群里：没有红叉，没有手动删除，只有一行筛选条件——“班级学号不为空”。」
  - 9914426：「一拐进伟德路，喧闹声像被按了静音键。U17 的自述到了，群里却有人翻出同音的“程宇”“程雨”。唐麦：“这回谁也别猜，让他自己的话说了算。”」
  - 9914424：把“四十多张”改为“四千一百张”。
- **工作量** S。**置信度：高**。

### P1-5 陌生同学 主题简介与正文冲突，并剧透
- **位置**：P4.sql:4；dump/9914401_陌生同学.txt:4–9。
- **问题**：
  - 简介写“名单最后一行突然多出一个「程予」”，正文是“余白”。
  - 简介写“原来他就是那个总站在后排……的老同学”，正文里程予根本不是学生（“没学可上”“别写‘本班毕业生’，他自己说过不是”，dump:77、82），而且他从不在合照里，谈不上“站后排”。
  - 简介写“离十一点还剩不到一小时”，正文从 21:06 开始。
  - 简介写“约 0.8 公里”，ADDR 写 km=0.50。
  - 简介写“五角场蹭空调、写错外号”，正文没有这些情节。
- **修复**：「大学毕业十周年聚会名单，最后一行多出一个谁也不认识的名字「余白」，备注只有一句：“你们都欠我一次好好介绍。”沈川要删，唐麦要留。离十一点群发还有两个小时，我从杨浦大学路出发，沿锦创路、伟德路走到锦建路口，把十年前那个毕业雨夜一件件排回原位，弄清这一行到底是谁。」距离统一成一个数。
- **工作量** S。**置信度：高**。

### P1-6 冒牌货 主题简介和第 1 站讲的是另一个故事
- **位置**：主题简介 P4.sql:78（“下班前五分钟……「没问题，今晚准时到」——撤回已超时……咖啡局、饭局和读书会”）；9914521 storyText P4.sql:87（“包间定好了，咖啡也点上了，今晚不醉不归”）；对照章节 dump/9914501_冒牌货.txt:15–26。
- **玩家体验**：买的是“撤回超时、被替应饭局”，进门看到的是 18:32 在家、陈谨感谢“终于答应”、伞、朗读会、橙子，没有撤回，没有饭局。第 1 站卡片又回到“包间、不醉不归”。
- **修复（简介）**：「傍晚六点半，你还没出门，老友陈谨发来一句：“也谢谢你今天终于答应。”——可你什么都没答应过。昨晚你只托损友顾舟替你还一把伞、一本书，他却顶着你的名头，把朗读会、散步，连一箱橙子都替你应了下来。陈谨明早的火车就要开了，你从武定路追到延平路、新闸路、胶州路，把每一句“答应”还给真正说话的人。」9914521 storyText 删掉“包间 / 不醉不归”，改成“他替你把朗读会和散步都应了”。
- **工作量** S。**置信度：高**。

### P1-7 冒牌货 章节说顾舟联系不上，站点回复却是他在实时互动
- **位置**：pass 回复 P4.sql:87（9914521“顾舟回了个滑跪表情……拍张照发我”）、:89（9914522“顾舟立刻认怂，把小群里的聊天记录打包转了过来”）、:91（9914523“顾舟得意地发来一条语音”）、:93（9914524“顾舟秒回”）；对照章节 dump:17（“电话响到自动挂断”）、40（小群记录是阿棠转的）、50（“头像亮了一下，又灰了”）、73（手机押在跑腿那儿）。
- **影响**：章节里“顾舟失联”是悬念，也是第 4 章揭底的前提（手机在跑腿手里）。站点回复让他一路在线，等于提前拆掉了这个诡计。
- **修复**：这 4 条 pass 回复改由阿棠或系统旁白发出，例如 9914522 改为「照片刚存好，阿棠把朗读会小群的记录整段转了过来：“自己看，我可没瞎说。”沿延平路往新闸路走。」
- **工作量** S。**置信度：高**。

### P1-8 毕业清仓 第 7 站一开口就公布 W03 是林早，第 6 站回复也已剧透
- **位置**：9914827 storyText P4.sql:122（“原来钱包 W03 就是林早拉着大家凑的宿舍公用小金库！”）；9914826 pass 回复 P4.sql:120（“林早弱弱冒了个泡：「那个……钱包 W03 我先自首一半。」”）；hint 要求玩家自己拼出「林早」（dump/9914801_毕业清仓.txt:165–167）。
- **影响**：整条路线的谜底在玩家推理之前就自己报出来了。改写全文见第 3 节。
- **工作量** S。**置信度：高**。

### P1-9 毕业清仓 第一章缺关键情节，章末总结的事玩家从没看到
- **位置**：dump/9914801_毕业清仓.txt:25（许满“杯子的来历，得在这栋楼门口讲”）、26–29（之后直接接拍照站和一张“四张雨夜乱序照”证据图）、30（cap-end：“杯子说了实话，伞有了来历……可许满那个问题还挂在群里：一个陌生买家，怎么会有我们的私人相册？”）。
- **玩家体验**：杯子的来历没讲，“改成实话”没发生，“收尾人私信发来私密照”只出现在图片的 altText 里，许满“那个问题”也从没问过。第三章“许满刚坦白了心事”（hint，dump:165）、“许满也放下了台灯的心事”（dump:54）同样没有对应正文。在户外用手机看证据图，很容易漏掉。
- **修复**：在第 1 站之后补一段正文（全文见第 3 节第 2 条）；第三章在 t06 前补一句许满的坦白，例如「许满终于把枕头底下那封入职通知拍进群：“我晚两个月才走。灯不发货，是想等你们都走了，我还有盏灯。”」。
- **工作量** M。**置信度：高**。

### P1-10 铅字 老周的出场方式前后打架，“小锁”谜底提前两次公布
- **位置**：
  - 章节里老周守在书摊，“我”一个人走：dump/9913501_铅字.txt:19（“看懂了，回来讲给我听”）、58（“我坐地铁回福州路取纸箱，老周正……”）。
  - 站点 storyText 和回复却让老周全程陪走：P4.sql:63（“老周抖了抖手里的旧手记”，手记明明在“我”手里）、67（“老周往西南角一指”）、:71（“老周收好手机，拍拍你的肩”）。
  - 主题简介也写“老周顺手拉上你……一边听老周讲”（dump:4–5）。
  - 剧透：第 2 站 storyText P4.sql:65（“百年前商务印书馆把最珍贵的宋元古籍藏进银行保险库”）、第 6 站 PICK P4.sql:73（正确项就是“金城银行保险库”）。章节却把“那把锁，是金城银行的保险库”留到最后一页（dump:54）才揭开。
- **影响**：人称、场面调度、叙述者是谁全乱了（第一人称“我/红铅笔”和导游式的“你”混用）；本路线最大的情感反转被提前公布两次。
- **修复**：站点 storyText 统一改成“我”在现场读手记、老周只在消息里出现。例如 9913522：「江西中路与福州路口，花岗岩石柱隔街立着。手记第二页只有门牌“江西路二〇〇”和那把被描毛了的小锁。我站远些，替满手铅灰的老铅拍一张。」删掉“藏进银行保险库”。9913526 的 PICK 换掉，或推迟到 9913528 之后。简介改为“书摊老板老周把手记塞给你：‘看懂了，回来讲给我听。’”。
- **工作量** M。**置信度：高**。

### P1-11 铅字 史实：“北京路庆顺里”应为“顺庆里”
- **位置**：dump/9913501_铅字.txt:27（lore“迁至北京路庆顺里”）、82（9913521 answerReveal“搬到北京路庆顺里”）。
- **说明**：商务印书馆馆史一般记作 1898 年迁“北京路顺庆里”。“次年失火”也需要再核一个出处。
- **修复**：两处都改为「顺庆里」。**工作量** S。**置信度：中**。

### P1-12 跨路线剧透和植入：毕业清仓的结局泄露陌生同学的反转
- **位置**：
  - 毕业清仓三个结局：dump/9914801_毕业清仓.txt:64（“毕业十年后他们终于把总站在镜头后的摄影师补回了花名册最后一行”）、68、72。
  - 陌生同学 dump/9914401_陌生同学.txt:56（“去徐汇永嘉路309号嘉澜庭，给那条街一只身兼三个职位的黑白胖猫拍了一整卷胶片”）。
  - 冒牌货 dump/9914501_冒牌货.txt:72（“胖三花猫……团长常驻永嘉路309号”）。
- **影响**：三条都是付费路线，先玩毕业清仓的人会提前知道陌生同学的谜底。猫的植入落在全篇最煽情的两处（欠饭便笺、走向陈谨），很出戏。冒牌货那只猫在静安胶州路，却挂着徐汇永嘉路的牌子，同一只猫的花色在两条路线里也不一样（黑白 / 三花）。
- **修复**：删除这三处彩蛋。如果一定要做联动，只保留不涉及谜底的地名彩蛋，并放进 optional 的“延伸阅读”。
- **工作量** S。**置信度：高**。

### P1-13 冒牌货 第 4 站使用《繁花》片头原声，有版权风险
- **位置**：9914524 adv.qa.audioUrl `…/quiz/shanghai-fanhua-9914347.mp3`，P4.sql:93。
- **影响**：付费产品直接播放热播剧原声，有侵权风险；这一站本来也和章节的“校准三块钟”错位。
- **修复**：如果没有授权，换成自制或已授权的海派风格配乐并改题，或者直接按 P0-1 换成校时排序。
- **工作量** S。**置信度：中**（未见授权记录）。

### P1-14 冒牌货 罗盘方位“延平路往东南约 148°”很可能写反了
- **位置**：dump/9914501_冒牌货.txt:28（b06）、111（9914521 hint1/2、answerReveal 123°–173°）。
- **说明**：按路线闭环（武定/延平 → 延平/新闸 → 新闸/胶州 → 胶州/武定）以及静安的路网，新闸路在武定路以北，从武定路沿延平路去新闸路应该是朝北走。我没有实地复核。
- **修复**：上线罗盘玩法前，用地图核实路口到路口的方位角，同时修改 b06 里的“往东南拐”。
- **工作量** S。**置信度：中低**。

### P1-15 铅字和冒牌货：开场文字太长，出发点也不清楚
- **位置**：第一站前的非可选正文字数——冒牌货约 1574 字（dump:15–28），铅字约 1267 字（dump:15–23），陌生同学约 1230 字，毕业清仓约 1142 字。铅字的章节还要求玩家从福州路书摊出发，走一刻钟去江西中路/北京东路（dump:21–22），但地图上第 1 站本来就在那里，从第 1 站出发的玩家会被叙述带去另一个方向。
- **修复**：首站前的正文压到约 600 字以内，其余挪到第 1 站之后或设为 optional。铅字把 c1a07–c1a08 改成「我揣着手记来到江西中路与北京东路口，背对北京东路，面朝江西中路往南——手记上那个叉，就画在这个方向。」
- **工作量** M。**置信度：高**。

### P2-16 震惊体 两套“11 条震惊标题”同时存在，人称在“您”和“我”之间来回切
- **位置**：站点 storyText P4.sql:35–55（武林高手、金字塔尖顶、皇家御批特级行宫、成都道违建、隐世建筑大师协会、豪华加料煎饼、贝勒、猫跳墙），章节红批（漏字、买早点、膨胀、藏惊天密码、神秘大师签名、散步到云南、身世成谜、甜甜圈；dump/9913401_震惊体.txt:17–47）。
- **修复**：站点 storyText 改为直接引用章节对应的红批标题，人称统一为“我”。例如 9913422：「红批第 2 条：《107 号转角竟准备出门买早点！》。我站定在 107 号外侧人行道，先抬头看清转角。」
- **工作量** M。**置信度：高**。

### P2-17 震惊体 结局清单里有一项写错
- **位置**：dump/9913401_震惊体.txt:65（“一条不到六百米却通向心愿的昆明路”）。
- **说明**：第 6 条量的是从 121 号走到昆明路口的步行距离（约 370 米），不是昆明路本身的长度。
- **修复**：改为「一段三百来米、压根没出和平区的遛弯」。**工作量** S。**置信度：高**。

### P2-18 毕业清仓 “九成新”被安到了伞上，距离数字也不统一
- **位置**：9914821 storyText P4.sql:110（伞“九成新，意思是有九成回忆都是新的”）；章节里“九成新”标的是许满的杯子（dump/9914801_毕业清仓.txt:19）。简介写“约 1.1 公里”，ADDR 写 km=0.80。
- **修复**：「周可挂出一把缠着黄胶带的弯骨旧伞，标价 1000 元，备注：‘谢绝砍价，最好别买。’」距离统一成一个数。
- **工作量** S。**置信度：高**。

### P2-19 毕业清仓 结局堆满工单编号
- **位置**：dump/9914801_毕业清仓.txt:64、68、72（“P02……W03……C02、B04 成交”）。
- **影响**：只看过证据图的玩家才认得这些编号。结局应该落在情感上，现在读起来像在念工单。
- **修复**：见第 3 节第 3 条。**工作量** S。**置信度：高**。

### P2-20 陌生同学和冒牌货：提示许诺了不存在的功能
- **位置**：陌生同学 9914427 hint2（“写完提交后，还能看到之前走过伟德路的其他玩家留下的 3 条留言”，dump/9914401_陌生同学.txt:188），线上 adv 是拍照；冒牌货 9914527 hint1/2（写一句话），线上 adv 也是拍照（dump/9914501_冒牌货.txt:193–195）。
- **修复**：并入 P0-1 一起处理，或删掉这两句。**工作量** S。**置信度：高**。

### P2-21 毕业清仓 龙舟池北岸“正望南薰楼 / 对岸嘉庚建筑”的方位需实地复核
- **位置**：9914826 / 9914827 / 9914828 的地址和 storyText，P4.sql:118–124；dump:54（“远处山字形的南薰楼正映在水面”）。
- **说明**：南薰楼属于集美中学，在龙舟池西北一侧。站在“北岸东段”往南拍时，对岸是不是“红顶白墙的嘉庚建筑群”，以及西段能不能“正望”南薰楼，都要现场确认，否则拍照指引会把人指错方向。
- **工作量** S。**置信度：低**。

---

## 3. 最弱路线（9914801 毕业清仓）的最差段落与重写

### ① 第 7 站 storyText：谜底直接说出来（P4.sql:122）
> 原文：「走到龙舟池北岸西段步道，正对面就是集美学村最气派的地标主楼——南薰楼。夕阳把琉璃瓦染得金亮，群里终于全员「自首」：原来钱包 W03 就是林早拉着大家凑的宿舍公用小金库！林早嘴硬怕你们走散，干脆开了三个小号，想把大家的旧伞、台灯和纸箱全「高价买下来」替大家收着。周可笑得直擦眼角：「合着咱们四个人演了一下午悬疑剧，全在彼此兜底呢。」趁着夕阳正好，聊聊对面这座见证了无数届毕业生的南薰楼吧。」

**重写 storyText**：
「龙舟池北岸西段，南薰楼的琉璃瓦被夕阳照得发亮。交易助手的核查单还开着：三个买家，一个钱包，W03。
许满把手机扣在膝盖上：“看过咱们的相册，知道杯垫背面写了什么——这个人，只能在屋里。”
周可没说话，抬头看了一眼群名。屏幕顶上，有个头像正显示“对方正在输入…”。」

**重写 pass 回复**（揭晓放到答题之后）：
「群里跳出一条消息，两秒过去，没有撤回：“W03 是我。宿舍小金库，三个小号，都是我开的。东西卖不掉，你们就得回来拿。”——林早」

**同步改 9914826 pass 回复**（P4.sql:120）：
「照片发进宿舍群，周可回了一排泪目表情。林早打了一行字，又撤回了。」

### ② 第一章：杯子的来历和私密相册整段缺失（dump:25–30）
> 原文（第 1 站前）：「“先从这儿算起吧，”她说，“杯子的来历，得在这栋楼门口讲。”」……（第 1 站后直接接证据图）……cap-end：「两件货对上了。杯子说了实话，伞有了来历……可许满那个问题还挂在群里：一个陌生买家，怎么会有我们的私人相册？」

**新增正文 block**（放在 node 9914821 之后、证据图 ev-1-2 之前）：
「许满把杯子翻过来，杯口那道磕痕朝上：“九成新是假的。大二冬至那晚，林早端着它给我送汤圆，就在97号这几级台阶上摔了一跤。汤洒了，杯子磕了，她手掌也蹭破了。我舍不得把这道口子卖给别人。”
她当场把商品描述改成：“杯口有磕痕。来历：冬至，汤圆，97号台阶。不议价。”
一分钟后，“收尾人”回复：“收到。按十倍。”紧接着，他私信我发来四张照片——全是周可大一那个雨夜的，顺序被打乱了。
许满盯着屏幕，声音低下来：“这几张只在我们宿舍相册里。一个陌生买家，哪来的？”」

### ③ 结局一结尾：工单编号加跨路线剧透（dump:64）
> 原文：「林早把今天的售后工单发进群里，一条一条，都是我经手的：P02的广告改回了实话；四张旧照排回了原序；圆杯垫靠一枚夹子保住了，背面那行字还在；W03查到了她自己；环池七座亭子一座没少；C02、B04成交，一万块那单作废。……收拾书架时，林早还抖出一张上海大学路寄来的明信片——她交换学期认识的朋友说，毕业十年后他们终于把总站在镜头后的摄影师补回了花名册最后一行。林早看完笑了，单独艾特我：“售后部，下一顿你也来。说好的，概不退货。”」

**重写**：
「林早把今天的售后工单发进群里，一条一条，都是我经手的：杯子的广告改回了实话；四张雨夜照排回了原来的顺序；圆杯垫靠一枚夹子保住了，背面那几行字还在；三个买家，查到了她自己；环池七座亭子，一座没少；真成交的两单照常发货，那把一万块的伞，作废。
……
收拾纸箱时，林早从夹层里抖出那枚缺角的圆杯垫，在背面最后一点空白处补了一行字：“售后部，下一顿你也来。概不退货。”她拍了照，单独艾特我。」
（结局二、三中的“上海大学路明信片”一句同样删除；结局三可以改为「林早回她一张龙舟池的照片：“这回换我在这头等。”」）


---

## Appendix C: all 76 PICK stations whose answer_reveal answers a different question (auto-check, verified by spot checks)

Format: topic, route, node, question (first 50 characters), correct option, current answer_reveal. Per-route totals are in the `==` lines.

```
9913001 夜巡 9913021 Q:假录谎称所城“乾隆年间为收税而筑”。按岭南海防正史，大鹏所城最初建于何时、为何而筑？ | ANS:明洪武二十七年（1394 年），为抗击倭寇、拱卫南海海防而筑 | REVEAL:参考答案约 480 年（十六辈 × 三十年；滑块落在 420–540 年之间即可通过）。
== 夜巡: 1/4
== 密信: 0/3
9913201 消失的她 9913231 Q:听阿岚留在天星码头的加密录音：这段梅林茂《Yumeji's Theme》出自王家卫执导的哪部香港经典 | ANS:《花样年华》 | REVEAL:答案是「天星」。
9913201 消失的她 9913238 Q:荷李活道大馆由三大法定古迹群组成：前中区警署、中央裁判司署，以及阿岚语音里提到的哪一处？ | ANS:域多利监狱 | REVEAL:答案是 18（13 + 5）。
== 消失的她: 2/4
9913301 迟到情书 9913321 Q:解放北路曾聚集了近五十家近代银行与金融机构，它在老天津最广为人知的别称是什么？ | ANS:东方华尔街 | REVEAL:拨到 8 根（7–9 根容差内）即可核验通过。
9913301 迟到情书 9913322 Q:百年前解放北路的各大银行几乎清一色选用厚重花岗岩与古典柱廊，最主要想向路过的储户传递什么感觉？ | ANS:稳如磐石、资金安全可靠 | REVEAL:答案是「圆形」。
9913301 迟到情书 9913324 Q:1878 年，中国历史上第一套正式发行的邮票正是在天津诞生并首发，它的名字是？ | ANS:大龙邮票 | REVEAL:正确顺序：接到南下调令 → 塞汇丰石柱暗条约码头见 → 封河前登末班南下船 → 翌年开河后收到阿芷来信。
9913301 迟到情书 9913327 Q:近代天津金融史上大名鼎鼎的“北四行”，指的是哪四家华资银行的联合？ | ANS:盐业、金城、中南、大陆银行 | REVEAL:档案记录：旅客沈泊序号54、北上归汀号未登岸、登记卡抬头被海水洗淡；私信暗号：五扇窗当钟、屋顶盾牌、七道放射铁花。
9913301 迟到情书 9913329 Q:在铁路尚未全线贯通的近代，每年冬天海河结冰“封河”后，天津发往南方的信件通常怎么送出去？ | ANS:改走陆路驿邮，由马差或邮差接力南送 | REVEAL:答案是「41」（41岁）。
== 迟到情书: 5/6
9913401 震惊体 9913421 Q:天津五大道的「常德道、重庆道、大理道、成都道」等路名，主要沿用了哪套近代命名规律？ | ANS:收回租界后，以中国西南、中南等地区的城市名称重新命名 | REVEAL:撤稿：少印两个字、老楼出门买早点、民国密道机关；保留：牌头「历史风貌建筑」一字不少、老周写白字、赌煎饼果子。
9913401 震惊体 9913424 Q:天津人口中习惯统称的「五大道」历史街区，其实包含东西走向的几条主要道路？ | ANS:六条（马场道、睦南道、大理道、常德道、重庆道、成都道） | REVEAL:漏字→历史风貌；买早点→弧形外墙；膨胀→重点保护；藏字密码→故事。
9913401 震惊体 9913426 Q:按照地道天津卫早点「底线」，一套正宗天津煎饼果子最核心的灵魂搭配是？ | ANS:绿豆面摊饼、鸡蛋、葱花、面酱腐乳，夹一根油条（果子）或一张果 | REVEAL:把滑块拨到 370 米左右（280 到 460 米均算通过）。
9913401 震惊体 9913427 Q:五大道素有「万国建筑博览馆」之称，下列哪种说法最符合五大道洋楼区的真实历史？ | ANS:汇聚了英式、意式、法式、德式、西班牙式等上千幢近代小洋楼，不 | REVEAL:顺序：茂根大楼落成(1937) → 赵以成赴蒙特利尔深造(1938) → 刘茀祺辞去总工(1939) → 首批名录挂牌(2005)。
9913401 震惊体 9913428 Q:与传统北方高墙深院的四合院不同，五大道花园洋房普遍采用低矮砖墙加铁艺栏杆，主要用意是什么？ | ANS:兼顾采光通风与展示庭院建筑之美，让小洋楼与街道树影融为一体 | REVEAL:选「4个」：编号 0130030 的首位、中段两位与末位，共四个 0。
9913401 震惊体 9913429 Q:老天津人夸赞一条街或者一个人「倍儿耐人儿」，这句话在天津话里最地道的意思是？ | ANS:非常招人喜欢、看着特别舒坦可爱 | REVEAL:依次点选填入「M」「I」「N」（人民的民）。
== 震惊体: 6/7
9913501 铅字 9913521 Q:1898年帮初创的商务印书馆一炮打响、赚到第一桶金的畅销书是哪一类？ | ANS:中英对照的英语入门教材《华英初阶》《华英进阶》 | REVEAL:正确顺序：四人凑钱在德昌里租下三间民房 → 房子失火搬到北京路庆顺里 → 张元济应邀入馆 → 第一册《最新教科书》出版。
9913501 铅字 9913523 Q:近代上海的福州路（旧称四马路）最终成为「中华文化第一街」，最关键的格局特征是？ | ANS:商务印书馆、中华书局、世界书局等数百家书店、出版社与文具店高 | REVEAL:夏瑞芳—1914年发行所门前遇刺；印有模—1914年临危接任总经理；高凤池—1915年继任总经理；张元济—1902年入馆掌编译、后任经理。
9913501 铅字 9913524 Q:近代上海报界常说的「开天窗」，在报纸排版中原本指的是哪种现象？ | ANS:稿件在付印前被临时抽撤或遭审查删去，版面上留出一块空白 | REVEAL:面向北偏西约 350°（山东中路往汉口路方向）稳住 2 秒，或使用跳过选项继续。
9913501 铅字 9913526 Q:1932年商务印书馆与东方图书馆遭轰炸焚毁时，五百余部涵芬楼宋元善本为何能奇迹幸存？ | ANS:事变前已由馆方提前转移并封存在公共租界内的金城银行保险库中 | REVEAL:约 46 万册（另一说 51.8 万册）。滑到或输入 46（40 至 52 之间均可通过）。
9913501 铅字 9913527 Q:传统中文铅活字排版时，为了印在纸上呈现正常的正面汉字，铅字表面的字模必须是怎样的？ | ANS:左右镜像反写的凸字，排字工必须练就一眼认「反字」的绝活 | REVEAL:复业标语前半句六个字是：为国难而牺牲。
== 铅字: 5/5
9913601 七封信 9913621 Q:【听歌猜名】这段出自 1937 年老上海电影《马路天使》、由周璇演唱的经典旋律是哪一首？ | ANS:《四季歌》 | REVEAL:答案是「平安抵沪勿念」。
9913601 七封信 9913622 Q:1871 年大北电报公司把海底电报线接进上海外滩，当时最轰动的变化是什么？ | ANS:上海与欧洲的通信从几个月缩短到几小时 | REVEAL:史载共 1231 人署名（滑块落在 1081 至 1381 之间皆可通过）。
9913601 七封信 9913623 Q:上海海关大楼钟楼的大钟，与世界上哪座著名地标大钟出自同一家英国制造商？ | ANS:伦敦大本钟 | REVEAL:顺序：赫德出任海关总税务司 → 海关试办邮政并印出「大龙」邮票 → 光绪帝批准开办大清邮政 → 海关新楼大钟首次报时。
== 七封信: 3/4
9913701 洋楼怪谈 9913726 Q:周伯点破“圆水”就在意风区广场里。1902 年后在此规划修建意式洋楼与圆水池的，是近代天津九国租界中 | ANS:意大利租界 | REVEAL:海河干流全长约 73 公里（滑块拨在 55 至 91 公里区间内皆可通过）。
== 洋楼怪谈: 1/2
9913801 蓝宝石 9913824 Q:秦墨照字面在乍浦路桥找“钟”扑了空。父亲故意写歪的“岸桥下的钟”，真正指向乍浦路桥哪一处真实特征？ | ANS:谐音“看桥下的孔”——1927 年建成的三孔钢筋混凝土桥洞 | REVEAL:全长约 72 米（50 到 94 米内皆通过）。
9913801 蓝宝石 9913827 Q:站在昔日光陆大戏院转角下听这段《葬心》：它出自致敬 1930 年代上海联华影业传奇影星的哪部经典电影 | ANS:《阮玲玉》 | REVEAL:答案是“光陆大楼”。
== 蓝宝石: 2/3
9913901 失忆之夜 9913922 Q:核对三条营案卷里记录的四个时辰（亥时三刻点卯、子时初刻落闩、子时二刻冒烟、丑时初刻大火），哪一项推论 | ANS:侧门在起火冒烟之前就已被主动落闩反锁 | REVEAL:顺序：B 铺子上门板 → D 官米进仓点两遍 → A 姑娘们回后院熄灯 → C 字条倒扣、补写“门已查”。
9913901 失忆之夜 9913924 Q:站在老门东牌坊下，还原城南地理坐标：“老门东”得名于它位于哪一座明代城门（民国改名中华门）以东？ | ANS:聚宝门（今中华门） | REVEAL:答案是「回声」：右列第 5 字“回”，左列第 10 字“声”，接在“灯影”后面，正是“灯影回声”。
9913901 失忆之夜 9913928 Q:站在江南贡院龙门牌坊前，了解这座金陵地标的历史分量：清代鼎盛时期的江南贡院曾创下哪一项科举之最？ | ANS:中国古代规模最大的科举考场，号舍多达两万余间 | REVEAL:答案是 20,644 间（误差 3,000 间内均通过）。
9913901 失忆之夜 9913929 Q:点击上方播放键聆听这段秦淮唱段，《秦淮景》出自张艺谋执导的哪部以南京为背景的电影？ | ANS:《金陵十三钗》 | REVEAL:答案是「梁景和」（氵＋刃＋木＝梁）。
== 失忆之夜: 4/7
9914001 爷爷的画 9914021 Q:南宋临安城最繁华的御街当年铺满精致的“香糕砖”，按照旧例，御街正中央那条宽路主要是给谁走的？ | ANS:皇帝仪仗专用，百姓日常走两侧廊道 | REVEAL:答案是「鼓楼」（从右往左读，「鼓」在右，「楼」在左）。
9914001 爷爷的画 9914023 Q:清代老字号“张小泉剪刀”当年选址在大井巷口设铺，除了地段热闹，最看重“钱塘第一井”的什么用处？ | ANS:取清冽井水给烧红的刀胚淬火，让剪刀更锋利 | REVEAL:顺序：丙（夏至·乌鸦认人）→ 乙（入伏·老铺买剪）→ 丁（立秋·折到第二十几只）→ 甲（霜降前一夜·回赠反翅膀纸鸦）。
9914001 爷爷的画 9914024 Q:杭州大井巷与河坊街一带的老药号、老参号常把“戒欺”“真不二价”等大字直接刷在显眼外墙上，主要用意是什 | ANS:向全城公开亮出诚信底线，买药放心、明码实价 | REVEAL:答案是 TEA（THEOLDSITEOFBAODASHEN 的第 1 位 T、第 3 位 E、第 14 位 A）。
9914001 爷爷的画 9914026 Q:吴山上的“三茅”原本纪念的是谁？ | ANS:西汉时期得道济世的茅盈、茅固、茅衷三兄弟 | REVEAL:面向东南偏南约 159° 稳住两秒即可（亦可直接跳过前往尚书省牒摩崖）。
9914001 爷爷的画 9914027 Q:岩壁上刻着的南宋“尚书省牒”，用今天的话来说，它最接近下面哪一种文件？ | ANS:朝廷中央机构盖章下发的正式官方批文/公告 | REVEAL:答案是公元 1150 年（1140–1160 年区间均算通过）。
== 爷爷的画: 5/6
9914101 抢稿 9914122 Q:站在多伦路 93 号外侧，回望这条街最厚重的 1930 年代记忆：当年在窦乐安路成立、鲁迅发表《对于 | ANS:中国左翼作家联盟（左联） | REVEAL:正确顺序：1911 筑路 → 1920 年 93 号与书店开张 → 1928 景云里合办朝花社 → 1931 春夜拆稿。
9914101 抢稿 9914123 Q:对照 99 号墙边摸出的清样，识别老报人行话：民国报纸出现“开天窗”通常意味着什么？ | ANS:稿件临印前被审查扣发或临时抽撤，版面留出一块空白 | REVEAL:留用：一面白墙、93号1920、景云里旧址；删条：惨白、通体红砖、直写门牌。
9914101 抢稿 9914124 Q:站在夕拾钟楼外侧，破译砖缝纸条里的藏头典故：“夕拾”二字取自鲁迅哪一部作品？ | ANS:《朝花夕拾》 | REVEAL:在铅字盘按序拣拼“左联”。
== 抢稿: 3/6
9914201 替身 9914221 Q:从幸福里开镜，先聊一个影迷都爱的片场冷知识：开拍前代替主角站位测光、对焦的替身叫什么？ | ANS:光替（Stand-in） | REVEAL:正确顺序：先通告丙，再通告乙，最后通告甲。
9914201 替身 9914223 Q:沿着番禺路走向新华路上海影城，考考影迷的共同记忆：首届上海国际电影节举办于哪一年？ | ANS:1993 年 | REVEAL:配对：通告丙→「她有一句话，没敢发出去」；成片近景→「她只是在还道具，不是在告别」；许禾的请求→「她想先说完，再听别人的」；陶然的请求→「她
9914201 替身 9914225 Q:点击上方播放键听这段老上海唱段，这首《天涯歌女》最早出自周璇主演的哪部 1937 年上海经典电影？ | ANS:《马路天使》 | REVEAL:剧本戏：字幕「离开所有人」、字幕「想通了，也放下了」、连成一口气的「别等我」；真实瞬间：归还道具的宽景、俯身捡笔、场记板笑场。
9914201 替身 9914227 Q:点击上方播放键聆听黄莺莺《葬心》，它出自关锦鹏执导、张曼玉主演的哪部上海影史传记片？ | ANS:《阮玲玉》 | REVEAL:答案是「许禾」。
== 替身: 4/4
9914301 旧物罢工 9914321 Q:武夷路被列入上海 64 条“永不拓宽的街道”保护名单，设定这份名单最核心的目的是什么？ | ANS:保留老马路原有尺度、梧桐树荫与历史建筑风貌 | REVEAL:将罗盘对准 10°–60°（东北偏北）并稳住 2 秒即可接收第一份辞呈。
9914301 旧物罢工 9914324 Q:1984 年，诞生在武夷路 168 号一带的上海飞乐音响公司创下了哪一项全国第一？ | ANS:向社会公开发行了新中国第一张股票 | REVEAL:顺序：1984发股 → 1986过户 → 2021启动更新 → 2024敞开街角。
9914301 旧物罢工 9914325 Q:武夷路沿街老洋房外立面最常见的那种带着细腻凹凸颗粒感、耐脏又吸音的传统海派墙面工艺叫什么？ | ANS:拉毛水泥墙（鹅卵石/水泥拉毛） | REVEAL:可以接：工作乙（90分钟）、工作丁（105分钟）；不接：工作甲（超过两小时）、工作丙（没有结束时间，要等主播说收工）。
9914301 旧物罢工 9914327 Q:【听配乐猜剧名】这段充满 90 年代上海城市记忆与霓虹张力的经典片头曲，出自哪部上海题材热播剧？ | ANS:《繁花》 | REVEAL:答案是“罗准”。
== 旧物罢工: 4/4
9914401 陌生同学 9914421 Q:上海杨浦这条全长不到一公里的「大学路」，当年规划命名最直接的原因是什么？ | ANS:连接复旦、财大等高校与创智天地，主打大学校区与公共社区融合 | REVEAL:顺序：借雨衣 → 改简历 → 一起吃面 → 拍毕业合照。
9914401 陌生同学 9914422 Q:杨浦大学生口中常说的「五角场大彩蛋」，实际是指哪一处城市地标？ | ANS:五角场环岛中央包裹中环高架的巨型彩灯蛋形结构 | REVEAL:空行→改简历；多拿双筷子→面钱；别拍我→按快门的人；余白→名单最后一行。
9914401 陌生同学 9914423 Q:大学路被称作上海「慢行街区」样板，它最具辨识度的空间设计特点是哪一项？ | ANS:以低层沿街商铺、二楼复式露台和宽敞外摆步行空间营造欧洲小镇式 | REVEAL:把滑块拖到 700 米左右（520 到 880 米均算通过）。
9914401 陌生同学 9914425 Q:杨浦区常被老上海与高校师生称作拥有「三个百年」底蕴的城区，这「三个百年」是指？ | ANS:百年大学、百年工业、百年市政 | REVEAL:保留：沈川、唐麦；漏掉：陆一、U17 余白。
9914401 陌生同学 9914426 Q:与热闹的大学路主街相邻，伟德路一带在杨浦年轻人心中最出名的街区气质是什么？ | ANS:闹中取静的独立书店、设计小店与文艺漫步街角 | REVEAL:答案是「程予」。
== 陌生同学: 5/5
9914501 冒牌货 9914521 Q:在上海话里，形容一个人特别讲究排场、爱充面子或替朋友撑场面，最地道的词是？ | ANS:扎台型 | REVEAL:将手机指向东南方（123°–173°均可）稳住 2 秒即可锁定方向。
9914501 冒牌货 9914523 Q:上海静安年轻人口中的「延武胶」街区，是由哪三条彼此交错的小马路合称而来？ | ANS:延平路、武定路、胶州路 | REVEAL:还伞→陈谨回“伞套也在”；还书→阿棠回“书签也在”；周五朗读→越界；每周橙子→委托之外。
9914501 冒牌货 9914524 Q:点击播放上方音频，这段充满海派江湖气势的片头配乐，出自哪部讲述上海90年代商战与黄河路饭局的经典剧集 | ANS:《繁花》 | REVEAL:顺序：挂横幅(18:22−4=18:18) → 顾舟说好(18:17+3=18:20) → 你的草稿(18:21) → 水果摊(18:25)
9914501 冒牌货 9914525 Q:上海「新闸路」与「老闸桥」中的「闸」字，历史上原本指的是什么设施？ | ANS:清代修建在吴淞江（苏州河）上用来挡潮蓄水的石闸（水闸） | REVEAL:拖动滑块到 13 圈（12 到 14 圈均可）。
9914501 冒牌货 9914526 Q:按照海派人情世故里的「搭台子」，顾舟今晚冒名应局、攒起这场咖啡之约，真正的用意是什么？ | ANS:替两个爱面子、谁也不肯先开口的老友递个台阶，把两年前的误会当 | REVEAL:选“那只是写给自己的愿望，没托谁替你答应”。
== 冒牌货: 5/5
9914601 一猫三主 9914622 Q:永嘉路建于 1920 年代，1943 年改名之前，它在旧上海法租界里的原名是什么？ | ANS:西爱咸斯路 | REVEAL:团长→小苏；模特→林眠；领导→周伯；点点→陆眉。
9914601 一猫三主 9914623 Q:上海最具代表性的传统民居“石库门”，它的名字最初来源于哪种建筑特征？ | ANS:用花岗岩条石做成门框，把木门“箍”在里面（石箍门） | REVEAL:将手机指向西偏南（231°–281°均可）稳住 2 秒即可锁定猫步方向。
9914601 一猫三主 9914626 Q:上海街头随处可见、被大家亲切唤作“法国梧桐”的行道树，它真正的植物学大名是什么？ | ANS:悬铃木（二球悬铃木） | REVEAL:拖动滑块到 773 左右（593 到 953 平方米之间均可轻松过关）。
== 一猫三主: 3/4
9914701 乐队重聚 9914721 Q:站在西影路 466 号入口，聊起隔壁西影厂的传奇：1988 年拿下柏林金熊奖的西影厂经典作品是？ | ANS:《红高粱》 | REVEAL:正确顺序：《最终版》→《最终不许再改》→《新建文档7》→《真正最终版》。
9914701 乐队重聚 9914722 Q:坐在红砖前院回忆排练墙上的旧海报：写出《姐姐》《孤独的人是可耻的》的西安摇滚代表人物是谁？ | ANS:张楚 | REVEAL:连线：第一拍鼓棒→重击咚；第二拍麦架→留空吸气；第三拍贝斯→同首拍再落咚；第四拍节拍器→轻击嗒。
9914701 乐队重聚 9914723 Q:站在旧水塔北侧聊起九十年代西安摇滚热潮：创作并演唱《赤裸裸》《回到拉萨》《灰姑娘》的西安音乐人是？ | ANS:郑钧 | REVEAL:正确选项：D（姜栀留空拍）→ A（备份R0）→ C（阿柴撤档）→ B（乔屿回信）。
9914701 乐队重聚 9914725 Q:站在红砖大烟囱北侧，回味磁带里的熟悉和弦：写出《蓝莲花》《曾经的你》的西安音乐人是？ | ANS:许巍 | REVEAL:输入或滑动至 65 米左右（30–100 米范围内均可精确通过）。
9914701 乐队重聚 9914726 Q:在旧烟囱南侧中庭聊聊西影路隔壁的银幕传奇：1995 年西影厂参与合拍、周星驰主演的经典影片是？ | ANS:《大话西游》 | REVEAL:在四轨调音台上只取消「V 人声」这一轨的静音，其余三轨保持不动即可。
9914701 乐队重聚 9914727 Q:在双塔广场西侧对上西安乐迷的本土暗号：以陕西方言摇滚闻名的《陕西美食》出自哪支西安乐队？ | ANS:黑撒乐队（Black Head） | REVEAL:从候选字池依次点选拼出五个字：临时协调员。
== 乐队重聚: 6/6
9914801 毕业清仓 9914822 Q:陈嘉庚先生在集美学村首创的「嘉庚建筑」中西合璧风格，民间最形象的六字概括是？ | ANS:穿西装，戴斗笠 | REVEAL:正确顺序：照片#3 → 照片#1 → 照片#4 → 照片#2。
9914801 毕业清仓 9914823 Q:厦门与闽南街头消暑神器「四果汤」，它最灵魂的晶莹嫩滑打底食材通常是？ | ANS:由海藻熬制凝结而成的石花膏（搭配阿达子、仙草、绿豆等小料） | REVEAL:将手机罗盘指向石鼓路正南微偏西（约 187°）稳住 2 秒即可锁定方向。
9914801 毕业清仓 9914824 Q:厦门「集美学村」之所以被称为「学村」而非单一的某所学校，最核心的历史原因是？ | ANS:陈嘉庚先生自1913年起倾资兴学，将幼儿园、中小学至大学、师 | REVEAL:配对：P01破伞→认出私密雨夜照；P02磕口杯→改实话后翻十倍；P03台灯→仅收藏迟迟不发货；P04空纸箱→三次上架被问包邮。
9914801 毕业清仓 9914825 Q:集美标志性的「龙舟池」，当年是由陈嘉庚先生在1950年代如何主持修建而成的？ | ANS:在海滩上筑堤围垦，将海水引入内池，建成专供端午赛龙舟与师生休 | REVEAL:真实盒：C02、B04、许满实话；拖延盒：同钱包W03、U01万元伞、L03未发货台灯。
9914801 毕业清仓 9914827 Q:龙舟池畔最负盛名的地标主楼「南薰楼」，其楼名出自哪句古诗文？ | ANS:「南风之薰兮，可以解吾民之愠兮」（古诗《南风歌》） | REVEAL:从字池点选拼出「林早」，揭开三个十倍买家的真身。
== 毕业清仓: 5/5
9915101 末日寒冬 9915122 Q:在中心草坪西侧核对遥测曲线：内区升压、外区骤降，说明热网正在发生什么？ | ANS:有人主动切走外区流量，将热量强行抽调向内区 | REVEAL:任选一项确认即可完成休整。
9915101 末日寒冬 9915126 Q:在石门二路维修站解读自检代码：`ERR-03 旁路待命` 给外区居民留下了哪一线生机？ | ANS:备用旁路阀门尚未锁死，仍可手动分流热量救回外区 | REVEAL:主阀冰堵→燃料 F；终端掉电→电源 E；法兰渗汽→维修件 P；人员失温→医疗包 M。
9915101 末日寒冬 9915129 Q:根据刚收到的残缺电文，你下一步应当赶往静安雕塑公园内的哪一处户外地标核查卷宗？ | ANS:上海自然博物馆南侧外广场 | REVEAL:敲掉锁孔冻冰 → 撬开货斗锁扣 → 逐箱核对铅封与登记 → 装走 F1、P1。
9915101 末日寒冬 9915132 Q:在自然博物馆东南侧避风区听完林岚的语音，她为什么暗中保留 BP-2 旁路阀？ | ANS:在主网抽热之外留下一条救回外区居民的隐蔽活口 | REVEAL:投入 1 份燃料并完成 6 次摇动打火即可回暖。
9915101 末日寒冬 9915133 Q:在东廊北端平台核对电网负荷账目：总负荷 100 单位，内区降档至 55 单位后，外区能分到多少单位？ | ANS:45 单位，足以让内外区共同撑过寒夜 | REVEAL:选「备齐 9 格耗材并完成全区负载校验」。
9915101 末日寒冬 9915134 Q:在石门二路电子校验箱前确认工程安全规程：主网与旁路切换时应遵循哪条顺序？ | ANS:先缓慢开启旁路分流，再逐步降低主网抽压 | REVEAL:BP238
9915101 末日寒冬 9915138 Q:在中心主轴东侧核对主网停机协议：强制离线前必须执行平滑泄压的原因是什么？ | ANS:防止高压热网瞬间爆管并保留完整档案上传的最后电力窗口 | REVEAL:安排在册居民安全转移 → 隔离外区额外抽热回路 → 停止主网持续供能 → 读取仪表确认彻底离线。
== 末日寒冬: 7/10
TOTAL 76 / 100
```

# Appendix D: full review, 失忆之夜 / 抢稿 / 末日寒冬 / 替身 / 乐队重聚 (2nd run, 12-21)

Source: production export `docs/handoff/official-20-topics-snapshot.json` + `sql/applied_20261204_overhaul_part2_podcast_film_music.sql` (written **part2:LINE**). Chapter blocks have no SQL row; cited as snapshot `章节ID/block key`. All items [LIVE] (content identical on master and r16-z25). None of the 12-07 drafts touch these five routes' stations (theme_fixes only fixes 9914701's `when` shape).

Same root cause as Appendix A/B: overhaul part2 rewrote station storyText/kit/hintLadder and chapter name/description only; chapter `blocks` still set up the pre-overhaul puzzles (sort / match / spelling / slider / mixing desk), and recaps/endings list answers the player never produced. hintLadder vs kit was checked station by station: aligned except 9914721 L2 and 9915137 fail reply (below).

## D1. Scores

| topicId | Route | City | Hook | Clarity | Puzzles | Ending | Verdict |
|---|---|---|---|---|---|---|---|
| 9913901 | 失忆之夜 | 南京秦淮 | 4 | 2 | 2 | 4 | Atmosphere and ending good; chapter recaps old puzzles; station 06 vs r08 plot contradiction; compass direction reversed in chapter |
| 9914101 | 抢稿 | 上海虹口 | 4 | 1 | 2 | 4 | Chapters and stations tell two mutually exclusive plots (year, place, method) |
| 9915101 | 末日寒冬 | 上海静安 | 3 | 1 | 2 | 2 | **Weakest of all 20.** Headcount, names, deadline and branch mechanics all contradict |
| 9914201 | 替身 | 上海长宁 | 4 | 2 | 2 | 4 | Best chapter prose of the set, but the core "who made the first cut" is no longer asked; compass reversed |
| 9914701 | 乐队重聚 | 西安雁塔 | 4 | 2 | 2 | 4 | Warm; all 6 deductions the chapters set up are gone; 《黄土地》 fact error |

## D2. Findings

### P0
- **D-P0-1 失忆之夜 9913928 史实错误**（part2:26）opt_1 fb「唐伯虎、郑板桥、吴敬梓、曾国藩等皆曾在此应考」。曾国藩湖南人，乡试在长沙，未在江南贡院应考。修：删「曾国藩」，与 lore08 一致。S｜high。
- **D-P0-2 乐队重聚 9914726 史实错误**（part2:154）storyText「早年陈凯歌执导、张艺谋掌镜的《黄土地》和《红高粱》」。《黄土地》（1984）为广西电影制片厂出品；《红高粱》张艺谋是导演不是摄影。topic desc 也把《黄土地》列为「留在西影路的银幕余温」。修：「除了张艺谋 1987 年在西影拍出的《红高粱》，1995 年西影厂还与香港彩星合拍了《大话西游》……」，desc 删《黄土地》。S｜high。

### P1
- **D-P1-1 失忆之夜 罗盘方向章节与 kit 相反**：章节 9913912 `t07`「用掌中罗盘对准东偏北的夫子庙大成门方向」；kit 9913926 bearing 115 ±30（part2:22），kit 自身 hint 写「东偏南（约 115°）」。照章节转到 ~64° 必失败，要看 kit 提示才能过。修：t07 →「用掌中罗盘对准东偏南（约 115°）的夫子庙方向」。S｜high（已抽查）。
- **D-P1-2 替身 罗盘方向矛盾**：章节 `l6-text`、`c2-end`「西偏北约 283 度」；kit 9914226 bearing 245 ±30（part2:128，hint「西偏南（约 245°）」）。283 不在 215–275 内。先现场核新华路走向，再统一两处。S｜矛盾 high / 正确值 med。
- **D-P1-3 失忆之夜 06 站与 r08 情节矛盾**：9913926 storyText「子时初刻，你提着一串铜钥匙离开仓房」，pass「你没有留在巷口等救火，而是径直朝夫子庙河岸走去」；r08（章节 9913913）「等你终于拔开门闩…你冲了进去，后来，你也没能离开那间仓房」，且锁门在「那天傍晚」，9913922 却是「子时初刻落闩」。修 pass：「罗盘稳住了。你记起来了——那一晚你没有走开，就守在侧门外，一遍遍喊‘再等一会儿’。」；r08「那天傍晚」→「子时初刻」。S｜high。
- **D-P1-4 失忆之夜 章节/终章回顾指向旧谜题**：9913911 `t03`「把…四幕先后理清」（现 PICK）；9913912 `t03`「楹联…四组数码」、`t05`「译出八字符码问句」（现 聚宝门 PICK、拍照）；9913913 `t01`、`ev09`「隔水析字」（现 口供 PICK、听歌题）；终章 9913914 `f07` 回顾「灯影回声…金陵第一园…梁景和」全没玩过；9913924 pass「簿背空缺的那两个字浮了出来」从不说是哪两个字。M｜high。
- **D-P1-5 抢稿 章节与站点两套剧情**：章节＝1931 初春、夜十点、书店、夕拾把九页稿拆开藏在街上；站点与 subtitle＝1933 深秋、凌晨两点、「编辑部案头」，9914122「十一点停电一刻钟…头版主稿被换成了空白铅版」，9914129 fb「在胁迫下调包了头版主稿」，opt_3 fb「夕拾…转移了三页真清样」。修：以章节为准，改 part2:36 subtitle 为「1931 虹口春夜…」，重写 9914121/22/27/29 storyText。M｜high。
- **D-P1-6 抢稿 终局指认的证据玩家从未拿到**：c3b08 三人口供要靠「99 号白墙、145 号六个拱、123 号半圆窗」定周砚；9914126 现在是「6 包×50」乘法题，9914125/9914127 只是拍照。修：9914126 恢复数拱（复用 qa TYPE 或 slider），9914129 fb 用街景破绽论证。M｜high。
- **D-P1-7 抢稿 9914130 同站自相矛盾**：storyText「我到现在也没把印刷所地址交出去」vs branch「我到现在也不知道新印刷所在哪」；storyText「东边天际泛起一丝青白…只剩最后四十分钟」vs branch「天边还是黑的」、c3b13「离五点开机还有两个多钟头」。修 storyText：「他手指发抖：‘我骗了你们，可有一件事是真的——我到现在也不知道新印刷所在哪。’天边还是黑的。」S｜high。
- **D-P1-8 抢稿 两首藏头诗打架**：c2b02 两行诗藏「左联」，9914124 storyText 四句诗藏「朝花夕拾」，c2b13/c3b12 回顾仍写「砖缝里的‘左联’」。删 c2b02 两行或回顾改「朝花夕拾」。S｜high。
- **D-P1-9 末日寒冬「三十八人」指代相反**：9915132 林岚语音「只批了三十八人的内区保底指标」（part2:98）、9915129「优先封存内区三十八人名单之外的所有」（part2:92）；章节是全区 38 人（c5end「让三十八个人都暖起来」、e1b01「全区三十八人，一个没少」），9915137 kit 自己也是「内区 24 人与外区 14 人同归 38 人统一名册」。修：站点统一「内区二十四人」。M｜high。
- **D-P1-10 末日寒冬 人名混乱**：站点「总工程师林岚」（part2:96、98）在章节里是「总工周启明」，「许岚」是许遥的妹妹；9915131 pass 说林岚「签署抽热指令」，c1o6 里 E-17 盖的是顾闻舟的章。林岚→周启明，签字人→顾闻舟。S｜high。
- **D-P1-11 末日寒冬 窗口时限两套**：标题/站点 05:40，章节 c1o7、c5end、c7end 06:00；c7open「凌晨 05:40，距离维护窗口关闭只剩最后二十分钟」，之后站点时间又回到 05:25。统一 05:40，c7open 改 05:20。S｜high。
- **D-P1-12 末日寒冬 不存在的系统和分支**：章节写「任选两处」「只够奔赴一处」「18 格背包」「保温储备」「口粮结算」，e2b01「六格硬通货」、e3b01「七格耗材」；实际是线性站点，pass 把三处全串起来（9915129 pass「先去西侧林带哨位」），没有任何库存 kit。终章 9915165「沉默的城市」可能无法到达（branch 4 选项、无超时出口，med）。M｜high。
- **D-P1-13 末日寒冬 时间轴/求救人不一致**：c1end「03:21 复用 03:10 旧采样、03:17 断崖」vs 9915121 pass「两小时前的预录带」；9915122「03:15 起」vs 9915124「02:55 抽热、02:30 冻裂」；c4open 许遥在梅园呼救 vs 9915128「外区三号巡检组」（改「……我是许遥……盖章原表在我怀里……」）。S｜med–high。
- **D-P1-14 替身 核心悬念不再出题**：`l1-text` 排通告、`l3-text` 连线、`l4-text`「从胶片字池里把这四个字拼出来」、`l5-text` 分片盒、`l7-text`「发它的人，是谁？」现全为光替/SIFF 年份/拍照/听歌题，`c3-end`「特别鸣谢：…认出第一刀…」成空话。修：至少把 9914227 换回「5 月 3 日留言是谁发的」（许禾／陶然／贺闻／你），《葬心》听歌题挪 9914224。M｜high。
- **D-P1-15 替身 人物设定矛盾**：9914221 storyText/desc「剪辑师陶然」，章节里陶然是场记、贺闻是「一人剧组」；storyText「‘替身’‘试光’‘场记’三栏全签着…许禾」、fb「就像这部片子里的许禾」把许禾说成替身（玩家才是）；9914228 说 0.9 秒是「许禾…诚实地停顿」，章节里是陶然俯身捡笔。修 9914228：「那 0.9 秒被剪掉的空白其实不是失误——是陶然弯腰捡笔时，没说完的那一口气。」S｜high。
- **D-P1-16 乐队重聚 章节布置的推理全不存在**：c1b02 排 4 份歌单、c1b05 连四拍、c2b02 ABCD 排序、c3b02 步数滑块、c3b05 调音台取消静音、c4b02 点出「临时协调员」，现全是冷知识题；5 个结局 `deep-e*r` 都写「从四份‘最终版’里认出《新建文档7》……」。修：恢复旧 kit，或改为叙述（「我对着时间戳排了一遍：三个人都点过确认、之后也没人撤销的，只有《新建文档7》。」）。L｜high。
- **D-P1-17 乐队重聚 远程角色「在场」**：阿柴在仓库、另两人在外地（c1b01n），可 9914727「阿柴把四份歌单摊在吉他箱上」、pass「三个…老队友已经调好音在等你了」；9914723「三个人站在水塔底下争执…甩下一句‘那算了’」（章节里那天没人到场，「那算了」是群聊发的）；9914726 pass「空出来的第二拍…是吉他手故意留给呼吸」（章节里是姜栀人声轨被静音）。修 9914727 pass：「暗号对上，灯廊暖光亮起。群语音里三个人都没挂，在等你开口。」M｜high。

### P2
- 描述里程与数据不符：抢稿写 1.2km 实 0.62；末日寒冬 2.2 实 1.53；替身 1.4 实 0.70；乐队重聚 0.9 实 0.40。S｜high。
- 末日寒冬 9915137 fail「回想一下‘地下方舟’章节简介里提到的隔门变化」——章节简介玩家看不到；改「回读终端屏幕上的方舟预案」。S｜high。
- 乐队重聚 9914721 hint L2「片尾那句‘妹妹你大胆地往前走’」——歌在片中段（med）；黑撒 fb「2007 年成立」通常说 2003（med）；张楚 fb「生于湖南」与题干「西安籍」自相矛盾（med）；「一墙之外就是西影厂」待核（low）。
- 失忆之夜 9913928 storyText「夫子庙前人如海，江南贡院考天下」无出处，建议删（med）。
- 抢稿 c3b05「六条…一个要记牢的年份」「稳住三秒」vs storyText 4 个词块、无年份、kit 2 秒；c3b12「倒着读出的 1911」。9914129 opt_1「年轻伙计」vs 章节「临时抄稿人」；9914123「墙脚电表箱缝里摸出」会诱导真去掏电表箱，改「在墙脚摸出」。
- 替身 9914225 被三份 SQL 写过（part2:126、`applied_20261204_audio_quiz_example_9914245.sql:8`《花样年华》、`applied_20261204_local_shanghai_audio_quiz_9914245.sql:9`《天涯歌女》）；重放顺序一错就回到香港题材（违反在地铁律）。desc 称《葬心》（1992《阮玲玉》主题曲）「老上海银幕金曲」不准，改「致敬老上海的银幕金曲」。
- 人称不统一：乐队重聚章节「我」、站点「你」。
- 英文草稿 `draft_20261209_content_en_official_3.sql` 会把上述矛盾一并翻成英文；中文修完再出英文。
- Legacy hint1/hint2/answerReveal 与 kit 不符（经 `flow-walk.js` 完成卡对玩家可见，见 P0-1）：9913922/24/25/26/27/28/29；9914122/23/24/26/27/28/29；9915121–29、9915131–35、9915137–39；9914221/23/24/25/26/27；9914721/22/23/25/26/27。

## D3. Weakest: 末日寒冬 9915101 — two worst passages

**① 章节 9915113 `c3open`（snapshot）原文：**
> 成都北路高架方向卷来新一波冻雨，气温跌破零下 29°C。园子边缘的山海关路配给站、石门二路维修站与东北转角后勤箱，还各有一批尚未冻死的应急物资。\n寒夜行动额度有限：在三处补给点中任选两处即可推进（若继续扫荡第三处将占用机动额度）。留心 18 格背包上限——每份燃料占 2 格。

**改写：**
> 成都北路高架方向卷来新一波冻雨，气温跌破零下二十九度。园子边上还剩三处没冻死的补给点，你得一处一处过：
> 山海关路配给站只剩三件封好的装备，背囊只装得下一件，带什么你自己定；石门二路维修站的分控屏还在闪报错，得有人去读；东北转角的后勤箱旁，要给电台回一张东北象限平安照。
> 风越来越硬。先去配给站。

**② 站点 9915132 storyText（part2:98）原文：**
> 东南侧避风区里的公共供暖炉只剩微弱余温。你点开刚解密的语音附件，里面是总工程师林岚冷静到近乎疲惫的声音：“上面只批了三十八人的内区保底指标。我拦不住主网抽热，只能把 BP-2 旁路阀写成维护窗口隐藏项——如果凌晨五点四十之前，有人冒着零下 28 度走完整个静安环线，就由他来决定要不要推翻这份名单。”

**改写（统一周启明 / 内区 24 人·全区 38 人 / 05:40）：**
> 东南侧避风区的公共供暖炉只剩一点余温。你点开刚解密的语音附件，先是一声咳嗽——是周启明。
> 「E-17 是顾闻舟签的，表上只保内区二十四个人。我拦不住主网抽热，只能把 BP-2 旁路写进维护窗口的隐藏项。五点四十之前，要是有人顶着零下二十八度把整个环线走完、自己把账算清，就由他来定：这张表上，该是二十四个人，还是三十八个。」

配套：9915131 pass →「就在顾闻舟签下 E-17 的同一分钟，周启明在底层代码里埋下了 BP-2 旁路豁免口。」；9915132 hint/选项「林岚」→「周启明」、「三十八人名单」→「二十四人名单」；9915129 →「内区二十四人名单之外」；end_sunrise →「二十四人名单作废，三十八个人一个没落下」；c1o7/c5end/c7end「六点」→「五点四十」。

# Appendix E: full review, 迟到情书 / 七封信 / 爷爷的画 / 旧物罢工 / 一猫三主 (2nd run, 12-21)

Source: snapshot + `sql/applied_20261204_overhaul_part3_casual_stroll_couple.sql` (written **part3:LINE**, one template per line). All items [LIVE].

Same root cause (chapter blocks never rewritten). Two 12-07 drafts would partly repair it: `draft_20261207_stopgames_content.sql` + `draft_20261207_stop_copy_fixes.sql` restore the original game type at 14 stations (9913322/28/29, 9913622/23/25, 9914023/27/29, 9914324/25, 9914622/26/27) and rewrite their answer_reveal; ~20 mismatched stations (compass/slider/branch/photo) remain even then. Whether they are live is unknown (one read-only query). hintLadder vs kit: all 39 kit stations aligned; factual errors inside ladders/replies flagged below.

## E1. Scores

| topicId | Route | City | Hook | Clarity | Puzzles | Ending | Verdict |
|---|---|---|---|---|---|---|---|
| 9913301 | 迟到情书 | 天津解放北路 | 4 | 2 | 2 | 4 | Strong archive tragedy; its deduction spine (columns, manifest, seven rays, 012) replaced by trivia |
| 9913601 | 七封信 | 上海外滩—苏州河 | 5 | 2 | 3 | 4 | Best story of the set (1949 post office); stations give each postcard different content from the chapter |
| 9914001 | 爷爷的画 | 杭州御街—吴山 | 4 | 2 | 2 | 4 | Lovely premise; ending clues never played; two factual errors |
| 9914301 | 旧物罢工 | 上海武夷路 | 4 | 2 | 2 | 5 | Best chapter writing and endings; every promised puzzle removed; recap lists six things never done |
| 9914601 | 一猫三主 | 上海徐汇 | 4 | 2 | 2 | 4 | Warm, well paced from ch2; station text names the wrong person moving away |

## E2. Findings

### P0
- **E-P0-1 爷爷的画 9914024 答案与史实及本路线 lore 相反**（tpl 9914044，part3:71）正确项「把‘戒欺’‘真不二价’等大字直接刷在显眼外墙上…向全城公开亮出诚信底线」；本路线 c1b16：「店堂里另挂着一块「戒欺」匾…这块匾朝着店里的伙计，不朝顾客。」修：题干「胡庆余堂门内那块「戒欺」匾，为什么朝着店里伙计、而不是朝着顾客？」，正确项「它是写给自家人的规矩：药关人命，先管住自己不欺人」；storyText 同步。S｜high。
- **E-P0-2 爷爷的画 9914029 城隍山因果说反**（tpl 9914049，part3:81）fail「想想吴山山顶最标志性的那座高阁叫什么名字，山也就跟着叫什么山」，L1 与 opt_3 fb 同。城隍阁约 2000 年新建，山名来自供奉周新的城隍庙。fail →「山上供着明代清官周新，杭州人奉他为一城的守护神——那种神叫什么？山就跟着叫什么。」；L1 →「名字来自山上供奉周新的城隍庙（今天山顶的城隍阁是 2000 年前后新建的）。」stopgames 草稿把此站换成 hangman，需复查其文案。S｜high。
- **E-P0-3（降为待核）七封信 9913623「海关大钟与大本钟出自同一家英国制造商」**（tpl 9913643，part3:46，kit+ladder+storyText）常见资料只说按大本钟式样在英国制造。改「按伦敦大本钟式样在英国定制」，或上 stopgames 排序+stop_copy_fixes。S｜med-low。

### P1
- **E-P1-1 一猫三主 搬家的人写错**：c2b10 与三个结局：小苏搬去松江，猫是陆眉的；9914625 storyText（tpl 9914645，part3:125）「原本在永嘉路住得最久的街坊陆眉要搬家了」；9914628 nodeDesc/questionName（part3:130–131）「替即将搬家的陆眉」。修 storyText：「…胖猫根本没丢，正在陆眉家沙发上打呼；真正要走的是小苏，她周六就搬去松江，大家不好意思直说舍不得，才借着"找猫"在墙上隔空喊话。」9914628 陆眉→小苏。S｜high（已抽查）。
- **E-P1-2 旧物罢工 9914322 钟的抱怨说反**（tpl 9914342，part3:96）章节：钟快 17 分钟、被怪害人迟到；站点：「你们人类总嫌我走慢了，其实是我替你们多留了五分钟懒觉」。修：「你们人类总说我害人迟到，其实我天天快十七分钟，是替你们早到！」S｜high（已抽查）。
- **E-P1-3 爷爷的画 9914021 相遇时城门还没有**（part3:65）storyText「年轻时他和奶奶常在门洞下躲江南的阵雨」；c1b02/c1b04：城楼早拆、2002 年重建。修：「旧信里写，那年这座城楼早拆了，他在空路口边的屋檐下躲雨，遇见了奶奶；如今楼照原样盖了回来，脚下仍是南宋御街的走向。」S｜high。
- **E-P1-4 爷爷的画 9914031 楹联朝代**（part3:85）「清代名联」vs c3b08「相传出自明代徐渭之手」。改「相传出自明代徐渭的名联」。S｜high。
- **E-P1-5 一猫三主 9914627 年份位置**（part3:129）fail「在‘步高里’三个字的上方」vs c3b02「下方，和 CITE BOURGOGNE 并排」。改「抬头看"步高里"三个字下方、和法文 CITE BOURGOGNE 并排的那四个数字。」S｜med。
- **E-P1-6 七封信 站点与章节对明信片内容说法不同**：9913621（part3:42）卡 1「留声机总放着这支曲子」vs c1b02a 十七岁学徒给母亲的电报；9913626（part3:52）卡 6 只写「大门平安」vs c2b06b 无署名长条求照片；9913623 卡 3 大本钟冷知识 vs c1b07 分拣师傅给孙子的字条。各站 storyText 改为引用章节原文。M｜high。
- **E-P1-7 迟到情书 章节宣布玩家没推出的结果**：c3b06「第54个人，沈泊，四十一岁」（c3b04-list 60 人名单里有两个沈泊 41/27，但 9913329 问的是冬季邮路）；c4b03 依赖「对应七道光的七个字」「五点」信号，只在 legacy hint 里；9913322 说落款画「小圆圈」，c1b01 说落款被海水洗掉。改写见 E3。M｜high。
- **E-P1-8 爷爷的画 结局引用没玩过的线索**：c1b19、c3b09、e3b01 引「写着 TEA 的纸条」「一百只纸鸦」「这下扯平了」《湖山图画》；对应站是御街冷知识、戒欺、拍照、分支；c3b05「替爷爷数出画名」后直接进结局分支。修：9914031 加 qa TYPE 取右联第 4/5/10/11 字（答案 湖山图画），或改 c3b05 让玩家从柱上读出画名。M｜high。
- **E-P1-9 旧物罢工 c3b14 回顾六件没做过的事**：「循着东北窗台的微光…顺好…更新年表…挑出两份…新工作…亲手写下…落款——罗准」，站点只有冷知识/分支/拍照，仅 9914327 pass 揭出罗准。按实际玩法重写或恢复谜题（stopgames 恢复 9914324 sort、9914325 classify）。M｜high。
- **E-P1-10 结局路由可能不按选择**：5 个终局分支（tpl 9913351、9913648、9914051、9914348、9914648）选项不带 `ADD_TAG`；9914616 `e3-gentle-echo` 的 `when` 是数组（对所有人可见）。`draft_20261207_theme_fixes.sql:17–21,155–175` 两处都修了——建议随 P0-1 一起上线。M｜med。
- **E-P1-11 音频版权**：9913621《四季歌》（贺绿汀 1999 年逝世，保护至 2049）、9914327《繁花》OST（2023）。付费产品需确认授权。S｜med。

### P2
- 9913622 pass（part3:44）引「平安抵沪勿念」——玩家从未解出。
- 9913625（part3:50）「白色群像」vs c2b03「青铜群像」（倾向青铜，low-med）。
- 9913329 opt_1 fb（part3:29）把冬季陆路邮政归大清邮政；路线 lore 是 1878 海关试办邮政（大清邮政 1896）。改「海关（后来的大清邮政）」。med。
- 9914026（part3:75）「辛弃疾、陆游当年都在这一带眺望过江山」无出处，改「宋人常在这一带登高望江」。low。
- 9914325（part3:102）「拉毛水泥墙（鹅卵石/水泥拉毛）」——鹅卵石不是拉毛，「吸音」存疑；只写「水泥拉毛墙」。
- 9914623（part3:121）「石箍门」是石库门名源的说法之一，加「一种流行说法是」。
- 第一站前必读文字过长：七封信 ch1 ≈1,160 字；旧物罢工 ≈1,430；一猫三主 ≈1,380——作为「轻松逛街」线偏重。合并 c1b01b–c1b01h（9913601）、c1p02–c1p09（9914601）为 3–4 块。
- 9914625 pass「路上再顺带解开…」但下一站同点。
- Legacy hint 不符（经完成卡可见，见 P0-1）：9913321–31 全部；9913621/22/23/24/25/27；9914021/23/24/25/26/27/28/30/31；9914321/22/24/25/26/27；9914622/23/24/25/26。

## E3. 迟到情书 9913301 — two worst passages

**① 章节 9913313 `c3b01` 原文：**
> 核对单第三页，老编目员只写了三步：「先在四行储蓄会数清顶层那排窗、分清档案与暗号，再到151号补回卡的抬头，最后摊开整本航客册。」

三步都不存在（站点是 北四行 PICK、麦加利 PICK、冬季邮路 PICK）。**改写：**
> 核对单第三页，老编目员只写了两句：「先去147号，认认他当年最羡慕的那几家华资银行；再到151号麦加利门口歇口气，我把航客册的补记念给你听。」
> 她又补了一句：「他为什么没上岸，补记里有人记着。」
> 我想起第一段信里那句「等我回去」。船都已经开到天津河口了，怎么会没有登岸？

配套 c3b06 开头改「老编目员把航客册第六行圈出来发给我：自右数第四格，沈泊，四十一岁。」（由「推出」改为「被告知」）；c3b04-list 名单删去或改为可选阅读。

**② 站点 9913322 storyText（tpl 9913342，part3:15）原文：**
> 信纸第二段笑着写道：「我不敢在信封上写大名，怕同事拿我打趣，就照着正金窗间那块方方正正的饰板，画了个小圆圈当落款。」…其实百年前在天津盖银行大楼，建筑师选花岗岩配古典柱廊，可不光是为了好看。

（与 c1b01 落款被海水洗掉矛盾；「照着方方正正的饰板画小圆圈」不通；小圆圈之后不再出现。）**改写：**
> 信纸第二段写得有点不好意思：「我不敢在信封上写大名，怕同事拿我打趣，落款只画了个记号——你认得就好。」
> 隔着马路细看80号立面：青灰色花岗岩墙面压得很稳，一二层窗间嵌着金色饰板，百年风雨也没让它们走样。百年前在天津盖银行大楼，建筑师偏爱花岗岩配古典柱廊，可不光是为了好看。

（若 stop_copy_fixes 上线，它第 6 行会重写此 storyText，只采纳本改写的落款句。）

# Appendix F: carol 圣诞颂歌 (9920001–9921601), 2nd run 12-21

Live state, by SQL run order: `xmas-routes-20261212-applied` (07:35) → `xmas-script-20261212-applied` delete+insert (10:27, so the script supersedes routes for 9921101/201/301/501) → `xmas-routes-20261213-applied` part-1 (every tree stop becomes 「自己找一棵树」), part-2 (Shanghai finish → 兴业太古汇), part-3 (end date 01-03), part-4 (named final tree per finish), part-5 (covers/distances) → `xmas-narration-20261213-applied` (adds `voice` only; MD5 guards prove text unchanged). All items **[LIVE]** and time-critical: the route sells until 01-03.

**Shared vs per-city.** All 16 scripted topics carry the same 6 chapters at the same lines of every `part-NNb1` file (L15/19/23/27 = ch1–4, L31/35 = two endings). Differences: ch2 `t082` 「毕业照」 variant (9920201/401/501, 9921301/401/501); ch3 `t010` drops the photo sentence in 2-stop routes (9920901, 9921001, 9921101, 9921201); 9921401 has two extra tree inserts (ch2 `t047`, ch3 `t063`). City-specific text = topic description, stops, templates, node-block placement. Stops are photoCheck RECORD + the final branch, with no hint1/hint2/answerReveal, so P0-1 does not apply. The known 「tree card tap」 issue is skipped.

## F1. Pacing of the shared story

| Chapter | Text chars | total_time | Stop placement |
|---|---|---|---|
| 1 马利的鬼魂 | 11,903 | 48 min | only at the very end |
| 2 过去之灵 | 10,876 | 44 min | none, except 4–5-stop routes at char 6,176 |
| 3 现在之灵 | 11,170 | 45 min | char 1,863; 5-stop routes also at 9,026 |
| 4 未来之灵 | 6,741 | 27 min | final tree + choice at end |
| Endings | 562 / 671 | – | – |

About 3 h of story against 9–80 min of walking. The description says so (「故事约 3 小时，比走路长，可以找个暖和的地方坐下来听」). Still, a 3-stop route makes the player listen 48 min at the start before the first tree, and the 2-stop routes have a ~2 h gap between trees. Only 天津 9921401 (7 stops) is paced for walking.

## F2. Findings (all [LIVE])

### P1
1. **Crude or sexual asides in paid narration** (ch1 L15, ch2 L19 of every b1 file; verified in all 16). Examples:
   - ch1 `t123` 「被我自己意淫出来鬼魂永久迫害」
   - `t151` 「吗的我受苦受得最厉害」
   - `t125` 「（这个马利实在太丑了 ）」
   - `t118` 「阳气很重…鼓风机」, `t146` 「物业…罚款200」
   - ch2 `t027/t029` 「戴上绿色帽子」 (in Chinese this means cuckold), `t084` 「广场舞」, `t129` 「前男友」

   These are in the owner's own reading script, so they may be intentional humour. But 「意淫」 and 「吗的」 in a couples and family Christmas product are a brand and WeChat-review risk, and the narration audio probably speaks them aloud. Fix: confirm intent with the owner, then rewrite (passage A in F4). Effort S text, M if re-recording. Confidence high (text verified).
2. **Duplicated passages (two translations stitched together).**
   - ch1: `t161–t163` repeated by `t165–t167`, with a lone 「“」 block at `t164`; `t043` repeats `t033`'s threat at the nephew (Dickens has 「再见」); `t091` sits inside `t092`; `t176` repeats `t175`.
   - ch3: `t029` is a stub copy of `t022` with a literal 「……」; `t056` repeats `t055`.
   - ch4: `t094/t095` repeated by `t096/t097`.

   Fix: delete the second copies. S | high.
3. **Name errors.**
   - Fan's name 小芳 replaces Ebenezer at Fezziwig's ball (ch2 `t077`, `t079`, `t087`), so the sister appears at the warehouse dance.
   - Dick is 瑞克 in `t077` and 迪克 in `t079`/`t081`.
   - Tiny Tim is 小丁姆 13× in ch3 but 小提姆 in ch4 (`t069`, `t073`).
   - 马利 is misspelled 马力 in ch1 `t084`.
   - Belle is 贝儿 (ch2 `t125`) vs 贝尔 (ch2 description).
   - Bob is 「书记员」 everywhere but 「罗伯特」 in `t051`, and 水槽 vs 水箱.
   - Scrooge→万斯 is clean.

   S | high.
4. **Broken pun after the rename**, ch3 `t013`: 「一个礼拜只挣十五个“书记员”；…十五个和他大名相同的东西」 (Dickens's "fifteen Bob"). Rewrite: 「你想想看！书记员一个礼拜只挣十五个先令，可这位‘现在圣诞节之灵’偏偏祝福了他这四间房的小屋！」 S.
5. **Tiny Tim's fate is never resolved.** ch3 `t041` asks whether he will live and ch4 `t069–t080` mourns him, but neither ending (L31, L35) mentions him, and 「上帝保佑我们每一个人」 never returns. Add to `e001` of both endings: 「小丁姆没有死。万斯成了他的第二个父亲；那年圣诞，小丁姆又举起杯子说：‘上帝保佑我们每一个人！’」 S | high. This is the emotional payoff of the whole book.
6. **The final stop's pass reply points to a 「下一站」 that doesn't exist.** The replies rotate mechanically: 「收好啦。下一站在前面…」 / 「好，往下一站走吧…」. Finish templates are in `sql/xmas-routes-20261213-applied/part-1-find-trees-shopping-routes.sql` L9, 25, 43, 59, 77, 97, 112, 128, 144, 158, 172, 185, 199, 219, 244, 262. Fix: 「最后一棵树收好啦。站在它跟前，听完最后一段吧。」 S | high.
7. **No walking directions between stops.** Every mid stop says 「这一段没有指定的树…」 and the fragment 「找个暖和的地方坐下来听吧」. The route lives only in the topic description and the map pins. Add one line per stop to `fragment_text`, e.g. 「听完往东走到嘉里中心一带，路上找下一棵」. M | high.
8. **Macau tip pasted into the wrong routes:** 「建议：17:00 出发，前地亮灯后转路氹」 (part-1 L104, L120, L136). 9920501 and 9920601 are entirely in Cotai, and 9920701 *ends* at 前地. S | high.
9. **Trees come down before the 01-03 end date, warned only at the stop.** 青岛 finish 「大树展到 12 月 31 日」 (part-4 L26); K11 「展到 1 月 2 日」 (L8). Fallbacks exist (「别的圣诞树也算」, `fallback:pass`, `allowSkip`). Add to each description: 「部分商场的树 12 月底就撤，找不到大树，拍任何圣诞装饰都算。」 S | high.
10. **Gated finish trees:** 天环 「关注天环小红书即可入场」 (part-4 L22) and 大仟里 「每 15 分钟放一批人进去拍」 (L20). Following an account is close to the no-staff, no-purchase rule. Point to an outside or free view first. S | med.
11. **北京 9920801 finish has no big tree** (L16: 「大树在你刚走过的南区」), yet the ending says 「我们也走到了故事的最后一棵圣诞树」. Move the finish to 南区. M | med.
12. **9921601 上海愚园路 is a loose end.** It is listed client-side in `chengyinhub-xcx/pages/play/utils/xmas-topics.js:4`, but absent from the 12-12 script, `part-17-final-check.sql` and `applied_20261213_xmas_sale_open.sql:4`, and skipped by the 12-13 range `BETWEEN 9920001 AND 9921599`. If it exists in the database, it still has the 12-10 seed copy (`xmas-seed-parts-20261210/part-02.sql:73-80`): 「愚园路 → 愚园路 → 愚园路」, and 「南京西路的橱窗更亮」 (wrong street). Confirm with one read-only query that it is unlisted. S | med.

### P2
- Unclosed or stray quotation marks: ch1 `t106/t114/t117/t131/t137/t154`; ch2 `t054`, 「。。」 in `t122`, 「，；」 in `t064`; ch3 `t099`; ch4 `t053`.
- ch2 garbles: `t064` 「女孩拿出…酒」 (in Dickens it is the schoolmaster); `t080` the inserted tree sentence breaks the 「一、二、三」 count; `t113/t114` 「在言语中，没有」 no longer answers the changed question.
- ch4: 「床上的蚊帐」 (`t046/t047`) vs the description's 「床帷子和衬衫」; 「一根圣诞树」 → 「一棵」 (`t101`).
- The 5-stop `t082` variant reads clumsily (「仿佛时间定格在毕业照的那天…就拍照一刹那的功夫…把地毯上打扫过了」).
- ch3 `t072` says 「就拍下来吧」, but the 2- and 3-stop routes have no stop there.
- Promises that no longer hold: ch1 `t180` 「比万斯那天错过的那棵还要亮」 (it is now any tree the player finds); endings 「明年的今天，它还会在这里等你」 (temporary mall trees).
- Stale titles and tips: 成都 (L201/207) 「星光树到时光旅行者」; 深圳宝安 (L173) 「星光街到星愿树」 vs 「壹方城L1星辰街」; 深圳福田 (L160) 「屋顶花火」; 西安 SKP (part-4 L30) 「大树 12 月 17 日亮相」.
- Doubtful facts: 威尼斯人 「东广场大本钟旁」 (the Big Ben replica is at 伦敦人, med); 「18:00 亮灯后看光影秀」 on all 4 Hong Kong routes, though 幻彩咏香江 is at 20:00 (low–med).
- Data hygiene: choice templates keep old `usage_location` values (「北苏州路470号」, 「亮马河畔」, 「Koala one Coffee」); 天津 9921421/22/25 have a NULL fragment.

## F3. Scores (puzzles = the photo tasks; the shared script caps clarity at 2)

| topicId | City · route | Hook | Clarity | Puzzles | Ending | Verdict |
|---|---|---|---|---|---|---|
| 9920001 | 上海 静安寺→兴业太古汇 | 4 | 2 | 3 | 3 | Finish fixed; script needs cleanup |
| 9920101 | 香港 中环 | 4 | 2 | 3 | 3 | 22 m finish tree good; light-show tip doubtful |
| 9920201 | 香港 湾仔–铜锣湾 | 4 | 2 | 3 | 3 | 4 stops, better rhythm |
| 9920301 | 香港 西九–海港城 | 4 | 2 | 3 | 3 | Long walk, fine |
| 9920401 | 香港 尖沙咀–K11 | 4 | 2 | 3 | 3 | K11 tree ends 01-02 |
| 9920501 | 澳门 路氹西 | 4 | 2 | 3 | 3 | Wrong 「转路氹」 tip; 大本钟 doubt |
| 9920601 | 澳门 路氹东 | 4 | 2 | 3 | 3 | Wrong 「前地亮灯」 tip |
| 9920701 | 澳门 新口岸–前地 | 4 | 2 | 3 | 3 | Tip contradicts finish |
| 9920801 | 北京 三里屯 | 4 | 2 | 2 | 2 | Finish has no big tree |
| 9920901 | 深圳 福田 | 3 | 2 | 2 | 3 | 2 h gap; stale title |
| 9921001 | 深圳 宝安 | 3 | 2 | 2 | 3 | 星光/星辰 mismatch; batch queue |
| 9921101 | 广州 天河路 | 3 | 2 | 2 | 3 | Must follow an account for the final tree |
| 9921201 | 成都 春熙路 | 3 | 2 | 2 | 3 | 0.6 km vs 3 h; stale tree names |
| 9921301 | 青岛 香港中路 | 4 | 2 | 3 | 2 | Final tree gone after 12-31 |
| 9921401 | 天津 滨江道 | 4 | 2 | 4 | 3 | Best paced |
| 9921501 | 西安 南门 | 4 | 2 | 3 | 3 | Stale 12-17 note |
| 9921601 | 上海 愚园路 | – | – | – | – | Not in any 12-12/12-13 SQL; check if live |

## F4. Two worst passages (shared script, all 16 routes)

**A. ch1 `t123` + `t125`** (`part-NNb1` L15), verbatim:
> “好吧！”万斯把牙签放到嘴巴里回答说。“我只要把这根牙签放到我的胃里去，我这后半生就会被我自己意淫出来鬼魂永久迫害。牙签的材质决定鬼魂的数量和迫害强度……”
> …
> 万斯双腿一软直接跪下，双手盖住了自己的脸。（这个马利实在太丑了 ）

Rewrite:
> “好吧！”万斯说着，把牙签往嘴里一叼，“我只要把它咽下去，下半辈子就得天天被一群我自己想出来的小鬼缠着。胡说八道，我跟你说，全是胡说八道！”
> …
> 万斯双腿一软，扑通跪了下去，两只手死死捂住了脸——那副下巴耷拉到胸口的模样，他实在不敢再看第二眼。

**B. ch2 `t077` / `t079` / `t087`** (L19), verbatim:
> “唷嗬，嗨！小芳！万斯！还有那边的瑞克！一起过来！”
> “唷嗬，我的孩子们！”费昔威说。“今儿晚上不要再工作了。圣诞节前夜嘛，迪克。圣诞节嘛，小芳！……”
> …直到这时，当他从前的自己和小芳两人的快乐脸儿转过去的时候，他才记起那幽灵来…

Rewrite:
> “唷嗬，嗨！万斯！迪克！都过来！”
> “唷嗬，我的孩子们！”费昔威说，“今儿晚上不干活了。圣诞前夜嘛，迪克！圣诞节嘛，万斯！快把护窗板都上起来！”老费昔威响亮地拍了一下手，“说干就干！”
> …直到这时，当他从前的自己和迪克两张快乐的脸转过去的时候，他才记起那幽灵来…

Also change `t078` 「他的师兄弟」 to 「他的师兄弟迪克」 so Dick is introduced.

Fixing the text means re-recording the affected narration blocks and regenerating the narration MD5 guards.
