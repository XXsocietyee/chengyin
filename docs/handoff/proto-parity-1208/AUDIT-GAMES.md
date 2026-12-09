# AUDIT-GAMES · how each game plays after its start screen (prototype ↔ mini-program)

Lane AUDIT-GAMES, 2026-12-09. Scope: each game's whole FLOW after the start screen, for every game kind, in all 4 looks: instructions, input states, timers, attempts / cooldown / hints / skip, partial progress, the result and retry, permission-denied fallbacks, leaving and returning mid-game, and edge inputs. Physics, press feedback and the correct/wrong animations belong to **MOTION-GAMES**; they are listed under that name and not audited here.

- **Prototype (P)** = `origin/design/prototype-web:prototype/web/src/world/`. The games are in `games.js` (G), `hints.js`, `stopgames.js`, `music.js`, `moregames.js` (M) and `dice3d.js` (D).
- **Mini-program (MP)** = `chengyinhub-xcx/` at `origin/master` 46a4fcd1. The games are in `pages/playkit/components/playkit-*`, with utils in `pages/playkit/utils/` and the hint panel in `pages/play/play-help.wxml` + `pages/play/utils/play-help-panel.js`.
- **Method:** I read both sources. For 21 of the 44 kits I also stepped the prototype through `tryGame(key)` in headless Chromium: the result-row copy and timings, and 115 start/correct/wrong shots of the 44 kits in the 星尘 look via `scripts/_proto_states.js MODE=games` (not committed; rerun the script to get them). The rest come from source only and are marked as such in each part.
- **Marks:** MATCH · DIFF (what differs) · MISSING · MP-only (keep; it is beyond the prototype, e.g. server judging, permission guides, drafts) · → MOTION-GAMES · **needs approval** (a new screen, a new step in the story, or a backend contract).
- **The 4 looks:** in the prototype no game's flow branches on the look (星尘 / 纸本 / 末世 / 城市). The look changes only tokens and skins. One row therefore covers all 4 looks unless it says otherwise. The same holds in the MP (`skin=`/look tokens only).

## Summary of what is wrong

| # | Item | Games | Status | Fix PR |
|---|---|---|---|---|
| 1 | Arrays from properties are not normalised (`{0:…}` objects), and WXML reads `.length`. The only controls can disappear: branch `确认`, album page-turn, the accusation deck, and sort's last `↓` is never disabled | branch, sort, classify, barter, album, accusation, note, diyname, bingo | DIFF (rule) | #186 (branch/sort/classify/barter), #194 (album/accusation/note/diyname/bingo) |
| 2 | Wrong-answer cooldown: P says `先别急，N 秒后再选`, has no bar, lasts clamp(base×wrong, 2, 30) and dims and locks the list. MP has `线索核对冷却中…` + a bar, a fixed time, and options stay tappable (a wrong option can be picked again) | qaPick (story stops) | DIFF | #186 |
| 3 | The wrong line fades at 2.2s but is never removed at 2.7s | sort, match, classify | DIFF | #186 |
| 4 | None of the game timers read `getApp().globalData.motionScale` | all (gk-result FADE/DROP/WON) | DIFF (rule) | #186 (gk-result); per-kit timers stay with MOTION-GAMES |
| 5 | Hint entry: P has an in-card `要个提示` link under the options; MP has an ⓘ in the story action bar and in tools. MP's popup has no `用 1 点幸运值` button (only when the server marks `costUnit:'LUCK'`) and no live `这一站现在能拿 N 分 · 满分 100 · 答错一次 −10 · 已用提示 −X` line (MP folds a server receipt under `分数明细`) | qaPick | DIFF · scoring needs backend | open |
| 6 | Compass prelude before the first quiz stop of each chapter (`先找到它：转身面向「站名」`) | compass/qa | MISSING · **needs approval** (new story step) | — |
| 7 | Countdown: P = `找到了` button, and running out = `油烧完了，再来一次`. MP: zero counts as success (`时间到`), with no find button | countdown | DIFF · **needs approval** (result contract) | — |
| 8 | 跳过拍照 / ✕ completes the stop as `已到达（未拍照）` (scores 50) in P; MP ✕ only closes, and audited stops can't be skipped | photoCheck, qaShot, objectCard | DIFF · **needs approval** (server contract) | — |
| 9 | Leaving mid-game: P has none (browser) except blindTaste opening its eyes on `visibilitychange`. In MP, reaction, ballshake, quiet, shout, compass and stopwatch drop the attempt; countdown, typeIn and the stage `limitSeconds` keep running on the wall clock | timers | MP-only; listed for the owner | — |
| 10 | Copy where the client owns the string: qaText `答对了：X`, barter `换到了X`, typeIn/reaction timings, photo `通过审核，照片收进证据卡`, steps sub line, estimate tier 4 | several | DIFF | -2 / -3 |
| 11 | Reaction: waits 1.4–4.2s (P 0.9–2.7s) and a tap during the 900 ms readout starts the next round (P ignores it). TypeIn: the keyboard 完成 submits a half-typed line (P submits only on an exact match) | reaction, typeIn | DIFF | #195 |
| 12 | Photo pass line `这张过了` (P `通过审核，照片收进证据卡`) | photoCheck | DIFF | #195 |

### Owner decision 2026-12-09: follow the prototype for every item

Done since that decision:
- **#206** (stacked on #186), 问答/推理:
  - the haptics live in `judge-haptic.js` only (the copy in gk-result is deleted);
  - qaText `答对了：X`;
  - the music quiz stops its audio on pass;
  - the in-card `要个提示` link, with the story-bar ⓘ removed;
  - barter `换到了X`;
  - classify judges as soon as the last item is placed and resets the deck on a wrong answer;
  - branch ends on `就这样` with no verdict overlay.
- **#208**, 互动:
  - slowtask shows `继续` after the reveal;
  - dailySign shows `继续`;
  - random lets a failed draw be tapped again and times its flip from the tap;
  - blindTaste has quiet ok/bad lines;
  - objectCard and profile show the permission guide.

Still open. Each item is blocked by one of the two exceptions the owner kept (server-judged truths, backend messages and fields), or is too large to finish this wave:

| Item | Why it is not done yet |
|---|---|
| hangman per-tap judging, per-item wrong counts (`第 N 条…`, `N 条连错了/放错了`), qaText substring match, estimate's 4th tier, hidden's `提示：在画面右半边` | The answer and its position are server-judged. The prototype strings need new server fields |
| note maxlength 60 | Server validator default is 40 |
| silentorder `qrUrl` / `elapsedSeconds`, sort/classify `lead` line | Need backend projection fields |
| 跳过拍照 / ✕ completing a photo stop, countdown `找到了` + running out = fail | Change the server completion contract (an audited stop can't be skipped; countdown completion is server-recorded) |
| compass prelude before each chapter's first quiz | A new story step that needs server-verified completion; next wave |
| ~~stopwatch tolerance suffix, typeIn 3-2-1 count-in, steps `/ 健康`~~ | Done in **#210** |
| typeIn case-sensitive match | Server-judged (`caseSensitive` comes from the server); not changed |
| compass copy and the 10° tolerance; shout press-and-hold with decay | Client-only; next wave (the compass tolerance is the server's) |
| ballshake D-pad without an accelerometer; all motion items | MOTION-GAMES |

### Decided not to change in this wave (each needs the owner or the backend)
- **stopwatch ` · 允许差 ±N 秒` after a miss.** P says only `差了 N 秒`. Three existing contracts (`playkit-fidelity-contract`, `playkit-stopwatch-miss-contract` ×2) pin the tolerance as a rule the player should see, so this is the owner's call.
- **note maxlength.** P 60, MP 40. The server validator defaults to 40 (`AdvancedGameConfigValidator.java:2271`), so a client-only 60 would let people type text the server rejects. The backend changes first.
- **steps sub line.** P `以微信运动 / 健康的步数为准`; MP `以微信运动的步数为准`. The mini-program reads only WeRun, so `/ 健康` would be untrue. Kept.
- **compass copy and tolerance.** In real-compass mode MP says `慢慢转身，对准目标` because there are no turn buttons to mention. The 15° tolerance is the server's. Kept; the owner decides.
- **qaText substring match (`1930年` passes in P), hangman per-tap judging, per-item wrong counts, estimate's 4th tier, hidden's 3rd-miss hint, silentorder `qrUrl`/`elapsedSeconds`, the luck hint button and the live score line** need server fields. Listed in parts A–C.
- **Needs approval (new step or screen, not built):** the compass prelude before each chapter's first quiz; countdown's `找到了` button and running out = fail; 跳过拍照 / ✕ completing the stop as `已到达（未拍照）`; the in-card `要个提示` link; the inline `继续` (removed by the owner on 2026-11-24).
- **MOTION-GAMES:** all physics (ballshake gravity, and the D-pad working before the first accelerometer frame), dice/coin/d20 motion, the option `popback` and mark pop, hangman `shake2`, classify `dropIn`, match line draw-in, `gk-flash` and the height morph, the dither wave and ring, the viewfinder drop spring, the slow-motion hook inside each kit's own timeline, and haptics.

Server-judged answers (no answers in the client) and server feedback strings are never counted as a DIFF, and backend messages are not reworded.

## Shared shell (every game kind)

| State / transition (P) | P file:line | MP file:line | Mark | Note |
|---|---|---|---|---|
| Presentation: `KIT_FULL` = album, shake, react, countdown, predict, random, stopwatch, hidden → full screen; `KIT_POP` = branch → popup; the rest inline in the story | G:4-5, :13 | `pages/play/utils/story-kit-card.js:12` KIT_FULLSCREEN_FROM_CARD | MATCH | |
| Full screen: top bar with a back circle `退出这个玩法` + the kit label; closes with `.out` over 500 ms | G:38-45 | `play-stage` back-label `退出` | MATCH | slide → MOTION-GAMES |
| `ok(msg)` once per game: mark + line + `继续` (inline `inPlace` = no mark) | G:26-28 | `pages/playkit/utils/gk-result.js` ok() | MATCH | the inline `继续` was removed by the owner on 2026-11-24 (MP-only, keep) |
| `bad(msg)`: removes the old bad line first, `.fade` at 2200 ms, removed at 2700 ms | G:29-30 | gk-result.js bad() FADE 2200 / DROP 2700 | MATCH | kits that draw their own line: see summary #3 |
| Inline correct: after 750 ms `gk-flash`, then collapse to kicker + answer line (`答对 · ` stripped) + result row; the title is hidden too | G:244-248 (override) | gk-result.js collapseIfInline WON_MS 750 | MATCH | height morph and flash → MOTION-GAMES |
| Haptics: ok `[15,40,25]`, bad `60` | G:26, :29 | gk-result.js hapticOk / hapticBad | MATCH | → MOTION-GAMES |
| Returning to the story: `done` marks the stop, the inline host collapses (`.out` over 420 ms), then the next card | G:222-224 | `pages/play/index.js` kit verdict → stop resolve | MATCH | |
| Score: each stop out of 100, −10 per wrong, minus the hint cost, skipped = 0, `未拍照` = 50; toast `这一站 +N 分` | hints.js:22, :37 | server receipt in the hint popup `分数明细` | DIFF (server-scored) | summary #5 |
| Hint ladder: two hints then the answer, at −10 / −20 / −40, or `免费（剩 N 次）` (2 per run), or `用 1 点幸运值`, or tapping the orb six times; each row shows `已解锁` / `−N 分` | hints.js:7-21 | play-help.wxml:7-19, play-help-panel.js:42-73 | DIFF | prices come from the server (keep). The luck button appears only with `costUnit:'LUCK'`. MP adds `取消` to the orb (MP-only) |
| The hint popup footer has `跳过这一站` and `这一站有问题` | hints.js:18 | play-help.wxml:27-28 | MATCH | MP shows skip only when the server allows it |
| Hint entry: `要个提示` link inside the quiz card | hints.js:32 | `pages/play/index.wxml:222` (ⓘ in the action bar) | DIFF | a layout change in the story bar → owner |
| Wrong-answer cooldown (quiz at a story stop only) | hints.js:28-31 | playkit-qa (own copy of the cooldown) | DIFF | summary #2 |


## AUDIT-GAMES · part A — question and reasoning kits (flow parity)

Prototype (P) = `prototype/web/src/world/` (games.js, hints.js, stopgames.js, music.js, games.css, v4.css, gameskin.css).
Mini-program (MP) = `chengyinhub-xcx/` at origin/master `46a4fcd1`. Short paths below:
`qa/` = `pages/playkit/components/playkit-qa/`, and likewise `hm/` hangman, `br/` branch, `so/` sort, `ma/` match, `cf/` classify, `bt/` barter, `mc/` musiccorner, `stage/` = `play-stage/`.

How I checked: I read both sources, then ran P `mp.html` in headless Chrome (Playwright) through `tryGame(key)` for classify, match, hangman, qaText, barter, sort and musiccorner. The runs confirmed every P copy string quoted below and two P quirks (the classify count is not reset; qaText matches a substring).
The server judges answers in MP, so "server judges" is not counted as a DIFF. Where the server returns only an overall verdict, a P message that needs per-item detail is marked **DIFF (server)**.

Shared P behaviour (`gameApi`, games.js:71-81, collapse override games.js:291-296):
- `ok(msg, result, inPlace)`: settles only once. Shows the mark (none when `inPlace`), then `gres__t` msg, then a **`继续`** primary button.
- `bad(msg)`: removes any old `.gres.bad` first. It adds `.fade` at 2200 ms and removes the node at 2700 ms.
- Inline only: 750 ms after ok the card gets `gk-flash` and then `gk-won`. CSS games.css:910-914 then hides everything except the kicker, `.opts .opt.yes`, `.gres` and `.gk-won__a`. **The title `.gk__t` is hidden too** (confirmed headless: `display:none`). `.gk-won__a` = `result` with the `答对 · ` prefix stripped, added only if there is no `.opt.yes`.

---

### qaPick

| state / transition (P) | P file:line | MP file:line | verdict | note |
|---|---|---|---|---|
| `lead` sub line above options | games.js:120 | qa/index.wxml:39 | MATCH | `.qa__lead`, hidden on won (qa/index.wxss:139) |
| tap option = select (`.sel`), switchable; `确认` disabled until a pick | games.js:117-118, stop.js:61 | qa/index.js:611-617, index.wxml:159 / 200 (`ctaLabel '确认'`) | MATCH | |
| wrong: row `.no` + mark ✗ in place, `确认` disabled, pick reset | games.js:119 | qa/index.js:792-805 (`is-wrong`, ctaDisabled) | MATCH | |
| wrong row cannot be re-picked (`.opt.no{pointer-events:none}`) | v4.css:78 | qa/index.js:611-617 | **DIFF** | MP onPick lets an `is-wrong` row be picked again: it becomes `is-on` and can be resubmitted |
| bad msg = option `fb`, quiet (no big mark); fades 2.2 s, gone 2.7 s; one at a time | games.js:77-78, 119 | qa/index.js:248-254, index.wxml:165-172 | MATCH | text comes from the server `feedbackText` (expected) |
| ok: row `.yes` + ✓, all opts disabled, button removed, quiet `gres` with `fb` + `继续` | games.js:119, 75 | qa/index.js:750-767, index.wxml:159 / 200 | DIFF | MP inline hides every CTA after a pass, so there is **no `继续`**. Owner rule 2026-11-24 (index.wxml:199, play/index.wxml:361): tap the screen instead. Needs owner call, not a code fix |
| won collapse after 750 ms: only the `.yes` row + `gres`; title hidden | games.js:294, games.css:910-911 | qa/index.js:256-262, index.wxss:139-145 | MATCH | `.qa--in.qa--won .qa__q` is hidden |
| **cooldown** (story stop): `st._wrong++`; `sec = clamp((cool‖2)·wrong, 2, 30)`; `.opts.cool` (dim .5, no taps); note `先别急，N 秒后再选` counting down; note hidden at 0 | hints.js:31-34, games.css:647-648 | qa/index.js:34-46 (local copy), 289, 773; index.wxml:179-182, 162 / 203 | **DIFF** ×3 | (a) Copy: MP says `线索核对冷却中，N 秒后可再次作答`, a bar, and the CTA text `N 秒后重试`. P says only `先别急，N 秒后再选`, no bar, and the CTA is unchanged. (b) Length: MP uses a fixed `mistakeCooldownSec` from the author (0 = none, play/utils/playkit-view.js:139-143). P escalates `2·wrong` with a 2 s floor. (c) MP options stay tappable during the cooldown (onPick 592 has no `cooldownLeft` guard); P dims and locks the list |
| `qa/index.js:31-46` duplicates `utils/mistake-cooldown.js:16-42` | — | qa/index.js:31-46 | DIFF (code) | the qa copy has no haptic note; it should require the shared util |
| `要个提示` text link at the end of the quiz card (only if the stop has hints) | hints.js:35 | play/index.wxml:222 (`fx-story__act` info icon), 1365 (`提示` text in gp2 ctl) | **DIFF** | MP has no in-card `要个提示` link. The entry is a top-bar icon |
| hint pop: kicker `提示`, title = stop name, act `回去答题` | hints.js:24 | play/play-help.wxml:5 | MATCH | |
| ladder row label `提示 N` / `答案`, right side `−10/20/40 分` or `已解锁` | hints.js:10-11, 5 | play-help.wxml:9; play/utils/play-help-panel.js:20, 68-69 | DIFF | MP labels by type (`文字提示 / 图片提示 / 首字 / 一个数字 / 答案 / 去掉干扰字`). The cost reads `−N 积分`; P says `−N 分`. Prices come from the server (keep); `分` vs `积分` is client copy |
| next row pay buttons: `免费（剩 N 次）` (not for ANSWER) else `扣 N 分`, **plus `用 1 点幸运值`** | hints.js:13-15 | play-help.wxml:14; play-help-panel.js:66-67 | DIFF | MP shows one button. The luck price appears only if the server marks `costUnit:'LUCK'`, so there is no second luck button. MP also adds a confirm modal `查看将消耗 N 积分` (play-help-panel.js:277); P has none (MP-only, keep — real points) |
| charge orb always under the next non-ANSWER row: 6 taps unlock, copy `不想花分？点六下给它充能，也能解锁下一条。` | hints.js:17-18 | play-help.wxml:16-18 | DIFF | MP shows the orb only after tapping a free row (`charge.active`) and adds a `取消` link. Same copy |
| score block: `这一站现在能拿` **N 分**, small `满分 100 · 答错一次 −10 · 已用提示 −X` | hints.js:19-20, 25 | play-help.wxml:21-25 | **DIFF** | MP has a collapsible `分数明细` receipt from the server. P's live "can still earn" line is missing |
| `跳过这一站` → done `已跳过` (score 0); `这一站有问题` → toast | hints.js:21 | play-help.wxml:27-28 | MATCH | MP skip is server-gated (`helpPanel.skip`); issue opens a sheet (MP-only) |
| per-stop score toast `这一站 +N 分` after done | hints.js:45 | — | out of scope (story flow) | |
| limit timer / tries dots / burn / verdict screen | — (P has none) | stage/index.wxml:27-38, qa/index.wxml:6 | MP-only (keep) | stage pauses its tick on page hide (stage/index.js:239) |
| leave / return mid-game | — | qa/index.js:338-343 (strikes persist), 370-371 | MP-only (keep) | typed text resets on re-show (`fresh`) |
| WXML `.length` | — | qa/index.wxml:76 `ruleList.length`, :166 `shownFeedbackImages.length` | **DIFF (rule)** | renders empty in this view layer: the rules block and feedback images never show |
| ok/bad mark pop, ring, wave, haptics | games.js:22, 74, 77 | qa/index.js:237-246, 411-419 | → MOTION-GAMES | |

### qaText (qa `mode:'type'`; P stop swaps in stopgames.js)

| state / transition (P) | P file:line | MP file:line | verdict | note |
|---|---|---|---|---|
| stop `lead` (`填四位数字` / `两个字`) right after the title, `.sub.sg-lead` | stopgames.js:72 / 78 / 89, 113 | qa/index.wxml:39 (`lead`, comes from the server `kit.lead`) | MATCH if the server sends `lead` for type mode | check that `playkit-view` maps it for type |
| input placeholder `输入答案` | games.js:123 | qa/index.wxml:67 | MATCH | |
| Enter submits | games.js:124 | qa/index.wxml:67 `bindconfirm` | MATCH | |
| empty / whitespace-only ignored (`trim()`) | games.js:123 | qa/index.js:701, 572 | MATCH | MP sends untrimmed `typed`; the server trims |
| match rule: `answers.some(a => v.includes(a))` (substring, case-sensitive, no width fold). Headless check: `是石头` passes for `石` | games.js:123 | server `AnswerNormalizer.java:31-88` | **DIFF (server)** | Server = NFKC + strip all spaces + strip end punctuation + lowercase + **exact equality** (or one alias). So: units/extra words `1930年` → P ✓, MP ✗. Full-width `１９３０` → P ✗, MP ✓. Case `ABC`/`abc` → P strict, MP folds. Traditional/simplified: neither folds (needs an author alias) |
| bad = big ✗ + `不对。提示：<hint>`; input keeps value | games.js:123, 77 | qa/index.js:294-295, 782-790; index.wxml:169-172 | DIFF | MP text = server feedback, else `还不对，再看看题面` (index.js:81). The P `提示：` + author hint is not shown. **Never reword backend**; the fallback is client copy. MP also selects all (MP-only, keep) |
| bad fades 2.2 / gone 2.7 | games.js:78 | qa/index.js:248-254 | MATCH | |
| ok: input disabled, button removed, big ✓ + **`答对了：<v>`** + `继续` | games.js:123, 75 | qa/index.js:761-766; index.wxml:64-67 (`disabled`), 169-172 | DIFF | MP shows ✓ + the server `feedback` only. The `答对了：v` line is missing and the head `fbHead` is hidden for type (index.wxml:171). No `继续` inline (owner rule, see qaPick) |
| won: title hidden, `gk-won__a` = typed answer | games.js:294 | qa/index.wxml:14, index.js:406-410 | MATCH | |
| no cooldown in P (wrapper only on qaPick) | hints.js:28-35 | qa/index.js:289 | MP-only | runs only if the author set `mistakeCooldownSec` |
| letter pool (F03) | — | qa/index.wxml:43-62 | MP-only (keep) | |

### music (qa + audio)

| state / transition (P) | P file:line | MP file:line | verdict | note |
|---|---|---|---|---|
| player: play / pause button, title `听这一段`, sub `可以反复听，听完再选`, waveform fills, `m:ss` both ends | music.js:18-38, 48 | qa/index.wxml:27-35 | MATCH | |
| lead suppressed (`lead:null`) | music.js:48 | qa/index.wxml:39 | DIFF (minor) | MP still prints `lead` if the server sends it with audio |
| tap waveform = seek, **any time** (dur defaults 24 s) | music.js:37 | qa/index.js:580-590 | DIFF (minor) | MP ignores taps until `audioDuration > 0` (before first play) |
| total time shown before play (`fmtT(dur‖24)`) | music.js:21 | qa/index.js:267 | DIFF (minor) | MP shows an empty total until metadata arrives |
| on ok / done: `p.stop()` (music stops) | music.js:48 | play/index.js:8762, 9442 (`_stopPlayKitAudio` only in `closePlayKit`) | **DIFF** | MP keeps the clip playing after a correct answer, until the kit closes |
| playing pauses theme BGM (`bgmHold`) | music.js:32, 15 | play/index.js (kit audio) | verify | not traced |
| ended → button back to play, pos 0 | music.js:25, 35 | play/index.js:9419-9424 | MATCH (playing false) | position reset not traced |
| rest = qaPick flow | music.js:48 | qa | see qaPick | |

### musiccorner

| state / transition (P) | P file:line | MP file:line | verdict | note |
|---|---|---|---|---|
| kicker `治愈音乐角`, title | games.js:6, music.js:49 | mc/body.wxml:7-10 | MATCH | |
| player title = `d.name`, sub `治愈音乐角` | music.js:51 | mc/body.wxml:25-26; mc/index.js:52 (`trackName` default `店主的歌单`) | MATCH (data) | the aria-label hard-codes `店主的歌单` (body.wxml:14) |
| sub line `按下播放就可以继续；音乐会一直陪你走到下一站。` | music.js:51 | mc/index.js:14, body.wxml:38 | MATCH | |
| `继续` disabled until the first play press | music.js:51 | mc/index.js:61, 75, 92; body.wxml:40-42 | MATCH | |
| tap waveform = seek | music.js:37 | mc/body.wxml:28-32 (no bindtap) | **MISSING** | qa has `onSeekWave`, and the page has `_seekPlayKitAudio` (play/utils/story-kit-card.js:118) |
| `继续` → stop audio + done `听过《name》` | music.js:51 | mc/index.js:95 → play/index.js:8762 | MATCH (stops on close) | result string is not used in MP |
| leave / return: playing state persists | — | mc/index.js:75 | MP-only (keep) | |

### hangman

| state / transition (P) | P file:line | MP file:line | verdict | note |
|---|---|---|---|---|
| stop `lead` (none in P data for hangman) | stopgames.js:70 / 82 / 90 | — | n/a | |
| slots: `given` prefilled, `.hm__s.on` when filled | games.js:125-126 | hm/index.wxml:17-30 | MATCH | |
| input = letter tiles only | games.js:127 | hm/index.wxml:32-45 (pool) / 46-52 (system keyboard) | MP-only (keyboard mode) | keyboard + `怎么填` (hm/index.wxml:11-15) only when the server does not send a pool |
| **per-tap judge**: tap fills the FIRST empty slot only if correct; wrong → tile `.shake2` + bad `第 N 格不是「c」`, tile stays enabled, nothing placed (headless: `第 2 格不是「淮」`) | games.js:127 | hm/index.js:252-269 (fill any tile, judge when full), 63-66 wxml | **DIFF (server)** | MP places any tile and auto-submits the whole word when full. Wrong = `还不对，再看看题面` / server line. Needs a per-slot server check, so not a small fix. Shake → MOTION-GAMES |
| correct tile disabled (`.hm__k:disabled{opacity:.25}`) | games.js:127, games.css:71 | hm/index.wxml:36 `is-used` | MATCH | |
| no give-back / clear in P | — | hm/index.js:271-288, wxml:43 `清空` | MP-only (keep; needed because MP does not judge per tap) | |
| ok when all filled: big ✓ `补全了：<word>` + `继续` | games.js:127 | hm/index.wxml:70-73 | MATCH (text); DIFF (no inline `继续`, owner rule) | |
| won: `gk-won__a` = word, title hidden | games.js:294 | hm/index.wxml:69, `hm--won` | MATCH | verify `.hm--won .hm__q` is hidden |
| bad fade 2.2 / gone 2.7 | games.js:78 | hm/index.js:103-109 | MATCH | |
| cooldown | — (P none) | hm/index.js:189, 223; wxml:54-57 (`…可再次提交`) | MP-only | copy differs from qaPick's (`作答`) |

### branch

| state / transition (P) | P file:line | MP file:line | verdict | note |
|---|---|---|---|---|
| pop shell; each step redraws kicker `分支剧情` + step title + body | games.js:5, 129 | br/index.wxml:8-9 | MATCH | |
| options select-then-`确认` (disabled until a pick) | games.js:131 | br/index.js:58-75, wxml:27-28 | MATCH | |
| `确认` button render guard | — | br/index.wxml:27 `options.length > 1` | **DIFF (rule)** | `.length` renders empty in this view layer, so the confirm button may never render. Precompute `optCount` |
| single option auto-confirms on tap | — | br/index.js:64 | MP-only | |
| end step: title + body + **`就这样`** → `api.done('选择 · label')` (no mark) | games.js:130 | br/index.js:46-49, wxml:23 (`结局` tag + stage `win(body,{neutral})` verdict screen) | **DIFF** | MP shows a `结局` label and the neutral verdict overlay (tap to continue) instead of the `就这样` button |
| timer | — | br/index.wxml:5 | MP-only | |

### sort

| state / transition (P) | P file:line | MP file:line | verdict | note |
|---|---|---|---|---|
| stop `lead` `从早到晚` under the title | stopgames.js:83 / 94, 113 | so/index.wxml (no lead prop; `prompt` only) | **MISSING** | sort / match / classify / hangman have no `lead` property (playkit/index.wxml:272-305). `shellHead.lead` is only drawn in full-screen `st__head` (stage/index.wxml:22-25), not inline |
| rows numbered, `↑` / `↓` per row; no-op at the ends | games.js:134 | so/index.wxml:14-24, index.js:127-136 | MATCH | |
| end-button disabled state | — | so/index.wxml:21, 40-41 `rows.length` | **DIFF (rule)** | `rows.length` renders empty: the last row's `↓` is never `--off`, and the CTA class/aria break. Precompute `rowCount` |
| `确认顺序` always enabled | games.js:135 | so/index.wxml:40-43 | MATCH | |
| bad `第 N 条的位置不对` (headless confirmed) | games.js:135 | so/index.wxml:31, 47 `还没排对，挪一挪再交` | DIFF (server) | the server gives only the overall verdict |
| bad removed at 2.7 s | games.js:78 | so/index.js:100 (fade only) | DIFF (minor) | MP never removes the block (it stays at opacity 0, keeping its height) until the next move |
| ok `顺序全对`; won `排序全对` | games.js:135 | so/index.wxml:8, 31 / 47 | MATCH | |
| cooldown / tries | — | so/index.wxml:33-36 | MP-only | |

### match

| state / transition (P) | P file:line | MP file:line | verdict | note |
|---|---|---|---|---|
| stop `lead` | stopgames.js (none for match) | — | n/a | |
| select left (`.sel`), then right links it; left gets `.done`; relinking a right moves its link | games.js:139-140 | ma/index.js:206-255 | DIFF (MP-only extras) | MP: right-first selection, and tapping a paired card **unlinks** it. P has no unlink; tapping a linked left re-selects it for relinking |
| one S-curve per link, single accent colour | games.js:138 | ma/index.js:42-62 (6-colour palette) | DIFF (visual) | not flow; flag to the visual lane |
| `确认连线` always enabled; incomplete → bad `还有没连上的`, no attempt used | games.js:141 | ma/index.js:257-266, wxml:45 / 61 | MATCH | |
| bad `N 条连错了` | games.js:141 | ma/index.wxml:45 `还有没连对的，点一下解开重连` | DIFF (server) | the server gives no per-link count |
| bad removed at 2.7 s | games.js:78 | ma/index.js:139, 265 (fade only) | DIFF (minor) | as in sort |
| ok `全部连对`; won `连线全对` | games.js:141 | ma/index.wxml:8, 45 | MATCH | |

### classify

| state / transition (P) | P file:line | MP file:line | verdict | note |
|---|---|---|---|---|
| stop `lead` (long rule text for 9914325) | stopgames.js:95, 113 | — | **MISSING** | see sort |
| one item card at a time (`.cls__item.in` drop), bins with count `em` | games.js:142-145 | cf/index.wxml:11-23 | MATCH | drop → MOTION-GAMES |
| bin grid columns | games.css:93 / gameskin.css:205 | cf/index.wxml:19 `binRows.length` | **DIFF (rule)** | `.length` in WXML; precompute `binCols` |
| chips in bins, tap to take back | — | cf/index.wxml:24-27 (`bin.chips.length` too) | MP-only (keep) + DIFF (rule) | |
| **auto-judge on the last placement** (no button) | games.js:143 | cf/index.wxml:46-49 `分好了` button | DIFF | could auto-submit like hangman `_autoCheck` (hm/index.js:264-269) when `placed === total && !cooldown` |
| bad `N 条放错了` then **reset to the first item** | games.js:143 | cf/index.wxml:36 `还有分错的，点小标签拿回来重放` (keeps placements) | DIFF (server) | P quirk (headless): the bin counts are NOT reset (6/0/0 after a wrong round). Do not copy it |
| ok `全部分对`; won `分类全对` | games.js:143 | cf/index.wxml:8, 36 | MATCH | |
| bad removed at 2.7 s | games.js:78 | cf/index.js:99 (fade only) | DIFF (minor) | |

### barter

| state / transition (P) | P file:line | MP file:line | verdict | note |
|---|---|---|---|---|
| `目标：<goal>` sub, `手上` bag, `可以换` offers (`who` small line, `give → get`) | games.js:148 | bt/index.wxml:9-45 | MATCH | |
| offer you cannot make: `.off` disabled + `还换不了` | games.js:147, games.css:848 | bt/index.wxml:29-42 | MATCH | MP adds a toast on tap `背包里还没有「X」` (bt/index.js:132) — MP-only |
| `重来` resets the bag to start | games.js:148 | bt/index.js:138-141, wxml:48-50 | MATCH | |
| **reaching the goal ends immediately**: ok `换到了<goal>`, won `换到 <goal>` (headless confirmed) | games.js:147 | bt/index.js:94-97 (`stage.win('')` verdict overlay), wxml:61-63 `就这样换` button | **DIFF** | (a) extra `就这样换` step (server replay; could auto-submit when `v.allMet`). (b) The ok line `换到了X` and the won line `换到 X` are **MISSING**; MP shows the generic verdict screen. Inline `gk-won` collapse is missing |
| WXML `.length` | — | bt/index.wxml:13, 61 `v.goals.length` | **DIFF (rule)** | precompute `goalCount` / `lastGoal` |
| tries dots, cooldown | — | bt/index.wxml:3, 53-56 | MP-only | |

---

### Cross-cutting
- **Arrays through properties** are not normalised for `{0:…}` objects: qa `buildOptions` (qa/index.js:94), so `paint` (so/index.js:16), ma `paintSide` (ma/index.js:18), cf `paint` / `binView` (cf/index.js:16, 36), br `options[i]` (br/index.js:61). An object input throws on `.map`.
- **Cooldown copy** has 3 variants (`…可再次作答` / `…可再次提交`, CTA `N 秒后重试` / `Ns 后可重试`). The P copy is one line: `先别急，N 秒后再选`.
- **Inline `继续`**: P always ends ok with a `继续` button inside the result. MP removes it everywhere in story-inline mode (owner rule 2026-11-24). **Needs owner approval** to reverse, so it is not counted as a fixable DIFF.
- **Timers / tries / verdict overlay** on qa and branch are MP-only. P has no timers for these kinds.
- Camera, mic, compass and accelerometer do not apply to these kits. qa `shot` mode is lane B (photo).

### Top small fixes (file:line → P value)
1. `pages/playkit/components/playkit-branch/index.wxml:27`: replace `options.length > 1` with a precomputed `optCount > 1` set in `br/index.js:43`. Without it the `确认` button may never render.
2. `playkit-sort/index.wxml:21, 40-41` (`rows.length`), `playkit-classify/index.wxml:19, 24` (`binRows.length`, `bin.chips.length`), `playkit-barter/index.wxml:13, 61` (`v.goals.length`), `playkit-qa/index.wxml:76, 166`: precompute the counts in JS.
3. `playkit-qa/index.js:592` onPick: return when `this.data.cooldownLeft > 0`, and refuse a row whose `state === 'is-wrong'` (P `.opts.cool` games.css:647 and `.opt.no{pointer-events:none}` v4.css:78). Add a `qa__opts--cool` class (opacity .5) in index.wxml:129.
4. `playkit-qa/index.wxml:180`: change the copy to `先别急，{{cooldownLeft}} 秒后再选` and drop the bar (hints.js:34). Same line in hm:55, so:34, ma:48, cf:39, bt:54. Delete the duplicate cooldown code at qa/index.js:31-46 and require `utils/mistake-cooldown.js`.
5. Escalating cooldown: in `utils/mistake-cooldown.js:21`, `startCooldown(comp, base, wrong)` → `clamp(base·wrong, 2, 30)` (hints.js:34). The qa call sites at index.js:289 / 773 pass `attempts`. The default base of 2 when unset applies only to single-choice story qa (owner call for the others).
6. `playkit-musiccorner/body.wxml:28`: add `bindtap="onSeekWave"`, copying qa/index.js:580-590, which emits `seek` → page `_seekPlayKitAudio`. The P wave seeks (music.js:37).
7. Music quiz: stop the clip on pass. In the qa pass path, emit `audio {playing:false}` from `settle(ok)` (qa/index.js:750) or from the `passed` observer (music.js:48 `p.stop()`).
8. qaText ok line: render `答对了：{{wonAnswer || typed}}` above the server feedback in qa/index.wxml:172 for `mode==='type' && passed` (games.js:123). Client copy, so no backend message is reworded.
9. Barter: on pass, render the P result `换到了{{goal}}` (ok) and set won `换到 {{goal}}`. Use `selfResult` plus a gres block as sort/match do (games.js:147), instead of `stage.win('')` at bt/index.js:97. Optionally auto-submit when `v.allMet`.
10. Classify: auto-submit when `placed === total` (games.js:143), as `hm/_autoCheck` does. Keep `分好了` only as a fallback during the cooldown.
11. Sort / match / classify: remove the bad block at 2700 ms (set `verdict:''` after the fade) to match games.js:78 (so/index.js:100, ma/index.js:139, cf/index.js:99).
12. Lead line for sort / classify (stopgames.js:83, 94, 95): add a `lead` property and render it under the prompt. This needs the server/projection to send `lead` (playkit-view.js), so check the data first.

Needs server or owner (not small): per-tap hangman judging; per-item wrong counts (`第 N 条…`, `N 条连错了`, `N 条放错了`); qaText substring/unit matching (`includes`); branch end `就这样` vs the verdict overlay; inline `继续` button; hint luck button and live score line.

→ MOTION-GAMES: hangman `.shake2`, option `popback` and mark pop, `gk-flash` and the 750 ms height morph, classify `dropIn`, match line draw-in, the ditherWave and ring, haptics, the vinyl and wave `at` bar.

## AUDIT-GAMES · lane B · game FLOW parity (the 18 games after the start screen)

Prototype = `prototype/web/src/world/` (`G` = games.js, `M` = moregames.js). Mini-program = `chengyinhub-xcx/` at origin/master 46a4fcd1;
`pk/` = `pages/playkit/components/`, `pv` = `pages/play/utils/playkit-view.js`, `host` = `pk/playkit/index.wxml`.
How it was checked: I read the source on both sides, and I stepped through the prototype in headless Chrome (`tryGame(key)` in mp.html, a throwaway script). The copy quoted below comes from that run.
Shared parts: the prototype's `gameApi` ok/bad is at G:73-82 (ok = mark + line + 继续; bad = line, fades at 2.2s, removed at 2.7s). The inline collapse after 750ms is at G:291-296. In the mini-program both live in `pages/playkit/utils/gk-result.js` (FADE 2200 / DROP 2700 / WON 750). They MATCH, but none of these timers read `getApp().globalData.motionScale`, and nothing in `pages/playkit/` does: **DIFF (rule)**.
Full-screen list: KIT_FULL at G:4 is the same as `pages/play/utils/story-kit-card.js:12` KIT_FULLSCREEN_FROM_CARD → **MATCH**.
Looks: none of these flows change by look in the prototype (the look changes only tokens). The table rows hold for all 4 looks.
Timers: none of these 18 games has a time limit in the prototype. The mini-program's `limitSeconds` (play-stage `_run`/`failByTime`, wall-clock, **no pause on onHide**) and its tries dots are MP-only (keep). The no-pause is noted for the TIMERS lane.
`.length` in WXML (it renders empty in this project's view layer): note:12,21 · album:17,36 · diyname/body:21,22 · accusation:33,43,47,59,66,67,73,74 → **DIFF (rule)**. The album and accusation cases gate the only controls.

### estimate
| state / transition (prototype) | proto | MP | status | note |
|---|---|---|---|---|
| big value starts at the middle `(min+max)/2` + unit; slider | G:149 | pk/playkit-estimate/index.wxml:13-23, index.js:97 initialIndex | MATCH | MP uses the middle tick of min..max from the server |
| 「就猜这个」 → slider disabled | G:150 | index.js:211 onSubmit, :163 locked | MATCH | |
| tier copy `几乎猜中！/很接近。/有点远。/差得有点多。` + `答案是 X 单位` | G:150 | index.js:88 TIER_WORD, :89 okLine | DIFF | the server sends only 3 tiers (HIT/CLOSE/MISS); `有点远。` never shows. Needs a 4th tier from the server (backend), not a client change |
| won line `猜 60米` (inline collapse 750ms, button stays) | G:150, G:291 | index.js:164 `won:'猜 '+fmt(guess)+unit` | MATCH | |
| guess again after a miss (`差一点` red line) | — | index.js:75 retryLine, :165 | MP-only (keep) | |
| `reveal` line under the result | — | index.wxml:34 | MP-only (keep) | |

### pricePair
| state | proto | MP | status | note |
|---|---|---|---|---|
| 2×2 grid, tap = submit | G:151 | pk/playkit-pricepair/index.js:104 onPick | MATCH | |
| wrong → that card `.no` + bad `不是这一张` | G:151 | index.js:87 | MATCH | |
| a wrong card can be tapped again (re-bad) | G:151 (no guard) | index.js:108 `poster.state==='no'` return | DIFF (keep MP) | MP ignores it; the prototype's repeat is a demo artefact |
| right → `就是这里` + 继续; won `猜图正确` | G:151 | index.js:~85 ok(…,{won:'猜图正确'}) | MATCH | |
| tries used up (finished, not passed) | — | `pv:234` finished → host terminal sheet `本次玩法未通过` + 关闭 | MP-only | the prototype has no limit |

### hidden (full screen)
| state | proto | MP | status | note |
|---|---|---|---|---|
| sub `点图里你觉得藏着的位置`, kept after win | G:154 | pk/playkit-hidden/index.wxml:25 | MATCH | MP adds ` · N / M` when there is more than one target (MP-only, keep) |
| tap → ring at the point; a miss removes the ring after 700ms (no fade) | G:153 | index.js:28 RING_DROP_MS, :155 _dropPending (timed from the tap) | MATCH | ring pop animation → MOTION-GAMES |
| **3rd miss → bad `提示：在画面右半边`** (red mark + vibrate) | G:153 `tries===3` | index.js:105 `used` observer: drops the ring only, no line | MISSING | the coordinates are secret, so a "right half" hint can't be worked out on the client. A small fix is to show the prototype's escalation as a generic bad line at the 3rd miss (e.g. the author's hint, if the server sends one). Needs a server hint field, or approval for generic copy |
| hit → ring `.ok` stays + `找到了` + 继续 | G:153 | index.js:_win, gres | MATCH | |
| misses 1–2: no line, no haptic | G:153 | same | MATCH | |

### predict (full screen)
| state | proto | MP | status | note |
|---|---|---|---|---|
| option list; 「就选它」 disabled until a pick | G:156 | pk/playkit-predict/index.wxml:28-31 | MATCH | |
| commit → mark + `已记下你的预测 · 明天 15:00 公布` + 继续 | G:156 | index.wxml:36, index.js:218 waitLabelOf | DIFF | MP copy: `已记下你的预测 · 今天 HH:00 截止，明天 HH:00 由商家给出答案`. The prototype `due` = `<day> <HH:MM> 公布`. Fixable in waitLabelOf (`dayText(days)+' '+reveal+' 公布'`), but it drops the close-time clause. Owner call |
| reveal (won / lost / void), closed → `不选，继续` | — | index.js revealOf, wxml:21-24 | MP-only (keep) | |

### random (full screen)
| state | proto | MP | status | note |
|---|---|---|---|---|
| three face-down cards `城印`; sub `点一张翻开` stays | G:157-158 | pk/playkit-random/index.wxml:10-22 | MATCH | |
| tap → others leave, picked flips; **ok 900ms after the tap** `完成卡上的任务后继续` | G:158 | index.js:115 `setTimeout(done, FLIP_MS)` starts when the **server reply** arrives | DIFF | the real wait is 900ms + round trip. Count from the tap time (as hidden's ringDropDelay does): `FLIP_MS - (Date.now() - this._tapAt)` |
| draw request fails (network / server reject) | — | index.js:152 onPick sets picked; there is **no failureSeq property** | MISSING (MP bug) | the card stays "picked" and face-down with no recovery. Add `failureSeq` (as pricepair:failureSeq) → reset picked, and pass it from the host:187 |
| 「再翻一张」 when drawCount > 1 | — | index.wxml:29 | MP-only (keep) | |

### profile
| state | proto | MP | status | note |
|---|---|---|---|---|
| label + input with the example placeholder per field | G:159 | pk/playkit-profile/index.wxml:13-17 | MATCH | |
| any field empty (spaces count as empty) → bad `每一项都填一下` | G:160 | index.js:~151 `answered()` trims | MATCH | |
| ok `档案已建好，后面的故事会用到它`, won `建档 · <first>` | G:160 | index.js:88 | MATCH | |
| double tap on 建档 | — | index.js:148 no submitting guard | DIFF (MP) | the submit can fire twice; add `_submitted` guard / holdSubmit |
| avatar picker denied | — | index.js:134-143 `fail: () => {}` | MISSING | use `utils/media-denied.js guideIfDenied(err)` like photocheck:320 |
| draft kept on hide/return | — | index.js kitDraft (pageLifetimes.hide) | MP-only (keep) | |

### note
| state | proto | MP | status | note |
|---|---|---|---|---|
| textarea `写一句…`, **maxlength 60** | G:161 | pk/playkit-note/index.js:17 default 40; `pv:511` fallback `|| 40` | DIFF | the prototype is 60. Change both fallbacks to 60 (server value still wins) |
| phrase chip fills the textarea | G:161 | index.js onPickPreset | MATCH | |
| empty / spaces → bad `写一句再留下` | G:162 | index.js:74 | MATCH | |
| ok `留在了这里，下一个人会看到`, won `留言` | G:162 | index.js:41 | MATCH | |
| trimmed text submitted | G:162 `.trim()` | index.js:78 sends raw `text` | DIFF | send `text.trim()` |
| no double-submit guard | — | index.js:69 | DIFF (MP) | as profile |
| `previous.length` / `presets.length` in WXML | — | index.wxml:12,21 | DIFF (rule) | precompute `hasPrev` / `hasPresets` and normalise the arrays |

### mixer
| state | proto | MP | status | note |
|---|---|---|---|---|
| `▶ 播放这一段` (tapping again restarts) | G:166 | pk/playkit-mixer/index.js:179 toggles 播放这一段 / 停止 | DIFF (minor) | MP-only stop toggle; the mark replaces ▶. Keep, or the owner decides |
| tap a track = answer; wrong → `.no` + `X一直在响` | G:165 | index.js:68 okLine / badLine, :169 onPick | MATCH | server lastFeedback wins (keep) |
| right → `对，X被静音了`, won `听出 X` | G:165 | index.js okLine | MATCH | |
| wrong track tapped again | G (re-bad) | index.js:173 ignored | DIFF (keep MP) | |
| wrong-answer cooldown `线索核对冷却中，N 秒后可再次提交` | — | index.js:151, wxml:28-31 | MP-only (keep) | |
| audio stops on page hide | — | pageLifetimes.hide | MP-only (keep) | |

### objectCard (photoCheck card:true)
| state | proto | MP | status | note |
|---|---|---|---|---|
| viewfinder drops in, `取景中`; title in the card, ✕ `先不拍，回到故事` | G:212-217 | pk/playkit-objectcard/index.wxml:19-32 | MATCH | the drop spring → MOTION-GAMES |
| req line `d.req || '拍一件东西，比如一把钥匙、一张旧票'` | G:167, G:230 | index.wxml:36 hard-coded; host:229 passes no `shot-note` | DIFF | the author's note is ignored. Add `shotNote` prop + host `shot-note="{{kit.shotNote}}"` (`pv buildPhotoCheck` already sets shotNote) |
| bar: 从相册选 · shutter · 跳过拍照 → taken: 重拍 · 提交 | G:220-231 | index.wxml:40-53 | MATCH | |
| 跳过拍照 / ✕ → `api.done('已到达（未拍照）')` (stop completes) | G:216, G:231 | index.js onClose → `close` only | DIFF | the server contract says an audited stop can't be skipped (see photocheck wxml:12). **needs approval** |
| no camera / permission denied → album | G (file input) | index.js:140 _probeCam (camSoft icon), :181 shutter→album, :213 onCamError toast | MATCH | |
| album permission denied | — | index.js:210 `fail: () => setData({busy:false})` | MISSING | `mediaDenied.guideIfDenied(err)` (photocheck:320 does it). onCamError:213 could also offer the guide |
| submit → green wash `生成藏品卡` → `藏品卡已收进背包` + `AI 生成 / 藏品卡由 AI 根据你的照片生成` + 继续 | G:225-228 | index.wxml:80-85, :96-102 | MATCH | wash → MOTION-GAMES |
| retry / flagged / degraded notes | — | index.js:279 etc. | MP-only (keep) | |

### bingo
| state | proto | MP | status | note |
|---|---|---|---|---|
| sub `演示：点一格 = 走到那里`; tap lights the cell | G:168 | pk/playkit-bingo/index.js:100 onCell shows `这一格装的是「…」。玩完它才会亮。` / scan copy | DIFF (intended) | cells light at other stops; the demo stand-in is not ported. Keep |
| a line → `连成一线！奖励已放进背包`, won `九宫格连线` | G:168 | index.js:88 | MATCH | MP-only: `九格全亮！` and the `<reward> 已放进背包` variant |
| `filledPositions` may arrive as `{0:…}` | — | index.js:60 `.indexOf` | DIFF (rule) | normalise with `Array.isArray ? … : Object.values` |

### album (full screen)
| state | proto | MP | status | note |
|---|---|---|---|---|
| counter `1 / 4`; 上一张 / 下一张 (wrap) | G:169-170 | pk/playkit-album/index.wxml:17,36-39 | DIFF (rule) | both use `images.length` in WXML, so the counter and the **buttons' wx:if** can render empty. Precompute `count` / `hasImgs`, normalise `images` |
| reaching the last image via 下一张 → ok `看完了` after **600ms** | G:170 | index.js:11 DONE_MS, :53 onNext | MATCH | |
| completion upload states | — | wxml:21-33 | MP-only (keep) | |

### compare
| state | proto | MP | status | note |
|---|---|---|---|---|
| side labels + rows; tap toggles the mark; 「就标这些」 disabled until a mark | M:334-344 | pk/playkit-compare/index.wxml:16-38 | MATCH | |
| miss → `还没标对，再对照一遍` (no row turns red); toggling clears it | M:338, M:341 | wxml:31-33, index.js onToggle | MATCH | |
| tries used up → `次数用完了，这次不扣生命` + **继续** (`api.done('…未通过')`) | M:346-347 | wxml:41 继续 full only; inline has no button | DIFF | inline: the prototype puts 继续 in the card (and after passing, a quiet gres with 继续). MP inline relies on the story flow's own 继续. Owner call: add an inline 继续 when `finished || verdict==='ok'` |
| pass → rows green + `全标对了`; inline collapse `时间轴对照 · 全标对了` after 750ms | M:345, G:291 | index.js:91 _armWon | MATCH | |

### diyname
| state | proto | MP | status | note |
|---|---|---|---|---|
| input `给它起个名字` maxlength 16; chips `「…」` fill it | M:355-361 | pk/playkit-diyname/body.wxml:17-27 | MATCH | |
| **spaces-only → 「提交作品」 stays disabled** (`!inp.value.trim()`) | M:357-358 | body.wxml:34,40 `value && !submitting`; index.js:69 `!this.data.value` | DIFF | spaces-only can be submitted. Use `String(value).trim()` in onSubmit and a precomputed `canGo` |
| `maxLength` from the server | — | host:36-40 doesn't pass `max-length` (pv:768 sets it) | DIFF | add `max-length="{{kit.maxLength}}"` |
| ok quiet `这件作品有名字了：「X」`, won `作品命名 · X` | M:357 | body.wxml:29-31 | MATCH | |
| `suggestions.length` in WXML | — | body.wxml:21-22 | DIFF (rule) | |

### accusation
| state | proto | MP | status | note |
|---|---|---|---|---|
| board pins → clue pop `线索` / img / name / text / 收起 | M:102-105 | pk/playkit-accusation/index.wxml:33-36, 94-103 | MATCH | |
| **tap on the backdrop closes the pop** (clue and confirm) | M:44 | wxml:80,95 `ac-cf__mask` has no bindtap | MISSING | add `bindtap="onCloseClue"` / `onConfirmCancel` on the mask |
| suspect deck: one card, flip 480ms, dots + next arrow, 再想想 | M:116-127 | index.js:112 _flipBy (FLIP_MS 480) | MATCH | MP adds ‹ prev, no swipe (owner 12-07, keep) |
| 「指认 X」 → confirm `这是最终指认：X` / `<身份> · 指认后不能更改` / 确认指认 / 再想想 | M:134-138 | wxml:79-91 | MATCH | |
| wrong with tries left → err `还不是这个人，继续调查（还能指认 N 次）` re-plays each time | M:139-140 | wxml:41 `wrongAttempt` boolean | DIFF (minor) | a second wrong in a row doesn't replay the rise (→ MOTION-GAMES); the copy comes from the server retryNote (keep) |
| verdict block: mark 112, `结案` / `指认失败`, lines, 继续 (fail) / quiet ok 继续 (win) | M:142-148 | wxml:16-30 | MATCH (full); inline has no 继续 | inline relies on the story flow, as compare does |
| `suspects.length` / `pins.length` in WXML | — | wxml:33,43,47,59,66,67,73,74 | DIFF (rule) | precompute `suspectCount`, `hasPins`, `multi` |

### blindTaste
| state | proto | MP | status | note |
|---|---|---|---|---|
| steps 领小样 / 闭眼尝 / 作答; cups lift one by one; 小样拿到了 | M:158-167, :183 | pk/playkit-blindtaste/index.wxml:13-26, btns.wxml:3 | MATCH | |
| hold → lids + `3·2·1·好`, `别睁眼，慢慢尝` / `尝好了，松手睁眼` | M:186-194 | index.wxml:49-54, index.js onEyesClose | MATCH | |
| early release → peek, toast `偷看了？再闭一次眼` | M:195-197 | index.js:110 onEyesOpen | MATCH | |
| tap toggles (keyboard), 500ms guard | M:201 | btns.wxml:5 onEyesTap | MATCH | |
| **page hidden → eyes open** | M:204 visibilitychange | index.js:78 pageLifetimes.hide | MATCH | |
| wrong → quiet bad `不是这一种…` (d.badText) + cooldown `线索核对冷却中，N 秒后可再次作答` / `Ns 后可重试` | M:171, :174-177 | index.js:66 attempts → judge + cooldown only | MISSING (line) | no red line at all. Show `gkResult.bad(this,'不是这一种',{quiet:true})` (needs a `gres` block in the wxml); server badText isn't projected (`pv` buildBlindTaste) |
| right → row `.is-right`, quiet ok `d.okText` + 继续 | M:170 | wxml:31 is-right; no ok line / 继续 | DIFF | button area empty after solving; relies on the page moving on. Add a quiet ok block + 继续 → close |

### dailySign
| state | proto | MP | status | note |
|---|---|---|---|---|
| `出票中` → printed (1500ms) → `按住小票，往下拉`; `撕不下来？点这里` | M:277-326 | pk/playkit-dailysign/index.js:16-19, :106-115, wxml:88-90 | MATCH | |
| pull ≥80px tears; short pull springs back | M:317-323 | index.js:179, :190 | MATCH | spring → MOTION-GAMES |
| `先撕下来` lock over the poem; then `刮开今日签文`; scratch .55 + 直接揭示 | M:287, :313 | wxml:72-76, cy-scratch default 0.55 | MATCH | |
| 收下这张签 → quiet ok + **CTA becomes 保存到相册** (+ gres 继续) | M:310-311 | wxml:94-95 claimed → primary `出发` + secondary 保存到相册 | DIFF | the prototype's continue label is `继续`. Change `'出发'` → `'继续'` at wxml:94 (owner call) |
| save: `生成中…`, fail `签卡生成失败，再试一次` | M:302-308 | index.js:209-238 | MATCH | |
| save permission denied | — | index.js:229 `wx.openSetting({})` straight away | DIFF (minor) | use the `media-denied` guide modal, as elsewhere |

### silentorder
| state | proto | MP | status | note |
|---|---|---|---|---|
| rule, QR, `见证码 · 店员猜中后扫这里`, `已表演 MM:SS` counting up | M:377-389 | pk/playkit-silentorder/body.wxml:9-19 | MATCH (layout) | |
| **QR image** | M:381 | host:31-34 binds `kit.qrUrl`, but `pv:774-779` never sets qrUrl | MISSING (MP bug) | the code stays on `见证码生成中` |
| **leave / return keeps the clock** (`elapsedSeconds`) | M:378 | index.js:53-58 pauses on hide and resumes, but `pv` never sends elapsedSeconds → resets to 00:00 when the kit is re-sent | DIFF | add `elapsedSeconds` (server) + `qrUrl` to the silentOrder builder (`pv:774`) — backend field check needed |
| 认输说话 → QR dims, `你开口了，这一轮沉默点单到此为止 · 已表演 MM:SS` + 继续 | M:385-386 | body.wxml:24-28, index.js:75 | MATCH | |
| witnessed → quiet ok `店员猜中了，见证完成 · 表演了 MM:SS` | M:388-389 | — | MISSING | there is no witnessed prop; needs a server field. **needs approval / backend** |

### slowtask
| state | proto | MP | status | note |
|---|---|---|---|---|
| not started `现在开个头…` + 就这么定了 | M:401 | pk/playkit-slowtask/body.wxml:13,33,38 | MATCH | |
| waiting `还有 N 天` + hint + disabled `明天再来` | M:402-403 | body.wxml:16-20,34,39 | MATCH | |
| ready `已经准备好了，领取后揭示今天的发现。` + 看看留下了什么 | M:404 | body.wxml:22,35,40 | MATCH | |
| claimed → scratch (threshold .4, 直接揭示) → **onReveal → quiet ok + 继续** | M:405 | body.wxml:26 `<cy-scratch threshold="0.4">` has no `bind:reveal`; nothing after the reveal | MISSING | add `bind:reveal="onRevealed"` → show a 继续 (inline: in the card) → `close` |

## Owned by MOTION-GAMES (not audited)
hidden ring pop, the random card flip, the accusation card flip and the err line replay, the blindTaste lids and breath, the dailySign print/tear spring, the objectCard drop-in, snap and wash, the inline gk-flash, every press state.

## Needs approval (no new screens added)
- objectCard 跳过拍照 completing the stop (`已到达（未拍照）`): against the server contract.
- silentorder witnessed success line: needs a server field.
- hidden 3rd-miss hint: needs a server hint field, or approval for generic copy.
- estimate 4th tier `有点远。`: needs a backend tier.
- predict wait copy shortened to `<day> <HH:MM> 公布`: drops the close-time clause.

## Top small fixes (file:line → prototype value)
1. `pk/playkit-album/index.wxml:17,36`: replace `images.length` with a precomputed `count` / `hasImgs` set in the `images` observer and normalise `{0:…}`. Otherwise the counter `n / N` and the 上一张/下一张 row can disappear (G:169).
2. `pk/playkit-accusation/index.wxml:33,43,47,59,66,67,73,74`: precompute `suspectCount`, `multi`, `hasPins` in the `show, suspectList` observer (index.js ~97). Also add `bindtap` on `.ac-cf__mask` (wxml:80, :95) → onConfirmCancel / onCloseClue (M:44 backdrop closes).
3. `pk/playkit-slowtask/body.wxml:26`: add `bind:reveal="onRevealed"`, then show `继续` → `close` (M:405 `api.ok('', '跨日慢任务 · 已揭示', true)`).
4. `pk/playkit-diyname/index.js:69` and `body.wxml:34,40`: gate on `String(value).trim()` (M:357-358). `host:36` add `max-length="{{kit.maxLength}}"`. `body.wxml:21-22` drop `.length`.
5. `pk/playkit-objectcard/index.js:210`: `fail: (err) => { this.setData({busy:false}); mediaDenied.guideIfDenied(err); }`. Add a `shotNote` prop; `index.wxml:36` `{{shotNote || '拍一件东西，比如一把钥匙、一张旧票'}}`; `host:229` `shot-note="{{kit.shotNote}}"` (G:167/230 `d.req ||` default).
6. `pk/playkit-profile/index.js:143`: `fail: (err) => mediaDenied.guideIfDenied(err)`. Add a submitting guard in onSubmit (:148).
7. `pk/playkit-note/index.js:17` and `pages/play/utils/playkit-view.js:511`: default maxLength 40 → **60** (G:161). `index.js:78` submit `text.trim()`. `index.wxml:12,21` drop `.length`.
8. `pk/playkit-random/index.js:115`: wait `Math.max(0, FLIP_MS - (Date.now() - this._tapAt))` (G:158 is 900ms from the tap). Add a `failureSeq` prop + `host:187` binding to un-pick when the draw fails.
9. `pk/playkit-blindtaste/index.js:66`: on a wrong answer, add a quiet bad line `不是这一种` (M:171, `gkResult.bad(..., {quiet:true})` + a `gres` block in index.wxml:29-44). On solve (selectedKey), add a quiet ok + `继续` (M:170).
10. `pk/playkit-bingo/index.js:60`: normalise `filledPositions` (`Array.isArray(x) ? x : Object.values(x || {})`).
11. `pk/playkit-dailysign/index.wxml:94`: claimed label `出发` → `继续` (M:311 quiet ok + 继续). `index.js:229`: use the media-denied guide instead of a bare openSetting.
12. `pages/play/utils/playkit-view.js:774-779` silentOrder: pass `qrUrl` and `elapsedSeconds` (the host binds them, nobody feeds them → `见证码生成中` forever and the clock resets on return). Check the backend projection field names first.
13. `pages/playkit/utils/gk-result.js:12-15`: multiply FADE/DROP/WON by `getApp().globalData.motionScale` (the rule for every timeline touched).

## AUDIT-GAMES · lane C: challenge / decide / marketing kits: flow parity

Prototype: `prototype/web/src/world/` (`games.js` = G, `dice3d.js` = D). Mini-program: `chengyinhub-xcx/pages/playkit/components/` (paths below are relative to that folder unless they start with `pages/` or `utils/`), base `origin/master` 46a4fcd1.
I took the state machines from the prototype source. I did not step through them in headless Chromium in this pass. The prototype's flows have no randomness apart from timing, so the source is the spec.
The 4 looks: none of these kits branch their flow on the look. Only skin and colour change (`skin="qadark"` on stage), so one row covers all 4 unless a row says otherwise.
Shared result row: G:73-80 `gameApi`. The ok row is a tick + message + 继续. The bad row fades at 2.2 s and is removed at 2.7 s. MP `utils/gk-result.js:12-14` uses FADE 2200 / DROP 2700 / WON 750 → **MATCH**. Inline collapse to `gk-won` after 750 ms (D:385-391) → `gk-result.js:56-65` **MATCH**.
onHide/onShow: the prototype has none (browser). In the MP, the page keeps the wall clock running in the background (`pages/play/index.js:1342-1347`), and each component decides on its own (see the rows).
End-of-time warning colour: the prototype has none in any kit (G:201-203, G:235-237). The MP has none either (`play-stage/index.wxml:28-31` only shows the limit bar when not self-result) → **MATCH (n/a)**.

---

### steps
| state / transition (prototype) | proto | MP | verdict | note |
|---|---|---|---|---|
| ring `0 / N 步`, auto-walks | G:171-172 | playkit-steps/index.wxml:103-109 | MATCH | MP has no auto-walk (real WeRun); the 刷新步数 button (:113-116) is MP-only and needed |
| sub `以微信运动 / 健康的步数为准（演示：自动走）` | G:172 | playkit-steps/index.wxml:111 `以微信运动的步数为准`; playkit-walk/index.wxml:33 `以微信运动 / 健康的步数为准` | DIFF | the two MP shells disagree with each other; walk matches the prototype without the demo note |
| number format `600` raw | G:172 | playkit-steps/index.js:56-61 groupThousands `6,000` | DIFF (minor) | prototype prints the raw number |
| reached → ok `走够了`, result `N 步`, inline collapse 750 ms | G:172 | playkit-steps/index.js:53-69, wxml:119-123 | MATCH | |
| WeRun denied / unsupported | n/a (simulated) | pages/play/index.js:9349-9365 `需要授权微信运动才能计步` + REPORT_SENSOR_FAILURE → walk shell (`playkit/index.wxml:207-213`) | MP-only | server grants 跳过这一站 (walk wxml:42) |
| goal picker −/+500 (`mode==='goal'`) | — | playkit-walk/index.wxml:26-31 | MP-only | |

### react
| state / transition | proto | MP | verdict | note |
|---|---|---|---|---|
| opens armed `等它变色…` | G:174-175 | playkit-reaction/index.js:86,138 | MATCH | |
| random wait **900–2700 ms** | G:174 `900 + rand*1800` | playkit-reaction/index.js:21-22 `1400–4200` | DIFF | |
| `点！` on go | G:174 | :149 | MATCH | |
| tap while waiting → bad `太早了`, re-arm immediately | G:175 | :124-131,160 | MATCH | MP also treats <120 ms as early (:167), MP-only |
| round readout `N 毫秒`, **taps ignored** for 900 ms (`state='done'`), then auto arm | G:175 | :175-176 phase `idle`; :157 `if (phase==='idle') this._arm()` | DIFF | MP tap during the readout arms at once (the comment at :99 says so); prototype ignores the tap |
| last round → ok `最快 N 毫秒` | G:175 | :192 | MATCH | |
| goalMs not met → stage fail screen | — | :195 | MP-only | server rule |
| onHide mid-round | n/a | :91 `_abortRound` → `点一下开始`, round progress `_times=[]` lost | MP-only | the rounds restart from 0 |

### shake (ballshake)
| state / transition | proto | MP | verdict | note |
|---|---|---|---|---|
| starts at once, no start button / calibration | G:177-183 | wxml:8 `calibrate-label="拿成你打算玩的姿势" calibrate-ms=1200`; first D-pad tap = start (index.js:163-165) | DIFF | MP adds a 1.2 s calibration screen and needs a first tap |
| sub `倾斜手机，或点下面的方向键 · 0 / N` → `撞到边缘 n / N` | G:178,180 | wxml:20-21 | MATCH | |
| D-pad ◀▲▼▶ nudges ×7 | G:182 | index.js:161-171 | MATCH | |
| **D-pad works with no tilt sensor** | G:177-183 (GR may stay 0) | index.js:278-280 no accel API → `_sensorFailed`; :316 `if (attempt.lastFrame === null) return` (ball frozen until the first accel frame); watchdog 3.5 s (:23,306) ends the run | DIFF | on a device without an accelerometer, or with no frames, the buttons cannot play. Prototype path: buttons only |
| ok `撞够了 N 次`, result `弹球 N` | G:180 | index.js:361 | MATCH | |
| timed / team challenge / 免费重试 / 提交本次撞击 | — | wxml:19,23,38-43 | MP-only | |
| onHide | n/a | index.js:118 `_interrupt` → `本次已中断，重新开始会重新校准。` | MP-only | |
| gravity +.05, hit gating (speed >1.5, 250 ms) | G:179-180 | index.js:9-15 (no default gravity) | → MOTION-GAMES | |

### quiet (quiethold)
| state / transition | proto | MP | verdict | note |
|---|---|---|---|---|
| ring shows the secs countdown digits, level bar, 开始 then button removed | G:185-187 | wxml:29-42 | MATCH | |
| sub `需要麦克风；这里模拟环境音` | G:187 | wxml:43 `需要麦克风` | MATCH (intent) | the simulation clause doesn't apply |
| 2 s calibration `先听一下这儿有多吵` | — | wxml:21 | MP-only | |
| ok `够安静`, result `安静 N 秒` | G:186 | index.js:290 | MATCH | |
| too loud → bad `太吵了，再来一次`, 开始 stays | — | index.js:236,290 | MP-only | |
| mic denied | simulated | wxml:47 `需要授权麦克风才能开始` + server 跳过这一站 (:49) | MP-only | prototype always lets you play |
| onHide | n/a | index.js:46 `_abort` | MP-only | |

### compass (+ chapter prelude)
| state / transition | proto | MP | verdict | note |
|---|---|---|---|---|
| no start, dial + target dot at once | G:188-196 | wxml:5-6 comment, index.js:230 (manual dial until the first reading) | MATCH | |
| sub `朝向 X° · 对准了，保持住` / `按住左转 / 右转，或拖动表盘` | G:192 | wxml:37: real compass `对准了，保持住` / **`慢慢转身，对准目标`**; manual **`对准了`** / `按住左转 / 右转，或拖动表盘` | DIFF | intentional? Buttons are dimmed while the real compass reads (wxml:47) |
| tolerance **<10°** | G:192 | index.js:91 `tolerance` default **15** | DIFF | server-configured |
| hold 3 s → ok `对准了，就是这个方向`, result `罗盘对准` | G:193 | index.js:29-30,345 hold default 3 | MATCH | completes only on real compass readings; manual alignment never completes (wxml:18-19) |
| turn buttons: press-and-hold 1.6°/frame, tap 15°, drag 0.8°/px | G:194-195,190 | index.js:40-43, wxml:47-52 | MATCH | only active in manual mode |
| `已经看到它了` → `api.done('已面向')` always | G:196 | index.js:390-403: only when the server says canSkip; else re-read or toast `转身对准它就行` | DIFF | server contract (P-23) |
| compass unsupported / read fail | simulated | index.js:197-209,236 readfail → manual dial + server skip; `方向有点飘…` (wxml:40), `磁场不稳定？…` (wxml:41-43) | MP-only | |
| **prelude: first quiz stop of each chapter opens a compass `先找到它：转身面向「站名」` (target = route bearing), then the quiz** | G:(end) `playStop` override, last 10 lines | none (grep `先找到它`/`_faced` = 0 hits) | MISSING · **needs approval** | adds a story step; MP compass completion is server-verified, so a client-only prelude needs a contract decision |
| onHide | n/a | index.js:149 `_abort` | MP-only | |

### shout
| state / transition | proto | MP | verdict | note |
|---|---|---|---|---|
| **press-and-hold** `按住喊`; release decays t at 2× | G:197-199 | wxml:33-42 tap to start (calibrate 2 s → run); label still `按住喊`; index.js:193-194 quiet frame **resets** held to 0 | DIFF | label says 按住 (hold) but the control is a tap; decay vs reset. Mic-only timing is intentional (wxml:2-3) |
| sub `需要麦克风；这里按住模拟` | G:199 | wxml:45 `需要麦克风；别对着人喊，嗓子不舒服就停` | DIFF (intentional, safety) | |
| running feedback `就是这样，别停` / `再大声一点`, label `喊！` | — | wxml:42,46 | MP-only | |
| ok `够响！`, result `喊满 N 秒` | G:198 | index.js:258 | MATCH | |
| mic denied / unsupported | simulated | wxml:49 `需要授权麦克风才能开始`, index.js:129-132 toast `声音读取中断，可重试或退出` + readfail → server skip | MP-only | |
| onHide | n/a | index.js:46 `_abort` | MP-only | |

### countdown
| state / transition | proto | MP | verdict | note |
|---|---|---|---|---|
| auto-starts on open | G:201-202 | index.js:94-111 needs `开始` | DIFF | |
| main button **`找到了`** → ok `在油烧完前找到了` / `倒计时内完成` | G:203 | none: button is `开始 / 计时中 / 再来一次` (wxml:135) | MISSING · needs backend | SUBMIT_COUNTDOWN only takes "finished" (index.js:8-9, wxml:117-118) |
| oil burns out → bad `油烧完了，再来一次` (找到了 still active) | G:202 | index.js:82-91 time-out = **ok** `doneText ‖ 时间到` | DIFF · needs backend | opposite meaning |
| lamp digits ceil(remaining) | G:202 | index.js:36-39 | MATCH | |
| onHide | n/a | wall clock (index.js:11-12, 77) keeps counting | MATCH (same as performance.now) | |

### stopwatch
| state / transition | proto | MP | verdict | note |
|---|---|---|---|---|
| `0.00`, 开始 starts at once (no 3-2-1) | G:204-207 | index.js:105-122 | MATCH | |
| blind `?.??` after 3 s | G:205 | index.js:17,128-131 | MATCH | |
| sub `目标 N 秒 · 3 秒后数字会藏起来` | G:207 | wxml:18 | MATCH | |
| tolerance **< 0.5 s** | G:206 | index.js:49 `toleranceMs` 300, `<=` (:145) | DIFF | server config |
| hit → ok `差 X 秒`; miss → bad `差了 X 秒` + button `再来一次` | G:206 | index.js:166,172; wxml:17 | MATCH | |
| miss line suffix | G:206 none | wxml:23 adds ` · 允许差 ±0.300 秒` | DIFF | extra copy |
| tries exhausted → stage fail; forgot to stop (+30 s) → reset | — | index.js:153,127 | MP-only | |
| onHide | n/a | index.js:88 `_abort` → intro (unsettled run is void) | MP-only | |

### photoCheck (incl. objectCard variant)
| state / transition | proto | MP | verdict | note |
|---|---|---|---|---|
| card drops in, `取景中` → shutter → `已拍下`, bar becomes 重拍 / 提交 | G:211-226 | photocheck wxml:19-34,67-80 | MATCH | live `<camera>` (live-cam.js) |
| `从相册选` → take | G:223-224 | wxml:71-73 | MATCH | |
| **`跳过拍照` always** → `api.done('已到达（未拍照）')` | G:229 | wxml:81-83 only when `recordOnly && skipOffer` (after camera denial) + confirm modal `不拍照，继续？` (index.js:352) | DIFF · server contract | review stations cannot be skipped (wxml:12) |
| ✕ `先不拍，回到故事` = close **and complete** (`api.done`) | G:215 | wxml:37-38 → onClose (close only) | DIFF | |
| submit → wash `审核中` / `生成藏品卡` | G:225 | wxml:95-100 `审核中` / `保存中` | DIFF (minor) | card mode label |
| pass copy `通过审核，照片收进证据卡` (card: `藏品卡已收进背包`) + `.aicard` | G:227-228 | index.js:206 `这张过了`; card note wxml:63 `已收进藏品册`; AI card only with a server score (wxml:50) | DIFF | client constant, not a backend message |
| fail / tries / degraded / upload fail | — | index.js:191-222 | MP-only | |
| camera denied | — | index.js:282-293 → media-denied guide `打开相机和相册` / toast `相机打不开，可以从相册选一张` | MP-only | |

### qaShot (playkit-qa mode `shot`)
| state / transition | proto | MP | verdict | note |
|---|---|---|---|---|
| = photoCheck flow (viewfinder card, 重拍/提交, 跳过拍照, ✕) | G:232 | playkit-qa/index.wxml:147-155,189-199: static frame (no live cam), shutter → `wx.chooseMedia` → **uploads at once** (index.js:712-733) | DIFF | no retake/submit step, no 跳过拍照, no ✕ |
| pass copy `通过审核，照片收进证据卡` | G:227 | playkit-qa/index.js:79 `拍好了` | DIFF | |
| wrong-answer cooldown `线索核对冷却中，N 秒后可再次作答` | — | playkit-qa/index.wxml:178-181 | MP-only | |

### check (D20 three tiers) · journey-check
| state / transition | proto | MP | verdict | note |
|---|---|---|---|---|
| kick `检定 · 属性`, tiers, DC track, mods `加值 / 属性 / 幸运值 N 点 · 失败可重掷` | D:265-296 | journey-check wxml:16-55 | MATCH (layout) | |
| **player picks a tier** (`setTier`, locked once rolling) | D:275-280 | wxml:18-22 tier set by the author (read-only) | DIFF · server contract | |
| hold-to-roll `按住摇骰，松手掷出` / `摇……松手掷出` / `骰子在转…`; tap rolls too | D:298-320 | journey-check (same labels), diceroll wxml:48 | MATCH | |
| landed: total, nat20/1 tag, `骰面 r + 属性 b = t ≥ DC n`, verdict | D:322-332 | wxml:65-71 | MATCH | |
| fail + luck → `还剩 N 点幸运值，可以花 1 点重掷` + `用 1 点幸运值重掷` / `接受结果` | D:338-352 | wxml:78,101-112 | MATCH | |
| settle: ok `检定成功，过线 N 点` / `天然 20，大成功！`; fail quiet `失败了，但故事继续` (story continues) | D:334-336 | journey-check/index.js:56-70, wxml:86-89 | MATCH | |

### d20 (custom DC) · playkit-diceroll mode `d20`
| state / transition | proto | MP | verdict | note |
|---|---|---|---|---|
| kick `检定 · 属性` | D:268 | diceroll wxml:10 title only (`kicker ‖ D20 检定`) | DIFF | |
| meta `普通 · DC n · 加值 ±b` | D:282 | wxml:11-15 | MATCH | |
| line `骰面 r + <属性名> b = …` | D:329 | wxml:36 uses `加值` instead of the attribute name | DIFF | |
| luck reroll on fail | D:338-352 | none in diceroll (grep luck = 0) | MISSING | needs server luck, as in journey-check |
| settle row `检定成功，过线 N 点` / quiet `失败了，但故事继续` | D:334-336 | wxml:37-38,50 verdict + server `result.text` + 继续 | DIFF | failure still continues (继续 is always shown) |

### typeIn
| state / transition | proto | MP | verdict | note |
|---|---|---|---|---|
| timer starts on render, input live | G:235-237 | typein wxml:43,54-57 needs `开始` + stage `count-in` 3-2-1 (wxml:4; play-stage/index.js:312) | DIFF | the server start is needed; the count-in is not |
| extra hint `N 秒内一字不差地打完它` | — | wxml:51 | MP-only | |
| `.err` while not a prefix | G:236 | index.js:250-256 (`expected.indexOf(same)!==0`) | MATCH | |
| exact match → ok `一字不差` / `输入完成` | G:236 | index.js:138, :257 | MATCH | |
| **case-sensitive exact** | G:236 `===` | index.js:36 `caseSensitive:false` default (lowercased compare) | DIFF | full-width / traditional / spaces: neither side normalises; MATCH (both exact) |
| no manual submit of a wrong line | G:236 | wxml:45 `bindconfirm="onSubmit"` submits any non-empty text → `没打对，再打一次` (wxml:51) | DIFF | |
| timeout → bad `超时了` | G:237 | index.js:139, 282-289 | MATCH | |
| attempts `第 n / N 次`, `次数用完了` | — | wxml:39,51 | MP-only | |
| onHide | n/a | stage deadline pinned to the wall clock (play-stage/index.js:239-243), so leaving can time out | MATCH (same) | |

### coin (coinflip)
| state / transition | proto | MP | verdict | note |
|---|---|---|---|---|
| `正面还是反面？` + `正面 · … / 反面 · …`; button/tap coin `抛硬币` → `翻着…` | D:381-392 | coinflip wxml:14-30, index.js:193-198 | MATCH | MP also shake-to-flip and a flip guard (FLIP_WAIT_MS) → back to idle; MP-only |
| land: big `正面/反面`, buttons removed, 520 ms → ok `正面：<heads>` / `正面` | D:390-394 | index.js:205-225 | MATCH | |
| flip motion / thud | D:240-250 | — | → MOTION-GAMES | |

### dice (diceroll D6)
| state / transition | proto | MP | verdict | note |
|---|---|---|---|---|
| `点一下骰子或按钮，把它扔出去`; `掷骰子` → `掷出去了…` | D:365-371 | diceroll index.js:15, wxml:76,86 | MATCH | |
| land: big number only, 520 ms → ok `掷到 n：task`, result `骰子 n` | D:372-376 | index.js:29,337 | MATCH | two dice `…，两颗只比大小` is MP-only |
| roll physics | D | — | → MOTION-GAMES | |

### scan
| state / transition | proto | MP | verdict | note |
|---|---|---|---|---|
| QR frame + `扫一扫` → line sweeps 1.5 s → ok `<reply>` / `扫码` | G:243 | scan wxml:18-27, index.js:172-200 | MATCH | real `wx.scanCode`; the sweep runs while the server replies |
| sub `仅确认这一站的任务码` | — | wxml:27 (sensor-contract.js:14) | MP-only | |
| scan cancelled / camera denied | — | index.js:190 silently resets; `没读到码` toast | MP-only | |
| voice / image / AR (显形) tiers | — | wxml:30+ | MP-only | |

### MP-only kits (no prototype source)
- **walk**: goal picker, WeRun read error, server skip (`playkit-walk/index.wxml`). When the goal is locked it is rendered by playkit-steps (see steps above).
- **timewindow**: a cy-sheet / inline body (`playkit-timewindow/index.wxml:1-7`). There is no prototype kit, so it is not audited.
- **journey-check**: this is the prototype's `check` (see above).

---

## Top fixes that need only a small change (proto value → MP file:line)
1. **react wait window**: `playkit-reaction/index.js:21-22` 1400/4200 → **900/2700** (G:174 `900 + Math.random()*1800`).
2. **react readout tap**: `playkit-reaction/index.js:157`: ignore taps while a round readout is showing (phase idle && big !== '—'); the 900 ms `_later` re-arms (G:175 `if (state !== 'go') return`).
3. **steps sub copy**: `playkit-steps/index.wxml:111` → `以微信运动 / 健康的步数为准` (G:172, already in playkit-walk/index.wxml:33).
4. **steps raw number**: `playkit-steps/index.js:56,60-61` groupThousands → raw (G:172 prints `n`). Optional; confirm with the owner.
5. **stopwatch miss suffix**: drop ` · 允许差 ±{{tolText}} 秒` at `playkit-stopwatch/index.wxml:23` (G:206 `'差了 ' + diff.toFixed(2) + ' 秒'`).
6. **shout label**: `playkit-shout/index.wxml:42` says `按住喊`, but the control is a tap. Either make it a press-and-hold (touchstart = start, touchend = stop, with decay at 2/60 per frame as in G:198) or relabel it. Owner call.
7. **typeIn wrong submit**: remove `bindconfirm="onSubmit"` at `playkit-typein/index.wxml:45` so that only an exact match submits (G:236). Also `caseSensitive` default `false` → `true` at `playkit-typein/index.js:36` (G:236 `===`). Check the server's comparison first.
8. **typeIn count-in**: drop `count-in` at `playkit-typein/index.wxml:4` so the bar runs as soon as 开始 is pressed (G:235 starts at once).
9. **photoCheck pass copy**: `playkit-photocheck/index.js:206` `这张过了` → `通过审核，照片收进证据卡`; card mode `藏品卡已收进背包` (G:227). Wash label in card mode: `生成藏品卡` (G:225).
10. **qaShot pass head**: `playkit-qa/index.js:79` `拍好了` → `通过审核，照片收进证据卡` (G:227 via G:232).
11. **d20 custom kick + line**: `playkit-diceroll/index.wxml:10` add the `检定 · <属性>` kick; `:36` show the attribute name instead of `加值` (D:268, D:329). Add the settle row `检定成功，过线 N 点` / quiet `失败了，但故事继续` (D:334-336), reusing journey-check/index.js:56-70.
12. **compass copy**: `playkit-compass/index.wxml:37`: the real-compass non-aligned text `慢慢转身，对准目标` → `按住左转 / 右转，或拖动表盘` only if the buttons are enabled. Manual aligned `对准了` → `对准了，保持住` (G:192). Tolerance default `index.js:91` 15 → 10 (G:192 `off < 10`), if the server allows it.
13. **ballshake D-pad without sensor**: `playkit-ballshake/index.js:316`: let the ball integrate nudges before the first accel frame, and `:278-280` keep the run alive on D-pad input when there is no accelerometer (G:182). This is medium-sized and touches sensor-failure / skip reporting.

## Needs approval / backend (not small)
- Compass prelude before the first quiz of each chapter (G end, `playStop` override). MISSING; it adds a story step.
- Countdown `找到了` / `油烧完了，再来一次` contract (G:201-203). SUBMIT_COUNTDOWN only takes "finished".
- photoCheck / qaShot `跳过拍照` always available, and ✕ that completes the stop (G:215, G:229). This goes against the server rule that review stations cannot be skipped.
- check: the player picks the tier (D:275-280). The tier is set by the server today.
- d20 custom-DC luck reroll (D:338-352). Needs the luck receipt in the diceroll d20 path.
- qaShot live viewfinder + 重拍/提交 two-step (G:211-232). Reuse playkit-photocheck instead of chooseMedia.
- ballshake / quiet / shout calibration screens (MP-only). Removing them changes the sensor contract.

## → MOTION-GAMES
Ball gravity and hit gating (G:179-180), coin and dice motion and the thud (D:240-250, D:363-397), the d20 throw, the press squash on the shutter (photocheck pop.wxs), the react pad colour change, and the correct/wrong ditherWave.
