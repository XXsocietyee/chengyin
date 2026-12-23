分支：dice/m7-f　提交：b2f22fee3c14d6e6d656344f4ce9cfa77efa0ade　PR：#611
结论：**不能合**（和已经在 `feat/dice-run` 里的接线抢同一个名字，一合就坏）

跑过：`tests/playrun/m7-f/panel-items.test.js` 15 条、`live.test.js` 1 条 → 全过；和 #623 合在一起用真页面走了一遍 → 坏，见第 1 条。没跑：shots.js、真机。

### 1. [严重] 掷骰主题里打开一次背包，骰子就全没了，也到不了结局
- 位置：chengyinhub-xcx/pages/play/utils/theme-backpack.js 的 `_applyDiceRun`、`openThemeBackpack`；chengyinhub-xcx/pages/play/utils/evidence-cards.js 的 `openEvidenceCards`
- 触发：这里把 `this._dice` 当成 `{ run, panel }`；可是 `feat/dice-run` 的 dice-run.js:35 早就用 `this._dice` 放故事页接线（那里 `run` 是个函数）。打开背包时 `run.enabled` 读不到，按「急停」处理，把 `this._dice` 清成空。以后总控说什么故事页都收不到。
- 应该：换一个自己的名字（#590 用的是 `_runPanels`，没有这个问题）。
- 证据：
  ```
  带上 m7-f：开背包前接线在，开背包后没了；走完第 3 站 canRoll mid，画面上没有骰子，通关一直拦着
  不带 m7-f：开背包后还在；走完第 3 站骰子 idle
  ```
  两边合并时没有文本冲突，git 不会提醒。本组的测试页面里没有真接线，所以测不出来。
- 把握：跑出来的

### 2. [严重] 接线以后，用、丢、装道具会报错
- 位置：theme-backpack.js 的 `_diceItem`、`_openDiceHeal` 调 `this.onDiceAct({ type, payload })`；故事页现有的 `onDiceAct(e)` 读的是 `e.detail.type`（dice-run.js:158 附近），host.js 的 `act` 也不认 `item`、`heal-open`
- 触发：点「用掉」，报 `Cannot read properties of undefined (reading 'type')`，按钮灰 9 秒，什么都没发生。
- 应该：和故事页定一个写法：叫 `{ detail: { type, payload } }`，或者另起一个方法；host.js 补上这两样。#590 的 `hint` 同样要改。
- 把握：直接叫这个方法跑出来的

### 3. [重要] 同一站有两件东西时会认错
- 位置：chengyinhub-xcx/pages/playrun/components/panel-items/index.js 的 `bag`（编号只用站号 `run:2`）和 `itemAct`
- 触发：第 2 站答对送了护身符，在宠物模式问话又拿到一张纸条。点纸条「丢掉」，丢掉的是护身符。纸条的图也没用作者给的 `img`。
- 应该：合同第 1 节：问话送的那件要带 `from=ask`。编号带上 `from`，发出去也带上；core/contract.js 在 #623 最新提交里已经认 `from`，run-stage/engine/wire.js:7 还没传。
- 证据：`点「纸条」丢掉 → {"name":"护身符","payload":{"do":"drop","stop":2}}`
- 把握：跑出来的

### 没开掷骰的主题
`_applyDiceRun` 不会被调，字段只多一个 `diceOn: false`（页面初始数据，不影响画面）；`before.json` 指纹对得上。获得小卡改成先算全部再取第一件，结果一样。
