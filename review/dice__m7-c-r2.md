分支：dice/m7-c-r2　提交：52a522e041fbc18a6dd662e0291e0f942d98299c　PR：#556
结论：**可以合，而且要先合**（#623 的「换掉结局」卡死靠它修）

跑过：`tests/playrun/m7-c/component.test.js` 15 条、`model.test.js` 15 条 → 全过；把它的组件放进 #623 用真页面走「换掉结局」→ 能走到纪念卡，原来走不到。没跑：shots.js、真机。
和 `feat/dice-run` 只有 tests/playrun/m7-c/shots.js 一个文件冲突，产品代码不冲突。

### 1. [重要] 换掉的结局写得长时，前面几句玩家永远看不到
- 位置：chengyinhub-xcx/pages/playrun/components/run-stage/engine/flow.js:141（`replace` 时从那句话直接跳到最后一屏）；chengyinhub-xcx/pages/play/index.wxml:364（`dice.more` 只在结局章里显示）。这两处不在本 PR 里，本 PR 的 HOOK.md 已经写明不能这样跳
- 触发：遗憾版整段换掉，写了 9 句。最后一屏最多 4 句、96 个字，前 6 句用 `overflow` 交给故事页；可是这时没有打开结局章，故事页又收着，这 6 句不出现。
- 应该：合同第 2 节：字换成 `lines`，一句不能少。先给一段路读 `overflow` 的字，再到最后一屏。
- 证据：`最后一屏第一句「第7句…」，交给故事页的 162 字，故事页收着 true，现在是结局章 false`
- 把握：跑出来的（用 #623 的页面加本 PR 的组件）。不挡本 PR，归总控改

### 上次的问题
没有上次。
