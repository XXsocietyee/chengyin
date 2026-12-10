# MAP-OPEN audit (2026-12-10): what the player sees when a map opens or changes

Reference: `origin/design/prototype-web` `prototype/web/mp.html`. All five official prototype themes run the **vector** map (`vmOpening` / `vmLeg`, mp.html:6665-6909). The raster `themeOpening` / `chapterLeg` (mp.html:6583-6662) only runs when MapLibre or WebGL is missing, so it is not the reference. Later CSS overrides win, so each value below is the one the browser actually computes. These rules matter:

- `mp.html:2276-2277` "route pins: stand on the line (bottom touches the point), larger and easy to read" (`!important`, last in the cascade)
- `mp.html:1999` `.op2__black{transition-duration:1.2s!important}`
- `mp.html:3219-3229` the vmap block

Mini-program files:

- `chengyinhub-xcx/pages/play/components/route-fly/index.{js,wxml,wxss}` (opening flight and chapter leg)
- `pages/play/utils/route-fly.js` (timeline as pure functions of t)
- `pages/play/utils/play-fly.js` (callers, map pop-up data)
- `pages/play/components/map-popup` (map pop-up)
- `pages/play/utils/flat-map.js` (radar and pop-up map)

## How the reference was measured

`scratchpad probe.js` loads mp.html in headless Chromium (SwiftShader WebGL, so MapLibre really draws) at 390×844 with loopback-only network. For each look it runs `themeOpening()`, then sets `S.ci=1` and runs `chapterLeg()`. Every 200 ms it reads computed styles and `getBoundingClientRect` of `.m3__mk--stop > .m3pin`, `.m3lv`, `.m3cloud`, `.op2__black`, `.m3eta` and `.vm__attr`, plus the MapLibre zoom, pitch and bearing. The looks map to themes like this: STARDUST = 一猫三主 9914601, PAPER = 迟到情书 9913301, SURVIVAL = 爷爷的画 9914001, CYBER = 旧物罢工 9914301.

Frames are in [`map-open/`](map-open/). Each file is per look:

| File | What it shows |
|---|---|
| `proto-<look>-open.jpg` | Opening, real time, t = 0.1–8.6 s |
| `proto-<look>-open-slow.jpg` | Opening at ×6 slow motion, 150 ms of virtual time per frame (black lift, spiral, first pins) |
| `proto-<look>-leg.jpg` | Chapter-2 leg, t = 0.06–4.3 s |
| `proto-<look>-open-ride.jpg`, `-open-card.jpg`, `-leg-card.jpg` | Full-size stills |
| `proto-<look>-popup.jpg` | Toolbar map pop-up (`mapPopup()`) |

Measured facts these items rely on (identical in all 4 looks):

- Every stop pin is a 30×30 screen-space box whose bottom edge is 4 px below the route point. This holds at every camera pitch from 0 to 56°, because a MapLibre Marker never tilts or shrinks.
- `.m3cloud` opacity is 0 at every sample. `vmOpening` never adds `m3-falling`.
- In the leg, `.m3__haze` stays at 1 until about 2.5 s, then reaches 0 at 3.6 s (`m3haze`).
- In the leg, `.vm__attr` sits at `top:100px`. In the opening it sits at the bottom.
- The next-stop pin is `rgb(255,59,48)` with shadow `#fff 0 0 0 3px, rgba(0,0,0,.5) 0 6px 14px`. It has no red halo.

## Mini-program frames from this branch

There's no DevTools in the cloud, so `scratchpad mpframe/render.js` mounts the real `route-fly` component in Node, takes the per-frame data it writes (`vars`, `cam`, `segs`, `pins`, `pinState`, ...), and lays it into the component's own WXSS and WXML structure. It then screenshots that in Chromium at 390×844, using the repo's baked base images (`assets/xfer-20261207/maps/<id>-<kind>.jpg`). Results are in `map-open/mp-<look>-open.jpg` and `map-open/mp-<look>-leg.jpg`. These frames are not DevTools frames. They show only the layout and timing the component asks for. The lead still checks every item in DevTools.

The frame check found one bug that the contract tests had missed. An extra `position:relative` on `.m3pin` pushed the pin back into normal flow, so it hung below the point. After the fix, every leg pin box is exactly point − (15, 26) and 30×30. That is the same number measured on the prototype (box top = point.y − 26, so the bottom edge is 4 px below the point).

## Item table

Status: **MATCH** = same behaviour and value. **DIFF** = present but different. **MISSING** = the prototype has it and the mini-program does not. **KEPT** = deliberately different by an earlier owner decision; not changed here, listed so the lead can see it.

### Opening flight (`vmOpening` ↔ route-fly)

| # | Prototype (mp.html) | Mini-program (file:line) | Status |
|---|---|---|---|
| O1 | First frame is black: `.op2__black` opacity 1, z 4 (1591) | animation path: `op2__black` `--black` 1 (route-fly wxss `.op2__black`) | MATCH |
| O1v | — (the fly video is a recording of the prototype opening, so its first frame is black) | video path: `_vStart` sets `blackOff:true` at once, so the navy `.m3` background shows with no plane until the poster loads. On `_vFail` the black comes back (`blackOff:false`, empty `--black` means 1), so the screen goes navy, then black, then map | **DIFF → fixed** |
| O2 | Black lifts 250 ms after map load (or 2.5 s), 1.2 s `cubic-bezier(.4,0,.2,1)` (6843, 1999) | `RF.T_WAIT` 250, `BLACK_MS` 1200, `EASE_BLACK` | MATCH |
| O3 | No clouds: `vmOpening` never adds `m3-falling`, so `.m3cloud` stays at opacity 0 (measured) | clouds go from 0.9 to 0 and scale 1 to 2.6 over 3.2 s unless the look has `intro:'OFF'` (`timeline` `st.cloud`, wxml `.m3cloud`) | **DIFF → KEPT, needs owner call**: the editor offers 「开场云层 开/关」 (default 开), so removing the clouds would make that option do nothing |
| O4 | `.m3lv` shows at black lift: opacity .3 s, transform .4 s `cubic-bezier(.2,.9,.3,1)`, top 104 px; hides 900 ms after arrival | `timeline` `st.lv` | MATCH |
| O4b | Count bump: `lvBump` .45 s `cubic-bezier(.3,1.6,.4,1)`, scale **1.5 → 1** (2255-2256) | `bumpScale`: 1 → 1.35 → 1 with `(.3,1.7,.45,1)` | **DIFF → fixed** |
| O4c (lead DevTools 12-10) | When the ride ends the count is set to N / N, `.m3lv` loses `on` 900 ms later (opacity .3 s), and the card comes at +2030 ms, so the counter is gone before the card | the lead's frames show the card up with 「0 / 7 关」 (「0 / 10」 on 迟到情书) and the plane at native scale, avatar at the start, grey pins. Two paths showed the card without ever rendering a frame: the 15 s watchdog (`vars:''`) and the fly-video end (`_vCard` writes only card vars; the plane was never drawn) | **DIFF → fixed**: both paths first render the timeline's end frame (overview, pins lit, N / N faded) and lay the card vars over it; `.m3lv` also isn't rendered while the card is up. Second round (the lead's DevTools check of 4fc58f0 still showed 「0 / N」): the counter was in the **fly video's pixels**. When the clip ends, a paused native `<video>` falls back to its poster, which is the clip's first frame: start, grey pins, 「0 / N 关」. Now, when the clip ends or under reduced motion, the video and poster are removed and the live plane's end frame shows under the card. The skip path also ends at N / N and fades. Test "O4c" covers played, skipped, video, reduced-motion and watchdog |
| O5 | Spiral and ride in one move: SP 2400, ride starts at .55·SP, RIDE clamp(total/420 s, 3.2–6 s), ACC 900 / DEC 700, turns −1.1π, tilt 56·smoothstep, rotation follows heading with 1−e^(−2.2dt) | `RF.timeline` integrate() | MATCH |
| O6 | MapLibre camera: fov 36.87°, followed point at 60 % (leg 52 %) | perspective 1.5×H, origin 50 % 60 % / 52 % | MATCH |
| O7 | Route: dotted base `.34` alpha, lit 6 px, glow 16 px blur 9 (dark only), sweep band `vmGrad` | `.seg--base/--lit/--sweep` | MATCH (r9) |
| O8 | **Stop pins**: screen-space DOM markers (MapLibre Marker). 30×30, bottom 4 px below the point (`margin-bottom:-4px`), white ring 3 px + `0 6px 14px rgba(0,0,0,.5)`, 14 px label (2276-2277). Never tilted, never shrunk, never hidden by the ground | billboards inside the 3D plane: 24×24, `--mb:2px` (bottom 2 px *above* the point), ring 2.5 px, 11.5 px label. Depth is undone by `--k` per pin. Upright in 3D, so any part below the point goes into the ground (owner screenshot (c); 0491fd51 raised them to stop that) | **DIFF → fixed** |
| O9 | Pass flash 300 ms: background `#2D8CFF`, shadow stays as O8 (the `!important` at 2277 beats `.m3pass` 2257), `::after` ring 2 px `rgba(90,184,255,.9)` inset −6 px, scale .6 → 2.4, opacity 1 → 0, .3 s ease-out | blue plus two big glow shadows, no ring | **DIFF → fixed** |
| O10 | Pin pop on pass `m3pop` .6 s (.4 → 1.2 → 1, `cubic-bezier(.3,1.7,.45,1)`); after pull-up all pins pop again 70 ms apart | `popScale`, `tweenEnd + i*70` | MATCH |
| O11 | Start marker: ring dot 18 px + 起点 label, bottom 9 px below the point | billboard in the plane | **DIFF → fixed** (same screen-space marker layer as O8) |
| O12 | Finish flag: only the **cloth** waves (`.m3flag__cloth`, origin 3 px 12 px, view-box), `m3wave` 1 s **ease-in-out** alternate, skewY −5° → 4°, scaleX .96 → 1; the pole stays still | the whole flag image (pole too) skews, origin 4 px 14 px, ease = quadratic in/out | **DIFF → fixed** |
| O13 | Avatar 「我」: `margin-bottom:22px`, z above the pins | `--mb:40px`, drawn under start, pins and flag | **KEPT** (owner 12-10: the avatar must never cover a stop number; `legcard-1210.test.js`) |
| O14 | Haptics: `vibrate(8)` per pin passed; on arrival `vibrate([10,50,10,50,30])`, then `chime()`, which is `vibrate(10)` at 0 and at 140 ms (owner 12-05: no UI sounds; each new `navigator.vibrate` cancels the pattern) | per pin `wx.vibrateShort light`; arrival: nothing | per pin MATCH · arrival **MISSING → fixed** |
| O15 | Sounds: none (owner 12-05) | none | MATCH |
| O16 | Arrival: pull up to the overview 1200 ms io3, sweep 1250 ms, card at +800 ms (+30 ms) | `tweenEnd`, `SWEEP`, `cardAt` | MATCH |
| O17 | Route card: popw `.7 s / .9 s cubic-bezier(.2,.9,.25,1)`, blur 8 → 0, scrim .28 over .8 s, stats `gkIn` .6 s at 80 ms steps | `cardFrame`, `--g{i}` | MATCH |
| O18 | Tap anywhere skips to the end of the ride | `onSkip` | MATCH |
| O19 | `.vm__attr` `bottom: calc(8px + env(safe-area-inset-bottom))` | `bottom:8px` | **DIFF → fixed** |
| O20 | No confetti on the vector opening | `CF` confetti at `tweenEnd` (#264 "motion: opening confetti", merged by the lead) | **KEPT** (later owner-approved lane) |
| O21 | Reduced motion: skip to the end, 1 ms tween, no sweep | `frameAt(T_END)` | MATCH |
| O22 | Dark/light base per look: `PAL_LIGHT[fam][pal]` (4634) | `_flyKind` by bg/ink luminance | MATCH for all 20 look × palette pairs (checked by script, now a test) |
| O23 | Route colour = `--acc` | `colorsFor(look).a` | MATCH |
| O24 | Street names are MapLibre symbols: `text-keep-upright`, pitch-aligned to the viewport, so they always read upright | street names are baked into the base image, so they turn with the heading-up camera and can be upside down in a leg (see `mp-survival-leg.jpg`) | **DIFF, not fixed (architecture)**: it needs vector label rendering, or a label layer projected like the markers from data the manifests don't carry |

### Chapter leg (`vmLeg` ↔ route-fly `card.leg`)

| # | Prototype | Mini-program | Status |
|---|---|---|---|
| L1 | Start low behind you (s 1.3, tilt 55, heading-up); wait for map load (≤2 s) + 350 ms; ride clamp(d/260 s, 1.6–3.2 s) io3; push in 1100 ms to B (+40/1.7, s 1.7, tilt 46) | `RF.legTimeline` | MATCH |
| L2 | ETA bar `.m3eta` top 112, .5 s / .3 s, metres and minutes count down, `--k` bar | `.m3eta`, `eta` | MATCH |
| L3 | Haze: `.m3--leg .m3__haze{animation:m3haze 3.6s both}` with keyframes 0–70 % at 1 and 100 % at 0 (ease), so the top haze clears from 2.52 s to 3.6 s (measured) | `hz = 1` for the whole leg | **DIFF → fixed** |
| L4 | `.route3 .vm__attr{bottom:auto;top:100px}` | attribution stays at the bottom, under the card | **DIFF → fixed** |
| L5 | Pins as O8; the next pin is red `#FF3B30`, 30 px, same white 3 px ring and drop shadow (no halo: 2277 overrides 1737) | next pin 30 px with a 9 px red halo; other pins 24 px | **DIFF → fixed** |
| L6 (**P0**, lead DevTools frames 12-10) | `.tophd`: back circle and 「<主题> · 第N章」 over the leg (`vmLeg`, raster `chapterLeg` alike); the opening has none | none: the route-fly layer (z 133) covered the page back after the first frame, so the player had no in-page way back and no title | **MISSING → fixed**: the standard `cyb` back (same position as the page back) and a `cyb-t` title at z 134, for the whole leg in all looks; back opens the quit confirmation (`openLeaveConfirm`), which is lifted above the leg (z 135). The opening still shows no header |
| L9 | Avatar during the leg: vector `vmLeg` moves it along the ride (`onStep: map.mv(me, p)`, mp.html:6900) and it ends at B (measured frame `proto-survival-leg-card.jpg`); only the raster fallback `chapterLeg` leaves it at A | moves to B, raised 40 px so it doesn't cover the red pin (owner 12-10) | MATCH with the vector reference (the lead's note cites the raster fallback) |
| L7 | `.rcard` bottom card, 1.1 s rise | standard pop material `.op2__pop.is-leg`, same 1.1 s rise | **KEPT** (owner 12-10, #295) |
| L8 | Card → `chapterGate` | look transition → gate (owner 12-10) | **KEPT** |

### Toolbar map pop-up and radar (`mapPopup`, `storyHud` radar ↔ map-popup, flat-map, play-topbar)

| # | Prototype | Mini-program | Status |
|---|---|---|---|
| P1 | `.sh.neutral` (`.light` on light maps), 342×440 map, 「导航 · 第 N 站」, arrow and turn, 跟随/全段 toggle, metres and ETA, 导航去这里 + 好的 | map-popup | MATCH (MAPSHEET-r7) |
| P2 | Next stop on the flat map: red pin plus a **pulsing ring** (period 1.3 s, radius 10 → 32, alpha 1 → 0) (flatmap `drawMarks` big) | static ring, radius 10, alpha 1, baked into the image | **MISSING → fixed in the pop-up** (a CSS ring over the image at the pin's screen point). The radar keeps the static ring (see "Not fixed here") |
| P3 | Sub line 「进入 <街名>」 from `L.steps` | 「前往 <站名>」 | DIFF, data-limited: the OSS manifests have no street steps. Not fixed (no fake street names) |
| P4 | Turn side from the route geometry at the next step (±14 px, .35 rad) | first heading change > .61 rad | DIFF, data-limited (same cause). Not fixed |
| P5 | The walker glides along the leg (+.0006 per frame), a demo | static at real progress (GPS, else reading progress) | **KEPT** (no simulated movement in the real app) |
| P6 | Radar 132 px, s .55, heading-up, leg + next + you | `FM.radarView` | MATCH |

### Map images and manifests

| # | Check | Result |
|---|---|---|
| T1 | 20 official route manifests (`assets/xfer-20261207/maps/*.json`): stops on the path (≤1 px), stop indices increasing, everything inside W×H, `img.dark` / `img.light` named `<id>-dark.jpg` / `<id>-light.jpg` | all 20 pass (now a unit test) |
| T2 | The same files on OSS (`upload/xfer-20261207/maps/`) and the fly videos (`fly/<id>-<look>.mp4`) | **UNVERIFIED**: this cloud sandbox's proxy refuses the OSS host (403). The lead should check in DevTools |
| T3 | Base image missing or failed: the prototype falls back to the raster or procedural map | `onImgErr` → `fly-street.js` draws the street blocks | MATCH |
| T4 | 15 of 20 manifests have no `flat` image, so the radar and pop-up use the dark/light 3D bake (tools/map-bake README) | as designed | MATCH |

### Other "map opens" surfaces

| # | Surface | Result |
|---|---|---|
| W1 | Walk mode (`openWalk`, walk.js) | has no map in the prototype (arrow, metres, turn text, arrival card). Owned by the flow/walk lanes; nothing map-specific to fix |
| C1 | City / roam map (`pages/roam` entry map) | no counterpart in mp.html (`city.js` is the CYBER look's 3D street backdrop, not a map). N/A |
| X1 | Brief → opening hand-off (prototype `screen()` swap, brief fades over about 150 ms) | owned by the look-transitions lane (#257). Not changed |

## Fixed in this PR, and what proves each one

| # | Change | Proof |
|---|---|---|
| O8 / O11 / L5 | Markers move out of the 3D plane into a screen layer. They are placed with `RF.project` (the same camera as `camCss`) and sit under the haze and edge, like the prototype markers. Pins are 30 px, with the bottom 4 px below the point, a 3 px ring and drop shadow, and 14 px labels. The next pin is red with no halo | `map-open-1210.test.js` "O8 …" ×4: projection equals the CSS 4×4 matrices (error < 1e-6); in Chromium it equals `getBoundingClientRect` of the CSS-3D point to 0.045 px; the vars written each frame equal the projection; template and CSS values. Frames `mp-*-leg.jpg`: pin box = point − (15, 26), the same as the prototype |
| O9 | Pass: blue background only, plus the `passRing` ring (scale .6 → 2.4, opacity 1 → 0, .3 s ease-out) | test "O9" |
| O4b | `lvBump`: 1.5 → 1 with `(.3,1.6,.4,1)` | test "O4b" |
| O12 | Only the flag cloth waves, ease-in-out, origin 3 px 12 px, starting when the flag lights | test "O12" |
| O14 | Arrival: two light taps 140 ms apart; none in screenshots or with reduced motion | test "O14" |
| L3 | Leg haze holds at 1 until 2.52 s, then eases to 0 at 3.6 s | test "L3" |
| O19 / L4 | Attribution sits above the safe area in the opening and at top 100 px in the leg | test "O19 / L4" |
| O1v | Video path: the black stays until the clip actually plays; falling back to the animation starts from black (no navy frame, no second black) | test "O1v" |
| P2 | Map pop-up: a pulsing ring over the next stop (1.3 s linear, radius 10 → 32, 2 px, alpha 1 → 0). It is a radial gradient driven by `background-size`, so the stroke stays 2 px. With reduced motion it stops at the first ring. The keyframes slot comes from the unused `@keyframes r-go` in `pages/roam`, so the keyframes ratchet stays at 105 | test "P2" |
| T1 / O22 | Locked: the 20 manifests are valid, and dark/light per look matches `PAL_LIGHT` | tests "T1", "O22" |

All 12 fix tests fail against master's source and pass on this branch (negative control: master's source files with this branch's tests).

## Not fixed here (needs a decision or data)

- **O3 clouds**: the prototype's vector opening has none. The mini-program shows them because the editor has an option 「开场云层」 (default 开). Either drop the clouds and the option, or keep both.
- **O20 confetti**: the prototype's vector opening has none. It was added by #264 (owner-approved motion lane).
- **P3 / P4 street names and turn side**: the manifests have no street steps.
- **O24 upright street labels**: baked images can't do this; see above.
- **Radar pulse**: the radar is a 132 px baked image in the page (no free keyframes slot there). It keeps the static first ring.
- **T2 OSS reachability**: not reachable from this sandbox. Check it in DevTools.
