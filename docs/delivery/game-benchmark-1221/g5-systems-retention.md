# G5 · Systems, progression, retention & game architecture benchmark (1221)

> Researcher lane: game-benchmark-g5 (cloud, read-only for code). Date: 2026-12-21.
> Scope: 16 games/products + 5 data-driven content engines → compared with 城瘾's current architecture (master `8026a0c9`) → top 10 ranked recommendations + a target architecture for a shared reactive content system (rules + facts + lines).
> No code changed, no production access, no deploys. Every code claim below cites a repo path; every external claim cites a source or is marked **[general knowledge, not re-verified]**.

---

## 0. Executive summary

### 中文摘要

1. **城瘾已经有引擎的大部分零件，但它们彼此不认识。** 现在有 40 个客户端 kit、后端 35 个 key 加 10 个 addon、outcomeRules 里 30 个主玩法、三套条件语法（outcomeRules effects、节点 `requires/when`、章节块 `when`）、一张 6 个事件类型的 NPC 台词缓存、hintLadder 和 Cast TTS。缺的是**一个共享的“事实→规则→台词”查询层**，以及**一份单一的 kit 清单**。
2. 最值得偷的，是 **Valve 的 Dynamic Response System**（L4D，Ruskin GDC 2012），以及 **Supergiant《Hades》的条件台词数据**：先把世界状态整理成事实集合，再让最具体的那条规则胜出，台词播出后把记忆写回状态。它可以一次性统一 NPC 陪伴、Cast 语音、提示、答错回复、终章回顾这五个出口。
3. 留存上，城瘾是**线下、地点绑定、有出行成本**的产品，不能照抄 Duolingo 式日连胜或 Genshin 式体力。应该偷的有四样：
   - **Wordle 式“每城每日一题＋无剧透分享格”**：线上也能玩，引导到线下路线。
   - **Animal Crossing 式真实日历季节活动**：用数据驱动，替换现在写死的圣诞代码。
   - **Strava Local Legends 式“常客”称号**：奖励频次而不是速度，对商家友好。
   - **Stardew 式收集套组（bundle）**：徽章和物件卡凑齐一套就给奖励。
4. UGC 上偷 **Mario Maker 的“作者必须自己通关才能上架”（clear check）**，再加 **Roblox 的人均质量信号排序**。我们已有 EXPERIMENTAL→VERIFIED 状态和 `recommendation_score_daily`，缺的是“作者实走证明”与信号定义。
5. **Top 3 先做：**
   - ① 统一条件语法与 kit 清单（S–M）：清掉 compare、accusation 这类漂移，后面所有工作都建在它上面。
   - ② 反应式台词库 MVP（M）：在 `npc_line_cache` 上加 `criteria_json` 并做一个查询服务，不新建插件框架。
   - ③ 每日城谜＋分享格（M）：复用 qa kit 和海报组件。

### English

- **Diagnosis.** 城瘾 already owns most of the parts of a data-driven game engine:
  - a frozen per-node JSON config with a 3k-line validator;
  - server-authoritative judging with idempotent receipts;
  - an outcome engine (`pass/fail → costs/effects/nextStep`);
  - a theme state-key registry;
  - narrative blocks with `when` conditions, hint ladders, NPC line variants and TTS.

  These parts do not compose. There are **3 condition grammars**, **3 kit registries that disagree** (40 client / 35+10 backend / 30 outcome mains), and **6 hard-coded NPC event types**. Seasonal content is **hard-coded per theme** (the Christmas modules on both client and server).
- **Biggest steal.** Valve's rule-database response system and Supergiant's condition-tagged dialogue data. A single `query(concept, facts) → best line + memory write-back` service could drive NPC chatter, cast voice, hints, wrong-answer replies and finale recaps. Writers would author rows, not code.
- **Retention.** Choose rituals that fit an *offline, location-bound* product:
  - a daily city puzzle with a spoiler-free share grid (Wordle);
  - a real calendar of seasonal overlays expressed as data (Animal Crossing / Fortnite seasons);
  - consistency titles per node (Strava Local Legends);
  - collection sets (Stardew bundles).

  Avoid stamina/energy gates and punitive daily streaks. They fit badly when play costs a trip across the city, and Genshin's resin is the cautionary example.
- **UGC.** Add a clear-check gate (Mario Maker): an author must complete their own route in preview with proof before market submission. Rank on per-user quality signals (Roblox), on top of the existing `EXPERIMENTAL → VERIFIED` meta and `recommendation_score_daily`.

**Top 10 at a glance** (details in §3):

| # | Recommendation | Steal from | Effort |
|---|---|---|---|
| 1 | One condition/criteria grammar + one kit manifest (generated client/server lists, drift test) | articy templates, Valve criteria | S–M |
| 2 | Reactive line database MVP (rules + facts + lines) for NPC / cast / hint / wrong-reply | Valve DRS, Hades, Yarn Spinner 3 saliency | M (MVP) → L |
| 3 | 每日城谜 daily shared puzzle + spoiler-free share grid | Wordle | M |
| 4 | Season / city-event overlay as data, retire hard-coded Christmas modules | Animal Crossing, Fortnite, Genshin versions | M–L |
| 5 | Generic share grid / recap generator from outcome receipts | Wordle, Strava activity card | S–M |
| 6 | Badge engine v2: aggregates, windows, collection sets (bundles) | Stardew bundles, AC museum | M |
| 7 | Lenient weekly city streak with freeze | Duolingo (adapted) | M |
| 8 | UGC clear-check gate + quality-signal ranking + creator analytics | Mario Maker 2, Roblox, Slay the Spire metrics | M |
| 9 | Node "常客 / Local Legend" titles, merchant-facing | Strava | S–M |
| 10 | Party / role mode: phone as private controller over shared screen or poster | Jackbox, Codenames | M–L |

> Note: `docs/game-design-skill-draft/SKILL-DRAFT.md` (named in the task brief) **does not exist** on master or on any remote branch checked (`git ls-remote` grep for skill/1221). This study therefore uses the two root AGENTS files and the COORDINATOR reuse docs as the design contract.

---

## 1. Current 城瘾 architecture (read from code)

| Area | What exists | Where |
|---|---|---|
| Kit registry (client) | `KIT_TYPES`, 40 types; one `wx:elif` dispatcher; all events funnel into a single `kitaction` | `chengyinhub-xcx/pages/playkit/components/playkit/index.js:5-41` |
| Kit registry (server) | `GameplaySupportMatrix`, 35 type keys + 10 addons, tagged PROOF / NO_BRIDGE / PRESENTATION | `chengyinhub-system/.../service/support/GameplaySupportMatrix.java:31-68` |
| Config schema | Per-node `advanced_config_json`, `SCHEMA_VERSION=1`, 64 KB cap. Sections per kit plus root controls (`hintLadder`, `requires`, `effects`, `roleViews`, `interactionRules`, `outcomeRules`) | `.../support/AdvancedGameConfigValidator.java` (3151 lines) |
| Outcome rules | `{version:1, pass:{reply, images, costs[statKey], effects[var INC/FLOOR], nextStepId}, fail:{…}}`; per-option `after` overrides; exactly one main kit from `MAIN_GAMEPLAYS` (30); decisions stored once per `attemptId`; settle charges cost atomically | `.../support/GameplayOutcomeRules.java`, `GameplayOutcomeEngine.java` |
| Condition grammar #2 | Node `requires` / `when`: EQ, NE, GT, GTE, LT, LTE, HAS_TAG, NODE_COMPLETED; effects SET, INC, ADD_TAG; keys `clue / relation / counter.* / tag.*` registered in `theme_state_key` | validator :100-102; `migration_20261022_theme_state_key_attribute_def.sql` |
| Condition grammar #3 | Chapter blocks `when` = HAS_TAG on `tag.*` / `thought.*.done`; block types text/voice/branch/reveal… | `.../impl/ChapterFlowCompiler.java:57, :570`; `ChapterNarrativeBlocks.java:420-426` |
| Runtime | `/api/play/advanced/{start,action,receipt,state,leaderboard}`; config snapshot frozen at start; CAS `version`; idempotency key ledger | `ApiAdvancedPlayController.java`; `AdvancedGameRuntimeServiceImpl.java`; `game_runtime_session`, `play_attempt_log` |
| NPC lines | `npc_line_cache(profile_id, event_type ∈ {enter, checkin_success, answer_wrong, answer_right, near_merchant, activity_finish}, node_id, variants_json, audit_status, version)`; `npc_route_egg` (geofenced) | `sql/base_schema_20260818.sql:3176` |
| Voice | Cast TTS `castLineVoice` → DashScope client, preset + audio cache; chapter narration through the background audio player | `TopicRouteRuntimeServiceImpl.java:4342`; `pages/play/utils/story-narration.js`, `cast-play.js` |
| Hints | `hintLadder` ≤ 6 levels (TEXT / IMAGE / LETTER / DIGIT / ANSWER / SKIP / POOL_TRIM), free uses per run, quota table | validator; `play_help_run_quota`; `pages/play/utils/play-help-panel.js` |
| Badges | `growth_badge.unlock_rule_json`; **`RuleEvaluator` only checks `observed ≥ threshold`**; aggregate and window (e.g. `natural_day_streak`) are ignored, and callers pre-aggregate | `chengyinhub-system/.../badge/RuleEvaluator.java:9-37` |
| Collections | `node_medal_claim`, `member_collectible`, `player_object_card`, `roam_stamp`, `play_bingo_card`, `theme_character` | various migrations |
| Inventory | No table. Items live in `themeRuntimeConfig.items` and session `state_json` | `.../support/ThemeRuntimeEngine.java`; `pages/play/theme-backpack.wxml` |
| Seasons / streaks / achievements | **Not found** as entities. Christmas is hard-coded: `xmas-end.js`, `carol-items.js`, `carol-*` / `xmas-*` components, `ApiXmasCardController` (14 endpoints) | xcx `pages/play/utils/`, `pages/playkit/` |
| Daily | `dailysign` and `slowtask` kits; `growth_mission.daily_limit` | — |
| City pass | `platform_pass_plan / order / membership / claim` (YEAR / MONTH) | `migration_20261110_platform_pass.sql` |
| Authoring | Node editor `pages/publish/temp/index.js` (4051 lines); topic editor `pages/publish/fabu/index.js` (9809 lines); template market `cms_topic_template_meta` (EXPERIMENTAL → VERIFIED, `is_official`); adoption receipts | — |
| UGC moderation | Merchant node audit, `audit_task / record / appeal`, media review; curation via `community_featured_entry`, `recommendation_score_daily` | — |
| Share | `components/cy/completion-share-card`, `proto-sheets/poster.js`, `dailysign-poster.js`, `roam_share_snapshot`; Christmas photo grid in `xmas-end.js` | — |
| Social / party | Clubs, follows, IM, teams (`multiplayer` addon SEQUENTIAL / ROLE_BASED), `roleViews` | — |

**Structural gaps that the benchmark keeps pointing at:**

- **G1, registry drift.**
  - `compare` has a client kit and a validator, but no matrix entry and no `MAIN_GAMEPLAYS` slot.
  - `accusation` and `hangman` are client-side Questo additions.
  - `journeycheck` is intentionally kept out of the client list.
- **G2, three condition grammars.** Outcome effects (`INC / FLOOR` on `sys.* / counter.*`), node `requires` / `effects`, and chapter `when` (HAS_TAG only).
- **G3, event-typed NPC lines.** The 6 event types are fixed and carry no conditions, priority, memory or "said-once". There is no shared selection logic across NPC, cast, hint and reply.
- **G4, hard-coded seasons.** There is no time-window or overlay entity. The Christmas modules duplicate the purpose of a generic season overlay.
- **G5, threshold-only badges.** There are no windowed aggregates, no sets, and no streak entity.
- **G6, no author proof-of-play gate** before market submission, and no creator-facing funnel analytics.

---

## 2. Benchmark: 16 games/products + 5 content engines

Legend: **Feas.** = feasibility in a native WeChat mini program + RuoYi monolith. **Effort** S ≤ 1 wk, M 2–4 wk, L > 1 month (one dev, incl. tests).

### 2.1 Animal Crossing (New Leaf / New Horizons)

- **Core loop:** daily check-in on a living town: collect, sell, decorate, chat. The world runs on the console's real-time clock.
- **Progression/retention:**
  - Real calendar seasons and holidays.
  - Items and creatures available only in certain months or hours.
  - The museum works as a collection log.
  - Eguchi and Kyogoku at GDC 2014: tying items and events to particular times of year "helps reinforce the idea that life in Animal Crossing moves on, with or without you" ([Game Developer](https://www.gamedeveloper.com/design/diversity-communication-and-i-animal-crossing-new-leaf-i-); [NintendoWorldReport GDC 2014](https://nintendoworldreport.com/feature/36895/gdc-2014-animal-crossing-developers-discuss-franchises-communication-and-diversity)).
- **Content/data architecture:**
  - Calendar-keyed availability tables (creatures × month × hour × hemisphere).
  - In New Horizons, seasonal events only begin once an online data update arrives, even if the clock is changed ([GamesRadar](https://www.gamesradar.com/animal-crossing-new-horizons-developers-think-playing-without-time-travels-best-in-the-long-run)). Events are shipped as data and enabled by server-delivered schedules.
- **Authoring:** internal. Events are data packages released ahead of their date.
- **STEAL:**
  - A **season overlay** entity `{city, window, overlay: lines pack, badge set, kit variants, map skin}`.
  - **"Only this month" collectibles** per city, such as the night-only stamps at a merchant.
  - A **city museum** (collection log per city).
  - Server time is the only clock. Never trust the client clock.
- **Feas.:** high. The server already freezes config snapshots, so an overlay is "config + window".
- **Effort:** M–L. Rec #4.

### 2.2 Stardew Valley

- **Core loop:** a farm day of plant, forage, mine, gift and sleep, in 28-day seasons.
- **Progression/retention:**
  - The Community Center **bundles** (turn in sets of items, sometimes at a quality level, to unlock town upgrades) ([Wikipedia](https://www.wikipedia.org/wiki/Stardew)).
  - Friendship hearts unlock **heart events**.
  - Fixed-date festivals, some gated by hearts (e.g. the Flower Dance needs ≥ 4 hearts) ([Destructoid calendar](https://www.destructoid.com/stardew-valley-events-calendar/)).
  - Open-ended by design so players "would not feel rushed" (Wikipedia).
- **Content/data architecture:**
  - Events are data files whose keys carry **precondition strings**: friendship points, time window, weather, day of week, seen-event flags. The engine scans the candidates for the current location and plays the first whose preconditions hold.
  - The 1.6 update was focused on modder support ([PC Gamer](https://www.pcgamer.com/life-sim/stardew-valley-16-update-live-patch-notes/)).
  - **[general knowledge, not re-verified: Data/Events precondition syntax; Content Patcher ecosystem]**
- **Authoring:** plain data plus a modding API. A huge UGC ecosystem grew from data-first design.
- **STEAL:**
  - **Bundles = collection sets**, e.g. "collect the 6 old-street merchant medals → unlock the hidden finale chapter". This needs badge engine v2 (#6).
  - **Heart-event pattern for NPCs:** a relation counter threshold plus location plus time window triggers a one-time story beat. `relation.*` keys already exist in `theme_state_key`.
  - **Event preconditions as data rows**, which is exactly the reactive-rule model (§4).
- **Feas.:** high. **Effort:** M.

### 2.3 Hades (Supergiant) — narrative woven into runs

- **Core loop:** roguelite run → die → return to the House → talk to the cast, spend meta-currency → next run.
- **Progression/retention:**
  - Death is a narrative device. Every return is rewarded with new, context-aware dialogue.
  - The script is "extremely reactive" ([GameSpot](https://gamespot.com/articles/hades-writer-explains-script-philosophy-after-player-discovers-incredible-detail/1100-6482650/)).
  - GDC 2021, "Breathing Life into Greek Myth: The Dialogue of Hades" (Kasavin & Korb) ([GDC news](https://gdconf.com/news/dive-dialogue-hades-gdc-2021); [Game Developer](https://gamedeveloper.com/audio/dive-into-the-dialogue-of-i-hades-i-at-gdc-2021)).
  - Narrative rewards are part of the death cycle ([Game Developer](https://gamedeveloper.com/design/how-supergiant-weaves-narrative-rewards-into-i-hades-i-cycle-of-perpetual-death)).
- **Content/data architecture:**
  - Each character owns pools of conversations. Every conversation carries **requirement predicates** on game state: lines seen or not seen, runs completed, boss killed with weapon X, relationship level.
  - It also carries **play-once / priority** flags. When the player meets an NPC, the highest-priority eligible conversation plays, and its ID is recorded so it never repeats.
  - Pools are ordered roughly as story-critical > reactive-to-last-run > ambient filler. The filler means there is always a fallback.
  - The shipped game exposes these as plain-text Lua data tables, which modders edit. The official internals are not formally documented ([community notes](https://saschb2b.github.io/game-mechanics/games/hades/sources)). **[general knowledge, not re-verified: Lua table field names]**
- **Authoring:** writers own the data tables. Voice is recorded per line ID, and the composer/VO director works from the same IDs (GDC 2021).
- **STEAL:**
  - **Line pools with requirement predicates + play-once memory + priority tiers + guaranteed fallback.**
  - "React to your last run": city routes can react to the previous node result, hints used, time taken, weather, or a revisit.
  - **Voice per line ID** maps directly onto `CastVoiceAudioCache`. Pre-synthesise TTS per (line_id, version).
- **Feas.:** high. Most of the needed facts already live in `state_json` and `outcomeAttempts`. **Effort:** M → L. Rec #2.

### 2.4 Slay the Spire

- **Core loop:** draft cards and relics on a branching map, fight, repeat; ascension levels give meta-progression.
- **Progression/retention:** unlocks per character, ascension difficulty ladder, daily climb (a shared-seed daily run with a leaderboard).
- **Content/data architecture:** cards and relics are data plus small hooks. **Metrics-driven balance:** a home-made analytics tool logged every run of every tester. The key metrics were pick rate when offered and presence in winning decks ([GDC 2019 news](https://gdconf.com/news/learn-slay-spires-successful-metrics-driven-approach-game-balancing-gdc-2019); [Game Developer 2018](https://gamedeveloper.com/design/how-i-slay-the-spire-i-s-devs-use-data-to-balance-their-roguelike-deck-builder)).
- **Authoring:** internal, plus Steam Workshop mods.
- **STEAL:**
  - **Per-kit / per-node telemetry dashboard**: pass rate, hint-ladder depth used, abandonment at node, time-to-complete.
  - Give it to authors and merchants as "this node is too hard: 62% use hint 3". A daily seed ≈ the daily city puzzle (#3).
- **Feas.:** high. `play_attempt_log` and receipts already hold the raw data. **Effort:** M (folded into #8).

### 2.5 Duolingo

- **Core loop:** short daily lesson → XP → streak extended.
- **Progression/retention:**
  - The streak, with **Streak Freeze** (up to two equipped) ([Duolingo blog](https://blog.duolingo.com/how-duolingo-streak-builds-habit)).
  - Learners who reach a 7-day streak are 3.6× more likely to finish their course (same source).
  - Separating the streak from the daily goal raised the share of daily learners with a 7+ day streak from about a third to just over half in a year ([Duolingo blog](https://blog.duolingo.com/improving-the-streak)).
  - 600+ streak experiments; "commit to my goal" copy beat "continue" ([Lenny's Newsletter](https://www.lennysnewsletter.com/p/behind-the-product-duolingo-streaks)).
  - Leagues and quests sit on top.
- **Content/data architecture:** server-driven experiment flags on every surface; streak state is server-side and timezone-aware.
- **STEAL:**
  - **Streak with forgiveness**, adapted to cadence. A *weekly* city streak (≥ 1 qualifying action per week: a daily puzzle, a node check-in, a dailysign) with 1–2 freezes earned through play. Never a daily outdoor streak.
  - Lower the bar to extend the streak (the online daily puzzle counts). Run copy experiments.
- **Feas.:** high. Needs a streak entity or a windowed badge aggregate (#6/#7). **Effort:** M.

### 2.6 Wordle

- **Core loop:** one puzzle per day, the same for everyone, 6 guesses.
- **Progression/retention:**
  - Scarcity (one per day, inspired by NYT Spelling Bee).
  - The **spoiler-free emoji share grid**: a player in New Zealand typed grids by hand and Wardle productised it in December 2021 ([TechCrunch](https://techcrunch.com/?p=2256733); [NPR](https://www.npr.org/2022/01/14/1072980440/a-simple-word-game-is-the-newest-social-media-phenomenon); [Wikipedia](https://en.wikipedia.org/wiki/Wordle)).
  - Wardle also reflected on it at GDC 2022 ([Game Developer](https://www.gamedeveloper.com/marketing/josh-wardle-reflects-on-the-the-unconventional-road-to-wordle-s-success)).
- **Content/data architecture:** a date-indexed answer list. Puzzle index = days since epoch. Stateless client, and the share text includes the puzzle number.
- **STEAL:**
  - **每日城谜 (daily city puzzle):** one shared puzzle per city per day, rendered by the existing `qa` / `estimate` / `hangman` kits from a date-indexed pool. Judging stays on the server.
  - **Share grid:** `城瘾 #128 上海 ■■□■ 3/4 💡1`. Copied as text (`wx.setClipboardData`) plus a poster image. It shows the path, not the answers.
  - The CTA links to the real route that the puzzle teases (online → offline funnel).
- **Feas.:** high. The kits exist and the poster utils exist (`dailysign-poster.js`). **Effort:** M. Recs #3, #5.

### 2.7 Fortnite

- **Core loop:** match → XP → battle-pass tiers. Seasons run roughly 10 weeks and chapters re-make the map.
- **Progression/retention:**
  - The battle pass.
  - **One-time live events** at season end, which grew more interactive in Chapters 2–3 and became rarer later, partly because of cost ([Aftermath interview with Donald Mustard](https://aftermath.site/fortnite-donald-mustard-interview/); [Dexerto list](https://dexerto.com/fortnite/every-fortnite-live-event-ranked-2910561)).
  - Chapters work as wholesale map/game overhauls with rotating limited-time modes ([Giant Bomb essay](https://www.giantbomb.com/profile/gamer_152/blog/expiration-date-fortnite-and-volatile-content/260018/)).
- **Content/data architecture:** event content is pre-shipped in the client patch, then triggered server-side at a scheduled time; playlists and limited modes are toggled remotely. **[general knowledge, not re-verified]**
- **STEAL:**
  - **Season = time-boxed overlay with a narrative arc and a reward track.** A city season pass rides on the existing `platform_pass_*` (YEAR / MONTH).
  - **"Live city moment":** a scheduled, simultaneous beat, e.g. at 20:00 on New Year's Eve every active run in 上海 gets the same reveal line. Delivered via reactive rule + `world.time` facts, not a new client.
  - Lesson: live events are expensive. Make them *content rows*, not code.
- **Feas.:** medium. Mini programs cannot push without subscription messages, so the event fires when the user next opens. **Effort:** M (on top of #4).

### 2.8 Genshin Impact

- **Core loop:** explore, then daily commissions (4 per day + bonus), then spend resin (stamina) on domains and bosses. Weekly bosses are discounted for the first 3 ([Game8](https://game8.co/games/Genshin-Impact/archives/297423); [Gamerant](https://gamerant.com/genshin-impact-most-important-daily-tasks/)). Versions ship every ~6 weeks with 2–3 flagship events.
- **Progression/retention:**
  - Daily/weekly loops plus a gacha.
  - Heavy criticism of resin as a late-game gate ([PC Gamer](https://pcgamer.com/genshin-impacts-endgame-grind-is-as-frustrating-as-it-is-unnecessary); [PC Gamer on resin changes](https://pcgamer.com/genshin-impact-resin-patch-changes)).
- **Content/data architecture:** event modules reuse a small set of mechanics (combat challenge, collection, mini-game) reskinned per version. Event config ships in the version patch, is time-gated, and the hub UI is data-driven. **[general knowledge, not re-verified]**
- **STEAL:**
  - **Event = existing mechanic + new skin + window + reward table.** This is exactly the repo's reuse rule (全游戏复用索引: config-only reuse first).
  - A **weekly cadence board**: "this week in your city: 3 featured nodes, 1 merchant challenge".
  - **Do not steal:** stamina/resin or gacha for real-world play.
- **Feas.:** high for the cadence board. **Effort:** M (shares #4).

### 2.9 Jackbox Party Packs

- **Core loop:** a host screen shows a 4-letter room code; players join from a phone *browser*; each round the phones take private input and the shared screen reveals and scores it.
- **Progression/retention:** none across sessions. Retention comes from a social occasion and fresh prompts. Phone input is deliberately simple: a limited component pool ([Built In](https://builtin.com/articles/jackbox-games-design-party-pack); [Jackbox how-to](https://www.jackboxgames.com/how-to-play)).
- **Content/data architecture:**
  - Server rooms keyed by a short code; rejoin with the same code and name.
  - Prompts are content databases with a profanity filter.
  - A comparable open pattern: a room hub mapping code → room object ([Cloudflare dev spotlight](https://blog.cloudflare.com/developer-spotlight-guido-zuidhof-full-tilt/)).
- **STEAL:**
  - **Team mode where each phone is a private controller.** The shared "screen" is a merchant's tablet/TV, or a printed poster with a QR code.
  - Room join via mini-program QR (`scene` param) plus a 4-character fallback.
  - The phone UI reuses the kit components with a tiny component pool.
- **Feas.:** medium. Real-time needs polling or WebSocket (`wx.connectSocket`), and the RuoYi backend has no realtime hub today. `game_broadcast*` tables exist. **Effort:** L. Rec #10.

### 2.10 Codenames (board game; Vlaada Chvátil / CGE)

- **Core loop:** two teams; the spymaster sees the secret key card and gives one-word clues; teammates guess on the shared grid.
- **Progression/retention:** none. Replayability comes from a large word pool × a random key card.
- **Content/data architecture:** asymmetric information through **role views** of the same state. Word packs are content. **[general knowledge, not re-verified]**
- **STEAL:**
  - **`roleViews` already exist in the config.** Build a "侦探 / 线人" mode: one teammate's phone shows the clue map, the others see the street.
  - The server filters the projection by role. The guess is judged on the server, so nothing leaks to the client.
- **Feas.:** high, because the server already filters projections. **Effort:** M (with #10).

### 2.11 Ring Fit Adventure

- **Core loop:** an RPG where every attack or defence is a physical exercise. The overworld is a path you jog along. Bosses, levels and crafting sit on top ([Wikipedia](https://en.wikipedia.org/wiki/Ring_Fit_Adventure); [Kotaku](https://kotaku.com/nintendo-s-new-exercise-adventure-game-is-ingenious-ev-1839133470); [GoNintendo on its conception](https://gonintendo.com/stories/368192-nintendo-shares-insight-into-ring-fit-adventure-s-conception-how)).
- **Progression/retention:**
  - Light comedic story and exercise puns.
  - The RPG layer is deliberately simple, for accessibility (reviews).
  - The game suggests stopping when you've done enough, so it does not punish rest. **[general knowledge, not re-verified]**
- **STEAL:**
  - **Walking IS the mechanic.** `walk` / `steps` / `compass` kits as "combat" between nodes: distance fills a gauge that unlocks the next story beat.
  - Story lines react to effort facts (`run.steps`, `run.elapsed`).
  - Healthy-play messaging ("今天走够了") instead of streak panic.
- **Feas.:** high; the step kits exist. **Effort:** S–M (content + reactive lines).

### 2.12 Strava

- **Core loop:** record activity → post to feed → kudos → segment rank → challenges.
- **Progression/retention:**
  - **Segments** (user-created stretches of road with leaderboards).
  - KOM / QOM.
  - **Local Legends**: the most efforts on a segment over a rolling 90 days, rewarding consistency, not speed. It was built because speed leaderboards were unreachable in many areas ([Cycling Weekly](https://cyclingweekly.com/news/latest-news/strava-unveil-new-segment-feature-that-lets-you-a-top-leaderboards-without-being-fastest-457564); [BikeRadar](https://www.bikeradar.com/news/strava-local-legend/); [DC Rainmaker](https://dcrainmaker.com/2020/06/strava-legends-feature.html)).
  - Kudos are the social currency ([UX Collective](https://uxdesign.cc/why-over-100-million-athletes-are-hooked-on-strava-545708e17552)).
- **Content/data architecture:** UGC segments matched against GPS tracks; precomputed leaderboards per segment and window.
- **STEAL:**
  - **Node = segment.** "常客" title per node or merchant over 90 days. Merchants love it: it drives repeat visits.
  - Kudos on finished runs inside clubs.
  - Author-created mini-segments (a 3-node micro-route) as lightweight UGC.
- **Feas.:** high. `node_medal_claim` and check-in rows exist, and `/api/rank/list` is scoped. **Effort:** S–M. Rec #9.

### 2.13 Super Mario Maker 2

- **Core loop:** build a course → upload → others play, like, comment.
- **Progression/retention:** maker points, endless challenge, upload slots that grew over time ([Nintendo news: 32 → 64](https://supermariomaker.nintendo.com/news/course-upload-limit-increase); [GameSpot](https://www.gamespot.com/articles/super-mario-maker-2-now-lets-you-upload-a-lot-more/1100-6472553/)).
- **Content/data architecture:** **clear check**: the creator must beat their own course before upload, with clear conditions as optional data ([Shacknews](https://shacknews.com/article/112641/how-to-upload-levels-in-super-mario-maker-2-course-maker); [clear conditions](https://shacknews.com/article/112654/how-to-set-clear-conditions-in-super-mario-maker-2)). Tags and course IDs.
- **STEAL:**
  - A **clear-check gate for 城瘾 UGC routes.** Market submit requires a preview run receipt for every node, by the author or a co-author, using the existing receipts.
  - The gate removes broken routes before human review and lowers moderation load.
  - Upload quota that grows with quality (VERIFIED routes unlock more slots).
- **Feas.:** high. Receipts and `TopicRoutePublishGate` exist. **Effort:** S–M. Part of #8.

### 2.14 Roblox (discovery)

- **Core loop:** browse Home → play an experience made by creators.
- **Retention/curation:**
  - The Recommended For You ranking is based on **per-user** engagement: play-through rate, first-play bounce, play days per user, playtime per user, co-play, then monetisation.
  - Signals from users acquired through ads or curation are excluded from ranking.
  - Genre is not an explicit factor ([Discovery docs](https://create.roblox.com/docs/discovery); [Discovery FAQ](https://create.roblox.com/docs/discovery-faq); [Roblox newsroom 2026-06](https://about.roblox.com/newsroom/2026/06/optimizing-discovery-great-games-reach-millions-players-roblox)).
- **STEAL:**
  - Define `recommendation_score_daily` inputs as **per-player quality signals**: start→finish rate, node-1 bounce, revisit rate, rating, hint-3 rate (a negative signal).
  - Exclude organiser-pushed traffic from the score.
  - Give creators the same numbers.
- **Feas.:** high (batch job in `chengyinhub-quartz`). **Effort:** M. Part of #8.

### 2.15 Dreams (Media Molecule)

- **Core loop:** create anything in a PS4/PS5 suite; Dream Surfing to play others' work.
- **Curation:**
  - Algorithmic recommendation plus a staff curation team.
  - Two-weekly jams and collections.
  - Seasonal showcases.
  - Curation was the top criticism ([Game Developer](https://www.gamedeveloper.com/marketing/ad-infinitum-handling-community-curation-on-a-cosmic-scale-in-dreams); [Kotaku](https://kotaku.com/media-molecule-talks-curation-and-the-future-of-dreams-1846560617)).
  - The human curation team was let go in 2024 ([Dreams news 2024](https://docs.indreams.me/en/whats-happening/news/curation2024)).
- **STEAL:**
  - **Jams as curation**: a monthly "city theme jam" where authors build a 3-node route for a prompt, and winners are featured via `community_featured_entry`.
  - Lesson: curation that depends on a staff team is fragile. Make the signals (#8) carry most of the load.
- **Feas.:** high. **Effort:** S (process + featured entry).

### 2.16 Content engines

| Engine | Model | Authoring | What to steal |
|---|---|---|---|
| **Valve Dynamic Response System** (L4D/L4D2/Dota; Ruskin GDC 2012) | Query = a set of world facts (who, concept, map, health, …). **Rules** = criteria over facts. The engine scores matching rules and picks the **most specific** (most criteria matched). A rule points at a **response group** with flags (no-repeat, sequential, weights). Responses can **write facts back** (memory), so later rules see "already said X" | Writers edit text rule files, not code: "let writers write" | The whole model. It is §4 of this doc. Sources: [GDC Vault](https://gdcvault.com/play/1015528/AI-driven-Dynamic-Dialog-through), [slides PDF](https://cdn.fastly.steamstatic.com/apps/valve/2012/GDC2012_Ruskin_Elan_DynamicDialog.pdf), [Emily Short write-up](https://emshort.blog/2012/03/16/gdc-2012-talk-on-dynamic-dialogue/), [Valve wiki: Concepts / Criteria / Rules / Response Groups, highest score wins](https://developer.valvesoftware.com/wiki/Response_Rules) |
| **Supergiant (Hades)** | Per-character conversation pools with requirement predicates, play-once, priority tiers, fallback filler | Writer-owned data tables; VO per line ID | Priority tiers + guaranteed fallback + voice per line ID (§2.3) |
| **ink** (inkle) | Script language: knots/stitches, choices, variables, **automatic visit counts** usable in conditions; compiles to JSON, runtimes in C# and JS ([ink docs](https://www.github.com/inkle/ink/blob/01898140be43d29baac70c1cb6544bdb10164209/Documentation/WritingWithInk.md); [open-sourcing post](https://gamedeveloper.com/design/open-sourcing-80-days-narrative-scripting-language-ink)) | Inky editor; text-first | **Visit counts as free facts** (`node.X.visits`, `line.Y.seen`). Compiled JSON is close to our `ChapterFlowCompiler` output. Do not embed an ink runtime (licence fine, but it would be a second narrative grammar) |
| **Yarn Spinner** | Nodes of lines + `<<commands>>`, variable storage, line IDs (`#line:`) for localisation/VO. v3 adds **storylets: node/line groups with `when:` conditions and a saliency strategy** that prefers more specific, less-recently-seen content **[general knowledge, not re-verified: v3 feature names]** | Text editor + VS Code extension | **Saliency strategy** = our selection policy (specificity, then recency). **Stable line IDs** for TTS cache and audit |
| **articy:draft** | Visual flow editor + **entity templates with typed properties**, global variables, an expression language for conditions/instructions; exports JSON to engines **[general knowledge, not re-verified]** | GUI for writers and designers | **Typed templates** ≈ our kit config schema. A single schema should generate editor forms, validator and client list (fixes G1). Also a spreadsheet-style line editor with VO status |

---

## 3. Top 10 recommendations (ranked)

Ranking = (retention or authoring impact) × (fit with an offline, location-bound product) ÷ effort, weighted toward items that unblock others. Every item obeys the repo rules: extend the original owners, add no plugin loader and no per-theme module, add a new table only with a stated reason, keep the server authoritative, and put DDL in `sql/migration_*.sql` (Ask-first for production DDL).

### #1 One criteria grammar + one kit manifest — **S–M** (foundation)

- **Problem:**
  - G1, registry drift: 40 client kits vs 35 + 10 backend vs 30 outcome mains; `compare` and `accusation` drift.
  - G2, three grammars.
- **Do:**
  - A single checked-in manifest, e.g. `chengyinhub-system/src/main/resources/gameplay/kits.json`, with `{key, clientType, kind, proofScope, mainGameplay, actions[]}`.
  - `GameplaySupportMatrix` and `MAIN_GAMEPLAYS` load from it.
  - A build script emits the client `KIT_TYPES` and `kit-kind.js` tables.
  - A unit test fails on drift.
  - Promote the node `requires/when` grammar (EQ…NODE_COMPLETED, SET/INC/ADD_TAG) to **the** criteria language. Chapter `when` and outcome effects become subsets validated by the same `CriteriaValidator`.
- **Steal:** articy typed templates; Valve criteria.
- **Test:** a manifest/matrix parity test, plus a validator test running the same criteria fixtures through all three call sites.

### #2 Reactive line database (rules + facts + lines) — **M for MVP, L for full**

- **Problem:** G3. NPC lines are keyed by 6 fixed events with no conditions or memory. Cast voice, hints, wrong replies and recap each have their own selection logic.
- **Do (MVP, no new table):**
  - Add `criteria_json`, `priority`, `once_scope`, `cooldown_sec` and `concept` (generalising `event_type`) to `npc_line_cache` through a migration.
  - Add a `ReactiveLineService.query(concept, facts)` in `chengyinhub-system`.
  - Feed facts from the session `state_json`, outcome receipts and the member profile.
  - First consumers: the companion (`play-companion`) and `WrongReplies`.
  - Full design in §4.
- **Steal:** Valve DRS; Hades priority tiers + fallback; Yarn Spinner saliency; ink visit counts.
- **Test:**
  - Golden fact-set fixtures → expected line ID.
  - A "most specific wins" test.
  - A play-once test across replays (idempotent with the receipt).
  - Two topics with different line packs run the same service (reuse proof per AGENTS).

### #3 每日城谜: daily shared puzzle — **M**

- **Do:**
  - A date-indexed pool per city (`content_daily_pool`, or rows in an existing template library with a `daily_date` key).
  - Render with existing kits only (`qa`, `estimate`, `hangman`, `pricepair`) and judge on the server via `/api/play/advanced/action`.
  - One attempt set per member per day, keyed on server date.
  - The result CTA deep-links to the route that the puzzle teases.
- **Steal:** Wordle, plus the Slay the Spire daily climb.
- **Guard:**
  - Answers are never in the client payload before submission.
  - Puzzle IDs are not guessable for future dates (pool rows are served only when date ≤ server today).

### #4 Season / city-event overlay as data — **M–L**

- **Problem:** G4. The Christmas modules (`xmas-end.js`, `carol-*`, `ApiXmasCardController`) are a one-off season written in code.
- **Do:**
  - An overlay config `{seasonKey, city, startAt, endAt, linePack, badgeSet, kitVariants, mapSkin, rewardTrack}` resolved on the server.
  - It is merged into the frozen config snapshot at `start`, so in-flight runs are stable.
  - The reactive layer gets `world.season`, `world.date`, `world.hour` facts.
  - Port Christmas onto it as the first tenant, and keep the old endpoints until the port is verified.
  - Optionally hook into `platform_pass_*` for a season reward track.
- **Steal:** Animal Crossing (server-delivered event schedule); Fortnite seasons and live moments; Genshin "mechanic + skin + window".

### #5 Generic share grid / recap generator — **S–M**

- **Do:**
  - Build one function `shareGrid(receipts) → {text, cells[]}`, driven only by server receipts (PASS / FAIL / hint depth / skipped).
  - The text version goes to the clipboard. The image version reuses `proto-sheets/poster.js` and `completion-share-card`.
  - Generalise the Christmas photo grid in `xmas-end.js`.
  - Include a puzzle/route number and a mini-program code, never answers.
- **Steal:** Wordle; Strava activity card.

### #6 Badge engine v2: aggregates, windows, collection sets — **M**

- **Problem:** G5. `RuleEvaluator` only compares a threshold, and callers pre-aggregate.
- **Do:**
  - Implement the already-declared `aggregate`, `aggregate_field` and `window` fields (`natural_day_streak`, `rolling_days`, `distinct_count`).
  - Add a `set` rule type: all of {medal codes / object cards / stamps}.
  - That gives Stardew-style bundles and AC-style museum completion per city.
  - Evaluate on the existing trigger events. Keep "never grant on parse failure".
- **Test:** window boundaries (timezone = Asia/Shanghai, server clock), set completion, idempotent grant.

### #7 Lenient weekly city streak with freeze — **M**

- **Do:**
  - Streak unit = **ISO week**. Any qualifying action extends it: a daily puzzle, a node completion, a dailysign.
  - Freezes are earned (one per 4 weeks, max 2) and never sold.
  - Copy follows Duolingo's "commit" framing.
  - Built on #6 windows, plus a light state row or the `member_growth` extension.
- **Steal:** Duolingo, adapted. **Avoid:** daily outdoor obligation; resin-like gates (Genshin criticism).

### #8 UGC clear-check + quality-signal ranking + creator analytics — **M**

- **Do:**
  - (a) `market-submit` requires a preview receipt per node from the author's own run, enforced in the existing publish gate.
  - (b) A nightly Quartz job computes per-player signals into `recommendation_score_daily`: finish rate, node-1 bounce, revisit, rating, hint-depth, and excluding featured/organiser-pushed sessions.
  - (c) An author dashboard with pass rate and hint use per node.
  - (d) A monthly theme jam feeding `community_featured_entry`.
- **Steal:** Mario Maker 2, Roblox Discovery, Slay the Spire metrics, Dreams jams.

### #9 Node "常客" titles (Local Legends) — **S–M**

- **Do:**
  - Per node or merchant, the member with the most qualifying check-ins in a rolling 90 days holds the title.
  - Top-10 view via `/api/rank/list` scope `NODE`.
  - A merchant-facing count of regulars.
  - Reactive fact `member.isLocalLegend(node)`, so the NPC greets the regular differently. Ties into #2.
- **Steal:** Strava. **Guard:** check-in proof only (existing check-in codes / receipts), so GPS spoofing alone cannot win.

### #10 Party / role mode, phone as private controller — **M–L**

- **Do:**
  - Build on `multiplayer` ROLE_BASED + `roleViews`.
  - Join by QR `scene` or a 4-character code.
  - Each phone sees a role-filtered projection: one teammate holds the "spymaster map", the others hold the street view.
  - The shared reveal surface is a merchant screen or the team leader's phone.
  - Start with polling of `/state` and decide on WebSocket later.
- **Steal:** Jackbox, Codenames.

**Honourable mentions:**

- Ring Fit "walking is combat" content on the existing walk/steps kits (S, content only).
- Fortnite "live city moment" as reactive rules once #2 and #4 land (S on top).

---

## 4. Target architecture: shared reactive content system (rules + facts + lines)

### 4.1 Principles

1. **Server-authoritative.** The client asks "what should be said now?" only *after* an action or receipt, or on an explicit enter/idle event. Lines never reveal answers ahead of judgement, and no client-side rule evaluation decides anything.
2. **One grammar.** Criteria reuse the promoted node grammar from #1 (EQ / NE / GT / GTE / LT / LTE / HAS_TAG / NODE_COMPLETED). Effects reuse SET / INC / ADD_TAG on registered `theme_state_key` keys only.
3. **Most specific wins, then priority, then freshness** (Valve + Hades + Yarn saliency). Every concept needs a criteria-free fallback rule, enforced by a lint.
4. **Memory is state.** "Said once", cooldowns and visit counts are facts written into the existing session `state_json` (run scope) or a member-scope fact store (cross-run). They are not a separate cache.
5. **Extend owners, don't fork.** Phase 1 extends `npc_line_cache` and `theme_state_key`. A dedicated rule table comes only if Phase 1 shows a concrete need, such as rule reuse across NPCs, with the use case documented first (per the COORDINATOR reuse contract).

### 4.2 Data model

```text
FACTS  (assembled per query; never stored as a blob of their own)
  run.*      hp, luck, counter.*, tag.*, clue.*, relation.*     ← game_runtime_session.state_json
  node.*     id, outcome(PASS|FAIL), attempts, hintDepth, elapsedSec, visits
                                                                ← outcomeAttempts / receipts
  member.*   topicsCleared, isLocalLegend(node), streakWeeks, badges(set), firstVisit
                                                                ← growth / badge / check-in tables
  world.*    date, hour, weekday, seasonKey, city               ← server clock + season overlay (#4)
  memory.*   line.<id>.seen, concept.<c>.lastAt                 ← written back by effects

RULE   (Phase 1 = extended npc_line_cache row; Phase 2 = reactive_rule if justified)
  id, version, scope{topicId|nodeId|npcProfileId|seasonKey|global}
  concept      ENTER | CHECKIN_OK | ANSWER_WRONG | ANSWER_RIGHT | HINT | IDLE | NEAR_MERCHANT | FINALE | RECAP …
  criteria[]   [{key:"node.attempts", op:"GTE", value:2}, {key:"tag.met_old_li", op:"HAS_TAG"}]
  priority     0..9   (tier: STORY > REACTIVE > AMBIENT, as in Hades)
  once_scope   NONE | RUN | MEMBER
  cooldown_sec
  weight       for random choice among equals
  effects[]    [{var:"relation.old_li", op:"INC", value:1}, {var:"tag.heard_rumour", op:"ADD_TAG"}]
  lines[]      → LINE ids
  audit_status, author_id

LINE
  id (stable, like a Yarn #line id), text, speaker(npcId|cast|narrator),
  voice{preset, cachedAudioKey(version)}, sticker/image, locale
```

### 4.3 Selection algorithm (deterministic, testable)

```text
query(concept, ctx):
  F  = FactAssembler.build(ctx)                     # providers: run, node, member, world, memory
  C  = index[concept][scope chain: node → topic → season → npc → global]
  C' = [r for r in C if all(criteria match F) and not suppressed(r, once_scope, cooldown, F.memory)]
  if C' empty → error "missing fallback" (lint should make this impossible)
  best = max(C', key = (len(r.criteria), r.priority))          # most specific, then tier
  ties = [r for r in C' if same key as best]
  r    = pickFresh(ties, by memory.line.*.seen asc, then weight, seed = attemptId)
  apply r.effects + memory writes in the SAME transaction / CAS version as the action receipt
  return {lineId, text, speaker, audioUrl?}       # cached in the receipt, so a replay returns the same line
```

- **Idempotency:** the chosen line is stored in the action receipt (`topic_route_action.response_json` / `play_attempt_log`). Retries and `GET /receipt` return the same line, which is consistent with the existing replay contract.
- **Performance:** rules are indexed by (concept, scope) and cached per frozen config snapshot. A query evaluates tens of rules, not thousands, so this is O(rules × criteria) in memory.

### 4.4 Consumers (one service, five outlets)

```mermaid
flowchart LR
  A[Player action / enter / idle] --> R[AdvancedGameRuntime / TopicRouteRuntime]
  R -->|receipt + facts| Q[ReactiveLineService.query]
  S[(state_json / receipts)] --> FA[FactAssembler]
  M[(member growth / badges / check-ins)] --> FA
  W[Season overlay + server clock] --> FA
  FA --> Q
  DB[(rules + lines<br/>npc_line_cache ext.)] --> Q
  Q -->|line + effects in same CAS| R
  Q --> O1[NPC companion]
  Q --> O2[Cast voice / TTS cache by lineId+version]
  Q --> O3[Hint ladder flavour text]
  Q --> O4[Outcome reply / WrongReplies]
  Q --> O5[Finale & recap / share card caption]
```

| Outlet | Today | With the reactive layer |
|---|---|---|
| NPC companion | `npc_line_cache` 6 events, random variant | concept + criteria + memory; regulars and returning players get different lines |
| Cast voice | `castLineVoice` synthesises per call, cached | Pre-synthesise per (lineId, version) on audit approval; play-once is tracked |
| Hints | `hintLadder` levels with fixed text | The ladder still controls *what* is revealed (quota, LOCATION banned). The reactive layer picks the *framing line* (e.g. NPC-voiced hint after the 2nd failure) |
| Wrong replies | `WrongReplies` near-miss substitution | Becomes concept `ANSWER_WRONG` with criteria on `node.selection` / `node.attempts` |
| Finale / recap | Per-theme code (xmas-finale) | Concept `FINALE` / `RECAP` with criteria on run facts; the share-card caption comes from the same rows |

### 4.5 Authoring & QA

- **Editor:** a spreadsheet-style "台词表" tab in the topic editor (`pages/publish/fabu`), plus CSV import and export for writers. Columns: concept, conditions (picked from the registered `theme_state_key` dropdown, never free text), priority, once, lines, voice preset.
- **Lints at publish** (`TopicRoutePublishGate`):
  - every concept used has a fallback;
  - no shadowed rules (a rule whose criteria are a superset of a higher-tier rule's and can never win);
  - unknown fact keys;
  - lines over the length cap;
  - answer-leak scan (line text must not contain the node's answerKey or option labels for ANSWER concepts before PASS).
- **Moderation:** the existing `audit_status` per row, and AI-generated lines enter as pending.
- **Tests:** golden fact fixtures per topic, run in CI. Two different topics must exercise the same service, which is the reuse proof required by AGENTS.

### 4.6 Phasing

| Phase | Scope | Effort |
|---|---|---|
| P0 | #1 grammar + manifest; `CriteriaValidator` shared | S–M |
| P1 | Extend `npc_line_cache` (migration, Ask-first for production DDL); `ReactiveLineService`; consumers: companion + wrong replies; golden tests | M |
| P2 | Cast TTS by lineId; hint framing; finale/recap; share-card captions; member-scope memory | M |
| P3 | Season overlay facts (#4); a dedicated `reactive_rule` table only if P1/P2 showed cross-NPC reuse need; author 台词表 UI + lints | M–L |

---

## 5. Risks & non-goals

- **Dark patterns.** No stamina, gacha, loss-aversion daily outdoor streaks, or sold streak freezes. Location play has real cost and safety implications.
- **Answer leakage.** The reactive layer runs only server-side, after judgement. Lints scan for answers.
- **Grammar sprawl.** Do not import ink or Yarn runtimes. Steal the ideas (visit counts, saliency, line IDs), not a second language.
- **Realtime.** Party mode (#10) needs socket infrastructure the monolith lacks, so it is last.
- **Season port.** Port Christmas only after the generic overlay passes its own tests. Keep the old endpoints until then (do not delete migrations or endpoints in the same change).

## 6. Sources

GDC/official and press sources are linked inline in §2. Key ones:

- Valve DRS: [GDC Vault](https://gdcvault.com/play/1015528/AI-driven-Dynamic-Dialog-through) · [slides](https://cdn.fastly.steamstatic.com/apps/valve/2012/GDC2012_Ruskin_Elan_DynamicDialog.pdf) · [Emily Short](https://emshort.blog/2012/03/16/gdc-2012-talk-on-dynamic-dialogue/) · [Valve wiki](https://developer.valvesoftware.com/wiki/Response_Rules)
- Hades: [GDC 2021 dialogue talk](https://gdconf.com/news/dive-dialogue-hades-gdc-2021) · [Game Developer](https://gamedeveloper.com/design/how-supergiant-weaves-narrative-rewards-into-i-hades-i-cycle-of-perpetual-death) · [GameSpot](https://gamespot.com/articles/hades-writer-explains-script-philosophy-after-player-discovers-incredible-detail/1100-6482650/)
- Slay the Spire: [GDC 2019](https://gdconf.com/news/learn-slay-spires-successful-metrics-driven-approach-game-balancing-gdc-2019)
- Duolingo: [streak habit](https://blog.duolingo.com/how-duolingo-streak-builds-habit) · [improving the streak](https://blog.duolingo.com/improving-the-streak) · [Lenny's](https://www.lennysnewsletter.com/p/behind-the-product-duolingo-streaks)
- Wordle: [TechCrunch](https://techcrunch.com/?p=2256733) · [GDC 2022 recap](https://www.gamedeveloper.com/marketing/josh-wardle-reflects-on-the-the-unconventional-road-to-wordle-s-success)
- Animal Crossing: [GDC 2014 New Leaf](https://www.gamedeveloper.com/design/diversity-communication-and-i-animal-crossing-new-leaf-i-) · [GamesRadar](https://www.gamesradar.com/animal-crossing-new-horizons-developers-think-playing-without-time-travels-best-in-the-long-run)
- Strava: [BikeRadar](https://www.bikeradar.com/news/strava-local-legend/) · [DC Rainmaker](https://dcrainmaker.com/2020/06/strava-legends-feature.html)
- Roblox: [Discovery](https://create.roblox.com/docs/discovery) · [FAQ](https://create.roblox.com/docs/discovery-faq)
- Dreams: [Game Developer](https://www.gamedeveloper.com/marketing/ad-infinitum-handling-community-curation-on-a-cosmic-scale-in-dreams) · [2024 curation update](https://docs.indreams.me/en/whats-happening/news/curation2024)
- ink: [WritingWithInk](https://www.github.com/inkle/ink/blob/01898140be43d29baac70c1cb6544bdb10164209/Documentation/WritingWithInk.md)

**Research limits:**

- Direct page fetches were blocked by this session's network policy (e.g. the Valve developer wiki and the radiator blog). Claims rely on search-result excerpts, and anything else is marked **[general knowledge, not re-verified]**.
- GDC Vault recordings were not watched.
