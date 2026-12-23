# M4-g 网页对照表：拎、扔、摔、溜达、睡、说话

出处在 `proto/dice-run` 的 `proto/run/site/`。小程序文件在 `chengyinhub-xcx/pages/playrun/components/`。连续图在 `../shots/m4-g-*.jpg`，上网页、下小程序。

| 网页元素 | 出处 | 小程序文件 | 做到没有 | 差在哪 |
|---|---|---|---|---|
| 按住 330 毫秒拎起来，举手定住，震一下，说一句 | play3d.js `frame` 128 行、`lift` | run-pet-mode/index.js `lift` | 做到 | 换动作的叠化晚一帧 |
| 拎着跟手、像钟摆、绕头顶下面一点转 | play3d.js 128、131 行 | run-ground/scene.js `carryOn` | 做到 | 最大角度和网页差不到 0.6 度 |
| 头上的纸跟着转，少转三成 | play3d.js 137 行 `card.rotation.z` | run-ground/scene.js `paint` | 做到 | |
| 松手照最后六个点的快慢飞，越远越小 | play3d.js `up` | run-pet-mode/index.js `drop`、scene.js `fling` | 做到 | 快慢改按家门口那一处的远近换算，和网页一样 |
| 手势被系统打断就直直放下 | play3d.js `pointercancel` | run-pet-mode/index.js `lift0` | 做到 | |
| 落地压扁、六团土，判摔疼、飞远、站稳 | play3d.js `land` | scene.js `land` | 做到 | 飞多远改成从家算，不从被拎起的地方算 |
| 落地以后离家超过 1.6 就马上往回走 | play3d.js `brain`、`go` | run-pet-mode/index.js `brain`、run-pet/mover.js | 做到 | 网页里难过、被戳那个动作会被走路盖掉，照做 |
| 回家越远跑得越快，差 0.4 就停 | play3d.js `go`、`brain` | run-pet/mover.js `{land, home}` | 做到 | 走的时间差不超过两帧 |
| 闲 5 秒后平均 8 秒溜达一趟 | play3d.js `brain` | run-pet-mode/index.js `brain`、`walk` | 做到 | 减弱动态时不溜达，免得闪来闪去 |
| 走着点别处马上改道，飞着点地落地再去 | play3d.js `tap` | run-pet-mode/index.js `tapGround` | 做到 | 球在外面、正在刨、手里举着东西时点地不理；网页这时会把球或那一块弄丢 |
| 40 秒没人碰就睡，按着还睡，松手才醒 | play3d.js `brain`、`touch` | run-pet-mode/index.js `brain`、`wake` | 做到 | 网页宠物模式里醒来不说「我没睡」，去掉了 |
| 手碰出来的话 700 毫秒里只说第一句 | pet.js 174 行 `say` | run-pet-mode/index.js `say` | 做到 | |
| 一句停 1.7 秒加每个字 90 毫秒 | pet.js 104 行 `show` | run-pet-mode/index.js `speak` | 做到 | |
| 问一句先想 450 毫秒再答，边答边做说话的动作 | pet.js `send` | run-pet-mode/index.js `ask`、`reply` | 换了做法 | 网页是三个跳的点，这里是「…」；连点只算一次 |
| 打招呼、路上聊一句用说话的动作 | pet.js `face`、168 行 | run-pet-mode/index.js `next` | 做到 | 问完话 6 秒内不聊，和网页一样 |
| 快到了嗅 2.2 秒，到了欢呼 2.8 秒 | pet.js 168、171 行 | run-pet-mode/index.js `next` | 做到 | 小程序多说一句，网页这两处不说；验收 5.4 要求有，留着 |
| 太空：掉得慢（18），没有影子和土 | play3d.js 129 行 | scene.js `pull`、`land` | 做到 | |
| 落地、拎起的提示音 | play3d.js `tone` | 无 | 不做 | 业主说声音先不做，只留震动 |
