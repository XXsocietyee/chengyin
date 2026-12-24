# r13-win 补：收 r8-win 冲突时的两处（review 提的）

- `stage.js` 里 `cam` 的参数次序用 `dice/dice-integ` 的，不用 r8-win 的。
- 骰子磕地用 r8-win 那支的 `flow.bounce`。这两处收反了会报错或者镜头跑偏，各有一条测试守着，收完先跑它们。
- `dice/dice-integ` 头上多了一个提交（59536b52，退场曲线改读变量），收冲突时一起并进来。`dice/r8-win` 的代理也还在跑，它要是先把同样的冲突收好并推了，就直接用它的，不要两份都做。
