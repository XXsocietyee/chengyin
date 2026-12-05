# Lane `springs-wallet` (mini-program, branches `feature/cloud-1205-spring-foundation` and `feature/cloud-1205-ticket-wallet`)

You are one of six cloud agents working in parallel on Chein / 城瘾, a city-exploration quest game with a WeChat mini-program (this repo, `XXsocietyee/chengyin`, folder `chengyinhub-xcx/`) and an iOS app (`XXsocietyee/chein-app`). The owner's goal is award-level design. A coordinator session on the owner's Mac reviews and integrates your branches. You cannot ask questions during the run: make the best decision and record every judgement call in the pull request description.

## Goal

Build Phase 2 (spring foundation) and then Phase 3 (ticket wallet) of the mini-program motion plan, as two stacked draft pull requests. Another lane is building a phone-sized HTML prototype of the same wallet and springs for the owner to approve on a phone; your spring values are therefore provisional and must live only in tokens, so a later retune is a one-line change.

## Phase 2: spring foundation (branch `feature/cloud-1205-spring-foundation`, from `origin/master`)

- Add the three spring tokens to `chengyinhub-xcx/style/tokens.wxss` (table under "One spring, three strengths" below). `--cy-spring` is the existing `--cy-ease-spring`; keep the old name working.
- Give every `cy-pressed` element its release transition, including the screens that lack it. Pill buttons squash to 1.02 wide by 0.95 tall in 80 ms; full-width rows keep the even 0.98.
- Replace hand-typed copies of the bouncy curve (`cubic-bezier(.34,1.56,.64,1)`, typed about 84 times) with the token where that is a pure substitution.
- Add haptics to the shared button, tab, switch, sheet and like through the existing `haptic()` helper (it already respects reduced motion). Light, once per completed action, never during a drag. The native switch stays native and only gains the haptic.
- Add a count of hand-typed overshoot curves to the motion test so the number can only go down.
- Files expected to change: `style/tokens.wxss`, `style/components.wxss`, `components/cy/btn`, `utils/motion.js`, `tests/unit/motion-property-ratchet.test.js`.
- Gate: no new `@keyframes`, no new layout-property transitions, `bash ci/xcx-check.sh` and the unit tests pass.

## Phase 3: ticket wallet (branch `feature/cloud-1205-ticket-wallet`, from your Phase 2 branch)

- Build the wallet exactly as specified in "Ticket wallet redesign" below.
- Files: `subpackageMember/signup/index.{wxml,wxss,js}`, a new `subpackageMember/signup/deck.wxs`, reusing the release rules in `utils/wxs/gesture.wxs` (and keep its script mirror `pages/playkit/utils/gesture-physics.js` identical where a parity test requires it).
- Decided by the owner: the sliding row replaces the page-curl; with two tickets the row does not wrap. The mirrored glass strip is built behind one flag so it can be removed after a look on phones.
- Tests that will need updating: the action ledger (it freezes the number of tappable controls; regenerate with `npm run audit:actions:update`), `reduced-motion-coverage-contract`, `signup-state-contract`. Update contracts to the new behaviour; do not weaken them.
- Gate: no `setData` inside any touch-move handler in the wallet; add a unit test that enforces it for this page.

## Repo rules you must follow

- Read and obey `AGENTS.md` at the root and `chengyinhub-xcx/AGENTS.md` before editing. This is a PUBLIC repo: no secrets, hosts or private material. Do not touch backend code, the admin UI, CI workflows or deployment.
- Work in `chengyinhub-xcx/`. Install with `npm ci`. Run `npm run lint`, `npm run test:unit` and `bash ci/xcx-check.sh` (from the repo root) before each push, and paste the summary lines into the PR.
- `npm run test:unit` and `npm run lint` begin with a prepare step that aborts with "source changed during generation" if any file changes while it runs. Do not edit files during a run. A full unit run takes about 8 minutes.
- Ratchets that fail on new motion code: no new `@keyframes` (use class-toggled transitions); no transitions on layout properties (width, height, margin, padding, top, left, font-size, gap, `all`): use `transform`, and measure once with a selector query if a distance is needed; every tappable element needs `hover-class`; every displacement animation needs a reduced-motion branch (`behaviors/reduced-motion.js` in components, `readReducedMotion` from `utils/motion-preference.js` in pages).
- WeChat DevTools is not available to you. Verify the WXS spring and deck logic by extracting the pure functions and unit-testing them in node (settle time, overshoot within the stated figure, interruption continues from current position and velocity, commit rule, wrap and no-wrap rules for 1, 2, 3 and 5 tickets). Say plainly in the PR that a device check is still owed.
- Commits in Chinese with a type prefix (feat/fix/chore/docs), matching `git log`. Push both branches. Open two DRAFT pull requests: Phase 2 against `master`, Phase 3 against your Phase 2 branch. Never merge, never push to `master`, never force-push a branch you did not create.

## The owner's standing design rules

1. Motion is physics: springs that start from the finger's velocity and can be interrupted. No keyframe fakery. No confetti, particle bursts or dissolve effects.
2. Restraint: one hero moment per screen. Cut taglines, helper text and secondary labels.
3. No UI sound effects (decided 2026-12-05).
4. Follow the reference closely, not "inspired by". Wallet: rit3zh's glass carousel (https://github.com/rit3zh/expo-glass-carousel). Springs: bilalgursen's Liquid Glass (https://github.com/bilalgursen/liquid-glass).
5. Text stays legible over images and glass.

## Final message and PR descriptions

State: branches and PR links; what changed; test and lint output; the measured spring numbers from your node tests; what is not verified on a device; every judgement call; and what the owner should try first on a phone.

Background, optional: the full plan is a Claude Doc at https://claude.ai/artifact/CwXVW3hAYQrwbhdidWSq2Z. If you have Claude Docs tools you may read it. The sections you need are copied below.

---

# Plan sections (copied from the approved plan)

## Ticket wallet redesign

The wallet (`subpackageMember/signup`) changes from one card alone on the screen to a row of cards where both neighbours are always partly visible, with a mirrored glass strip at each screen edge. The peeking cards are the swipe hint; no arrow or tutorial is needed.

### Why swiping is not obvious today

- Only the current card is drawn. Every other ticket is parked off-screen at opacity 0, so the 86 rpx on each side of the card is empty.
- There is no counter and no page dots. A player with five tickets sees exactly what a player with one ticket sees.
- The drag is a page-curl: the card moves at 30% of finger speed and rotates around its edge. It reads as "this card is turning over", not "there is another card beside it".
- Every touch-move frame sends new styles for all cards through `setData` from the logic thread, and the release is a fixed 0.45 s curve that ignores how fast the finger was moving.

### Layout at rest

(A to-scale drawing sits here in the plan; the table below carries the same numbers.)

The drawing is to scale at half size. The dashed lines show where each neighbour continues beyond the screen.

All sizes are in rpx on a 750 rpx wide screen.

| Element | Value |
| --- | --- |
| Centre card | 577 × 865, unchanged, horizontally centred |
| Neighbour cards | Scale 0.86 (496 × 744), turned 18° towards the centre, dimmed by a 45% black overlay |
| Gap between centre card and neighbour | 24 |
| Visible part of each neighbour | 62 (about 32 px on a 390 px phone) |
| Mirrored glass strip | 28 wide at each screen edge, as tall as the neighbour card |
| Counter | "2 / 5", caption size, 24 below the card; hidden when there is one ticket |
| Cards drawn at once | 3: previous, current, next |

### The mirrored edge

The reference bends the image with a shader. Here the same impression comes from three cheap layers on each screen edge:

1. The outer 28 rpx of the peeking card is covered by a strip that shows the same cover image flipped horizontally, so the picture appears to fold back on itself at the edge of the screen.
2. A 1 rpx light line on the inner side of the strip and a soft dark line on the outer side give the strip thickness, like the bevel of a sheet of glass.
3. While dragging, the highlight band that already exists on the card (`--sx`) keeps sweeping across the centre card, and the strip brightens by up to 20% as a card passes through it.

The flipped image is a second `<image>` with `transform: scaleX(-1)` inside a clipped strip. It uses the cover that is already loaded, so it costs no extra request. The existing reflection under the card (`-webkit-box-reflect`) stays on the centre card only.

This is the one part of the wallet that needs a look on real phones before it is accepted. If the strip looks like a rendering fault instead of glass, it is removed and the peeking cards stay.

### Dragging and release

- The row follows the finger 1:1. One full step is 560 rpx, the distance from the centre of the current card to the centre of its neighbour.
- Scale, turn and dimming are all derived from how far a card is from the centre, so a neighbour grows, straightens and brightens as it arrives while the current card does the reverse.
- A swipe commits on the same rule as today: more than 80 px of travel, or more than 8 px with a flick faster than 0.5 px/ms. Otherwise the row returns.
- Release is a spring that starts from the finger's speed: stiffness 260, damping 26, mass 1. It overshoots the resting place by a few pixels and settles in about 0.35 s. A new touch during the settle catches the row where it is.
- A tap on a peeking card brings it to the centre with the same spring.
- One light haptic tick when the centre card changes.
- The blurred full-screen backdrop cross-fades to the new card's cover, as it does today.

### Number of tickets

| Tickets | Behaviour |
| --- | --- |
| 1 | No neighbours, no strips, no counter. A drag stretches at 25% of finger travel and springs back. |
| 2 | The other card peeks on one side only. The row does not wrap: at either end the drag stretches and springs back. |
| 3 or more | Neighbours on both sides. The row wraps, as it does today. |

### What stays the same

- Tapping the centre card still flips it to show the entry code. While it is flipped, the neighbours and strips fade out so the code stands alone, and swiping is disabled until it is flipped back.
- The "开始游戏" button, its fill and the launch sequence are untouched.
- Locked tickets stay greyed and cannot be flipped, whether they are in the centre or peeking.

### First-visit nudge

The first time a player opens the wallet with two or more tickets, 0.6 s after the cards arrive the row slides 48 rpx to the left and springs back, once. It is remembered in storage and never repeats. It is skipped when reduced motion is on.

### Reduced motion and accessibility

- With reduced motion on, the layout is identical (the peeking cards are layout, not animation). A swipe swaps cards with a 0.15 s cross-fade and no spring, turn or highlight.
- Each peeking card is a button labelled "下一张票：{title}" or "上一张票：{title}", so the wallet can be used without a swipe.

### How it is built

- A new `deck.wxs` module owns the touch handlers, the per-card transforms and the spring loop, and writes styles with `setStyle` in the view layer. The page's `onDeckStart`, `onDeckMove`, `pagePoses` and the `deckPoses` data array are removed.
- The page is told once per gesture, through `callMethod('onDeckIndex', { index })`. That handler does what `onDeckEnd` does today: resets the flip, clears the entry code, updates the backdrop and the team row.
- The page-curl layers (`wc__curl`) and their styles are deleted. The highlight layer (`wc__spec`) is kept.

## Liquid rebound components

Liquid rebound can be built in the mini-program. What carries the feeling is a spring on an element's size and position, which the current renderer handles well. What cannot be carried over is the glass refraction and the droplet-merging look, which need shaders or heavy filters.

### What "liquid" means here

Three things together make a control feel liquid:

1. **Squash on press.** The control gets slightly wider and shorter under the finger instead of shrinking evenly.
2. **Overshoot on release.** It passes its resting size once and settles. One bounce, never a wobble.
3. **Stretch in travel.** A moving indicator gets longer while it moves, because its front edge leaves before its back edge follows.

### One spring, three strengths

These become tokens in `style/tokens.wxss`. The curve column is for WXSS transitions. The stiffness and damping column is for gestures run in WXS, where the spring starts from the finger's speed. Overshoot figures are calculated.

| Token | Curve for transitions | Spring for gestures (mass 1) | Overshoot | Use for |
| --- | --- | --- | --- | --- |
| `--cy-spring-soft` | `cubic-bezier(.3,1.25,.4,1)`, 320 ms | stiffness 260, damping 26 | about 2% | Large surfaces: sheets, dialogs, wallet cards, toasts |
| `--cy-spring` | `cubic-bezier(.2,1.4,.5,1)`, 380 ms (the existing `--cy-ease-spring`) | stiffness 400, damping 30 | about 5% | Controls: buttons, chips, rows |
| `--cy-spring-bouncy` | `cubic-bezier(.34,1.56,.64,1)`, 450 ms | stiffness 300, damping 20 | about 10% | Small things under 96 rpx: icons, badges, like, tab bar icon |

The bouncy curve is the one already typed by hand 84 times in the code, so making it a token removes duplication instead of adding a new look. Stiffness 300 with damping 20 is the value shown in the Liquid Glass reference.

### Component by component

| Component | Motion | Built with |
| --- | --- | --- |
| Press state (`cy-pressed`, `cy-btn`) | Down in 80 ms to scale 1.02 wide by 0.95 tall for pill buttons; full-width rows keep the even 0.98. Release on `--cy-spring`. Every element that uses the press state gets the release transition, including the 69 screens that lack it. | WXSS transition |
| Tab bar | The touched icon dips to 0.86, then springs to 1 on `--cy-spring-bouncy`. A soft pill behind the selected icon grows from 60% width. Light haptic. Because each tab page has its own copy of the bar, the page being left records its tab, and the new page starts from that tab and animates to its own. | WXSS transition |
| Tabs and chips (`cy-tabs`) | The sliding indicator becomes the default. Its front edge runs on the control spring and its back edge on the soft spring, so it stretches while travelling and closes up on arrival. | WXS spring, two values |
| Switch (`cy-switch`) | The native switch stays, with a light haptic added on change. A custom thumb was considered and dropped: it would add only the thumb stretch, at the cost of rebuilding 94 uses and the native accessibility behaviour. | WXSS transition |
| Dialog (`cy-modal`) | Scale 0.92 to 1 on `--cy-spring-soft`; the backdrop fades in 200 ms. Exit stays a plain 150 ms fade and shrink. | WXSS transition |
| Bottom sheet (`cy-sheet`) | Opening moves from `@keyframes` to a spring, so a sheet can be caught and thrown back mid-opening. It may overshoot upward by at most 8 rpx, with the sheet's background extended below so no gap shows. Dragging works from the sheet body when its content is scrolled to the top. Release uses the finger's speed. | WXS spring in `utils/wxs/gesture.wxs` |
| Dropdown and popover | Grows out of the control that opened it: scale 0.9 wide by 0.6 tall to 1, origin at the trigger, on `--cy-spring`. | WXSS transition |
| Toast | Rises 16 rpx on `--cy-spring-soft`. Exit unchanged. | WXSS transition |
| Like and favourite | Already good. The two existing versions (420 ms and 220 ms) are unified on `--cy-spring-bouncy`. | WXSS, existing |
| Count badges and balances | A number that changes pops to 1.15 and settles; balances count up. | WXSS transition plus the existing `countUp` helper |
| Slide to confirm, message swipe row | The thumb or row follows the finger in the view layer and springs back with the finger's speed if released early. | WXS spring |
| Home recommendation cards | Per-card scale during the swipe moves from `setData` to WXS bound to the swiper's `transition` event. This binding is not documented by WeChat and must be tested on devices; if it fails, the scale effect is dropped in favour of a plain swiper. | WXS, to be verified |

### Rules

- Entrances may overshoot. Exits never do.
- One bounce only. If a second bounce is visible, the damping is too low.
- The bigger the surface, the smaller the overshoot: at most 2% on anything wider than half the screen.
- No rebound on payment confirmation, destructive confirmation or error states. Those stay calm.
- Every spring can be interrupted by a new touch and continues from where it is.
- With reduced motion on, springs become a 150 ms fade with no scale, and haptics are off (the `haptic()` helper already does this).
- Haptics are light and fire once per completed action, never during a drag.

### Deliberately left out

- **Glass refraction** behind buttons and cards: needs a shader.
- **Droplets that merge and split** (the "gooey" look): needs blur and contrast filters over live content, which blurs text and costs frames on iOS.
- **Springs on height.** Accordions and folds keep their current expand and collapse, because animating height on a spring would break the rule against layout animation. Their arrow and content fade can use the spring.

## Technical constraints

Everything in this plan can be built on the renderer the app already uses (WebView with glass-easel). Moving to Skyline is not needed and is not recommended for this work.

### Which technique drives which motion

| Motion | Technique | Why |
| --- | --- | --- |
| Press rebound, chip and tab selection, toggles, sheet and dialog entrances | WXSS `transition` with an overshoot `cubic-bezier` | Runs on the render thread, needs no script, and respects the project's rule against new `@keyframes`. |
| Anything that follows a finger: wallet carousel, draggable sheets, slide-to-confirm | WXS responsive events: touch handlers in a `.wxs` module that call `setStyle` and run a spring in `requestAnimationFrame` | WXS runs in the view layer, so a drag never waits for the logic thread. Available since base library 2.4.4. The page is told only once, when the gesture ends, through `callMethod`. |
| One-off sequences: pass reveal, ticket arriving, points counting up | Chained transitions switched by class, plus the existing frame-sequence component for 3D objects | The app already ships a key reveal as webp frames in `subpackagePass/frames`. |
| Haptics | `wx.vibrateShort({ type: 'light' })` | Levels exist since 2.13.0. The call fails on devices without them, so the failure must be swallowed. |

### What is not available

- **Real glass refraction.** Both references that bend the image use shaders (Skia, WebGL2). The wallet uses a mirrored copy instead, described in its own section.
- **`linear()` easing for true multi-bounce springs in CSS.** Android's XWeb supports it. iOS needs Safari 17.2 or later, and WeChat still runs on iOS 15. Treat it as an enhancement only: the overshoot `cubic-bezier` is the baseline everywhere.
- **`wx.createAnimation` and `swiper` easing.** Both only offer the standard ease curves, so neither can overshoot.
- **A system reduce-motion flag.** No WeChat API exposes it. The app's own setting in `utils/motion-preference.js` stays the source of truth, and every new motion must have a reduced branch.

### Why not Skyline

Skyline has real `spring()` worklets, gesture handlers and a `draggable-sheet`, which is attractive. It also drops things this app relies on: `-webkit-box-reflect` (the wallet's reflection), `this.animate`, page-level scrolling, sticky positioning and most pseudo-elements, and `<video>` is only partly supported. It is not available on Windows or Mac WeChat, so a WebView version would have to be kept anyway. Revisit it only if a single page, such as the wallet, still cannot hold 60 fps after the WXS rewrite.

### Performance budget

- Animate only `transform` and `opacity`. No animated `filter`, `box-shadow`, `height` or `top`.
- At most three wallet cards are drawn at once. The blurred backdrop cross-fades by opacity between two fixed layers, as it does today.
- No `setData` inside a touch-move handler anywhere in the app.
- Test floor: a mid-range Android phone from 2021 and an iPhone on iOS 15. A drag must hold 55 fps or better on both.

Sources: WeChat developer documentation for [WXS responsive events](https://developers.weixin.qq.com/miniprogram/dev/framework/view/interactive-animation.html), [animation](https://developers.weixin.qq.com/miniprogram/dev/framework/view/animation.html), [swiper](https://developers.weixin.qq.com/miniprogram/dev/component/swiper.html), [Skyline WXSS support](https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/wxss.html), [worklet spring](https://developers.weixin.qq.com/miniprogram/dev/api/ui/worklet/animation/worklet.spring.html) and [vibrateShort](https://developers.weixin.qq.com/miniprogram/dev/api/device/vibrate/wx.vibrateShort.html). Browser support for `linear()` and the iOS 15 floor are from memory, not from a page opened for this document, and should be confirmed on devices.

### Acceptance checks for every phase

- Only `transform` and `opacity` are animated.
- Every new motion has a reduced-motion branch, covered by the existing coverage test.
- Every spring can be interrupted by touch.
- Tested on a 2021 mid-range Android phone and an iPhone on iOS 15, not only in the simulator (owed by the owner; you cannot do this).
- The motion test's limits are the same or lower than before the phase.
