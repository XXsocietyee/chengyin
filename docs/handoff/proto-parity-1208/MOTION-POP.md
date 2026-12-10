# proto-parity-1208 · MOTION-POP：弹层、底部卡和按压的动效

分支 `proto/motion-pop-1208`，从 `origin/master` 3b9a5c70 切出。

这一份只管动效，不管静态画面：

- 打开、关闭、在两张弹层之间切换时的运动
- 拖拽关闭
- 按压反馈
- 震动

所有参数都来自原型源码，位置是 `origin/design/prototype-web` 上的 `prototype/web/src/world/`。小程序一列写的是本分支改完以后的值。

**没有在微信开发者工具里看过。** 这一轮在云端完成，没有模拟器。下面的结论来自读原型源码、读小程序源码，以及用单测驱动 WXS 弹簧逐帧比对。第一次真机或模拟器渲染要等 lead 用慢放来拍。

## 慢放怎么用

见 [HARNESS.md](HARNESS.md) 的「motion-pop」一节。harness 部分已单独开了 PR。

```bash
MOTION_SCALE=10 MODE=frames STATES=cast,charCard,toast FRAMES=40 FRAME_MS=150 node scripts/_proto_states.js   # 原型
MOTION_SCALE=10 MODE=frames STATES=tools,bag,map,cast,charCard FRAMES=40 FRAME_MS=150 node scripts/_shot_states.js  # 小程序
```

也可以在 DevTools 控制台里手动设置：`getApp().globalData.motionScale = 10`，之后打开的弹层都会变慢。

小程序这边接了慢放的地方：

- `morph.wxs` 的三类动画：长出和收回、卡高滑动、拖拽回弹。每段动画用自己的虚拟时钟，读宿主的 `data-ms`。
- WXSS 里的遮罩、内容上浮和按钮缩放，时长写成 `calc(x * var(--ms, 1))`。
- JS 定时器：卸载 380ms 和 250ms、切换卡片的 220ms，都乘以倍数。

按压弹簧（`press.wxs`）没有接慢放：为了主包 1950KB 上限撤回了。harness 用方法触发状态，不按控件，所以也拍不到按压。

## 1 · 引擎：所有弹层共用的弹簧（spring.js）

| 项 | 原型（文件:行） | 小程序 | 差异 / 处理 |
|---|---|---|---|
| 积分步长 | 固定 1/240 s 子步，每帧最多 24 步，按真实流逝时间算（spring.js:7-9） | `morph.wxs` / `press.wxs` 同值 | 一致。慢放时累计余数，不让每帧至少走一步（否则慢放 10 倍只会慢约 4 倍）。单测 `motion-pop-1208` 验证 10 倍慢放的用时在 8–12 倍之间 |
| 按下 | `springTo(.93, .90, k520, c30)`；宽度大于 200px 的控件用 `.975 × .96`；纵向弹簧取 k×.82、c×.9（spring.js:10-11、21-22） | `press.wxs` 同值，只写独立的 `scale` 属性 | 一致 |
| 松手 | `springTo(1, 1, k300, c11)`：冲过原尺寸再落定；静止阈值 .0015 | 同值 | 一致 |
| 有按压弹簧的控件 | `LIQ_PRESS` = `.b .sbtn2 .opt .cb .pill .gentry .op2__go .pop__go .gate__go .pick__go .pyr__go .nx .pov__tab .rcard .b .gk button .ai__sugs button .chip .tab`（spring.js:17）。`.row`、`.sh__x`、`.pop__x`、`.bag2__tab` 都没有弹簧 | 弹层按钮、选项、页签、关闭钮、工具行都有弹簧 | **保留差异**：lane 简报要求「每个按钮都有手指弹簧」。上一轮 POP 已有记录 |
| 叠在弹簧上的 CSS `:active` | `.sbtn2:active` scale .97，transition .15s；`.b:active` .96 / .12s；`.cb:active` .92 / .12s；`.nx:active` .985 / .2s（v4.css:20、67；world.css:607、625） | 列表卡的「好的」原来按下时变暗到 .72 | **已修**：`.ls-go--on` 改为 `transform: scale(.97)`，transition .15s，与弹簧叠加 |
| 按下即起点 | 每次 pointerdown 落在 `LIQ_PRESS` 上，都记下 `LAST_PRESS = rect`，而且永不过期 | `press.wxs` 记录后交给页面的 `onPressOrigin`；超过 2s 不用（origin.js `FRESH_MS`） | 保留：两秒以后打开的弹层（定时弹出的那类）不该从旧按钮里长出来 |
| 液态弹簧 `spring2` | x 轴 k、c；y 轴 k×.78、c×.88，所以形状边走边被拉长；停止阈值 .002；最长 2.5s（spring.js:26-29） | `morph.wxs spring2Step` 同值 | 一致 |
| 一维弹簧 `spring`（底部卡） | `F = -k·x - c·v`，dt 封顶 32ms；\|x−to\| < .3 且 \|v\| < 2 算停（stop.js:158-162） | `morph.wxs spring1Step` 同值 | 一致 |

## 2 · 居中弹窗（pop()：确认、提示 hintPop、我的状态 charCard、章节列表、离开确认）

| 项 | 原型 | 小程序（proto-pop） | 差异 / 处理 |
|---|---|---|---|
| 长出 | `liquidOpen`：从 `LAST_PRESS` 起，没有就从中心一颗 80×44 的药丸起。`translate` 和 `scale` 用 spring2 k260 c19 走到 1；scale 下限 .12 × .06（spring.js:31-40） | `morph.wxs popCmd`，同值 | 一致 |
| 内容淡入 | 40ms 后 `opacity .18s` | 同值 | 一致 |
| 收回 | `liquidClose`：spring2 k700 c52 缩回起点；卡片 `opacity .16s`，延迟 .06s（spring.js:41-43） | 同值 | 一致 |
| 遮罩进场 | `.popw` `fadeIn .25s`：整层 opacity，包括 6px 模糊（world.css:454）。星尘和末世没有 fadeIn，只把底色从透明过渡 .3s（popskin.css:8-10） | 原来四种外观都只过渡底色 .3s；纸本和城市的模糊第一帧就满了 | **已修**：`.ppw` 的 opacity 0→1，.25s ease；星尘和末世恒为 1 |
| 遮罩退场 | `.popw.out` `fadeOut .25s`：四种外观都整层淡出；250ms 后移除（core.js:87） | 原来只淡底色 .3s，300ms 后卸载，纸本和城市的模糊在最后一帧突然消失 | **已修**：加 `.is-out` 整层淡出 .25s；卸载时间改为 250ms |
| 点遮罩 | `e.target === w` 才关；`o.x === false` 时不关 | 同 | 一致 |
| 震动 | `pop()` 的 ✕ 和按钮都不震动 | 原来 ✕ 和按钮都有 `vibrateShort light` | **已修**：去掉，与原型一致 |

## 3 · 底部卡（sheet()：工具、设置、人物表、线索、证据卡、地图导航、剧情全文、背包）

| 项 | 原型 | 小程序（proto-pop/sheet） | 差异 / 处理 |
|---|---|---|---|
| 从按钮长出 | `sheetMorph`：clip-path 从按钮矩形用 spring2 k230 c21 展开到整张，圆角从 min(22, 按钮高/2) 过渡到卡片圆角；卡片本身不位移（`.sh.shm` 带 `transform: none!important`）（spring.js:55-64、games.css:850） | `morph.wxs sheetCmd` 的 clip 分支，同值 | 一致 |
| 没有起点时 | sheet 覆写：从 `translateY(H+20)` 用一维弹簧 k220 c22 弹到 0（stop.js:170-172） | 同值 | 一致 |
| 内容从模糊里清出来 | `.sh.shm>*`：blur 6px，opacity 0；120ms 后加 `shm-in`；`filter .32s ease-out, opacity .22s`（games.css:851-852） | opacity .22s 一致；blur 12rpx 在 120ms 时一步清掉 | **保留差异**：CI 只允许过渡 transform 和 opacity，不能过渡 filter |
| 内容上浮 | `.sh__v`：`animation: shv .45s ease`，从 opacity 0、translateY 10px 到原位，与长出同时开始（v4.css:51-52） | 原来没有 | **已修**：`.sh__in` 从 opacity 0、translateY 19rpx 过渡到原位，.45s ease，用 transition，不新增 keyframes。减少动效时直接到位 |
| 遮罩 | 打开 `background .35s` 到 rgba(0,0,0,.45)；关闭时 sheet 覆写写 `background .3s` 到透明（v4.css:38-39、stop.js:186） | 原来开关都是 .35s | **已修**：开 .35s，关 .3s |
| 收回 | 有起点：`sheetUnmorph` 用 spring2 k520 c46 收回按钮；没有起点：一维弹簧 k200 c24 落到 H+40；380ms 后移除（stop.js:7、186；spring.js:65-66） | 同值 | 一致 |
| 拖拽 | 往下跟手；往上有阻尼 `-(−dy)^.7`；遮罩透明度 = .45 × (1 − dy/400)；拖过 140px 或速度超过 700px/s（取最近 5 个点）就关：k160 c20 落下，遮罩 .3s 淡出；否则 k300 c22 弹回（stop.js:173-181） | `morph.wxs dragStart/Move/End`，同值 | 一致 |
| 能从哪里拖 | 卡片任意处，按钮、输入框、选项、画布除外；正文滚过以后只能从抓手和头部拖（stop.js:174） | 只能从抓手和头部拖 | **还没做（因包体积撤回）**：做过一版（commit 5d218caf）。正文 scroll-view 上挂 WXS 的 `bodyStart / bodyMove / bodyEnd / bodyScroll`，正文没滚过时往下拖超过 6px 才接管。合入 master 后主包 est 到了 1950.8KB，超过 1950KB 上限，只好撤回。主包腾出约 0.5KB 后可以原样恢复 |
| 拖动已长出的卡 | `.shm` 的 `transform: none!important` 会压掉拖拽写的 transform：卡不动，只有遮罩变淡 | 卡跟手 | 保留：原型这里是 bug |
| 换内容 | `view()`：卡高过渡 `.45s ease`；新内容播放 shv（stop.js:9-10） | 背包按原型的 `morphH` 走 `.55s cubic-bezier(.45,0,.2,1)`；站点、分支类的换页不在本车道 | 背包见第 5 节 |
| ✕ | 没有按下态，不震动 | 原来按下变暗到 .72，并且 `vibrateShort light` | **已修**：去掉震动。按下变暗保留，因为按压覆盖棘轮（press-feedback-coverage）不允许减少 |

## 4 · 切换：从一张弹层到下一张

| 项 | 原型 | 小程序 | 差异 / 处理 |
|---|---|---|---|
| 工具 → 人物表 / 线索 / 证据卡 / 奖励 / 背包 / 记录 / 设置 / 提示 / 章节 / 我的状态 | 行的点击是 `v.close(); setTimeout(fn, 220)`。工具卡先收回 ⋯，220ms 后下一张打开。`.row` 不在 `LIQ_PRESS` 里，所以下一张也从 ⋯ 长出来（stop.js:143） | 原来开卡方法 `setData({ sessionToolsOpen: false })` 让工具卡当帧消失，没有收回动画；下一张同一帧从被按的那一行长出来。设置卡则叠在工具卡上面 | **已修**：`onLoad` 用 `_wrapToolsSwitch` 把 9 个开卡方法包一层，行上的 bindtap 不动。工具卡开着时：先 `_toolsClose()` 收回，220ms 后把起点设回打开工具时按的 ⋯，再调原方法。不是从工具卡调用时，照原样直接执行。设置卡（master 已移到 playkit 的 proto-sheets，由 `page.openPSheet('settings')` 打开）也加进了同一个包装：工具卡先收回，220ms 后设置卡从 ⋯ 长出。剩一处差异：原方法在 220ms 时把 `sessionToolsOpen` 置假，工具卡在这时卸载，比原型的 380ms 早。此时收回弹簧（k520 c46，约 175ms 落定）已经走完，但遮罩还剩约四分之一没淡完 |
| 我的状态 → 打开背包 | 弹窗缩回自己的起点（250ms 淡出）。同时背包从「打开背包」这颗按钮长出来，因为它是 `.pop__go`，会更新 `LAST_PRESS` | proto-pop 的按钮带 `data-press-origin`，背包从这颗按钮长出 | 一致 |
| 分支 / 本站完成（同一张卡里换页） | `view()` 加 shv，卡高过渡 .45s | 站点半屏还是旧的 `.sheet`（index.wxml:1113），换页没有卡高过渡 | **还没做**：站点半屏的结构属于页面，不在本车道文件里 |

## 5 · 背包（openBag，stats.js:48）

| 项 | 原型 | 小程序（proto-bag） | 差异 / 处理 |
|---|---|---|---|
| 换页签 | 卡高 `.55s cubic-bezier(.45,0,.2,1)`，不回弹；新内容 `bagInR/L .42s cubic-bezier(.3,0,.2,1)`，从 ±26px 处淡入；选中块 `transform .5s cubic-bezier(.45,0,.2,1)`（games.css:742-747） | `sheetFit` 用同样的曲线，换页 50rpx / .42s，选中块 .5s | 一致。时长都接了 `--ms` |
| 页签、详情、返回的震动 | 都没有 | 原来 `_morph` 每次都 `vibrateShort` | **已修**：去掉 |
| 浮卡离边 | 原型 8px | 24rpx | 保留：业主规则，带切换的弹层离边 24rpx |

## 6 · 其它

| 元素 | 原型 | 小程序 | 差异 / 处理 |
|---|---|---|---|
| 轻提示（toast） | `fadeIn .25s` 默认 ease；到 2200ms 直接移除，不淡出（world.css:599、core.js:70） | 原来进场 220ms，曲线 cubic-bezier(.22,.61,.36,1)；退场淡出 150ms；停留 2000ms | **已修**（只改游玩页里的 `#cy-toast` 变量）：进场 250ms ease，退场 0。停留时长仍是 2000ms：它写在全站组件的 JS 里 |
| 导航弹层（mapPopup） | 中性卡 `sheet()`，从雷达长出来；「导航去这里」会 `vibrate(10)`（core.js:244） | proto-sheet，neutral；导航时 `vibrateShort light` | 一致。卸载时间接了慢放 |
| 剧情全文卡 | 原型没有这个状态，用的是 sheet 材质 | 走 morph.wxs 长出和收回 | 接了慢放 |
| 各站奖励 | `listSheet`，与人物表是同一张卡 | 还是通用的 `cy-sheet`：用 `sh-up` keyframes，300ms，曲线 cubic-bezier(.4,0,.2,1)（play-topbar.wxml:25） | **还没做**：要把奖励行搬进 list-sheet，结构改动不在这一轮 |
| 游玩记录 | `listSheet` | `cy-theme-records`，是历史局列表，功能不同 | 不改，上一轮已记录 |
| 这一趟（recapSheet） | `sheet()` | 结算页 `.finsheet`，属于页面 | 不在本车道 |
| 分享卡 | `.sheetw`，没有动效，点遮罩直接移除（platform.js:184） | 结算页的保存和分享 | 不在本车道 |

## 7 · 震动（原型 `vibrate(ms)` → `wx.vibrateShort`）

对应规则：10ms 以内对应 light；15–20ms 对应 medium；30ms 以上或成串的对应 heavy。

| 时机 | 原型 | 小程序 |
|---|---|---|
| 弹窗、底部卡的开关、✕、按钮、页签 | 不震动 | 本轮去掉了 proto-pop、proto-sheet 的 ✕、列表卡「好的」和背包换页上的震动 |
| 导航去这里 | `vibrate(10)` | light（一致） |
| 记下线索 | `vibrate(15)`（core.js:362） | medium，不在本车道 |
| 答对 / 答错 | `[15,40,25]` / `60`（games.js:74、77） | 玩法车道 |
| 提示充能每点一下 | `vibrate(8)`（hints.js:17） | light，提示车道 |

## 测试

- 新增 `tests/unit/motion-pop-1208.test.js`，覆盖：
  - 10 倍慢放的用时
  - 每个宿主都接了 `data-ms`
  - 遮罩的淡入淡出、卸载时间、震动
  - shv 内容上浮
  - 工具卡切换的 220ms
  - 列表卡按压，以及 WXML 里不用 `.length`
- 下面这些旧断言改成了新接线，测试里各写了一行原因：
  - `proto-pop-1208`：剧情卡的 `data-ms`
  - `xfer-pop-20261207`、`overlay-motion-20261023-contract`：`msScaled(380)`，以及工具卡的 `out || away`
  - `verify-1119-mini-play`：证据卡标题改用 `evidence.count`，因为 WXML 里的 `.length` 会渲染为空
  - `popup-navigation-height-runtime`：沙箱放行 `motion-scale.js`
- `action-ledger.json` 已按工具行的新处理函数重新生成。

## 还没做

- 能从卡片正文拖拽关闭：做过，因主包 1950KB 上限撤回，见第 3 节。
- 按压弹簧没有接慢放（`press.wxs` 不读倍数）：同样为了主包体积撤回。harness 用方法触发状态，不按控件，所以拍不到按压。
- 模糊清出的 .32s 过渡：CI 禁止 filter 过渡。
- 站点半屏、各站奖励、结算「这一趟」还没换成原型的 sheet 动效：结构在页面或其它车道。
- toast 停留 2.2s：时长写在全站 cy-toast 的 JS 里。
