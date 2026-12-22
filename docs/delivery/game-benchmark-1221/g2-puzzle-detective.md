# G2 · Benchmark of puzzle, detective and escape games for 城瘾 kits

> Researcher: cloud lane game-benchmark-g2 · 2026-12-21 · read-only research. No code, configuration, production or deploy changes.
> Scope: 14 games plus real-world escape rooms and puzzle hunts (16 studies in total), compared against the `chengyinhub-xcx/pages/playkit` kits and the `pages/play` route runtime.

## 0. Executive summary

**Summary in one sentence:** 城瘾 already has the hard part of a detective game: answers are judged only on the server, the answer key never reaches the client, there is a near-miss reply table, a server-side hint ladder and a clue gate on accusation. What it lacks is the **verification shapes** and **cross-stop deduction structures** that make Obra Dinn, Golden Idol and Outer Wilds feel brilliant. Each gap can be closed with a small extension to an existing kit. None needs a new engine.

**Main findings**

1. **Verification is binary everywhere.** Sort, classify and match deliberately return only "all right / not all right" (`playkit-sort/index.js:7-8`), which is correct anti-brute-force thinking. The best games add one more bit without leaking position:
   - Golden Idol's "**two or fewer wrong**" signal.
   - Obra Dinn's "**confirmed only in sets of 3**" rule.

   Both can be added to `AdvancedActionJudgement` as an option on the multi-slot kits.
2. **The accusation kit is single-slot.** `playkit-accusation` reuses `SUBMIT_QA {optionId}`, so with 4 suspects and `maxTries = optionCount − 1` (`playkit-qa/index.js:76-80`), guessing always wins eventually. The best games make the accusation a **multi-slot statement**: who + how/means + why/motive (Obra Dinn's fate triple, Golden Idol's sentence), or **statement × evidence** (Ace Attorney). This is the biggest single upgrade to the feeling of "deduction".
3. **Clues carry over between stops but are never *used* as input.** Backpack clues and `passText` evidence cards (`pages/play/utils/evidence-cards.js`) are shown as sticky notes on the accusation board but are not *presented* or *placed*. The best games turn collected words or evidence into the answer vocabulary: Golden Idol's word bank, Ace Attorney's Court Record, Outer Wilds' ship log.
4. **Our hint system is already better than most games'.** It has a server ladder of `TEXT / IMAGE / LETTER / DIGIT / ANSWER / SKIP / POOL_TRIM` with costs and free quotas (`pages/play/utils/play-help-panel.js`), plus the 100→70→40 score cap (`PuzzleScorePolicy.java`). What is missing:
   - **Topic categories** (Rise of the Golden Idol): "who / where / why" before nudge → stronger → answer.
   - A **"hint available" moment** driven by time or wrong answers (The Room). The ladder is always shown or always hidden, which wastes the moment when a player is stuck.
   - **Earning hints by walking** (Layton hint coins found in the environment).
5. **Cooldowns are only enforced on the client.** The server clamps `mistakeCooldownSec` to 0–15 and forwards it (`AdvancedGameRuntimeServiceImpl.java:3689-3691`), but does not enforce it. A puzzle-hunt-style rate limit (MIT Mystery Hunt 2022: 5 wrong guesses in a short window → 5-minute guess lock) on the server is the matching anti-brute-force piece. This touches judging, so it is Ask-first.
6. **Real places are under-used as answer *content*.** Compass, photocheck and scan prove *presence*. Witness-style environmental puzzles, Tunic's "Holy Cross" and Riven's world-taught number systems turn the street itself into the puzzle: a sequence of headings, a number read off a plaque, a sightline. This is 城瘾's unique advantage over every game studied here.

**Top 10 recommendations** (details in §4)

| # | Recommendation | Effort | Type |
|---|---|---|---|
| 1 | Multi-slot "deduction statement" accusation (who + how + why), batch-verified | M | upgrade accusation + new action |
| 2 | "≤N wrong" closeness feedback option for sort / classify / match / hangman | S | upgrade judgement |
| 3 | Route deduction board / word bank: clues collected at stops become answer chips | L | **new kit A** |
| 4 | Topic-categorised hint ladder plus a "hint ready" moment after a wrong answer or idle time | S–M | upgrade help ladder |
| 5 | Server-side guess rate limit (sliding window) and keeping the client cooldown in step | S | upgrade (Ask first: judging) |
| 6 | Testimony × evidence "contradiction" kit | M | **new kit B** |
| 7 | Street-sequence kit (compass/landmark "Holy Cross"): answer = an ordered set of real headings or landmarks | M | **new kit C** |
| 8 | "Keep going" intermediate answers in `WrongReplies` (a third verdict state) | S | upgrade |
| 9 | Teach-row onboarding: a one-move instance of each kit type before the first real one, no helper text | S | content / authoring rule |
| 10 | Route meta that needs about 70% of feeder answers, plus a per-team randomised seed so answers can't be shared | M | upgrade route / theme config |

**Not found:** `docs/game-design-skill-draft/SKILL-DRAFT.md` (named in the brief) is not on `master` or on any branch whose name suggests it. This report was written without it. Reconcile terminology when that draft lands.

**About sources:** the research agents' WebFetch was blocked by the session's network allowlist; WebSearch worked. Cited URLs are pages that appeared in search results, and the facts come from their search snippets, not from full-page reads. Points marked **[unverified]** are from general knowledge and were not confirmed by a source this session. Before quoting any figure externally, re-check it against the primary source (GDC Vault, gamedeveloper.com, Nicholson's white paper).

---

## 1. Our baseline (what the kits actually do today)

Based on the kit code, verified by spot checks.

### 1.1 Shared contract (strong)

- **Only the server judges.** A kit emits `submit`. `pages/play/utils/playkit-view.js` (`ACTION_OF`) maps it to an action such as `SUBMIT_SORT`. `pages/play/components/advanced-game/index.js` POSTs `/api/play/advanced/action {sessionId, version, idempotencyKey, action, payload}`. The command is saved to local storage first and can be replayed or looked up via `/receipt`.
- **No answer keys on the client.** `AdvancedGamePublicProjection` strips answers. Hidden-object hotspots are never sent.
- **No per-slot feedback.** Sort, match and classify return all-or-nothing on purpose.
- **Wrong-answer UI.** `utils/gk-result.js` shows ✗ plus one line and fades it after 2.2 s / 2.7 s, with 60 ms vibration. `submit-hold.js` blocks double submits for 8 s.

### 1.2 Kit verification, wrong replies, retries

| Kit | Verification | Wrong reply (current) | Retries / cooldown / hints |
|---|---|---|---|
| sort | `{order}` vs `answerOrder`, all-or-nothing | 还没排对，挪一挪再交 | `maxAttempts`, flat CD, no hint |
| classify | `{placement}`, must be complete | 还有分错的，重新分一遍 | `maxTries`, flat CD |
| match | `{pairs}` | 还有没连对的，点一下解开重连 | `maxTries`, flat CD |
| hangman | `{slots}` (`HangmanGameplay.java`), filled letters kept | server reply, or 还不对，再看看题面 | CD; ladder `LETTER` / `POOL_TRIM`; reference image |
| qa (type / pick / shot, letter pool) | `AnswerNormalizer` + `WrongReplies` near-miss table (≤20 rows) | authored near-miss reply, or 再想想 | tries capped at optionCount−1; **escalating CD** `clamp(base×n, 2, 30)`; "要个提示" |
| estimate | tiers HIT / CLOSE / MISS | 几乎猜中！/很接近。/差得有点多。 + 你猜 X · 实际 Y | `maxTries` |
| typein | timed typing, server records start time | 没打对，再打一次 / 超时了 | `tries` |
| mixer | which track was muted | author's `wrongReply` | CD |
| compass | hold bearing within tolerance; server re-checks | none (cannot fail) | skip after 2 sensor failures |
| photocheck | server vision model vs `requirement` | 还差一点，再拍一张 | 还能重拍 N 次 |
| accusation | **`SUBMIT_QA {optionId}`** + `AccusationOutcomePolicy` (clue gate, early accuse) | 还不是这个人，继续调查 | QA `maxTries` |
| hidden | x/y ratio vs server radius | ring fades; **hint shown after the 3rd miss** (`HINT_AT=3`) | `maxTries` |
| branch | not judged; server jump table | — | time limit |
| journey-check | D20 roll; failure still moves the story on | 失败了，但故事继续 | one reroll with luck |

### 1.3 Route layer

- **Stops** are geofenced (`ARRIVE_FIRST` → 先到这一站附近).
- **Two hint systems:**
  - Puzzle hints with a 100→70→40 cap, reveal or skip = 0 points.
  - The `/api/play/help` ladder with paid and free layers, run-wide free quota, and a "charge orb" (点六下给它充能).
- **Carried state:** backpack items, clues and tasks; hp / luck; story variables; trust; evidence cards from `passText`; and an accusation board that pins this run's clues.
- **Deduction:** `AccusationOutcomePolicy` explicitly says "本类不建推理器,不强制找齐线索". The clue gate is optional. There is no cross-stop answer vocabulary.

**Diagnosis:** the infrastructure is excellent (idempotency, receipts, projection, near-miss replies, a typed hint ladder). The gaps are in *game-design shape*: how much information a verdict returns, how many slots a deduction has, and whether earlier stops feed later answers.

---

## 2. Game studies

Each entry covers core loop · mechanics · verification · hints/difficulty · teaching without text · failure cost · content architecture · praise/complaints · **what to take** (feasibility in a WeChat mini program, effort S/M/L).

### 2.1 Return of the Obra Dinn (Lucas Pope, 2018)

- **Core loop:**
  - Find a corpse, use the Memento Mortem watch to enter a frozen 3D moment of death with audio.
  - Fill in the logbook for each of 60 souls: **who** (crew list) · **how** (fixed death catalogue) · **by whom**.
- **Verification:**
  - Correct fates are confirmed **only in sets of 3**; the final 6 are confirmed in pairs. This exists to deter guessing.
  - Confirmation plays a jingle and sets the entries in permanent type, which removes them from consideration.
  - Wrong entries get **no feedback**, so you need to be about 90% sure before committing.
  - Sources: [Wikipedia](https://en.wikipedia.org/wiki/Return_of_the_Obra_Dinn), [bit-tech](https://bit-tech.net/reviews/return-of-the-obra-dinn-review/1/), [RPGFan](https://www.rpgfan.com/review/return-of-the-obra-dinn-2), [GodIsAGeek](https://www.godisageek.com/reviews/return-of-the-obra-dinn-review/).
- **Hints and difficulty:**
  - No hints. Difficulty comes from the order scenes are revealed and from redundant clues (uniform, accent, bunk, who stands next to whom).
  - Pope reportedly thought he made deductions too hard ([Automaton](https://automaton-media.com/articles/interviewsjp/20190719-97599/)).
  - Interweaving the fates was "extremely difficult" ([Gamereactor](https://www.gamereactor.eu/lucas-pope-found-structure-of-obra-dinn-extremely-difficult/)), and the demo slice "did not scale up" ([PC Gamer](https://www.pcgamer.com/everything-changed-between-return-of-the-obra-dinns-demo-and-launch)).
- **Teaching:** the first corpse is a solved example. The logbook's fixed slots teach the answer format.
- **Failure cost:** none, only uncertainty.
- **Architecture:** **one puzzle type × 60 instances**. Each scene = a frozen moment plus audio plus tagged people. The answer space is a closed vocabulary.
- **Praise and complaints:**
  - Praised as a masterpiece of deduction.
  - Complaints: not knowing where to look, ambiguous causes of death, and that late identities can be brute-forced ([PCWorld](https://www.pcworld.com/article/3314936/return-of-the-obra-dinn-review.html)).
- **What to take:**
  - **Batch confirmation** for accusation, classify and match: report "correct" only for groups of N correct. Three slots of 5 = 125 combinations versus 5. **S–M**, server judgement option.
  - **Lock confirmed facts in permanent type** on a route deduction board, so the search space visibly shrinks. **M** (kit A).
  - **The "frozen moment" stop:** a photo or audio clip of a scene at a real place that tags several characters, used as evidence for later slots. Content only, using existing photo/audio fields. **S**.

### 2.2 The Case of the Golden Idol (Color Gray Games, 2022) and The Rise of the Golden Idol (2024)

- **Core loop:**
  - **Explore mode:** click people and objects, open documents, collect underlined **words** into a word bank.
  - **Thinking mode:** drag words into blanks: name the portraits, label the map, fill in a sentence describing what happened.
  - Sources: [PC Gamer](https://www.pcgamer.com/the-case-of-the-golden-idol-review), [Adventure Game Hotspot](https://adventuregamehotspot.com/review/119/the-case-of-the-golden-idol), [GOG](https://www.gog.com/en/game/the_case_of_the_golden_idol).
- **Mechanics:**
  - The word bank includes decoys ([The Escape Effect](https://theescapeeffect.com/blog/the-case-of-the-golden-idol-review-a-brilliant-web-of-deduction)).
  - The designers built several clue paths to the same fact ([Game Developer](https://www.gamedeveloper.com/design/case-of-the-golden-idol), snippet only).
- **Verification:**
  - Each panel is checked as a whole. If **two or fewer** words are wrong the game says so; otherwise it just says wrong.
  - It never says *which* words ([RPGFan, Rise review](https://www.rpgfan.com/review/the-rise-of-the-golden-idol/)). This is the key trick: kind to players, yet still resistant to brute force.
- **Hints:**
  - *Case:* hints were gated behind a tiny match-up sub-puzzle that players found tedious; it was reportedly removed later.
  - *Rise:* hints are grouped by **topic category** with **3 tiers each** and nudge rather than tell (RPGFan).
- **Teaching:** case 1 is tiny, and each new panel type first appears in a simple form.
- **Failure cost:** time only.
- **Architecture:** about **3 reusable panel templates** (portrait naming, map labels, sentence) × about 12 cases. Each case is data: scene, clickable objects, word bank, panels with answer keys. This is almost exactly our kit model.
- **Praise and complaints:**
  - Praised for real deduction with no hand-holding.
  - Complaints: the original hint gate, late-game word shuffling turning into guessing, and Rise feeling repetitive.
- **What to take:**
  - **"≤2 wrong" closeness signal** on every multi-slot kit. **S** (server returns `nearCount` or a boolean `close`; the kit shows "差一点——最多两处不对").
  - **A route word bank:** words and chips collected at stops become the answer vocabulary for the finale sentence. **L** (kit A).
  - **Hint categories:** topic first (人物 / 地点 / 动机), then tiers. **S** (ladder config).

### 2.3 Outer Wilds (Mobius Digital, 2019)

- **Core loop:** a 22-minute supernova loop. Explore the solar system; **knowledge is the only thing that persists**, with no upgrades ([Game Developer analysis](https://gamedeveloper.com/design/outer-wilds-critical-analysis), [Kotaku](https://kotaku.com/outer-wilds-time-loop-is-beautiful-1835238063)).
- **Mechanics:** every lock is opened by understanding (sand flow, quantum rules), never by an item.
- **Verification:** the world itself; you get there or you don't.
- **Hints:**
  - The **ship log** records facts across loops.
  - **Rumor mode** is a card graph with arrows and "?" cards for places you have heard of but not visited. Map mode groups the same entries by planet ([NH modding guide](https://nh.outerwildsmods.com/guides/ship-log), [Edge](https://www.pressreader.com/australia/edge/20190620/282278141843961)).
  - The log never gives the solution but always suggests where to go next.
- **Teaching:**
  - Kelsey Beachum (GDC 2021): every location rewards a visit with knowledge that "steers them in the right direction" ([GDC Vault 1027008](https://gdcvault.com/play/1027008/Independent-Games-Summit-Sparking-Curiosity)).
  - Alex Beachum & Loan Verneau, GDC 2020 "Curiosity-Driven Exploration" ([gdconf](https://gdconf.com/article/attend-gdc-and-learn-how-outer-wilds-nailed-curiosity-driven-game-design/)).
- **Failure cost:** up to one loop of travel; knowledge is never lost.
- **Architecture:** a graph of fact entries (id, parent, rumor links).
- **Praise and complaints:**
  - Praised for its "aha" moments.
  - Complaints: timer stress, flying controls, a few obscure gates, and that it can only be experienced once.
- **What to take:**
  - **A rumor map as the route menu:** each solved stop adds fact cards with arrows to "?" stops. Supports non-linear routes and fits `branch` / theme route nodes. **M–L**.
  - **Gate on knowledge, not items:** finale answers are things learned earlier (a name on a stele). A player who already knows can skip ahead. Content rule, **S**.
  - **Every stop pays out a fact**, even a wrong turn. Authoring rule, **S**.

### 2.4 The Witness (Jonathan Blow / Thekla, 2016)

- **Core loop:** walk the island and solve line-drawing panels. Each symbol gets a teaching row, then rules are combined. Hidden environmental puzzles are traced in the landscape itself.
- **Verification:** instant. The panel lights up and powers a cable, or buzzes and fades.
- **Hints:** none. Blow: "you don't want to water down your puzzles" ([GameSpot](https://www.gamespot.com/articles/e3-2014-catching-up-with-jonathan-blow-and-the-witness/1100-6420422/)). Difficulty is managed through freedom: you can walk away to another area.
- **Teaching:**
  - Rules are never put into words ([TIME](https://time.com/4191490/the-witness-review)).
  - Blow's GDC Europe 2011 talk "Truth in Game Design" ([GDC Vault](https://gdcvault.com/play/1014982/contactUs)).
  - Tutorial rows per symbol ([TrueAchievements](https://www.trueachievements.com/game/The-Witness/walkthrough/2)).
- **Failure cost:** about zero; you redraw.
- **Architecture:** **one input + about 10 rule symbols + hundreds of panels**, checked by one generic validator [counts unverified].
- **Praise and complaints:**
  - Praised for elegance.
  - Complaints: obtuse spikes, sound puzzles exclude some players, feels abstract.
- **What to take:**
  - **One validator, many instances.** This already matches the project's reuse rule (AGENTS.md "主题与玩法复用"). Keep adding themes as data.
  - **Teaching rows:** a one-move instance of a kit type at the first stop, without helper text (in line with AGENTS.md "Cut helper text"). **S**.
  - **Environmental check:** "stand where the pagoda roof lines up with the bridge arch" as photocheck `requirement` + compass target. Content, **S**.

### 2.5 Portal 2 (Valve, 2011)

- **Core loop:** test chambers using portals plus gels, bridges, funnels and lasers. Story is told by voice (GLaDOS, Wheatley).
- **Verification:** physical; reaching the exit is the proof.
- **Playtesting:**
  - Constant playtesting. Wall-walking gel was cut for causing nausea ([GamesRadar](https://www.gamesradar.com/portal-2-would-have-contained-a-wall-walking-gel-were-it-not-so-nauseating)).
  - Players were confused at Wheatley's lair, so a mechanic was taught one level earlier ([Portal Wiki commentary](https://theportalwiki.com/w/index.php?diff=7454)).
  - Portal 1 postmortem ([Valve PDF](https://cdn.fastly.steamstatic.com/apps/valve/2008/GDC2008_PortalPostMortem.pdf)).
- **Teaching:**
  - Isolate → test → combine ([Game Developer review](https://gamedeveloper.com/design/portal-2-game-design-review-part-iv-and-last-)).
  - The sidekick character carries story, mechanics and tone (GDC 2012, [Game Developer](https://gamedeveloper.com/design/gdc-2012-i-portal-2-i-making-a-sequel-to-a-perfect-game)).
- **Failure cost:** instant respawn; chambers are short.
- **Architecture:**
  - About 8–10 composable elements.
  - The Perpetual Testing Initiative shipped a Puzzle Maker ([Steam news](https://store.steampowered.com/news/7923), [gangles.ca](https://gangles.ca/2012/05/13/perpetual-testing-initiative/)), which shows the elements were a data-driven kit.
- **Praise and complaints:** praised for pacing and teaching; complaints that it is easier than Portal 1.
- **What to take:**
  - **Isolate → combine across stops**, e.g. stop 1 compass only, stop 2 estimate only, stop 4 both. Authoring rule, **S**.
  - **A narrator voice instead of help text:** existing story text and audio fields. **S**.
  - **Funnel analytics:** find the stop where players stall and fix the step *before* it (the Wheatley lesson). Read wrong-answer and hint-use counts per node from existing session state. **M** (dashboard).

### 2.6 The Room series (Fireproof Games, 2012–)

- **Core loop:** pinch, rotate and zoom an ornate puzzle box; slide and twist parts to reveal compartments. An eyepiece shows hidden layers ([Game Developer](https://gamedeveloper.com/design/could-i-the-room-i-s-success-predict-a-new-trend-), [Pocket Gamer](https://www.pocketgamer.com/the-room/behind-the-touchscreen-the-room/)).
- **Verification:** mechanical: the part clicks and opens.
- **Hints:**
  - After a stretch with no progress, a hint icon appears. The hint is **written for that exact puzzle state**, and the player chooses whether to open it.
  - Tiered from a pointer to the full solution ([UX Magazine](https://uxmag.com/articles/player-centric-design-the-ux-of-the-room), [Game Informer](https://www.gameinformer.com/games/the_room_three/b/ios/archive/2015/11/11/the-room-three-game-informer-review.aspx)).
  - Robert Dodd: hints let the game *stay* hard.
- **Teaching:** light glints and camera framing point at what can be touched.
- **Failure cost:** none.
- **Architecture:** about 4 interaction types in many handcrafted states. The hints are a state machine, one script per state.
- **Praise and complaints:** praised as the best example of tactile mobile design; complaints that it is short.
- **What to take:**
  - **A "hint ready" moment:** our ladder exists, but it should *announce itself* after N wrong answers or T seconds idle, as `playkit-hidden`'s `HINT_AT=3` already does locally. Generalise that to every kit through the help ladder. **S**.
  - **Hints per sub-state:** for hangman or multi-slot kits, pick the ladder text from current progress. **M**.
  - **Haptics:** `gk-result.js` already does 60 ms / `[15,40,25]`. Add a lock-on tick for compass. **S**.

### 2.7 Myst (1993) / Riven (1997; remake 2024) (Cyan)

- **Core loop:** explore empty "Ages", read journals, work out how machines work.
- **Mechanics:**
  - Environmental logic. Rand Miller: puzzles "as logical as possible … believable" ([O'Reilly](https://www.oreilly.com/library/view/make-technology-on/9781680456073/ch16.html)).
  - Players should blame themselves for not seeing the answer sooner ([GamesRadar](https://gamesradar.com/myst-creator-rand-miller-obduction-interview)).
- **D'ni numbers:**
  - Base 5, taught by a children's school toy and then used for the fire-marble dome code.
  - Key values are **randomised per playthrough** ([Steam](https://steamcommunity.com/app/1712350/discussions/0/4407416886087588660), [GodIsAGeek](https://www.godisageek.com/2024/06/riven-2024-complete-walkthrough-part-2)).
- **2024 remake:**
  - Reworked puzzles for accessibility ([Digital Trends](https://digitaltrends.com/gaming/riven-remake-interview-pc-meta-quest-3), [blog](https://altoholism.blogspot.com/2024/07/the-end-of-riven.html)).
  - Still **no hint system** and no highlighting ([Adventure Game Hotspot](https://adventuregamehotspot.com/review/2301/riven-remake)). Players use [external hint sites](https://mystjourney.com/riven/hints).
- **Failure cost:** walking and backtracking.
- **Architecture:** handcrafted one-off puzzles with randomised parameters.
- **Praise and complaints:** praised for world logic; complaints about tedious note-taking and the lack of hints.
- **What to take:**
  - **Per-team randomised parameters**, so WeChat groups can't share answers: the server picks which plaque or which digit order per session. **M**, server judgement + projection.
  - **A teaching artifact in the world:** a real numeral style or sign learned at stop 2 decodes the code at stop 5. Content, **S**.
  - **Journal pages as clue carriers:** existing `passText` evidence cards, made re-readable at the point of use. **S**.

### 2.8 Professor Layton (Level-5; puzzles by Akira Tago)

- **Core loop:** a linear town; tap people and objects to get standalone brain-teasers. Puzzles pay picarats and move the story on ([Siliconera](https://www.siliconera.com/the-conceptualization-of-the-professor-layton-series/), [Iwata Asks](https://iwataasks.nintendo.com/interviews/3ds/creators/0/3/)).
- **Verification:** one closed answer per puzzle (number, choice, circled spot, arranged end state).
- **Hints:**
  - 3 hints at 1 **hint coin** each, plus a super hint for 2.
  - Coins are **found by tapping the scenery** ([Layton wiki](https://layton.fandom.com/wiki/Hints)).
- **Failure cost:** in the first game, each of the first two wrong answers cuts the reward by about 10%, then the cuts stop; retries are unlimited ([TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/ProfessorLayton)).
- **Architecture:**
  - About 120 puzzle records per game ([Layton wiki](https://layton.fandom.com/wiki/Puzzles)), each with id, type, prompt, answer, hints and value.
  - A small set of input types. Missed puzzles collect in a pool [unverified].
- **Praise and complaints:** praised for charm and bite-size puzzles; complaints about ambiguous wording ([Nintendo Life](https://www.nintendolife.com/news/2019/11/soapbox_professor_layton_and_the_psychology_of_puzzle_solving)) and puzzles that feel bolted onto the story.
- **What to take:**
  - **Hint coins earned by walking:** arriving at a stop or a scan point grants a free help-ladder use (`remainingFreeUses` already exists; it just needs a geofenced source). **S–M**.
  - **Wrong-answer penalty with a floor:** add a −10% per wrong, max −20%, option to `PuzzleScorePolicy` beside the hint cap. **S** (Ask first: scoring).
  - **"Missed puzzles" pool at the final stop** for skipped optional kits. **M**.

### 2.9 Ace Attorney (Capcom; Shu Takumi)

- **Core loop:**
  - Investigate (talk, examine, collect evidence), then go to trial.
  - **Press** statements for detail; **Present** evidence against the statement it contradicts.
  - Takumi's first real-time prototype was unplayable. Blocking progress until the right contradiction was found made players feel the reasoning was their own ([Giant Bomb](https://www.giantbomb.com/profile/tansuikabutsu/blog/shu-takumi-part-4/78216/), [Iwata Asks](https://nintendo.co.uk/Iwata-Asks/Iwata-Asks-Professor-Layton-vs-Phoenix-Wright-Ace-Attorney/Professor-Layton-vs-Phoenix-Wright-Ace-Attorney/2-Ace-Attorney-Born-from-a-Backlash/2-Ace-Attorney-Born-from-a-Backlash-850346.html)).
- **Verification:** a stored correct (statement, evidence) pair per testimony.
- **Failure cost:**
  - Pressing is free. Wrong presentations drain a penalty bar; at zero you lose.
  - Psyche-Lock mistakes cannot end the game ([StrategyWiki](https://strategywiki.org/wiki/Phoenix_Wright%3A_Ace_Attorney/Gameplay), [Wikipedia](https://en.wikipedia.com/wiki/Phoenix_Wright:_Ace_Attorney_-_Trials_and_Tribulations)).
  - Later games let you continue from the failure point.
- **Teaching:** case 1 is a guided trial with the judge and your mentor.
- **Architecture:** each case is a script (testimonies, statements, evidence, accepted pairs) on a generic engine.
- **Praise and complaints:** praised for the "OBJECTION!" catharsis; the classic complaint is "pixel-hunting the developer's logic".
- **What to take:**
  - **Testimony × evidence kit** (new kit B): pressing is free, presenting costs; accept **several valid pairs** to answer the "designer's logic" complaint. **M**.
  - **A route-wide Court Record:** clues carried as presentable evidence across stops; reuses backpack clues. Part of kit A/B.
  - **A credibility bar that sends you back to the start of the testimony, not the route.** Fits the existing hp/luck stats. **S**.

### 2.10 Inscryption (Daniel Mullins, 2021)

- **Core loop:** a roguelike deckbuilder in a cabin you can walk around. Escape-room props give cards and permanent progress ([Game Developer](https://www.gamedeveloper.com/design/how-game-jam-sacrifices-became-inscryption), [Edge](https://www.pressreader.com/australia/edge/20201231/283944590262789)).
- **Mechanics and verification:** physical states (safe dial, clock hands). Solutions are hidden in the rulebook and card art ([GearDiary](https://geardiary.com/2023/09/06/inscryption-review/)).
- **Hints:** none.
- **Failure cost:** you lose the deck, but **solved puzzles persist**.
- **Architecture:** data-driven cards; later acts reuse the engine with different presentation.
- **Praise and complaints:** praised for genre-blending; complaints about being stuck in one layer and needing another ([PC Gamer](https://www.pcgamer.com/inscryption-review/)) and Act 2 bloat ([GameSpot](https://gamespot.com/reviews/inscryption-review-house-of-cards/1900-6417788/)).
- **What to take:**
  - **Solutions hidden in lore or real plaques:** the code for a type-in is printed in the story's notebook page or on a real sign. Content, **S**.
  - **Progress persists:** solved stops stay solved when a route is abandoned or restarted. Verify the current session behaviour. **S** (audit).
  - **Avoid hard cross-dependencies:** unlock in parallel. This argues for recommendation 10 (a ~70% meta).

### 2.11 Baba Is You (Arvi Teikari / Hempuli, 2019)

- **Core loop:** rules are word blocks on the grid ("BABA IS YOU"); pushing words rewrites the rules ([Wikipedia](https://en.wikipedia.org/wiki/Baba_Is_You), [Road to the IGF](https://www.gamedeveloper.com/business/road-to-the-igf-hempuli-oy-s-i-baba-is-you-i-), [GDC talk](https://gdcvault.com/play/1026628/contactUs)).
- **Verification:** game state: YOU touches WIN.
- **Hints:**
  - Branching map so stuck players can go elsewhere; hints added later [unverified].
  - The designer "becomes blind" to difficulty and reworked levels so alternative solutions still show the intended idea ([MCV/UK](https://mcvuk.com/when-we-made-baba-is-you/)).
- **Failure cost:** none; **unlimited undo** and instant restart ([ThinkyCon](https://thinkygames.com/events/thinkycon/2025/talks/genres-and-expectations/)).
- **Teaching:** each early level isolates one rule, and the level name hints at the trick.
- **Architecture:** grid data plus one rule interpreter.
- **What to take:**
  - **Free rearranging; only submit counts.** Sort, match and classify already do this. Keep it, and never penalise intermediate states.
  - **One new twist per kit instance**, with the title hinting at it (e.g. a classify bin named "都不是"). Content, **S**.
  - **Branching, not chained** (as in 2.10).

### 2.12 Tunic (Andrew Shouldice, 2022)

- **Core loop:** a Zelda-like where you collect pages of an in-game manual written mostly in an invented script. Knowledge is the progression ([Game Developer](https://www.gamedeveloper.com/road-to-igf-2023/how-tunic-weaves-wondrous-unknowable-worlds-inspired-by-inscrutable-nes-manuals), [Time Extension](https://www.timeextension.com/news/2022/10/the-making-of-tunic-a-love-letter-to-the-secrets-of-retro-gaming)).
- **Mechanics:** the **"Holy Cross"** is a hidden directional-input language. Sequences are decoded from manual pages and the environment, which is full of them ([TechRaptor](https://Techraptor.net/gaming/guides/tunic-instruction-manual-collectible-guide), [TV Tropes](https://www.tvtropes.org/pmwiki/pmwiki.php/VideoGame/Tunic)).
- **Verification:** the input sequence is matched against the pattern stored for that location.
- **Hints:** the half-legible manual *is* the hint system.
- **Failure cost:** wrong inputs cost nothing.
- **Teaching:** pictures, arrows and maps teach before any text can be read. The manual's text is composited per language (27 languages, [PlayStation Blog](https://blog.playstation.com/2022/09/21/the-creation-of-tunics-invaluable-in-game-manual/)).
- **Praise and complaints:** players describe a big high from decoding ([PC Gamer](https://www.pcgamer.com/im-still-riding-the-high-of-unlocking-tunics-secret-language)); late puzzles are obscure.
- **What to take:**
  - **Street sequence ("Holy Cross")** (new kit C): the answer is an ordered list of headings or landmarks read off the street. **M**.
  - **A route booklet:** each solved kit adds an illustrated page; blank pages fill in over time. Extends evidence cards, **M**.
  - **Icon-only kit instructions:** cheaper to localise (see the `cloud-1209-content-en` work). **S**.

### 2.13 Monument Valley (ustwo games; Ken Wong, 2014)

- **Core loop:** guide Ida through Escher-like architecture by rotating and sliding parts. Ten short chapters.
- **Design stance:** Wong argued for a short experience "perhaps no longer than a movie" ending in catharsis ([GDC Europe 2014](https://gdcvault.com/play/1020878/Designing-Monument-Valley-Less-Game), [summary](https://invisionapp.com/inside-design/secrets-behind-the-success-of-monument-valley)).
- **Verification:** world state; Ida reaches the exit.
- **Difficulty:** deliberately low, aiming for immersion over being stumped.
- **Teaching:** handles look grabbable; ustwo's UX staff kept it intuitive for non-gamers ([Pocket Gamer.biz](https://www.pocketgamer.biz/feature/58906/stairway-to-heaven-the-making-of-monument-valley/)).
- **Failure cost:** effectively none [unverified detail].
- **Architecture:** handcrafted levels, art and puzzle designed together ([GDC 2015](https://gdcvault.com/play/1022299/The-Art-of-Monument)).
- **Praise and complaints:** praised for beauty and accessibility; complaints that it is short and easy.
- **What to take:**
  - **One accent colour = "touch me"** across every kit (design tokens are being migrated). **S**.
  - **Film-length routes with a real ending:** 60–90 minutes ending in a set-piece reveal (the finale accusation). Authoring rule.
  - **Perspective photo:** find the spot where two buildings form a shape; photocheck with a ghost overlay (`frameUrl` exists). **S**.

### 2.14 Hitman 2016 / World of Assassination (IO Interactive)

- **Core loop:** sandbox levels with targets on routines. Use disguises, then replay for challenges and mastery.
- **Opportunities / Mission Stories:** optional scripted routes discovered by overhearing NPCs ([Xbox Wire](https://news.xbox.com/2016/02/10/hitman-brings-episodic-assassinations-and-endless-options/)).
- **Mechanics:** disguise access rules based on social space (Mette Podenphant Andersen, GDC 2019, [GDC Vault](https://gdcvault.com/play/1025879/Level-Design-Workshop-Hitman-Levels), [PC Gamer](https://www.pcgamer.com/how-the-creators-of-hitman-use-social-science-to-design-perfect-murder-playgrounds)).
- **Verification:** event flags are matched against challenge definitions.
- **Guidance:** a linear guidance layer sits on top of the sandbox "without overshadowing" it ([GDC 2016](https://gdcvault.com/play/1023849/Level-Design-in-HITMAN-Guiding)). Players choose how much guidance to see [labels unverified].
- **Failure cost:** free saves and restarts. Elusive Targets are one-shot ([Game Developer](https://www.gamedeveloper.com/design/designing-the-elusive-targets-system-in-2016-s-i-hitman-i-)).
- **Architecture:** strongly data-driven. Challenges, mastery, contracts and live-ops reuse the same levels ([GDC "Modular Sandbox Design"](https://gdcvault.com/play/1022768/Modular-Sandbox-Design-Tools-and)).
- **Praise and complaints:** praised for replayability (Sapienza). Complaints: full guidance feels scripted, and later maps had fewer explicit stories ([Hitman Forum](https://www.hitmanforum.com/t/anyone-else-feel-displeased-about-the-lack-of-explicit-mission-stories-in-ambrose-island/21172)).
- **What to take:**
  - **A guidance toggle per run:** "向导" shows the next stop; "侦探" shows only a rumour line. Both run the same nodes. **M**.
  - **Challenges as data over a finished route:** "no hints", "accuse right first time", "all 3 optional photos". Replay value with no new content. **M**.
  - **Overheard clues:** an NPC audio or text bubble at a geofenced spot unlocks an optional `branch`. **S** with existing fields.

### 2.15 Real-world escape rooms

- **Survey basis:** Nicholson's "Peeking Behind the Locked Door" (2015, 175 facilities; [summary](https://hubski.com/print/220504), [Meaningful Play](https://meaningfulplay.msu.edu/proceedings2016/abstract.php?paperid=14)). Linear, open and multilinear structures; game-master hints, often limited or penalised; padlocks dominate [taxonomy from memory; PDF not opened].
- **Hint delivery:** about two-thirds of enthusiasts prefer **on-demand** hints, and the most hated method is the game master entering the room ([2017 survey PDF](https://thecodex.ca/wp-content/uploads/2017/09/2017EscapeRoomEnthusiastSurveyV1.1.pdf)).
- **Red herrings:** designers are split about 50/50, and players assume anything they can pick up matters ([Room Escape Artist](https://roomescapeartist.com/2019/02/10/red-herrings/)).
- **Language-free hints** (symbols) reduce misunderstanding ([ETC Press](https://press.etc.cmu.edu/file/download/1056/a9778e24-854c-444c-8086-bfd68d80f7c7)).
- **What to take:**
  - **On-demand hints, never pushed:** keep the ladder opt-in. "Hint ready" (recommendation 4) is a *signal*, not an auto-reveal.
  - **Multilinear routes:** two or three parallel threads converging on the meta (recommendation 10).
  - **Decoys only in word banks, never in physical props:** avoid "picked it up, so it must matter" frustration by marking decoys as ordinary words, not special items.

### 2.16 Puzzle hunts (MIT Mystery Hunt, DASH, Geocaching, Questo)

- **Metapuzzles:**
  - A meta consumes the feeder answers. A good meta is solvable with **60–80% of feeders**, which also allows backsolving ([Metapuzzle](https://en.wikipedia.org/wiki/Metapuzzle), [puzzles.wiki](https://www.puzzles.wiki/wiki/Meta)).
  - Extraction should "feel like it belongs" ([Puzzazz](https://www.puzzazz.com/how-to/puzzlehunts)).
- **Rate limiting and hints:**
  - MIT 2022: 5 wrong guesses in a short window → 5-minute guess lock.
  - Hints unlock by time or by how many teams have solved; **one open hint request per team** ([MIT FAQ](https://web.mit.edu/activities/puzzle/2022/faq)).
  - Other hunts use hint currency or hard guess caps ([puzzle.university](https://puzzle.university/rules.html)).
- **"Keep going":**
  - Hunt answer checkers commonly answer known intermediate answers with "keep going" rather than "incorrect" [practice is well known; no page found stating it].
  - Related: [multiple-answer puzzles](https://puzzles.wiki/wiki/Multiple_Answers?oldid=5921).
- **DASH:** a walking hunt run in many cities on one day. 8–12 puzzles plus a meta, three difficulty tracks, ClueKeeper for answers and hints, and **the clock stops while walking** ([DASH FAQ](https://playdash.org/faq.php), [Room Escape Artist](https://roomescapeartist.com/2025/12/14/dash-12-delightful-animal-sanctuary-holiday-puzzle-hunt-review/)).
- **Geocaching:**
  - Mystery caches → coordinates checked by [GeoChecker](https://geochecker.com).
  - Adventure Lab geofences questions, and its creator guide warns against punctuation in answers because of phone smart-punctuation ([Adventure Lab](https://www.geocaching.com/sites/adventure-lab/), [best practices](https://adventure.geocaching.com/best-practices)).
- **Questo:** clues come from the surroundings, solving unlocks local-history "Deep Dives", and there are co-op and versus modes ([Questo](https://v2.questoapp.com/about), [App Store](https://apps.apple.com/app/questo/id1216630504)).
- **What to take:**
  - **Three-state verdict** (correct / keep going / wrong) using `WrongReplies` rows with a `keepGoing: true` flag. **S**.
  - **Server rate limit** (sliding window) to replace or back the client-only cooldown. **S**.
  - **A ~70% meta at the finale**, so one broken photocheck or closed street never blocks the ending. **M**.
  - **Answer normalisation:** check that `AnswerNormalizer` handles full-width/half-width characters, traditional/simplified Chinese, smart punctuation and spaces. **S** (audit).

---

## 3. Cross-game patterns versus 城瘾

| Pattern | Best example | 城瘾 today | Gap |
|---|---|---|---|
| Free to explore, costly to commit | Ace Attorney press/present; Baba undo | Rearranging is free; only submit counts | ✅ already right |
| More than a binary verdict, but no position leaks | Golden Idol ≤2 wrong; Obra Dinn batches of 3 | Binary all-or-nothing (sort/classify/match) | ❌ add a closeness bit |
| Multi-slot deduction | Obra Dinn triple; Golden Idol sentence | Accusation = one `optionId` | ❌ biggest gap |
| Earlier findings become answer vocabulary | Golden Idol word bank; Court Record; ship log | Clues are only displayed (sticky notes) | ❌ |
| Hint ladder, categorised and announced | Rise categories; The Room timed icon | Typed, costed server ladder; not categorised; not announced (except hidden `HINT_AT=3`) | ◐ |
| Hints as an earned resource | Layton coins in the world | Free quota per run + points | ◐ add walking-earned quota |
| Penalty with a floor | Layton −10% ×2; Ace Attorney continue | Hint cap 100/70/40; no wrong-answer penalty; journey-check "failure still continues" | ◐ |
| Anti-brute-force | MIT rate limit; Riven seeds; Obra batches | Client cooldown only (server clamps 0–15, doesn't enforce); tries capped at options−1 | ◐ server rate limit + seeds |
| Teach without text | Witness rows; Portal isolation | `howto` strings ("一格填一个字或字母…") | ◐ add teach rows |
| Graceful completion | ~70% meta; parallel unlocks | Skip = 0 points; linear node order | ◐ |
| Real world as puzzle content | (unique to us) Witness environment; Tunic cross | Compass, photo and scan prove *presence* | ❌ answer comes from the place |

---

## 4. Top 10 recommendations (ranked by impact ÷ effort)

Each recommendation names the component it reuses, as AGENTS.md "主题与玩法复用" requires: no copied engines and no theme-specific branches.

1. **Multi-slot deduction statement for the accusation kit (M).**
   - *Reuse:* `playkit-accusation` UI, `AccusationOutcomePolicy` (clue gate, early accuse, outcomes), backpack clues.
   - *Change:* add an optional `slots:[{id,label,options[]}]` (e.g. 谁 / 用什么 / 为什么). Add a new action `SUBMIT_ACCUSATION {slots:{slotId:optionId}}`, judged by the same all-or-nothing rule plus recommendation 2's closeness bit.
   - *Effect:* 4 × 4 × 4 = 64 combinations instead of 4. `cappedTries` still applies (limit = an authored `maxTries`, not optionCount−1).
   - *Inspiration:* Obra Dinn, Golden Idol. Ask first (new action and judging shape).
2. **"≤N wrong" closeness option for multi-slot kits (S).**
   - *Reuse:* `AdvancedActionJudgement` for sort, classify, match, hangman.
   - *Change:* config `closeHint: {within: 2}`. The judgement writes `lastClose: true` when 0 < wrong ≤ N. It never says *which*. Kit copy: "差一点：最多两处不对".
   - *Safety:* this keeps the existing "逐位提示等于试出答案" principle (sort:7-8), because it reveals a count, not a position, and only below a threshold. With the server rate limit (recommendation 5), brute-forcing a 6-item sort stays impractical.
3. **Route deduction board / word bank (L): new kit A, spec in §5.1.** The structural link between stops that turns the route into a case.
4. **Hint ladder: categories + "hint ready" moment (S–M).**
   - *Reuse:* `/api/play/help` + `PlayHelpUsagePolicy`.
   - *Change:* add an optional `topic` to each layer (人物 / 地点 / 动机 / 操作). The panel groups layers by topic; the order rule still applies within each topic.
   - *Generalise* `playkit-hidden`'s `HINT_AT=3` into a route-level setting `hintReadyAfter: {wrong: 2, idleSec: 90}` that pulses the help entry. It never auto-opens; players prefer on-demand hints (2017 survey).
   - *Add* a geofenced free-quota source: arriving at a stop grants one free hint (Layton).
5. **Server-side guess rate limit (S, Ask first).**
   - Sliding window per session+node, e.g. 5 wrong in 120 s → lock for 60–300 s, returned as `retryAfterSec`.
   - The kit cooldown UI (`startCooldown`) displays the server's value, so client and server agree. Today the cooldown is a client-only UI lock.
   - Inspiration: MIT Mystery Hunt.
6. **Testimony × evidence contradiction kit (M): new kit B, §5.2.**
7. **Street-sequence ("Holy Cross") kit (M): new kit C, §5.3.**
8. **"Keep going" third verdict (S).**
   - *Reuse:* the `WrongReplies` near-miss table (≤20 rows).
   - *Change:* add a row flag `keepGoing: true`. The judgement records `lastNearMiss` as today, and also *does not count the attempt* and *does not start a cooldown*. Kit shows a neutral ◐ instead of ✗.
   - *Use for:* intermediate answers in multi-step puzzles (the plaque says "1923", the answer is the street name built from it).
9. **Teach-row onboarding (S, content rule).**
   - The first stop with a new kit type shows a one-move instance, e.g. a 2-item sort or a 1-pair match, using the same component and its existing fields.
   - Remove `howto` text where the teach row makes it unnecessary (AGENTS.md "Cut helper text").
   - Inspiration: The Witness, Portal.
10. **About 70% meta and per-team seeds (M).**
    - *Meta:* a finale node (qa type-in or accusation) whose answer can be inferred from ~70% of feeder outputs; each stop's `passText` contains one letter or number. Authoring pattern plus an optional `requireNodes: {min: k}` gate.
    - *Seeds:* the server picks per session which plaque or which digit order is the target (Riven), so WeChat-shared answers fail. It is reflected in the projection, and judging reads the session seed.
    - Inspiration: puzzle hunts, Riven, Inscryption.

Honourable mentions: Hitman-style challenges over finished routes (M) · guidance toggle (M) · wrong-answer penalty floor in `PuzzleScorePolicy` (S, Ask first) · "missed puzzles" pool (M) · AnswerNormalizer audit for full/half-width, traditional/simplified and smart punctuation (S) · compass lock-on haptic (S) · funnel analytics per node (M).

---

## 5. Three new kit concepts (specs)

All three follow the existing contract: the server judges; the projection strips answers; idempotent `/api/play/advanced/action`; verdict via `attempts / passed / lastCorrect / failureSeq / lastFeedback`; `mistakeCooldownSec` plus (once recommendation 5 lands) `retryAfterSec`.

### 5.1 Kit A · `playkit-casebook`: route word bank and deduction sentence

**Rules**
- Earlier stops grant **chips** (words): names, objects, places, times, motives. A chip comes from a stop's `passText` tags, a solved kit, a photo, or a decoy.
- The casebook stop shows 1–3 **panels**. Each panel is a sentence with blanks, a portrait row to name, or a mini-map to label. The player drags chips into blanks.
- **Submit is per panel.** Verdicts:
  - Correct → the panel's text is set in "permanent type" (gold, locked).
  - ≤2 wrong → "差一点：最多两处不对".
  - More wrong → ✗.
- **Optional Obra Dinn mode:** with `confirmInSets: 3` across portrait rows, a row only locks when 3 rows are right at once.
- Chips from stops not yet visited show as "?" cards with the stop name ("听说老井那边有人见过…"), Outer Wilds rumour-map style.

**UI in words**
- Top: panel tabs (●○○).
- Middle: a sentence card with dashed blank boxes: 「＿＿ 在 ＿＿ 用 ＿＿ 害了 ＿＿，因为 ＿＿。」
- Bottom drawer: a chip tray grouped by colour (人 blue, 物 amber, 地 green, 因 red). Each chip shows a tiny source icon (which stop).
- Tap a chip, then a blank (or drag) to place it; tap a filled blank to return the chip.
- Bottom button 「合上卷宗」 with a cooldown bar. The help-ladder entry pulses after 2 wrong.

**Data schema (author config; the projection strips `answer`)**
```json
{
  "type": "casebook",
  "title": "卷宗",
  "chipSources": [
    {"chipId": "p_wang", "label": "王掌柜", "kind": "person", "fromNode": "n3"},
    {"chipId": "o_key",  "label": "铜钥匙", "kind": "object", "fromNode": "n5"},
    {"chipId": "x_lamp", "label": "油灯",   "kind": "object", "fromNode": "n2", "decoy": true}
  ],
  "panels": [
    {"id": "s1", "kind": "sentence",
     "text": "{b1}在{b2}用{b3}拿走了账本",
     "blanks": [{"id": "b1", "accepts": ["person"]}, {"id": "b2", "accepts": ["place"]}, {"id": "b3", "accepts": ["object"]}],
     "answer": {"b1": "p_wang", "b2": "l_well", "b3": "o_key"},
     "altAnswers": []}
  ],
  "closeHint": {"within": 2},
  "confirmInSets": 0,
  "maxTries": 0,
  "mistakeCooldownSec": 5
}
```
- **Action:** `SUBMIT_CASEBOOK {panelId, fill:{blankId:chipId}}`.
- **Server checks:**
  - every chip in `fill` is owned by this session (granted by a finished `fromNode`); this is the IDOR-style ownership rule applied to game state;
  - `accepts` kinds match;
  - the answer.
- **State:** `panels[i].locked`, `lastClose`.
- **Reuse:** chip grant = backpack clue grant (`themeBag.clues`); judging lives inside `AdvancedActionJudgement` beside classify (it is a classify of chips into slots). No new table; it lives in the existing session JSON.
- **WeChat feasibility:** tap-to-place avoids fragile drag on small screens. Use `movable-view` only for optional drag.
- **Effort:** L (client component, judgement, chip-grant plumbing from nodes, editor support in `publishkit`).

### 5.2 Kit B · `playkit-testimony`: press and present

**Rules**
- An NPC gives a testimony of 3–6 statements.
- **Press** a statement (free, unlimited) to reveal a follow-up line. Some presses add a new statement or grant a clue.
- **Present:** choose a statement plus an evidence item from the run's clues (backpack / evidence cards) → submit.
- Correct = any authored accepted pair. Several pairs may be accepted, to avoid "designer's logic".
- Wrong costs one credibility pip (`hp` or a kit-local bar). At 0, the testimony restarts from statement 1 with presses kept. **The route is never failed.**
- Authored special replies for "interesting but wrong" pairs reuse the `WrongReplies` shape keyed by `statementId+evidenceId`.

**UI in words**
- Full-screen NPC portrait with a speech card showing one statement at a time, ◀ ▶ to flip.
- Two buttons under the card: 「追问」 (ghost button) and 「出示」 (accent).
- 出示 opens a bottom sheet with an evidence grid (thumbnails from earlier stops). Tap one, then confirm.
- Correct: a full-screen 「矛盾！」 stamp with the `gk-answer` skin and haptic `[15,40,25]`.
- Wrong: the credibility pips at top-right shake.

**Data schema**
```json
{
  "type": "testimony",
  "speaker": {"name": "更夫老李", "avatar": "…"},
  "statements": [
    {"id": "t1", "text": "我三更时一直在桥头打更。", "press": "那晚雾大，啥也看不清。"},
    {"id": "t2", "text": "我没见过那把铜钥匙。", "press": "钥匙？我哪知道什么钥匙。", "unlocks": ["t2b"]},
    {"id": "t2b", "text": "（新）我只是捡了个东西交给了掌柜。", "hidden": true}
  ],
  "evidencePool": "run",
  "accept": [{"statement": "t2", "evidence": "o_key"}, {"statement": "t2b", "evidence": "photo_n5"}],
  "specialReplies": [{"statement": "t1", "evidence": "x_fog", "reply": "雾大是真的——但这跟他在不在桥头有什么关系？"}],
  "credibility": 3,
  "mistakeCooldownSec": 3
}
```
- **Actions:** `PRESS {statementId}` (not judged; server returns follow-up text and unlocks, so hidden statements are not leaked) and `SUBMIT_TESTIMONY {statementId, evidenceId}`. The server checks that the evidence is owned by the session.
- **Reuse:** clue ownership as in kit A; `WrongReplies` row matching; hp stat in `theme-gameplay.js` for the pips; `gk-result` / `gk-answer` for the verdict visuals.
- **Effort:** M.

### 5.3 Kit C · `playkit-streetseq`: street sequence ("Holy Cross")

**Rules**
- The answer is an **ordered sequence read from the real place**: compass headings (N/E/S/W or 8-way), or landmark choices («石狮 → 牌坊 → 古井»), or numbers read off plaques.
- The clue is environmental: a mural with arrows, a street-name plaque order, the direction each stone lion faces. The prompt is a pictogram, not text.
- **Input modes:**
  - (a) `heading`: turn the phone to face each direction in turn and hold 1 s each (reuses the compass sensor and hold logic from `playkit-compass`, `START_CHALLENGE` + `attemptId`). Falls back to tapping an 8-way rose when the sensor fails (`REPORT_SENSOR_FAILURE` path).
  - (b) `tap`: tap icons in order.
- **Verification:** all-or-nothing on the whole sequence, plus an optional closeness bit (recommendation 2) and an optional per-session seed (recommendation 10): the server picks which of 3 authored murals or orders applies, and projects only that pictogram.

**UI in words**
- Top: a pictogram card (photo crop or icon strip, no text).
- Middle: a row of empty dots ○○○○ that fill as each input is held.
- Heading mode: a large compass ring like `playkit-compass`, with a lock-on tick haptic as each direction is captured.
- Tap mode: an icon grid.
- Bottom: 「重来」 clears locally for free; submit fires automatically when the last dot is filled. Cooldown bar after a wrong answer.

**Data schema**
```json
{
  "type": "streetseq",
  "mode": "heading",
  "pictogram": "…/mural_n4.jpg",
  "variants": [
    {"id": "v1", "pictogram": "…/a.jpg", "answer": ["N", "E", "E", "S"]},
    {"id": "v2", "pictogram": "…/b.jpg", "answer": ["W", "N", "S", "S"]}
  ],
  "directions": 4,
  "tolerance": 20,
  "holdSeconds": 1,
  "closeHint": {"within": 1},
  "sensorFallback": "tap",
  "maxTries": 0,
  "mistakeCooldownSec": 5
}
```
- **Action:** `SUBMIT_STREETSEQ {seq:[…], attemptId}`.
- **Server:**
  - picks `variant` at session start and projects only its pictogram;
  - in heading mode, re-checks raw bearings against tolerance, as compass does;
  - is protected against replay by the single-use `attemptId`.
- **Reuse:** compass sensor contract (`utils/sensor-contract.js`), skip rules after sensor failure, `mistake-cooldown`. The sequence judge is an ordered compare, close to `SUBMIT_SORT`, so the code should extend the sort judgement helper instead of copying it.
- **WeChat feasibility:**
  - `wx.onCompassChange` / `startCompass` are already in use.
  - iOS compass accuracy varies, hence 20° tolerance plus the tap fallback.
  - Location prompts follow the existing "foreground only + explain the purpose first" rule.
- **Effort:** M.

---

## 6. Feasibility notes for a WeChat mini program

- **Package size:** new kits belong in the `pages/playkit` subpackage, which has a 1950 KB estimated cap per package (`node scripts/lib/package-graph.js`). Kits A and B are mostly WXML/WXSS plus small JS; kit C reuses the compass code.
- **Drag:** use tap-to-place as the default; drag is optional (fragile `movable-view` on low-end Android).
- **Sensors:** compass and photocheck already handle the "sensor broken" path, so reuse it.
- **No local judging and no answer leaks:** every concept above keeps answers in the server config and strips them in `AdvancedGamePublicProjection`. Closeness returns a count only beneath a threshold.
- **Ask-first items under AGENTS.md:** new actions and judging shapes (recs 1, 2, 5, 8, kits A–C); scoring-policy changes (penalty floor); anything touching RBAC is out of scope. No new tables are needed (session JSON state); a migration file is needed only if per-session seeds must be queryable.

## 7. Method and limits

- **Kit code:** read with file:line references, and spot-checked: sort header :1-9, `mistakeCooldownSec` clamp in `AdvancedGameRuntimeServiceImpl.java:3689-3691`, `HINT_AT=3` in hidden, `cappedTries` in qa :76-80, `WrongReplies.lastNearMiss`, `AccusationOutcomePolicy` clue gate.
- **Web research:** WebSearch only (WebFetch blocked by the network allowlist). Citations are search-result pages; **[unverified]** marks unconfirmed recollection.
- **Missing input:** `docs/game-design-skill-draft/SKILL-DRAFT.md` is absent from this repository.
- **No code, configuration, database or deploy changes.** Documentation only, on branch `review/games-1221-g2`.
