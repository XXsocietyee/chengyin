分支：dice/m7-k　提交：4c5fc8b75d7385f4a8a86f75ed0de6e0c1070fc3　PR：没有
结论：**改完再合**（要先和 #623 合到一起，有两个文件冲突、一个字段撞名）

跑过：`tests/playrun/m7-k/bar.test.js` 6 条、`guide.test.js` 12 条、`page.test.js` 6 条，`story-page/page.test.js` 9 条 → 全过。没跑：真机、画面、街景取色。

### 1. [一般] `dice.back` 两边都用，意思不同
- 位置：chengyinhub-xcx/pages/play/utils/dice-bar.js:85、91（返回按钮的样式，一串字）；#623 的 dice-cover.js:43（要不要出「接着上次」，真假）；index.wxml 的返回按钮和「接着上次」都读它
- 触发：合到一起以后，出「接着上次」时返回按钮的样式里会拼进一个 `true`；掷过一次骰子以后，这个字段又变成样式或空。现在出发页在掷骰前就收起了，玩家暂时看不出来，以后改先后就会错。
- 应该：其中一个改名。
- 把握：读代码追到的

### 2. [一般] 合并冲突
- 位置：chengyinhub-xcx/pages/play/index.wxss、chengyinhub-xcx/pages/play/utils/dice-run.js，和 #623 冲突
- 应该：在 #623 上重做一次。`dice-run.js` 里 #623 的 `cover.methods`、`page.who` 别丢。

### 记后补
- 安静的站没有角落宠物，dice-pet.js:138-145 会一直每秒看一次，直到换画面或离开；耗电很小。
- 捡到的零件只记在手机里，关掉就忘（注释写明和网页一样）；换手机、重进会再刨一次，奖励由服务器管，不会多给。
- 东西的小图地址还空着，现在不放图，也不留位置。

没开掷骰的主题：页面多绑了两个空的触摸事件，重写的 `_flowScroll`、`_onFlowLocation`、`onWalkVoice`、`openLeaveConfirm` 都先照原来的做，再看有没有宠物；没有发现变化。
宠物的名字、头像、句子都按 `run.pet`；离开页面时钟都清掉。
