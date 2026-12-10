# AUDIT-POP-MOTION-1210 · 弹层开 / 关 / 换 / 按压动效对齐原型

Lane POP-MOTION, branch `proto/pop-motion-1210`, cut from `origin/master` `b7492893`.

**Scope.** How every pop-up, sheet, card and toast opens, closes, morphs and reacts to a press, in all four looks (STARDUST 星尘, PAPER 纸本, SURVIVAL 末世, CYBER 城市). The camera viewfinder is excluded.

**Reference.** `origin/design/prototype-web`, `prototype/web/src/world/`. The main files are:
- `spring.js`: `liquidOpen` / `liquidClose`, `sheetMorph` / `sheetUnmorph`, `LIQ_PRESS`;
- `stop.js`: `sheet()`, the sheet spring override, drag;
- `core.js`: `pop()`, `toast()`;
- `moregames.js`: `popup()`, used by the accusation confirm and clue pop-ups;
- `games.js`: `gpopw`;
- `world.css`, `v4.css`, `games.css`, `popskin.css`, `moregames.css`.

Earlier lanes already aligned the shared engine: `MOTION-POP.md` (#191) and `POP-AUDIT-1210.md` (#298). This audit re-checks every surface in the lane list against the prototype source. Rows marked MATCH name the test that locks them.

**What was checked and how.**
- **Prototype:** rendered in headless Chromium at 390×844 with `scripts/_proto_states.js`.
  - Stills: `pop-motion/proto-<theme>-<state>.jpg`.
  - 10× slow-motion open strips: `pop-motion/strip-<theme>-<state>.jpg`, 12 frames, one every 150ms of real time, which is 15ms of motion time per frame.
  - Theme to look: 一猫三主 yimao = 星尘, 七封信 qifeng = 纸本, the others as in `_shot_states.js`.
- **Mini-program:** checked by source reading and by unit tests that drive the real component methods and the real `morph.wxs` / `press.wxs` code.
- **Not checked in WeChat DevTools.** This run is in the cloud with no simulator. Mini-program frames still need the lead's DevTools pass: `MOTION_SCALE=10 MODE=frames … node scripts/_shot_states.js`, see HARNESS.md.

Status key:
- **MATCH**: the mini-program uses the prototype's values; the test that locks it is named.
- **FIXED**: was DIFF or MISSING, changed on this branch, locked by `tests/unit/pop-motion-1210.test.js`.
- **DIFF-left** / **MISSING-left**: not changed, with the reason.
- **NOT-CHECKED**: not traced in this pass.

## 1 · Shared engine

| # | Behaviour | Prototype | Mini-program | Status |
|---|---|---|---|---|
| 1.1 | Press squeeze. Releasing springs back past full size and settles. | `spring.js:10-22`: `springTo(.93,.90,k520,c30)`; controls wider than 200px use `.975×.96`; y spring k×.82, c×.9; release `k300 c11`; rest at .0015; 1/240s sub-steps, at most 24 per frame | `utils/wxs/press.wxs` (page delegation) and `pages/playkit/utils/wxs/press.wxs` (per control) | MATCH. Locked by `press-wxs-spring`, `motion-press-wxs` |
| 1.2 | Pop-up grows out of the pressed control | `spring.js:31-40` `liquidOpen`: from `LAST_PRESS`, or an 80×44 pill at the centre; spring2 k260 c19; scale floor .12×.06; content fades in with opacity .18s after 40ms | `components/proto-pop/morph.wxs:99-117` `popCmd` | MATCH. Locked by `motion-pop-1208` and `pop-motion-1210` C |
| 1.3 | Pop-up shrinks back | `spring.js:41-43` `liquidClose`: k700 c52, opacity .16s with .06s delay | `morph.wxs:118-121` | MATCH. Same tests |
| 1.4 | Sheet clip-morph | `spring.js:55-66`: open k230 c21 from the pressed rectangle; corner radius from min(22, h/2) to the card radius; close k520 c46 | `morph.wxs` `sheetCmd` / `shClip` | MATCH. Locked by `motion-pop-1208` |
| 1.5 | Sheet with no origin | `stop.js:170-172`: translateY(H+20) to 0 on k220 c22; close k200 c24 to H+40; removed after 380ms | `morph.wxs` `shSlide` | MATCH. Locked by `motion-pop-1208` |
| 1.6 | Sheet content clears from a blur | `games.css:851-852`: blur 6px, `filter .32s` | Opacity .22s matches. The blur clears in one step at 120ms | DIFF-left. CI allows only transform and opacity transitions (already recorded in MOTION-POP §3) |
| 1.7 | Sheet drag, rubber-band and dismiss | `stop.js:173-181`: upward drag damped as -(−dy)^.7; mask = .45×(1−dy/400); closes past 140px or above 700px/s, falling on k160 c20; otherwise snaps back on k300 c22 | `morph.wxs` `dragStart/Move/End` from the grip or header | MATCH. Locked by `motion-pop-1208` |
| 1.8 | Drag from the sheet body | `stop.js:174`: drag from anywhere except controls, until the body has scrolled | Grip and header only | DIFF-left. Built in 5d218caf and reverted for the 1950KB main-package cap (MOTION-POP §3) |
| 1.9 | Reduced motion | `reduceMotion()` skips liquid and morph motion | `data-rm` / `data-press-rm` / `reducedMotion` on every host | MATCH, and every fix on this branch has its own reduced-motion path (tests A, B, C) |

## 2 · Surfaces

| # | Surface | Prototype | Mini-program (file) | Status |
|---|---|---|---|---|
| 2.1 | **proto-pop** centred card (confirms, leave confirm) | `core.js` `pop()`; mask `.popw` `fadeIn/fadeOut .25s`; 星尘 / 末世 fade only the background colour, over .3s (`popskin.css:8-10`); removed after 250ms; no vibration | `components/proto-pop/index.{js,wxss}` (`OUT_MS 250`, `.ppw` rules) | MATCH. Locked by `motion-pop-1208`. Reference: `pop-motion/proto-*-leaveConfirm.jpg` |
| 2.2 | **Chapter list** (切换章节) | `pop()` list | `pages/play/index.wxml` `chpick` → proto-pop list | MATCH (proto-pop). The row data bug was fixed in #298 |
| 2.3 | **Hint ladder** (提示) | `hints.js:24` `pop()` | `pages/play/play-help.wxml` → proto-pop | MATCH. Reference: `proto-*-hintPop.jpg` |
| 2.4 | **My status** (charCard) and its 打开背包 → bag | `pop()`. The bag grows from `.pop__go` | `play-overlays.wxml` `charOv` → proto-pop; buttons carry `data-press-origin` | MATCH. Strips: `strip-*-charCard.jpg` (overshoot visible in frames 3–5) |
| 2.5 | **proto-sheets** (settings, hints viewed, rewards, recap, share) | `sheet()` | `pages/playkit/components/proto-sheets` → proto-sheet | MATCH (engine 1.4–1.7) |
| 2.6 | **proto-bag** | tab height `.55s cubic-bezier(.45,0,.2,1)`; content slides from ±26px over .42s; selector .5s; no vibration | `pages/playkit/components/proto-bag` + `morph.wxs sheetFit` | MATCH. Locked by `motion-pop-1208` |
| 2.7 | **list-sheet** (cast list, clues, evidence) | `listSheet()`: 好的 `.sbtn2:active` scale .97 over .15s; removed after 380ms | `pages/play/components/list-sheet` | MATCH. Locked by `motion-pop-1208`. Strips: `strip-*-cast.jpg` |
| 2.8 | **story-sheet** (剧情全文) | sheet material | `pages/play/components/story-sheet`, morph.wxs | MATCH |
| 2.9 | **tools-sheet** → next sheet | `stop.js:143`: `v.close(); setTimeout(fn, 220)`; the next sheet grows from ⋯ | `_wrapToolsSwitch` | MATCH. Locked by `motion-pop-1208` |
| 2.10 | **map-popup** | neutral `sheet()` from the radar; 导航 `vibrate(10)` | `pages/play/components/map-popup` → proto-sheet neutral; `vibrateShort light` | MATCH |
| 2.11 | **Character card** (tap a name in the margin) | `sheet()` close: `sheetUnmorph` k520 c46, mask fades .3s, removed after 380ms | `cast-play.wxml` proto-sheet. **Before:** `closeCastCard` unmounted on the spot, so the card vanished in one frame with no exit motion | **FIXED.** proto-sheet gets `out="{{cast.card.out}}"`. Close sets `out`, then unmounts after `380 × motionScale`. Reduced motion unmounts at once. Reopening cancels a pending unmount. Test A |
| 2.12 | **Kit start card** (玩法开始, `.ks`) | Centred themed card = `pop()`: grows from the pressed story card, mask fades, `liquidClose`, removed after 250ms | `play-stage.wxml` `lk-popwrap`. **Before:** no motion at all; it appeared and disappeared in one frame | **FIXED.** Uses the same `morph.wxs popCmd` (declared once in `index.wxml` as `lkmo`), driven by the new `pages/play/utils/lk-pop-motion.js` (`lkPopIn` / `lkPopOut`). Mask fades .25s, or .3s on open for 星尘 / 末世; the panel is hidden until the spring starts; 250ms unmount; `pointer-events:none` while leaving. Tests C |
| 2.13 | **Story tasks** (延伸任务) | `pop()` | `play-topbar.wxml` `lk-popwrap`. Before: no motion | **FIXED.** Same as 2.12. 去做 starts the close and opens the stop sheet at the same moment. Tests C |
| 2.14 | **Branch pop** (岔路, `lk-popwrap--branch`) | `games.js:95-97` `.gpopw`: mask `background .35s` → rgba(0,0,0,.38) plus blur 10px; `.gk--pop` `scale(.9)`→none `.5s cubic-bezier(.3,1.4,.5,1)`, opacity .3s; plus `liquidOpen` (`.gpopw .gk` is in `LIQ_POP`); `.out` → scale(.95), removed after 350ms | `play-stage.wxml:24`: no open or close motion | **MISSING-left.** Different values from `pop()`, and the panel hosts a live `cy-playkit`. This needs its own pass; the values are recorded here. Test C asserts it was not silently put on the pop() timing |
| 2.15 | **Verdict sheets** (`play-verdict`, `.gres`) | `games.css:38-39`: `gkIn .4s`; `.gres.bad` fades .45s after 2200ms | `pages/play/components/play-verdict` | NOT-CHECKED in this pass. Owned and last changed by VERDICT #280 |
| 2.16 | **Accusation confirm** (这是最终指认) | `moregames.js:40-48` `popup()`: `liquidOpen` from the pressed 指认 X (`.sbtn2`); mask `.mg-popw` background .3s to .5; close = `liquidClose` + mask fade, removed after 360ms, `.out` lets taps pass through; `openConfirm` `vibrate(8)`, 确认 `vibrate(20)` | `pages/playkit/components/playkit-accusation`. **Before:** opacity .2s only, growing from nowhere; close unmounted on the spot; while closing, the flip buttons were blocked | **FIXED.** Both panels use `morph.wxs popCmd`. The 指认 buttons report their rectangle through `press.wxs data-origin` (new, before the off/rm check). Close is `cfOut` → mask fade + shrink, then unmount after 360ms. While closing, the flip buttons work, like the prototype's `cfOpen=false`. 再想想 / 指认 / 确认指认 also gained the prototype's press spring (they are `.sbtn2`). Vibration light / medium was already a MATCH. Tests B |
| 2.17 | **Accusation clue pop** (线索) | `popup()` (same as 2.16) | same component | **FIXED** (same path). Grows from the tapped pin. The pin reports its origin with `data-off="1"`, so it does not squeeze (pins are not in `LIQ_PRESS`). Tests B |
| 2.18 | **Next-stop card** (`route-fly` `.rcard`) | `v4.css:160`: `transform 1.1s cubic-bezier(.2,.95,.25,1.04)`, translateY(135%)→0 | `pages/play/utils/route-fly.js:246,295`: `EASE_CARD = bezier(0.2,0.95,0.25,1.04)`, `CARD = 1100` | MATCH (GATES lane) |
| 2.19 | **Xmas pop** (`xmas-finale`) | `xmasgame.js:575` `pop()` | `pages/play/components/xmas-finale` (own `.xf` layer, opacity .45s) | NOT-CHECKED in this pass. Rule kept: no colour gradients on the Christmas pages |
| 2.20 | **Toast** | `core.js:70` + `world.css:599`: `fadeIn .25s` ease; removed at 2200ms with no fade-out | `pages/play/index.wxml:2` `cy-toast ms=2200 stacked`; `proto-rows.wxss:41` 250ms ease, out 0ms | MATCH. Locked by `motion-pop-1208` |
| 2.21 | 再想想 inside the accusation confirm (`.mg-cf__x`) | a plain button, not in `LIQ_PRESS`, so no spring | CSS hover `scale(.93,.9)` | DIFF-left. The press-coverage ratchet requires a press state on every tappable control |
| 2.22 | Camera viewfinder | excluded by the owner (12-10) | unchanged | n/a. No camera file touched |

## 2b · Press spring on every tappable control on the pop surfaces

The scan covered every `bindtap` / `catchtap` element in:
- `components/proto-pop` (card and sheet);
- `pages/play/components/{list-sheet, story-sheet, tools-sheet, map-popup, play-verdict, route-fly, xmas-finale}`;
- `pages/playkit/components/{proto-sheets, proto-bag, playkit-accusation}`;
- `pages/play/{play-stage, play-topbar, play-help, play-overlays, cast-play}.wxml`.

It found 76 tap targets:

| Kind | Count | Meaning |
|---|---|---|
| Spring | 41 | 8 bind `press.wxs` directly; 11 get it through the component root's delegation (`data-press-sel`); 22 through the play page's `play` preset |
| Backdrop | 19 | mask or scrim; correctly has no press state |
| CSS press only | 26 | `hover-class` only |
| No press state | 4 | |

Each of the 30 without a spring was checked against the prototype's `LIQ_PRESS` (`spring.js:17`).

**Spring added on this branch** (the prototype has `LIQ_PRESS` there):

| Control | File | Prototype class |
|---|---|---|
| 腾讯地图 on the next-stop card | `route-fly/index.wxml:47` | `.rcard .b` |
| 继续 on the accusation result screen | `playkit-accusation/index.wxml:30` | `.sbtn2` (`mg-ac__vb`) |
| 收起 in the clue pop-up | `playkit-accusation/index.wxml:107` | `.sbtn2` |

Already added in the first commit: 指认 X ×2, 再想想 ×2, 确认指认.

**Correctly without a spring** (the prototype has no `LIQ_PRESS` there; they keep their CSS press state):

| Control | Prototype class |
|---|---|
| sheet ✕ | `.sh__x` |
| story-sheet ✕ | same role |
| Christmas buttons: `xbau__go`, `xcard__go`, `xcard__lnk`, `xe-btn`, `xe-btn2`, `xe-back`, `xp-go`, `xsh__x`, `xsh__go`, `xnx__pic` | own classes in `xmasgame.js` |
| hint ladder orb and links: `hl__orb`, `hl__lnk`, `hl__score` | a plain `button` outside `.gk` |
| accusation flip card | `mg-ac__card` |
| 再想想 inside the confirm | `mg-cf__x` |
| story task flip card | `xd__c` |
| map-popup map toggles: `mapv`, `mapv__lab` | |

**Not controls:**

| Element | What it is |
|---|---|
| `sts__panel` | a noop that stops taps passing through |
| `pv` | the full-screen verdict, tap to continue |
| `xbau` | tap anywhere to skip |
| `pb-slot` | a bag grid slot; the prototype's bag slots are not in `LIQ_PRESS` |

Locked by `pop-motion-1210` test D.

## 3 · Package size

Measured with `scripts/lib/package-graph.js estimate`:
- `pages/play`: 1918.8KB before this branch, limit 1950KB.
- Total margin before this branch: 43.3KB under the ratchet.

After this branch:

| Package | master | this branch | change |
|---|---|---|---|
| `pages/play` | 1918.8KB | 1921.9KB | +3.1KB (limit 1950KB) |
| `pages/playkit` | 982.5KB | 985.4KB | +2.9KB |
| main | 1929.4KB | 1929.4KB | 0 |
| total margin under the ratchet | 43.3KB | 37.1KB | −6.2KB |

All of it is source: one helper module plus the wiring. The branch adds no images and no keyframes, and no new hand-written `cubic-bezier`.

## 4 · Still open

- 2.14 branch pop: needs the `.gpopw` timing (values above).
- 2.15 verdict and 2.19 xmas pop: trace in the next pass.
- 1.8 drag from the sheet body: still waiting on main-package room.
- Mini-program slow-motion frames for 2.11–2.17 must be shot in DevTools. The harness has no states for the accusation confirm or the kit start card yet.
