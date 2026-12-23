# r4-a 骰子一打开就能掷：521 毫秒降到看不出

分支 `dice/r4-a`，从 `origin/dice/dice-integ` 拉，草稿 PR 目标 `dice/dice-integ`。
只写 `components/run-die/engine/{glyph,digits}.js`、`components/run-die/engine/` 里新建的文件、新建 `components/run-duel/prepare.js` 和 `components/run-duel/test/prepare.test.js`、`docs/delivery/dice-run/status/r4-a.md`。别的文件有人在改（`body.js`、`shader.js`、`run-win` 是 r3-c，`run-duel` 其余是 r3-d）：需要在那边加一两行调用的，把补丁原文写进状态文件，由组长合的时候加。

## 事实
真机（红米 Note 13 Pro+，安卓 14，Skyline）上骰子滚起来 61 帧，但**刚打开那一下要 521 毫秒**，玩家会感到卡一下。

## 要做
1. 先量：创建场景到画出第一帧，各步各花多少（数字图、距离变换、编译着色器、贴图上传、落点模拟预热）。用一段能重复跑的脚本，写清是在什么机器上量的；真机大约慢几倍要写明是估计。
2. 能不依赖画布先算的（数字图等），改成可以提前算、分成小段算（每段不超过 8 毫秒），按主题和配色存一份，再打开直接用；离开掷骰以后能放掉。
3. 着色器：等待那一屏用不到的（输赢那些）晚一点再编，不堵第一帧；但一定要在骰子落定以前编好，不能把卡顿挪到落定那一刻。
4. `prepare.js` 导出 `prepare({look, pal, luck, canvas2d, clock}) → {ready, free()}`，**玩家还在读题时**由外层调用；没调用也照样能打开，只是慢一点。中途换主题、调用两次、没用上就离开，都要能收干净。
5. 画面一个像素都不许变：用现有截图脚本，同一状态改前改后比，差别要是 0。落点 1000 次的测试照过。
