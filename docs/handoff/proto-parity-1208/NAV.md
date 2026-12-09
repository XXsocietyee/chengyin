# NAV · 左上返回钮与同行标题(proto/nav-r7-1208)

业主:「返回钮一直不对」。本道只管玩家看得到的每一屏左上角返回钮和它右边那行标题。

## 原型真值(mp.html 在 Chromium 里渲染后读 computed style)

| 项 | 原型 | 小程序(本 PR 后) |
|---|---|---|
| 圆 | `.cb` 42px,`border-radius:50%`,左 16px | `.cyb` 命中区 88rpx,圆画在 `::before` 80.8rpx(=42px@390),左 27.2rpx+3.6rpx=16px |
| 整屏玩法里的圆 | `.gfull .tophd .cb` 实测 45.76px | `.cyb--full` 88rpx,左 30.8rpx |
| 底 | `var(--glass)` = 外观墨色 8%;纸本 `rgba(255,252,244,.7)`;城市 `rgba(25,240,255,.1)` + 8px 切角 | `rgba(var(--lk-ink-rgb),.08)`;纸本 / 城市由 `look-tokens.wxss` 给 `--cyb-bg / --cyb-r / --cyb-clip` |
| 糊 | `backdrop-filter: blur(14px)` | 同 |
| 箭头 | `icon('back')`:`M15 5l-7 7 7 7`,线宽 2.2,圆头,20px,`color: var(--ink)` | `::after` 同一条 path 的 mask,38.5rpx,`currentColor` = 外观墨色 |
| 整屏玩法墨色 | 纸本默认 `#2B241C` 等(台面墨色) | 台面 `--gk-ink`(gk-looks.wxss 与原型逐值相同) |
| 按下 | `.cb:active{transform:scale(.92)}`,`.12s` | `hover-class="cyb--on"` scale(.92),`transition: transform .12s` |
| 标题 | `.tophd__t` 左 64px、右 110px,14.5px/700/1.3,单行省略,墨色;末世非白配色带三层字影 | `.cyb-t` 左 123rpx / 右 212rpx,27.9rpx/700/1.3;末世字影由 `--cyb-tsh` 给 |
| 竖向 | 与胶囊同一行 | 以微信胶囊中线为准(`chrome.backMid` / play-stage `backMid`) |

外观、配色都从主题 look 的 `--lk-*` / `--gk-*` 变量来,没有按主题 id 判断;没有外观的老主题按原型星尘默认。

## 状态表

| 状态 | 原型截图 | 之前的差异 | 修法 | 还没做 |
|---|---|---|---|---|
| 出发前(intro) | `nav/tophd-proto-vs-wxss.jpg` 第 1–7 行 | 实心黑圆、位置在胶囊顶 | `.play-back.cyb`,标题 `.st-intro__top.cyb-t` | — |
| 卡包首屏 / 加载遮罩 | 同上 | 同上 | `.play-back(.play-back--load).cyb` | — |
| 阅读页 | 同上 | 圆略小、手写的纸本 / 城市规则 | `.rd-back.cyb`;标题 `top = backMid - 20` 与圆同一中线 | — |
| 试玩预览 | 同上 | `.glass` 黑圆,在状态栏 +8 | `.preview-back.cyb` | — |
| 整屏玩法(相册 / 摇一摇 / 反应 / 倒计时 / 预测 / 随机 / 秒表 / 找不同 …,都走 `cy-play-stage`) | 第 8–14 行 | `--soft` 没定义 → 只剩裸箭头,位置在状态栏 +12 | `.st__back.cyb.cyb--full`,标题 `.st__title.cyb-t`,墨色读 `--gk-ink` | — |
| 故事流里的整屏玩法(`fx-story__kitback`) | 同上 | 实心圆,排在 contentTop 那行 | `.cyb.cyb--full`,非猜数字时按胶囊中线绝对定位;纸本默认配色补台面墨色 | — |
| 大地图(`story-map`) | 原型 `vmap` / `map` 的 `.tophd` | 黑底「‹ 回到故事」胶囊 | 圆钮 + 标题(主题名 · 章名) | 地图弹层本身归 mapsheet 道(#140) |
| 商家卡 / NPC 层 | 同第 1 行 | 黑 42% 圆 / 实心圆 | `.fx-hero__back` / `.fx-npc__back` 挂 `.cyb` | — |
| 通关勋章页 | — | 77rpx 深灰圆 + 边框箭头,在胶囊下面 | `.md__back.cyb`,top 改胶囊中线 | — |
| 圣诞选城 / 城市路线(cy-nav-bar) | 原型 `xmasCities` / `xmasCity` 的 `.tophd` | 裸箭头 + 居中标题 | `cy-nav-bar` 新增 `proto` 开关:圆 / 箭头同一份规则,标题左对齐 64px;圣诞墨色由 `xm-tokens.wxss` 给 | — |
| 开场飞越 / 章节门 / 通关纪念卡 / 拍照取景 | 原型这几屏没有左上返回钮(拍照是 `.pvpop` 的 ✕) | — | 不动 | 归 gates / finale / pop 道 |

## 没动的

- `cy-nav-bar` 默认态(非玩家页的二级页裸箭头,设计裁决 2026-07-29)不变,只加了 opt-in 的 `proto`。
- 返回行为一律没改:每颗钮的 `bindtap` / `catchtap` 与原来相同。
- 票夹底部的返回(`voucher__back`)在底栏里,不是左上返回钮,不动。

## 体积

- 共用样式 `style/cy-back.wxss` 在主包(三个分包和 cy-nav-bar 都要 import,分包之间不能互相引用)。
- `est`:MAIN +1936B(余 124B 到 1950KB 硬上限,`play-package-split-guard` 通过),pages/play 约 -1.9KB,pages/playkit 约 -0.3KB,subpackageJourney 不变量级。

## 验证

- `node --test` 跑了所有引用到改动类名 / 文件的单测;改了 6 处断言旧 class 串的测试(每处一行理由)。
- `bash chengyinhub-xcx/scripts/ds-hardcode-gate.sh --ci` 通过。
- 对照图:`nav/tophd-proto-vs-wxss.jpg`,左 = 原型 mp.html 实拍(各外观默认配色 + 纸本红 + 圣诞 + 星尘白),右 = 本 PR 的 WXSS 换算成 px 在同一 Chromium 里渲染。上 7 行普通顶栏,下 7 行整屏玩法;右侧底色是纯外观底(不含台面纹理),只看钮和字。
