# panel-run 接线（给 base 组，都在 `pages/play/index.*`）

没开掷骰的主题一处都不走。`_applyRunPanels` 在 `utils/play-hud-overlays.js`，已经混进页面。

1. **每次拿到新的一局状态**（run-stage 的 `run` 事件，和 M7-f 的 `_applyDiceRun` 同一处）：
   `this._applyRunPanels(run, R)`。`R` = 按需取的 `../playrun/components/panel-run/index.js`，第一次必须带，之后可以不带。急停回 `enabled:false` 也要调一次。
2. **`onDiceAct({type, payload})`**（和 M7-f 共用一个）：本组件只发 `{type:'hint', payload:{stop}}`，交给 `run-api.hint(stop)`。
   成了：照第 1 条把新状态送回来，面板自己接着看那一条。没成：提示一句，再调 `this._luckFree()` 松开按钮；忘了调，9 秒后自己松。
3. **纪念卡上「看这一趟的记录」**：`run-card` 的 `act {type:'record'}` → `this.openPSheet('recap')`。
   那张卡层级是 330（`.ps-layer`），纪念卡要在它下面。
4. **通关页还挂着 `cy-chapter-flip mode="finale"` 的话**，加 `recap-host="{{run 开着}}" bind:recap="openPSheet"`。现在 `index.wxml` 里只有 `mode="gate"`，没有这一处，不用改。
5. `finishEnding`、`_lifeEndingMeta` 照旧由页面读；本局结局的名字用 `run.ending.endingId` 去里面对。
6. `project.config.json` 照常排除 `HOOK.md`、`demo.js`。

**换替身**（对方合进来以后）
- `_stub-stat.js` → `../panel-items/stat.js`（M7-f，同签名），改 `index.js` 第 3 行，删替身。
- `_stub-trio/` → `/pages/playrun/components/run-card/trio/index`（M7-d，同属性），改 `pages/playkit/components/proto-sheets/index.json` 一行，删目录。
