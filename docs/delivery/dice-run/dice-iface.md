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
多久算「太久」由 run-duel 定：35 秒。

## 5. 输赢（m3-d，`run-win/engine/win.js`）
```js
playWin({scene, die, rival, pet, clock, look, pal, kind:'first'|'mid'|'end', ok, n, total, need, crit, lucky, again}) → {promise, skip(), free()}
```
它只演，不判断：`ok`、`crit`、`lucky` 都是外面给的（来自服务器）。

## 6. 宠物（接口归 pet 组：`origin/dice/pet-integ` 的 `components/run-pet/API.md`，以它为准）
- 掷骰画面里放一个 `<run-ground id="pet" mode="duel">`：地面和宠物画在同一块二维画布里，**垫在下面**；骰子那块透明的 WebGL 画布盖在上面。正好两块，不许有第三块。
- 用到的方法：`act(name, ms)`、`pose(name, frame, {flip})`、`to({x, near}, {run})`、`at()`、`box()`、`say(text, {ms, tap})`、`hush()`、`hop(n)`、`squash(v)`、`lean(v)`、`enter`、`leave`。`x` 是 -1～1，`near` 是 0 地平线～1 最近。
- 本组内部仍用第 2 节的世界坐标。换算只写在 `run-duel/engine/pet-port.js` 一处：世界坐标 → 屏幕 → `{x, near}`。它给 `playWin` 和 run-open 的 `pet` 就是上面这些方法，另加 `place({x, d})`（世界坐标）。
- 地面光画在宠物上面的那块画布里，所以光要避开 `pet.box()`，不能把宠物糊住。
- 掷出 20 的二十道光由 run-win 画；run-feel 的 `nova` 不在掷骰画面里用，免得多一块画布。
- 替身：一个同样大小的色块加动作名，别拿真图，也别画新形象。
- **宠物有五个**：peng、douya、gudu、mashu、mian。所有组件收 `pet` 属性（默认 `peng`）和 `petName`，图、名字、台词都不许写死「阿蓬」；台词里用 `{pet}` 代名字。一局开始时定下是谁。动作表、格子大小、脚底位置五个都一样。

## 7. 组件属性和事件
- 属性：`show look pal run reduced data pet petName`，另外 run-duel、run-win 收 `result`（服务器刚回来的回执，只读）。
- 事件：`done`、`act {type, payload}`、`feel {name}`。**组件自己不发请求、不随机点数、不算输赢。** 只有 `demo.js` 可以造点数。
- `act.type`：`roll {kind, rid}`、`reroll {kind, rid}`、`accept {kind}`（认输）、`points {hp, sta, luck, rid}`、`recover {k, rid}`。`rid` 在手一松时生成一次，断网重发还是同一个；同一个 `rid` 的回执来两次，第二次不再演。
- `run` 和 `result` 的字段名以 `contract/dice-run/` 为准（后端组正在写）。先在自己目录的 `engine/fields.js` 里把服务器字段翻成自己用的名字，只在这一处翻，合同定了只改这一处。
- run-open、run-points 不拿画布：它们是盖在 run-duel 上面的普通视图，收 `geo = {die:{x,y,r}, rival:{x,y,r}, pet:{x,t,b,w,h}}`，要骰子或阿蓬做事就发 `cue {who:'die'|'rival'|'pet', do, args}`，由 run-duel 执行。run-duel 对外给两个方法：`geo()`、`cue(who, do, args)`。

## 8. 震动名（m6-c 管轻重，其他人只管发名字）
`grab shake bounce slam crit luck tick leap win lose loss gain last right burn hit kick heal press drag big close stomp clue crack wall`
要加名字就写进汇报，由 m6-c 补。

## 9. 减弱动态
`reduced` 为真：不滚、不闪、不抖、不推镜头，直接到结果画面，步骤一步不少，`feel` 照发。

## 10. 时间
从落定（`settle`）到能点下一步 ≤ 4000 毫秒，任何一种结局都一样，用假时钟量。原型里开局险胜 4400、掷出 20 是 4200，要压下来，压的是等待和收尾，不砍动作。

## 11. 业主 12-23 追加（`RULES.md` 第 8 节，优先于前面任何一条）
1. **网页里有的全部要做**，一样不少。做不到的写进汇报：是什么、为什么、换成了什么。
2. **玩家随时知道现在该做什么。** 每个画面只有一件当前要做的事：能动的东西自己先动一下示范，下一步的按钮最显眼；等结果、过了、没过各有清楚的样子，进度看得见。五秒没动再示范一次。靠画面和动作，不加说明性小字。落到本组：
   - 该扔骰子时：骰子自己抬一下、往前送一下，箭头跟着（原型的 `arrow` 和 `taunts`）；五秒没动再来一次。
   - 等服务器时：骰子还在滚就是样子，回到手里时要看得出「可以再扔」。
   - 问要不要重掷时：重掷和认了一眼分得清，哪几颗幸运会烧掉看得见。
   - 分点数时：分界自己左右滑一下示范，还没分完不能确认，确认按钮分好了才最亮。
   - 归零时：球自己先朝空心撞一下示范，还差几下看得见。
   - 减弱动态时示范改成静止的提示样子，不能没有。
3. **网页对照表**：PR 正文附一张表，把你负责的原型文件里每一个元素逐条列出（图、字、按钮、动效、震动、状态、台词、手势、读屏），写原型出处 `文件:行`、小程序文件、做到没有、差在哪。声音单列，写「先不做」。
4. 正文里的小骰子（路上、结尾的入口和掷完留下的点数）归 story 组的 `story-die`，点了给 `{type:'open-roll', payload:{kind, from:{x, y, w}}}`；大骰子从 `from` 飞进来、掷完再飞回去，仍归 run-duel。

## 12. 后端合同已定（`origin/dice/m2-contract` 的 `contract/dice-run/`，v1）：和前面、和任务书不一样的地方以这里为准
先 `git fetch origin dice/m2-contract`，读 `README.md`，`demo.js` 的假数据用 `samples.json`，规则参考 `rules.js`，考题 `dice-run-cases.json`。

1. **没有 `rid`。** 服务器自己认得每一掷，重复发回同一份。组件不再生成 `rid`；任务书里「同一个 `rid`」都改成「同一步只在等一次回执」。
2. 每次成功都回**整份一局状态**，`run` 和 `result` 都是它。一颗骰子在 `run.start / run.mid / run.end`，字段 `n need total ok crit lucky luck bonus canReroll rerolled final first extra base`。
3. `act` 只有这些，名字和接口一样，由页面去发：
   `start {}`、`roll {at:'mid'|'end'}`、`reroll {at}`、`accept {at}`、`points {hp, sta, luck}`、`heal {what:'hp'|'sta'|'all', seq}`、`refresh {}`（断网、超时、`DR_CONFLICT` 以后让页面重读 `state`）。没有 `report`，合计对不上就以 `total` 为准。
4. 认回执：看这颗骰子有没有、`rerolled` 有没有从假变真、`stateVersion` 是不是更大。已经演过的不再演；`stateVersion` 更小的是迟到的，丢掉。
5. 超时或断网：骰子回手里，发 `refresh`。回来的状态里已经有这颗骰子，就让玩家再扔一次时直接演那个结果；没有才真的再发。
6. **分点**：生命 1～5，体力 1～10，幸运 0～5，加起来等于 `start.base`。默认分法用 `run.suggest`，自己不算。
7. 输赢顺序：`n==20` 赢，`total=20`，不算加成；`lucky` 赢，`total=n`，不算加成；其余才看加成。加成种类是 `hp deed clue side`（原型里的 `pic` 就是 `deed`）。
8. 重掷：`canReroll` 为真才问；重掷后 `final` 为真，不再问，也不用 `accept`。
9. 归零：`run.zero` 列出哪几样，两样都归零时一颗球补齐，`what:'all'`。撞回几颗、每颗几下看 `run.healTo`，`seq` 传 `run.heals[what]`，`all` 传两者之和。
10. 台词 `run.say.*` 已经换好宠物名字，组件不用自己换；只有组件自带的短句要用 `petName`。
11. `enabled` 为假：什么都不出现。

## 13. 底座已到，和总负责定下的补充（第二轮起照做）
- 底座在 `origin/feat/dice-run`，先读 `docs/delivery/dice-run/base-iface.md`。把 `stub/` 换成 `core/clock.js`、`core/canvas.js`、`core/base-behavior.js`、`core/pet.js`、`skins/index.js`。截图用 `chengyinhub-xcx/scripts/dice-shot/`。`core/rid.js` 本组不用（见第 12 节第 1 条）。
- **体积：本组所有组件代码加起来 ≤ 180 KB**，`demo.js`、`test/`、`stub/`、截图不进包。参考：run-die 70、run-win 45、run-duel 25、run-ball 15、run-feel 15、run-open 加 run-points 10。超了写进汇报。
- 每个组件目录放一份 `HOOK.md`：总控 `run-stage`（base 组写）怎么接它，属性、事件、方法、先后顺序，一页以内。
- 假服务器：`origin/dice/m2-contract` 的 `contract/dice-run/mock-server.js`，`require` 进来用 `call(user, method, path, params)`，能模拟断网、做了没回、同时改。较量、分点、恢复球都用它跑一遍完整的局。
- 归零的球从段尾那个字的位置或骰子的位置掉下来，位置由外面传 `from:{x, y}`，不依赖那里有句号。
- 归零只做恢复球，不做旧的「原地休息」。
- 没掷路上那一掷就掷不了结尾：看 `run.canRoll`，本组不自己判断。
- 结尾掷完，4 秒内要看明白输赢。

## 14. 第二轮（优先于前面任何一条）
**从 `origin/dice/dice-integ` 拉分支**，不是 `feat/dice-run`：第一轮七个组件、底座、合同都已经合在里面。PR 目标也是 `dice/dice-integ`。

1. **换掉替身。** `stub/` 不进小程序包，谁的 `index.js`、`engine/`、`index.json` 还引用它，一打包就加载失败。颜色用 `skins/index.js`，画布用 `core/canvas.js`，时钟用 `core/clock.js`，公共属性用 `core/base-behavior.js`，宠物图和名字用 `skins/assets-manifest.js`、`core/pet.js`。换完删掉 `stub/`；测试要用的替身放 `test/`。
2. **示范用 `core/nudge.js`**：进来一次，五秒没动再一次，手一碰就回原位，减弱动态给不动的样子。自己写的那套计时删掉，不要两套。
3. **合同最新**（`contract/dice-run/README.md`，83 条考题），新加的字段：
   - `canRoll`：能不能掷一律看它，不自己数站数。有分支时骰子那站可能被绕过，这一局 `mid`、`side` 一直是 null，`canRoll` 直接到 `end`，画面不要等它。
   - `road:{now, over, nodeId, chapterId}`、`place.afterKey`、`place.afterChapter`、`answers`、`judge`、`log`、`tally`：给总控和故事页用，本组组件不处理，也不能因为多了字段就出错。
   - 走到终点站不扣体力，那里不会出恢复球。
   - 重掷用第一次的加成，不重算。
4. **震动名又加六个**（`core/haptic.js`）：`big` 大胜、`close` 险胜、`stomp` 结尾掷骰前跺一脚、`clue` 线索递过来、收起来、掉下来、`crack` 心裂开、`wall` 球撞墙。对应的地方改用新名字；球撞墙每 60 毫秒最多一次。
5. **配色**：`pal` 传什么就用什么，组件里不换算。和原型截图比纸本时，原型用的是 `yellow`（旧纸）；`default` 是乌金笺，深底金字，两种都对过，没有错。
6. **宠物是五个里的一个**：台词用 `{pet}`，过 `petLine(text, pet)`；图用 `petArt`、`petStill`。代码里搜不到「阿蓬」和写死的 `peng`（默认值除外）。
7. **截图只能停稳以后拍**：淡入时会偏暗，被当成颜色错。
8. **`HOOK.md`**：一页以内，总控怎么接：属性、事件、方法、先后顺序。已有的更新。
9. **网页对照表**：`docs/delivery/dice-run/compare/<组件>.md`，把原型那几个文件里的每一样逐条列出：图、字、按钮、动效、震动、状态、台词、手势、读屏。写原型 `文件:行`、小程序文件、做到没有、差在哪。声音单列「先不做」。**没做到的现在就补上**，补不了的写原因。
10. **用假服务器走完整局**：`contract/dice-run/mock-server.js`。至少四局：全过；开局没过、路上没过、重掷后过；两样都归零再撞回来；网断、服务器做了没回、同一步点两次。另跑一局 `topicId=5`（骰子那站被绕过）。
11. **落定到能点下一步 ≤ 4000 毫秒**，开局险胜和掷出 20 也算，用假时钟量，写进对照表。
12. 体积不许靠删功能、降画面来压。用不到的代码、重复的小工具可以删，写清删了什么。
