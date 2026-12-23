# r5-ball 恢复球和反馈收尾

只写 `components/run-ball/**`、`components/run-feel/**`、`docs/delivery/dice-run/{shots,status}/r5-ball*`、`compare/run-{ball,feel}.md`。

1. 恢复球撞上时，**后面的字和页面一起抖**，不只抖球那一层。球这边把「抖一下、多大、多久」发出去（现有的 `cue` 或 `feel` 通道，不新开接口），`run-stage` 和故事页怎么接，把补丁原文写进状态文件。抖的幅度和曲线照网页 `proto/run/src/ball.js`、`run.css`。
2. 恢复球去掉的「黄色在米色纸上的深色外框」：出图看，看不清就加回来。
3. 掉一颗心、得一颗星、二十道光、四种材料碎掉：四套主题逐帧对，时间已改回网页的，图还没出。只剩一颗心那一屏要有。
4. 球的示范：撞上就算会了，五秒没动再示范一次。确认真的这样。
5. 震动对照表 `compare/haptic.md` 核一遍。
6. 做完把震屏那一屏的打开方法写进状态文件，要上手机量帧数。

## 都一样的
- 从 `origin/dice/dice-integ` 拉分支，草稿 PR 目标 `dice/dice-integ`，正文第一行 `STATUS`。上一轮（r3-b、r3-d）推过的都已经在里面，接着做，别重来。
- **每做完一小块就提交并推一次，最多隔 10 分钟**。上一轮撞上用量上限，没推的全丢了。
- 真宠物的图：`git fetch origin dice/pet-art`，目录 `pet-art/<宠物>/<动作>.webp`（临时分支，不合并）。地面用 `run-ground` 本体。不许再用方块、圆片代替。
- 网页是 `proto/dice-run` 的 `proto/run/site`，左网页、右小程序，**两边同一组数、同一毫秒**。
- 要交的图：四套主题；赢和输；幸运那颗；掷出 20、掷出 1；只剩一颗心；屏宽 320、390、430。用不上的写明用不上。每张不超过 200 KB，放 `docs/delivery/dice-run/shots/<编号>/`；状态和还差的逐条写 `docs/delivery/dice-run/status/<编号>.md`。
- 减弱动态的类名写成 `xx--reduced`，再写一条 `animation: none`，检查器只认这个。
- Skyline：transform 里不用 `em`，`setData` 的字段明写出来，按钮带 `hover-class`。颜色写死的地方行尾标 `/* ds-ok 用途 */`。
- 只在自己的文件里改；要动别人文件的，把补丁原文写进状态文件。
