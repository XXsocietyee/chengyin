# story-fin：故事页合进 feat/dice-run

父提交是 feat 的头 3dd434291（#849、#850、#854、#862 都在里面），只有一笔普通提交。内容是 `dice/story-next` 6074639d，外加 #840 补的 b952fe5cd（只取 `pages/` 下五个文件）。

## 冲突怎么定的

任务书里的 7 处照写的做。开工以后 feat 从 3419eec1e 走到 3dd434291，又多出 14 处：

| 哪里 | 留了什么 |
|---|---|
| `proto-pop/deckle.js`、`sheet/` 三个文件 | #849 给 Skyline 的纸本卡裁毛边（`tearCut`），这边把毛边画成背景图，两种引擎同一张。留背景图，裁边那份删掉 |
| `proto-bag/` 三个文件 | 两边各写了一套掷骰局的背包样式。收藏搬去 `stamps.js`、`stamps.wxml` 照 feat；一样的小标题字、按钮、邮票用 feat 那份选择器；纸本按钮用这边画的字块 |
| 纸本蓝 | feat 换了底和强调色，印字的主色跟着从 `#521811` 改成 `#8E2A1E` |
| `play/index.wxml` | feat 的 `ch-lead`、`is-late` 和这边的 `is-air`、面板开着时让开，都留 |
| `dice-run.js` | feat 的分点记在手机上、这边的背包跟着局走，都留 |
| `q-shell/index.js` | 开没开掷骰照 feat 多认一个 `d.dice`，仍只在 `_sync` 开头认一次 |
| `story/host.js` | 抖一下用 feat 的 `createQuake`，这边的 `wrote`、`out` 留 |

再两处（#862）是等骰子那一层和这边的天气层、`OFF` 旁边的说明，都留。最后两处（#854）：返回钮出不出用 feat 新的条件、放哪和让开用这边的；`onDiceView` 里先取结局那一句和这边的背包都留。

没报冲突、合起来才错的：

- 答错叫宠物，两边各提前了一次（feat 40 毫秒、这边 50 毫秒），叠在一起会早 90 毫秒。只留 feat 的。
- feat 的外壳改成 `_send` 挑着发数据，新加的「压暗」那一项不在它的单子里，发不出去。补进去了，和「开题」同一次发。
- 「压暗」在数据里原来叫 `dim`，feat 有测试不许外壳有这个名字（它指题面暗下去），改叫 `thin`。
- 主包超了 1464 字节。压了新代码和注释，`proto-pop` 两段长说明搬到 `docs/delivery/dice-run/proto-pop.md`。上限没动。

「限时」那一行用 `rowTop`：390×844 上量的，「限时」和「提示」的中线都在 69，返回钮在 71。用 `headTop` 会落到 72，和「提示」错开 3 像素；没开掷骰时返回钮上移 4 像素，它也不跟。

## 看图

`docs/dice-audit/story-fin/` 四套各 5 张，左网页右小程序，都打开看过。走的是排序。无头浏览器拍的，真机没验，Skyline 没验。图是在 29f81f2e1 上拍的；换到 3066c453d 以后星尘又整条录了一遍，量出来的数一样，图没换。

| | 网页 | 小程序 |
|---|---|---|
| 进题压暗 | 66 毫秒起，429 毫秒到底 | 四套每一帧都一样 |
| 排序答错 | 掉一颗 | 掉一颗，`wrong` 只报一次 |
| 点「继续」 | 33 毫秒起飞，627 毫秒落地，按钮和压暗 231 毫秒淡完 | 一样 |
| 成品图落点 | 小记号正中 | 横竖差都在 1 像素以内 |

**还差的，要组长定：排序答错，心掉得比网页早约 0.9 秒。** 按下捋的工具以后，网页是捋到底才掉（按下后约 1.2 秒），小程序是第一道缝裂开就掉（按下后约 0.33 秒）。任务书说 feat 的 `q-order` 已经改成捋完才裂，实际不是：`q-order/model.js` 的 `tick` 里，服务器的结果一到，错的缝就一起裂并报 `wrong`。`cmp-order/diff.md` 第三轮也记着这一条「还差，没改」。这边原来的 `early`、`late` 就是补这个的，照任务书去掉了，所以差又回来了。答错那句话也跟着晚出来。

不算差、原来就有的：

- 落回故事时小程序多一行作者的回复，下面几段跟着低一截。定过的。
- 小程序按下比网页晚 132 毫秒（答错那段），工具等不到能动。
- 纸本的红印数看样例怎么摆，两边不同。
- 宠物在图里只会站着：feat 换成了 `pets5-2` 那套方格图，截图工具里没有这套。不是产品的样子，宠物的动作这次没比。
- 进题时条子出来比网页慢一拍；城市的背景比网页亮、框线压在字后面。`story-next.md` 里都记过。
- 末世网页正好在打闪；大字的字形两边字体不同。

重录：

```sh
git worktree add ../m7n origin/dice/m7-n && git worktree add ../proto origin/proto/dice-run
cd chengyinhub-xcx/tests/playrun/m7-fin
T="--tool $PWD/../../../../../m7n/chengyinhub-xcx/tests/playrun/m7-n --proto $PWD/../../../../../proto/proto"
node shoot.js $T --state 排序-整条路 --look stardust --out /tmp/o --film /tmp/f --only web    # 再换 --only mini
node read.js --film /tmp/f
node pack.js --film /tmp/f --name 星尘 --out ../../../../docs/dice-audit/story-fin
```

一次只录一套。电脑忙的时候，不到 0.3 秒的淡入淡出会在真时间里先走完，录出来像一下子没了。

## 测试

| 测试 | 结果 | 和 feat 头 3dd434291 比 |
|---|---|---|
| `tests/playrun` 加 `pages/playrun` 里的，全套 1451 条 | 红在 5 个文件 | 都是 feat 头本来就红的：`guard/hands`（排序第二根手指）、`m5-10/kit` 和 `tone` 和 `m7-b/component`（纸本蓝换了颜色，测试没跟）、`m7-aa/write`（没有出发页以后测试没跟）。feat 红的 `m5-0/shell` 这里好了 |
| 没开掷骰的底（`m7-bag/plain`、`m7-look/same`） | 过 | 页面数据和展开的节点与 feat 头一字不差。`plain.base.json` 照 feat 头重录过，因为 feat 自己改了页面数据 |
| `tests/unit` 20 片，本地照云上的切法 | 红 2 条 | 见下 |
| `ci/xcx-check.sh` | XCX | 和 feat 头一样没有红的 |

单测红的两条：

- 全部包合计大小：feat 头 15771.3 KB，这里 15838.5 KB，上限 15445.8 KB。feat 头本来就红，这边**多了约 67 KB**。
- `skyline-webview-equiv`：feat 头是绿的，**这条红是这一支带来的**，117 处。理由在 `story-skyline-理由.md`，等组长定。

**云上 20 片没有完整跑成。** 最后那次 `actions/runs/51589239320`（987f914fc）13:00 被人取消，没有重派。前一次 `51585038063`（09308ca57，父提交 3066c453d）取消前跑完的 11 片（1、6、7、10、11、12、13、16、18、19、20）和静态门都是绿的，其余 9 片没跑。

没跑：真机、微信开发者工具、Skyline。
