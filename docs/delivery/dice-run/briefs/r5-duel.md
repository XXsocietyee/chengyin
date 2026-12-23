# r5-duel 较量这一场收尾

只写 `components/run-duel/**`（`prepare.js` 和 `test/prepare.test.js` 除外，r4-a 在做）、`docs/delivery/dice-run/{shots,status}/r5-duel*`、`compare/run-duel.md`。

`run-duel/test/film.js` 能拍连续并排图。还差：
1. 五个宠物、四套主题、城市五种配色、三种屏宽的图。
2. 宠物换动作时叠出两个头，赢的那几格最明显。每 40 毫秒连着截，先看网页同一刻有没有，再查是 `run-ground`／`run-pet` 换动作时两张图同时画，还是输赢那层盖上去的。在 `run-duel` 里能改就改；在宠物那边的写清哪个文件哪一行、怎么改。
3. 加成的小物件、重掷、道具飞出去和退回来、气泡，逐帧对。
4. 状态文件、对照表；跑 `scripts/dice-check/run.js --only die,luck,duel,time,common`，红的逐条说明。

## 都一样的
- 从 `origin/dice/dice-integ` 拉分支，草稿 PR 目标 `dice/dice-integ`，正文第一行 `STATUS`。上一轮（r3-b、r3-d）推过的都已经在里面，接着做，别重来。
- **每做完一小块就提交并推一次，最多隔 10 分钟**。上一轮撞上用量上限，没推的全丢了。
- 真宠物的图：`git fetch origin dice/pet-art`，目录 `pet-art/<宠物>/<动作>.webp`（临时分支，不合并）。地面用 `run-ground` 本体。不许再用方块、圆片代替。
- 网页是 `proto/dice-run` 的 `proto/run/site`，左网页、右小程序，**两边同一组数、同一毫秒**。
- 要交的图：四套主题；赢和输；幸运那颗；掷出 20、掷出 1；只剩一颗心；屏宽 320、390、430。用不上的写明用不上。每张不超过 200 KB，放 `docs/delivery/dice-run/shots/<编号>/`；状态和还差的逐条写 `docs/delivery/dice-run/status/<编号>.md`。
- 减弱动态的类名写成 `xx--reduced`，再写一条 `animation: none`，检查器只认这个。
- Skyline：transform 里不用 `em`，`setData` 的字段明写出来，按钮带 `hover-class`。颜色写死的地方行尾标 `/* ds-ok 用途 */`。
- 只在自己的文件里改；要动别人文件的，把补丁原文写进状态文件。

## 对图组 21:24 又量出来的
- 换动作：**网页是直接换，不淡化**。补丁就写 `run-pet` 里把淡化去掉（`clips.js` 的 `FADE`），组长转给宠物组。
- 它落地之前，脚下多一小块发蓝的亮斑，网页没有。查是谁画的，去掉。
- 滚的时候不震、结尾入场重一档：组长已改在 `flow.js`，合最新的 `dice/dice-integ` 就有。
- 掷骰前气泡第二行只剩一个字：断行再匀一点。
