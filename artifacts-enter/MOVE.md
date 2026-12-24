# 业主 12-24 定稿，和后面不一样的以这一节为准
原话：“For the mini-program version, keep the current interface as is—just add the animation sequence that triggers after the user taps to start a game.”

- **小程序的票夹界面一个像素都不动**：卡片、标题、按钮、排版、翻卡手感全是现在的样子，不照网页改票夹。`subpackageMember/signup/` 里的 wxml、wxss、文案、`glass-deck.js` 的画面都不许变，只许加「按下开始以后」的那一段。改过的撤掉。
- **动画从玩家眼前这一屏开始**：`page.canvas` 是小程序现在的票夹，不是网页的票夹。临时顶着用也用小程序票夹的截图。网页只管票夹变形以后怎么演。
- 顺序：进场 → 掷骰 → 点数 → 路线图 → 第一章开场 → 故事页。故事页不许提前露，不许跳回。
- 没开掷骰的主题照旧，还是原来的淡入。
- 点两下只算一次；半路切后台、返回、断网都收得住；减弱动态有短版；带不动的手机有轻一档，但事情一样不少。
- 不加新页面。包大小、动画条数的上限不许往上调。
- 并排图：左网页，右小程序。另交一组「票夹按下去之前」的改前改后对照，逐点比，差 0。
- **先交星尘**，总负责看过再铺另外三套的细节。城市、纸本、末世这一轮做到走得通、并排图齐、耗时量过就交，不磨细节。
- 每帧耗时：处理器和绘制次数照量；手机上的等新包装上再量，没量过就写没量。

# 进场搬进小程序（12-24）

四个人同时做，起点 `dice/enter-all`（等于 `feat/dice-run` 加这几份说明）。
| 套 | 分支 | 照谁搬 |
|---|---|---|
| 星尘 | `dice/enter-star` | `origin/finale/hole-a` c131c6b1，`proto/run/src/fin/hole-a.js`，说明在 `proto/run/shots-fin/hole-a/说明.md`，打开时带 `?hole=a` |
| 城市 | `dice/enter-cyber` | `origin/finale/in-cyber` f261f5df，`proto/run/src/fin/in-cyber.js`，说明在 `proto/run/shots-fin/` 下 in-cyber 那个目录 |
| 纸本 | `dice/enter-paper` | `origin/finale/in-paper` cc541c6e，`proto/run/src/fin/in-paper.js`，说明在 `proto/run/shots-fin/` 下 in-paper 那个目录 |
| 末世 | `dice/enter-surv` | `origin/finale/in-survival` 6cf2ad97，`proto/run/src/fin/in-survival.js`，说明在 `proto/run/shots-fin/` 下 in-survival 那个目录 |

先读：同目录的 `黑洞A-小程序怎么画.md`、`怎么放.md`。那两份里标「估」的数都没在手机上量过。hole-a 后来改过，两份说明和网页现在的代码对不上的，**以网页代码为准**。样子是业主看过的定稿，不许改设计。

## 放哪、怎么拆
代码放 `chengyinhub-xcx/subpackagePass/enter/`，票夹页和游戏页都用 `require.async` 去取。不改 `app.json`，不加新页面。`pages/play`、`pages/playrun` 已经快到 2 MB，不往里放。
两页不能共用一块画布，所以每一套拆两半，在网页代码里的交接时刻断开（星尘 `HAND` 3400，城市 `JOIN` 2370，纸本和末世在各自文件里找），两边那一格要一模一样。

每一套导出同一个样子，不碰 `wx`：
- `MS` 总长，`HAND` 交接时刻。
- `front(o)`：票夹那半，给回 `{draw(t), off()}`。
- `cover(o)`：交接那一格，给回一张画布。星尘是全黑带远处一点灯，最长 0.1 秒；城市是满屏的巷子，纸本是门里的街，末世是票背面的湿纸纹，都不许用平色。
- `back(o)`：游戏页那半，给回 `{draw(t), wait(过了几毫秒), off()}`。`wait` 是骰子没好的时候接着往前飘，不停不收，最多 8 秒。
- `o`：`gl, w, h（页面像素）, dpr, make(w,h) 离屏画布, rest() 让一帧, page, die, buddy`。`page = {canvas 整屏的票夹画, boxes: [{id: 'title'|'back'|'go'|'card0'|'card1'|'card2'|'line', x, y, w, h}]}`。

| 文件 | 谁 |
|---|---|
| `enter/star*.js` | 星尘 |
| `enter/cyber*.js` | 城市 |
| `enter/paper*.js` | 纸本 |
| `enter/survival*.js` | 末世 |
| `enter/run.js`（计时、掉帧降档、换页、返回倒着回票夹、减弱动态 0.4 秒淡入） | 星尘 |
| `enter/page-shot.js`（照 `subpackageMember/signup/glass-deck.js` 的画法，把票夹整屏先画成一张） | 星尘 |
| `subpackageMember/signup/` 的接线 | 星尘，单独一个提交；四套共用，按外观选，只在按下「开始游戏」以后才跑 |
| `pages/play/utils/play-order.js` | 都不改，归掷骰组。要改哪几行写进自己的 `说明.md` |

另外三套先用小程序票夹的截图当 `page.canvas`，等星尘的 `run.js` 推上来再接。
没开掷骰的主题和圣诞颂歌一个像素都不许变。骰子用掷骰那一屏已有的，不另开画布去烤。

## 手机上的坑，写的时候就避开
- 半精度贴图要连「能不能平滑取色」一起查，只查前一半会整片黑；两样缺一样就走普通贴图两格拼一个数。
- 光线那张表在票夹停着时先算好 48 个距离，动的时候混相邻两张，和现算的比一遍差多少。
- 画布读不到样式表、不能抄屏幕；胶囊、时间、电量动不了。
- 准备工作切小块，一口气不超过 16 毫秒，手指在滑就让路。票夹还没备好就点的，走 0.4 秒淡入。
- 换页用 `redirectTo` 关掉票夹。它滑不滑没人在真机上看过，写明「没验」。

## 每帧要量
- 前半、后半、等骰子，三段分开：处理器一帧几毫秒（中位、最慢 5%）、几次绘制、几万三角形、一个点取几次色、显存多少。390×844，1.5 倍。
- 云端没有真显卡。**软件渲染的毫秒不是手机的毫秒，不许写成手机帧率。** 每个数后面写来历：量过、照算、猜的。
- 目标：中端安卓一帧 12 毫秒以内。照算过不了的写明是哪一样、先砍什么、砍完长什么样，做成开关，默认全开，连着掉帧才降。星尘不许砍：黑的圆、那圈细亮的环、光盘绕弯。

## 交什么
都放 `artifacts-enter/<star、cyber、paper、surv>/`，单张不超过 600 KB：
1. 并排图：左网页、右小程序，同一毫秒，至少 14 格；交接前后各 5 格；320×568 一条。
2. 并排录像 mp4，每秒 30 格。
3. `说明.md`：每帧的表、手机带不动的、和网页还差的、没验的、净增多少字节。
4. 单元测试：交接两格一样、没开掷骰不走这里、减弱动态。
自己逐格看过再交，不像就自己先退。25 分钟内先推第一版能看的。

## 规矩
仓库公开：不写密钥、手机号、服务器地址、真实路线剧情、真站点坐标，样例只用《最后一件失物》。不加依赖。不删、不放宽测试，没跑的写没跑。只推自己的分支，不开 PR。
