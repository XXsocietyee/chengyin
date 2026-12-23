分支：dice/r3-b　提交：4eb8cac00badabb5c0e95b59e3f19ad8f60624f5　PR：没有
结论：可以合（内容已经在 `dice/dice-integ` 7ec831a71 里，再合没有净变化）
跑过：run-ball 30 过、run-feel 24 过、run-open + run-points 41 过；run-points 四主题 × 五配色 20 张、宽 320 五张和减弱动态一张，按钮和字都没出界（宠物和骰子是替身色块）。没跑：真机、开发者工具。

看过：开局（递线索、收回、分点光）、分点、恢复球、反馈的全部代码。
- 点数、上限、建议分法都从 `run` 来；没交上分好的还在；另一台手机先交了，显示服务器那份。
- 恢复球：`what=all` 时 `seq = heals.hp + heals.sta`；撞满后要看到 `run` 里真的恢复才 `done`；没成能再点，同一场 `seq` 不变。画布起不来直接去恢复，不卡。
- 切后台停钟、关传感器；离开时画布、帧、监听都放掉。

### 1. [一般] 这一轮改完，自带的截图脚本跑不起来了（记后补）
- 位置：chengyinhub-xcx/pages/playrun/components/run-open/test/kit/page.js:8；引起它的是 chengyinhub-xcx/pages/playrun/components/run-open/index.wxml:5 的 `{{lead[0].all}}`
- 触发：`node run-open/test/kit/shot.js <目录> size-320-1`，凡是 run-open「请你掷」那一屏，立刻报 `Cannot read properties of undefined (reading 'all')` 退出，后面的图也不出
- 应该：能出图。脚本把 `lead[0].all` 翻成了 `D.lead[0].D.all`；正则前面加「不在点后面」就好
- 证据：在临时目录补了 `(?<!\.)` 以后，26 张都出了，没有报错。小程序本身的写法没错，不影响玩家
- 把握：跑出来的
