# Round 2 — kitsA / kitsB (2026-12-08)

Your first run ended without a PR. Continue on YOUR EXISTING branch (proto/kitsA-1208 or proto/kitsB-1208): `git fetch origin && git checkout <branch> && git merge origin/master` (master now includes Cursor #94–#111 = PR #112). Re-read your BRIEF-<lane>.md and your own report table on the branch; finish EVERY game in your list (state the count done / total in the PR). Then open the draft PR.

Coordination: kitsB OWNS pages/playkit/components/play-stage/** — kitsA must not edit it (kitsA's earlier play-stage edits conflict with kitsB; kitsA: revert your play-stage changes or move them into your own components; kitsB: keep the shell). kitsA OWNS pages/play/components/play-verdict/** and gk-result.

Add these audit findings (PR #116 AUDIT.md §3–§4) to your lane:
- Haptics must match the prototype exactly (wx.vibrateShort chained with setTimeout for multi-pulse patterns; respect reduced motion):
  - Game correct: prototype games.js:74 `[15,40,25]` ONCE. Today gk-result.js:41 + play-stage:317 + onComplete fire 3–4 times → one pattern only. (kitsA owns gk-result; kitsB owns play-stage — kitsB removes the play-stage duplicate.)
  - Game wrong: games.js:77 `60` ONCE; remove the extra light pulse from mistake-cooldown.js:26 (kitsA).
  - kitsB: dice3d.js:276/305/340 tier select / hold / failed reroll → add; dice + coin vibrate on press (dice3d.js:317), not on landing; photo shutter vibrates when the photo is taken (games.js:220), not on submit.
- kitsB: AU-B9 accelerometer is shared without ref-counting (play-help-panel.js:190-235 vs ball-shake) → use utils/play-shake.js holdAccelerometer everywhere.
- kitsB: AU-B7 Android back / iOS swipe during a full-screen game leaves the play page and loses the game → bind cy-back-guard to the game stage show state.
- Per-look skin: games must read `themeLook.skinOf(look,'answer')` for the answer mark (not only style) so the editor's 答对记号 option works.

Reference shots: origin/proto/brief-1208:docs/handoff/proto-parity-1208/shots/proto/ (theme states). Capture game references yourself from the prototype (startGame then the kit) as before.
