# panel-run 接线（给 base 组，都在 `pages/play/index.*`）

已接：`play/utils/dice-run.js` 的 `_dicePanels`，和背包同一处；第 2 条等纪念卡换成护照，没接。

没开掷骰的主题一处都不走。`_applyRunPanels` 在 `utils/play-hud-overlays.js`，已经混进页面。

1. **每次拿到新的一局状态**（run-stage 的 `run` 事件，和 M7-f 的 `_applyDiceRun` 同一处）：
   `this._applyRunPanels(run, R)`。`R` = 按需取的 `../playrun/components/panel-run/index.js`，第一次必须带，之后可以不带。急停回 `enabled:false` 也要调一次。
2. **护照底下「这一趟的记录」**：`run-passport` 的 `act {type:'record'}` → `this.openPSheet('recap')`。
   那张卡层级是 330（`.ps-layer`），护照要在它下面。
3. **通关页还挂着 `cy-chapter-flip mode="finale"` 的话**，加 `recap-host="{{run 开着}}" bind:recap="openPSheet"`。现在 `index.wxml` 里只有 `mode="gate"`，没有这一处，不用改。
4. `finishEnding`、`_lifeEndingMeta` 照旧由页面读；本局结局的名字用 `run.ending.endingId` 去里面对。
5. `project.config.json` 照常排除 `HOOK.md`、`demo.js`。
