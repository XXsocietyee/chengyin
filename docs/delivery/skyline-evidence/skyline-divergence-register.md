# Skyline / WebView 分歧登记表（r17-L20，c4 P2-5）

`pages/play` 跑 Skyline，WebView 是回落（`node chengyinhub-xcx/scripts/skyline-webview-equiv.js` 守住样式等价）。下表把代码里每一处 `renderer === 'skyline'` / `renderer !== 'skyline'` 分支登记成「玩家少了什么 / 是否接受」。
`tests/unit/r17-l20-skyline-divergence-register.test.js` 扫描源码：新增分支没进这张表（文件名 + 处数）就判红。改表时同步更新「处数」列。

来源：Skyline 不支持组件 `this.animate`（官方 framework/runtime/skyline/migration/compatibility.html），替代是 worklet（framework/runtime/skyline/worklet.html）；Skyline 不判 `prefers-reduced-motion` 以外的媒体条件见 `sky-c-1220-probe.md`。

状态：**接受** = 两端体验等价或 Skyline 更好；**已补** = r17-L20 用 worklet 补上；**暂接受** = 少一点动效，不影响功能，有移植计划。

| 文件 | 处数 | 分支做什么 | Skyline 玩家少了什么 | 状态 |
|---|---|---|---|---|
| `pages/play/utils/game-shell.js` | 1 | 整屏玩法收起、故事流淡入 | 无：r17-L20 改用 `story-sky.js skyFade`（200ms ease-out worklet） | 已补 |
| `pages/play/utils/play-look.js` | 2 | ① 大图从缩略图长出来；② 换章时背景从旧色渐变到新色 | ① 大图直接出现，不从缩略图长出；② 背景直接换成新章的颜色 | 暂接受（计划：`share-element` 或复用 `story-sky.js skyTween` 做位移 + 缩放；r17-L20 因包体棘轮余量不足暂未合入） |
| `pages/playrun/core/canvas-host.js` | 1 | 掷骰的画布放故事页还是普通页面；手机上一律故事页，只有模拟器换普通页面 | 无（真机已确认故事页拿得到画布） | 接受 |
| `pages/playrun/core/assets.js` | 2 | 装掷骰的字体：Skyline 页面多装一份给 Skyline 用的 | 无（同一个字体文件，普通文字和画布都用上；真机未验） | 接受 |
| `pages/playkit/components/story-pic/index.js` | 1 | 故事图片随手指揭开：worklet | 无（同一套进度；真机未验） | 接受 |
| `pages/playkit/utils/sky-style.js` | 1 | 画布要的颜色：Skyline 照外观直接查表，WebView 问节点的样式（Skyline 上带样式的查询第 2 次进页起要等约 1 秒） | 无（逐格和样式表对过；真机未验） | 接受 |
| `pages/playrun/components/story-side/index.js` | 1 | 支线名字飞成题的起点字号：Skyline 用已知的数，WebView 问节点的字号；手势也分两条 | 无（同一个起点；真机未验） | 接受 |
| `pages/playrun/components/run-stage/engine/dim.js` | 1 | 掷骰压在题上时，题面变暗：Skyline 用共享变量，WebView 用组件的 animate | 无（同一个终值和时长；真机未验） | 接受 |
| `pages/playrun/components/story-air/flash.js` | 2 | 故事页雷暴打闪那半秒：Skyline 用共享变量，WebView 用组件的 animate | 无（同一条亮度曲线；真机未验） | 接受 |
| `pages/playrun/story/reading.js` | 1 | 点停点图放大、收回：Skyline 用共享变量的弹簧 | 无（量不到、减弱动态时两边都走同一条普通过渡；真机未验） | 接受 |
| `pages/playrun/components/story-next/index.js` | 1 | 下一站的卡和罗盘：Skyline 用样式过渡走，读到底换成正文里真放着的那一张；WebView 逐帧算、跟着滚动时间线 | 少一点弹簧的回弹，起点、终点、时长一样（真机看过卡长出来和落进正文） | 接受 |
| `pages/playrun/components/q-spell/sky.js` | 1 | 选字题的字块跟手：Skyline 用共享变量，WebView 用 wxs | 无（同一个落点；真机未验） | 接受 |
| `pages/playrun/components/run-pet/sky.js` | 1 | 宠物气泡、恢复球和饼干挪位置：Skyline 用共享变量，WebView 用 setData | 无（同一个位置；真机未验） | 接受 |
| `pages/playrun/components/run-points/sky.js` | 1 | 分点的把手跟手：Skyline 手势和把手都在 UI 线程，WebView 用 wxs | 无（同一套式子，测试逐点对过；真机未验） | 接受 |
| `pages/play/utils/story-sky.js` | 1 | `skyOn()`：worklet 能用才走 Skyline 路径 | 无（判定函数本身） | 接受 |
| `pages/play/utils/menu-open.js` | 1 | 菜单缩放弹出 | 菜单直接出现，没有缩放 | 暂接受（计划：worklet scale） |
| `pages/play/utils/play-stage-pops.js` | 1 | 地点卡逐行入场节奏 | 卡片各行同时出现 | 暂接受 |
| `pages/play/utils/pack-detail.js` | 1 | 卡包待机「呼吸」挤压 | 卡包静止 | 暂接受（省电；减弱动态下两端都静止） |
| `pages/playkit/components/story-sheet/index.js` | 1 | 打 `.sky` 样式门 | 无：Skyline 专用样式补齐 | 接受 |
| `pages/playkit/components/route-fly/index.js` | 2 | 开场路线飞越：`.op--sky` 门 + worklet 驱动 | 无：fly-sky.js 在 UI 线程逐帧走 | 接受 |
| `pages/playkit/components/route-fly/fly-sky.js` | 1 | worklet 可用判定 | 无 | 接受 |
| `pages/playkit/components/play-companion/index.js` | 1 | 打 `_sky` 样式门：宿主已是铺满的 fixed 层，里面的卡改 absolute | 无（fixed 套 fixed 在 Skyline 上不上屏，这样才看得见） | 接受 |
| `pages/playkit/components/chapter-flip/index.js` | 1 | 章节门 `.sky` 样式门（印章 / 出发直接落定） | 章节门少了印章压下动效 | 暂接受 |
| `pages/playkit/components/medal-screen/index.js` | 1 | 打 `_sky` 样式门：返回钮 ‹ 换成居中 92% 填色 | 无：返回钮位置与点按不变，只换填色 | 接受 |
| `pages/playkit/components/playkit-dailysign/index.js` | 1 | 打 `_sky` 样式门：返回钮 ‹ 换成居中 92% 填色；出票地址列定宽才能折行 | 无（补齐 Skyline 的填色与折行） | 接受 |
| `pages/playkit/components/play-stage/index.js` | 2 | ① Skyline 上玩法整屏打开（WebView 内嵌）；② 收起时用 `applyAnimatedStyle` 把舞台藏掉 | 无：整屏空间更大，`_withShellHead` 保留故事抬头；藏的结果一样 | 接受 |
| `pages/playkit/components/playkit-predict/index.js` | 1 | 全屏时整张卡铺满 | 无：同样的内容，只换版式 | 接受 |
| `pages/playkit/components/playkit-qa/index.js` | 1 | 打 `_sky` 样式门 | 无 | 接受 |
| `pages/playrun/components/run-pet/index.js` | 1 | 宠物让位时逐行量在屏的正文；Skyline 的整批查询会被离屏的行拖住 | 无（让位结果一样，真机四套外观看过） | 接受 |
| `pages/playrun/components/story-air/sky.js` | 1 | 天气层能不能用共享变量的判定 | 无（判定函数本身） | 接受 |
| `pages/playkit/components/playkit-objectcard/index.js` | 1 | `_sky` 样式门 | 无 | 接受 |
| `pages/playkit/components/playkit-photocheck/index.js` | 2 | Skyline 上相机按点按才开、拍完收起 | 取景框不常驻 | 接受（Skyline camera 同层限制） |
| `pages/playkit/components/playkit-scan/index.js` | 2 | Skyline 走 `wx.scanCode`，不开常驻相机 | 不能对着取景框连续扫 | 接受（z34 Q73） |
| `pages/playkit/components/playkit-shout/index.js` | 2 | `_sky` 样式门 | 无 | 接受 |
| `pages/playkit/components/carol-end/index.js` | 1 | 打 `_sky` 样式门：礼物卡在 fixed 层里，遮罩改 absolute；票面高度由 `min()` 拆成 `height` + `max-height` | 无（fixed 套 fixed 在 Skyline 上不上屏，这样才看得见；票面同值） | 接受 |
| `pages/playkit/components/xmas-finale/index.js` | 1 | 打 `_sky` 样式门：收尾页各组件的宿主铺满 `.xf` | 无（不铺满时内容量成 0 高，只剩底色） | 接受 |
| `pages/playkit/components/proto-sheets/index.js` | 1 | 打 `_sky` 样式门：工具卡宿主铺满、遮罩改 absolute | 无（不铺满时「好的」和 × 点不动） | 接受 |
| `pages/playkit/utils/motion-scale.js` | 1 | `noAnim()`：没有 `animate` 的组件走无动画分支 | 各 kit 的 `this.animate` 小动效（反馈波纹等） | 暂接受 |
| `behaviors/reduced-motion.js` | 1 | 组件共用 behavior 打 `_sky` 样式门 | 无 | 接受 |
| `components/cy/sheet/index.js` | 2 | Skyline 上翻页直接定位、弹簧入场改 CSS | 半屏弹层少一点弹簧过冲 | 暂接受 |
| `utils/native-back-guard.js` | 1 | 只在 Skyline 上拦原生返回手势 | 无（Skyline 才有的手势返回） | 接受 |
| `subpackageMember/components/cy/scene-play-activity-detail/index.js` | 1 | 票种提醒的抖动 | 提醒只变色不抖 | 暂接受 |
| `subpackageRoam/components/cy/route-thumb/index.js` | 1 | 路线缩略图 `_sky` 样式门 | 无 | 接受 |

## 不走 `renderer` 字面量、但同样是分歧的地方
| 位置 | Skyline 玩家少了什么 | 状态 |
|---|---|---|
| `pages/play/index.js` 故事行 `in: true`（Q84a：列表回收行在 Skyline 上不能补测量） | 段落没有「读入上浮」节奏 | 暂接受（计划：只给本次会话新追加的行挂 worklet 透明度 / 位移） |
| `app.wxss` `prefers-reduced-motion` 块包在 `@supports` 里（Skyline 整块丢弃） | 系统「减弱动态效果」不生效 | 已补：出发前页问一次「减少动态效果」（`pages/play/utils/motion-ask.js`），存同一个 `play_reduced_motion` 键；系统字号调大时默认打开 |
| `pages/playrun/components/story-air`：开了掷骰的故事页后面会动的那一层，Skyline 分两份放（字下面一份；星星、闪电、纸上的光和盖两头的云在字上面，由 `story-veil` 挂） | 星点、星云和打闪从字上面过，不是从后面；雨雪到两头仍被盖住 | 接受（Skyline 没有渐变遮罩，放上面两头才没有接缝；真机未验） |
| `pages/playrun/components/story-veil` 纸本两头跟着正文滚：读故事页滚动的共享变量 | 无（和 WebView 的遮罩同一个结果；真机未验） | 接受 |
| 卡包撕口：Skyline pan 手势 / WebView touch | 无（同一套进度与画面，`pack-tear-sky.js`） | 接受 |
