# proto-parity-1208 · lane POP-CAM (centred pop-up placement, photo viewfinder)

Owner, after many test rounds:
1. "Sometimes the pop-up is too high and not centered."
2. "The photo-taking style should be a large viewfinder with rounded corners."

Spec: `origin/design/prototype-web` (`prototype/web/src/world/*`). Prototype numbers below were **measured** in headless Chromium on `mp.html` at 390×844 (the prototype's phone frame is a fixed 390×844 stage, it does not reflow on other viewports). Mini-program numbers were measured in headless Chromium on the **real WXSS** with `rpx → 100vw/750`, at 320×568, 375×667, 390×844 and 430×932.

**Not rendered in WeChat DevTools or on a phone by this lane** (no simulator in the cloud). The harness additions at the end give the lead screenshots plus a measured offset-from-centre for every pop.

PRs: `proto/pop-cam-1210-1` (pop placement, harness, this file), `proto/pop-cam-1210-2` (camera).

---

## 1. Centred pop-ups

### 1.1 The prototype's rule

Every centred pop is a full-screen wrapper appended to the phone (`#ph`), with the card centred by CSS grid. It is centred in the **whole screen**, not in the area under the HUD.

| Wrapper | Source | Rule | Card | Card cap |
|---|---|---|---|---|
| `.popw` (`pop()`: confirm, hint, chapters, greet, leave…) | `world.css:454`, built in `core.js:83-100` | `position:absolute; inset:0; display:grid; place-items:center; padding:24px` | `.pop` `world.css:456`: `width:100%; max-width:330px; padding:26px 24px 20px` | none on the card; `.pop__b` `max-height:280px` (`world.css:461`) |
| `.gpopw` (game pop, `popShell`) | `games.css:27-29`, `games.js:94-99` | same, `padding:24px` | `.gk--pop` `games.css:30`: `width:100%` | `max-height:80%; overflow:auto` |
| `.mg-popw` (accusation confirm / clue) | `moregames.css:16-18`, `moregames.js:40-48` | same, `padding:20px` | `.mg-pop` `moregames.css:19` | `max-height:80%; overflow:auto` |
| `.op2__popw` (route card) | `games.css:220` | same, `padding:22px` | `.op2__pop` | — |
| per-look skins | `popskin.css:8-11, 40, 71` | change backdrop colour / blur only, never position | | |

Measured at 390×844 (all four looks give the same boxes):

| Pop | Card box (left, top, w×h) | Offset of card centre from screen centre |
|---|---|---|
| `leaveConfirm()` `.pop` | 30, 322.1, 330×199.8 | 0 |
| `hintPop()` `.pop` | 30, 139.2, 330×565.7 | 0 |
| `tryGame('branch')` `.gk--pop` | 24, 253.7, 342×336.7 | 0 |

The verdict (`.gres`, `games.css:38-41`) is not a pop in the prototype: it is appended inside the game box, in flow, with 继续 under it.

### 1.2 Mini-program before this lane

| Pop | Wrapper / card | Before | Difference |
|---|---|---|---|
| `proto-pop` (confirm via modal-host, hint, chapters, leave, my status, greet) | `components/proto-pop/index.wxss:5` `.ppw`, `:15` `.pp` | `fixed` 0/0/0/0, `flex`, `align-items:center; justify-content:center`, `padding:46rpx` | Centred when it fits. **When the card is taller than the screen, flex centring overflows equally above and below, so the top of the card goes above the screen (under the status bar / capsule) and cannot be reached.** A 1500px card at 390×844 sat at top −351px. |
| Kit start dialog, extended tasks | `pages/play/play-stage.wxss:6` `.lk-popwrap`, `:9` `.lk-pop` | `padding:0 40rpx` (20.8px sides, 0 top/bottom), `max-height:80vh` | Side margin 20.8px, prototype 24px. Cap 675px, prototype 636.8px (80% of the padded box). |
| Branch pop (game pop) | `play-stage.wxss` `.lk-popwrap--branch`, `.bp` | separate `padding:0 46rpx`, `max-height:80vh` | Same cap difference; a second padding rule for the same wrapper. |
| Co-op hint | `pages/play/play-help.wxss:8` `.phl-pop`, `:10` `.phl-pop__card` | no padding, card `width:calc(100% - 2*page-x)`, `max-height:80vh` | Margins came from a width calc, not from the wrapper. |
| Accusation confirm / clue (full screen) | `pages/playkit/components/playkit-accusation/index.wxss:90` `.ac-cf`, `:93` panel | `padding:0 40rpx`, centred | No top/bottom padding. |
| Accusation confirm / clue (**inline in the story**) | `…/playkit-accusation/index.wxss:91` `.ac--inline ~ .ac-cf { position:absolute }` | Centred **in the game card**, dimming only the card | Prototype centres it on the phone and dims the whole phone. The card is taller than the screen, so the pop lands wherever the card happens to be scrolled: this is one real "sometimes too high / not centred" case. **Fixed in 1.6.** |
| `cy-modal` (dialogs with an input or customer-service button, danger confirms) | `components/cy/modal/index.wxss:8, 22` | `fixed; inset:0`, flex centre, capped at the "half sheet" height | Centred. App-wide component, not restyled here. |
| Route card | `pages/play/components/route-fly/index.wxss:78-79` | `absolute` 0/0/0/0 in a full-screen fixed layer, `padding:22px` | Matches. |
| Verdict (stand-alone) | `pages/play/components/play-verdict/index.wxss:7, 29, 102` | full-screen fill, body flex-centred | Centred. (In the prototype the verdict is in the game box; contents belong to lane VERDICT.) |
| Club role card | `pages/play/index.wxss:1051` | `left:50%; top:50%; translate(-50%,-50%)`, keyframes keep the translate | Centred. |
| "My status" body | `pages/play/play-overlays.wxml:6` | inline `max-height:calc(100vh - contentTop - 440rpx)` | Only caps the inner list; does not move the card. Left as is. |

Things I looked for and did **not** find on a centred pop: fixed `top` values, `margin-top`, `translateY`, safe-area arithmetic on the card, or scroll-into-view. `proto-pop/morph.wxs` moves the card with `translate` / `scale` only while it grows from the pressed control and clears both when the spring settles (or after 2.5s).

### 1.3 Fix (`proto/pop-cam-1210-1`)

One rule for every centred pop:

- wrapper: `position:fixed; left/top/right/bottom:0; display:flex; align-items:flex-start; padding:<prototype padding>`;
- card: `width:100%; margin:auto` (centred both ways when it fits; when it does not fit it sits at the top padding and is never pushed above the screen);
- game / list cards: `max-height:80%` (percent of the padded wrapper, the prototype's base), scrolling inside.

| File | Change |
|---|---|
| `components/proto-pop/index.wxss:5, 15` | `.ppw` `align-items:flex-start`; `.pp` `margin:auto` |
| `pages/play/play-stage.wxss:6, 9, 133` | `.lk-popwrap` `padding:46rpx`; `.lk-pop` and `.bp` `max-height:80%; margin:auto`; the separate `.lk-popwrap--branch` padding rule removed |
| `pages/play/play-help.wxss:8, 10` | `.phl-pop` `padding:46rpx; box-sizing:border-box`; card `width:100%; max-height:80%; margin:auto` |
| `pages/playkit/components/playkit-accusation/index.wxss:90, 94` | `.ac-cf` `padding:38rpx` (20px, all sides); panel `margin:auto` |

Measured after the change (card with 200px of content / with 1500px of content):

| Screen | proto-pop (uncapped) | kit start · branch · co-op hint | accusation |
|---|---|---|---|
| 320×568 | centred / top 19.6, not above the screen | centred / 423px high, centred | centred / 428.5px, centred |
| 375×667 | centred / top 23 | centred / 496.8px, centred | centred / 503.2px, centred |
| 390×844 | centred / top 23.9 | centred, sides 23.9 / **636.9px**, centred | centred, sides 19.8 / 643.6px, centred |
| 430×932 | centred / top 26.4 | centred / 703.4px, centred | centred / 710.8px, centred |

At 390×844 the side margins are 23.9px (prototype 24) and the cap is 636.9px (prototype 636.8).

Test: `tests/unit/pop-cam-1210-pop-geometry.test.js` (5 tests) pins wrapper, padding, `margin:auto`, the 80% cap, and forbids `top` / `margin-top` / `transform` on the cards. Two older tests asserted the previous `align-items:center` text and were updated with the reason in the test (`r2-play-20261110`, `questo-b2-player`).

Not touched: story-flow card placement (`pages/play/utils/kit-aim.js`, #234), bottom-sheet side margins (lane POP-GEOMETRY, #203), verdict contents (lane VERDICT), reading↔game flow (lane FLOW).

### 1.4 What this does and does not explain

- Explained and fixed: a tall card (long hint ladder, long chapter list, large text size) on a short phone being pushed up under the top bar; side margins and height cap differing between pops.
- Explained, not fixed: the inline accusation pop (1.5).
- **Not reproduced**: a short card sitting high. By the source, every wrapper is a full-screen fixed box and every card is centred in it, on every look. If the lead still sees it, the harness now records `dy` (card centre minus screen centre) per pop; a non-zero `dy` with the pop's name is what is needed to find it. Candidates to check on a device first: the grow-from-control spring in `proto-pop/morph.wxs` being interrupted mid-flight, and a `fixed` pop inside a transformed ancestor.

### 1.5 Still open

| Item | Why |
|---|---|
| ~~Inline accusation confirm / clue pop is centred in the card~~ | **Fixed in `proto/pop-cam-1210-3`, see 1.6.** Needs one look on a device. |
| `cy-modal` dialogs (input, customer service, danger confirm) | Centred, but old skin and an app-wide component. Recorded in POP.md already. |

### 1.6 Inline accusation pop (`proto/pop-cam-1210-3`)

Why it could not just be `fixed`: the kit sits inside `.chfull__para.st-line`, and `.st-line.is-in` keeps `transform:translateY(0) scale(1); filter:blur(0)` (`pages/play/index.wxss:1531`), which makes the paragraph the containing block for `fixed`; `.chfull.is-proto .chfull__scroll` also has a fade mask (`index.wxss:2321`) that would eat the top and bottom of anything drawn inside it.

| File | Change |
|---|---|
| `playkit-accusation/index.wxml` | Confirm and clue pops are each wrapped in `<root-portal enable="{{!!cfVars}}">`. A hidden `.ac-probe` (inline only) sits in the same slot as the pops. |
| `playkit-accusation/index.js` | `_withVars`: when inline, before opening, `SelectorQuery.fields({computedStyle})` on `.ac-probe` reads the final panel colour, ink, mute, base, button radius and font; `portalVars()` turns them into `--lk-pop / --lk-ink / --gk-ink / --ink / --lk-mute / --gk-mute / --sub / --lk-bg / --gk-btn-r / font-family` on the pop layer (`style="{{cfVars}}"`). Empty / transparent / missing value → `cfVars:''`, portal off, pop stays in the card exactly as before. Full-screen kit: no query, unchanged. |
| `playkit-accusation/index.wxss` | `.ac--inline ~ .ac-cf {absolute}` → `.ac-cf--card {absolute}` (fallback only); reduced-motion rule keyed on `.ac-cf--reduced` (the portal wrapper breaks the `~` sibling selector). `.ac-probe` uses the same `var()` chains as `.ac-cf__panel` / `.ac-cf__btn`. |

With the portal the pop uses the existing `.ac-cf` rule: full-screen `fixed`, 20px padding, panel `margin:auto`, `max-height:80%`, so the offset from screen centre is 0 at 320×568 … 430×932 (`tests/unit/pop-cam-1210-accusation-portal.test.js`, 5 tests: WXML wiring, CSS geometry, probe → vars, fallbacks, placement).

Device check wanted: open an inline accusation in each of the 4 looks, tap 指认 and a clue note: the pop must be in the middle of the screen, over the top bar, with the look's panel colour and font. If the pop still sits on the card, `computedStyle` returned nothing on that platform and the fallback kicked in.

---

## 2. Photo viewfinder

### 2.1 The prototype's rule

All three photo kits are one layout: `KIT.photoCheck` (`games.js:211-231`); `qaShot` and `objectCard` call it (`games.js:232, 167`). `kits.js` `shot` (the old full-screen "align the old photo" screen, `world.css:414-417` shutter) is not what `mp.html` opens for photo stops: `kitKey` maps `photo` to `photoCheck` (`games.js:14`).

Final CSS (later rules win): `games.css:777-802` base, `:942-955` owner 12-06 version.

| Part | Source | Value | Measured box at 390×844 |
|---|---|---|---|
| Backdrop `.pvpop.on` | `games.css:777, 942` | full screen, `rgba(6,8,18,.9)` | 0, 0, 390×844 |
| Viewfinder `.pvpop__card` | `games.css:779, 943` | `top: safe-top + 96px; left/right:14px; height:min(56%,470px); border-radius:34px; overflow:hidden; background:#101012; box-shadow:0 24px 70px rgba(0,0,0,.5)` | 14, 96, 362×470, radius 34 |
| Picture `.pv` | `games.css:782, 944` | fills the card; top shade `linear-gradient(rgba(0,0,0,.55) 0, transparent 30%)` | |
| Corner marks `.pv__c` | `games.css:464, 948` | `inset:22% 12% 18%`; arms 22×2px white, opacity .85; fade out when taken | 57.4, 199.4, 275.1×282 |
| Label `.pv__tag` (取景中 / 已拍下) | `games.css:466, 947` | centred, `bottom:16px`, `padding:6px 12px`, radius 14, `rgba(0,0,0,.55)`, white 600 12.5px, `.06em` | 163.1, 525.5, 63.8×24.5 |
| Title `.pvpop__ttl` | `games.css:786, 945` | `top:18px; left:20px; right:66px`, 700 18px/1.4 white | 34, 114 |
| Close `.pvpop__x` | `games.css:787, 946` | `top:12px; right:12px`, 44×44 circle, `rgba(0,0,0,.42)` | 320, 108, 44×44 |
| Bottom box `.pvpop__box` | `games.css:788, 949` | `bottom:0; padding:0 22px calc(28px + safe-bottom)` | 0, 696.3, 390×147.7 |
| Task line `.sub` | `games.css:789, 951` | centred 14px, `margin:0 0 14px`; colour per look (stardust `rgb(154,160,170)`, paper white, survival `rgb(202,206,210)`, cyber `rgb(190,190,191)`) | 22, 696.3 |
| Row `.pv__bar` | `games.css:790, 952` | grid `1fr auto 1fr`, gap 10, `min-height:84px` | 22, 732, 346×84 (28 from the bottom) |
| Shutter `.pv__shutter` | `games.css:793-794` | 72×72, 4px white ring, 56×56 white core | 159, 738, 72×72 |
| 从相册选 `.lnk` | `games.css:791` | left cell, 600 14px, underlined (offset 3px), `rgba(255,255,255,.88)`, hit height 44 | 22, 752, 68×44 |
| 跳过拍照 `.lnk2` | `games.css:792` | right cell | 300, 749, 68×50 |
| After the shutter | `games.css:795-796` | 提交: centre, min-width 132, white on #111; 重拍: left, min-width 76, `rgba(255,255,255,.18)` | |

Boxes are identical in all four looks; only ink colours and the 跳过拍照 button radius change with the look.

### 2.2 Mini-program

`playkit-photocheck` (photoCheck, qaShot and every other photo path listed in CAMERA-r7b.md) and `playkit-objectcard` (objectCard).

| Part | Mini-program | px at 390 wide | Difference |
|---|---|---|---|
| Backdrop | `playkit-photocheck/index.wxss:16` `.pc__dim`; `playkit-objectcard/index.wxss:9` `.oc__dim` — `rgba(6,8,18,.9)` | | none |
| Viewfinder | `photocheck/index.wxss:28` `.pc__pop`: `left/right:27rpx; top:calc(--pc-top + 4rpx); height:min(56%,904rpx); border-radius:65rpx; overflow:hidden` · `objectcard/index.wxss:26` `.oc__vf`: same, inside `.oc__sheet` | 14 / 362×470 / radius 33.8 | Size and radius match. Top: the prototype's "96px" is the mock's status bar + capsule row; the mini-program uses the real capsule (`capsuleSafeTop()` = capsule bottom + 8px, `photocheck/index.js:36`). **objectCard sat 6px lower than photoCheck** (`top:16rpx` vs `4rpx` after the same capsule offset). |
| **Live camera clip** | `photocheck/index.wxml:28` `<camera class="pc__cam">` is a child of `.pc__pv` (`index.wxss:32`, no clipping); the rounded clip is one level up on `.pc__pop`, which also carries `will-change:transform` and the drop spring's inline `transform` | | **The camera's own parent does not clip.** The pattern that is proven in production (`subpackageP3/pages/stamp-camera/index/index.wxss:7-9`, also objectCard's `.oc__vf` → `.oc__live`) puts `border-radius` + `overflow:hidden` on the camera's direct parent. With the clip only on a transformed grandparent, a same-layer native camera can show square corners. Most likely cause of "should be … with rounded corners". |
| Corner marks | `photocheck:48` `.pc__c`, `objectcard:46` `.oc__c`: `12% / 22% / 18%`, arms 42×4rpx, .85 | 22×2 | none |
| Label | `photocheck:59`, `objectcard:49`: bottom 31rpx, 12rpx 23rpx, `rgba(0,0,0,.55)` | bottom 16 | none |
| Title, close | `photocheck:63, 66`, `objectcard:51, 53`: top 35rpx left 38rpx right 127rpx; ✕ 88rpx at 23rpx/23rpx | 18 / 20 / 66; 46 at 12/12 | ✕ is 46px, prototype 44 (hit-area gate needs 88rpx). |
| Bottom box, row | `photocheck:73, 86`: `padding:0 42rpx calc(54rpx + safe-bottom)`, row `min-height:162rpx`, gap 19rpx · `objectcard:63` | 22 / 28 / 84 / 10 | none |
| Shutter | `photocheck:92-93`, `objectcard:77, 80`: 138rpx, ring 8rpx, core 108rpx | 71.8 / 4.2 / 56.2 | none |
| 从相册选 | `photocheck:88`, `objectcard:69` | 14px/600 underlined, white .88 | none |
| 跳过拍照 | `photocheck/index.wxml:83` | | Prototype always shows it. Mini-program shows it only on a record-only stop after the camera was refused (server contract: a reviewed stop cannot be skipped). Intentional, recorded in kitsB / CAMERA-r7b. |
| Task line colour | `photocheck:78` `--gk-mute`; `objectcard:58` `rgba(255,255,255,.82)` | | objectCard uses one white for every look; prototype is per look. Colour only, left for the look lane. |

In DevTools there is no camera: both kits show a placeholder icon in the card (`pages/playkit/utils/live-cam.js`), so the rounded clip of the **live** camera can only be confirmed on a phone.

### 2.3 Fix (`proto/pop-cam-1210-2`)

| File | Change |
|---|---|
| `playkit-photocheck/index.wxss` `.pc__pv`, `.pc__cam` | The camera's direct parent clips: `.pc__pv { overflow:hidden; border-radius:65rpx }`; `.pc__cam { display:block }` (same as stamp-camera). The outer card keeps its own radius, shadow and drop spring. |
| `playkit-objectcard/index.wxss` `.oc__vf`, `.oc__req--why` | `top:16rpx → 4rpx` so both kits put the viewfinder at the same height (capsule bottom + 8px + 4rpx). |

Test: `tests/unit/pop-cam-1210-camera-geometry.test.js` pins, for both kits, every value in the table above against the prototype's px (rpx × 390/750, tolerance 0.5px), that `<camera>` is a direct child of an element with `overflow:hidden` + the 34px radius, and that the two kits share the same top.

### 2.4 Still open

| Item | Why |
|---|---|
| Rounded clip of the live camera on iOS and Android | Cannot be seen in DevTools or in the cloud. Needs one look on each platform. |
| Roam POI arrival photo (`subpackageMember/components/cy/scene-roam-poi-detail`) still opens the system camera | Recorded in CAMERA-r7b.md; its recovery contract is built on the native picker. |
| Roam free-footprint camera (`subpackageRoam/components/cy/proto-cam`: 677rpx high, radius 42rpx) and the stamp camera | Different prototype screens (`camPanel`), not photo kits. Not changed. |

---

## 3. Harness (`chengyinhub-xcx/scripts/_shot_states.js`)

```bash
cd chengyinhub-xcx
# every centred pop, on the 5 official themes
STATES=pops node scripts/_shot_states.js
# every centred pop × the 4 looks (synthetic topic, default palette)
MODE=looks LOOK=4 STATES=pops node scripts/_shot_states.js
# every photo kit × the 4 looks
MODE=games LOOK=4 GAMES=photo PHASES=start node scripts/_shot_states.js
# game pops (branch pop, accusation)
MODE=games LOOK=4 GAMES=pops PHASES=start node scripts/_shot_states.js
```

- `STATES=pops` = `greet, leaveConfirm, hintPop, charCard, introCard` (existing) + four new states that open real page code: `chapters` (chapter list), `kitStart` (first story-game entry through `openKitStart`), `storyTasks` (`openStoryTasks`), `confirm` (`#cy-modal-host.open`). `STATES=all` is unchanged.
- `GAMES=photo` = `photoCheck, qaShot, objectCard`; `GAMES=pops` = `branch, accusation`.
- `LOOK` accepts a comma list, or `LOOK=4` for the four looks; `MODE=looks` honours `LOOK` too (default is still the 4×5 matrix).
- **Geometry probe**: after each screenshot the manifest entry gets `geom`: for every centred pop and viewfinder part on screen, its box, the four margins, and `dx` / `dy` = card centre minus screen centre (`dy < 0` = too high). It uses `SelectorQuery` with `>>>` to reach into components. A state that cannot open (single-chapter theme, photo stop, no extended tasks) says so in `notes`.

None of this was run against DevTools from the cloud; `--plan` and the pure functions are unit-tested.

## 4. Checks

See the PR descriptions for the test, lint and package-size results of each branch.
