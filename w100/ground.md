# ground：宠物模式的地面（10 条）

先读 `common.md` 全文。你的支：`dice/w100-ground`，从 `dice/base-11` 的 4186999af 切。

**归你改的文件**（在 chengyinhub-xcx/pages/playrun/ 或写明的路径下）：components/run-ground/**、scene-pic/**、run-pet-mode/ink.js。别的文件要动，写进交付单的「要别人接的」，不自己动。

## L5-301 宠物模式 · 地面 · 地的样子
- 网页：每套主题固定一种地
- 什么时候：宠物模式；网页源码：proto/run/site/play3d.js:6-11、proto/run/site/play3d.js:27、proto/run/site/play3d.js:37-38
- 四套：{"stardust": "没有地，整片深空 #04050b，1500 颗星，整片慢慢转", "paper": "纸：米黄 #e9dcbb→#c9b384，带纤维和折痕（横 46 竖 34 一折）", "survival": "雪：#f1f6fa→#b4c6d7，有起伏明暗、零星闪点", "cyber": "石板：#262c37→#0b0e14，错缝砖 4.5×3，缝发暗、边有一点亮"}
- 小程序上一遍看到的：pages/playrun/components/scene-pic/scene.js:12 小程序宠物模式站在真材质场景图上（index.wxml:3 scene=true；scene-pic/scene.js 四套五色都有图），老的四种地走不到；任务书第 4 条只说要平地，没说换图。图床本会话连不上，图像不像平地没看到。网页：纸纤维折痕／雪／石板／深空星；小程序：场景照片
- **定了**：业主改过：12-24 业主说背景看着假、糙、糊，总负责定场景改用真材质图，列在「不用改回去」里。只写结论。

## L5-302 宠物模式 · 地面 · 天色
- 网页：地平线以上的纯色，也是远处雾的颜色（70 起雾，300 全雾）
- 什么时候：宠物模式；网页源码：proto/run/site/play3d.js:7-10、proto/run/site/play3d.js:33-34、proto/run/site/hands.css:114-115
- 四套：{"stardust": "#04050b", "paper": "#d3be93", "survival": "#6f88a3", "cyber": "#0c0f15"}
- 小程序上一遍看到的：pages/playrun/components/run-ground/themes.js:48 网页地平线以上是纯色并作远处雾色；小程序是场景图的天（themes.js 场景图分支不用 sky）
- **定了**：同上：天用场景图的天。但远处发雾的颜色要和图里地平线那一带接得上，核一下。

## L5-303 宠物模式 · 地面 · 字和按钮的一套色
- 网页：墨色、弹层底、按钮底、强调色整套换掉，只在宠物模式里生效，出去还原
- 什么时候：宠物模式；网页源码：proto/run/site/play3d.js:7-10、proto/run/site/play3d.js:33
- 四套：{"stardust": "字 #F2F2F0 钮 #1D1F29 强调 #E9E2D0", "paper": "字 #2A1E12 钮 #EFE4CC 强调 #8E2A1E", "survival": "字 #FFFFFF 钮 #3C4D5C 强调 #F2A65A", "cyber": "字 #EEF2F8 钮 #252B36 强调 #A5CDF8"}
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/ink.js:10 四套字和按钮色与网页一致，但纸本默认配色另换了一套浅字深底（ink.js NIGHT），网页不随配色变
- **定了**：四套默认配色照网页核；纸本深底场景上字看得清比什么都要紧，图上量对比度。

## L5-304 宠物模式 · 地面 · 空中飘的东西
- 网页：跟着人走，左右轻摆
- 什么时候：宠物模式；网页源码：proto/run/site/play3d.js:7-10、proto/run/site/play3d.js:45、proto/run/site/play3d.js:134
- 四套：{"stardust": "36 粒淡紫微尘，往上飘 0.5", "paper": "40 粒米白纸屑，往下 0.6", "survival": "170 片雪，往下 4.2", "cyber": "没有"}
- 小程序上一遍看到的：pages/playrun/components/run-ground/themes.js:48 场景图分支没有 dust：星尘淡紫微尘、纸屑、末世 170 片雪都不走；只有场景图自带的灰尘／雨／灯
- **定了**：场景图上面照样飘：把网页那四种飘的东西接到场景图这一支，粒数按档位降（低档减半）。

## L5-305 宠物模式 · 地面 · 天气和早晚
- 网页：没有。故事页有雨、雷、雾、晴和早晚，进了宠物模式全不见：末世永远下雪，城市永远夜里，星尘永远深空，纸本永远同一光
- 什么时候：宠物模式；网页源码：proto/run/site/play3d.js:6-11、proto/run/src/stage.js:5、proto/run/src/stage.js:22、proto/run/src/stage.js:52
- 四套：{"stardust": "永远深空", "paper": "永远同一光", "survival": "永远下雪", "cyber": "永远夜里"}
- 小程序上一遍看到的：pages/playrun/components/scene-pic/scene.js:28 网页末世永远下雪；小程序末世场景图是下雨（live rain）
- **定了**：末世改成下雪，场景图里的雨停掉；湿地那张反光图若在末世就不用。

## L5-306 宠物模式 · 地面 · 脚下影子
- 网页：软边椭圆，跳得越高越小
- 什么时候：宠物模式；网页源码：proto/run/site/play3d.js:43、proto/run/site/play3d.js:133
- 四套：{"stardust": "没有影子", "paper": "#4a3110", "survival": "#2c4664", "cyber": "黑"}
- 小程序上一遍看到的：pages/playrun/components/run-ground/scene.js:178 影子按场景图的主光投（长影、脚下实影），不是网页那四种颜色的椭圆；星尘网页没有影子，小程序有
- **定了**：照网页：软边椭圆，跳得越高越小；星尘没有影子。场景图的长影去掉。

## L5-307 宠物模式 · 地面 · 脚印
- 网页：每走 1.35 一个，左右错开，最多 30 个
- 什么时候：走路；网页源码：proto/run/site/play3d.js:44、proto/run/site/play3d.js:73、proto/run/site/play3d.js:135
- 四套：{"stardust": "金色圆圈，边扩大边淡，6 秒", "paper": "深褐圆点，6 秒淡掉", "survival": "蓝灰坑，14 秒淡掉", "cyber": "黑点，6 秒淡掉"}
- 小程序上一遍看到的：pages/playrun/components/run-ground/fx.js:51 脚印走场景图的影子色、6 秒：没有星尘金圈，末世不是 14 秒蓝灰坑

## L5-308 宠物模式 · 地面 · 跑起来扬尘
- 网页：速度过 13 每步一小团，0.6 秒散掉
- 什么时候：跑步；网页源码：proto/run/site/play3d.js:46、proto/run/site/play3d.js:73、proto/run/site/play3d.js:136
- 四套：{"stardust": "没有", "paper": "米黄纸屑", "survival": "白雪", "cyber": "灰"}
- 小程序上一遍看到的：pages/playrun/components/run-ground/themes.js:48 扬尘颜色取场景图的光色，星尘也扬；网页星尘不扬、纸米黄、雪白、城灰

## L5-309 宠物模式 · 地面 · 漂浮
- 网页：离地 0.7 上下浮 0.22；东西也上下浮 0.4；镜头轻晃
- 什么时候：宠物模式；网页源码：proto/run/site/play3d.js:122-123、proto/run/site/play3d.js:133
- 四套：{"stardust": "有", "paper": "没有", "survival": "没有", "cyber": "没有"}
- 小程序上一遍看到的：pages/playrun/components/run-ground/themes.js:48 场景图分支 float=0：星尘里不漂浮
- **定了**：星尘里照网页漂浮。

## L5-310 宠物模式 · 地面 · 走路时镜头起伏
- 网页：按路速上下 0.16
- 什么时候：往前走；网页源码：proto/run/site/play3d.js:123
- 四套：{"stardust": "改成慢慢浮沉 0.25", "paper": "有", "survival": "有", "cyber": "有"}
- 小程序上一遍看到的：pages/playrun/components/run-ground/scene.js:171 场景图分支 bob 恒为 0：走路镜头不起伏
- **定了**：照网页起伏 0.16；减弱动态时不起伏。
