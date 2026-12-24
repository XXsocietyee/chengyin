# story-next：故事页六支并成一支

从 `dice/story-all` c9e57378b 切。依次并：#829 `dice/m7-look` cceb0665f、#840 `dice/m7-film2` a51df7fd6、#833 `dice/m7-types-a` 4dfa7756e、#842 `dice/m7-types-b` bcdb4a96d、#839 `dice/m7-sky` 998ff724f、#843 `dice/m7-u2` 9a12a7c15。

**提交是单线的，不是合并提交。** 六支的历史里有约 222 MB 的录像和图。三方合并在本地真做过，推上来的每一步只记合好的树。所以 GitHub 不会把那六个 PR 标成已合并，要手动关。

## 两支都动过的文件（动手前列的）

后四支都从 film2 切，它们带着的 film2 改动不重复算，这里只比各支自己改的；录像、图、`-frames.json` 不列。

| 两支 | 都动过的 |
|---|---|
| #829 #840 | `pages/play/index.js` `index.wxml` `index.wxss` |
| #829 #839、#829 #843、#839 #843 | `pages/play/index.wxml` `index.wxss` |
| #840 #833 | `q-shell/index.js`、`story/quiz.js`、`tests/playrun/m7-q/film.js` |
| #840 #842 | 同上，加 `story-echo/index.wxss`、`story/host.js`、`m7-q/server.js` `shoot.js` |
| #840 #839 | `pages/play/index.wxml` `index.wxss`、`style/tokens.wxss` |
| #840 #843 | `pages/play/index.wxml` `index.wxss` `utils/dice-run.js`、`story-side/` 四个文件、`playrun/entry.js`、`story/host.js` `reading.js` `way.js` |
| #833 #842 | `q-shell/index.js`、`story/quiz.js`、`m7-q/film.js` |
| #842 #843 | `story/host.js` `place.js` |
| #829 #833、#829 #842、#833 #839、#833 #843、#842 #839 | 没有 |

`m5-0/src.gen.js` 每并一支都用 `gen.js` 重新生成，没有手并。

## 冲突，一处一行

| 文件 | 两边各是什么 | 网页是什么 | 留了哪边 |
|---|---|---|---|
| `pages/play/index.wxml` 返回钮 `.rd-back` | #829：面板开着时让开，由暗幕底下那颗接替。#840：题开着时还在，整排下移 4 像素 | 题里有返回，面板开着时它在暗幕底下变暗 | 都留：出不出、放哪用 #840，让开用 #829 |
| `q-shell/index.js` `_fly` | #840：落点早量好了，点「继续」那一下就起飞。#842：剧情选择只带写的那一句，故事给的落点说了整宽才裁 | 点下去同一帧起飞；剧情只飞那一句 | 都留 |
| `story/quiz.js` `_quizLay` | #840：先压住后面几段，起飞才出字。#842：记下这一站留的是写过的那一句 | 落地后才往下出字；留的是那一句 | 都留 |
| `m7-q/film.js` 状态表、走法（两处） | #840：补宠物图、路线图、从停稳开始录。#842：别的题的手从外面接进来 | 不是产品，网页没有 | 都留 |
| `pages/play/index.wxss` `.theme-gpill` | #829：26 高、左右 10、字 12、圆角 13、不切角。#843：只换成界面字 | `base.html:648` `.gpill`，和 #829 同数 | #829（它已含界面字）；#843 罗盘下去底托那一行照留 |
| `story/host.js` 开头的变量 | #842：`wrote`，这次写过的。#843：`out`，支线那几行飞出去了 | 两件都有 | 都留 |
| `story/host.js` `paint` | #842：笔迹先用这次写的。#843：数有几站是题，给记号当分母 | 两件都有，分母是全部有题的站（`dot.js:7`） | 都留 |
| `story/host.js` `act` | #842：写好就先摆进故事。#843：开支线前先量那几行在哪 | 两件都有 | 都留 |
| `story/place.js` `echoOf` | #842：服务器那份没到先用本机的。#843：分母 | 同上 | 都留 |

## 没报冲突、合起来才错的，和带来的新红

| 哪里 | 怎么错 | 怎么修 |
|---|---|---|
| 接替的返回钮 `.rd-low`（#829 × #840） | #840 把返回钮下移 4 像素，接替的那颗没跟，开面板会跳一下 | 两颗一起下移；写在 `margin-top` 上，`top` 照旧，`proto-nav-r7-1208` 不用改 |
| 背包「装进背包」（#829） | 没开掷骰时多出一个空的 `style`，`m7-f` 那条底对不上。画面不变 | 只有纸本开着掷骰才带 `style`。底没有重录 |
| `proto-pop/morph.wxs`（#829） | 用了 `1e9`，微信上传不认 | 换成普通数字 |
| 主包（#829、#840、#839） | 超出上限 160 字节 | 缩短 `deckle.js` 新加的注释，上限没动 |
| `q-shell/index.js`（#840） | 开没开掷骰判断了两处，`tone` 红 | 只认一次，量位置用同一个 |
| 下一站地图卡 `story-stop`（#840） | 点地图没有按下的反馈；圆角写死 | 加按下变淡；圆角用现有的值算 |
| `story-air/index.js`（#839） | 三处 `setData` 没写明字段 | 写明了，登记数没动 |
| `walk-player-1214`（#840） | 测试写死了听读小圆的旧样式串 | 测试改成新的那一串 |

## 下一步合的人要用：排序答错的掉心

`dice/fix-b`、`dice/fix-c`（基于 `dice/q-all`）也改 `q-shell/index.js`。story 这边留下的是 #833 的写法：

- 这边的 `q-order/model.js` 是一道缝一道缝裂，**第一道缝**就报 `wrong`，比网页早约 700 毫秒。
- 所以 `q-shell` 的 `onFeel` 在排序、开着掷骰、还没捋到底时，只往外报 `{ name: 'wrong', early: true }`，记下欠一次（`_owe`）。捋到底（`onStep` 的 `n >= total`）或者没捋完就去挪条（`onSettle`）时由 `_pay` 补报 `{ late: true }`。
- `run-stage/index.js` 的 `onFeel`：`early` 只震不掉心，`late` 只掉心不再震。
- `q-all` 的 `q-order` 已经改成捋完才裂、只报一次 `wrong`，那边没有 `_crack`。**合的时候用 q-all 的 `q-order`，就把这边的 `early` / `late`、`_owe`、`_swept`、`_pay`、`_crack` 一起去掉**，`run-stage` 的 `onFeel` 回到只看 `name`。这是读代码得出的，没有合起来跑过。
- `fix-b` 在 `wrong` 上带 `box`（宠物站哪），`fix-c` 改减弱动态下选图的等待。两处和上面不冲突，照留。
- `_measure` 现在要传 `dice`；`_fly` 有「落点量好就当场起飞」那一句，都别丢。

## 录像怎么重录

录像（mp4）没有进仓库。各份差别表、对照表里写到的 mp4 都用下面的办法重录。要先取 `dice/m7-n` 和 `proto/dice-run`，装 Noto Sans / Serif CJK 和 ffmpeg。

```sh
git worktree add ../m7n origin/dice/m7-n && git worktree add ../proto origin/proto/dice-run
T="--tool $PWD/../m7n/chengyinhub-xcx/tests/playrun/m7-n --proto $PWD/../proto/proto"
cd chengyinhub-xcx/tests/playrun     # 每一条先加 --only web 跑，再加 --only mini 跑；--look stardust|paper|survival|cyber
# 连线
node m7-q/shoot.js $T --state 连线-整条路 --look stardust --out /tmp/o --film /tmp/f --only web
node m7-q/film-pack.js --film /tmp/f --out /tmp/成品
# 选字、排序、分类
node m7-types-a/shoot.js $T --state 选字-整条路 --look stardust --out /tmp/o --film /tmp/f --only web
node m7-types-a/pack.js 选字 --film /tmp/f --out /tmp/成品
# 图片 image、选择 choice、剧情选择 story
node m7-types-b/film.js $T --kind story --look stardust --out /tmp/o --film /tmp/f --only web
node m7-types-b/pack.js --film /tmp/f --out /tmp/成品
# 背包开合
node m7-look/shoot.js $T --state 录像 --look stardust --film /tmp/f --out /tmp/o && node m7-look/film-pack.js --film /tmp/f --look stardust --out /tmp/成品
# 天和纸
node m7-sky/shoot.js $T --look survival --pal default --film /tmp/f --name 末世-雷暴 && sh m7-sky/pack.sh /tmp/f 末世-雷暴
# 听读、左右滑、支线
node m7-u2/shoot.js $T --film --state 名字 --look paper --out /tmp/o
```

前三组这次用过（连线、选字、排序、选图、剧情选择），后三组照各自脚本开头的用法抄的，这次没跑。

## 看图

`docs/dice-audit/story-next/` 36 张，左网页右小程序，都打开看过。星尘走连线、纸本走选字、末世走排序、城市走选图；另加四套剧情选择的飞回去和落地。无头浏览器拍的，不是真机，Skyline 没看。

- 每一段的按下、成品图出来、落回故事，两边在同一帧；末世排序答错时两下拖动晚 132 毫秒（工具等不到能动，和 #833 写的一样是题那边慢）。
- 成品图落点和网页横竖差都在 2.5 像素以内。
- 剧情飞到一半时网页有约 24 像素的错位叠影，小程序没有，是 #842 有意改的。

合完还在的差别，都是合之前各支就写了、或旧图上就有的：
- 城市：故事后面的照片比网页亮，框线压在字后面。
- 落回故事时小程序多一行作者的回复，下面几段跟着低一截。定过的。
- 开头故事的停留位置比网页高约 18 像素；背包里点开一件少一句示例文字，矮一截。
- 剧情落地后宠物早出来，不是从右边走进来。
- 纸本 3 站以上的红印数看样例怎么摆，两边不同，不算。
- 末世落回故事那张，网页正好在打闪。

背包 `m7-bag/shots` 20 张全部重拍，没有删的。

## 测试

| 测试 | 结果 | 和 `story-all` 比 |
|---|---|---|
| `tests/playrun` 加 `pages/playrun` 里的，155 个文件 | 1252 过，0 红 | `story-all` 红 1 个（`m5-0/shell`，`src.gen.js` 没重新生成），这里好了 |
| 要浏览器的 3 个文件 | `m7-b/component`、`v-1/touch` 过，`m5-2/wiring` 红 | `m5-2/wiring` 原来就红，同一个报错 |
| 没开掷骰的底（`plain`、`plain-done`、`same`、`m7-f`） | 全过，底没重录 | 一样 |
| `ci/xcx-check.sh`（云上） | 红 3 项：死数据字段 3 个、无名点击区 1 处、动态 `setData` 72/66 | 三项和数目都一样 |
| `tests/unit`，云上 20 片全跑了 | 17 片绿，12、16、19 片各红 1 条 | 三条都原来就红，见下 |

云上那次：`actions/runs/51571275719`，跑的是 dfcc606f8；之后只加了说明和图。对照是 `feat/dice-run` 在 c9e57378b 的那次 `51543881293`（`story-all` 就是这个提交）。

- 12 片：全部包合计大小。原来 16032.7 KB，现在 16103.4 KB，上限 15445.8 KB。**多了约 71 KB**。
- 16 片：`@keyframes` 137 组，原来也是 137。
- 19 片：`skyline-webview-equiv`。**合进现在的 `feat/dice-run` 以后还会红**：那边（483080e17 时量的）#830 已经给原有的新样式逐条写了理由，六支又带来 152 处没写的（`proto-bag` 79、`play/index` 33、`proto-pop/sheet` 23、`list-sheet` 11、`theme-backpack` 4、`tokens` 2），还有 1 条旧理由用不上了。规矩是不加检查白名单，所以没补，要业主定。

和 `feat/dice-run` 483080e17 试合没有冲突（合完只跑了上面这一项检查）。做到最后 `dice/q-all`（#827）进了 `feat/dice-run`，对着 3419eec1e 有 7 个文件冲突：`q-kit/entry.js`、`q-shell/index.js`、`q-shell/index.wxml`、`run-pet/index.js`、`story/quiz.js`、`m5-0/src.gen.js`（重新生成就行）、`m5-10/kit.test.js`。没有解，归下一步，排序那处照上面「下一步合的人要用」。

没跑：真机、微信开发者工具、Skyline。
