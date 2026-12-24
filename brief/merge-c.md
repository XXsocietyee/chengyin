# merge-c：题和故事页的几支并成一支
先读 规矩.md。【05:33 改】dice/merge-a 已经合进 feat/dice-run（5f3403be）：从 origin/feat/dice-run 最新头切 dice/merge-c；已经从 bbd577d7 切了的，把 feat/dice-run 并进来就行，不用重做。只往 dice/merge-c 推。这支只做合并，不加新功能、不顺手整理。
下面几支你可以并进 dice/merge-c（规矩里「不合并」说的是不往 feat 合）。每并一支推一次。

## 先后
1. dice/story-fin（#859）2. dice/story-in（#886）3. dice/story-out（#895）4. dice/story-open（#892）5. dice/city-fill 6. dice/q-last（#870）
都取远端最新头。story-next 整支已在 story-fin 里，不另并。
【05:45 改，总负责定】dice/q-stuck（#899）和 dice/story-back（#897）提到第一批，紧跟第 6 支接：先 dice/q-quick（story-back 的断网那条靠它，它带着 q-still、q-small），再 dice/q-stuck，再 dice/story-back 最新头。它们修的是「走不过去」，最要紧。story-back 写着 PARTIAL 也接，它后面再推的归第二批。
第一批都并完、测试过了就开 PR（草稿也行，基底填 feat/dice-run），这是第一批，有人在等，别等下面的。
然后接第二批（上面已经接过的跳过）：dice/q-face（毛笔字、安卓版面，6eb02fc9 起）、dice/q-quick（里面已有 q-still、q-small、story-out 的一份）、dice/q-stuck、dice/story-back。其中 q-face、q-quick、q-stuck、q-still 组长已经看过收下了，写着 PARTIAL 也直接接。别的接之前看最后一个提交：还写着 PARTIAL 而且二十分钟内有新提交的先跳过，写进 PR，不要等。第二批另开 dice/merge-c2，从 dice/merge-c 的头切，PR 基底填 dice/merge-c。这时可以往 dice/merge-c2 推。

## 已知的冲突
- story-fin：dice-top.wxml 1 段、play/index.wxml 3、index.wxss 1、theme-backpack.wxss 1、dice-run.js 1、play-quiz.js 1、proto-bag/index.wxss 1、story-side/index.wxml 1、m7-q/shoot.js 1。样式那几段是减包把同值规则并成了一条：留 feat 的写法，再把 story-fin 新加的值补进去。
- story-open：play/index.js 1、play-order.js 1、order.test.js 1。它和 story-out 都改 pages/play/index.wxml 正文滚动区那一行：story-out 加在 style 上，story-open 改 scroll-with-animation 的条件，两边都留。
- q-last：run-stage/engine/flow.js 1。city-fill：run-try/fake.js 1。

## 定好的，不用再想
- feat 里这三处不许退回去：dice-run.js 的 _diceFail('net') 和 _diceNet；play/index.js 章首入场「掷骰开着就不走」那个条件；play-order.js 的 EARLY 和 AFTER。
- 排序的红边留 q-last 的，不留 #833 的。
- 答完回故事滚到下一站：只留 story-out 的 _quizLead；q-stuck 的 _quizNext 删掉，_quizPin 里叫它的那一句也删；q-stuck 的 _quizStay、_quizLost、_quizMark 要留。它那边只测 _quizNext 的测试改成测 _quizLead 的结果，不是删掉不测。
- 停住不晃的数值，q-quick 里带的和 dice/q-still 最新头不一样时，听 dice/q-still 的。
- 分类的裂口听 q-stuck；断网时老面板和「还没回来」那条不出，听 story-back。
- q-face 和 q-last 都动了 q-sorting：两边名字的字号、换行听 q-last，字体怎么等听 q-face。q-face 的外壳 layout.js 让位、_bar、_font 听它自己的；合完量一遍 390x844 的七种题，和 origin/dice/q-face 的 位置.md 比。
- q-sorting/pet.js 的 tug.x 改成 [0, 9, 1, 11, 0]：停下来以前不许往回过头。
- src.gen.js 不手解，并完用脚本重新生成。

## 查
每并一支：跑冲突涉及的那几份测试。第一批、第二批并完各跑一遍 tests/playrun 整套（分几份同时跑）、m7-aa/same.test.js、碰到的 tests/unit、ci/xcx-check.sh，红的逐条和 feat/dice-run 的头比，只修这次合并带来的。整包大小那条起点就超，写出数就行，不许调数。
PR 里写：每处冲突留了谁的、为什么；红的名单和起点对比；包多大。不派整套 20 片，也不派 workflow。

## 开 PR 以前再取一次（12-24 05:53 加）
- 每支都重新 fetch，`git merge-base --is-ancestor origin/dice/<支> HEAD` 不成立的再并一次。已知漏的：dice/q-stuck 446c618e（`story/quiz.js` 两处：「继续」点得比回执快时把故事摆成做完的样子；下一站的卡没出来以前不放开）、dice/q-still e16dcb23。
- PR 正文里列每支合进去的是哪个头。
- 交给 base 前和 dice/merge-d（#905，已含 #906）的最新头试并一次：冲突一律照它的写法留。它删了纪念卡 run-card，骰子小图搬到 `playrun/core/die-mini.js` 和 run-trio，`story-ending` 的 deps 改了一行。它已经进了 feat 就直接并 feat。
- 测试要含 `tests/playrun` 整个目录（只跑单测和静态门不算数），红的和 feat 同一头比，只修多出来的。
- dice/q-demo 也进这一批（66 选字示范、65 圆出屏）。
