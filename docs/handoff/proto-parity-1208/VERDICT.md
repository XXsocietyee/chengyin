# VERDICT — success / failure feedback, every game kind

Lane VERDICT, 2026-12-10. Baseline: master `4324f042` (already contains AUDIT-GAMES #215 and #229).
Prototype: `origin/design/prototype-web`, `prototype/web/src/world/` (`games.js`, `moregames.js`, `dice3d.js`, `dither.js`, `games.css`, `gameskin.css`).
File paths below are relative to `chengyinhub-xcx/`; `KIT/` = `pages/playkit/components/`.

## How this was checked

WeChat DevTools cannot run in the cloud session, so nothing here is a DevTools screenshot. Instead the real components
(`cy-playkit` → `playkit-*` → `cy-play-stage`, real WXML and JS) were mounted offline with `miniprogram-simulate`, and the
harness's own fixtures were replayed: `kitFor(key)` → `gameMount(kit)` → patch `verdictPatch(key, 'correct' | 'wrong')`
(`scripts/_shot_states.js:231`, `:265`, `:277`). For each of the 44 keys the rendered DOM was compared at start, 1.4 s
after the receipt, and 3.6 s after it. This sees structure, text, classes and judge marks. It does not see CSS, so
colour, size and motion still need the lead's DevTools pass (`MODE=games PHASES=start,correct,wrong`, 4 looks).

## The prototype's verdict, shared by every kind (`games.js:71-80`, `:291-295`, `dither.js`)

| | Correct — `api.ok(msg, result, inPlace)` | Wrong — `api.bad(msg, inPlace)` |
|---|---|---|
| Haptic | `vibrate([15, 40, 25])`, once per game (`settled`) | `vibrate(60)`, every time |
| Wave | multicolour dither wave from the pressed control, 1050 ms; content wobble; colour fringes 620 ms; rainbow ring stays 900 ms more | all red, 520 ms, floods the block, one sideways shake; red ring 350 ms |
| Row | `.gres.ok` appended under the content: ✓ 56 px (pixels resolve 180 ms + 520 ms), one sentence, **继续** button | `.gres.bad`: ✗ 56 px (60 ms + 240 ms), one sentence; fades at 2200 ms, removed at 2700 ms |
| `inPlace` | no big mark; the mark sits in the option (22 px, `markIn`, `popback` .55 s); sentence 15.5 px | no big mark; sentence in mute colour |
| Card | inline only: at 750 ms green glow (`gkFlash` .9 s) and the card collapses to kicker + answer (`.gk-won__a` or the `.opt.yes` row) + the row; kind badge fills (`gameskin.css:59`) | nothing collapses; the game stays playable |
| Stays | **until the player presses 继续** — there is no timer | 2.7 s |

The card is never replaced, covered or emptied by a verdict.

## What was wrong in the shared path

| # | Finding | Where | Fix |
|---|---|---|---|
| S1 | After a pass receipt the page continues the story **900 ms** later (0 ms with reduced motion). `continueStoryGame()` → `onAdvancedReady` sets `playKit: { show: false, kit: null }`, so the inline card is emptied before the ✓ has finished resolving (700 ms) and right after the 750 ms collapse. This is what a real play-through shows as "the card collapses / goes blank"; the harness cannot show it because it has no open station | `pages/play/index.js:8668-8675`, `:7381` | PR 1 (`proto/verdict-1210-1`): the delay comes from `pages/play/utils/verdict-hold.js` = 2700 ms, with or without reduced motion. Whether there should be a timer at all (the prototype waits for 继续) is FLOW's call |
| S2 | Each kind draws its verdict only on the path where it submitted the answer itself. When the receipt arrives and that path does not run, the screen is identical to the start. In the replay, 9 kinds showed nothing for correct and 5 more nothing for wrong (table below) | every `KIT/playkit-*/index.js` | PR 2 (`proto/verdict-1210-2`): one fallback. `cy-playkit` watches the kit's judged fields (`pages/playkit/utils/verdict-receipt.js`); the stage waits 160 ms, and if the game has drawn no mark of that polarity (every `gk-mark` now reports to its stage) and holds no `gres`, the stage appends the prototype row inside the card: ✓ / ✗ + sentence, wave, haptic, badge. Wrong fades at 2.2 s and goes at 2.7 s; correct stays. Nothing collapses or covers |
| S3 | A pass through `stage.win()` without `self-result` opens `cy-play-verdict` over the whole card (`KIT/play-stage/index.wxml:59`). The prototype has no such screen: the card's content stays and the row is appended. Callers: barter (`KIT/playkit-barter/index.js:100`), compass (`KIT/playkit-compass/index.js:379`), walk (`KIT/playkit-walk/index.js:108`), qaText and multi-pick (`KIT/playkit-qa/index.js:767`), typein terminal skin (`KIT/playkit-typein/index.js:133`), branch end (`KIT/playkit-branch/index.js:54`) | `KIT/play-stage/index.js:350-358` | PR 2: when the stage is inline in the story, `win()` no longer covers the card; it goes through the same in-card row (and steps aside when the game has its own ✓). Unchanged: full-screen stages, and the branch end (`neutral`), which #206 moves to its own `就这样` button |

## Per kind

"own" = the game draws it itself; "fallback" = drawn by the stage after PR 2; "fixture" = the game does draw it in real
play, but the harness patch lacks the field that triggers it, so the harness shot shows the start state.

### 问答

| Kind | Prototype correct | Prototype wrong | Mini-program now | Difference |
|---|---|---|---|---|
| qaPick / music | option `.yes` + 22 px ✓ in the radio, others disabled, 确认 removed, quiet sentence `o.fb`, 继续; collapses to the right row (`games.js:119`) | option `.no` + 22 px ✗, 确认 disabled, quiet sentence, 2.7 s | own: `is-right` + in-option ✓, `qa--won`, 确认 gone (`KIT/playkit-qa/index.js:321-381`, `index.wxml:136`); wrong: `is-wrong` + ✗ + sentence, sentence gone by 3.6 s, ✗ stays on the row | correct has no 继续 (FLOW). music also stops the audio in the prototype (#206) |
| qaText | ✓ 56 + `答对了：X` + 继续; input disabled (`games.js:123`) | ✗ 56 + `不对。提示：…`, 2.7 s | own: ✓ big + answer line, `qa--won`; wrong: ✗ big + server sentence, input red (`index.wxml:166-170`) | `答对了：X` line is in #206 |
| hangman | ✓ 56 + `补全了：X` + 继续; collapses to the word (`games.js:127`) | key shakes (`shake2` .4 s) + ✗ 56 + `第 N 格不是「X」`, 2.7 s | correct own (`KIT/playkit-hangman/index.wxml:71-73`); wrong own only when the component's `verdict === 'no'` (`:64-66`) — a receipt with only `failureSeq` drew nothing | wrong: fallback (PR 2). `补全了：` shows no word when the receipt has no `display` (fixture) |
| branch | no verdict: `api.done` after 就这样 (`games.js:130`) | — | no verdict row; end goes through the stage overlay (`KIT/playkit-branch/index.js:54`) | S3; #206 |
| blindTaste | row `is-right`, list locked, quiet line, 继续 (`moregames.js:170`) | quiet `不是这一种`, cooldown (`:171`) | own, but only while on the answer step and only if it submitted (`KIT/playkit-blindtaste/index.js:59`, `:74-75`) | correct: fallback ✓ when the game drew nothing. Wrong on the first step is hidden (`gres` sits inside `wx:if stage === 2`, `index.wxml:29-43`) — harness fixture needs `selectedKey`; #216 is editing this kind |
| qaShot | wash 2.3 s, ✓ + `通过审核，照片收进证据卡` + 继续 (`games.js:228`) | none in the prototype | own: ✓ + line + 继续; wrong: `还差一点，再拍一张` + server reason, no mark (`KIT/playkit-photocheck/index.wxml:43-45`) | — |

### 推理

| Kind | Prototype correct | Prototype wrong | Mini-program now | Difference |
|---|---|---|---|---|
| sort | ✓ + `顺序全对`; collapses with `排序全对` (`games.js:135`) | ✗ + `第 N 条的位置不对`, 2.7 s | own, both (`KIT/playkit-sort/index.wxml:30-32`, `index.js:105-111`) | wrong sentence is the server's, not the row number (server is the judge) |
| match | ✓ + `全部连对` (`games.js:141`) | ✗ + `N 条连错了` | own, both (`KIT/playkit-match/index.wxml:44-46`) | same note |
| classify | ✓ + `全部分对` (`games.js:143`) | ✗ + `N 条放错了`, deck resets | own, both (`KIT/playkit-classify/index.wxml:35-37`) | deck reset is in #206 |
| barter | ✓ + `换到了X` + 继续 (`games.js:147`) | none (a trade cannot be wrong) | own since #229: ✓ `换到了X`; ✗ + server line, which does not fade (`KIT/playkit-barter/index.wxml:54-60`) | the ✗ row stays instead of leaving at 2.7 s — small, open |
| accusation | whole block becomes mark 112 px + `结案` + lines, then 继续 after 1.1 s (`moregames.js:142-147`) | own red line `还不是这个人，继续调查`, red wave, no ✗ (`:139-140`) | own, both (`KIT/playkit-accusation/index.wxml:20`, `:41`; fade-in fixed in #229) | — |
| compare | own line `全标对了`, list locked, no mark (`moregames.js:340-345`) | own line `还没标对，再对照一遍`, no mark | own, both (`KIT/playkit-compare/index.wxml:14`, `:31`) | — (#216 adds 继续) |

### 互动

| Kind | Prototype correct | Prototype wrong | Mini-program now | Difference |
|---|---|---|---|---|
| estimate | always `api.ok`: ✓ + tier sentence + `答案是 N` + 继续 (`games.js:150`) | none | own only when the receipt carries `tier` (`KIT/playkit-estimate/index.js:153-165`); otherwise nothing | fallback ✓ / ✗ (PR 2), mark only for correct because the sentence needs the server's tier |
| pricePair | picture `.yes` (green ring, 1.02) + ✓ + `就是这里` (`games.js:151`) | picture `.no` (30 %, .96) + ✗ + `不是这一张` | correct own (`KIT/playkit-pricepair/index.js:86`); wrong own only with `lastPickId` (`:87`) | wrong: fallback (PR 2) |
| hidden | ring turns green + ✓ + `找到了` (`games.js:154`) | the tap ring fades after 700 ms; third miss: ✗ + hint | own only for its own tap (`KIT/playkit-hidden/index.js:135`) | correct: fallback (PR 2). Wrong stays ring-only, as in the prototype |
| predict | ✓ + `已记下你的预测 · …` + 继续 (`games.js:156`) | — | own with `gres` (`KIT/playkit-predict/index.wxml:35-37`); fixture shows start | fixture; #218 |
| random | card flips, 900 ms, ✓ + `完成卡上的任务后继续` (`games.js:158`) | — | own (`KIT/playkit-random/index.wxml:25-27`); fixture shows start | fixture; #212 |
| profile | ✓ + `档案已建好…` + 继续 (`games.js:160`) | ✗ + `每一项都填一下` | own ✓ + line + 继续 (`KIT/playkit-profile/index.wxml:41-43`) | — |
| note | ✓ + `留在了这里…` + 继续 (`games.js:162`) | ✗ + `写一句再留下` | own (`KIT/playkit-note/index.wxml:31-33`) | — |
| mixer | track `.yes` (green inset) + ✓ + `对，X被静音了` (`games.js:165`) | track `.no` (35 %) + ✗ + `X一直在响` | own, both (`KIT/playkit-mixer/index.wxml:34-37`) | — (#218) |
| objectCard | wash, then ✓ + `藏品卡已收进背包` (`games.js:228`) | — | no stage; nothing from the fixture (`KIT/playkit-objectcard/index.wxml:81-83`) | fixture; #212 |
| bingo | ✓ + `连成一线！奖励已放进背包` (`games.js:168`) | — | own (`KIT/playkit-bingo/index.wxml:24-26`); fixture shows start | fixture |
| album | 600 ms after the last photo: ✓ + `看完了` (`games.js:170`) | — | own (`KIT/playkit-album/index.wxml:42-44`); fixture shows start | fixture |
| musiccorner / slowtask / silentorder | quiet `api.ok` + 继续 (`moregames.js:388`, `:405`) | — | no row; fixture shows start | fixture; no right / wrong |
| dailySign / diyname | quiet `api.ok` (`moregames.js:311`, `:357`) | — | own end state (stub torn; `这件作品有名字了`) | — |

### 挑战 / 决定 / 营销

| Kind | Prototype correct | Prototype wrong | Mini-program now | Difference |
|---|---|---|---|---|
| steps | ✓ + `走够了` + 继续 (`games.js:172`) | — | own (`KIT/playkit-steps/index.wxml:36-37`) | — |
| react | ✓ + `最快 N 毫秒` (`games.js:175`) | ✗ + `太早了`, re-arms | own for its own taps (`KIT/playkit-reaction/index.js:129-131`, `:195`); nothing from a receipt | fallback (PR 2), mark only (the number is measured on the device) |
| shake | ✓ + `撞够了 N 次` (`games.js:181`) | none | own (`KIT/playkit-ballshake/index.js:374-376`); nothing from a receipt | correct: fallback with `撞够了 N 次` |
| quiet | ✓ + `够安静` (`games.js:186`) | none in the prototype | own (`KIT/playkit-quiethold/index.wxml:55-57`); nothing from a receipt | fallback, both |
| compass | ✓ + `对准了，就是这个方向` (`games.js:193`) | none | own correct (`KIT/playkit-compass/index.wxml:61-63`) | harness `wrong` has no prototype counterpart |
| shout | ✓ + `够响！` (`games.js:199`) | none | own (`KIT/playkit-shout/index.wxml:57-59`); nothing from a receipt | correct: fallback |
| countdown | ✓ + `在油烧完前找到了` (`games.js:203`) | ✗ + `油烧完了，再来一次` | own (`KIT/playkit-countdown/index.wxml:25-26`); fixture shows start | fixture |
| stopwatch | ✓ + `差 N 秒` (`games.js:206`) | ✗ + `差了 N 秒`, button 再来一次 | own for its own stop (`KIT/playkit-stopwatch/index.js:165-172`); nothing from a receipt | fallback, mark only |
| photoCheck | wash, ✓ + `通过审核，照片收进证据卡` + 继续 | none | own correct; wrong needs `photoFailSeq` (`KIT/playkit-photocheck/index.wxml:43-45`) | wrong: fixture |
| check / d20 | success: ✓ + `检定成功，过线 N 点`; fail: quiet `失败了，但故事继续`, both `api.ok` (`dice3d.js:335-336`) | — | own line `达成值 … 过线 N 点` before settling; ✓ row after settling (`KIT/playkit-journey-check/index.wxml:71`, `:86`) | harness shot is the pre-settle state |
| typeIn | ✓ + `一字不差` (`games.js:237`) | timeout only: ✗ + `超时了` | own, both (`KIT/playkit-typein/index.wxml:62-63`, `index.js:133-134`); a wrong receipt without timeout shows the server line with a red wave | — |
| coin / dice / scan | ✓ + result sentence + 继续 (`dice3d.js:376`, `:394`, `games.js:243`) | — | own (`KIT/playkit-coinflip/index.wxml:34-36`, `KIT/playkit-diceroll/index.wxml:83-84`, `KIT/playkit-scan/index.wxml:45-51`) | — |

## Replay result after PR 2 (offline, harness fixtures)

Visible verdict in both phases: qaPick, qaText, music, hangman, sort, match, classify, barter, accusation, compare,
estimate, pricePair (wrong via fallback), mixer, react, quiet, stopwatch, qaShot, check, typeIn.
Correct only, and the prototype has no wrong state: hidden, shake, shout, compass, photoCheck.
Still the start state under the harness: blindTaste wrong, objectCard, and the kinds with no right / wrong whose "done"
fixture lacks the game's own field (branch, predict, random, bingo, album, musiccorner, slowtask, countdown, silentorder).

## Open

1. **继续.** The prototype's correct row always ends with a 继续 button and waits for it. Several kinds have none
   (qaPick, qaText, sort, match, classify, barter, and the fallback row). FLOW owns it.
2. **Harness fixtures** (`verdictPatch`, `scripts/_shot_states.js:277`): to show each game's own verdict it needs the
   field that game reads — `selectedKey` (blindTaste), `lastPickId` (pricePair), `tier` + `answer` (estimate),
   `wrongFeedback` (hangman), `photoFailSeq` (photoCheck), `settled: true` (check). compass, shake and shout belong in
   `NO_VERDICT` for the wrong phase. → **#254** (`proto/verdict-1210-4`): pricePair, estimate, blindTaste, check, predict
   fixed; compass / shake / shout in the new `NO_WRONG`. hangman / estimate wrong draw only on the game's own submit, so
   the #247 fallback covers them; photoCheck's `photoFailSeq` is an upload failure, not a wrong answer.
3. **Full-screen stages** still show `cy-play-verdict` after `stage.win()` / `stage.fail()` (walk, barter and qaText when opened full-screen; every terminal fail). The prototype's full-screen shell appends the same row instead (`games.js:86-93`).
   → **#255** (`proto/verdict-1210-5`, stacked on #247): `win()` appends ✓ row + 继续 (bubbles to `onStageTap`). `fail()` still shows the fail screen.
4. **Station-pass pop.** `kits.js:63-68` shows `pop({ emb: emblem('ok'), …, go: '下滑 · 继续上路' })` with a per-look
   emblem (star / seal / bloom / `ACCESS ✓`) and per-look title (`一颗星亮了` / `盖章 · 通过` / `花开了一朵` /
   `NODE ONLINE`); `kits.js:97-108` is the per-look answer object (meteor / stamp / raindrop / wire) with its wrong pop
   (`烧毁在大气层` / `退回 · 地址不对` / `它滑走了` / `SHORT CIRCUIT`). The mini-program has none of these strings. In
   the prototype they are reached only through the arrival layer (`kits.js:26` → `runKit`); story stops go through
   `games.js:287` → `playStop`, which uses the card verdict above. The lead should say whether the mini-program needs
   this pop, and whether it is VERDICT's or FLOW's.
5. barter's ✗ row does not fade (`KIT/playkit-barter/index.wxml:58`). → **#253** (`proto/verdict-1210-3`).
6. blindTaste's `gres` sits inside `wx:if stage === 2`. In real play a wrong answer only arrives after answering on that
   step, so this only affects a receipt arriving on re-entry / in the harness. Left as is.
