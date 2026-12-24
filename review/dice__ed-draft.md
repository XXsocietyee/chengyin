分支：dice/ed-draft　提交：39b39879d　PR：#736
结论：可以合。后端 #680 已经在 `feat/dice-run` 里

和 `feat/dice-run`（342a2e16d）试合并 → 没有冲突。

## 没填完的能不能发布
不能。
- 服务端发布时逐项查，缺名字、缺故事、题没填完都拦（`TopicPublicationContentGuard.java:605` → `DiceRunRules.publishProblems` → `unfinished`）。读代码追到的
- 手机这边也拦，有一种漏掉，见记后补

## 存了再读回来
用 PR 自己的真保存流程加假服务器，另外试了：只有礼物、只有题、只有提示、题全空、只选题型。都存得上，读回来一字不差。
段落和名字头尾的空格、换行会被服务端去掉，中间的不动。填完的支线、别的栏本来就这样，不是这次带来的。

## 记后补
- 换一台手机打开没填完的草稿，名字和故事都有、只有题缺一栏时，手机这边认不出没填完：`publishIssue` 回的是空，点发布会先存一次，再被服务端拦下。原来那台手机上会当场说「支线还没填完」。原因：还差几处（`diceRefs.todo`）只记在本机，从云端读回来没重算。位置：`theme-dice-run.js` 的 `unfinished()`。跑出来的。

跑过：`dice-run-editor.test.js` 过；没有多出来的红。没跑：Java、真机。
