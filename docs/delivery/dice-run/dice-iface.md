# 掷骰组（M3、M6）共用接口

先读 `proto/dice-run` 分支的 `RULES.md`，再读这一份。两边冲突时以 `RULES.md` 为准，并写进汇报。
路径都相对 `chengyinhub-xcx/pages/playrun/`。

## 0. 一个事实
原型的 `die.js`、`win.js` 不是二维画布，是 three.js 里的 WebGL 着色器（`ShaderMaterial`）。three.js（603 KB）不许带进小程序。
做法：**用原生 WebGL1 直接画**（`<canvas type="webgl">`），着色器原文照搬，外面那层几十行的矩阵、网格、程序对象自己写。
`feel.js`、`ball.js` 原来就是二维画布，照旧用 `type="2d"`。
阿蓬和地面归 pet 组，本组不画，只放替身。

## 1. 谁写哪里
| 编号 | 只能写 |
|---|---|
| m3-a 骰子 | `components/run-die/` |
| m3-b 较量 | `components/run-duel/` |
| m3-c 开局与分点 | `components/run-open/`、`components/run-points/` |
| m3-d 输赢 | `components/run-win/` |
| m6-a 恢复球 | `components/run-ball/` |
| m6-b 反馈 | `components/run-feel/` |
| m6-c 震动 | `core/haptic.js` 和它的测试 |
| dice-check 验收 | `chengyinhub-xcx/scripts/dice-check/`（仓库根起算） |

每个组件目录：`index.js/json/wxml/wxss`、`engine/*.js`（纯逻辑和绘制，不碰 `wx`、不碰页面，node 里能 `require`）、`demo.js`、`test/*.test.js`（`node --test` 能跑）。
别人的东西还没有时，在自己目录的 `stub/` 放最小替身，形状照这份文件，不去别人目录里建文件。
底座（base 组的 `core/`、`skins/`）没到之前同理。颜色只写在 `stub/skin.js` 一处，合并时换掉。

## 2. 坐标和镜头（照原型 `play3d.js`）
- 设计稿 390 × 844，单位像素。世界坐标：x 向右，y 向上，z 朝自己，越远越负；眼睛高 9.6；焦距 `f = 603 × H / 844`。
- `view`：`{W, H, f, hz, dz, dx, proj(x,y,z) → {x,y}, dist(屏幕y) → 离镜头多远, ground(d,x) → [x,0,z]}`。`dz`、`dx` 是镜头往前压、往旁边挪。
- 画布实际像素任何一边都不超过 1365；清晰度倍数由外面传 `dpr`。

## 3. 场景（m3-a 写在 `run-die/engine/scene.js`）
```js
createScene({canvas, W, H, dpr, look, pal, reduced, clock}) → {
  gl, view, look, pal, reduced,
  add(layer), remove(layer),          // layer = {z, step(dt, t), draw(gl, view), free()}，z 小的先画
  program(vs, fs), mesh(...),         // 小工具
  start(), stop(), free(), tick(ms)   // 测试时不 start，自己一格一格 tick
}
```
`clock` = `{now(), raf(fn), caf(id)}`，由外面传，小程序里用画布自己的 `requestAnimationFrame`。动画一律走 `clock`，不直接用 `Date.now` 和 `setTimeout`，这样检查能快进。
一屏只有一块掷骰画布。骰子、光路、输赢都是它上面的 layer。

## 4. 骰子（m3-a，`run-die/engine/die.js`）
```js
makeDie(scene, {luck, hidden}) → {
  pos, home, at() → {x, y, r},                         // 屏幕上在哪、多大
  show(), grab(), spin(dx, dy), carry({x, y}, dt),
  throw(v, {tense}),                                    // 松手就滚，这时还不知道点数
  land(n) → Promise<{n, face}>,                         // 服务器的点数到了，朝它减速落定；face 是最后真正朝人的那一面，必须等于 n
  abort() → Promise,                                    // 太久没回来：停回手里，能再扔
  on(fn),                                               // fn(kind, data)：bounce {i, v, wall} / slow {near:[…]} / settle {n}
  skip(), luck(n, {ms, burn}), turn(n, {ms}), face(文字|null, {ms}),
  glow(true|false|null|'crit'|'luck'), heat(0~1), reset(), free()
}
restDie(scene, {n, x, d, scale}) → { n, at(), glow(), heat(), hop(v), roll(n), free() }   // 阿蓬那颗
```
落定靠「换一套等价编号」，不许最后硬扭一下。`land` 之前可以无限滚下去，画面不能看出在重复。
多久算「太久」由 run-duel 定：8 秒。

## 5. 输赢（m3-d，`run-win/engine/win.js`）
```js
playWin({scene, die, rival, pet, clock, look, pal, kind:'first'|'mid'|'end', ok, n, total, need, crit, lucky, again}) → {promise, skip(), free()}
```
它只演，不判断：`ok`、`crit`、`lucky` 都是外面给的（来自服务器）。

## 6. 阿蓬（接口归 pet 组，先按这个样子写替身）
```js
pet.act(name, {ms})      // idle walk walkf walkr walks walkb walkq sniff cheer sad sleep talk poke
pet.place({x, d}, {v})   // 世界坐标，v 是快慢
pet.pose({squash, lean, hop})
pet.say(文字, ms)         // ms = 0 一直留着；空文字收起
pet.box() → {x, t, b, w, h}   // 屏幕上的框，画骰子和气泡要躲开它的脸
```
替身：一个同样大小的橙色色块加动作名，别拿真图，也别画新形象。

## 7. 组件属性和事件
- 属性：`show look pal run reduced data`，另外 run-duel、run-win 收 `result`（服务器刚回来的回执，只读）。
- 事件：`done`、`act {type, payload}`、`feel {name}`。**组件自己不发请求、不随机点数、不算输赢。** 只有 `demo.js` 可以造点数。
- `act.type`：`roll {kind, rid}`、`reroll {kind, rid}`、`accept {kind}`（认输）、`points {hp, sta, luck, rid}`、`recover {k, rid}`。`rid` 在手一松时生成一次，断网重发还是同一个；同一个 `rid` 的回执来两次，第二次不再演。
- `run` 和 `result` 的字段名以 `contract/dice-run/` 为准（后端组正在写）。先在自己目录的 `engine/fields.js` 里把服务器字段翻成自己用的名字，只在这一处翻，合同定了只改这一处。
- run-open、run-points 不拿画布：它们是盖在 run-duel 上面的普通视图，收 `geo = {die:{x,y,r}, rival:{x,y,r}, pet:{x,t,b,w,h}}`，要骰子或阿蓬做事就发 `cue {who:'die'|'rival'|'pet', do, args}`，由 run-duel 执行。run-duel 对外给两个方法：`geo()`、`cue(who, do, args)`。

## 8. 震动名（m6-c 管轻重，其他人只管发名字）
`grab shake bounce slam crit luck tick leap win lose loss gain last right burn hit kick heal press drag`
要加名字就写进汇报，由 m6-c 补。

## 9. 减弱动态
`reduced` 为真：不滚、不闪、不抖、不推镜头，直接到结果画面，步骤一步不少，`feel` 照发。

## 10. 时间
从落定（`settle`）到能点下一步 ≤ 4000 毫秒，任何一种结局都一样，用假时钟量。原型里开局险胜 4400、掷出 20 是 4200，要压下来，压的是等待和收尾，不砍动作。
