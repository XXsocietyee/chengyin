分支：dice/m1-f　提交：ca34cb0af4a5cd0a43dce73f55cf19b3c8044477　PR：#599
结论：改完再合（现在没有人引用它，单独合不会弄坏已有画面；但接上 m1-e 的图就是错的，和 dice-integ 合到一起测试会红）
跑过：自己分支上 18 过；和 feat、dice-integ、r3-*、m1-e、m1-c 试合以后 → 17 过、1 红。没跑：真机。

### 1. [重要] 和 m1-e 出的图对不上：骰子小四分之一多，还会跳两遍
- 位置：chengyinhub-xcx/pages/playrun/components/run-die-film/engine/art.js:4（`FILL = .86`）、:17～20（`check`）；film.js:72、:115
- 触发：用 m1-e（#597）的 `manifest.json`
  - 清单没写 `fill`，这里按 0.86 画；图里骰子只占半格的约 0.62（m1-e 的 `make.js:9` 写 `half 1.62`）。画出来只有应有大小的约 72%，换成代码画的那颗时会忽大忽小
  - 图里已经带了跳动（m1-e `page.js:20`），这里 `path.js` 又算一遍，两层叠在一起
  - `check(manifest, 'stardust-default')` 应该回空，实际回 100 条：`face-luckN` 只有 1～N，这里要求 1～20 都有
  - `ground`、`face-wait` 没有用上；满五颗要的 `cap` 那格 m1-e 没给，会退回代码画的
- 应该：两边定一份格式。最少要在清单写 `fill`，说定跳动归谁，`check` 只要求 1～N
- 证据：量样例 `face.webp` 三格，骰子宽是格子的 0.63；`check` 输出「毛病 100，face-luck1 缺 2、缺 3…」
- 把握：大小和 100 条是跑出来的；跳两遍是读代码追到的

### 2. [重要] 接口还是旧的 run-die：示范不动，反过来用会越抬越高
- 位置：engine/film.js:108（`hint()` 不收进度，也没有 `wait`）、engine/play.js:13（`K.hint()` 不传进度）、engine/link.js:13
- 触发：和 dice-integ 合到一起以后
  - 本组件走 WebGL 时，`hint()` 没有进度，新的 run-die 当成「放回原位」：五秒示范一动不动
  - 照 run-duel 的叫法每帧传 `hint(p)` 给放图的：每帧重头来，骰子越抬越高，示范结束还悬着
- 应该：跟上 `hint(p)` 和 `wait(on)`；play.js 改用 core/nudge.js
- 证据：脚本 → WebGL 那颗抬高 0.00；放图那颗最高 4.76，示范结束后还离地 4.76。测试第 9 条红：「少了 wait」
- 把握：跑出来的

### 3. [一般] 画布拿不到时没有退路（记后补）
- 位置：chengyinhub-xcx/pages/playrun/components/run-die-film/index.js:27
- 触发：`pickCanvas` 回空就直接返回，骰子没建，点了没反应，也不发 `done`
- 把握：读代码追到的

### 还没接上的
run-duel/engine/stage.js:19 在没有 WebGL 时固定用平面骰子，不认 `scene.film`。PR 正文自己写明了。
