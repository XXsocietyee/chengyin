# AUDIT-FEEDBACK-1210 — right vs wrong feedback, every game kind

Lane FEEDBACK, 2026-12-10. Branch `feedback/proto-parity-1210` off `origin/master` `b7492893`.
Prototype: `origin/design/prototype-web` `prototype/web/mp.html` (the definitions that win in the bundle) + `src/world/*`.
Question: does the feedback for a successful action differ from a failed one exactly as in the prototype, and does each always play — first answer, repeat answers, after a reload, inline in the story flow, plus partial credit, timeouts, skip and give-up.

## How this was checked
- Prototype read function by function (timers, transitions, keyframes, easing, vibrate) and rendered headless at 390×844:
  - `feedback/stills/<look>-<n>.jpg`: 44 kinds × start / correct / wrong × 4 looks (contact sheets, scaled 0.4; harness `scripts/_proto_states.js MODE=games`).
  - `feedback/strips/<look>-<qaPick|sort>-<correct|wrong>.jpg`: slow motion ×8, one frame per 100 prototype-ms from the press (`feedback/proto-feedback-strips.js`).
- Mini-program side: code read + behaviour tests driving the real component definitions with fake timers / clock / `wx.vibrateShort`, contract tests on WXSS/JS values, and one Chromium check of the CSS fade bug (S11). **No WeChat DevTools frames were taken in this session**; every "fixed" below is proven by a test, and the look on screen still needs the lead's DevTools pass in the 4 looks.
- Tests: `tests/unit/feedback-1210-shared|a|b|c|d.test.js`. Full unit suite after `ci/prepare-mini-artifacts.js`: no failures attributable to this branch (see PR). Package: `pages/play` unchanged (1918.8 KB est), `pages/playkit` 982.5 → 992.3 KB.

Status words: MATCH / DIFF / MISSING (before this branch). "lead override" = an earlier lead decision kept on purpose.

## Shared verdict (every kind): `gameApi.ok / .bad`, `ditherWave`, `ditherCheck / ditherCross`, `.dring`, `.dchroma`, `.gres`

Prototype refs: `games.js:71-80` (gameApi), `:285-291` (inline won override), `dither.js:8-60`, `games.css:38-41, :325-331, :434-449, :910-916`, `gameskin.css:57-60, :151`, `walk.js:132` (chime → haptic only), `spring.js:9-17`.
MP refs: `KIT/` = `chengyinhub-xcx/pages/playkit/components/`, `U/` = `chengyinhub-xcx/pages/playkit/utils/`, `ST/` = `chengyinhub-xcx/pages/playkit/style/`.

| # | Aspect | Prototype (correct / wrong) | Mini-program before | Status | Fix / proof |
|---|---|---|---|---|---|
| S1 | Haptic | ok `vibrate([15,40,25])` then `chime(true)` → `vibrate(10)`; bad `vibrate(60)` then `vibrate(30)` (`games.js:74,77`, `walk.js:132`) | ok light + medium 55 ms later, bad heavy, deduped per polarity (`U/judge-haptic.js:23-42`) | MATCH (two distinct patterns; `wx.vibrateShort` has no ms) | — |
| S2 | Sound | none in mp.html (owner 12-05, `walk.js:129-132`) | none | MATCH | — |
| S3 | Dither wave | ok multicolour 1050 ms, band max(90, R/2); bad red 520 ms, band max(160, .95R) floods; ease 1-(1-t)^2.2; cell 5 px (`dither.js:8-29`) | same formulas (`U/dither-wave.js:8-87`), canvas on the stage (`KIT/play-stage/index.js:464-500`) | MATCH | `playkit-dither-wave.test.js`, `verdict-1210-9` |
| S4 | Wave origin | centre of the last pressed control (`spring.js:20-21` LAST_PRESS rect) | touch point of the last press (`KIT/play-stage/index.js:457-460`) | DIFF (accepted) | the touch point is inside the same control; WeChat events give no element rect across component boundaries |
| S5 | Wobble | ok spring x .985 / y 1.02 → 1, k 200 c 9; bad x 1.03 / y .985 vx −3, k 420 c 13 (`dither.js:19`) | sampled from the same spring (`U/dither-wave.js:91-113`) | MATCH | `playkit-dither-wave.test.js` |
| S6 | Colour fringes | `.dchroma` .6s: 150 ms full → 360 ms half → 600 ms none; `.dchroma-bad` .45s: 135 ms full → 450 ms none (`games.css:438-449`) | ok 150 → ok2 210 → class dropped, base `.45s` fade (≈810 ms); bad 135 → dropped, `.45s` (≈585 ms) (`KIT/play-stage/index.js:565-571`, `index.wxss:228-231`) | DIFF | each segment is its own class with its own duration: ok 150 / 210 / 240, bad 135 / 315 (`play-stage/index.js` `_chroma`, `index.wxss` `.st--chroma-*-end`). Test: `feedback-1210-shared` "色差" |
| S7 | Outline ring | `.dring` keyframes 0 → .95 at 30 % → 0, ease-out: ok 1.9 s (570 up / 1330 down), bad .7 s (210 / 490) (`games.css:435-447`) | on .25 s to opacity 1, off after 900 / 350 ms, fade 1 s / .35 s (`ST/gk-frame.wxss:55-59`, `play-stage/index.js:453`) | DIFF | peak .95; up .57 s / .21 s; off at 570 / 210 ms; down 1.33 s / .49 s. Test: "判定圈" |
| S8 | ✓ / ✗ mark reveal | ✓ starts 180 ms, 520 ms, lit when 1.25t > .9·bayer + .25·row → 25/50/75/100 % at 326/419/513/647 ms; ✗ 60 ms + 240 ms, 1.2t > bayer → 104/154/204/254 ms (`dither.js:31-60`) | ✓ steps at 180/310/440/570 ms (first step already 25 % at 180); ✗ 60/120/180/240 (`KIT/gk-mark/index.js:9-11, :49-50`) | DIFF | step times = the prototype's coverage times (`gk-mark/index.js` `STEPS_OK / STEPS_NO`), slow-motion hook applied. Tests: "记号 ✓ …", "记号:同一行再判一次" |
| S9 | Mark size / colours | 56 px big, 22 px in option, #34C759 / #FF3B30, white stroke s·.095 | 108 rpx / 42 rpx, same colours (`KIT/gk-mark/index.wxss`) | MATCH | — |
| S10 | Result row entrance | `.gres{animation:gkIn .4s both}`: opacity 0, translateY 12 px, blur 6 px → none, `ease` (`games.css:12, :38`) | `pk-in`: 200 ms, 18 px, no blur, `cubic-bezier(.2,.9,.3,1)` (`ST/play-surface.wxss:100-114`); stage fallback row had no entrance | DIFF | `.gres.pk-in, .gk-res.pk-in, .st__rcpt.pk-in`: .4 s ease, 23 rpx, blur 6 px via `--pk-in-y / --pk-in-f` in the existing `pk-in` keyframes (no new keyframes). Test: "结果行入场" |
| S11 | Wrong row fade | `.gres.fade{opacity:0;transition:opacity .45s}` at 2200 ms, removed 2700 ms (`games.js:78`, `games.css:39`) | **bug**: `pk-in` fills `both`, so its last frame (opacity 1) overrides `.gres--fade` on the same node; the ✗ row never faded, it vanished at 2.7 s. Same on hangman `hm__res`, reaction `rk__res`, stopwatch `sw__res` | DIFF (bug) | `animation-fill-mode: backwards` on every result node that also fades (Chromium check: before = opacity stays 1; after = 0.22 at +200 ms, 0 at +600 ms). Gate test scans every playkit WXML: "判错那行:任何同时挂 pk-in 与 gres--fade" |
| S12 | Row text | 500 14.5 px / 1.6, margin 2 8 6, max 300 px; quiet 15.5 / 1.7, wrong-quiet in mute; row margin-top 16 / quiet 18 (`games.css:38-41, :329-331`) | `ST/gk-kit.wxss:137-157` | MATCH | — |
| S13 | Correct row stays | until 继续; inline also green flash at 750 ms (`gkFlash` .9 s) and collapse (`games.js:285-291`) | flash MATCH (`U/gk-result.js:32-44`, `ST/gk-kit.wxss:269-270`); no collapse | MATCH / lead override | VERDICT 1210-6: the card does not collapse (lead decision) |
| S14 | Wrong row replaced on repeat | old `.gres.bad` removed before the new one (`games.js:77`) | `gk-result.bad` clears timers and replaces `gres` (`U/gk-result.js:83-91`) | MATCH | — |
| S15 | Repeat wrongs replay wave / ring / fringe / haptic | every `api.bad` call | stage dedupes only within 400 ms of the same polarity (one judgement arriving by two paths); haptic 300 ms | MATCH | Test: "判错连着来" |
| S16 | Kind badge | fills `--gk-hi` / icon `--gk-on` on correct, `.35s`; PAPER also `rotate(-4deg)` (`gameskin.css:57-60, :151`) | fill MATCH (`ST/gameskin.wxss:42-43`); no PAPER tilt | MISSING | `--gk-done-rot: -4deg` on `.gk-look--paper` (`ST/gk-looks.wxss`), `.gk-badge--done{transform:rotate(var(--gk-done-rot,0deg))}`. Test: "种类角标" |
| S17 | Reduced motion | no wave / fringe / spring; mark drawn crisp; ring .01 s | no wave / ring / fringe / haptic; mark step 4 at once | MATCH (MP also skips haptic: `utils/motion.js:222`) | — |
| S18 | Per-look option colours `--gk-yes / --gk-no` | `gameskin.css:11-37` × 4 looks × 5 palettes + xmas | `ST/gk-looks.wxss:17-37`, `pages/play/flow.wxss:68-…` | MATCH (value-for-value) | `audit-f02b-verdict-colours.test.js` |
| S19 | Repeat verdict rebuilds the row | `api.bad` removes the old `.gres` and appends a new one, so gkIn + ✗ resolve replay (`games.js:77`) | `gk-result.bad/ok` replaced the data in place: same node, no entrance, no fresh mark (`U/gk-result.js:72-91`) | DIFF | `gres: null` first when a row is there (bad) / when the old row was bad (ok). Test: "结果行:判错再判错" |

## Per kind

### FEEDBACK 1210 · group A (问答 + inline story quiz): right vs wrong, prototype vs mini-program

Prototype = `prototype/web/mp.html` (the winning definitions). P:n = mp.html line. Sources: `games.js` gameApi (P:7264-7273), `markIn` (P:7215),
`ditherWave` (P:8201), `ditherCheck/Cross` (P:8226/8241), collapse override (P:7484-7489), `chime` → vibrate-only (P:8393), hints.js qaPick wrapper
(P:8678-8685), music (P:8456), blindTaste (P:9377-9400), photoCheck/qaShot (P:7404-7425). CSS winners: `.opt.no`/`.opt.yes` (P:1698, P:1816-1817,
P:1823, `#ph .gk .opt.yes/.no` P:2766-2767 win), `.popback` .55s cubic-bezier(.3,1.6,.45,1) (P:1700-1701), `.gres` gkIn .4s (P:1411, P:1385), `.gres.fade`
.45s (P:1412), `.gres--quiet` (P:1702-1704), `.shake2` .4s with the v4.css keyframe (P:1445, P:1584 wins over P:1051), `.opts.cool`/`.coolnote` (P:2020-2021),
per-look `--gk-yes/--gk-no` (P:2707-2733).

MP = `chengyinhub-xcx/`, KIT = `pages/playkit/components/`. "before" line numbers are on master `HEAD` of this branch.
Lead decisions treated as MATCH: no sound (haptic only: ok = light + medium 55 ms, bad = heavy), inline card does not collapse (VERDICT 1210-6),
no 继续 in the inline qaPick/qaText row (FLOW). Shared machinery (wave / ring / chroma / gk-mark timing / gres entrance) is the lead's and is listed
only where a kind does not reach it.

Per-look colours: `--gk-yes` / `--gk-no` for all 4 looks × 5 palettes in `pages/playkit/style/gk-looks.wxss` were diffed programmatically against
P:2714-2733: identical (MATCH). `.qa__opt.is-right` = `--gk-yes` + rainbow conic hairline .75 (P:1817) MATCH (`KIT/playkit-qa/index.wxss:130-134`);
`.qa__opt.is-wrong` = `--gk-no`, full opacity (P:2767) MATCH (`:135`). Mark colours #34C759 / #FF3B30 come from gk-mark (shared).

| Kind | State | Prototype (file:line, what happens) | Mini-program before (file:line) | Status | Fix (file:line) / proposal | Proof (test name) |
|---|---|---|---|---|---|---|
| qaPick / music / inline story quiz | correct, first answer | P:7310 `r.classList.add('yes')`, `markIn` 22px ✓ (P:7215) + `.popback` .55s cubic-bezier(.3,1.6,.45,1) scale .95→1.025→1; others disabled, 确认 removed; `api.ok(o.fb,…,true)` → vibrate + multicolour ditherWave 1050ms + chroma .6s + rainbow ring; quiet row `o.fb` 15.5px/1.7 ink + 继续; 750ms gkFlash | row `is-right` + in-option gk-mark ✓ (`index.wxml:136-143`). **The popback and the story-flow ok haptic + wave were dead**: `observers` had two `optionList` keys (`index.js:233` and `:300`); the later (hasRight) replaced the earlier, so `_popRow` and `gkResult.judge(this,false)` never ran. In the story flow the page never calls `settle()`, so a correct inline pick got no haptic at all (wave only via the dispatcher's `stage.judged`) | DIFF (MISSING popback + haptic) | merged into one observer `KIT/playkit-qa/index.js:235-249`; first list after mount/station change is a baseline (`:366` `_markSig = null`) | `playkit-qa:observers 里只有一个 optionList…`, `playkit-qa:判对那一行 → 触感…+ 彩色波 + 从 .95 弹回…` |
| qaPick / music / inline | wrong, first answer | P:7310 `.no` (bg `--gk-no`, opacity 1, pointer-events none) + `markIn` ✗ + popback; 确认 disabled, pick reset; `api.bad(o.fb,true)` → vibrate(60) + red wave 520ms + dchromaBad .45s + red ring .7s; quiet row mute colour, fade at 2200 (.45s), removed 2700; hints wrapper: `.opts.cool` opacity .5 (.3s), `coolnote` #FF453A 13.5px/600 `先别急，N 秒后再选`, N = clamp(cool×wrong, 2, 30) | `is-wrong` + ✗ (`index.wxml:136`), heavy + red nudge via `attempts` observer (`index.js:286`), feedback fade 2200/2700 (`:244-249`), cooldown `qa__opts--cool` .5/.3s (`index.wxss:408`) + `先别急，{{n}} 秒后再选` (`index.wxml:189`); popback missing (same dead observer) | DIFF (popback) | same fix; wrong rows pop each time | `playkit-qa:判对那一行…;判错那一行只弹回…` |
| qaPick / music / inline | wrong repeated (2nd, 3rd) | each `api.bad` removes the old `.gres.bad` and appends a new one (gkIn replays), new `.no` row + ✗ + popback, previous `.no` stays, haptic + red wave every time, cooldown grows | new row `is-wrong`, previous kept (`index.js` `_syncProps` prevState), haptic/nudge each time (judge-haptic BAD_DEDUPE 300ms); **feedback block reused when the 2nd wrong lands inside 2.7 s → no re-entrance** | DIFF | `.qa__fb` wrapped in `<block wx:for="{{[passed ? 'ok' : attempts]}}" wx:key="*this">` so it is rebuilt per judgement (`KIT/playkit-qa/index.wxml:166-182`) | `playkit-qa:判定那一句按「第几次判 / 判对」换键重建…` |
| qaPick / music / inline | correct after wrong | `.yes` row + ✓ + popback; old `.no` rows stay; ok haptic + colour wave; quiet ok row with 继续 | `is-right`; wrong rows stay; observer now pops + hapts; sentence block rebuilt (key 'ok') | MATCH after fix | as above | as above |
| qaPick / music / inline | after reload / re-entry (already judged) | prototype rebuilds the stop's card as a result view; no replay of haptic/wave | before: no replay (because the observer was dead). After the merge a fresh list would have replayed → guarded: first list after `fresh` is baseline only | MATCH (guarded) | `KIT/playkit-qa/index.js:242` (`prev == null → return`), `:366` | `playkit-qa:重进一个早就判对的站…不弹、不震、不扫波…` |
| qaPick | timeout | no timer in prototype qaPick | stage `limitSeconds` → burn 1.5s → fail screen (play-stage) | n/a (no prototype counterpart) | — | — |
| qaPick (story) | skip / give-up | hints.js `跳过这一站` → `st._skipped`, `api.done('已跳过')`: no vibrate, no wave, no row (P:8669) | page-level skip (not in these components) | not in scope (FLOW/page) | — | — |
| music | correct | music wrapper `p.stop()` on ok (P:8456) | `'passed, show'` observer stops audio (`KIT/playkit-qa/index.js:259-260`) | MATCH | — | (existing) |
| multi-pick | wrong / partial credit | no multi-pick kind in the prototype | all ticked rows → `is-wrong` (server returns only overall verdict; total-control rule "判错不逐行标红" test), sentence `还不对，可以再选一次。`, button 重新选择 | n/a | — | — |
| qaText | correct | `inp.disabled`, 提交 removed, `api.ok('答对了：'+v)` → ✓ 56px + sentence + 继续, ok haptic + wave | big gk-mark ✓ + `答对了：{{okAnswer}}` (`index.wxml:170-173`), input disabled, haptic/wave via `settle` (full) or dispatcher `judged` (inline wave) | MATCH (继续 = FLOW) | — | — |
| qaText | wrong (first / repeat) | `api.bad('不对。提示：'+hint)` → ✗ 56px + sentence, input not styled red, old row replaced, fade 2200/2700 | ✗ (`seq=attempts`, replays) + server sentence or `还不对，再看看题面`; input not red (`index.wxss:215`); block was reused on a repeat inside 2.7s | DIFF (repeat entrance) → fixed with the keyed block | `KIT/playkit-qa/index.wxml:166-182` | `playkit-qa:判定那一句按…换键重建…` |
| qaText | fade / fill-mode | `.gres.fade` opacity .45s | `.qa__fb-enter { animation: qa-fb .4s ease }` has no fill-both, so `.qa__fb--fade` is not overridden | MATCH (checked, locked) | — | same test (asserts no `both/forwards`) |
| hangman | correct | last right key → `api.ok('补全了：'+word)` → ✓ 56 + sentence + 继续, ok haptic + wave | ✓ + `补全了：{{doneWord}}` (`KIT/playkit-hangman/index.wxml:70-73`), `gkResult.judge(false)` on live solve only (`index.js:134-142`) | MATCH | — | (verdict-1210-6) |
| hangman | wrong, first | wrong key gets `.shake2` (.4s, -7/6/-4/2px, P:1445/P:1584) + `api.bad('第 N 格不是「X」')` → ✗ 56 + sentence, fade 2200/2700 | ✗ + server sentence; heavy + red nudge (`index.js:353`). **No shake at all** (`.hm__board.is-no` had no CSS). **Row is `.pk-in` (animation … both) + `.hm__res--fade` on the same node → fade never shows, row just vanishes at 2.7s** | DIFF + MISSING | shake: per-step classes `.hm__board--sh1…5` on the player-entered cells, 5 × 80ms ease (= keyframe segments), values -13/12/-8/4rpx (`KIT/playkit-hangman/index.wxss:155-162`, `index.js:111-131`, `index.wxml:18`); no @keyframes (l-kits gate). Fade: `.hm__res.pk-in { animation-fill-mode: backwards; .4s ease; 23rpx; blur 6px }` (`index.wxss:154`) | `逐字猜词:判错那一块自己活满 2.7s…五段抖…`, `逐字猜词 WXSS:…backwards…shake2 逐值…不加关键帧` |
| hangman | wrong, player keeps editing | prototype row lives its full 2.7s regardless of further key presses | row was bound to `verdict === 'no'`; every edit sets `verdict: ''` (`index.js:261,281,301,324`) → row vanished instantly | DIFF | row bound to its own `errOn` (+ `errSeq` key) (`index.wxml:64-69`, `index.js:111-131`) | same test ("改字不再立刻收") |
| hangman | wrong repeated | each wrong key: new shake + new row (old removed) | keyboard mode can resubmit the same text → verdict 'no'→'no' did not re-create the row or replay | DIFF | `errSeq` increments per judgement → `<block wx:for="{{[errSeq]}}">` rebuilds row, ✗ replays; shake resets to 0 then replays | same test |
| hangman | hide / re-entry | — | `show=false` now also clears `errOn` / shake timers (`index.js` show branch) | MATCH | — | `逐字猜词:收起(show=false)…` |
| branch | end (就这样) | `api.done(...)`: no vibrate, no wave, no ✓ (P:7323-7325 via games.js:130) | `stage.win(body, { neutral: true })` → `judgeHaptic.ok` fired at the end and again on every re-entry to the ended step (`KIT/playkit-branch/index.js:54`) | DIFF | `{ neutral: true, noHaptic: true }` (`KIT/playkit-branch/index.js:55`) | `分支剧情:走到结局是原型 api.done —— 不震…` |
| branch | choose a step | no verdict | no verdict | MATCH | — | — |
| blindTaste | correct | `rows[i].is-right` (tail dot `--acc`), list `.is-lock` (others .4), foot removed, `api.ok(okText,…,true)` → quiet row + 继续, haptic + wave | `is-right` / `is-lock` (`index.wxss:117-119`), `judge(false)` + `gres.ok` quiet + 继续 (`index.js:47`) | MATCH | — | `盲品:判错 → 重震 …;判对 → 触感 + 彩色波 …` |
| blindTaste | wrong, first | chosen row stays `is-on`, `api.bad(badText||'不是这一种', true)` quiet mute row fade 2200/2700, haptic + red wave, cooldown `线索核对冷却中，N 秒后可再次作答` + bar, button `Ns 后可重试` | same (`index.js:59-62`, `index.wxml:37-40`, `btns.wxml:6`); row had no `.pk-in` → no gkIn entrance | DIFF (entrance) | row gets `pk-in` (lead's `.gres.pk-in` = gkIn + backwards) (`KIT/playkit-blindtaste/index.wxml:45`) | `盲品:结果行带 .pk-in…` |
| blindTaste | wrong repeated | old row removed, new appended (gkIn replays) | `gres` object replaced in place, node reused | DIFF | keyed `<block wx:for="{{[selectedKey ? 'ok' : attempts]}}">` (`index.wxml:44-50`) | same test |
| blindTaste | reload with answer | result view, nothing replays | `selectedKey && answering` gate → no replay | MATCH | — | `盲品:…重进已判对不重放` |
| blindTaste | reduced-motion hook | — | `{{reducedMotion ? 'pk--reduced bt--reduced' : ''}}` did not satisfy the pk-in gate once the row used pk-in | (gate) | split into `'pk--reduced'` + `'bt--reduced'` (`index.wxml:7`) | `playkit-entrance-motion-contract` test 3 |
| qaShot (photoCheck screen) | correct | liquid wash 2.3s, ring, then `api.ok('通过审核，照片收进证据卡')` ✓ + 继续, ok haptic + wave | wash (full screen), `judgeHaptic.ok` + `stage.ring(false)` after RESULT_MS (`KIT/playkit-photocheck/index.js:161-174`), `通过审核，照片收进证据卡` + ✓ + 继续 | MATCH | — | `拍照打卡:…判过 → 轻 + 中震 + 彩色波…` |
| qaShot | wrong (server says not yet) | prototype has none (always passes) | red line `还差一点，再拍一张` + server reason only: no haptic, no wave (dispatcher counts `kit.attempts`, photocheck kits use `tries`) | DIFF (extension: right and wrong indistinguishable by feel) | heavy haptic + `stage.nudge()` when `tries` rises while on screen, not on mount/re-entry, not for degraded (`KIT/playkit-photocheck/index.js:225-233`) | `拍照打卡:服务端判「还差一点」的那一下 → 重震 + 红闪…` |
| qaShot | upload failure | — | `上传失败，请重拍` (not a verdict) | n/a | — | — |

## Open / proposals for shared files (not edited)

1. (resolved) `playkit-entrance-motion-contract` negative control failed mid-run while play-stage was being edited by the lead; on the final run it passes (8/8).
2. `pages/playkit/utils/verdict-receipt.js` `snap()` counts `kit.attempts` / `failureSeq` only, so photocheck kits (`tries`) never get the
   dispatcher's `stage.judged(false)`. Proposal: `att: Number(kit.attempts != null ? kit.attempts : kit.tries) || 0`. (Covered locally by the
   photocheck fix above, so optional.)
3. `gk-kit.wxss .gres--quiet .gres__t { font-size: var(--cy-type-body) }` vs prototype 15.5px/1.7 (P:1703); qa uses `--cy-type-card-title` for the
   same row (`KIT/playkit-qa/index.wxss:404`). Lead to confirm which token is 15.5px.

### FEEDBACK 1210 · group B (推理 + 指认): sort, match, classify, barter, accusation, compare

Prototype references are line numbers in `prototype/web/mp.html`, the bundle where later definitions win:
- `gameApi` is at :7264-7272. The win override at :7485 (gk-won) is not used because of lead decision 1210-6. The stats override at :8538 (−1 HP on bad) is out of scope.
- `chime` is overridden at :8393 to vibrate only (no sound).
- The kinds: sort :7326, match :7329, classify :7335, barter :7339, `badQuiet` :9250, accusation :9316-9366, compare :9555-9570.
- CSS: `.gres` :1411-1414, `gkIn` :1385 (12px rise, 6px blur, .4s ease, both), `dropIn` :1465, `.mg-ac*` :2478-2516, `.mg-fb` / `.mg-cd` :2466-2470, `.mg-cp*` :2632-2642.

MP paths are relative to `chengyinhub-xcx/pages/playkit/components/`. `GKR` = `pages/playkit/utils/gk-result.js` (shared). Test file: `tests/unit/feedback-1210-b.test.js` (`T#` = the test title, quoted in short).

Shared behaviour applies to every kind. On ok it is haptic light→medium 55 ms, the colour dither wave plus the rainbow ring 900 ms, the content wobble and the chroma. On bad it is a heavy haptic, the red wave 520 ms, the red ring 350 ms, a flash and one sideways shake. It is reached through `GKR.judge` → `stage.ring`/`stage.nudge`, and the lead owns it. Rows below only say whether each kind calls it at the right moment, and how many times.

The **sound** column is MATCH everywhere: the owner decision is no sound, and the prototype's `chime` at :8393 only vibrates. The **look** columns (colours of ✓/✗, ink, mute) come from shared tokens (`--gk-ink`/`--gk-mute`, gk-mark colours). No DevTools frames were taken, so nothing is claimed per look.

| Kind | State | Prototype (file:line, what happens) | Mini-program before (file:line) | Status | Fix (file:line) / proposal | Proof |
|---|---|---|---|---|---|---|
| sort | correct (first) | api.ok('顺序全对'): [15,40,25], colour wave, ✓ 56px + sentence, gkIn .4s, row stays (:7328, :7267) | judge(false) + ✓ big + '顺序全对' (playkit-sort/index.js:100-110, index.wxml:30-33) | MATCH (no 继续 = FLOW) | — | T "同值回流 / 重进…判对后回流也不再震" |
| sort | wrong (first) | api.bad: vibrate 60, red wave, ✗ (60+240ms), sentence; fade 2.2s, removed 2.7s (:7269-7270) | judge(true) + ✗ + fadeBad | MATCH | — | T "每一次新的判错都重播" |
| sort | wrong repeated | old .gres.bad removed and a new one appended: gkIn entrance, ✗ and the 2.7s timer all replay | entrance did not replay (node reused, verdict stayed 'no'); ✗ replayed only through seq=attempts | DIFF | `fbSeq` +1 on every new verdict; the result block is keyed `wx:for="{{[fbSeq]}}" wx:key="*this"` and rebuilt (index.wxml:30, :46; index.js:116) | T "每一次新的判错都重播" (fbSeq 1→2, haptic ×2, nudge ×2) |
| sort | wrong → player moves a row | `paint()` only redraws the list; the bad row keeps its 2.2/2.7s timers | `onMove` set verdict '' → row vanished on the first move | DIFF | `onMove` only sets rows (index.js onMove) | T "挪一行不提前撤掉判错那一行" |
| sort | echo (same attempts re-sent) / reload with attempts>0 | n/a (a reopen is a fresh game, no feedback) | observer re-ran judge(true): heavy haptic + red wave + ✗ on every echo / reopen (old index.js:87-104) | DIFF | `_seenAttempts` baseline set at open (index.js:82); feedback only when attempts rises, or on the first sighting after this instance's own submit (index.js:92-121) | T "同值回流 / 重进旧视图不重播判错" |
| sort | entrance values | gkIn: 12px rise, blur 6px, .4s **ease** | pk-in: 36rpx, no blur, cubic-bezier(.2,.9,.3,1) | DIFF | `.so__res-b` sets --pk-in-y 23rpx, --pk-in-f blur(6px), ease (index.wxss:71); the fade stays on the outer node | T "结果块按 fbSeq 换键重建…入场 = 原型 gkIn" |
| sort | partial credit | '第 N 条的位置不对' | server gives only an overall verdict: '还没排对，挪一挪再交' | lead decision (VERDICT) | — | — |
| sort | tries used up | n/a in the prototype | '次数用完了，这次不扣生命', no fade; on reload shown statically without haptic | MATCH (MP-only state) | index.js:108-111 | — |
| match | correct / wrong first | api.ok('全部连对') / api.bad('N 条连错了') (:7334) | judge + ✓/✗ (playkit-match/index.js, index.wxml:43-56) | MATCH | — | — |
| match | incomplete ('还有没连上的') | api.bad: vibrate 60 + red wave + ✗ row, on every tap (:7334) | verdict 'inc' + fade only: **no haptic, no wave**; a repeat tap did not replay ✗ | DIFF | `GKR.judge(this,true)` + fbSeq +1 (index.js onSubmit ~:262) | T "没连满点「确认连线」" |
| match | wrong repeated / re-pair after wrong | new row per bad; `draw()` does not touch the row | `_paintPairs` set verdict '' on every link change | DIFF | `_paintPairs` no longer clears verdict; the show observer resets it on a new config; keyed rebuild via fbSeq | T "改线不提前撤掉判错那一行" |
| match | echo / reload | n/a | L02-173 guarded echoes, but the first sighting on reload still buzzed | DIFF | baseline at open (index.js:112) + `isNew` | T "改线…回流同值不重播" and the existing audit-f02b L02-173 (passes) |
| match | entrance | gkIn | pk-in | DIFF | index.wxss:106 | T contract |
| classify | wrong | api.bad('N 条放错了'), deck reset `cur=0`, first card `.in` dropIn .45s (:7336) | reset deck, no dropIn on the reset card | DIFF | cardPre true → 30ms → false after the reset (index.js:119-122) | T "分类:判错整副收回…dropIn" |
| classify | placing cards after wrong | the bad row keeps its timers | onPickBin/onTakeBack set verdict '' → row gone on the next card | DIFF | removed (index.js onPickBin/onTakeBack) | same T |
| classify | echo after a submit | n/a | **every echo reset the deck the player was re-sorting**, plus haptic and wave (old index.js:85-97, `_submitted` never cleared) | DIFF (bug) | `isNew` guard | same T ("回流不收牌") |
| classify | correct | api.ok('全部分对') | MATCH | MATCH | — | — |
| classify | entrance | gkIn | pk-in | DIFF | index.wxss:80 | T contract |
| barter | correct | api.ok('换到了X'): ✓ row with gkIn (:7340) | ✓ row with no entrance animation | DIFF | `.bt .gres{animation:pk-in .4s ease backwards; 23rpx; blur 6px}` (index.wxss tail); backwards so `.gres--fade` on the same node still shows | T "以物换物:判定那一行入场 gkIn" |
| barter | wrong (server, MP-only) | prototype has none | gkResult.bad row, fades at 2.2s and goes at 2.7s (VERDICT 1210-3) | MATCH | — | verdict-1210-3 (passes) |
| barter | wrong repeated | — | row node reused, no re-entrance | DIFF | `<block wx:for="{{[attempts]}}" wx:key="*this">` around the ✓/✗ rows (index.wxml:50-59) | T barter contract |
| barter | echo / reload | — | already guarded (`_seenAttempts`, silent on reload) | MATCH | — | — |
| accusation | wrong, still has tries | the confirm pop closes; vibrate(20); the err line is rebuilt: is-show removed, reflow, re-added (rises .3s); badQuiet = vibrate 60 + red wave, no ✗; the line stays (:9360-9361, :2478-2481) | first wrong rose; **repeat wrongs did not re-rise** (class bound straight to wrongAttempt) | DIFF | `errOn` false → 34ms → true on every fresh wrong (playkit-accusation/index.js:80-87, index.wxml `wrongAttempt && errOn`) | T "指错(还能再指):每一次那一行都重新升上来" |
| accusation | solved | end(true): block replaced; 112px ✓, glow 1.3s, 结案 (delay .5s), lines (.8s); **api.ok at +1100ms** = [15,40,25] + colour wave, quiet 继续 (:9363-9366) | judge(false) at once when the outcome arrived (0ms) | DIFF (timing) | haptic + wave deferred 1100ms (0 with reduced motion) (index.js:101-107, `OK_AFTER_MS`) | T "指认结案…1100ms 后" |
| accusation | failed (no tries left) | end(false): ✗ 112px, '指认失败', lines, 继续 after 1.3s; **only vibrate(60), no wave** (:9366) | judge(true) = heavy + red wave + flash + red ring | DIFF | `gkResult.hapticBad` only (index.js:107) | T "指认失败:只重震一下" |
| accusation | 112px mark, colours, 30px/900 ink title, 15px mute lines, rise .6s cubic-bezier(.16,1,.3,1) with delays .5/.8/1.3s, glow radial (the prototype's own gradient) | — | index.wxss:79-87, :157-167 | MATCH (static read) | — | — |
| accusation | confirm pop 确认指认/再想想 | vibrate(20) on confirm | haptic medium | MATCH | button heights → #308 (not duplicated) | — |
| accusation | reload | n/a | wrongAttempt line shown statically; ending shown without haptic | MATCH | — | — |
| accusation | inline in the story flow (pages/play → cy-playkit → playkit-accusation inline) | — | same component, so the fixes above apply; the story continues after verdict-hold 2700ms, which is after the 1100ms haptic | MATCH | — | — |
| accusation | 继续 after solving, inline | quiet gres row with 继续 after 1.1s | none inline (the story flow continues) | DIFF, FLOW-owned | — | — |
| compare | correct | api.ok('', …, true) = **[15,40,25]** + colour wave, '全标对了' green bar, rows green, list locked (:9566) | `stage.ring(false)` only: **no haptic** | DIFF | `GKR.judge(this, !passed)` (playkit-compare/index.js observer) | T "时间轴对照:标对 = [15,40,25]" |
| compare | wrong / repeat wrong | badQuiet: vibrate 60 + red wave each time; red bar '还没标对，再对照一遍' stays until a toggle (:9567) | judge(true) on every observer fire, **echoes included** | DIFF | `isNew` guard + baseline at open (index.js:61) | same T |
| compare | tries used up | '次数用完了，这次不扣生命', foot → 继续 | same | MATCH | — | — |
| all six | timeout | none of these kinds has a time limit in the prototype | — | n/a | — | — |
| all six | skip / give-up | only the compare / accusation 继续 after a final failure | same | MATCH | — | — |

## Not fixed (shared or other owners)
1. **继续 on the correct row** (sort, match, classify, barter, and accusation inline): FLOW (VERDICT Open 1).
2. **match 'inc' tapped repeatedly within 400ms** gets haptic and wave only once. This comes from the dedupe windows in GKR.wave (400ms) and judge-haptic (300ms), which are shared. The prototype buzzes on every tap. Proposal: none (it is anti-spam by design).
3. **Prototype stats override** (−1 HP on every bad, :8538) is not in my lane.

### FEEDBACK 1210 · group C (互动) — right vs wrong feedback inventory

Prototype = `prototype/web/mp.html` (winning definitions): `gameApi` mp.html:7264 (+ won-collapse wrapper :7485, stats wrapper :8538), `chime` overridden to vibrate-only at :8393, `ditherWave` :8201, KIT.* :7342-7362, moregames KIT.* :8459 / :9497-9627. CSS: mp.html :1411-1414 (.gres), :1478-1518 (kinds), :1702-1704 (.gres--quiet), :1805-1822 (dwave / dring / dchroma), :2283-2289 (gk-won / gkFlash), :2661-2681 (moregames).
MP = `chengyinhub-xcx/pages/playkit/components/` (KIT/). Shared machinery (gk-result.js, judge-haptic.js, play-stage wave/ring/nudge/receipt) is the lead's; lead decisions applied: haptic ok = light + medium 55 ms later, bad = heavy, no sound; inline cards do not collapse, only the green flash (VERDICT 1210-6).

Shared verdict behaviour every row below inherits unless stated: **ok** = haptic ok, rainbow dither wave from the press 1050 ms + chroma 620 ms + rainbow ring 1.9 s (stage), ✓ 56 px pixel-resolve (180 + 520 ms), sentence, 继续, stays until 继续; inline: green flash at 750 ms. **bad** = heavy haptic, red wave 520 ms + red ring .7 s + one sideways wobble, ✗ (60 + 240 ms), sentence, fade at 2.2 s, gone at 2.7 s, old row replaced by a new one. In MP: `gkResult.ok/bad` → `judgeHaptic` + `stage.ring(false)` / `stage.nudge()`; row `.gres.pk-in` (entrance + fade fixed centrally by lead), mark `cy-gk-mark`.

| Kind | State | Prototype (file:line, what happens) | Mini-program before (file:line) | Status | Fix (file:line) / proposal | Proof (test name) |
|---|---|---|---|---|---|---|
| estimate | correct / final (first) | mp.html:7342 `api.ok(tier sentence + '答案是 N 单位')` — every guess is ok; ✓ + 继续; slider disabled | KIT/playkit-estimate/index.js:184 `gkResult.ok(okLine)` + stageWave on fresh receipt; ✓ + sentence + reveal + 继续 | MATCH | — | feedback-1210-c「猜数字…错后猜中同样换新行」 |
| estimate | partial credit (tiers) | 4 tiers: 几乎猜中！/ 很接近。/ 有点远。/ 差得有点多。 all ✓ | server has 3 tiers HIT/CLOSE/MISS → 几乎猜中！/ 很接近。/ 差得有点多。, all ✓ when finished (index.js:107) | MATCH (server has no 4th tier; '有点远。' unreachable) | — | play-estimate-result.test.js (existing) |
| estimate | wrong (first) | none — prototype has no wrong (one guess) | owner rule 2026-11-24: retry allowed; non-HIT before finish → `gkResult.bad('差一点' / '差得有点远')` heavy + red wave + ✗, fades 2.2/2.7 s | DIFF (owner-approved product rule, kept) | — | feedback-1210-c「猜数字…」 |
| estimate | wrong repeated | (n/a) generic: old .gres.bad removed, new row + ✗ replays | `gkResult.bad` replaced `gres` in place: row node kept → no entrance, ✗ (no `seq`) did not replay | DIFF | index.js:165 `if (fresh && this.data.gres) this.setData({ gres: null })` before ok/bad | feedback-1210-c「猜数字：连着猜错两次…」 |
| estimate | correct after wrong | new ✓ row appended | ✓ swapped into the same node (mark replays via ok change, row entrance did not) | DIFF | same line | same test |
| estimate | reload / re-entry | — | silent ✓ row (no haptic / wave), slider parked on guess | MATCH | — | same test (`again`) |
| estimate | timeout | — | stage `limitSeconds` → stage fail screen (shared) | n/a (lead) | — | — |
| pricePair | correct | mp.html:7344 `.pp__i.yes` (box-shadow 0 0 0 3px **#34C759**, scale 1.02, .25 s) + ok('就是这里') | KIT/playkit-pricepair/index.wxss:16 green = `--cy-color-status-success` (#22C55E light / green-700 dark) | DIFF | index.wxss:16 → `var(--gk-mark-ok)` (#34C759, gk-kit .gk) | feedback-1210-c「猜图 / 调音台 / 找东西：对的绿圈…」, audit-f02b-verdict-colours (updated to accept --gk-mark-ok) |
| pricePair | wrong (first) | `.pp__i.no` opacity .3 scale .96 + bad('不是这一张') | own: state 'no' + gkResult.bad + stageWave (index.js:79) | MATCH | — | feedback-1210-c「猜图：点错两张…」 |
| pricePair | wrong repeated | old ✗ row removed, new one; earlier wrong pictures stay .no | row reused, ✗ not replayed; .no kept (local `_wrong`) | DIFF | index.js:87 null `gres` before the fresh verdict | same test |
| pricePair | tap the same wrong picture again | prototype re-runs bad() | blocked (`poster.state === 'no'` return) — would cost a server try | DIFF (kept: server counts tries) | — | — |
| pricePair | correct after wrong | new ✓ row | same node | DIFF | same fix | same test |
| pricePair | reload | — | silent ✓ / .no from lastPickId | MATCH | — | verdict-1210-2 (existing) |
| hidden | correct | mp.html:7345 ring `.ok` (3px #34C759 + 999px dim .45, .6 s) + ok('找到了') | KIT/playkit-hidden/index.wxss:42 green = status-success | DIFF | index.wxss:42 → `var(--gk-mark-ok)` | feedback-1210-c colour test |
| hidden | miss 1, 2 | ring 56px ringIn .5 s, removed at 700 ms; no haptic, no wave, no row | `_dropPending` 700 ms, no haptic (verdict-receipt `judged` not fired: hidden kit has no attempts) | MATCH | — | feedback-1210-c「找东西：前两次没点中…」 |
| hidden | miss 3 | `api.bad('提示：…')` → heavy + red wave + ✗ + sentence, 2.2/2.7 s | only when the author wrote a hint; otherwise nothing at all | MISSING (no-hint case) | index.js:124 always `gkResult.bad(this, hint ? '提示：'+hint : '')` (✗ + haptic + wave, no invented sentence) | feedback-1210-c same test; games-b-1209-3 updated |
| hidden | reload with all found | — | `_begun` branch reset `gres: null` → start state, no ✓ | DIFF (vs estimate/pricePair/mixer reload) | index.js:97 `_win()` (silent) when `served >= total` | feedback-1210-c「找东西：重进时已经全找到…」 |
| predict | commit | mp.html:7349 `api.ok('已记下你的预测 · due')` | own row when `committed` + stageWave (index.js:153) | MATCH | — | games-b-1209-3 (existing) |
| predict | skip (closed round) | — | 「不选，继续」→ skip event, no verdict (= api.done) | MATCH | — | — |
| predict | reveal lost / void | — | quiet bad row, no mark, no haptic (server reveal later) | n/a (no prototype state) | — | — |
| random | flip | mp.html:7350 flip `.8s cubic-bezier(.2,.8,.2,1)`, ok at 900 ms | FLIP_MS 900 then `gkResult.ok` + stageWave (index.js:118, :138) | MATCH | — | — |
| random | reload | — | drawn card → silent ✓ | MATCH | — | — |
| profile | wrong (empty field) | mp.html:7352 `api.bad('每一项都填一下')` every time | gres nulled then `gkResult.bad` + stageWave (index.js:155) | MATCH | — | existing |
| profile | correct | `api.ok('档案已建好…')` | fresh ok + wave; reload silent | MATCH | — | — |
| note | wrong / correct | mp.html:7354 bad('写一句再留下') / ok('留在了这里…') | gres nulled then bad (index.js:77); ok on `done` | MATCH | — | — |
| mixer | correct | mp.html:7356 `.mx__t.yes` inset 2px **#34C759** + ok('对，X被静音了') | index.wxss:46 status-success | DIFF | index.wxss:46 → `var(--gk-mark-ok)` | colour test |
| mixer | wrong / repeated | `.mx__t.no` opacity .35 + bad('X一直在响'), new row each time | bad + seq=attempts replays ✗ but row node kept (no entrance) | DIFF | index.js:144 null `gres` before verdict | feedback-1210-c「调音台：连错两轨…」 |
| mixer | correct after wrong / reload | new ✓ row / — | same node / silent ✓ | DIFF / MATCH | same fix | same test |
| objectCard | pass (card) | mp.html:7360 → photoCheck verify: liquidWash, aicard, `api.ok('藏品卡已收进背包')` → haptic + wave | ✓ row + AI card, **no success haptic** (only light on shutter, index.js:225); no stage → no wave | MISSING (haptic) | index.js:294 `_showInfo(fresh)` → `judgeHaptic.ok(this)`; :274 passedNoCard also | feedback-1210-c「拍物成卡…」 |
| objectCard | wave on pass | ditherWave over the card | no stage in this component | MISSING | proposal (lead): objectcard has no `cy-play-stage`; wave needs one — out of scope (camera layout must not change) | — |
| objectCard | rejected (retry) | none in prototype (always passes) | phase 'retry' 「还差一点，再拍一张」, no haptic | n/a | proposal: heavy haptic on retry if the lead wants "wrong always plays" here too | — |
| bingo | line | mp.html:7361 ok('连成一线！奖励已放进背包') | ok on crossing a line, silent on reload (index.js:73) | MATCH | — | — |
| bingo | line then full | settled → no 2nd row | text changes → ok again (haptic again, deduped < 1.2 s) | DIFF (minor, full reward is an online rule) | — | — |
| album | last photo | mp.html:7362 ok('看完了') 600 ms after reaching last | DONE_MS 600 (index.js:57) | MATCH | — | feedback-1210-c「相册…600ms」 |
| musiccorner | 继续 | mp.html:8459 `api.done` — no verdict | onGo → close, no haptic | MATCH | — | — |
| slowtask | reveal | mp.html:9626 scratch onReveal → `api.ok('', …, true)` → haptic, wave, quiet 继续; inline flash 750 ms | judgeHaptic.ok + 继续 (index.js:46); no flash, no wave (no stage) | MISSING (flash) | index.js:47-52 flash at 750 ms for 225 ms (inline, not reduced); wxml `sl-card--flash`; wxss `.sl-card` transitions | feedback-1210-c「跨日慢任务…」 |
| silentorder | give-up 认输 | mp.html:9606 vibrate(20), qr `.is-off` .35 (.3 s), over line + 继续 → `api.done` (no verdict) | medium haptic, `.so__qr.is-off` .35 .3 s, same line + 继续 (index.js:84) | MATCH | — | feedback-1210-c「沉默点单认输…」 |
| silentorder | witnessed (店员扫到) | mp.html:9609 `api.ok('店员猜中了，见证完成 · 表演了 MM:SS', …, true)` | component has no witnessed state (page closes on server event) | MISSING | proposal (dispatcher/lead): pass `witnessed` + elapsed into the kit so the card shows the quiet ok row + haptic before closing | — |
| dailySign | accept | mp.html:9497 accept: vibrate(20) then `api.ok(okText, …, true)` → ok haptic + wave + quiet 继续; inline flash | medium on tap; 继续 + 保存 on claimed; **no ok haptic, no flash** | MISSING | index.js `_accepted` flag → on `claimed` → `_won()` = judgeHaptic.ok + inline flash 750/225 ms; wxml `ds-card--flash`; wxss | feedback-1210-c「今日城市签…」 |
| diyname | named | mp.html:9575 `api.ok('这件作品有名字了：「X」', …, true)` → ok haptic + wave; inline 750 ms flash (collapse dropped by lead 1210-6) | medium haptic only; at 750 ms the card **collapsed** to 「作品命名 · X」(`won`) | DIFF | index.js named observer → judgeHaptic.ok + flash 750/225 ms, no collapse; body.wxml `won` blocks removed; wxss `.dn__won` / `.dn__res--won` deleted, `.dn--card.dn--flash` added | feedback-1210-c「作品命名…」 |
| all self-cards (slowtask / dailySign / diyname / silentorder / musiccorner) | wave | ditherWave on the card | no `cy-play-stage` → no wave / ring / chroma | MISSING | proposal (lead): a stage-less wave entry (e.g. `ditherWave.run` on a canvas in gk-selfcard) — needs a shared module | — |

Per look: the four looks (.gk-look--stardust / paper / survival / cyber) do not override `--gk-mark-ok`, `.pp__i.yes/.no`, `.mx__t.yes/.no`, `.hd__ring.ok` in the prototype (gameskin.css only retints tiles and `.bg__c.on`) — MP matches; asserted that gk-looks.wxss / gameskin.wxss never set `--gk-mark-ok`.

### FEEDBACK 1210 · group D: challenge / decide / marketing kinds, plus timeout, too-early and give-up

Prototype paths are relative to `prototype/web/src/world/`, and `G:` means `games.js`. MP paths are relative to `chengyinhub-xcx/pages/playkit/components/`, and `KIT-x/` means `playkit-x/`.

The shared prototype verdict, which is the winning definition in `mp.html`:
- **ok** (`G:74`): `vibrate([15,40,25])`. `chime(true)` is overridden at `mp.html:8393` to `vibrate(10)` (no sound). Then a multicolour `ditherWave` of 1050 ms, chroma for 620 ms, and a rainbow ring that stays 900 ms more. A `.gres.ok` row follows (✓ 56 px, resolving at 180 + 520 ms), then one sentence and 继续. The row uses `gkIn` (.4s, 12 px, blur 6 px).
- **bad** (`G:77`): `vibrate(60)`, a red wave of 520 ms with one sideways shake, and a red ring of 350 ms. The old `.gres.bad` row is removed and a new one is appended (✗ resolving at 60 + 240 ms). It fades at 2200 ms (.45 s) and is removed at 2700 ms.

Lead decisions that are not counted as diffs: no sound; ok haptic = light, then medium 55 ms later; bad haptic = heavy; the inline card does not collapse (VERDICT 1210-6); pass/fail colours stay status green/red (owner rule 2026-11-24, `tests/unit/audit-f02b-verdict-colours.test.js`).

Proof tests are in `tests/unit/feedback-1210-d.test.js` unless another file is named.

| Kind | State | Prototype (file:line, what happens) | Mini-program before (file:line) | Status | Fix (file:line) / proposal | Proof (test name) |
|---|---|---|---|---|---|---|
| all custom result rows (steps sp, react rk, shake bl, quiet qt, shout sh, countdown oc, stopwatch sw, typeIn ti) | entrance of the result row | `games.css:38` `.gres{animation:gkIn .4s both}` `:12` gkIn = opacity 0, translateY 12px, blur 6px → none | `KIT-*/index.wxml` `x__res pk-in`, which is the play-surface pk-in: 200 ms, 36 rpx, no blur | DIFF | `.x__res.pk-in{animation-duration:.4s;timing:ease;fill:backwards;--pk-in-y:23rpx;--pk-in-f:blur(6px)}` appended to each `KIT-*/index.wxss` (e.g. `KIT-stopwatch/index.wxss:140`). The lead's `@keyframes pk-in` now reads these vars (`style/play-surface.wxss:112`) | 自定的结果行:入场是原型 gkIn… |
| react, stopwatch | wrong-row fade (2.2 s) | `games.css:39` `.gres.fade{opacity:0;transition:opacity .45s}` | `KIT-reaction/index.wxml:17` and `KIT-stopwatch/index.wxml:21` put `pk-in` (fill `both`, last frame opacity 1) and `--fade` on the same node, so the fade never showed and the row vanished at 2.7 s | DIFF | fill-mode `backwards` (same rule as above). quiet / shout / typeIn already split outer fade and inner pk-in | 抢跑「太早了」/ 没停准「差了 X 秒」… |
| diceroll d20, journey-check | entrance of the `.gk-res` row | gkIn | both components define their own `.gk-res` and do not import gk-kit, so the lead's central `.gk-res.pk-in` fix does not reach them | DIFF | `KIT-diceroll/index.wxss:201`, `KIT-journey-check/index.wxss:239` | 自定的结果行… (second loop) |
| steps | success (first) | `G:172` ✓ + 走够了 + 继续, ok haptic, wave | `KIT-steps/index.js:52-69` haptic on the <100 → 100 edge, plus `stage.ring(false)`; wxml `:37-41` ✓ + 走够了 + 继续 | MATCH | entrance only (above) | — |
| steps | reload with goal already reached | the stop is done, so the game is not replayed | `KIT-steps/index.js:52` first data load does not buzz or wave; the row is shown | MATCH | — | — |
| steps | wrong / timeout | none | none | MATCH | — | — |
| react | too early (first) | `G:175` `api.bad('太早了'); arm()`: heavy, red wave, ✗ row, pad back to red 等它变色… | `KIT-reaction/index.js:126-133` heavy, gres.bad (silent), `stage.nudge`, `_arm()` | MATCH | — | 变色就点:连着抢跑… |
| react | too early, repeated | the old row is removed and a new one appended, so the ✗ resolves again and gkIn replays | the row node is kept, gk-mark has no `seq`, so the ✗ did not replay | DIFF | `KIT-reaction/index.js:71,130` `badN`++; `index.wxml:18` `seq="{{badN}}"` | 变色就点:连着抢跑… (badN 1→2, heavy ×2, nudge ×2) |
| react | too early, repeated: row re-entry (gkIn replay) | new node, so gkIn replays | node kept, so no re-entry | DIFF (open) | proposal: key the row so it rebuilds, e.g. `wx:for="{{gres ? [badN] : []}}" wx:key="*this"`. Not done because no simulator proof was possible here | — |
| react | success (all rounds) | `G:175` ✓ + 最快 N 毫秒 (+ 继续); the pad keeps the last ms | `KIT-reaction/index.js:193-197` gres.ok + `stage.win` + `ring(false)`; the pad keeps the ms | MATCH | — | — |
| react | goal not met (online rule) | no such state | stage fail screen (`:198`) | n/a (MP-only rule) | — | — |
| shake | success | `G:181` vibrate(10) per hit; ✓ 撞够了 N 次 | `KIT-ballshake/index.js:378-379` | MATCH | — | — |
| shake | team challenge success (fresh) | api.ok: haptic + wave | `KIT-ballshake/index.js:101` `stage.win('挑战已完成')` only: full-screen row, no wave | DIFF | `KIT-ballshake/index.js:97-106` adds `ring(false)` when the round was awaiting a result | 弹球团队挑战… |
| shake | team challenge already done on re-entry | not replayed | win() buzzed again on every re-entry | DIFF | `{noHaptic:true}`, no ring when not fresh | 弹球团队挑战… |
| shake | local timeout | none in the prototype | stage fail screen (`:380`) | n/a (MP-only) | — | — |
| quiet | success | `G:186` ✓ 够安静 | `KIT-quiethold/index.js:283-287` ok haptic + win + row + `ring(false)` | MATCH | — | 安静挑战… |
| quiet | too loud (fail) | none in the prototype | ✗ 太吵了，再来一次, heavy, `ring(true)` only: no nudge flash, unlike every other bad path (gk-result.bad → nudge) | DIFF (consistency) | `KIT-quiethold/index.js:90` uses `stage.nudge()` for bad | 安静挑战… |
| compass | success | `G:193` ✓ 对准了，就是这个方向 | `KIT-compass/index.js:131-140` gkResult.ok (fresh: haptic + wave), re-entry silent | MATCH | — | — |
| compass | skip 已经看到它了 | `G:196` `api.done`, no row and no haptic | server skip; `skipped` → no gres (`:133`) | MATCH | — | — |
| shout | success | `G:199` ✓ 够响！ | `KIT-shout/index.js:268-272` | MATCH | entrance only | — |
| countdown | found / oil out | `G:203` 找到了 → ✓ 在油烧完前找到了; timeout → **✗ 油烧完了，再来一次** (bad) | `KIT-countdown/index.js:75-91`: no 找到了 button; time-up = **✓ green** + doneText/时间到 + 继续 | DIFF (contract) | Not fixed. SUBMIT_COUNTDOWN only accepts "time reached" (server-timed). Making it red needs a backend contract change ("found it" submit, timeout = fail) and an owner call | — |
| stopwatch | miss (first) | `G:206` ✗ 差了 X 秒, heavy, red wave, button 再来一次 | `KIT-stopwatch/index.js:170-176` | MATCH | — | 精准停表… |
| stopwatch | 再来一次 (retry) | the row stays and fades on its own 2.2 / 2.7 s timers | `KIT-stopwatch/index.js:113` (old) reset gres on retry, so the row vanished at once | DIFF | `KIT-stopwatch/index.js:115` resets only an ok row. `tests/unit/playkit-stopwatch-miss-contract.test.js:114` updated | 精准停表… (fade at 2200, gone at 2700) |
| stopwatch | miss repeated | new ✗ resolves again | no `seq` | DIFF | `KIT-stopwatch/index.js:62,173`, `index.wxml:22` `seq="{{badN}}"` | 精准停表… (badN 2) |
| stopwatch | hit after a miss | ✓ 差 X 秒 | gres.ok + win + `ring(false)` | MATCH | — | 精准停表… |
| stopwatch | tries exhausted | no such state | stage fail screen | n/a (MP-only) | — | — |
| photoCheck / qaShot | pass | `G:225-228` liquidWash 2.3 s, ✓ + 通过审核… + 继续 | `KIT-photocheck/index.js:162-172` haptic + `ring(false)` when passed flips true; re-entry silent | MATCH | camera viewfinder untouched | — |
| photoCheck | rejected | none in the prototype | 还差一点 line, no mark; the shared `judged(false)` gives a red wave | n/a | — | — |
| check (journey-check) | success | `dice3d.js:333-335` beat 720 ms → api.ok ✓ 检定成功，过线 N 点 | `KIT-journey-check/index.js:180` haptic ok + ring + flash on settle; wxml `:87-89` ✓ row | MATCH | entrance only | — |
| check | fail | `dice3d.js:336` api.ok(…, inPlace): quiet row, no ✗, ok haptic + multicolour wave; luck left → vibrate(40) + 重掷 / 接受结果 | quiet row, no mark, ok haptic; heavy on luck-left (`:269`) | MATCH | — | — |
| check | fail text size | `.gres--quiet .gres__t` 15.5 px / 1.7 | 14.5 px (`--cy-type-body`) / 1.7 | DIFF (open) | The typography gate (`playkit-typography-token-contract`) rejects anything but `var(--cy-*)` and there is no 30 rpx token. Proposal: add `--cy-type-body-lg: calc(30rpx * var(--cy-type-scale))` to `style/tokens.wxss` | 行高 test only |
| check / d20 | verdict colours (pre-settle line, fill bar, DC tick) | `dice3d.css:20-21,54-55` ok = `--acc`, no = `--mute`, DC tick stays ink | status green / red, DC tick coloured | DIFF, kept (owner rule 2026-11-24, locked by `audit-f02b-verdict-colours.test.js`) | — | — |
| d20 (diceroll mode d20) | success | as check: beat 720 ms (rm 120) → ✓ + 检定成功，过线 N 点 + 继续; ok haptic + wave | `KIT-diceroll/index.wxml:41` (old) `d20__settle` green text at once, **no ✓, no haptic, no wave, no beat**; 继续 at once | MISSING | `KIT-diceroll/index.js:331-348` `_d20Finish` (beat, judgeHaptic.ok, `ring(false)`); `index.wxml:41-44` gk-res row with ✓; 继续 gated on `d20Done` (`:57`); dead `.d20__settle` CSS deleted | D20(掷骰子 d20 档)… |
| d20 (diceroll) | fail | quiet row 失败了，但故事继续, ok haptic + wave | mute text, no haptic, no wave | MISSING | same; quiet row, no ✗ | D20(掷骰子 d20 档)… (fail: light buzz + ring) |
| d20 (diceroll) | reload with a result already present | not replayed | — | MATCH after fix | `d20Done` is set silently when this instance did not throw | D20… (re-entry: no buzz, no ring) |
| typeIn | success | `G:237` ✓ 一字不差 | `KIT-typein/index.js:133-138` win + row + `ring(false)` | MATCH | entrance only | — |
| typeIn | timeout | `G:236` ✗ 超时了 (bad) | stage `failByTime` (burn 1.5 s, MP addition) → fail haptic → submit → row ✗ 超时了 + nudge (`:99-101`) + `ring(true)` | MATCH (plus burn, an MP extension) | — | — |
| typeIn | wrong (server) | no such state | nudge + hint line with the server sentence | n/a | — | — |
| coin | result | `dice3d.js:394` 520 ms (rm 120) after landing → ✓ 正面：… + 继续 | `KIT-coinflip/index.js:219-229` same beat, gkResult.ok + ring | MATCH | — | — |
| dice (d6) | result | `dice3d.js:376` 520 ms → ✓ 掷到 N：… | `KIT-diceroll/index.js:316-336` | MATCH | — | — |
| scan | reply | `G:243` 1500 ms sweep → ✓ reply + 继续 | `KIT-scan/index.js:142-151` fresh → haptic + ring; re-entry silent | MATCH | — | — |
| walk | claim | no prototype kit (walk.js is walk mode, not a game) | `KIT-walk/index.js:106-108` win only: full-screen row without a wave | DIFF (consistency with ok) | `KIT-walk/index.js:107-111` `ring(false)` on the first win | 走一走… |
| timewindow | — | not ported (`mp.html:9231`: a gate, not a game) | no verdict | n/a | — | — |
| all D kinds | per look (STARDUST / PAPER / SURVIVAL / CYBER) | the mark is fixed green / red; row text `--ink`; buttons per look | gk-mark fixed `#34C759` / `#FF3B30`; row text `var(--gk-ink…)` | MATCH (code read; no DevTools frames) | — | — |

## Not done

- No headless prototype frames or strips were rendered for group D; the lead already has `docs/handoff/proto-parity-1208/feedback/strips/`.
- Nothing was checked in DevTools, so every motion and timing item above is proved by contract or behaviour tests only.


## Lead P0s (12-10 master DevTools sweep, `MODE=games LOOK=PAPER`)

| # | Finding | Cause | Fix | Proof |
|---|---|---|---|---|
| L1 | 找东西 (hidden) in 纸本: black screen, no title / photo / hint (`paper-hidden-black-1210.png` on `origin/proto/brief-1208`) | A full-screen stage paints `background: var(--pk-stage-bg, var(--bg))`. `skin-none` defaults `--bg` to `#0d0d10`, and the 纸本 base only came from the tint over the baked world image (`.gk-look--paper .st__world-tint`). With no world image the paper ink (`#2B241C`) sat on near-black. The prototype's `.gfull` always has `background-color: var(--gk-card)` (`gameskin.css:46, :140`). | The stage marks full-screen + recognised look as `st--fulllook`: base = the look's screen colour (`--lk-bg`), 纸本 = `--gk-card` (`play-stage/index.js` `fullLook`, `index.wxss`) | `feedback-1210-lead` test 1; offline render (real component WXML/WXSS via miniprogram-simulate → Chromium) `feedback/hidden-paper-offline-after-1210.png`: stardust left, 纸本 right. **Not proven:** the DevTools frame also showed one white line at half height and no photo frame, which the offline render does not reproduce. Please re-capture `MODE=games LOOK=PAPER GAMES=hidden` with this branch |
| L2 | 检定 (D20) in 纸本: card taller than the screen, 按住摇骰 under the home indicator and bottom fade | The card has the same proportions as the prototype's (the prototype also runs into its fade, `feedback/stills/paper-4.jpg`). Aiming the inline kit puts the card's top under the HUD and never looks at its bottom | After every inline aim (`kit-aim.reaimWhenSettled`, used by qa / D20 / every inline kit), measure the block `#kitblk-<nodeId>`. If its last action (block bottom minus its safe-area padding) is below `viewport − 135rpx fade − 8px`, scroll that much more, but never push the block's top above the story view. A touch on the story cancels it | `feedback-1210-lead` tests 2–3. **Not proven in DevTools.** The other long inline cards (dailySign, barter, accusation, album) use the same aim, so they get the same lift; nothing here checks full-screen kits in the 4 looks for overflow |
| L3 | 听歌识曲 (music) in 纸本, 七封信 arrive: 确认 under the home indicator (`paper-music-confirm-under-indicator-1210.png`) | The quiz opened in place at arrival (its block was already in the story), so no aim ran and the L2 lift never ran | `kit-aim.liftSoon`: once per stop, checked at 700 / 1600 ms, same lift as L2 | `feedback-1210-lead` "就地开的内嵌玩法". Not checked in DevTools |
| L4 (P2) | 城市: musiccorner / silentorder / slowtask drew the kicker's square dot alone above the title (`cyber-empty-kicker-dot-1210.png`) | The parent passed an empty `eyebrow`, which overrode each component's default; the CYBER `--gk-k-mark` dot still drew | empty → the prototype's `KIT_LABEL` (治愈音乐角 / 沉默点单 / 跨日慢任务); blindTaste had the same latent bug → 盲品 | `feedback-1210-lead` "眉题空串", which also scans every playkit kicker for a bare variable |
| L5 | Lead DevTools re-check of `b983111`: L1–L4 and album verified. **Regression from L2/L3**: in 纸本 the 检定 card was lifted so far that its header went under the HUD row (`paper-check-card-under-hud-1210.png`) | The lift was capped only at the story view's top, not at the HUD | The lift may now move the block's own anchor (the line the aim already keeps clear of the HUD) up to the story top and no further, so card top ≥ HUD bottom. If the action is still inside the fade, the card's middle (D20 `.jc__fit`, quiz `.qa__opts`) gets `--kit-fit-max` / `--kit-fit-ov:auto` from the page and scrolls inside, with the kicker / title and the primary action fixed (minimum 120 px). Other inline kinds keep the cap; their middles are not marked yet | `feedback-1210-lead` 「卡顶 ≥ 顶栏下沿」, 「卡中段压矮的接线」. Needs re-capture |

## Production bugs from the SETTINGS-ETC fixture audit (`origin/proto/settings-etc-1210` HARNESS-FIXTURES-AUDIT-1210.md)

| # | Finding (verified against code) | Fix | Proof |
|---|---|---|---|
| P1 (P0) | 相册 album, R5: `albumKit` put the author photos (backend `[{url, line}]`, ARS `playKitRuntime` album) only in `authorImages`, which the dispatcher never binds, and left `images: []`. Production showed the empty upload state, never the author photos or their line. The `url => ({url})` wrap applied only to done (player URL strings) | `albumImages()`: strings → `{url}`, objects kept as they are (line / caption survive). Both before and after done go into the bound `images`; the component already draws `images[cur].url` and `.line` (prototype KIT.album). Legacy album path normalised the same way | `feedback-1210-prod` 相册; `play-r5-album-feedback` assertion updated from "images stays []" (the bug) to "images = author photos, never the player's upload before the receipt" |
| P2 (P1) | 每日签到: before the claim the backend sends `lines: []`. Tear → scratch revealed an empty slip, and 收下 only unlocked after that empty reveal | No line yet → after tearing, 收下这张签 is enabled straight away (claim first). The scratch layer stays covered by the lock (「收下后刮开」), and an empty reveal doesn't count. After the claim the view marks it revealed and shows the claimed line. With a line, the prototype order holds (tear → scratch → claim). 签号 appears only when the server sends `serial` (no NO. 0000) | `feedback-1210-prod` 每日签到 ×2 |
| P3 (P1) | 找东西 hint: `pickPlayKit` reads `seg.hint` and the component shows it after the third miss, but the runtime view `playKitRuntime` never sent `hint` (only the template projection did) | `putText(value, "hint", cfg)` in the runtime `hiddenObject` block (chengyinhub-system); coordinates still not sent | `PlayKitHiddenHintRuntimeTest` (chengyinhub-admin, 2 tests). **Not run locally**: backend tests run only in CI / on the test VPS (AGENTS.md) |
| P4 | scan: production has no title (the config has no `title` field; `validateScan`) → fallback 「扫描这一站的二维码」. The prototype shows the author's line (DEMO 「扫一扫店门口的码，老板会回你一句话」) | Not changed: the prototype's text is author content production cannot carry. Adding a `scan.title` config field is a backend + editor change, which this lane was told not to make | — |
| P5 | profile: production sends no `placeholder` (the config has none; `validateProfile`), so the inputs are empty. The prototype's placeholders (比如：夜行者 …) are demo content | Not changed, same reason as P4 | — |

## Open (not done here; needs a decision or another lane)
1. **countdown**: prototype has a red ✗ when the oil runs out and ✓ only on 找到了; the mini-program shows ✓ 时间到 because the server's countdown submit only accepts "time reached". Backend + owner decision.
2. **Quiet sentence size 15.5 px** (`.gres--quiet`, d20 / journey-check fail line): no 30 rpx type token exists; kept at the body token. Needs a token decision.
3. **Self-drawn cards without a stage** (slowtask, dailySign, diyname, silentorder, musiccorner, objectCard) get haptic + green flash but no dither wave / ring: the wave needs a stage canvas.
4. **silentorder "witnessed"** success line needs the dispatcher to pass `witnessed` + elapsed time.
5. **继续 on the correct row** of inline sort / match / classify / barter / qaPick / qaText and the fallback row: FLOW's call (prototype always ends with 继续 and waits).
6. **Wave origin** = touch point, prototype = centre of the pressed control (S4).
7. **qaShot reject haptic + red flash** (group A) is an extension beyond the prototype (prototype has no wrong state there) — lead may reject.
8. `verdict-receipt.snap()` could count photocheck `tries` so the dispatcher also waves for photo kits (optional; the component now does it itself).
