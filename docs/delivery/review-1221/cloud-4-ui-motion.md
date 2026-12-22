# Cloud review 4: UI and motion across the 4 looks (city-review-4, 2026-12-21)

Reviewed: `origin/r16-z25` @ `84a0ff43` (pages/play on Skyline) compared with `origin/master` @ `8026a0c9` (WebView). Read-only review: no code was changed. **[LIVE]** means the same code is on master today.

## Executive summary (10 lines)
1. The palette system is in good shape. `scripts/gen-look-palettes.js` checks contrast at generation time, so every ink, mute and dim token passes 4.5:1 on bg, card and pop in all 21 look × palette combinations (table below).
2. **P1 [LIVE]: light paper palettes still use dark-mode text in the story flow.** The light-background overrides only match `atmosphere--white`. 纸本·牛皮纸 / 红格信笺 / 旧纸 also have light backgrounds, and these palettes are used by about 6 drafted routes.
3. **P1 [LIVE]: the "答对了" success green (#22C55E) is fixed across all looks.** On light palettes it measures 1.15–2.2:1, so on kraft paper (牛皮纸) the right-answer headline is effectively invisible.
4. **P1 (r16 only): Skyline turns 5 WebView transitions into hard cuts:** story↔game crossfade, hero photo zoom, menu pop, sheet entry rhythm and pack idle "breath". Games also open full-screen on Skyline, so the hard cut happens at the most important moment of the loop.
5. **P1 (r16 only): on Skyline, the iOS system "Reduce Motion" setting is ignored.** The `app.wxss` media block is deliberately dropped there, and the play page only reads its in-game toggle. On WebView (master), the system setting is still honoured for non-isolated nodes.
6. P2: the accent `--lk-a` is generated only to ≥3:1, but it is used for 23rpx text (speaker names, chapter kickers). In 纸本·牛皮纸 (3.04), 末世·雾 (4.06) and 城市·白天 (on card, 3.80) these fail AA for small text.
7. P2: many labels are 18–21rpx (≈9–10.5pt on a 375pt-wide screen), below the HIG 11pt floor. The pack stamp uses 11rpx and 14rpx (≈5.5–7pt).
8. P2: the pack tear animates `width`, a layout property (`fxMouth`, `.is-snap` transition). The NPC ring and 3D card loop for 14s and 16.8s. Both are jank and battery risks on low-end Android under Skyline.
9. Motion tokens follow Material and HIG well (140/220/350ms, standard / decelerate / emphasized curves), and reduced-motion support in the kits is thorough. About 15 hard-coded durations and easings bypass the tokens.
10. The Skyline full-screen vs WebView inline split for games is acceptable, because the shell keeps the story header. What is not acceptable is the abrupt entry and exit described in item 4.

References: WeChat Skyline WXSS ([framework/runtime/skyline/wxss.html](https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/wxss.html)). This session's network policy blocks developers.weixin.qq.com, so Skyline behaviour is taken from the repo's DevTools probes that cite that page (`docs/delivery/skyline-evidence/sky-c-1220-*.md`, `docs/delivery/routes16-1219/skyline-inventory-full.md`). Skyline worklet animation and `share-element`: framework/runtime/skyline/worklet.html and share-element docs on the same site. WCAG 2.2 SC 1.4.3, 1.4.11, 1.4.1, 2.3.3 (w3.org/TR/WCAG22). Apple HIG Typography (11pt minimum at default Dynamic Type: Caption 2), Motion and Accessibility (developer.apple.com/design/human-interface-guidelines/motion). Material 3 motion: easing and duration tokens, short 50–200ms / medium 250–400ms / long 450–600ms, emphasized `cubic-bezier(.2,0,0,1)` (m3.material.io/styles/motion/easing-and-duration). WeChat 小程序设计指南 (developers.weixin.qq.com/miniprogram/design/).

## Contrast tables (WCAG 2.x, computed with the generator's own `contrast()`)
Method: `node` loads `scripts/gen-look-palettes.js` → `resolve()` for every look × palette, which gives the final tokens after its automatic correction. Translucent gk cards are composited over `--lk-bg`. Key: ❌ < 3:1, ⚠ < 4.5:1 (fails AA for normal-size text; fine for large text and graphics only if ≥ 3:1). `ok` is the fixed success colour `--cy-color-status-success` (#22C55E, `style/tokens.wxss:243`). `cd-fg` is the cooldown text before the light-palette override; the override at `gen-look-palettes.js:127` already fixes it, so that column shows a problem that is already handled.

### Look tokens `--lk-*` (pages/play/look-tokens.wxss)
| 外观·配色 | bg | ink/bg | ink/pop | mute/bg | mute/card | dim/bg | a/bg | a/card | on-a/a | ok #22C55E/bg | cd-fg #FFD2D2/bg |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 星尘·黑 | #0A0A0A | 17.66 | 12.80 | 7.53 | 6.41 | 9.23 | 15.32 | 13.06 | 15.23 | 8.69 | 12.87 |
| 星尘·松绿 | #0E1914 | 16.24 | 11.13 | 8.34 | 6.79 | 9.67 | 14.14 | 11.51 | 15.47 | 7.89 | 11.51 |
| 星尘·红 | #2A0E12 | 16.68 | 11.39 | 9.02 | 7.44 | 8.99 | 10.86 | 8.96 | 11.90 | 7.88 | 11.13 |
| 星尘·黄 | #2A2208 | 15.25 | 9.95 | 10.02 | 7.97 | 8.49 | 11.02 | 8.76 | 13.73 | 6.93 | 9.80 |
| 星尘·白 | #F5F6F8 | 17.18 | 12.79 | 6.12 | 5.20 | 7.13 | 17.18 | 14.61 | 18.58 | 2.11 ❌ | 1.11 ❌ |
| 星尘·圣诞 | #1A2550 | 13.64 | 13.52 | 7.46 | 8.32 | 9.39 | 11.93 | 13.30 | 15.92 | 6.47 | 9.45 |
| 纸本·乌金笺 | #1C1A18 | 13.95 | 11.13 | 8.26 | 7.07 | 9.48 | 8.01 | 6.86 | 9.08 | 7.61 | 10.91 |
| 纸本·牛皮纸 | #B08C62 | 5.24 | 6.76 | 5.24 | 6.18 | 5.24 | 3.04 ⚠ | 3.59 ⚠ | 9.43 | 1.36 ❌ | 2.32 ❌ |
| 纸本·红格信笺 | #F2EAD8 | 12.78 | 13.60 | 6.32 | 6.66 | 6.08 | 5.43 | 5.72 | 6.50 | 1.90 ❌ | 1.01 ❌ |
| 纸本·旧纸 | #E4D0A6 | 10.05 | 11.34 | 7.48 | 8.07 | 6.03 | 5.68 | 6.13 | 8.60 | 1.51 ❌ | 1.22 ❌ |
| 纸本·宣纸 | #F4F0E6 | 14.91 | 15.87 | 6.09 | 6.36 | 6.49 | 5.59 | 5.84 | 6.36 | 2.00 ❌ | 1.06 ❌ |
| 末世·雷暴 | #0E1012 | 15.35 | 10.97 | 12.05 | 10.21 | 12.93 | 8.01 | 6.78 | 8.26 | 8.37 | 12.25 |
| 末世·雪 | #111A14 | 15.32 | 10.46 | 12.29 | 10.06 | 12.81 | 11.75 | 9.61 | 13.00 | 7.80 | 11.30 |
| 末世·雨 | #1C0A0A | 15.38 | 11.15 | 14.03 | 11.99 | 14.03 | 12.78 | 10.92 | 13.13 | 8.40 | 12.10 |
| 末世·晴 | #2A1D0C | 14.84 | 9.82 | 12.54 | 10.06 | 12.60 | 10.11 | 8.11 | 12.11 | 7.20 | 10.12 |
| 末世·雾 | #E3E9EE | 13.50 | 10.28 | 7.76 | 6.65 | 6.21 | 4.06 ⚠ | 3.49 ⚠ | 4.98 | 1.86 ❌ | 1.01 ❌ |
| 城市·夜晚 | #0B0B0F | 16.44 | 11.94 | 10.58 | 9.05 | 10.58 | 15.09 | 12.92 | 15.11 | 8.62 | 12.72 |
| 城市·阴天 | #1C2128 | 14.39 | 11.01 | 10.40 | 9.04 | 10.40 | 9.97 | 8.67 | 12.12 | 7.10 | 10.23 |
| 城市·黎明 | #2A2442 | 13.32 | 9.79 | 10.15 | 8.72 | 10.15 | 7.29 | 6.26 | 9.77 | 6.45 | 9.18 |
| 城市·黄昏 | #2A1712 | 14.78 | 11.04 | 10.90 | 9.33 | 10.90 | 9.59 | 8.20 | 11.05 | 7.49 | 10.57 |
| 城市·白天 | #1A2230 | 15.96 | 11.84 | 12.72 | 10.61 | 12.72 | 4.55 | 3.80 ⚠ | 5.61 | 7.01 | 10.13 |

### Game-card tokens `--gk-*` (pages/playkit/style/gk-looks.wxss)
| 卡面 gk 外观·配色 | card(合成) | ink/card | mute/card | mute/tile | hi/card | on/hi | ink/yes | ink/no |
|---|---|---|---|---|---|---|---|---|
| 城市·阴天 | #152641 | 13.47 | 9.74 | 8.36 | 9.34 | 12.11 | 7.25 | 10.25 |
| 城市·夜晚 | #0D1C36 | 14.21 | 9.14 | 7.81 | 13.04 | 15.09 | 7.57 | 10.63 |
| 城市·黎明 | #1B274C | 13.22 | 10.07 | 8.66 | 7.23 | 9.75 | 7.21 | 10.06 |
| 城市·白天 | #142644 | 15.10 | 12.03 | 10.35 | 4.31 ⚠ | 5.60 | 8.15 | 11.56 |
| 城市·黄昏 | #1B2137 | 13.78 | 10.16 | 8.71 | 8.94 | 11.03 | 7.35 | 10.19 |
| 纸本·牛皮纸 | #BC9A70 | 6.18 | 6.18 | 5.82 | 3.20 ⚠ | 7.96 | 6.32 | 5.47 |
| 纸本·乌金笺 | #EFE6CF | 12.31 | 6.51 | 5.56 | 5.63 | 6.63 | 10.38 | 9.16 |
| 纸本·红格信笺 | #F6F0E2 | 13.47 | 6.66 | 5.92 | 5.72 | 6.15 | 11.11 | 9.89 |
| 纸本·宣纸 | #F8F5EE | 15.58 | 6.36 | 5.63 | 5.84 | 6.02 | 12.67 | 11.30 |
| 纸本·旧纸 | #EAD8B2 | 10.84 | 8.07 | 7.26 | 6.13 | 8.14 | 9.39 | 8.30 |
| 星尘·松绿 | #19231F | 14.57 | 7.48 | 5.69 | 16.13 | 19.64 | 8.45 | 10.69 |
| 星尘·黑 | #151515 | 16.29 | 6.94 | 5.46 | 18.26 | 19.64 | 9.59 | 11.74 |
| 星尘·红 | #34191D | 14.98 | 8.10 | 6.22 | 16.12 | 19.64 | 9.16 | 10.38 |
| 星尘·白 | #FAFBFC | 17.93 | 8.42 | 8.65 | 17.93 | 18.58 | 14.38 | 12.91 |
| 星尘·黄 | #342C13 | 13.39 | 8.80 | 6.66 | 13.86 | 19.64 | 8.02 | 9.70 |
| 末世·雪 | #121A1C | 15.21 | 12.20 | 8.64 | 11.66 | 12.78 | 6.59 | 9.09 |
| 末世·雷暴 | #10151B | 14.76 | 11.59 | 8.27 | 7.70 | 8.12 | 6.41 | 8.76 |
| 末世·雨 | #171217 | 14.86 | 13.56 | 9.75 | 12.35 | 12.91 | 6.54 | 8.73 |
| 末世·雾 | #F2F5F7 | 15.09 | 10.75 | 11.36 | 5.75 | 6.29 | 10.40 | 9.10 |
| 末世·晴 | #1E1C18 | 15.38 | 13.00 | 9.07 | 10.47 | 11.90 | 6.74 | 8.96 |
| 星尘·圣诞 | #28325A | 11.47 | 6.27 | 4.58 | 7.81 | 11.68 | 7.10 | 8.97 |

Takeaways: (a) the text tokens pass everywhere; (b) the only failures are **fixed colours that ignore the look** (success green), and **accent used as small text** in 3 palettes; (c) 纸本·乌金笺 puts a light gk card (#EFE6CF) on a dark page. That is intentional (paper on a desk) and passes.

---

## P0
None found. Nothing blocks completing a route or makes the game unusable in every look.

## P1

### P1-1 [LIVE] Light paper palettes get white text in the story flow and legacy game sheet
- **Where:** `chengyinhub-xcx/pages/play/index.wxss:621-640`: all light-background fixes are keyed on `.gp2.atmosphere--white` / `.chfull.atmosphere--white`, and the comment there says "白档是唯一浅底". Since xfer-20261207, `scripts/gen-look-palettes.js:122-125` computes light palettes from luminance: 星尘·白, **纸本·牛皮纸/红格信笺/旧纸/宣纸**, 末世·雾. `.chfull.has-atmo` (`index.wxss:602`) paints `--atmo-bg` for those. The hard-coded whites are at `index.wxss:489-494` (念头 card: `#FFF`, `rgba(255,255,255,.5–.72)`), `:530` `.gp2__back`, `:546` `.gp2__input` (typed answer), `:648` `.gp2__cta` (white pill on cream). On master: 21 `atmosphere--white` rules, same palettes.
- **What the player sees:** on a 纸本 route with palette RED/YELLOW/BLUE (`atmosphere--red` etc. through `play-look.js:139`), the "得到一个念头" card is white on cream (≈1.1:1, unreadable). In the gp2 sheet, the typed answer is white on `--atmo-control` cream, and the CTA is a white pill on a cream page with no visible edge.
- **Why it matters:** WCAG 1.4.3 / 1.4.11. Drafted content (`sql/draft_20261207_theme_fixes.sql`, `draft_20261209_content_en_official_2.sql`) uses PAPER·RED ×2, YELLOW ×3, BLUE ×1, so it will ship.
- **Fix:** have the generator emit one host class for light palettes (it already builds the `lights` selector list for `--pk-embed-*`), e.g. `.look-lightbg`, or reuse that selector list. Rewrite the 21 `.atmosphere--white` rules to that selector. Add a unit test that every `p.light` palette is covered.
- **Effort:** S (½ day including test). **Confidence:** high for the CSS path; medium on how often gp2 is reached in r16 (the story-flow thought card definitely is).

### P1-2 [LIVE] "答对了" green has 1.2–2.2:1 contrast on light palettes
- **Where:** `pages/playkit/components/playkit-qa/index.wxss:203` (`.qa__fb--ok .qa__fb-h { color: var(--cy-color-status-success) }`, master :211), `:310` (right row text), `pages/playkit/style/playkit.wxss:52-56` (`.pk-pill--ok`). The token is `#22C55E` from the dark theme (`style/tokens.wxss:243`). Nothing in the look layer changes it, and the test `fixa-pass-green-fail-red-all-playkits.test.js:83-102` requires that it stay unchanged.
- **What the player sees:** on 纸本·牛皮纸 the result headline is 1.15:1 (green on kraft), on 纸本·乌金笺's paper card 1.83:1, and on 宣纸/红格/星尘·白/末世·雾 cards about 2.0–2.2:1. Red `#E5484D` is 1.49:1 on kraft and 3.1–3.8:1 elsewhere.
- **Why it matters:** this is the key feedback moment. The ✓ mark (`cy-gk-mark`) saves 1.4.1 (not colour only), but the headline text fails 1.4.3.
- **Fix:** keep the owner rule ("always success green") but use a **darker green on light palettes**. The repo already has one: `--cy-color-status-success: #0C7A50` (tokens.wxss:1362, 5.35:1), and danger `#D2263C`. Set both in the generated light-palette block (`gen-look-palettes.js:127`) and adjust the test to accept "status-success or its light step". Kraft (#BC9A70) needs a still darker pair (`#1F5A2E` ≈ 4.6:1); let the generator compute it with `ensure(green, [card], 4.5)`.
- **Effort:** S. **Confidence:** high.

### P1-3 Skyline replaces 5 transitions with hard cuts, including story↔full-screen game
- **Where:** each one returns early when `renderer === 'skyline'` because `this.animate` is WebView-only: `pages/play/utils/game-shell.js:118` (`_storyCrossFade`, the return from a game to the story), `utils/play-look.js:281` (hero photo zoom-from-thumb), `utils/menu-open.js:19` (menu scale-in), `utils/play-stage-pops.js:210` (sheet entry rhythm), `utils/pack-detail.js:25` (pack idle squash). Also `index.js:4477`: on Skyline every story line starts `in: true`, so paragraphs appear without the read-rise.
- **What the player sees (r16 only):** on Skyline a game opens full-screen and, on return, the story jumps back in a single frame. The hero photo pops in instead of growing from its thumbnail. The story text has no reading rhythm.
- **Why it matters:** Material and HIG both treat transitions as spatial orientation, showing where you came from and where you return to. The game↔story hand-off happens about 14 times per route, so it is the most frequent transition in the product.
- **Fix:** port the two that matter most. (1) Crossfade: `applyAnimatedStyle('.chfull', () => {'worklet'; return {opacity: o.value}})` + `o.value = timing(1, {duration: 200, easing: Easing.out})`. `story-sky.js:56` already detects worklet support, so add a `skyFade()` helper there. (2) Hero zoom: Skyline `<share-element key>` between thumb and hero (that is its purpose). For story lines, animate only lines appended in this session (index ≥ `_lastSeen`) with a worklet opacity/translateY on mount. That avoids the recycled-row blank problem that Q84a solved.
- **Effort:** M (1–2 days). **Confidence:** high that these are hard cuts (code paths); medium on the share-element fit inside `list-view`.

### P1-4 Skyline ignores the system "Reduce Motion"; only the in-game toggle works
- **Where:** `app.wxss:21-28`: the global `prefers-reduced-motion` block is wrapped in `@supports` so that Skyline drops it (needed: Skyline applies non-dark media queries unconditionally, per sky-c-1220-probe). The play page reads only `play_reduced_motion` from storage (`utils/motion-preference.js:1`), toggled from the tool sheet (`index.wxml:534-535`, "动态效果").
- **What the player sees:** on master (WebView), an iOS user with Reduce Motion gets near-instant animation on page-level nodes. On r16 (Skyline) the same user gets the full 4-5s pack-tear sequence, confetti, 3D card float, rotating NPC rings and screen shake until they find the switch inside the in-game menu.
- **Why it matters:** this is a regression of an accessibility setting between releases (HIG Motion: "respect Reduce Motion"; WCAG 2.3.3). Players with vestibular disorders are the ones who need it.
- **Fix:** WeChat exposes no reduce-motion API, so (a) ask once at the first route start, as one row on the 出发前 brief ("减少动态效果" switch, default off), stored in the same key; (b) also map the iOS large-font setting `wx.getAppBaseInfo().fontSizeSetting` ≥ 20 to suggest it. Make sure the pack-tear **haptics** follow the toggle as well; they currently pass `reducedMotion` correctly.
- **Effort:** S. **Confidence:** high on the divergence; the UX remedy is a judgment call.

## P2

### P2-1 [LIVE] Accent used as 23rpx text fails AA in 3 palettes
- **Where:** generator `scripts/gen-look-palettes.js:101` (`ensure(a0,[bg],3)`, 3:1 is the large-text and graphics threshold). Consumers that are small text: `pages/play/index.wxss:2356` `.chh__k` 23rpx, `:2410` `.chfull__opt-who` 23rpx (speaker name), `flow.wxss:89`, `components/story-sheet/index.wxss:178`.
- **What the player sees:** in 纸本·牛皮纸 the speaker name is dark red on kraft at 3.04:1. In 末世·雾 teal on fog is 4.06:1 (3.49:1 on card), and in 城市·白天 red on navy card is 3.80:1.
- **Fix:** emit a second token `--lk-a-text = ensure(a, [bg, card], 4.5)` and point the 23rpx consumers to it. Keep `--lk-a` for fills and graphics. **Effort:** S. **Confidence:** high.

### P2-2 [LIVE] Text below legible size
- **Where:** `pages/play/index.wxss:775` (18rpx), `:822/829/833/1409` (18–19rpx tags on images), `:1921` and `chapter-flip/index.wxss:115` (18rpx photo credit at `rgba(255,255,255,.5)` over photos), `merchant/index.wxss:23/79` (18rpx), `play-topbar.wxss:15` (18rpx north marker), `proto-bag/index.wxss:43-44` (**14rpx / 11rpx**, the stamp title and footer).
- **What the player sees:** 9pt tags on a bright photo. The stamp text in the bag is unreadable (≈5.5pt) even on a Pro Max.
- **Why it matters:** HIG's smallest text style is 11pt (Caption 2). WeChat's design guide uses 12pt as its smallest body note. Text over photos also has unpredictable contrast.
- **Fix:** set a floor of `--cy-type-caption` (≈22rpx) for anything that carries information. For the stamp, render the title as part of the image or drop it (decorative). Put a 40% black scrim behind credits. **Effort:** S. **Confidence:** high.

### P2-3 [LIVE] Layout-property animation and long loops in the pack and NPC scenes
- **Where:** `pages/play/index.wxss:909` (`transition: width .18s`), `:920-921` (`@keyframes fxMouth { width 0→100% }`), `:1581` (`npcRingSpin 14s linear infinite` with `rotateX translateZ`, stopped only for `.play--lite`), `:1372` (`fxCardFloat 5.6s ×3` with rotateX).
- **What the player sees:** on low-end Android the tear mouth stutters while 8–12 shards and rays are also animating (`:959-980`). The rotating ring keeps the GPU busy the whole time an NPC scene is open.
- **Why it matters:** `width` forces layout every frame on both renderers. Skyline's guidance is to animate transform/opacity (the worklet docs). Infinite 3D loops also drain battery during a 2-hour walking route.
- **Fix:** replace width with `transform: scaleX()` and `transform-origin: left` on a full-width mouth. Give the ring an iteration count (e.g. 2) or pause it when the scene is not in focus. **Effort:** S. **Confidence:** medium-high (no device trace in this run).

### P2-4 [LIVE] Hard-coded durations and easings bypass the motion tokens
- **Where:** `pages/play/index.wxss:109` (`fade .25s ease`), `:151` (`stamp .5s`), `:218` (`.45s`), `:313` (`.5s`), `:324` (`bubbleIn .24s ease-out`), `:288` (`.9s` dots), `:603` (`background-color .6s ease`), `:886-979` (fx-pack 1s/.64s/.72s/1.24s/2s custom béziers).
- **Why it matters:** the token table (`style/tokens.wxss:342-446`) is Material-aligned, while these literals drift (bare `ease` and `ease-out` keywords instead of `--cy-ease-*`). Retiming the product later will miss them.
- **Fix:** map them to `--cy-motion-standard/slow/celebrate` and `--cy-ease-out/standard`. Keep the pack choreography literal but move it into named `--fx-pack-*` tokens in one block. **Effort:** S. **Confidence:** high.

### P2-5 Skyline/WebView divergence register is implicit
- **Where:** about 7 `renderer === 'skyline'` branches across `pages/play/utils/*.js` and index.js, each with its own comment.
- **Why it matters:** reviewers (and agents) cannot tell which differences are accepted and which are temporary.
- **Fix:** keep a single table in `docs/delivery/skyline-evidence/` listing each branch, what the player loses and whether it is accepted or has a port planned. Add a unit test that greps for `renderer === 'skyline'` and fails on unlisted sites. **Effort:** S. **Confidence:** high.

## Skyline vs WebView: is the divergence acceptable?
| Divergence | Player impact | Verdict |
|---|---|---|
| Games full-screen (Skyline) vs inline (WebView) | Skyline gets more room for the game and keeps the story header via `_withShellHead` | **Acceptable**, better on small screens |
| Story↔game crossfade missing on Skyline | Hard cut ~14×/route | **Not acceptable**: port it (P1-3) |
| Hero zoom, menu pop, sheet entry rhythm missing | Flatter, but nothing breaks | Acceptable short-term; port the hero via share-element |
| Story lines without read-rise on Skyline | Loses reading rhythm | Acceptable short-term (Q84a trade-off); port with a worklet |
| System Reduce Motion honoured only on WebView | Accessibility regression | **Not acceptable** (P1-4) |
| Pack tear: pan gesture handler on Skyline vs touch on WebView | Equivalent feel | Acceptable |

## IMPROVE (reference apps)
1. **Monument Valley / Alto's Odyssey: palette-aware feedback.** Their success cues change hue per world but always keep contrast. Copy: derive success and danger per palette in the generator, as in P1-2, instead of a single global green.
2. **Apple Maps (iOS 17+) and Pokémon GO: transition into an AR or mini-game view.** The view expands from the tapped card and collapses back into it. Copy: Skyline `share-element` from the story's game card to the full-screen game stage and back (P1-3).
3. **Duolingo: right-answer moment.** A coloured banner with a large ✓ and the text in a high-contrast ink on a tinted fill, never coloured text on a neutral background. Copy: put "答对了" in `--gk-ink` on a `--gk-yes` tinted band. That passes on every palette (ink/yes ≥ 6.3:1 in the gk table) and removes the green-text problem entirely.
4. **Headspace: motion settings.** The reduce-motion choice is offered during onboarding and is also in settings. Copy: the one-time switch on the 出发前 brief (P1-4).
5. **Kindle / WeChat Reading (微信读书): paper themes.** Every UI element is re-inked per paper colour, with no hard-coded white anywhere in reading mode. Copy: a lint test that bans literal `#FFFFFF` / `rgba(255,255,255,…)` text colours inside `.chfull` unless the selector is guarded by a dark-palette class.

## Already handled (not re-raised)
iOS icon square frames (`components/cy/icon/index.wxss:14`), sort/classify wrapping, consent dialog layering, cooldown colours on light palettes (`gen-look-palettes.js:127`), kit-level reduced motion (15 kits carry `reducedMotion`), the pack skip guard (`utils/pack-skip.js`), and right/wrong marks that do not rely on colour alone (`cy-gk-mark`).
