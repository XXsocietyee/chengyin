CONTEXT
Repo XXsocietyee/chengyin; WeChat mini-program in chengyinhub-xcx/. Read AGENTS.md at the root and chengyinhub-xcx/AGENTS.md and obey them.
OWNER GOAL (2026-12-07): the mini-program must replicate the owner-approved HTML prototype ONE-TO-ONE — same layout, sizes, colours, images, Chinese copy, interactions, and the same animations (incl. the spiral/perspective 3D motion). "It still looks like the old version" is the complaint to fix. Port, do not reinterpret, do not keep old styling.

SOURCE OF TRUTH: branch origin/design/prototype-web (`git fetch origin design/prototype-web`), folder prototype/ — read prototype/README.md first (file map, globals, method). The prototype is web/src/world/*.js|*.css + built web/mp.html (serve prototype/web and open mp.html at a 390x844 viewport). Read from that branch with `git show origin/design/prototype-web:<path>` or a separate worktree; do NOT copy the prototype into your branch.

METHOD (owner decision): translate from the RENDERED prototype — if you can run headless Chromium (try `npx -y playwright@1.49.1 install chromium` then a small playwright script), open mp.html, drive it to the state (globals GAMES, startGame(GAMES[i]) after OVR={style:null,pal:null}, openTools(), mapPopup(), openWalk(), xmasCity('sh'), S), read getComputedStyle of every element in your component and emit WXML/WXSS with px→rpx = px*750/390; screenshot the prototype states into docs/handoff/parity-20261207/cloud-<lane>/ for the local verifier. If no browser is available, translate directly from the prototype CSS/JS sources, still 1:1. Hand-port JS behaviour (events/state/timers → WXS or this.animate).

BASE AND PR: start from origin/xfer/parity2 (the integration branch: all earlier lanes merged; a LOCAL verifier lane keeps pushing there). Create branch cloud/xfer-<lane> from it. Open ONE DRAFT PR into base xfer/parity2. Before opening the PR, `git fetch origin && git merge origin/xfer/parity2` and resolve conflicts.
FILE OWNERSHIP: change only the paths listed under YOUR LANE, plus at most one-line hook lines in shared files (pages/play/index.js|wxml|json|wxss) — list every hook line in the PR. Other lanes run in parallel on the other areas.

HARD RULES
- No new @keyframes (tests/unit/motion-property-ratchet.test.js, ceiling may only go down); no transitions on layout properties; no `transition: all`; animate transform/opacity via WXS / this.animate / class-toggled transitions. Reduce Motion honoured (utils/motion-preference.js / behaviors/reduced-motion.js).
- WebView renderer with glass-easel; do NOT enable Skyline. WXS is ES5.
- No UI sound (haptics only, via utils/motion.js haptic()). Buttons, not swipes, for game interactions. Popups have no outlines.
- Colours/radii/font sizes via tokens (--lk-*, --cy-*, --gk-*); hex only on definition/decorative lines with trailing /* ds-ok */ (chengyinhub-xcx/scripts/ds-hardcode-gate.sh --ci must pass). Tap targets ≥ 44px. hover-class rules per scripts/component-attr-lint.js.
- Package size: do NOT raise the ratchet; images go to OSS: put source files under assets/xfer-20261207/<lane>/ and list them in docs/handoff/xfer-20261207-oss-manifest-cloud-<lane>.json (local path → upload/xfer-20261207/...), reference https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/... in code.
- Looks are UNIVERSAL and config-driven (any topic incl. player uploads, set via look_json / theme config) — EXCEPT 圣诞 (palette XMAS), which is only for the 圣诞寻树 topics and not offered in the editor. No topic-id special cases.
- Answers are judged on the server; never ship answers to the client.
- Run, from chengyinhub-xcx/: `npm ci` if needed, `npm run test:unit`, `npm run lint`, and from repo root `bash ci/xcx-check.sh` (needs ripgrep: install with `apt-get install -y ripgrep` or download the binary) + `bash chengyinhub-xcx/scripts/ds-hardcode-gate.sh --ci`. Do not edit files while a test run is in progress. Where an old test encodes a rule that contradicts the HTML (e.g. motion ≤350ms), the owner's "exactly the same as the HTML" wins: update that test with a one-line comment citing it. Never weaken other tests. A pre-existing failure `club-detail-g1a-fixes` (fixture date) may be ignored if still present.
- You cannot run WeChat DevTools; a local verifier will pixel-diff your screens against the prototype and may send fixes back. In the PR list exactly which DevTools page + fixture state shows each of your screens.

GIT
- Draft PR only. Never merge; never push to master, xfer/parity2 or any branch you did not create; no force-push of others' branches; no secrets.
- End every commit message with: Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
- End the PR description with: 🤖 Generated with [Claude Code](https://claude.com/claude-code)
- PR description: screen by screen what changed and the prototype source it came from; hook lines in shared files; tests run and results; what you could not do and why; judgement calls. You cannot ask questions during the run — decide and record.
