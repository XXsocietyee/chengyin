# 七个按顺序合在一起

基础是 `feat/dice-run` 9f2bfd1b9，按这个顺序：#754 `5e6fb8b8b` → #755 `ef216875a` → #745 `4d3054136` → #753 `bc44e93fb` → #743 `4389865de` → #741 `0ac2657ce` → #739 `04dd7d6bf`。
结论：**改完再合**。照下面收好以后，两种主题整条都走得完。我在临时目录里解了一份来测，没有推。

## 冲突（git 会报的）
| 合到 | 冲突的文件 | 怎么收 |
|---|---|---|
| #754、#755 | 没有 | — |
| #745 | `tests/unit/route-playthrough-harness.test.js` | 两边修的是同一处，留 #755 的 |
| #753 | `pages/play/index.js` 483 行（一长串 `methods`） | 两边都留：`diceCover.methods(req)` 用 #755 的，再加上 #753 的 `playOrder.methods` |
| #743 | `playrun/components/q-shell/` 四个文件 | 见 `review/dice__m7-aa.md`，以 feat 为底 |
| | `pages/play/index.wxml`（舞台那一行、返回钮那一行） | 两边都留 |
| | `pages/play/utils/dice-cover.js` | `onDiceBack` 用 #743 的（不再改读到哪），留 `_diceTop`；`_diceDirect` 和 `_diceResume` 都不要了，#753 的先后表管这件事 |
| | `pages/play/utils/dice-run.js` | 留 #753 的，去掉 `_diceOpenFresh` |
| | `pages/play/utils/play-look.js` | 留 #753 的 `_diceBack` 一句就够，#743 的 `_sideBack` 做的是同一件事 |
| | `playrun/components/story-side/index.wxss` | 按下去的样式用 #745 的，再加 #743 新加的三条 |
| | `playrun/story/host.js` | 只是开头的注释，合成一份 |
| #741、#739 | 没有 | — |

## git 不报、要自己留心的
### 1. [重要] #739 的替身少两样，#753 要用
换到普通页面演的那条路开不了局，8 秒后掉到按钮版。见 `review/dice__m7-p.md` 第 1 条，补两行就好。

### 2. [重要] 「通关」那句台词，#745 和 #755 顶牛
#745 挪了产品，#755 改了测试。两个都合，`l16-festival-overlay` 是红的，掷骰的主题还会把那句说两遍，头一遍在掷结尾以前。留 #755 的测试，把 #745 在 `openFinish` 里的那一行改回去。

### 3. [重要] `_diceBack` 这个名字，两边意思不一样
feat 的 `dice-cover.js` 里它是一个开关（`this._diceBack = true`），#753 里它是「按返回」的方法。#753 把开关删了，#743 改叫 `_diceResume`。解 `dice-cover.js` 的冲突时，要是把 feat 那一行 `this._diceBack = true` 留下来，方法就被盖成 `true`，从「接着上次」进来以后一按返回就报错。收完搜一下，`this._diceBack =` 应该一处都没有。（读代码得的，我那份解法里没有留。）

### 4. [重要] `L.home()` 换了参数
#738 以后是 `home(at, to)`，#743 还按 `home(f, at, to)` 叫。见 `review/dice__m7-aa.md`。

### 5. [一般] 没人写的开关
`playrun/story/reading.js:28` 还在看 `this._diceFirst`，写它的 `_diceOpenFresh` 被 #753 去掉了。现在不影响：头一次进和重进，第一段都照样出来。可以顺手删掉。

### 6. [一般] 要重新录、重新生成的
- `tests/playrun/m7-aa/trace.base.json`：#753 给页面加了 `order` 一项，指纹全变了，6 条红。逐项比过，正文之外只多 `order` 和出发页的收起标记，其余的不同来自进页的方式变了。要在合好的分支上 `node trace.js --save` 重录。
- 同一个文件里「页面那几行读的就是这两个字段」1 条红：返回钮的条件多了 `order`，测试没给。
- `tests/playrun/m5-0/shell.test.js`：要跑 `gen.js`。
- Skyline 登记表：补 `playrun/story/reading.js` 一行。

## 合起来以后走一遍
| 走法 | 脚本 | 结果 |
|---|---|---|
| 普通主题整条走完 | `6-plain-theme`、`16-plain-nodes`、`19-plain-first` | 全过：26 条请求、每一步正文、五种外观的节点、退出重进的先后，都和 feat 一样 |
| 圣诞颂歌 | 屏上的先后 | 和 feat 一样，不走先后表 |
| 掷骰主题整条走完，到结局、纪念卡 | `4-ending` 13 条、`1-mid-die` 25 条 | 全过 |
| 骰子画布起不来，退回按钮版走到通关 | `2-no-pack` 12 条 | 全过 |
| 中途退出重进 | `5-resume-tale-card` | 流程全过；只坏纪念卡上的宠物那条，feat 自己也坏 |
| 支线 | `3-side` 10 条、`23-side-again-pic` 3 条 | 全过 |
| 每一屏按返回 | `20-back-all` 22 条 | 全过 |
| 结局几屏 | `14-ending-back` | 坏 1 条（那句话碰一下就放着），feat 自己也坏 |
| 通关台词 | `21-fest-finish` | **不对**，就是上面第 2 条 |

## 测试（减掉 feat 自己的红以后，多出来的）
- 有关的旧单测一千多个文件：多 10 条。7 条是 #753 的（见它那份），1 条是 #755 的，另外 2 条是 feat 在 `tests/playrun` 里本来就红、被 #753 新带进主线检查的。
- 旧单测里 feat 的 19 条红，合完少了 9 条。
- `tests/playrun`：多 13 条。8 条是上面第 6 条说的（6 + 1 + 1），4 条是 `m7-p/visit`（第 1 条），1 条是 #753 的 `m7-q/stem`。
- 按钮清单 113 条（清单重新生成过）：全过，feat 自己红 1 条。

## 大小
`pages/play` 合完 **1831.3 KB**，上限 1950；feat 现在是 1824.9。主包 1932.2，没变。`pages/playrun` 1373.2。

## 脚本
新加 19～23；`2`、`5`、`6` 改成照玩家那样点「出发」，不再绕过出发页（有了先后表，绕过去就停在半路）。

没跑：真机、开发者工具、Skyline、真库、Java 全量。
