# Lane `sheet-height` (mini-program, branch `feature/cloud-1205-sheet-height`)

You are one of eight cloud agents working in parallel on Chein / 城瘾, a city-exploration quest game with a WeChat mini-program (this repo, `XXsocietyee/chengyin`, folder `chengyinhub-xcx/`) and an iOS app. The owner's goal is award-level design. A coordinator session on the owner's Mac reviews and integrates your branch. You cannot ask questions during the run: make the best decision and record every judgement call in the pull request description.

## Goal

The owner's rule, given on 2026-12-05 with a reference video: **the height of a pop-up must change when a tab inside it is tapped.** A popup fits its current content. When the content inside changes (a tab, a step, an expanding section), the popup glides to the new height in one motion. It never keeps a fixed height with empty space, and it never jumps.

Deliver two things on one branch, as one DRAFT pull request against `master`:

1. A self-contained HTML prototype page, `design/prototypes/motion-1205/sheet-tabs.html`, for the owner to approve the feel on a phone. (Another lane is adding `wallet.html` and `springs.html` to the same folder on a different branch; create the folder if it is not there and do not depend on their files.)
2. The behaviour in the shared popup components: `components/cy/sheet` first, then `components/cy/modal`, wired to `components/cy/tabs`, and adopted by the popups that contain tabs today.

## The reference, frame by frame

https://x.com/TrninhHuy1/status/2114763310243746015 (a four-step bottom sheet; analysed at 15 frames per second).

- The sheet is anchored to the bottom of the screen. The primary button and the page dots at the bottom never move.
- On a step change the top edge glides to the new height: taller content moves the edge up, shorter content moves it down. One continuous motion of about 0.5 s. No visible bounce. No jump at the start or the end.
- The close button rides the top edge.
- The outgoing title and subtitle slide out to one side and fade, with a slight blur while travelling. The incoming ones slide in from the other side. Direction follows order: going to a later tab, content travels left; going back, it travels right.
- The hero object stays in place and changes in place (a shader morph in the reference; for us a cross-fade in place is enough).
- Height and content change at the same time on the same curve. No hard clipping edge is ever visible across text. The page behind the popup does not move.

Follow this closely. The shader icon morph is out of scope.

## The constraint that shapes the build

This repo's motion ratchet forbids transitions on layout properties, `height` included, and forbids new `@keyframes`. The approved motion plan also said "no springs on height". The owner's new rule is about what the player sees, not about which property is animated, so build the glide with `transform` and `opacity` only:

- Let the panel take its new layout height at once, then play the difference with a transform (first, last, invert, play): measure the panel height before and after the content switch with one selector query each, offset the panel by the difference with `translateY`, and release the offset to zero on the soft spring curve.
- Keep the pinned footer visually still by giving it the opposite offset during the glide, or by placing it outside the moving layer.
- When the panel gets shorter, the moved panel would uncover the page behind at the bottom. Extend the panel's background below its bottom edge so no gap can show (the same trick the plan uses for the sheet's small upward overshoot).
- Content: the outgoing block and the incoming block cross-slide with `translateX` and `opacity`. Blur is not allowed in the animation budget; leave it out.
- A centred modal changes height from its centre: move its top and bottom edges apart with transforms on separate cap and middle layers, or use the same invert-and-play approach on the panel with the content cross-fading. Rounded corners must not distort.
- Reduced motion: no glide and no slide; the popup takes its new height at once and content cross-fades in 0.15 s.

If the ratchet's wording makes a transform-only solution impossible somewhere, stop and report that case; do not weaken the ratchet.

## Spring values

Use the soft strength for the height (large surface): CSS `cubic-bezier(.3,1.25,.4,1)` at 320 ms, about 2% overshoot, or stiffness 260 and damping 26 at mass 1 where a real spring is run in WXS. If any bounce is visible on the top edge on a phone, fall back to a curve with none. Another lane is adding `--cy-spring-soft` to `style/tokens.wxss`; if it is not on `master` yet, define the curve once in your component with a comment naming the token it will become, so the later merge is a one-line change.

## Tasks

1. **Prototype page first.** One self-contained HTML file: inline CSS and JS, system fonts (`-apple-system, 'PingFang SC', sans-serif`), inline assets only, no CDN, no external requests of any kind. A 390 x 844 phone frame on desktop; full screen on a phone. Show: a bottom sheet with three tabs whose contents have clearly different heights and a pinned primary button; a four-step sheet like the reference with page dots; a centred dialog with two tabs. Reuse the mini-program's own sheet look (read `components/cy/sheet`, `components/cy/tabs`, `style/tokens.wxss`). Add a small drawer with: reduced motion on/off, and a slider for the glide's duration or spring so the owner can tune it. Build it with the same transform-only technique you will use in the component, so approving the page approves the real thing.
2. **`cy-sheet`.** Add content-fitting height changes: a public way to announce "my content is about to change" and "my content changed" (or an observer), which runs the glide. It must be opt-out, not opt-in, for sheets whose body is not a long scroller; sheets at their maximum height that scroll internally keep their height.
3. **`cy-tabs` inside a popup.** When `cy-tabs` sits inside `cy-sheet` or `cy-modal`, a tab change runs the content cross-slide in the direction of the tab order and triggers the height glide. Tabs remain tappable buttons with `hover-class`.
4. **`cy-modal`.** The same for centred dialogs.
5. **Adopt.** Find every popup whose content switches by tab or step (search templates that contain `<cy-sheet` or `<cy-modal` together with `<cy-tabs` or hand-made tab switches inside the popup; many pages have tabs on the page and a sheet elsewhere, which do not count). Move each to the new behaviour and list them in the PR.

## Repo rules you must follow

- Read and obey `AGENTS.md` at the root and `chengyinhub-xcx/AGENTS.md` before editing. This is a PUBLIC repo: no secrets, hosts or private material. Do not touch backend code, the admin UI, CI workflows or deployment.
- Work in `chengyinhub-xcx/`. Install with `npm ci`. Run `npm run lint`, `npm run test:unit` and `bash ci/xcx-check.sh` (from the repo root) before you push, and paste the summary lines into the PR.
- `npm run test:unit` and `npm run lint` begin with a prepare step that aborts with "source changed during generation" if any file changes while it runs. Do not edit files during a run. A full unit run takes about 8 minutes.
- Ratchets: no new `@keyframes`; no transitions on layout properties (width, height, margin, padding, top, left, font-size, gap, `all`); every tappable element needs `hover-class`; every displacement animation needs a reduced-motion branch (`behaviors/reduced-motion.js` in components, `readReducedMotion` from `utils/motion-preference.js` in pages). `cy-sheet` is used in about 159 places and has contract tests; they must still pass.
- WeChat DevTools is not available to you. Unit-test the measuring and offset logic in node, and check the HTML page in a headless browser if one can be installed (zero console errors, zero network requests, screenshots of each state committed beside the page). Say plainly that a device check is still owed.
- Branch from `origin/master`. Commits in Chinese with a type prefix (feat/fix/chore/docs), matching `git log`. Push the branch and open a DRAFT pull request against `master`. Never merge, never push to `master`, never force-push a branch you did not create.

## The owner's standing design rules

1. Motion is physics and can be interrupted: tapping another tab mid-glide continues from where the popup is. No keyframe fakery. No confetti, particles or dissolves.
2. Restraint: one motion per change. Cut taglines, helper text and secondary labels.
3. No UI sound effects. One light haptic per tab change through the existing `haptic()` helper, none during the glide.
4. Every action is a tappable button; never require a swipe. Popups are centred or bottom-anchored with no outline or border.
5. Follow the reference closely, not "inspired by".
6. Text stays legible throughout the motion.

## Final message and PR description

State: the branch and PR link; how the glide is built and why it passes the ratchet; test and lint output; every popup changed; what is not verified on a device; every judgement call; and what the owner should try first on a phone.
