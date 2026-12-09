# SHEETS-B · r7 弹层对齐（record / rewards / settings / recapSheet / shareCard / hintsList / rewardCard）

分支 `proto/sheetsB-r7-1208`（自 master `db067639`）。原型参考图：`shots/sheetsB/proto-<外观>-<状态>.jpg`，由 `scripts/_proto_states.js` 渲染（yimao 对应星尘，chidao 对应纸本，yeye 对应末世，jiuwu 对应城市）。

## 做法

- 新组件 `pages/playkit/components/proto-sheets/`：
  - 卡壳用 `components/proto-pop/sheet`，和工具卡、背包是同一个壳，各外观用同一套材质：
    - 纸本是毛边纸、宋体标题、砖红色「好的」；
    - 星尘是玻璃加色散边；
    - 城市是黄色上缘；
    - 末世是天气玻璃。
  - 内容由 `build.js` 里的纯函数生成，只读页面上已有的数据。
- 组件放在 playkit 分包，在游玩页上作为异步组件使用，和 proto-bag 的接法一样。原因是 pages/play 在 master 上只剩约 224 B 的余量。
- 页面只新增 `openPSheet(kind)` / `closePSheet()`。工具卡先收回，原型 `openTools` 点行时也是 `v.close()` 之后再开下一张卡。
- 「设置」卡从 tools-sheet 挪进 proto-sheets，与原型一致：工具卡先收回，设置卡单独长出，最后是「好的」。四个开关仍然调用页面原有的方法：`toggleReducedMotion` / `toggleReadingBig` / `toggleNarration` / `toggleThemeBgm`。

## 对照表

| 状态 | 原型截图 | 差异（r7 目检） | 修复 | 还没做 |
|---|---|---|---|---|
| record 我的游玩记录 | `proto-*-record.jpg` | 小程序是黑底卡，左上角 ✕，内容为「还没有游玩记录」 | 改为本外观的底部卡。眉标「我的游玩记录」，标题是主题名，下面四行：<br>• 时：已玩 N 分钟（`_runElapsedSeconds`）<br>• 站：完成 x / y 站<br>• 答：一次答对 a 题 · 答错 b 次（本次进页后的计数 `_rightN` / `_wrongN`）<br>• 照：拍照 n 张（`picUrl`）<br>最后是「好的」。工具行始终显示。历史局列表仍可从通关页的「我的游玩记录」进入。 | 答对、答错次数只统计本次进页以后，退出重进会清零 |
| rewards 各站奖励 | `proto-*-rewards.jpg` | 小程序是居中卡「这个主题没有站点奖励」 | 按站点逐行列出：序号（完成后显示 ✓）· 站名 · 未到 / 已得。服务端 `/api/play/journey/backpack` 返回了奖励名时作为第二行，已领显示「已领」。预览模式不读接口，直接列站。删除旧的 cy-sheet。 | — |
| settings 游玩设置 | `proto-*-settings.jpg` | 小程序打开的是工具卡 | 改为单独一张设置卡：四个开关，每个带一行小字，最后是「好的」。开关样式用原型 `.tg`：46×28，开时底色 #34C759。 | — |
| recapSheet 这一趟 | `proto-*-recapSheet.jpg` | 什么都不渲染 | 本外观的底部卡，依次是：<br>• 分数，Σ 各站解谜分 / 站数×100，下面渐变条<br>• 四格：走过的站 / 公里 / 分钟 / 一次答对<br>• 本局结局（结局章名）<br>• 他们怎么看你（同伴名 + 原型四档评语）<br>• 成就 chips<br>• 本外观的收藏叫法 x / y<br>• 好的 | 1）收藏只写了「名称 x / y」，没有画邮票、徽章、车票的小图。<br>2）通关页的入口（chapter-flip 的「看这一趟的记录」）归 FINALE lane，需要改成调用 `openPSheet('recap')` |
| shareCard | `proto-*-shareCard.jpg` | 什么都不渲染 | 浅色中性卡，内容为：<br>• 白卡：封面、主题名、「我点亮了 N 处 · 城市」，加主题小程序码（`/api/topic/share-code`，与路线卡同一个接口；取不到时不显示码，也不画假码）<br>• 「不剧透的分享卡：朋友扫码直接从第一站开始」<br>• 绿色「保存图片」，调用页面原有的 `saveFinishCard` | 1）卡壳是 proto-sheet 的悬浮卡，左右下各留 8px、圆角 34；原型是贴底、上圆角 22 的 `.sheet.light`。<br>2）通关页的「生成分享卡」入口归 FINALE lane，需要接到 `openPSheet('share')` |
| hintsList 提示 | `proto-*-hintsList.jpg` | 小程序里没有 | 在游玩页上新增一张卡。眉标「提示 · 站名」，取打开着的玩法那一站；没有打开的玩法时，取第一个没完成的站。标题是「已看过的提示」或「这一站还没用提示」，列出已看过的提示，空的时候显示「到站答题时，可以在题目下面要提示，一次一条。」，最后是「好的」。工具行「提示」始终显示，并改为打开这张卡；在题目里要提示仍然走原来的提示面板。 | — |
| rewardCard | `proto-*-rewardCard.jpg` | r7 记的是色轮城印压在正文上 | 1）走完一站时城印落到屏幕中间、再飞进背包，这本身就是原型 `stamps.js stampIssue` 的行为，不改。<br>2）原型的 rewardCard 是**获得物品**时的小卡（`stats.js itemGive`）。现在 `_applyThemeView` 发现背包里新进了物品时，就从右侧滑入「获得 X / 效果 · 已装进背包」。背包满了时，第二行改为「背包满了，先放在待领取」。2.6 秒后滑出，只用 transform 和 opacity。 | 小卡的 top 用的是 285rpx，按原型 148px 换算，还需要在 DevTools 里对准背包钮下沿 |

## 改到了别的 lane 的文件（都是最小改动）

- `pages/play/components/tools-sheet/*`（POP lane）：
  - 删除设置卡和开关；
  - 「设置」行改为调用 `openPSheet('settings')`；
  - `tests/unit/xfer-pop-20261207.test.js` 里对旧设置卡的断言改成断言新行为，并写了一行原因。
- `pages/play/index.wxml` 的工具行：
  - 「我的游玩记录」：去掉只在背包开启时显示的条件，改为 `openPSheet('record')`；
  - 「提示」：去掉只在玩法打开时显示的条件，改为 `openPSheet('hints')`；
  - 「各站奖励」：预览模式下也显示；
  - 删除不再使用的 `openHelpFromTools`。
- `pages/play/utils/theme-backpack.js`：新增 `gainCard`。
- `scripts/_shot_states.js`：
  - record / rewards / settings / hintsList / recapSheet / shareCard 改为调用真实方法；
  - `call` 步骤支持一个参数；
  - 删除两个 fixture；
  - hintsList 从 MISSING 里移出。

## 验证

- `npm run lint`：通过（UI-GATE-0、JS-SCOPE）。
- `bash scripts/ds-hardcode-gate.sh --ci`：通过。
- `bash ci/xcx-check.sh`：
  - 本地只红了一个子门禁：「全量可点击控件动作台账」。原因是生成物 `generated-source.json` 是 CI 跑 `ci/prepare-mini-artifacts.js` 时按 HEAD 生成的。
  - 本地跑过 prepare 之后，`verify-mini-artifacts` 显示 `generated artifacts match source and checkout 4a50743f`。
  - 其余子门禁全部通过。
- `npm run test:unit`：共 19990 个测试，通过 19987，失败 2。两个失败都由本分支引起，已在 4e5aa8b7 修复：
  - 答错计数另起一行，保留埋点原句；
  - 「提示」工具行改为始终显示，`helpHere.on` 的计数从 2 改成 1，测试里写了原因。
  - 修复后这两个测试文件共 51 项通过。A3 包合计这次没有红。
- 新单测 `tests/unit/proto-sheets.test.js`：8/8 通过。
- 包体积（package-graph estimate，与 master `db067639` 比）：
  - pages/play：1996576 → 1993929（−2.6 KB，上限 1996800）；
  - pages/playkit：822448 → 840521（+18 KB）；
  - MAIN 不变（1994740）。
- 云端没有 WeChat DevTools，小程序侧的截图和逐像素对比需要 lead 跑：`STATES=record,rewards,settings,hintsList,recapSheet,shareCard,rewardCard node scripts/_shot_states.js`，结果与 `shots/sheetsB/proto-*.jpg` 对照。
