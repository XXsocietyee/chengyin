# proto-parity-1208 · POP lane (pop-ups, sheets, press feedback)

Branch `proto/pop-1208` (from `master`, with PRs #94 #98 #99 #100 #106 merged in first because they touch this lane's files).
Spec: `origin/design/prototype-web` `prototype/web/mp.html` at 390×844, driven in headless Chromium. Reference screenshots: `docs/handoff/proto-parity-1208/pop/<look>-<state>.jpg` (4 looks × 15 states, all ≤150KB).
Looks captured: `stardust` (一猫三主 / default), `paper` (迟到情书 / yellow), `survival` (爷爷的画 / blue), `cyber` (旧物罢工 / default).

**Not verified in WeChat DevTools** — this lane has no simulator. Everything below was checked against the prototype's computed styles and source, by unit tests and by the static gates only. The lead's pixel diff is the first real render.

## What was already there

An earlier lane (xfer-20261207 POP) had already ported the four pop-up materials (`components/proto-pop/**`), the grow-from-pressed-control springs (`morph.wxs`) and a page-level press spring (`utils/wxs/press.wxs`). I compared those value by value with the prototype dump and found them accurate, so I did not restyle them. The gaps were in where they are used and in behaviour.

## State table

| State | Prototype screenshot | Difference found | Fix commit | Still open (why) |
|---|---|---|---|---|
| Chapter list (切换章节) | `pop/*-chapters.jpg` | Mini-program showed an old bottom sheet with cover thumbnails (`.chpick`). Prototype (`walk.js`) is a centred `pop--list`: kicker 切换章节, title 跳到哪一章？, one 48px button per chapter, current chapter primary. | `aac7f802` | Prototype rows carry no status; I kept one word at the row end (已完成 / 到访后解锁 / 未解锁) because locked chapters must stay explained. The orphaned `.chpick*` styles were deleted in round 2. |
| Confirm / modal | `pop/*-confirm.jpg`, `pop/*-rights.jpg` | `proto-pop` existed but nothing used it; every confirm on the play page rendered the generic `cy-modal`. | `7fd9b66f` | Dialogs with a text input or a customer-service button, and registered danger confirms (`cy-danger-confirm`), still use the old skin. |
| Navigation pop-up (`mapPopup`) | `pop/*-map.jpg` | PR #98 had replaced the `mapPopup` port with the `vmap.js` route card (no map, different copy and buttons). Restored `mapPopup` (turn arrow, baked flat map with 跟随/全段, metres + ETA, 导航去这里 / 好的) and rebuilt it on the shared sheet: grows out of the radar, drag down to close, light card on a light map, buttons per look. Layout converted px → rpx. | `7fd9b66f` | **Overrides part of PR #98** — see "Decisions". |
| Backpack sheet | `pop/*-bag.jpg`, `*-bagclues.jpg`, `*-bagtasks.jpg` | Card height jumped on tab change (the height glide was wired to `cy-sheet`, but the bag now sits in `proto-sheet`). Tab change was a vertical cross-fade; prototype slides the new page in horizontally from the direction of travel (26px). | `7fd9b66f` | No pinned primary button: the bag has no primary action and `proto-sheet` has no footer slot yet. Single entry (top-bar bag button) was already done by an earlier lane. |
| Tools sheet (`openTools`) | `pop/*-tools.jpg` | 背景音乐 / 旁白 were hidden from the tools sheet; prototype mp flavour shows them as the first rounded card. | `9e4c45e3` | Prototype groups 暂停 / 切换章节 / 旅程手记 / 我的权益 / 足迹 / 提醒 / 同路的人 as rounded cards above the title, with plain list rows below. Mini-program is still one flat list with the title on top: the 33 rows live in `pages/play/index.wxml` with business conditions, outside this lane. |
| Settings sheet | `pop/*-settings.jpg` | Matched (rows, 46×28 toggle, copy). Only the press feedback changed. | `7fd9b66f` | — |
| Story full-text sheet | no direct prototype state (uses the generic `.sh` material; see `pop/*-cast.jpg`, `*-rewards.jpg`, `*-hints.jpg`) | Full-width panel in the app's default colours with an old scale-and-dim entrance. Now a floating card in the look's material that grows from the tapped row and retracts into it. | `70b05fbf` | The page behind still scales to 0.94 (`.play--scaled` in `pages/play/index.wxss`); the prototype does not scale the page. |
| Toast | `pop/*-toast.jpg` | Bordered pill in panel colour. Now the prototype's dark capsule (rgba(20,20,22,.9), white 13px, radius 18, no border, no shadow). | `9e4c45e3`, `70b05fbf` | Weight 600, bottom offset 120px and fade-only entrance need a variant inside the global `cy-toast`, which is outside this lane. |
| Finale done sheet (`recapSheet` 这一趟) | `pop/*-recap.jpg` | Not ported. | — | `.finsheet` is ~200 lines of page-owned markup and styles in `pages/play/index.*`. Reference captured for the finale / play-page lane. |
| Greeting pop (`greet`) | `pop/*-greet.jpg` | Reference only; belongs to the character lane. | — | — |
| Press feedback | prototype `spring.js` | Buttons inside pop-ups, sheets, backpack and navigation used a CSS hover transition as an approximation. They now run the real two-axis spring (press k520 c30, release k300 c11, wide controls .975×.96). A control pressed inside a pop-up is recorded as the origin of the next pop-up (prototype `LAST_PRESS`). | `aac7f802`, `7fd9b66f` | A touch on a page-owned row inside the tools sheet still reaches the page-level delegate, which can also squeeze a control lying behind the sheet. That predates this lane. |
| Pop-ups with switching (owner rule) | — | Backpack: floating card inset 24rpx from sides and bottom, all corners rounded, no border; pages switch horizontally with the tab buttons; height glides to the new content height in 0.55s, cubic-bezier(.45,0,.2,1), no bounce, using transform + clip-path only (one-off `min-height` pin when shrinking). | `7fd9b66f` | Tools → settings stays two separate sheets, as in the prototype. |

## Decisions I made without being able to ask

- **PR #98's route card was replaced.** The brief names the navigation pop-up as `mapPopup`, and the radar tap in `play-topbar.js` is commented "原型点雷达 → 导航弹层(mapPopup)". #98 swapped it for the `vmap.js` `.rcard`. I restored the `mapPopup` version from `master` and built on it. The rest of #98 (sheet radius, transparent mask) is kept. If #98 merges first this branch still merges cleanly because it contains #98.
- **Backpack inset is 24rpx, not the prototype's 8px.** The brief states 24rpx as the owner rule for pop-ups with switching; other sheets keep the prototype's 8px.
- **Close buttons, tabs and slots also get the press spring.** The prototype's `LIQ_PRESS` list covers buttons, options and pills but not `.sh__x`, `.pop__x` or the bag tabs. The brief asks for the spring "on every button", so I applied it to all of them.
- **Chapter rows keep a status word** (see table).
- **Look is read from the page's `lookClass` only** (which comes from `look_json`), never from a topic id. Pages without a look are unchanged.

## Hook lines in shared files

- `pages/play/index.wxml`: chapter picker block replaced by one `<proto-pop id="chpick" …>` line; `look` / `reduced-motion` attributes added to `<cy-map-popup>`; `<cy-story-sheet>` wrapped in `<view class="{{lookClass}}">` on the same lines (no line shift) with a `look` attribute.
- `pages/play/index.json`: registers `proto-pop`.
- `pages/play/index.js`: `chapterPick.acts`, `onPickChapterAct`.
- `pages/play/utils/play-stage-pops.js`: `chapterPickActs` builder and `_chapterPickActs`.
- No new pages or routes. No new images, so there is no OSS manifest for this lane.

## Tests changed because they asserted the old look

Each carries a one-line reason in the test: `f-play-20261111`, `fe-story-visit-gate`, `play-chapter-pick-sub` (rewritten), `action-ledger` (chapter-pick control id), `audit-f02-owner-defaults`, `audit-f02tail-owner-defaults`, `content-fit-wiring`, `popup-navigation-height-runtime` (two new sandbox dependencies). New: `tests/unit/proto-pop-1208.test.js`.

## Round 2 (lead DevTools feedback r2 + audit items)

| Item | What changed | Commit | Still open |
|---|---|---|---|
| Tools sheet rows | Rows follow the prototype's `openTools` order: music / narration card → rounded cards (暂停这一局 · 切换章节 · 旅程手记 · 我的权益 / 入场码 · 自动记录足迹 · 到点提醒 · 同行者榜) → topic name → plain rows → 设置 → 回到主题列表 (new, with the prototype's leave confirm). Page rows only gained a `data-t` marker; handlers and line numbers are untouched. | `0ed68435` | Real features the prototype does not have (扫码到达, 本局读数, 得分, leader rows…) are kept: leader rows stay on top, the rest sit lower in the list. 同行者榜 keeps its name rather than 同路的人 (a test pins the word and it is a leaderboard). |
| Backpack stat tiles | Always three tiles (生命值 / 体力 / 幸运值). A stat the topic does not track shows "—" with an empty bar; no invented numbers. | `0ed68435` | — |
| Navigation pop-up without a baked map | Opens anyway with the stop name and, when location gives one, the distance; no map block and no estimate. | `0ed68435` | The prototype always has a map; drawing one needs the baked layout. |
| AU-X5 nav card colours | Superseded: the pop-up is the prototype's `mapPopup` again, whose card is neutral by design (dark, light on a light map); buttons and close button follow the look. | `7fd9b66f` | — |
| AU-07 centred pop-ups | Plain confirms on look pages use `proto-pop` via the modal host; chapter list and the tools "leave" confirm too. | `7fd9b66f`, `0ed68435` | Input / customer-service dialogs and registered danger confirms keep `cy-modal`. |
| AU-09 toast | Weight 600, line-height 1.5, fade only, on top of the colours from round 1. | `0ed68435` | Bottom offset left alone: a test requires the lifted toast to clear the start button. Duration stays 2.0s (prototype 2.2s). |
| AU-X6 story sheet background | Done in round 1 (look material). | `70b05fbf` | — |
| AU-B7 back key | Pop-up, bottom sheet (bag, tools, settings, navigation) and story sheet close on Android back / iOS swipe instead of leaving the page. | `0ed68435` | Full-screen play, node sheet, walk and finale belong to other lanes. |
| "Plain press" topic option (theme lane) | Controls inside pop-ups honour `press: PLAIN` like the page does. The sheet close button no longer has a spring (the prototype's list never included it). | `47ac65a8`, `f074e97d` | — |

## Verification

On head `f074e97d` (master 50fb6743 merged):

| Check | Result |
|---|---|
| `npm run test:unit` (full) | 19,904 tests: **19,903 pass, 0 fail**, 1 skipped |
| GitHub CI on the PR head | 28 checks passed, 6 skipped, 0 failed |
| `npm run lint`, `ds-hardcode-gate.sh --ci`, `ci/xcx-check.sh` | pass on the previous head `47ac65a8`; re-running on `f074e97d` when this was written (CI's static jobs already pass on it) |

Still not rendered in WeChat DevTools by this lane.

## Package size

| | master 50fb6743 | This branch | Limit |
|---|---|---|---|
| MAIN source bytes (ratchet) | 3,093,010 | 3,095,702 | 3,095,934 |
| MAIN est | 1,986,802 | 1,991,538 (+4.6KB) | +20KB budget |
| pages/play est | — | 1,996,368 = 1949.6KB | 1950KB hard cap |
| pages/playkit est | 751,158 | 752,070 (+0.9KB) | — |

Both ratchets pass, but with almost no room: **232 bytes** under the MAIN source ceiling and **0.4KB** under the play cap. To get there I moved the play-only row stylesheet out of the main package (`pages/play/proto-rows.wxss`), deleted the orphaned `.chpick` styles, and shortened repeated gate comments. The next lane to add anything to MAIN or pages/play will go red, so the baseline / play package needs the lead's attention.

## How to see each state in DevTools

Open `pages/play/index` on a topic whose `look_json` style is STARDUST, PAPER, SURVIVAL or CYBER.

- Chapter list: ⋯ → 切换章节 (topic with more than one chapter).
- Confirm: any `modal.show` on the play page.
- Navigation: tap the top-left radar once the baked map has loaded.
- Backpack: top-bar bag button, then switch 物品 / 线索 / 任务 and open an item.
- Tools / settings: ⋯, then 设置; 回到主题列表 is the last row.
- Story sheet: 旅程手记 → tap a row.
- Toast: any `app.tips` on the play page.
