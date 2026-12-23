# r5-open 开局和分点收尾

只写 `components/run-open/**`、`components/run-points/**`、`docs/delivery/dice-run/{shots,status}/r5-open*`、`compare/run-{open,points}.md`。

1. 真图：两行大字、掷完赢了递线索、输了收回去、分你几点、分点、装进三格、收进背包。骰子用真的 `run-duel`，不用圆片。
2. 开局输了：纸条在眼前晃两下再塞回去，**要有翻面和扬尘**，看网页 `proto/run/src/open.js`。没做就做上。
3. 两行大字出现时带模糊，和网页一样。
4. 开局险胜从落定到能点「收进背包」≤ 4 秒，用整套真的组件量，不是单个组件加起来。
5. 分点的镜头走近、光滴、三格的字，逐帧对。保持现在可以点着加的做法。
6. 做完把大字模糊那一屏的打开方法写进状态文件，要上手机量帧数。

## 都一样的
- 从 `origin/dice/dice-integ` 拉分支，草稿 PR 目标 `dice/dice-integ`，正文第一行 `STATUS`。上一轮（r3-b、r3-d）推过的都已经在里面，接着做，别重来。
- **每做完一小块就提交并推一次，最多隔 10 分钟**。上一轮撞上用量上限，没推的全丢了。
- 真宠物的图：`git fetch origin dice/pet-art`，目录 `pet-art/<宠物>/<动作>.webp`（临时分支，不合并）。地面用 `run-ground` 本体。不许再用方块、圆片代替。
- 网页是 `proto/dice-run` 的 `proto/run/site`，左网页、右小程序，**两边同一组数、同一毫秒**。
- 要交的图：四套主题；赢和输；幸运那颗；掷出 20、掷出 1；只剩一颗心；屏宽 320、390、430。用不上的写明用不上。每张不超过 200 KB，放 `docs/delivery/dice-run/shots/<编号>/`；状态和还差的逐条写 `docs/delivery/dice-run/status/<编号>.md`。
- 减弱动态的类名写成 `xx--reduced`，再写一条 `animation: none`，检查器只认这个。
- Skyline：transform 里不用 `em`，`setData` 的字段明写出来，按钮带 `hover-class`。颜色写死的地方行尾标 `/* ds-ok 用途 */`。
- 只在自己的文件里改；要动别人文件的，把补丁原文写进状态文件。

## 又看出来的
- 线索纸条三四行时，最后一行只剩一个字：断行要匀。
- 两行大字 `run-duel` 和 `run-open` 会不会各画一份、叠成重影：用真的整套看一眼，只留一份。
