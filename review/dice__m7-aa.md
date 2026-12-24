分支：dice/m7-aa　提交：4389865de（完整号见 DONE.tsv）　PR：#743
结论：**改完再合**。做的几件事都对；要收冲突，还有两样登记要补。

合并：和 `feat/dice-run` 9f2bfd1b9 **有冲突**，都在题外壳 `pages/playrun/components/q-shell/` 的 `index.js`、`index.wxml`、`index.wxss`、`machine.js`（#738 改了同一处）。我在临时目录里解了一份来测，没有推。
- 怎么收：四个文件都以 feat 为底，把这一支的三样加回去：`machine.js` 的 `said`、图的 `h` 和 `crop`、`index.wxml` 里那条 `qs__one`。
- **小心**：`layout.js` 的 `home()` 换了参数，feat 现在是 `home(at, to)`，这一支叫的是 `home(f, at, to)`。照抄过来不报冲突，图会飞到错的地方。应该写 `L.home(v.at, …)`，并留住 feat「量到了再飞、量不到就淡掉」那一段。

大小：`pages/play` 1824.9 → 1826.8 KB，上限 1950。

## 走了一遍（解了冲突以后，真故事页，平常和减弱动态各一遍）
| 走法 | 结果 |
|---|---|
| 支线题做到一半按返回 | 回故事，不问离开，正文淡回来，段数不变 |
| 再点，接着做完 | 题收走，支线那一块是「做完」，写的话在正文里 |
| 做完退出，再进 | 还是「做完」 |
| 往后走两章，再看前面 | 骰子点数和支线都留在第二章原来那一段后面 |
| 重进 | 从这一章的章首读起，没做完的题不自己打开，不卡在空白；四套外观都对 |
| 点章首图 | 掷骰的主题刚滑停就点，第一下就开 |
| 听读 | 它自己的 8 条全过：念到哪跟到哪，玩家滑过先不跟，题开着、掷骰着不滚 |

旧脚本：`1-mid-die`、`3-side`、`5-resume-tale-card`、`17-text-shows` 都过，只有一条 feat 自己也不对的（纪念卡上的宠物）。
它自己的测试和外壳测试 44 条全过。有关的旧单测没有多出来的红。

没开掷骰的主题：请求、正文、节点、屏上的先后都和 feat 一样；圣诞颂歌也一样。点图也照旧（刚滑停的第一下不开）。

### 1. [重要] 有一处 Skyline 分支没登记
- 位置：`chengyinhub-xcx/pages/playrun/story/reading.js`（`_heroGrow`）
- 触发：跑 `tests/unit/r17-l20-skyline-divergence-register.test.js`，报「有 1 处 Skyline 分支，但没登记」。feat 现在这条本来就红，等 #755 合了会变绿，再合这一支又红。
- 应该：在 `docs/delivery/skyline-evidence/skyline-divergence-register.md` 补一行。
- 把握：跑出来的（在七个合起来的树上）。

### 2. [一般] 收完冲突要重新生成外壳的源码副本
- 触发：`tests/playrun/m5-0/shell.test.js` 报「要跑 gen.js」。改了 `q-shell`，那份副本就旧了。
- 应该：跑一次 `tests/playrun/m5-0/gen.js`，一起提交。

### 和 #753 合的时候还有一批冲突
见 `review/all-order.md`。

没跑：真机、开发者工具、Skyline（点图长大那一段只走 Skyline 时才用到，没有验）。
