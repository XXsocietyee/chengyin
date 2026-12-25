# fin-green：第 11 包整套测试红的六条
底子 `dice/base-11` bb859a5ee。先读 `chengyinhub-xcx/AGENTS.md`。三个人各做一块，各推各的分支：

| 块 | 分支 | 做什么 |
|---|---|---|
| 甲 | `dice/fin-green-mem` | 第 1 条 |
| 乙 | `dice/fin-green-split` | 第 2 条 |
| 丙 | `dice/fin-green` | 第 3～6 条，最后把甲、乙并进来 |

## 共同的规矩
- 仓库是公开的：不写密钥、服务器地址、手机号、真线路的站名、坐标和剧情。
- 不许放宽任何检查：不调内存线，不加长时限，不跳过、不重试、不减次数、不加白名单。第 5 条例外写在那条里。
- 玩家看到的画面一个像素都不变。改了页面代码的，每一笔单独提交，标题写「给 base 审：…」。
- `playrun` 只剩 7 KB（现在 1942.8，上限 1950），动了就写改前改后多大。
- 提交说明中文，末尾带 `[skip ci]`。不开 PR，不启动 Actions，不加工作流，不连服务器，不上传，不建定时任务，不开后台代理，不改 app.json，不顺手改别的。
- 慢的命令拆开并行，但别把机器压到测试因为抢不到时间才红。每次推之前先取一次远端，`artifacts-green/LEAD-*.md` 有新字条先照做。
- 完了写 `artifacts-green/甲.md`（乙、丙同样），写清：原因、怎么改、改前改后的数、测试数目、哪几笔要 base 审、最后提交号。手机没看过就写没看过。

## 1（甲）护照那一屏少占一点
`tests/playrun/mem/late-table.js`：星尘「减弱动态，换屏才还」，护照出来时同时占 151.0 MB，线是 150。先固定复现，写清那一刻账上每一块是谁、多大、为什么还没还。
- 找能早还的、能晚建的，或者建大了的。不许靠把看得见的画面变糊来省。
- 三种走法 × 早晚两种 × 四套都重量，每一格写 MB；星尘那格要降到 145 以下，别的格不许变高。最近的几格（分点 148.3、护照 147.1）能顺手低就低，低不了写原因。
- 看全程停留（1～1.75 秒）、点得最急时的空黑（0）不许变差，`last-roll/soon`、`mem` 全组、`fin-gap/away`、`story-page/screens-stay` 重跑。

## 2（乙）慢的测试拆成更多份
`tests/playrun/fin-gap` 的 cyber-a、stardust-a、paper-a、paper-b、survival-a、survival-b，`tests/playrun/last-roll` 的 last-a、last-b：云端每份超过 240 秒被停，每小项要 45～118 秒。
- 拆成更多份，每份在两核的机器上不超过 150 秒（自己用 `taskset -c 0,1` 量）。没点名的份超过 150 秒的也一起拆。
- 拆前拆后把「外观 + 用例名」各列一张清单，对得上：一项不少、一项不重。断言、次数、时间一个字不改。
- 先看工作流怎么挑文件、怎么分机器（`.github/workflows`、`ci/`），新文件要真的会被挑到；要改工作流才行的，写下来，别自己改。

## 3～6（丙）
3. `artifacts-full` 里的三份测试（`paper/paper.test.js`、`star/stardust-full.test.js`、`surv/faces.test.js`）没有工作流会跑。先看它们查的是什么：别处没有的，挪进 `chengyinhub-xcx/tests/playrun/`，在那里能跑、会被挑到；别处已经有的，写明在哪条，删掉。要删哪三个 `artifacts-*` 夹子，等我的字条，没来以前一个都别删。
4. `tests/playrun/last-roll/page` 被静态检查扫到：写死的颜色、字号换成项目的变量；`onDiceFeel` 没人用；`sky`、`chapter` 两个字段没用。先查是真没用还是组件在用，真没用就删。改完 `last-roll`、`fin-gap` 各抽两份跑，画面和改前一样。
5. `tests/unit/motion-1118-contract.test.js` 红：`subpackageMember/signup/index.wxml` 的 `wl-hand`（护照合上以后盖着的最后一格）没走 `cy-img-fade`。**这张图是交接用的，第一格就要整张盖住，不许淡入，不许露底色**，不然护照回票夹又会黑一下；票夹停好以后一个像素都不许动。先找不变画面又合规矩的写法（比如一开始就带 `cy-img-fade--on`，退的时候才淡）。真做不到，才照那条测试里「本机临时图，不走网络」那一行的样子单列一行，写明理由，单独一笔给 base 审。`tests/unit/home-hop.test.js`、票夹交接的测试重跑，交接那几格改前改后各拍一条。
6. `tests/playrun/fly-film/map.test.js`：开到 390 宽就 `ERR_ABORTED`，后面全是浏览器没了。先查清：是页没关、一个浏览器里同时开太多，还是样片太重把浏览器压垮。出错那一项也要关页；查明以后该拆就拆，检查一项不少。连跑 3 遍全绿。

丙最后：甲、乙的说明写着「好了」以后并进来，`fin-gap`、`last-roll`、`mem`、`fly-film`、`home-hop`、`motion-1118` 各跑一遍。标题「可以并：fin-green 六条」，说明写进 `artifacts-green/丙.md`，给一个提交号。
