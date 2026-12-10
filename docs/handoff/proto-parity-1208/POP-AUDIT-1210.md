# POP-AUDIT-1210 · 游玩页弹层对齐标准弹层

Lane POP-STANDARD, branch `proto/pops-standard-1210`, cut from `origin/master` `66f89d41`.

**Owner feedback (12-10):** match pop-up colours to the app's standard pop-up, make the overall design feel more premium, and fix the X (close) icon, which doesn't look right.

**The standard.** All three parts take the look's palette from `popskin` (`components/proto-pop/palette.wxss`):
- the centred card is `components/proto-pop` (`.pp`);
- the bottom sheet is `components/proto-pop/sheet` (`.sh`);
- the close button is `<cy-icon name="close">` inside the look's circle. On the sheet that is 58rpx with a size-27 icon (`.sh__x`); on the centred card it is 62rpx with a size-31 icon (`.pp__x`).

**Out of scope:**
- camera and photo screens: prototype design, excluded by owner (12-10). #298 leaves every camera file untouched;
- the route-fly next-stop card (`pages/play/components/route-fly`, `.rcard`);
- the Christmas draw photo pop-up (`pages/play/components/xmas-finale`).

**Not checked in WeChat DevTools.** There is no simulator in the cloud. Every row below was checked against the source, the unit tests and the package-size gate only. The lead should verify in DevTools.

Status key:
- **standard**: already on proto-pop or proto-sheet, nothing to change.
- **fixed**: changed in this branch.
- **left**: not changed, with the reason given in the row.

| Pop-up | File (entry point) | Shell | Status | What was done / why |
|---|---|---|---|---|
| Help ladder (提示) | `pages/play/play-help.wxml` | proto-pop | standard | — |
| Hints viewed (提示 · stop name) | `pages/playkit/components/proto-sheets` (`hints`) | proto-sheet | standard | — |
| My status card (我的状态 / charCard) | `pages/play/play-overlays.wxml` `charOv` | proto-pop | standard | — |
| Character card (人物, tap a name in the page margin) | `pages/play/cast-play.wxml` `cast.card` | home-made half-sheet `.ccard` (own mask, radius, padding, no close button) | **fixed** | Moved into `<proto-sheet look kicker="人物">`, so it now has the look's surface, radius, drag handle and the standard close button. Deleted five `.ccard` / `.ccard-mask` shell rules. Content rows are unchanged. Close is now a direct unmount with no exit animation, same as before. |
| Cast list (人物表) | `pages/play/cast-play.wxml` | list-sheet → proto-sheet | standard | — |
| Quit confirmation (暂停 · 回到主题列表？) | `pages/play/index.wxml` `leavePop` | proto-pop | standard | — |
| Other plain confirms | `cy-modal-host` | Uses proto-pop on look pages (POP lane) | standard | — |
| Discard-changes confirm (放弃未保存修改？) | `pages/play/index.wxml` `sceneConfirm` | cy-modal (danger) | left | Registered danger confirm. POP.md keeps those on the danger-confirm gate. |
| Clue list (本局线索) | `pages/play/play-help.wxml` `clueDrawer` | list-sheet | standard | — |
| Clue module (本局线索 from the game panel) | `pages/play/index.wxml` `.sheet` `gmod` | Page-owned `.sheet` | **fixed** (close button) | The ✕ was `.psheet__x-i`, a background SVG with `#C4CBD4` hard-coded, and had no circle. It is now `cy-icon close 27`, and `.sheet__x` became the standard 58rpx circle in the look's ink colour (`--lk-ink`). The shell itself is still page-owned; see open items. |
| Evidence (证据卡) | `pages/play/play-help.wxml` | list-sheet | standard | — |
| Rewards (各站奖励) | `pages/playkit/components/proto-sheets` | proto-sheet | standard | — |
| Record (我的游玩记录, list and single-run card) | `pages/play/components/cy/theme-records` | proto-sheet | standard | — |
| Settings (设置) | `pages/playkit/components/proto-sheets` | proto-sheet | standard | — |
| Recap sheet (这一趟), proto-sheets version | `pages/playkit/components/proto-sheets` (`recap`) | proto-sheet | **fixed** | The score bar `.rc__fill` used a four-colour gradient (green, blue, purple, orange). It now uses the look's accent `--lk-a`. |
| Recap sheet (这一趟), chapter-flip finale version | `pages/playkit/components/chapter-flip` `.cfs__sheet` | Own sheet | **fixed** (close button + gradient) | The close glyph `.cfs__shxi` was two CSS bars rotated 45°. It is now `cy-icon close 27` in the standard circle, and the pseudo-element rules were deleted. The score bar `.rc__score-f` lost its four-colour gradient and now uses `--lk-a`. The shell was already aligned in POP-GEOMETRY (15rpx inset, radius per look). |
| Share sheet (分享卡) | `pages/playkit/components/proto-sheets` (`share`) | proto-sheet neutral light | standard | `.cb__fade` is a near-black scrim over the photo, not a colour gradient. |
| Tools (游玩工具) | `pages/play/components/tools-sheet` | proto-sheet | standard | — |
| Bag (背包) | `pages/playkit/components/proto-bag` | proto-sheet (switching) | **fixed** (close button) | `.pb-x` was an empty view, with the ✕ drawn by a `linear-gradient` on `::after`. It now contains `cy-icon close 27`, and the `::after` gradient was deleted. Badge, token and ticket artwork gradients (`.tok__`, `.pin__`, `.tkt__`) are illustrations and were kept. |
| Bag business forms (spend / quest / claim / pending / trade / co-op help) | `pages/play/theme-backpack.wxml` | cy-sheet + `tb-close` (close-sm) | left | These are forms with inputs and a pinned footer. proto-sheet has no footer slot (see POP.md), so moving them is a flow change on a live trading path. The test only allows the existing close-sm uses to go down, never up. |
| Plan sheet (方案) | `pages/play/theme-plan-sheet.wxml` | cy-sheet | left | Same reason as the bag forms. |
| Node operations (节点操作) | `pages/play/theme-player-ops.wxml` | cy-sheet + footer | left | Same reason as the bag forms. |
| Casebook (案件册) | `pages/play/play-topbar.wxml` | cy-sheet | left | Old-topic path. Same shell as the forms above. |
| Story tasks (延伸任务) | `pages/play/play-topbar.wxml` `.ks` | lk-pop centred card | **fixed** (close button) | The ✕ changed from close-sm 32 in a 64rpx circle to the centred-card standard: close 31 in a 62rpx circle (same as `.pp__x`). |
| Kit start card | `pages/play/play-stage.wxml` `.ks` | lk-pop | **fixed** (close button) | Same change as Story tasks. |
| Walk mode (边走边听) | `pages/play/components/walk-mode` | Full-screen mode | left | A full-screen state, not a pop-up. It has no close ✕: you leave through its controls. No gradients. |
| Map pop-up (mapPopup navigation) | `pages/play/components/map-popup` | proto-sheet neutral | standard | — |
| Verdict sheet (判定 win / fail) | `pages/play/components/play-verdict` | Full-screen verdict | left | Full-screen result layer from the prototype `.gres`, with no close ✕ (tap to continue). It uses the look's own background colour and no colour gradient. |
| AI score card | `pages/play/components/ai-score-card` | Inline card inside the stop sheet | left | Not a separate pop-up. |
| Stop sheet (station / advanced game, `cy-advanced-game`) | `pages/play/components/advanced-game` | Own `.ag` sheet | **fixed** (close button) | The ✕ changed from a bare close-sm 44 glyph with no circle to close 27 in the standard 58rpx circle, coloured by the look's ink. Moving the shell onto proto-sheet is still the SHEETS-A follow-up: it is on the live game path, and five contract tests pin the shell. |
| Game pop (gp2, old-topic task panel) | `pages/play/index.wxml` `.gp2` | Own sheet | left | Its close is already `cy-icon close 44`. This is the pre-look play path. |
| Chapter list (切换章节) | `pages/play/index.wxml` `chpick` | proto-pop list | standard | — |
| Journey journal (旅程手记) | `pages/play/index.wxml` `.sheet` `closeJournal` | Page-owned `.sheet` | **fixed** (close button) | Same as Clue module (`psheet__x-i` → `cy-icon close`). |
| Leaderboard (同行者榜) | `pages/play/index.wxml` `.sheet` `board` | Page-owned `.sheet` | **fixed** (close button) | Same as Clue module. |
| Scene sheet (roam / member scenes opened inside play) | `pages/play/index.wxml` `.psheet` | Shared `style/proto-sheet.wxss` | **fixed** (close button on the play page) | The play page now uses `.sheet__x` with `cy-icon close`. Roam pages keep their own `psheet__x-i`, which is outside this lane. |
| Score overlay (本局读数 / ranking) | `pages/play/play-overlays.wxml` `.pov` | Full-screen overlay | **fixed** (gradients) | The hero `.sc-hero` had an amber radial glow plus a blue-grey linear gradient; it is now a flat `--cy-color-play-page`. The player avatar `.sc-p__ava` gradient is now a flat `--cy-color-play-elevated`. Close is already `cy-icon close`. |
| Companion float card (陪伴角色) | `pages/play/components/play-companion` | Own floating card | left | Character stage, closed by tapping the backdrop, with no ✕. The only gradient is a black contact shadow. |
| Role card (俱乐部局身份卡) | `pages/play/index.wxml` `.rolecard` | Own glass card | left | Club-game identity card shown once per session, closed by tapping the backdrop. No colour gradient. Out of the look palette (club path). |
| Story full text (剧情全文) | `pages/play/components/story-sheet` | Own panel; the material is copied verbatim from popskin | standard (material) | Its close button is already `cy-icon close 27` in a circle. The test allow-list names the popskin material lines. |
| Chapter finale settle (`.finsheet`) | `pages/play/index.wxml` | Full-screen settlement | left | Owner-approved NRC-style full page (2026-10-28 artifact). Not a pop-up. |
| City story ending (`.ending__close`) | `pages/play/index.wxml` | Full screen | left | Full screen, not a pop-up. Keeps close-sm 44. |
| Issue / start-mode / tag option sheets | `play-help.wxml`, `index.wxml` | cy-option-sheet | left | App-wide option sheet shared by every page. Changing it here would reskin every other page too. |
| Team consent | `pages/play/index.wxml` | cy-sheet | left | Same reason as the bag forms (business form). |
| Slow task (慢任务) | `pages/playkit/components/playkit-slowtask` | cy-sheet | left | close-sm only when there is no look. With a look it uses the gk skin. |
| Toast | `cy-toast` | Global | standard | Already given the prototype's dark capsule in the POP lane. |
| Camera / photo screens (playkit-qa shot mode, playkit-photocheck, playkit-objectcard, playkit-scan, viewfinder layer, shutter row, 从相册选 / 跳过拍照) | `pages/playkit/components/playkit-{qa,photocheck,objectcard,scan}`, `pages/playkit/components/play-stage` | Prototype camera: large viewfinder with rounded corners | left | **Camera: prototype design, excluded by owner (12-10).** It is not a pop-up and must not be restyled as one. #298 changes no camera file; a test enforces this. |

## Gates (`tests/unit/pops-standard-1210.test.js`)

1. **Close-button glyph.** Every pop-up close button in `pages/play` and `pages/playkit` must contain `<cy-icon name="close…">`. Text ✕ / × / ✖ and empty views (an X drawn in CSS) fail. route-fly and xmas-finale are excluded.
2. **Old hand-made Xs stay gone.** `psheet__x-i`, `.pb-x::after` and the `.cfs__shxi` pseudo-elements must not come back.
3. **close-sm ratchet.** close-sm may stay only where this table says **left** (generic cy-sheet shells and full-screen pages). The count per file can only go down.
4. **No colour gradients in pop-up wxss.** Grey and black scrims pass. The allow-list holds only the popskin material and the collectible / chapter-gate illustrations, listed by selector.
5. **Cast character card shell.** It must use proto-sheet, and the old `.ccard` shell rules must stay deleted.
6. **Camera excluded.** No camera or viewfinder wxss is in the pop-up gates. On this lane's branch, the diff against master must not touch any camera or viewfinder wxss.

## Package size

The estimated total of all packages was **already 327B over the ratchet on master** (`package-graph-shipped` A3: 18256.3KB > 18256.0KB). This branch deletes more than it adds: the total is about 935B smaller than the ratchet. The `pages/play` estimate fell from 1947.7KB to 1946.8KB.

## Still open

- Move the page-owned `.sheet` shell (clue module, journal, leaderboard) onto proto-sheet. Each one has `is-out` animations and handlers in `pages/play/index.js`.
- Move the bag business forms and the stop sheet (`ag`) onto proto-sheet. That needs a footer slot in proto-sheet first.
- Roam pages: `psheet__x-i` (hard-coded `#C4CBD4`) is still used in `pages/roam` and `subpackageRoam/nearby`. Those are outside this lane.
