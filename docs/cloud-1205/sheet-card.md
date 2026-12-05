# Lane `sheet-card` (mini-program, branch `feature/cloud-1205-sheet-card`)

You are a cloud agent working on Chein / 城瘾, a city-exploration quest game. This repo is `XXsocietyee/chengyin`; the WeChat mini-program is in `chengyinhub-xcx/`. The owner's goal is award-level design. A coordinator session on the owner's Mac reviews and integrates your branch. You cannot ask questions during the run: make the best decision and record every judgement call in the PR description.

## Where to start

Build on two open pull requests, stacked: #58 (`feature/sheet-spring`, the sheet opens on an interruptible spring) and #62 (`feature/cloud-1205-sheet-height-on-58`, the popup height follows its content). Branch from `origin/feature/cloud-1205-sheet-height-on-58` and open your DRAFT pull request against that branch. Read both PRs' code first (`components/cy/sheet`, `components/cy/modal`, `components/cy/tabs`, `components/cy/pane`, `utils/wxs/fit.wxs`, `utils/wxs/gesture.wxs`, `behaviors/content-fit.js`) and reuse them; do not build a parallel sheet.

## The owner's rule (2026-12-05, second instruction of the day)

"Look closely at the pop-up transition animation. All pop-ups in mini-programs or apps that include a toggle function should look like this." A toggle function means the popup switches between views inside it: tabs, segments, steps, pages. The earlier rule still holds: the popup's height follows its content. This rule adds how the popup looks and how the switch moves.

## The two references, frame by frame

1. https://x.com/_Kavsoft/status/2121680258139312440 ("Resizable scrollable sheets"). The main reference.
   - The popup is a **floating card**: detached from the screen, inset about 24 rpx from the left, right and bottom edges. All four corners are rounded. The bottom corners follow the phone's own corner curve (large, about 80 to 90 rpx on modern iPhones); the top corners are smaller, about 48 rpx. Dark surface, no border.
   - Pages switch **horizontally inside the card**. The outgoing page slides out one side and the incoming page slides in from the other, clipped by the card. The page follows the finger 1:1 when dragged; a button (Continue / Allow / Get Started) does the same switch.
   - **The card's height changes continuously with the switch progress**: halfway through a swipe the card is halfway between the two pages' heights. It does not wait for the swipe to finish and then resize. Releasing early springs back, and the height springs back with it.
   - The primary button stays pinned at the card's bottom while the height changes.
   - Drag down on the card to dismiss.
2. https://x.com/LucasReedft2i/status/2127696322501181809 ("Paywall sheet that grows into a page").
   - The card rises from the bottom, small, and settles at its content's height.
   - Dragging it up **grows it into a full page**: the insets shrink to zero, the corners grow to the screen's corner radius, the backdrop darkens. One continuous spring, reversible by dragging down.

Follow these closely, not "inspired by".

## How to build it within this repo's rules

- The motion ratchet forbids transitions on layout properties and new `@keyframes`. Keep the transform-only approach from #62: layout height changes are played back as transforms, measured once per page.
- Live height during a swipe: measure each page's height once when the popup opens or its content changes (one selector query per page). During the drag, in WXS (`utils/wxs/fit.wxs` / `gesture.wxs`), compute the interpolated height from the swipe progress and apply it as the same top-group translate that #62 uses; the panel's layout height is the taller of the two pages for the duration of the gesture, so no layout change happens per frame. Release on the standard spring from the finger's velocity; interruptible.
- The floating card: inset and corner radii as tokens in `style/tokens.wxss` (`--cy-comp-sheet-float-inset`, `--cy-comp-sheet-float-radius-top`, `--cy-comp-sheet-float-radius-bottom`). The bottom radius should read the device's safe-area to choose a large radius on notched phones and a small one on phones with square corners.
- Grow into a page: animate inset and corner radius with `transform: scale` on the card plus a mask or clip on separate corner layers; never animate `width`, `height`, `margin` or `border-radius` directly if the ratchet forbids them. If a faithful grow-into-page is impossible within the ratchet, ship the floating card and live-height paging, and report exactly what blocked the grow.
- Reduced motion: no slide and no glide; the new page cross-fades in 0.15 s and the card takes its new height at once.

## Tasks

1. **Prototype page first:** `design/prototypes/motion-1205/sheet-card.html`, one self-contained HTML file (inline CSS and JS, system fonts, no external requests of any kind). A 390 x 844 phone frame on desktop, full screen on a phone. Show: a three-page onboarding-style card (Kavsoft), a tabbed card (backpack: 物品 / 线索 / 任务) with live height on swipe and on tab tap, and a card that grows into a page. A small drawer: reduced motion, and the standard and soft springs. Build it with the same technique as the components, so approving the page approves the real thing.
2. **Components:** `cy-sheet` gets the floating-card look as the default for any sheet whose content switches (a `cy-tabs` or `cy-pane` inside it), and a `float` property to turn it on or off elsewhere. Add horizontal finger-tracked paging to `cy-pane` (or a new small `cy-pager`) with the live-height link. Tabs and buttons drive the same switch.
3. **Adopt:** the popups #62 already adopted (play backpack, merchant AI-NPC intro, safety rating sheet) and any other sheet or dialog that switches content. List them all in the PR.

## Repo rules

- Read and obey `AGENTS.md` at the root and `chengyinhub-xcx/AGENTS.md`. Public repo: no secrets, hosts or private material. Do not touch backend code, the admin UI, CI or deployment.
- Install with `npm ci`. Before pushing run `npm run lint`, `npm run test:unit` and `bash ci/xcx-check.sh`, and paste the summary lines. Do not edit files while `test:unit` or `lint` runs (their prepare step aborts). A full unit run takes about 8 minutes.
- Ratchets: no new `@keyframes`; no layout-property transitions; every tappable element needs `hover-class`; every displacement animation needs a reduced-motion branch. `cy-sheet` is used in about 160 places; its contract tests (including `sheet-spring-contract` and `content-fit-*`) must stay green.
- No WeChat DevTools: unit-test the WXS interpolation in node, check the HTML in a headless browser if one installs (zero console errors, zero network requests, screenshots committed). Say plainly that a device check is owed.
- Commits in Chinese with a type prefix, matching `git log`. Push and open a DRAFT PR. Never merge, never push to `master` or to the two base branches, never force-push a branch you did not create.

## Owner's standing rules

Motion is physics and interruptible, no keyframe fakery, no confetti or particles. No UI sound; one light haptic per completed switch, none during a drag. Every action reachable by a button; swipe is an extra, never the only way. Popups have no outline or border. Text stays legible throughout. Follow the reference closely.

## Final message

Branch and PR link; how live height is built and why it passes the ratchet; test and lint output; every popup changed; what was not possible; every judgement call; what the owner should try first on a phone.
