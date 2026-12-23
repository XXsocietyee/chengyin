# 外壳第三轮 · 画面（shell-a）
先读 `00-共同.md`。从最新 `dice/questions-integ` 切 `dice/shell-a`。
只动：`q-shell/` 的 `entry.js`、`index.wxss`、`layout.js`、`cue.js`、`index.js`、`index.wxml` 里和画面有关的行，`q-kit/entry.js`，`q-dot/engine/model.js` 的 `FROM`，`tests/playrun/m5-0/`。
**不动** `machine.js`、`contract.js`、反馈那一行的重来/限时逻辑：另一个代理 `shell-b` 在写。
以跑起来的网页为准（`../proto/proto/run/site`）。下面是逐帧对照后归外壳的差别：
**进场**（`entry.js`、`q-kit/entry.js`）
1. `q-kit/entry.js:306` 的 `t = now * 1.25` 改回 `t = now`；`q-dot/engine/model.js` 的 `FROM = 0.816` 同时改 1.02。
2. 句号题进场用 1.7 秒（现在 `END = 1.2`，字没掉完就收了），并传 `holes: require('../q-dot/engine/model.js').holes(选项数, w, h)`，字掉进各自的圆。
3. 外壳装题比网页晚约 50 毫秒，能短就短；题面和「提示」进场结束后等 0.2 秒、用 0.3 秒淡入；句号题的「提示」2.05 秒才出。

**题面和按钮**
4. 题面那一栏的宽和换行照网页（选图：网页断在「是哪／一件？」，这里断成「是哪一／件？」）；字重、「提示」亮度照网页。
5. 纸本返回按钮底 `rgba(255,252,244,.7)`；城市是青色切角方块。
6. 竹简、句号揭晓「对」的那一刻就收掉「提示」，不等读回复。
7. 「继续」外面那圈细边是网页的键盘焦点框，手点不出现，**不用做**。

**收场**
8. 答对后题面先收、图再移：网页第三格图已到位，这里晚一拍；移上去等的 32 毫秒、飞回等的 48 毫秒去掉或压到一帧。收成后的图往上 10 px。
9. 宠物：一答对就从边上走进来（0.62 秒走完），站着等到各题 `wait.ok` 才说话、跳；一次答对按 `pet.js` 的 `hop.frames` 播，不和默认的跳叠在一起。`run-pet` 那边的入口已请宠物组加，名字以它的 API 为准，没到之前先把时间改对。
10. 答错的宠物贴屏幕底，话在它左边（选图现在高了一截）。
11. 选字答错的宠物按 `q-spell/pet.js` 的 `slide`、`bubble` 从右边滑进来，数从 `cue.bad` 原样传给 `run-pet`。
12. 回复最后一行只剩一个字时，排字往前让一个字（网页是 `text-wrap: pretty`，小程序没有）。
13. 纸本里宠物气泡字是黑体 600，不是文楷。气泡归宠物组，你只确认外壳没把字体传下去。

14. 选图答对：题面从 0.5 秒起用 0.4 秒淡掉（现在到读回复才淡），图推近到上沿 112（`m5-4/wire.test.js` 里「不高于 area.top-26」那条跟着改）；答错那句话判错后 0.85 秒出，不等 `settle`。选图一次答对的宠物转圈数在 `q-image/pet.js` 的 `spin`，说明见 PR 643。
15. 连线整张底边是屏高减 32（现在高 2 px）；出那句话时整张往下让约 5 px。

`walk.js` 网页那边 `clock.install` 后加 `pauseAt`；第 108 行、`m5-1/shot.js:13`、`m5-10/side.js:160` 写文件时取 `buildPage().html`。
别重做：`act up/fallback`、`core/fonts.js` 装好后重开、`judge.text`、`slots[].stub`、`peek` 已经在集成分支里。
交：八种题 × 本主题的并排图（左网页右小程序，六个时刻，垫 `back.js`），每张亲眼看过，还差的逐条写。
