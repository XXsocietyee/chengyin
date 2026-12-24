# 老样子一格都不露（对标第 7 条）

小程序在 chengyinhub-xcx/，最新代码是 origin/dice/base-10。开了掷骰的主题（data.dice.on 为真），从票夹点进去到最后回到票夹，玩家不该看见任何一块老面板；四套外观（stardust、paper、survival、cyber）的图标、字、材质要像同一套。

一、查：pages/play/index.wxml 和它引的每个 wxml，凡是会盖住半屏以上、或者在顶栏和底部露出来的块，逐块写：什么条件出来；dice.on 时会不会出来；出来时是不是四套自己的样子。重点看：老站卡（sheet）、老玩法面板、配对做完那一屏、开启定位和按桌面完成的确认、断网条、网络异常提示、加载中、老章节卡和「下一章」、老背包、老雷达和大地图、纪念卡、通关页。连「只闪一格」的也算：setData 分两次写，中间那一格露了什么，要写出来。
二、拍：用仓库现成的 tests/playrun 台子（先看 tests/playrun/story-gate/、tests/playrun/compass/shots.js 怎么拍的），四套各从开局拍到结局，每屏一张，拼成一条长图。拍不到的写拍不到，不许用别的图代替。只用《最后一件失物》这个样例。
三、改：只改你能确定的，dice.on 时不该出来的老块加条件挡掉；没开掷骰的主题一格都不许变。每处配一条会红的测试。index.wxml 总行数不许变（现在 1942 个换行）。不加说明性小字，不加新页面，不放宽门禁、不调登记数。拿不准的不改，写进表。
改了组件以后重跑 node tests/playrun/m5-0/gen.js 和 node scripts/gen-shared-copies.js --write。

交 docs/delivery/dice-run/old-look.md（中文）：先一张「还会露出来的」表（是什么｜什么时候｜改了没有｜文件:行），再全表；长图放 artifacts-old-look/。提交说明末尾加 [skip ci]，推到 dice/old-look，不开 PR，不动别的支。写跑了哪些测试、结果几条过几条红；没跑就写没跑。没有手机图，不许写手机上好了。仓库公开：不写密钥、手机号、服务器地址、真实路线剧情。75 分钟内交，到点先交做完的。
