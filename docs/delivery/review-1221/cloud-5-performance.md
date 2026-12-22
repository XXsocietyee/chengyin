# city-review-5 · 性能审查（城市定向 pages/play + pages/playkit）

Review date: 2026-12-21. Scope: read-only review of `origin/r16-z25` @ `84a0ff43` (Skyline on pages/play), compared against `origin/master` @ `8026a0c9` (WebView). **[LIVE]** means the same code is on master. No fixes are included.

## Executive summary (10 lines)

1. **Package size.** The total est is 18,916,879 B against a ratchet of 18,920,055 B, leaving **3,176 B**. The main package is 1,988,187 B against 1,996,800 B (8.4 KB left). pages/play is 1,963,977 B against 1,996,800 B (32.8 KB left). Most of the size is media that has nothing to do with the route: `subpackagePass/frames` (1,603 KB) and `pages/templatedetail/art` (1,582 KB). Moving those two to the CDN frees about 3.1 MB of headroom.
2. **Biggest per-frame cost (P0, [LIVE]).** The night-city "decode" effect (`play-look.js:237-255`) resends the whole `chars[]` array of a paragraph every 36 ms. That is about 28 setData calls a second and **about 1 MB of serialized data per 120-character paragraph** (O(n²)). It does not stop in onHide.
3. **Kits taking about 5 s (P0, [LIVE]).** The code itself measures this (`index.wxml:331`). It is a serial wait: the player stops scrolling, then a SelectorQuery, then the look transition (600 ms), then `POST /api/play/advanced/start` (12 s timeout plus one retry), and only then `setData playKit`. Nothing is requested in advance.
4. **Memory growth (P0, [LIVE]).** `chapterPrior` keeps every earlier chapter, with all its images, albums (each image decoded twice for the mirror) and completion cards, in the same Skyline list. It has no cap. On every rebuild it is diffed with a full `JSON.stringify` and resent whole. `play-memory` drops the prior-chapter images only at level ≥ 10.
5. **Fly-over jank (P1).** The camera already runs on a worklet (`fly-sky.js:78-88`), which is correct. The likely jank comes from three things: a 50 ms JS `_state` setData loop running in parallel, `backdrop-filter: blur(12–22px)` and `filter: blur` on layers above a moving 3D camera (`route-fly/index.wxss:64/101/116`), and **no low-end degradation** (`liteDevice` is not passed into route-fly).
6. **Large payloads:** the full-screen sky is baked as a **base64 JPEG** into `storyIntro.bg` (`play-fly.js:167`), about 100–300 KB going through the bridge. `fmTrail` resends a polyline of up to 4,000 points every 3 s while the chapter screen is open (`index.js:5979`). `chapterParas`, `nodes` and `fmPolyline` are also resent whole.
7. **Timers and listeners:** `chapter-flip` (a 100 ms canvas idle loop plus DeviceMotion), `walk-player` (setInterval), `xmas-finale` (snow), `objectcard`, `album-glass` and `medal-screen` are only cleaned up in `detached` and have no `pageLifetimes.hide`. The story-sky IntersectionObserver is only disconnected in onUnload. `_fxTimers` is only ever appended to.
8. **First-open critical path:** the full-screen loader waits for `loading || !kitReady || bootHold`. `kitReady` depends on the playkit subpackage `require.async`, which retries 3 × 800 ms. The `preloadRule` only fires after pages/play has already opened, and it pulls playkit and roam together (est 1,919 KB, close to the 2 MB preload quota). roam is only used by 7 rare components.
9. **Weak network and offline:** orienteering mode (mode 1) has **no local cache** of nodes or chapters, so offline it shows "加载失败". Kit images do not go through `img.fit` resizing, and only 2 of about 85 `<image>` tags in playkit have `lazy-load`. A kit cannot be opened at all while offline (`/advanced/start` needs the network).
10. **Top 3 by value for effort:** (1) change decode to a path update or pure CSS/WXS (S); (2) send `/advanced/start` ahead of time when the player reaches a station or the game line comes close (M); (3) cap prior chapters at 1–2 and drop their images (M). The full list is in "Top 10" at the end.

### Official documentation used

Note: in this cloud session the network policy does not allow `developers.weixin.qq.com` (DNS refused), so I could not re-fetch the docs this time. The citations below are the official pages; the quotes are the ones already recorded in this repository's code comments and docs (for example `fly-sky.js:10-11`, `play-memory.js:3-6`, and the `scripts/baselines/package-size.json` note). They are quoted from earlier fetches, not re-checked today. **Before acting, confirm the wording against the official pages once the network allows it.**

- D1 · Runtime performance, setData: `developers.weixin.qq.com/miniprogram/dev/framework/performance/tips/runtime_setData.html`. Main points: only put data that rendering needs into data; avoid frequent calls; merge calls; use path updates for lists; keep each call small. "At most 20 calls per second" and "1024 KB per call" are figures widely quoted by third-party sources; the official page should be the reference.
- D2 · Runtime memory: `…/performance/tips/runtime_memory.html` (cited at `play-memory.js:4-5`): release rebuildable resources such as images and canvases promptly, otherwise the system may reclaim the mini program.
- D3 · `wx.onMemoryWarning`: `…/api/device/memory/wx.onMemoryWarning.html`. On Android, level 5/10/15 = TRIM_MEMORY_RUNNING_MODERATE/LOW/CRITICAL.
- D4 · Skyline worklet animation: `…/framework/runtime/skyline/worklet.html` (cited at `fly-sky.js:10-11`): "the updater runs again when a sharedValue it depends on changes"; worklet animation is only available in Skyline mode.
- D5 · Skyline scroll containers and on-demand rendering: `…/framework/runtime/skyline/scroll-container.html` and `…/component/scroll-view.html`. A `type="list"` scroll-view only renders on demand when list items are its **direct children**; style sharing needs `list-item`.
- D6 · Skyline migration best practices and compatibility: `…/runtime/skyline/migration/best-practice.html` and `…/migration/compatibility.html` (cited at `route-fly/index.js:227`: Skyline does not support the component `animate`).
- D7 · Subpackages and preloading: `…/framework/subpackages.html` and `…/subpackages/preload.html`. The preloaded subpackages of one page share a 2 MB quota.
- D8 · Image component: `…/component/image.html` (`lazy-load`, `webp`).

---

## Measured data (computed from the r16-z25 tree with `scripts/lib/package-graph.js`)

| Package | raw | est | Limit / ratchet | Left |
|---|---:|---:|---:|---:|
| Total (est) | 25,386.6 KB | **18,916,879 B** | 18,920,055 B | **3,176 B** |
| MAIN | 3,018.0 KB | 1,988,187 B | 1,996,800 B | 8,613 B |
| pages/play | 2,926.6 KB | 1,963,977 B | 1,996,800 B | 32,823 B |
| pages/playkit | 2,113.2 KB | 1,239,232 B | 1,996,800 B | ~740 KB |
| (master) pages/play | 2,910.3 KB | 1,925.0 KB | 1,950 KB | 25 KB |

**Media weight per package (shipped)**

| Package | Files | Bytes | Notes |
|---|---:|---:|---|
| subpackagePass | 26 | 1,603.4 KB | `frames/key-intro-*` / `key-idle-*` webp image sequences; the largest frame is 115 KB |
| pages/templatedetail | 148 | 1,582.5 KB | `art/covers` 1.4 MB (45 jpg, 20 of them > 30 KB; e.g. `city-camera.jpg` is 600×384 at 69.9 KB) |
| pages/topic | 144 | 540.7 KB | jpg 457 KB |
| subpackageRoam | 11 | 298.8 KB | |
| MAIN | 111 | 250.3 KB | `empty_state_figure.svg` 44.7 KB and `route_city_cover.png` 25.5 KB sit in the main package |
| subpackageP3 | 19 | 225.3 KB | **all PNG; webp q80 is 46 KB (−178 KB)** |
| subpackageMember | 59 | 178.9 KB | PNG 127 KB → webp 53 KB (−73 KB) |
| pages/play | 7 | 90.0 KB | 3 × 29.3 KB mp3 (`audio/merchant-games/rhythm-*`) |

Converting losslessly in place to webp q80 (estimated with PIL, no CDN): templatedetail −193 KB, topic −62 KB, club −42 KB, merchant −29 KB, P3 −178 KB, Member −73 KB, main images/ −34 KB. **Total about −611 KB.**

Duplicate media (identical md5): 20 `tags/*.svg` files are copied across merchant, club and Member; `mer1.jpg` appears in 5 copies (17 KB each). These are small (about 100 KB) but are pure duplication.

**pages/play code shape:** `index.js` is 672,048 B and 10,769 lines with **510 `setData(` calls** (284 of them path updates). `index.wxml` is 229,877 B with 402 `wx:if` and 47 `<image>`. `index.wxss` is 285,987 B. `index.json` registers **117 components** (64 cross-package from playkit, 7 from roam) and 75 placeholders.

---

## P0

### P0-1 The decode effect resends the whole chars array every 36 ms [LIVE]
- **Where:** `chengyinhub-xcx/pages/play/utils/play-look.js:237-255` (`_decodeLine`). The setData is at `:249`; the next tick is at `:252`.
- **Player effect:** while a paragraph decodes under the night-city look, scrolling and taps stutter and the phone heats up. A real-device test had already recorded "one chapter = 5,899 character nodes, 160 ms per setData, the screen did not respond to taps" (`play-look.js:35`). The budget cap (`CHAR_FX_BUDGET = 400`) only reduces the number of characters; the O(n²) cost is still there.
- **Why:** each tick runs `paraNow.chars.map(c => Object.assign({}, c, {...}))` and sends the whole array. One character record is about 75 B of JSON (`k,i,ch,r,dx,dy,w,raw`). A 120-character paragraph needs 121 calls × 120 records × 75 B ≈ **1.09 MB** through the bridge, at 1000/36 ≈ **27.8 calls/s**. That goes against D1 (avoid frequent calls, keep each call small, use path updates for lists). `pageGone()` only checks for unload, so while the page is hidden (`onHide`) the loop keeps calling setData.
- **Fix:** (a) write only the changed path each tick: `{['chapterParas['+i+'].chars['+k+'].ch']: real[k], [...'.raw']: false}`, plus a few random garbled glyphs; or (b) do the decode entirely in CSS or WXS: set one `--k` / `data-k` per paragraph and let WXS change the classes (a `<text>` cannot change its content in CSS, but you can stack a "garbled layer and a real-text layer" and reveal them with a clip). Also clear `_decodeTimers` in `onHide` and `onUnload` and settle the text at that point.
- **Effort:** S (a) / M (b). **Confidence:** high.

### P0-2 Kits appear about 5 s late: `/advanced/start` is sent serially, only after the player stops scrolling [LIVE]
- **Where:** `pages/play/index.wxml:331` (the code's comment says "measured about 5 s"); `pages/play/index.js:2060, 2085-2087` (`_settleStory` waits for the scroll to stop, then a SelectorQuery, and the line must be in the top 70% of the viewport); `:6585` (start runs only after the look transition, 40+560 ms); `components/advanced-game/index.js:221-235` (one POST, retried once 700 ms later on a transient failure); `utils/transport/request-client.js:125` (12 s timeout).
- **Player effect:** after arriving at a station, the player sees the skeleton "正在准备玩法" for about 5 s. On a weak network, the worst case before an error is about 12 + 0.7 + 12 ≈ **24.7 s**.
- **Why:** the four steps (stop scrolling → measure → transition → request) are serial, and `/advanced/start` is idempotent (the comment at `:216` says the server reuses an existing run). It is safe to send it early.
- **Fix:** (1) when `/arrive` succeeds, or when the game line comes within one screen of the viewport (the existing story-sky IntersectionObserver can report this), send `/advanced/start` ahead of time and cache the Promise for that `nodeId + sessionId`. `startGame` then only consumes the result. (2) Run the look transition and the request in parallel. (3) Give this one request a shorter timeout (for example 6 s) and keep the single retry. Server authority and the "UNKNOWN / receipt" contract do not change. This is sending a request early, not judging locally.
- **Effort:** M. **Confidence:** high (the code comments and the call chain agree).

### P0-3 `chapterPrior` has no cap: earlier chapters and their images accumulate in the list [LIVE]
- **Where:** `pages/play/utils/story-continuous.js:62-67` (`priorView` maps every earlier chapter), `:161-169` (`_syncPrior`: `JSON.stringify(next)` over all earlier chapters, then `setData({chapterPrior: next})` resends it whole); render at `index.wxml:254`; album at `index.wxml:266-279` (`swiper autoplay` plus a mirror `<image>` per tile, so **each image is decoded twice**); `pages/playkit/utils/play-memory.js:52` (prior-chapter images are dropped only at `level >= 10` or on iOS).
- **Player effect:** this is likely the main source of memory that grows linearly over a full route. The measured 2.2–2.8 GB peak needs a profiler to attribute (see "To verify"), but statically, every chapter keeps adding bitmaps that stay referenced. After each station the JS thread also runs a full `JSON.stringify` of all earlier chapters, which shows up as a small stall.
- **Why:** a Skyline `type="list"` renders on demand (D5), but `<image>` tags already decoded in earlier chapters are not necessarily released. The album swiper keeps autoplaying even off screen. D2 asks for images to be released promptly. Waiting for the RUNNING_LOW (10) warning is too late: on Android, the MODERATE (5) warning has already gone by (D3).
- **Fix:** (1) keep only the **previous 1 chapter** in full (or N=2); collapse anything older into a single row "第 X 章 · 已完成（点开回看）" and expand it only when tapped. (2) Store a hash in `_priorSig` instead of re-serializing everything each time: use `chapterId + doneCount` per chapter. (3) Drop prior-chapter images at `level >= 5`. (4) In the album, drop the mirror and use a CSS gradient for the reflection, and set `autoplay="{{inView}}"`.
- **Effort:** M. **Confidence:** medium-high (the growth is certain; its share of the measured peak needs profiling).

---

## P1

### P1-1 Fly-over jank: blur layers, a parallel 50 ms setData loop, no low-end path
- **Where:** `pages/play/components/route-fly/index.wxss:64` (`.m3cloud__i filter:blur(6px)`), `:85` (`filter:blur(var(--cb))`), `:101` / `:116` (`backdrop-filter: blur(12px) saturate(1.7)` / `blur(22px)`), `:112` (`blur(16px)`); `route-fly/index.js:236` (`setTimeout(loop, STATE_MS=50)` runs `_state()` in parallel even when the worklet is driving), `:87` (watchdog `setInterval` 300 ms × 50, with `JSON.parse(JSON.stringify(layout))` at `:108`), `:335` (confetti canvas rAF); `fly-sky.js:78-88` (worklet: correct).
- **Player effect:** about 20% janky frames measured on the Redmi.
- **Why:** a backdrop blur over a camera layer that changes `rotateX/rotate/scale/translate` every frame forces the GPU to redo the blur on every frame. That is expensive on mid- and low-end Adreno and Mali GPUs. The `_state()` loop at 50 ms (20 Hz) also competes for the JS thread and the bridge with the worklet (D4 recommends driving with sharedValue instead of setData). Every time the pin signature changes it sends `pinState` and others as arrays. `play-look.js:420` already has `readLiteDevice()` (benchmarkLevel < 20), but route-fly does not use it. (On master/WebView this component goes through `this.animate`, which has a similar cost: [LIVE] partial.)
- **Fix:** (1) pass `lite="{{liteDevice}}"` into route-fly; on lite devices remove `backdrop-filter` and `filter:blur` and use a semi-transparent solid fill instead. On normal devices only apply the blur once the card **is in place**, not while flying. (2) Use the precomputed timeline (`tl.frameAt` already knows when each pin lights up) to schedule `_state` with one `setTimeout` per event (number of pins plus about 6), instead of polling every 50 ms. (3) Do not start the confetti on lite devices.
- **Effort:** S–M. **Confidence:** medium (needs a before-and-after frame-rate check on device).

### P1-2 `storyIntro.bg` puts a full-screen base64 JPEG into data [LIVE]
- **Where:** `pages/play/utils/play-fly.js:167-168` (`cv.toDataURL('image/jpeg', 0.86)` → `setData({'storyIntro.bg': url})`), released at `:177`; `play-memory.js:49`.
- **Player effect:** the "before you set out" screen opens with a visible stall, and the string has a copy in both the logic layer and the render layer.
- **Why:** at window size × DPR this base64 string is about 100–300 KB (estimated). The whole string goes through the bridge, and it is kept in both `this.data` and the view (D1: only put what rendering needs into data, keep it small).
- **Fix:** use `wx.canvasToTempFilePath({canvas: cv, fileType:'jpg', quality:0.8})` and pass only the temporary file path (tens of bytes). Delete the temporary file when done.
- **Effort:** S. **Confidence:** high.

### P1-3 Kit area blocked by the whole-page loader and late subpackage preloading [LIVE]
- **Where:** `utils/play-boot.js:38-44` (`loadKit`: `require.async` of a playkit file, retried 3 × 800 ms); `index.wxml:1672` (loader condition `loading || !kitReady || bootHold`); `play-boot.js:19-22` (`bootHold` falls back to 3,500 ms); `app.json:369` (`pages/play/index` preloads `subpackagePlaykit` + `subpackageRoam`, network `all`).
- **Player effect:** on the first open of pages/play, the player waits on the black loading screen for the playkit download (est 1,239 KB). On a weak network this takes seconds.
- **Why:** pages/play is itself a subpackage, so its preloadRule only fires **after** it has opened. playkit and roam together are est 1,919 KB (≈ 2,034 KB compiled using the repo's 1.06 factor), which is right at the 2 MB preload quota (D7). roam is only needed by 7 components such as `cy-scene-roam-*`, which pages/play rarely uses.
- **Fix:** (1) add `subpackagePlaykit` to the preloadRule of the page **before** play (topic detail / ticket wallet / `pages/index/index`; `network: "wifi"` or `"all"`). (2) Remove `subpackageRoam` from the play preload. (3) Let the loader wait only on `loading`; a kit that is not ready yet shows `cy-kit-hold` / a skeleton, so the body text renders first.
- **Effort:** S. **Confidence:** medium-high.

### P1-4 `fmTrail` resends the whole polyline every 3 s, even when no map is visible [LIVE]
- **Where:** `pages/play/index.js:5970-5980` (`_trailVisible` also counts `chapterFull`; `setData({fmTrail: lines + team lines})`); `utils/play-trail.js:21` (`MAX_POINTS = 4000`), `:91` (thinned to 1,000 only once over 4,000).
- **Player effect:** in the second half of a long route, the reading screen gets a periodic small stall every 3 s.
- **Why:** 4,000 points × about 40 B ≈ 160 KB resent every 3 s. In `chapterFull`, the map is not on screen unless the player expands the mini-map.
- **Fix:** send only when the map or mini-map is actually expanded. Simplify the display copy to ≤ 300 points with Douglas-Peucker (`simplifyTrack` already exists); keep the full points in memory. Only send the delta (the last segment) when the count changes.
- **Effort:** S. **Confidence:** medium (depends on what `line.lines()` does internally).

### P1-5 Playkit components have no `pageLifetimes.hide`, so loops keep running in the background [LIVE]
- **Where:** `pages/playkit/components/chapter-flip/index.js:848-857` (100 ms idle canvas loop), `:822-835` (`startDeviceMotionListening`), cleaned up only at `detached` `:130`; `walk-player/index.js:72` (`setInterval`, cleared only at `detached :28`); `xmas-finale` (snow loop :95-105), `playkit-objectcard` (:489-491 loop plus camera), `album-glass` (:50-54), `medal-screen` (:89), `playkit-countdown` (:71/:109). `pages/play/utils/story-sky.js:156` (IntersectionObserver) is disconnected only in onUnload.
- **Player effect:** after locking the screen, switching away, or opening the camera to scan a code, the canvas and sensors keep drawing and sampling. Battery drains and the phone heats; when the player comes back the frames are not smooth.
- **Why:** D2 says to stop timers, animations and listeners when they are not needed.
- **Fix:** in each component, add `pageLifetimes: { hide(){ stop }, show(){ resume } }`; chapter-flip also needs `stopDeviceMotionListening`.
- **Effort:** S. **Confidence:** high.

### P1-6 Orienteering mode (mode 1) has no offline cache [LIVE]
- **Where:** `pages/play/index.js:5133-5137` (`_applyFeOfflineCache` only applies to free explore, mode 2; mode 1 falls back to the error state "加载失败，请重试").
- **Player effect:** if the signal drops mid-route (underground, old streets) and the page reloads (onShow after a long hide), the whole story disappears.
- **Fix:** after `/api/play/nodes` succeeds, save the needed fields to storage keyed by account + session (the same as the mode-2 `_saveFeStoryCache`). While offline, open read-only and show the existing offline banner. Write operations still require the network (keeps the server-authority contract).
- **Effort:** M. **Confidence:** high.

---

## P2

### P2-1 Kit images are not resized and almost none use lazy-load [LIVE]
- **Where:** `pages/play/utils/playkit-view.js:637, 694, 958` (`imageUrl` passed through unchanged); playkit wxml such as accusation, pricepair, scan `:49/:93`, objectcard, proto-bag and carol-end bind the original images directly. Only 2 of about 85 `<image>` tags in playkit have `lazy-load`.
- **Effect:** original images loaded inside kits are full-size: slow on a weak network, and decoding takes extra memory (the story flow is already limited to `dpr ≤ 2`, `index.js:689`).
- **Fix:** route them through `img.fit(url, imgCtx, 'card')` (the existing `/api/common/img/{w}` 302); add `lazy-load` and `webp` to images in lists.
- **Effort:** S–M. **Confidence:** high.

### P2-2 `chapterParas` / `nodes` / `fmPolyline` are resent whole [LIVE]
- **Where:** `index.js:4475` (the whole chapter's paragraphs are resent after every station); `:5712` (`rebuild()` sends `fmNodes, fmPolyline, chapter…`); `nodes` sent whole at `:5211, :5315, :6764, :7952, :8105`; `:9932-9937` (review drawing resends `fmPolyline` once per station).
- **Effect:** when a station completes, the body text "flashes" and taps stop responding for a moment.
- **Fix:** when a station completes, path-update only the paragraphs that changed and the `nodes[i].done` field. Diff before calling setData (the signature approach already exists in `_syncPrior` and can be reused).
- **Effort:** M. **Confidence:** medium.

### P2-3 `_fxTimers` / `_decodeReal` are only ever appended to [LIVE]
- **Where:** `index.js:4522, 4699, 4715, 5001, 5725, 9674` (concat), cleared only at `:1318` onUnload; `play-look.js:243` (`_decodeReal` keeps the original text of every paragraph decoded).
- **Fix:** on chapter change, prune finished timers and empty `_decodeReal`. **Effort:** S. **Confidence:** high (small impact).

### P2-4 The 672 KB `pages/play/index.js` is parsed as a single file [LIVE]
- **Where:** `pages/play/index.js` (672,048 B, 136 `require`s, 1 `require.async`).
- **Effect:** on a Redmi, the JS compile and parse time on first open is likely hundreds of ms. Each mixin also adds to the 109 data keys.
- **Fix:** keep moving rarely used paths (finish / review / NPC / merchant / Christmas Carol) out to playkit with `require.async`, as `play-memory` and `flat-map` already do. That reduces the critical-path parse and frees part of the pages/play package's 32.8 KB headroom.
- **Effort:** L (gradual). **Confidence:** medium.

### P2-5 Skyline points to check
- **Where:** in `index.wxml`, the `scroll-view` elements at `:661, 857, 1005, 1591` have no `type`. The kit rows of the story list set `list-item` to false (`:257`), so they are always rendered. The playkit components qa, accusation, chapter-flip, proto-bag, carol-end and xmas-finale use scroll-views without `type`. Several `<image>` tags have neither a width/height nor a `mode`. `index.wxss` has 37 `position:fixed`.
- **Fix:** for long lists, use `type="list"` with items as direct children (D5). Give every `<image>` an explicit size. Under Skyline, prefer non-fixed layering for full-screen overlays (D6).
- **Effort:** S each. **Confidence:** medium.

---

## IMPROVE (package size and ratchet headroom)

- **I-1 Move `subpackagePass/frames/*.webp` (1,603 KB) to the CDN:** the paths are listed in `subpackagePass/reveal/frames.js:8-…`. Download them when the page opens, or play them as one short video or sprite sheet. **Frees about 1.6 MB of the total.** The image sequence also uses a lot of memory while playing. Effort M.
- **I-2 Move the `pages/templatedetail/art/covers` covers (1.4 MB) to OSS:** the map is in `shelf/game-covers.js`. **About −1.4 MB.** Effort M. If the CDN is not an option, at least convert them to webp q80 (−193 KB).
- **I-3 Convert subpackageP3 PNGs to webp (−178 KB) and subpackageMember PNGs (−73 KB):** lossless batch conversion with no code logic change (only the extension in the paths). Effort S.
- **I-4 Shared tag icons:** merge the 20 `tags/*.svg` files duplicated across merchant, club and Member, and the 5 copies of `mer1.jpg`, into a single source in a shared location, or switch them to an icon font. About −100 KB. Effort S.
- **I-5 Main-package media:** `images/empty_state_figure.svg` (44.7 KB) can be simplified with SVGO or moved to the CDN; it is only used by error and empty states. Effort S.
- **I-6 `pages/play/audio/merchant-games/rhythm-*.mp3` (3 × 29.3 KB):** move them to the CDN, which frees 88 KB of pages/play headroom. Effort S.

> Of these, I-1 and I-2 alone add about 3 MB of headroom to the total, which moves the "3 KB of headroom left" problem from every-PR firefighting to a comfortable margin. Lowering the ratchet afterwards is up to the owner.

---

## Top 10 (ranked by impact / effort)

| # | Item | Impact | Effort | LIVE |
|---|---|---|---|---|
| 1 | P0-1 decode switched to path updates and cleared in onHide | Removes about 28 setData/s and ~1 MB per paragraph; scroll and taps no longer stutter | S | ✓ |
| 2 | P0-2 `/advanced/start` sent ahead of time and in parallel | Kits appear in 5 s → about 0.5–1 s (estimate) | M | ✓ |
| 3 | I-1 + I-2 media to CDN | Total est headroom +3 MB | M | ✓ |
| 4 | P1-1 no blur on lite devices + event-scheduled `_state` | Fly-over jank about 20% → target < 5% (to verify) | S–M | partial |
| 5 | P0-3 prior chapters capped at 1–2 and images released at level ≥ 5 | Main lever on linear memory growth over the route | M | ✓ |
| 6 | P1-3 playkit preloaded on the page before play, roam removed | Shorter black loading screen on first open | S | ✓ |
| 7 | P1-2 base64 bg → temp file | ~100–300 KB less on the bridge, stall when opening the "set out" screen | S | ✓ |
| 8 | P1-5 `pageLifetimes.hide` in playkit components | Battery and heat; smooth frames after coming back to the foreground | S | ✓ |
| 9 | P1-4 fmTrail sent only when visible and simplified to 300 points | Removes ~160 KB every 3 s in the second half of a route | S | ✓ |
| 10 | P1-6 + P2-1 mode-1 offline cache, kit image resizing and lazy-load | Weak-network and offline experience | M | ✓ |

## To verify (needs a device or the official tools; not concluded here)

- Memory attribution: on the Redmi, record a full route with Android Studio Profiler or the DevTools "Performance" panel, sampling `globalData.memWarn` and the bitmap count. Compare the curve before and after keeping only 1 prior chapter (P0-3).
- Before-and-after jank % for P1-1 (remove the blur layers first, then swap the loop; measure each separately).
- The real 2 MB preload quota: the official tool's compiled size can tell whether the play preloadRule already exceeds it and gets dropped.
- Re-read the D1–D8 originals once `developers.weixin.qq.com` is allowed.

Known issue "photo intent stuck": already handled, not repeated here.
