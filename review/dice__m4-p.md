分支：dice/m4-p　提交：7c4401882e9142c7c69406835f34096aba77db56　PR：#627（已合进 dice/pet-integ）
结论：可以合

在 pet-integ 的代码上审。看了 run-pet/mesh.js、body.js、painter.js、pets.js，run-ground/scene.js 的 press、stroke、prod、tuft。
跑过：run-pet/test/flesh、run-pet，run-ground/test/scene，run-pet-mode/test/comp → 全过；tests/playrun/pet/run.js → 过 78 没过 3 未验 1，和 PR 写的一样。没跑：真机；PR 里那张耗时表没重测。

没有发现会出错的行为。核过的：
- 头、肚子、脚按每只自己的个头分（pets.js 的 zoneOf），五只都点得到头；飘的毛颜色跟着宠物
- 弯着换动作用的小画布最大 1300，离开时缩成 1（scene.js 的 stop）
- 减弱动态不掉毛、不晃；同时最多两张动作图

待核实：
- 「宠物部分 2 毫秒以内」PR 自己写了没证明，要真机量。弯着换动作那 140 毫秒最重（表里 24.5 毫秒一帧），低端机可能掉帧
- 点一下的震动，宠物模式里改成了 press，但 run-pet/core.js:168、:172 和 run-ground/scene.js:186、:187 还是表里没有的 tap，见 dice__pet-integ.md 第 7 条
