# 掷骰底座：各组怎么用

先读 `proto/dice-run` 分支的 `RULES.md`（第 8 节最新，优先）。本组改接口会先通知各组长。

## 目录
`chengyinhub-xcx/pages/playrun/`：独立目录的分包，已在 `app.json` 登记，进故事页时预下载。
| 路径 | 是什么 | 谁写 |
|---|---|---|
| `core/clock.js` | `canvasClock(canvas)` 真机用，`fakeClock()` 检查用：`now raf caf wait free`，假的多一个 `adv(ms)` | base |
| `core/canvas.js` | `pickCanvas fitScale sizeCanvas freeCanvas`，单边 ≤ 1365 | base |
| `core/look.js` | 四个主题、五个配色、`choiceStyle(look)` 选择题用哪种样子 | base |
| `core/pet.js` | 五个宠物；台词里的名字写 `{pet}`，显示前过 `petLine(text, pet)` | base |
| `core/rid.js` | `newRid(kind)`：手一松生成一次，断网重发用同一个 | base |
| `core/base-behavior.js` | 统一属性 `show look pal pet run reduced data`；方法 `fireDone fireAct fireFeel` | base |
| `core/haptic.js` | 震动表 | dice（m6-c） |
| `skins/index.js` | `skin(look, pal)` 给画布用；`skinVars(look, pal)` 给 wxss 用，写在根节点 `style` 上，再用 `var(--pr-ink)` | base |
| `components/run-stage/` | 总控：按服务器状态决定现在演哪个组件，收 `act` 去问服务器 | base（m0-c） |
| `components/<别的>/` | 各组自己的 | 各组 |

core 里还会补：`touch.js`（点、拖、连线的手势）、`nudge.js`（五秒没动再示范一次）、`assets.js`（取图、缓存、失败）、`run-api.js`（发请求、重试、同一编号）。没到之前各组在自己目录 `stub/` 里先放替身。

## 每个组件目录
`index.{js,json,wxml,wxss}`、`engine/*.js`（不碰 `wx`，node 能 require）、`demo.js`（给截图工具用）、`test/*.test.js`、`HOOK.md`（要总控或故事页怎么接，写清属性从哪来、事件接到哪）。
`demo.js`、`test/`、`stub/`、`*.md` 不进小程序包，由 base 在 `project.config.json` 里排除，各组不用管。

## 截图
`chengyinhub-xcx/scripts/dice-shot/README.md`。用假时钟，每次结果一样。

## 体积
- 微信限制：同一个分包里的页面，预下载总量不超过 2 MB。故事页已经预下载 `playkit`（约 1352 KB），所以 **`playrun` 全部加起来不超过 680 KB**，比方案写的 1200 KB 更紧。
- 图片、字体、three.js 都不许放进包。各组代码目标：dice 180 KB、questions 200 KB、story 80 KB、pet 60 KB、base 60 KB。超了先告诉 base。

## 公用文件
`app.json`、`app.js`、`project.config.json`、`pages/play/index.*`、各种登记文件只有 base 改。要改的写进自己的 `HOOK.md`。
