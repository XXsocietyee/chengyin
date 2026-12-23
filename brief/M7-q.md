# M7-q 任何主题的一站都走新题面（业主最看重的一件）· 分支 `dice/m7-q`
业主 12-23：七种题（选择、选图、选字、排序、连线、分类、剧情选择）是通用玩法，有没有掷骰的主题都用新画面，主线每一站都一样；旧面板和它答对答错时弹出来的框不再出现；新画面起不来时退回现有面板，题一定要能做完。做法、判题、现有接口都不变，只换画面。
先读 `components/q-shell/HOOK.md`、`contract.js`、`machine.js`、`index.js`。

## 做法（组长已经摸清，照这个写）
1. 新文件 `pages/play/utils/play-quiz.js`，一个 methods 混入。数据 `quiz: { show:false, data:null }`，另外在 `playKit` 上加一个 `quiz` 标记（`'on'` 新题面接着，`'wait'` 还在取分包，空是旧面板）。
2. 入口只有一处：`pages/play/index.js` 里 `this.setData({ playKit: this._withShellHead(kitCard.playKitState(...)) })` 那一行，外面包一层 `this._quizTake(state)`。`_quizTake`：
   - `contract.js` 用 `require.async('../../playrun/components/q-shell/contract.js')` 取；任何主题 `/nodes` 回来、里面有 `hasAdvanced` 的站时就预先取，取失败不出声。先用主包里的类型表（`qa hangman sort match classify branch`）挡一道，不相干的主题不取。
   - `kindOf(kit, look)` 为空、这一局已经判定起不来、或者 kit 一打开就是终局失败（`terminal`、没过又 `finished`）→ 原样返回，走旧面板。
   - 不为空 → `quiz:'on', show:true, card:false, pop:false`。
   - 分包还没到 → `quiz:'wait'`，两个旧面板都先不出，2.5 秒内到了再走一遍，到不了就退回旧面板。
   - `playKit.show` 在页面里表示「整屏玩法开着」，雷达、返回按钮、返回键守卫都看它，新题面就当整屏玩法处理，不另造一套。
3. `index.wxml`：`#playKit` 那一处和故事流里内嵌那一处的 `cy-playkit` 都加 `!playKit.quiz` 才显示（岔路弹窗 `lk-popwrap--branch` 同样）；页面根上 `#playKit` 同一行后面放 `<q-shell id="qShell">`；`index.json` 登记组件和 `componentPlaceholder: view`。题开着时故事正文 `opacity:0`、不滚（照现有 `dice.veil`、`dice.lock` 的写法，读一样的地方）。
4. 掷骰的主题：总控已经起来而且 `dice.scene === 'story'` 时，改用 `this._dice.quiz(...)` 走 `tell('question', { stop, kit, from, name, hints, hintOn })`，后续 `question-update`、`question-close`；站号从 `run.road`（`nodeId` 对上就是 `now`）和 `run.answers` 里查，不自己数。`story/host.js` 的 `PAGE` 把 `kitaction`、`question-done`、`question-closed`、`question-fallback`、`hint` 交给页面（`stop === 0` 的支线保持现在的做法）。没起来或没开掷骰，用页面根上那一个，`run` 传 null。
5. 事件：
   - `kitaction` → `this.onPlayKitAction({ detail: payload })`。
   - `close` → `this.closePlayKit()`；再点那一站的卡能再开，而且不再弹「嵌入 / 全屏」那个开始弹窗（`play-stage-pops.js` 的 `openKitStart`：这一站开过新题面就直接 `startStoryGame`）。
   - `hint` → 不弹提示面板、不弹要付什么的框。按现有提示阶梯（`play-help-panel.js`）看下一条，文字放进 `hints` 最后一个。要付代价的那一条怎么走、断网怎么说，读懂 `_helpUse` 再接，不绕开服务器。没有提示时 `hintOn=false`。
   - `done { kind, first, text, image, said }` → 见第 7 条。
   - `act up` 是「真的画出来了」，`act fallback` 是「起不来」。外壳正在加这两个信号，先这样判：打开后 2.5 秒，`#qShell` 拿不到、或者 `data.on` 不为真、也没收到 `up`，就把这一局记成起不来，`playKit.quiz=''`，旧面板接着同一个 kit 做，已经答过的不丢。
6. 什么时候打开：现在是读到那一站（`_autoInline`）就自动开。网页是：这一站自己的话先读完，题从最后一句里长出来（`run.js:46-53`）。照网页：自动开的，等 `min(9000, 1200 + 字数 × 62)` 毫秒，点一下屏幕就不等；玩家自己点卡开的马上开。`data.from` 量屏幕上那几段正文（`createSelectorQuery` 带 `computedStyle`），量不到就不给。
7. 答对以后：
   - 不许自己翻走：`verdictHold.advanceDelay()` 那个定时在新题面开着时不排，等外壳 `done`。
   - `r5-player-runtime.js` 里两处弹 `r5Verdict`：新题面开着时不弹，存成 `_quizTails[站] = { text, images, remember }`。`text` 在 kit 自己没有 `feedback` 时填给 kit，答错的那句也是。
   - 收到 `done`：把 `image` 当成这一站完成卡的图（`flow-walk.js` 的 `doneStopCard` 认 `mine.img`，照 `story-continuous.js` 的 `mineMap` 存法），然后按这个先后接在完成卡后面：回复那段 → 作者配的图（最多 3 张）→ 「会记住这件事」。`text` 和回复一样时只出一次。`openChapterFull` 里 `pushVoices(b.nodeId)` 就是现成的挂钩位置，图片段的样子照 `kind: 'image'`。
   - 能往下走（`readyForBase`）就 `continueStoryGame()`；没过又不能往下走，退回旧面板，让现有的终局和「重试」接着办。
8. 试玩（发布者编辑页里的试玩）也走新题面：作答仍经 `onPlayKitAction` 的预览分支。

## 能写
`pages/play/utils/play-quiz.js`、`tests/playrun/m7-q/`；`pages/play/index.js`、`index.wxml`、`index.json`、`utils/r5-player-runtime.js`、`utils/play-stage-pops.js`、`utils/dice-run.js`、`pages/playrun/story/host.js` 只改上面点到的地方。`q-shell` 和各题组件不改，缺什么写进 PR。

## 测试（用 `tests/playrun/story-page/kit.js` 的真页面，必要时给它加现有玩法接口的假回应）
七种题 × 掷骰和不掷骰，每种都：打开、答错一次、答对、继续、回到故事、下一站能走。再加：分包下不来退回旧面板并且能做完；外壳没画出来退回；中途返回再开；断网交题再交；提示；作者的图和「会记住」的先后；拍照等别的玩法一处不变；没有这七种题的主题不取分包。

## 13:05 补充
- 外壳的两个信号到了（已在 `dice/story-real`）：`act up` = 题真的出来了；`act fallback` = 2.5 秒没出来，`show=false` 换回旧面板，这一站别再换过来。外壳自己都没挂上时没有信号，所以页面从 `show=true` 起也数 2.5 秒。八种题都登记了。
- 选字题没有题目：线上多数选字的 `prompt` 是空的。`kit.prompt`、`title`、`question` 都没有时，由页面用这一站的题干（站点的 `question_name`，就是旧面板上显示的那一句）填进 `kit.prompt` 再给外壳。
- 剧情选择走到「只有一个选项」的那一段会卡死，questions 组在修 `kindOf`；你加一条页面测试：走到只有一个选项的段，再走到结尾，下一站能走。
- 普通主题的逐项判（合同第 9 节）这一轮不接，仍整份交；留到服务器那边合进来。
