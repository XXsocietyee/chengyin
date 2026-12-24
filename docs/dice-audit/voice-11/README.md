# 声音和念头：并到 base-11，读过的、演过的报给服务器

## 图
390×844，两倍像素，四套各两张：
- `声音停住-*.jpg`：几句声音都出完，停住
- `背包线索-*.jpg`：念头想通了，写着「想通了 · 幸运 +1」

浏览器画的真故事页，**Skyline 和真机没验**。句子是占位的。顶栏里那颗空的圆是宠物头像，图在外网，这里取不到。
重拍：`TWO=1 node tests/playrun/story-voice/shoot.js --tool <dice/m7-n 检出>/chengyinhub-xcx/tests/playrun/m7-n --out <目录>`

## 怎么报的
- 记在本机这一局：`story-resume.js` 的 `due`，`h['章|at'] = 块的 key`，`t[念头] = 1`。报成了去掉，没成的留着；键里带账号、主题、局号，换了就是另一份
- 发请求的还是 `index.js` 的 `_syncThoughts`，多一个 `only`：不看两分钟那条、不问授权、不读步数。攒 1.5 秒发一次；切后台、离开页面当场发
- 认领、同步步数的时候顺手把攒着的带上。走完的局例外：带着步数服务器会整条拒掉，那时只单独报
- 报的那一条还在路上，玩家交了答案：等它回来再交（最多 8 秒），免得两边同时改这一局
- 两章里有同名的一处：一次只带一个，剩下的下一次带
- 服务器说 `told`、本机没有记录：正文里不再放「想通了」那一行，不弹「获得」，线索里照样有

## 顺手补的
- 背包「线索」那一页原来不画加值那一格，只有「本局线索」画，补上了
- 城市的背包钮切了角，数字被切掉一块，往里收了 8rpx，只管掷骰的

## 跑过的
和 `dice/base-11`（`b32d17495`）原样逐条比，一份文件一个进程：
- `tests/playrun` 整个目录：绿 2016，红 19。原底子绿 1919，红 29
- 相关单测 1086 份：绿 11314，红 32。原底子绿 11310，红 36
- 没开掷骰的逐步对照（m7-aa/same、m7-bag/plain、m7-paper/ground）本来就红；两边的输出除了耗时一字不差
- `ci/xcx-check.sh`：没过，红的 9 道门在原底子上同样红，没有新的

`story-page/screens-stay-*`「停着切后台 5 秒」时红时绿，报的是 `solo` 那一屏跳了；原底子单独跑三次红两次。上面 19 条里有它一条。

并进来以后新红、已经收掉的：
- `m7-k/page`：章底换成一格空位以后，测试没给那一格的数据，补上数据，断言没动
- `f07-station-silhouette`：站点抽屉那两处跟着 base-10 的写法改了断言
- `play-timer-cleanup`、`play-zero-hp-recovery`：`dice-seat.js` 离页时清没开过的定时器，改成有才清
- `play-request-recovery`：断网提示那一行换了写法，做的事一样

原来就红、没动的（playrun）：`m5-0/shell`、`m7-aa/same` 六条、`m7-bag/plain` 四条、`m7-e/story-die`、`m7-i/page`、`m7-paper/ground`、`m7-r/page` 三条、`q-quick/layers`。
原来就红、没动的（单测）：`action-ledger`、`audit-f01-f17-contract`、`bug17b-leave-1220`、`c06-state-and-exit-contract`、`codex-play-map-leftovers`、`dice-run-try`、`flow-walk-xfer-20261207`、`get-auth-matrix-contract`、`kits-z25-device`、`looks2-port-1209`、`motion-bezier-literal-ratchet`、`motion-property-ratchet`、`no-sensitive-console`、`play-chapter-flip-async-1209`、`play-chapter-story-blocks-contract`、`play-topbar`、`playrun-real-door`、`press-feedback-coverage-contract`、`press-feedback-resolves-contract`、`press-release-coverage-contract`、`reduced-motion-coverage-contract`、`round9-m4-map-look`、`sky-forlist-1220`、`startup-perf-guard`、`stranger-playtest-map-polish`、`tap-feedback`、`theme-look-universal-1208`。
其中和大小有关的：`pages/play` 要留 25 KB 余量，原来估 1939.1 KB，现在 1948.3 KB（base-10 也占了一部分）；按压反馈的欠账 37 → 38，多的一处是 base-10 那格空位。

真机、Skyline、真服务器都没验。
