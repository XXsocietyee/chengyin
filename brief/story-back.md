# story-back：盖章不压字，答对那句留着
第 36、41、42、43 条由 dice/q-stuck 先修，这里不动，先把它并进来。
真机上看到的，业主会先看到。先读 规矩.md 和 story-手机共同.md。从 origin/dice/story-out 的最新头切 dice/story-back，把 origin/dice/story-in、最新 feat/dice-run 并进来。只往 dice/story-back 推。
能动：story/quiz.js、story/host.js、q-shell、story-echo、pages/play/utils/flow-walk.js、pages/play/index.js 和 index.wxml 里答完回故事、章末进下一章那几处，和它们的测试。不动 play-order.js、别的题的 engine。

## 第 37 条：盖章压在正文上
同一刻，圆徽章和「旧车票」三个字压在正文「店主把账本合上」上。章要落在这一站自己那一行，不压任何正文。多半和上一条同一个原因：滚动位置变了，章还照旧位置落。

## 第 25 条：退出再进，答对那句没了
刚答完时故事里有「对，表不见了」，退出再进就没了，只剩已完成。要的：一直留着。_quizSaid 只在内存里；服务器记不记得这句先查，记得就用服务器的，不记得就存在手机里，跟着这一局走，换一局不串。读不到时照现在这样不显示，不报错。

## 证明
每条一条会红的测试。整页连续帧：第 1、4、5 站做完，四套外观，点「继续」前后 4 秒，每 100 毫秒一张拼一条，逐张看过，放 docs/dice-audit/story-back/，不超过 6 MB。跑 tests/playrun 整套、m7-aa/same.test.js、四套 screens-*.test.js、相关 tests/unit、ci/xcx-check.sh。开草稿 PR 到 feat/dice-run，派一次 20 片加静态门，和 feat 头比。真机没验就写没验。
