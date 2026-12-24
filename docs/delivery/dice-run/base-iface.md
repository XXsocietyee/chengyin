# 掷骰底座：各组怎么用

先读 `proto/dice-run` 分支的 `RULES.md`（第 8 节最新，优先）。本组改接口会先通知各组长。

## 目录
`chengyinhub-xcx/pages/playrun/`：独立目录的分包，已在 `app.json` 登记，不预下载。进到开了掷骰的主题时，故事页用 `require.async('../playrun/entry.js')` 按需取；没开掷骰的不取。（官方文档：小程序运行时取分包用这个，`wx.loadSubpackage` 只有小游戏有。）
| 路径 | 是什么 | 谁写 |
|---|---|---|
| `core/clock.js` | `canvasClock(canvas)` 真机用，`fakeClock()` 检查用：`now raf caf wait free`，假的多一个 `adv(ms)` | base |
| `core/canvas.js` | `pickCanvas fitScale sizeCanvas freeCanvas`，单边 ≤ 1365 | base |
| `core/look.js` | 四个主题、五个配色、`choiceStyle(look)` 选择题用哪种样子 | base |
| `core/pet.js` | 五个宠物；台词里的名字写 `{pet}`，显示前过 `petLine(text, pet)` | base |
| `core/run-api.js` | 掷骰的全部请求，照 `contract/dice-run/`。连点只发一次；回应丢了会重读一局；8 秒没回来给 `why:'slow'`（给了 `hold` 时，掷、再掷、认了等 `hold` 那么久，断网也先不交还，隔 2、4、8 秒重读，没掷成才原样补发）；晚到的旧状态不盖新的。**只有总控用，组件不用** | base |
| `core/nudge.js` | 「现在该做什么」：进来示范一次，五秒没动再示范，手一碰回原位，减弱动态给不动的样子 | base |
| `core/touch.js` | 点和拖，坐标换成组件里的，打断能收场 | base |
| `core/assets.js` | 取图：同一张一次、最多留两张、失败给 null | base |
| `components/run-hint/` | 手势示范的画面、按钮主次的样式 | base（m1-n） |
| `core/base-behavior.js` | 统一属性 `show look pal pet run reduced data`；方法 `fireDone fireAct fireFeel` | base |
| `core/haptic.js` | 震动表 | dice（m6-c） |
| `skins/index.js` | `skin(look, pal)` 给画布用；`skinVars(look, pal)` 给 wxss 用，写在根节点 `style` 上，再用 `var(--pr-ink)` | base |
| `components/run-stage/` | 总控：按服务器状态决定现在演哪个组件，收 `act` 去问服务器 | base（m0-c） |
| `components/<别的>/` | 各组自己的 | 各组 |

减弱动态沿用 `utils/motion-preference.js` 的 `readReducedMotion()`，由总控读一次，用 `reduced` 属性传下去。
合同不用传请求号：每一掷一局只有一次，服务器自己认得重复的。组件的 `act` 里不用再带 `rid`。

### 示范怎么接
```js
const { createNudge } = require('../../core/nudge.js');
this.nudge = createNudge({ clock, reduced, play: (p) => this.draw(p), still: (on) => this.setData({ ghost: on }) });
this.nudge.start();   // 这一步开始
this.nudge.touch();   // 手碰到了（按下就调）
this.nudge.done();    // 这一步做完
```
`play(0)` 必须是东西在原位的样子。示范只改画面，不许发 `act`。每一步开一个新的。页面隐藏调 `pause()`，回来调 `resume()`，卸载调 `free()`。

## 配色的名字
`paper` 的 `default` 是「乌金笺」：深底金字。原型截图第二格看着是米白，因为样例故事写了 `pals: {paper: 'yellow'}`，点「纸本」自动选了「旧纸」。照截图对的时候，纸本要用 `yellow`；要看 `default`，在网页右边点「乌金笺」。
`pal` 用主题里发布者选的那一个，没选才是 `default`。组件里不做换算。

## 宠物图
`skins/assets-manifest.js`：`petArt(pet, action, 'stage'|'small')`、`petStill(pet)`。别处不写图片地址。

## 每个组件目录
`index.{js,json,wxml,wxss}`、`engine/*.js`（不碰 `wx`，node 能 require）、`demo.js`（给截图工具用）、`test/*.test.js`、`HOOK.md`（要总控或故事页怎么接，写清属性从哪来、事件接到哪）。
`demo.js`、`test/`、`stub/`、`*.md` 不进小程序包，由 base 在 `project.config.json` 里排除，各组不用管。

## 截图
`chengyinhub-xcx/scripts/dice-shot/README.md`。用假时钟，每次结果一样。

## 体积
- `playrun` 目标 680 KB，单个包上限 2 MB。**不许为了体积删功能、降画面**；超了告诉 base，由 base 想办法。
- 图片、字体走 OSS，three.js 不带。参考分配：dice 180、questions 200、story 80、pet 110、base 60 KB。

## 公用文件
`app.json`、`app.js`、`project.config.json`、`pages/play/index.*`、各种登记文件只有 base 改。要改的写进自己的 `HOOK.md`。
