# pack-9c：五支收成一支，接到第 9 包上
从 `origin/dice/base-9` 最新头切 `dice/pack-9c`，只往这一支推。只做合并，不加功能、不顺手整理、不重画。只读这份、`规矩.md`、下面五支各自的 PR 和 `docs/dice-audit/<名>/说明.md`。
**每并完一支，跑它自己的测试，绿了就提交推一次，提交说明写「并了哪支、留了什么、退了什么」。** 别人会从中间任何一次提交接走，所以每次推上去的都要能用。开工和收工前各取一次 base-9，有新的就并进来。

## 顺序和取舍
1. `dice/q-long`（a4377b3e，里面已带 pack-8、q-edge）：全要。
2. `dice/q-hold`（ab7f3b7c）：全要。
3. `dice/story-scroll`（0e1bb5f1）：要的是「图随手揭开、停手 0.6 秒内合完」、底下收短、「已完成」那行字的对比。**底图那部分全退**：故事页、题目页四套都是一整张平底，以 base-9 的为准；`story/backdrop.js`、`scene-pic/scene.js` 里凡是给底图压暗、换底图的都不要，平底上不需要压。`story-*.webp` 不许回来。
4. `dice/story-paper`（a5ab5427）：**只要毛笔字逐字出来那一段**（只动透明度的那套，连它的测试）。换纸图、折痕、旧边、金粒、`upload/story-paper` 那 10 张图、跟着字滚的纸，全退；底是 base-9 的平纸。出字要在平纸上重新核一遍对比，正文 7:1 以上。它报的「纸本收骰时 run-ground 场景里没有 far()」查一下：base-9 上还有就修，没有就写一句。
5. `dice/story-gate`（68e9d763）：全要。`pages/playrun` 分包编译后不许超过 1.95 MB（base-9 已经把护照挪走，有余地）；要新放的东西放 playrun。

## 冲突听谁的
- `pages/play/index.wxml`、`dice-run.js`、`dice-next.js`、罗盘卡、`#nextSeat`、`dice.gate`、`dice.going`、背包、宠物、护照：听 base-9。
- 题（`q-*`）、`play-quiz.js`、`story/quiz.js`、`story/reading.js` 里交答案和回故事：听五支里的，两边都有真改动就两边都留。
- 红印（`seals.js`、`dice.seals`、标题旁那枚小印）业主删过了，谁带回来都退。
- 拿不准的不要猜：PR 里两种各写一句，选能让两边测试都绿的那种。

## 不要碰
故事正文停在最底下时突然变矮会让真机卡死，这件事另有人在修，会动 `pages/play/index.wxml` 的滚动区、`play-quiz.js` 的 `_quizSeat`、`_quizBack`、`story/quiz.js` 的看门狗、`q-shell/index.js` 的进场兜底。这几处照 base-9 和五支合出来就行，不要自己改写。

## 查
分几份同时跑：`tests/playrun` 整个目录、碰到的 `tests/unit`、`ci/xcx-check.sh`。红的和 base-9 同一头比，只修合并带来的；不放宽测试、不登记白名单、不调高登记数。
四套外观各拍一条：故事开头、揭图三格、纸本出字三格、开题、答对、回故事、下一站（390×844；320×568 只拍开题和下一站）。放 `docs/dice-audit/pack-9c/`，自己逐张放大看：底上不许有撕边、裂线、层叠；字不许压图；屏上不许空。
做完最后一个提交写 STATUS: DONE，开草稿 PR 对 feat/dice-run。不派整套 20 片。十行以内报：每支留了什么退了什么、测试和 base-9 比、playrun 多大、没做的。公开仓库不放真站点、答案、线路文字；不碰线上。
