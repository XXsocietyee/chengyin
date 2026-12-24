# 护照搬进小程序：照新定稿改（12-24）

四个人一人一套，同时做。起点 `dice/passport-all`：passport-a（f77fb526，末世、纸本）和 passport-b（63b6b5cc，星尘、城市）已经合好，时刻表换成了新的。
样子只认一个来源：`origin/finale/book-flip` 的 85bab4f3。看法：`git worktree add ../web 85bab4f3`，`cd ../web/proto/run`，页面在 `site/`，工具 `book-shot.mjs`、`book-walk.mjs`、`book-ms.mjs`。
接法照 `chengyinhub-xcx/pages/playrun/components/run-passport/BOOK.md`。

## 这一轮多出来的（业主 01:40 说没看到的就是这几下）
一条连着走，中间不断、不闪、不停在空桌面：
1. 影子先到，书从镜头边上**飞进来**，落到桌上，背景跟着荡开，停半拍。
2. **掀开封面**，**连翻六张**，看得见走过的每一站，停在路、照片这一页，照片落上去。
3. 等玩家点「盖章」，盖上去。
4. **再往后翻三张**，停在清点那一页，东西一样样落上去。这时能用手翻。
5. 点「回到票夹」，合上，压出一口气，背景跟着暗一下再回来，书退走，票升上来。
6. 背景会动，比上一版重一档，但中间停着的时候不许抢书。

时刻全在 `times.js`，一个数都不许另写。`press.look` 是那一套自己的两拍。

## 谁动哪些文件
| 套 | 分支 | 只动这些 |
|---|---|---|
| 星尘 | `dice/passport-star2` | `stardust*.js`、`skins/passport-stardust.js`、`tests/unit/playrun-passport-star.test.js` |
| 城市 | `dice/passport-cyber2` | `city*.js`、`skins/passport-cyber.js`，测试新建 `playrun-passport-cyber.test.js` |
| 纸本 | `dice/passport-paper2` | `paper*.js`、`skins/passport-paper.js`，测试新建 `playrun-passport-paper.test.js` |
| 末世 | `dice/passport-surv2` | `survival*.js`、`skins/passport-survival.js`，测试新建 `playrun-passport-surv.test.js` |

共用的 `index.*`、`book.js`、`kit.js`、`page.js`、`turn-gl.js`、`print-gl.js`、`soft.js`、`stamp.js`、`model.js`、`times.js`、`BOOK.md` **谁都不许改**。连翻几页的算法写在自己那套的文件里。确实非改不可，把要改的那几行写进自己分支的 `artifacts-passport/<套>/共用要改.md`，由组长合。

## 每帧要量
- 每一段（飞进来、连翻、盖章、清点、合上、停着）分开量：处理器一帧几毫秒（中位、最慢 5%）、几次绘制、几万三角形、传了几张图、占多少显存，用 390×844、1.5 倍。
- 云端没有真显卡。**软件渲染的毫秒不是手机的毫秒，不许写成手机帧率。** 每个数后面写来历：量过、照算、猜的。
- 目标：中端安卓一帧 12 毫秒以内。照算过不了的那几样，写明是哪一样、为什么、先砍什么，砍完长什么样，并做成开关，默认全开，连着掉帧才降。
- 准备要多久也量，一口气超过 16 毫秒的拆开，中间 `await rest()`。

## 交什么
都放 `artifacts-passport/<套>/`，单张不超过 600 KB：
1. 并排图：左网页、右小程序，同一毫秒，至少 14 格，从飞进来到票升上来；320×568 再来一条。
2. 一段并排录像 mp4，每秒 30 格。
3. `说明.md`：每帧的表、手机带不动的、和网页还差的、没验的。
自己逐格看过再交，不像就自己先退。

## 规矩
- 仓库公开：不写密钥、手机号、服务器地址、真实路线剧情、真站点坐标。样例只用《最后一件失物》。
- 不加依赖，不改 `app.json`，不加新页面，不接线到结局（`index.js` 还没挂上，就这样）。
- `pages/playrun` 这个分包离 2 MB 上限不远，写明净增多少字节。
- 不删、不放宽测试；没跑的写没跑。不开 PR，只推自己的分支。
