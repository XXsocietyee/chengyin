# SHEETS-A · r7 sheets: 人物表 / 我的状态 / 本局线索 / 证据卡 / 站点卡

Prototype refs come from `scripts/_proto_states.js`, with `STATES=cast,charCard,cluesList,evidence`. They are saved as `sheetsA/<theme>-<state>.jpg`. The themes map to looks as follows:
- yimao = Stardust;
- chidao and qifeng = Paper;
- yeye = Survival;
- jiuwu = Cyber.

| State | Prototype | Difference (before) | Fix | Still open |
|---|---|---|---|---|
| cast | `sheetsA/*-cast.jpg` · stop.js:148 | Full black page 登场人物 with hairline rows and 收起 | PR #155: `list-sheet` (proto-sheet shell + look skin). Shows 人物表 / 这条线上的人, rows of 首字 · name · identity, and 好的. The player row appears only after the player has a name or identity. | — |
| charCard | `sheetsA/*-charCard.jpg` · stats.js:34 | Full page with a silhouette figure and the 属性 / 进度 panels | PR #156: a proto-pop centred card titled 我的状态 / 行路人 (or the player's name). It has a 5-axis radar (first 3 attributes + 眼力 + 脚程, accent from `--lk-a`), red / yellow / green bars, fact cells, trait chips, and 打开背包 / 好的. | 行动次数 and 一次答对 aren't in the client play state, so the cells show only numbers that exist. The prototype's rule note isn't copied. |
| cluesList | `sheetsA/*-cluesList.jpg` · stop.js:150 | 线索册 half drawer with its own panel and copy | PR #155: 本局线索 / 你已经知道的. Rows are finished stops (no. · passText · name) plus collected clues. When empty it shows 完成站点后，答案和选择会记在这里。 and 好的. | The drawer's 背包 shortcut is gone; the bag stays in the top bar. |
| evidence | `sheetsA/*-evidence.jpg` · stop.js:151 | Centred top card | PR #155: bottom sheet 证据卡 / N 张, one row per card. When empty it shows 打卡站拍的照片会变成证据卡。 and 好的. | Mini-program evidence cards are text (passText), not photos, so they show as rows, not the prototype's photo grid. |
| station sheet (arrive / challenge / hintLink) | games.js:282 `playStop` | Almost empty black sheet showing title, 进行中 and 继续故事 | **Not changed (open).** | See below. |

## Station sheet: findings, not yet fixed
- **What the sheet is:** it is `cy-advanced-game` (index.wxml:108). Its body only draws random, branch, multiplayer and leaderboard cards. The game itself is the page's playkit, which hides the panel once `playKit.kit` is set.
- **Why it's empty in the harness:** in preview the kit comes from `node.previewKit` (advanced-game/index.js:139). The official-theme fixtures fed by `_shot_states.js` have no `previewKit`, so no kit is picked and the empty shell shows. In real play, `pickPlayKit(view)` fills the kit from the server view.
- **What the prototype does:** there is no empty station sheet. `arrive` / `challenge` plays the game inline under the stop card, in a pop shell, or full-screen. Those game skins belong to the kits lanes.
- **Suggested next step:**
  1. Give the harness fixture a `previewKit` per stop. It could be built from the node's template, the same way publishkit preview does.
  2. Move the `ag` shell onto `proto-sheet`. That means updating the contracts in `play-game-shell-1121`, `audit-f02-owner-defaults`, `sheet-top-safe-area`, `z-index-ceiling` and `overlay-levels`.

  I didn't do a blind shell swap: I have no DevTools to check it in the cloud, and it is on the live game path.

## Tests
- Full `npm run test:unit`:
  - PR #155 branch: 19986 tests, 19984 pass, 1 fail;
  - PR #156 branch: 19989 tests, 19987 pass, 1 fail.
  - The one failure on both is `play-package-split-guard` (A3 size). It fails the same way on master.
- `npm run lint` PASS, `ds-hardcode-gate --ci` PASS.
- `ci/xcx-check.sh`: only `verify-mini-artifacts` is red locally. That manifest is per-SHA and regenerated in CI.

## Package (`scripts/lib/package-graph.js` estimate vs master)
- PR #155: pages/play +763 B, MAIN −37 B.
- PR #156: pages/play +889 B, MAIN ±0.
