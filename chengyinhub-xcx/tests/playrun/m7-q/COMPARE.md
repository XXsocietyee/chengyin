# M7-q 接线对照表
只列「接进故事页」这一层；题面、手感、宠物、震动在各题组件和 `m5-0` 的表里。网页出处在 `origin/proto/dice-run`：`run.js` = `proto/run/src/run.js`，`core.js` = `proto/kit/core.js`。小程序路径省去 `chengyinhub-xcx/`。

| 元素 | 网页出处 | 小程序文件 | 状态 | 差在哪 |
|---|---|---|---|---|
| 主线每一站都用新题面 | core.js:79 | `pages/play/utils/play-quiz.js` `_quizTake` | 做到 | 掷不掷骰都走；题的写法新题面不认（`kindOf` 为空）时用现有面板 |
| 先读完这一站的话，题再打开 | run.js:32 | `play-quiz.js` `readMs` `_quizLeft` | 做到 | 同一条算式 `min(9000, 1200 + 字数 × 62)` |
| 点一下就不等 | run.js:31-32 | `play-quiz.js` `_quizSkip` | 有差别 | 网页前 0.5 秒的点不算，这里一开始就算 |
| 打开前把最后一句滚到 520 的高度 | run.js:34 | 无 | 没做 | 用故事页现有的「把站点抬到位」，高度不同 |
| 题从正在读的那几行长出来 | core.js:46、63 | `pages/playrun/story/quiz.js` `_quizFrom` | 做到 | 量整段，不量单字；断行由外壳自己排 |
| 题开着时正文收起、不滚 | core.js:51 | `pages/play/index.wxml` `chfull__stage` `chfull__scroll` | 有差别 | 网页 0.3 秒淡出，这里直接收 |
| 题开着时顶栏只剩返回和「提示」 | core.js:51 `jn-hd` | `index.wxml` `fx-story__hd` | 做到 | 原来背包和「更多」压在题目上，这一轮收起 |
| 题目 | core.js:49-51 | `quiz.js` `_quizOpen` 的 `stem` | 做到 | 题里没写题目时用这一站的题干 |
| 「提示」一下一条 | core.js:63 | `quiz.js` `_quizHint` | 有差别 | 走现有阶梯和服务器；看答案会让这一站记 0 分，先说一句，再点才给 |
| 答错那句话 | core.js:58 | `quiz.js` `_quizTail` `_quizFeed` | 做到 | 不弹旧的判定框 |
| 答对那段话、「继续」 | core.js:65-68 | 外壳；`quiz.js` `_quizDone` | 做到 | 不自己翻走，等玩家点「继续」 |
| 成品图飞回这一站的卡 | core.js:71-73 | 外壳；`_noteMine` | 有差别 | 图留在完成卡上；落点用外壳默认的位置，没有量卡片再给 `data.home` |
| 作者的图、「会记住」 | 网页没有 | `quiz.js` `_quizParas` | 做到 | 接在完成卡后面：回复 → 图（最多 3 张）→ 会记住 |
| 返回：题收起，故事回来，再点能开 | core.js:75 | `play-quiz.js` `_quizShut` `_quizSeen` | 做到 | 再点直接开，不弹「嵌入 / 全屏」 |
| 断网、没画出来、分包没到 | 网页没有 | `play-quiz.js` `_quizHold` `_quizBack`，`quiz.js` `_quizWatch` | 有差别 | 掷骰的局里画布半路起不来退不回，原因见 PR |
| 选字缺口外的残笔 | 选字题自己的 | `pages/play/utils/playkit-questo.js` `hangmanSlots` | 没做 | 服务器给的 `stub` 在这里被丢掉；这个文件不归本单 |
| 普通主题逐项判 | core.js 各题 | 无 | 没做 | 任务书说这一轮不接，仍整份交 |

## 图
`shots/`，一张图一种题：上排星尘、纸本，下排末世、城市；每组左网页右小程序。小程序那边是真的 `pages/play`，在无头浏览器里画的，不是真机。

图上这些不是产品的差别：
- 时间和微信胶囊是网页画的假状态栏，截图工具不画。
- 候选字、选项的先后各自打乱。
- 网页判错、判对时顶上的心和星是掷骰的数值，左边一直开着掷骰；右边除了「选字-掷骰的主题」都没开。
- 圆形句号那两格是把 `q-dot` 里的 `this.id` 在内存里改了名才画出来的；不改，截图工具里这一题是空的（见 PR）。
- 判错、读回复是各走一段固定时间后截的，宠物的动作不在同一帧。
