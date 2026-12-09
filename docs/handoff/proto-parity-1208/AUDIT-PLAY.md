# AUDIT-PLAY — reading flow behaviour that a still screenshot does not show

Lane: AUDIT-PLAY (2026-12-09). Base: `origin/master` 46a4fcd1. Spec: `origin/design/prototype-web` → `prototype/web/src/world/*`.
Prototype paths are relative to `prototype/web/src/world/`. Mini-program paths are relative to `chengyinhub-xcx/`.

Status: **MATCH** = same behaviour, **DIFF** = exists but differs (says how), **MISSING** = no equivalent,
**N/A** = the prototype turns it off itself or it is an owner decision, **OTHER LANE** = in scope of MOTION-POP / MOTION-GAMES / gates / map / finale / camera / sheets.
"Fix" = PR branch from this lane (`proto/audit-play-1208-<n>`).

## 1. Text reveal, chapter entrance, page and chapter transitions

| # | Behaviour (prototype) | Prototype | Mini-program | Status | Fix |
|---|---|---|---|---|---|
| 1.1 | Chapter entrance: title + first paragraph centred, rest hidden, then glide up (1.25s `cubic-bezier(.65,0,.2,1)`) | intro.js:44-75, games.css:244-248 | pages/play/index.js:4260-4290 (`_runChapterEntrance`), index.wxss:2484-2510 | MATCH (glide curve and hide/keep) | — |
| 1.2 | Hidden blocks come back **one after another**: 160 ms + min(i,8)·40 ms | intro.js:64 | all `.ch-cin__hide` blocks switch together at `go` (index.wxss:2493-2495) | DIFF: no stagger | -2 |
| 1.3 | HUD (top bar, buttons) fades in 450 ms **after** the release, .9s | intro.js:65, games.css:242-243 | `.fx-story__hd` fades at `go` with no delay (index.wxss:2506-2510) | DIFF: HUD arrives with the text, not after | -2 |
| 1.4 | First touch releases the entrance at once (`pointerdown` once) | intro.js:68 | `skipReveal` (utils/play-look.js:323) settles decoding text only; the entrance keeps its timers | MISSING | -2 |
| 1.5 | Release waits for the first paragraph's own reveal: 200/260 ms + 300 + min(reveal, 900) ms | intro.js:70-74 | fixed 32+32+360 ms (index.js:4282-4284) | DIFF (shorter hold, ≈ 0.42 s vs up to 1.4 s). Left as is: the 11-21 owner reading-pace caps (utils/reading-motion.js `CAPS.waitMs` 600) forbid the longer hold | needs owner call |
| 1.6 | Background un-blurs in (blur 28px→0, scale 1.08→1, 1.8–2.4 s) during the entrance | games.css:239-241 | world background has no entrance blur | MISSING. `filter: blur` on a full-screen layer is the costliest thing in the WeChat view layer; listed, not ported | needs owner call |
| 1.7 | Per-look text reveal: paper = pen writes each line, stardust = each line focuses, survival = beads + mist, city = typed | intro.js:21-41, paper.js:140-175 | `tfx--*` per look (index.wxss:1994-2010), decode timers (play-look.js) | MATCH (owned by READ lane) | — |
| 1.8 | Later paragraphs reveal the first time they scroll into view (threshold .4, starts 2.7 s after open) | intro.js:77-79 | `.st-line.is-in` set from `measureChapter` in-view test (index.js:2084-2110) | MATCH | — |
| 1.9 | Tap anywhere finishes the paragraph being written | paper.js:177 | `skipReveal` + `readSkip` (play-look.js:323-336) | MATCH | — |
| 1.10 | Story cards (next stop / end / POV) drop in with a short 3D flip as they enter (`translateY(46px) rotateX(-18deg) scale(.96)` → .9s `cubic-bezier(.22,1.2,.36,1)`) | fx.js:66-67, v4.css:350-351 | kit blocks fade only, transform forced off (index.wxss:2318) because `scroll-into-view` measured the moving anchor | DIFF (deliberate, kitsB r3). A rotate would move the anchor again — needs the kit lane to re-measure after settle first | OTHER LANE (kits) |
| 1.11 | Press feedback on cards `.pressing { --sc:.965; .12s }` | v4.css:344, fx.js:62-63 | `.cy-pressed` scale .97 (style/components.wxss:249) | MATCH (±0.005) | — |
| 1.12 | Chapter → next chapter | core.js:344-348 `leaveChapter` → `showRoute` | chapter gate + route fly | OTHER LANE (gates) | — |
| 1.13 | End card with "还有一站没到：…" toast | core.js:338-343 | removed by owner 11-24 ("故事流里除了「我已到达」和答题确认不留按钮", index.wxml:362) | N/A (owner) | — |

## 2. Scroll behaviour

| # | Behaviour | Prototype | Mini-program | Status | Fix |
|---|---|---|---|---|---|
| 2.1 | Stardust per-line fade/sink/shrink by screen position (t 56–92 %, u top 30 %), off for 圣诞 and Reduce Motion | core.js:300-311 | utils/wxs/story-lines.wxs:20-35, play-look.js:117 (`lookStar` excludes XMAS + reduced) | MATCH | — |
| 2.2 | Chapter picture tilts by its position on screen (±3°) and the picture shifts inside | fx.js:73-77 | story-lines.wxs:37-45 | MATCH | — |
| 2.3 | …and by how the phone is held (gyroscope `GR`, rotateY ±6°) | fx.js:3-5, 73-77 | not wired (view layer has no gyroscope; `wx.onDeviceMotionChange` would need a setData per frame) | MISSING | needs owner call (cost) |
| 2.4 | Paper/glass/city background moves with the text | paper.js / glass.js / city.js | story-lines.wxs `surfaces` + `.pw-move` (index.wxml:252) | MATCH (READ lane) | — |
| 2.5 | Paper sheet curl + lift by scroll velocity | paper.js:182-200 | index.js:4960-4993 + index.wxml:366 | MATCH | — |
| 2.6 | Stop reached → next group un-hides and the reader is scrolled +240 px smoothly | core.js:316-322 | `scroll-into-view` to the next kit anchor (index.wxml:255 `chapterGameAnchor`) | MATCH (different mechanism, same result) | — |
| 2.7 | Top bar title fades when the radar is open | games.css:874 | radar/map is MAP lane | OTHER LANE (map) | — |
| 2.8 | Year gauge 2026→year | core.js:276, 312 | — | N/A (v4.css:200 hides `.gauge`) | — |
| 2.9 | Horizontal swipe > 70 px opens the AI-companion page | core.js:283-285 | companion opens from the character button only | MISSING. A swipe-only path is against the owner rule "games use buttons, never swipe-only" only for games; here the button exists, so the swipe is a shortcut. Listed | needs approval |

## 3. 边走边听 pill, narration, music

| # | Behaviour | Prototype | Mini-program | Status | Fix |
|---|---|---|---|---|---|
| 3.1 | Pill is hidden at open and slides up 3.2 s later (`translate(-50%,80px)`→0, .7s `cubic-bezier(.2,.9,.25,1.1)`, opacity .4s) | walk.js:115, games.css:498-499, 838 | shown immediately (index.wxml:2074, flow.wxss:12-26) | MISSING | -1 |
| 3.2 | Reading down tucks it to a round button, up / top / end opens it (±24 px) | walk.js:118-120, games.css:935-938 | utils/flow-walk.js:188-201 `pillTuck`, flow.wxss:26 | MATCH | — |
| 3.3 | Hidden while a game or full sheet is open | games.css:502, 839, gameskin.css:215 | `wx:if` chain on index.wxml:2074 | MATCH | — |
| 3.4 | Walk screen: arrive → vibrate `[30,60,30]` | walk.js:101 | flow-walk.js:250-265 (heavy ×2, 180 ms apart) | MATCH (closest wx API) | — |
| 3.5 | Theme music fades **in** (duck 0→1 in .05 steps every 90 ms ≈ 1.8 s) | music.js:9-12 | `_startThemeBgm` plays at full volume at once (pages/play/index.js:4578-4588) | MISSING | -3 |
| 3.6 | Theme music fades **out** on stop (−.05 every 60 ms) | music.js:13 | `_stopThemeBgm` stops at once (index.js:4625-4631) | MISSING | -3 |
| 3.7 | Music ducks under narration to .35 | music.js:14, 41 | `_duckBgm` 0.25→0.10 (index.js:4550-4558, BGM_VOLUME/BGM_DUCKED :50-51) | MATCH (0.40 vs 0.35) | — |
| 3.8 | Music starts 1.2 s after the chapter opens | music.js:44 | starts when the run starts (index.js:1666, 5280) and keeps looping across chapters | DIFF, harmless (the MP keeps one track for the whole run; the prototype restarts the same track) | — |
| 3.9 | Narration starts 4.2 s after open, reads line by line with 350 ms gaps and underlines the line being read (`.ln.reading`) | walk.js:20-26, 113, games.css:546 | `story-narration.js` plays the author's recorded clip per paragraph as it scrolls in; no TTS | DIFF by design (no on-device TTS in WeChat; recorded voice only). Underline of the paragraph being read: MISSING | needs owner call |
| 3.10 | onHide → narration paused, music retry timers cleared | — | index.js:1328-1340 | MATCH | — |

## 4. Pictures, quotes, choices, counters

| # | Behaviour | Prototype | Mini-program | Status | Fix |
|---|---|---|---|---|---|
| 4.1 | Tap picture → grows from where it sits (spring 230/20), dark .32s, caption +.22s, × +.15s, close fade .32s | core.js:324-332, games.css:708-715 | utils/play-look.js:249-285, index.wxss:2412-2423 | MATCH | — |
| 4.2 | Long-press the enlarged picture to save (browser image menu) | native `<img>` | `.lbx__pic` has no `show-menu-by-longpress` (index.wxml:2080) | MISSING | -4 |
| 4.3 | Paper: a fold every 4 lines; seals = trace count | core.js:263, 278 | `.fold` rows (index.wxml / play-topbar.wxss) ; seals not drawn | DIFF: seals missing (games.css:269). Top-bar chrome → READ lane | OTHER LANE (read) |
| 4.4 | POV tabs: switching tints the world `hue-rotate(p.hue)`; clue saved → vibrate 15 | core.js:351-371 | — (no POV data in the 5 official topics) | N/A until a topic ships POV | — |
| 4.5 | Progress pill `dn/total` + bar `scaleX`, bag badge = clues + photos | core.js:202-212 | top bar (READ lane) | OTHER LANE (read) | — |
| 4.6 | Distance: `N 米`, "到了" ≤ 20 m, "本章走完", "结局" | core.js:204 | flow-walk.js:52-59: "到了" ≤ 50 m (server arrival radius) | DIFF by design (arrival is judged on the server with the real radius) | — |
| 4.7 | Leave confirm: 暂停 / 回到主题列表？ / 留在故事里 · 回到主题 | core.js:215 | `leavePop` (index.js:516) | MATCH | — |
| 4.8 | Numbers | — | `keep-numerals.js` | MATCH | — |

## 5. World layer, looks, status bar, safe areas

| # | Behaviour | Prototype | Mini-program | Status | Fix |
|---|---|---|---|---|---|
| 5.1 | Stardust dots / 圣诞 snow fall with drag, scroll gusts them up, decays ~.5 s | fx.js:19-55 | story-lines.wxs `drift` (index.wxml:252 `.wfx`) | MATCH (READ lane) | — |
| 5.2 | …tilt adds sideways gravity (`GR.x * 14`) | fx.js:44 | no gyroscope | MISSING (same as 2.3) | needs owner call |
| 5.3 | Status bar text colour per look/palette (`light-sb`) | core.js:53 | utils/play-look.js `_syncStatusBar` (setNavigationBarColor) | MATCH | — |
| 5.4 | Look switch transition | look-transition component | OTHER LANE (gates) | — | — |
| 5.5 | Reduce Motion: no reveals, no glide, no per-line motion | intro.js:82-83 | `.play--reduced-motion` + `reducedMotion` branches | MATCH | — |
| 5.6 | Safe areas: pill above home indicator | games.css:498 (26px) | flow.wxss:21 `calc(50rpx + env(safe-area-inset-bottom))` | MATCH | — |

## Owner decision 2026-12-09 (relayed by the lead)
"Match the prototype exactly", and yes to the gyroscope. Every item above marked DIFF-by-design, harmless, needs owner call or listed-not-done now follows the prototype. The only exception is arrival, which stays judged by the server radius (4.6).

## Fix PRs
| PR | Items | Test | Status |
|---|---|---|---|
| #183 proto/audit-play-1208-1 | 3.1 pill slides up after 3.2 s | tests/unit/audit-play-walkpill-enter.test.js | pushed |
| #187 proto/audit-play-1208-2 | 1.2 stagger, 1.3 HUD +450 ms, 1.4 first touch releases, 1.5 hold = 300 + min(reveal, 900) | tests/unit/audit-play-chapter-entrance.test.js | pushed |
| #188 proto/audit-play-1208-3 | 3.5 fade in, 3.6 fade out, 3.8 start 1.2 s after the chapter opens | tests/unit/audit-play-bgm-fade.test.js | pushed |
| #189 proto/audit-play-1208-4 | 4.2 long-press save in the lightbox | tests/unit/audit-play-lightbox-save.test.js | pushed |

## Still to do (owner approved, not yet done)
- 1.6 background un-blur at the chapter entrance (pre-blurred copy cross-faded with opacity and scale).
- 1.10 story cards drop in with the 3D flip (anchors must be measured after the flip settles).
- 2.3 / 5.2 gyroscope: picture rotateY ±6° and sideways particle gravity `GR.x*14` via `wx.startDeviceMotionListening`, throttled, stopped on onHide and under Reduce Motion.
- 3.9 narration starts 4.2 s after the chapter opens, with the paragraph being read underlined.
- 4.3 paper seals; `.nx` press at scale .985 over .2 s; walk-mode sound buttons as two 36px round icons.
- 2.9 swipe to the companion page (still needs approval: it would be a new route).
- 1.5 light-palette title delay (260 ms vs 200 ms).

**Blocker: the A3 total-size ratchet.** `scripts/baselines/package-size.json` `estCeilingBytes` leaves 1,687 bytes on master `ec527431`. Each PR above had to be trimmed to fit on its own, and together they exceed it. The items still to do need several KB more. This lane may not edit the baseline, and moving code from pages/play to pages/playkit does not help, because A3 counts all packages together. The lead needs to re-baseline (or set the headroom) before these land.
