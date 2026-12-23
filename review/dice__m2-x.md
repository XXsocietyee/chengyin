分支：dice/m2-x　提交：b8e8b96e0e88221a3a6aae111f7e2d014b7fb77d　PR：#630
结论：改完再合（改一处就行；先合 #594、#596）

跑过：`node contract/dice-run/check.js` → 85 条全过；`mock-check.js` → 23 条全过（在 f12e98650 上）
没跑：`contract/dice-run/race/run.sh` 要编译整个后端、约四分钟，按任务要求没在云端跑；这个提交在 GitHub 上也没有检查记录。PR 里写的「252 对，不对 0」是作者自己的结果，没有第二份证据

### 1. [重要] 三条「合同缺口」测试放在正常测试目录里，合进去整套 Java 检查一直红
- 位置：chengyinhub-admin/src/test/java/com/chengyinhub/business/dicerun/race/RaceContractTest.java:14（整个类）
- 触发：合进 feat/dice-run 以后，GitHub 的 Backend tests 照例跑 chengyinhub-admin 的全部测试
- 看到：`ask`、支线提示、`misses` 三条必红。类注释和 PR 正文都写了「现在会失败」。`run.sh` 把它们单独算，不影响总结果，但 GitHub 不走 `run.sh`；类名以 Test 结尾，pom 里没有排除
- 应该：产品代码没做好以前，别让它们进默认那一套。放进只有 `run.sh` 才编的目录，或等做完那三样再一起合。不要写 skip 掩过去
- 把握：读代码追到的，pom 的 surefire 段没有任何排除

### 记后补
- 随机跑默认 5000 局（RaceFuzzTest.java:30），进了默认那一套，每次检查都多几分钟，还要求机器上有 node。默认改成 500，全跑交给 `run.sh`。

### 核过、没问题的
- 检查真会失败：RaceSabotageTest 故意写坏三处（不看版本号、不登记动作、没存就回），并核对是因为该抓的那件事被抓住
- 两台手机同时做事，比的是最后存下的一整份等于「先 a 后 b」或「先 b 后 a」，不是只看有没有报错
- 答题、到站已经换成 #596 真的那一份，替身删了
