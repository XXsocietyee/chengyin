# GATES motion: route fly-in against the prototype, frame by frame

Branch `proto/gates-motion-1209`, built on #146 (`c50acd89`, the `arrify()` fix that makes the plane build). Lead routine "gates route motion", items 1–5.

## How it was measured

- **Prototype:** `prototype/web/mp.html` in headless Chromium, with WebGL through SwiftShader so MapLibre renders.
  - Event times come from Playwright's virtual clock plus a MutationObserver on the `.vmop` classes, the curtain, the counter, the flag and the card. Script: `docs/handoff/proto-parity-1208/tools/proto-fly-events.js <gameIndex>` (needs Playwright and the prototype worktree; `PROTO_DIR` overrides its path).
  - Polling state every 40 ms under the virtual clock skews time: each `evaluate` lets extra frames run. Screenshots under the virtual clock also show a stale MapLibre canvas. So event times come from the observer, and images come from a real-time run that logs the camera on every frame and pairs each screenshot with the camera painted in it.
- **Mini-program:** `pages/play/utils/route-fly.js` `timeline(L).frameAt(t)` on the same baked layout (`assets/xfer-20261207/maps/<id>.json`; the prototype's `vmLayout` gives the identical overview camera, `x 974.7 y 920.3 s 0.3242`).
- **Projection:** the same camera is fed to an HTML stand-in of the component's CSS 3D (`.m3` › `.m3__cam` › `.m3__plane` with the baked image), and the result is compared with the prototype screenshot.

## 1 · Opening timeline (`vmOpening`): events, ms from curtain off

The prototype's curtain-off time depends on MapLibre load (446–552 ms after `showRoute`). The mini-program uses `T_LOAD + 250` = 417 ms in shots and the real image load on a phone. After that, everything is deterministic.

| route (id) | first stop lit (proto / mp) | finish flag | route card |
|---|---|---|---|
| 一猫三主 9914601 | 1958 / 1932 | 4966 / 4950 | 6996 / 6980 |
| 迟到情书 9913301 | 1910 / 1898 | 4534 / 4502 | 6564 / 6532 |
| 七封信 9913601 | 2118 / 2098 | 6470 / 6454 | 8500 / 8484 |
| 爷爷的画 9914001 | 1926 / 1898 | 4534 / 4502 | 6564 / 6532 |
| 旧物罢工 9914301 | 2006 / 1982 | 5318 / 5306 | 7348 / 7336 |

Every event is within 32 ms, about two frames. The camera formulas are the prototype's own:
- spiral `turns −1.1π` with radius `110/s`;
- smootherstep over SP 2400;
- descent to `s 1.25`, `tilt 56·smoothstep`;
- ride RIDE = `clamp(total/420 s, 3.2–6 s)` with 900 ms acceleration and 700 ms deceleration;
- heading follow `1−e^(−2.2dt)`, `−3dt` after the spiral;
- pull-up tween 1200 ms `io3` to the overview.

The test `route-fly-motion-1209` pins these times (±50 ms).

Phase table (prototype source → mini-program, all with the same values):

| phase | prototype | mini-program |
|---|---|---|
| black curtain | `.op2__black` 1.2 s `cubic-bezier(.4,0,.2,1)` (games.css:626 overrides 2.4 s) | `--black` per frame plus `.off` class, same curve |
| descent (spiral + tilt) | vmap.js:184–196, SP 2400, R0 = 0.55·SP | `timeline()` integrator, 60 fps steps |
| counter `n / N 关` | `.m3lv` in with the curtain (opacity .3 s ease, y .4 s `(.2,.9,.3,1)`), bump .45 s `(.3,1.6,.4,1)` per stop, out 900 ms after the ride | `lv` / `lvBump` |
| stop lit | `.on` + `.m3pass` 300 ms, `m3pop` .6 s `(.3,1.7,.45,1)` .4→1.2→1 | `pin[i].sc`, `pass` |
| finish | flag `.on` at the end of the ride, cloth `m3wave` 1 s alternate | `--fsk` / `--fsx` per frame |
| pull-up | `tween(ov, 1200, io3)` | same |
| sweep | `m3-done` → `route-sweep` gradient 1250 ms `io3`, stops re-pop at 70 ms stagger | `sweep`, `tweenEnd + i·70` |
| card | `.op2__popw.on`: opacity .7 s, transform .9 s `(.2,.9,.25,1)`, blur 8→0; stat tiles `gkIn` .6 s at 80 ms stagger | `card`, `--g{i}*` |

## 2 · Projection: the one real difference (fixed in this branch)

The prototype's opening and legs run on `VMap`, a MapLibre camera. They don't use the raster `Map3D`, whose `.m3` has `perspective: 820px` with its origin at 30% (games.css:334). The mini-program had ported the raster values. MapLibre's field of view is 36.87°, so the camera sits 1.5 × the screen height from the centre (1266 px on 844). Its vanishing point is the padded centre, which is the follow point: 60% in the opening, 52% in legs.

`shots/gates-motion/projection-same-camera.jpg` is a real-time capture with the prototype's painted camera fed to both variants. 820 / 30% is visibly more zoomed in and steeper; 1.5 H / 60% matches the curve shape, where the route leaves the screen and the horizon height.

The fix:
- `.m3 { perspective: var(--pd); perspective-origin: 50% 60% }`, with `.is-leg` at 52%.
- `--pd = 1.5 × windowHeight`, written once in `_build`.
- The marker counter-scale uses the same distance.

## 3 · Slow motion

`getApp().globalData.motionScale = N` makes the component run N× slower: timeline time = real elapsed time ÷ N. This covers the opening and legs, the image-wait fallback, and skip (`_seekTo`). It matches lane MOTION-POP's hook.

## Decisions for the lead

- **Clouds.** The prototype's vector opening never adds `.m3-falling`, and `.m3cloud` defaults to `opacity: 0`, so the rendered prototype shows no clouds. Only the raster fallback `themeOpening` (map3d.js:63) runs the 3.2 s cloud zoom. The mini-program plays the clouds unless the look sets `intro: OFF`. To be frame-identical, the default should be no clouds. This branch doesn't change it, because the look option exists and would then do nothing. Decide whether the clouds go, or whether `intro: ON` keeps them as a creator choice.

## 4 · Legs and the chapter-end map

`leaveChapter` (core.js:344) calls `showRoute()` → `chapterLeg` → `vmLeg`. The chapter-end map *is* the leg screen, so it uses the same component and the same `arrify()` fix from #146.

Leg events for 旧物罢工, stop 2 → 3 (prototype `S.ci = 1`, `S.si = 2`):
- prototype: map ready 288, ETA bar in 638 (ready + 350), route card up 3342 → **2704 ms** from ETA to card;
- mini-program `legTimeline`: ETA in 352, card 3052 → **2700 ms**.

The leg camera uses the prototype's formulas: start low at `s 1.3`, `tilt 55`, behind you; ride with `io3`; heading follow `1−e^(−3.2dt)`; push in to `s 1.7`, `tilt 46` over 1100 ms. Its projection is the same fix, with the vanishing point at 52%.

## 5 · Route line per look (prototype `vmStyle` → `.seg--*`)

| layer | prototype | mini-program |
|---|---|---|
| unwalked base | 4.5 px, `dasharray [.2, 2.2]` with round caps (dots of 4.5 every 10.8), white .34 on dark / ink .34 on light, **always visible** in the vector opening | same dots, always visible |
| lit | 6 px, the look's accent (`--acc` → `--glow`) | same |
| glow | 16 px, blur 9, .65, dark only | **fixed:** box-shadow spread 3 → 5 (6 + 2×5 = 16), blur 9, .65; none on light |
| sweep | 8 px band: transparent → accent at 86% → white tip, sliding `−2%…108%` over 1250 ms `io3` | **fixed:** was a solid white band; now the same gradient over the whole band, offset per segment |
| pins / start / flag / walker | games.css:360–377 (24 px grey pin, accent when lit, `m3pass` blue ring 300 ms, next stop 30 px red; flag 30×46 chequered, cloth `m3wave`) | ported 1:1 earlier, unchanged |

## Still open (next PRs)

- A look-by-look visual strip (stardust / paper / survival / cyber, light and dark) once the lead's DevTools frame strips are available.

## r9: answers to the lead's DevTools batch check (#146 + #180)

| # | report | finding | change |
|---|---|---|---|
| 1a | the route is a blurred yellow smear | MapLibre `line-blur` softens *inside* the 16 px line width. The CSS `box-shadow` grows outward, so 6 + 2×5 spread + 2×9 blur ≈ 34 px of haze. | glow = `box-shadow: 0 0 5px/s 0`, about 16 px total, soft |
| 1b | counter `/ 9` on chidao where the prototype says `/ 10`, and 1.46 km on jiuwu | Both point to the **coordinate fallback layout**: the baked manifest didn't load in that run. chidao's manifest has 12 stop points (start + 10 pins + finish → `/ 10`, the prototype's count). The fallback has 11 (the first stop becomes the start → `/ 9`). | Diagnostic: `getCurrentPages().pop()._flyWhy` (the `wx.request` errMsg or the status code). With the manifest loaded, the count is the prototype's. |
| 1c | counter missing mid-flight / `9 / 9` at "the same moment" as the prototype's `0 / 10` | With the same layout, events match the prototype within 32 ms on all 5 routes (§1). `9 / 9` means the timeline was already past the end of the ride. The harness's `fly-mid` = fly shown + 3 s, but the timeline starts after the map image loads (or after 2.5 s), so the elapsed time differs. | Needs the frame time: `selectComponent('#routeFly')._now()` at the shot |
| 2 | red "teardrop" pins on Paper | A lit pin takes the look's accent (`.m3__mk--stop.on .m3pin{background:var(--glow)}`), which is red on Paper. The prototype's grey circles are *unlit* pins (its frame was at `0 / 10`). The shapes are the prototype's 24 px circles. | Needs a frame at the same timeline time to compare shapes |
| 3 | back button over the fly-in | The prototype's fly-in has only the capsule. The preview back button (`preview-back`) stayed visible; production `rd-back` is under the fly layer (z 106 < 133). | `preview-back` takes the gate's fade-out class while `routeFly.show` |
| 4 | the prototype card for jiuwu has no stats | The prototype card **does** have stats (`introCard`, map.js:142). A real-time capture shows `1.77 公里 / 60 分钟 / 8 站 / 7 个玩法`. The empty band in the reference sheet is the stat tiles' `gkIn .6s both` caught at frame 0 by the frozen clock. The mini-program's `1.46 / … / 2` differ only because of the fallback layout (km) and the fixture's game configs (2 game kinds vs 7). | none |
