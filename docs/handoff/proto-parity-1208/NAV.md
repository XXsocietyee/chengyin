# NAV · 左上返回钮与同行标题(proto/nav-r7-1208)

业主:「返回钮一直不对」。本道只管玩家看得到的每一屏左上角返回钮和它右边那行标题。

## 原型真值(mp.html 在 Chromium 里渲染后读 computed style)

| 项 | 原型 | 小程序(本 PR 后) |
|---|---|---|
| 圆 | `.cb` 42px,`border-radius:50%`,左 16px | `.cyb`(`cy-back.wxss`)命中区 88rpx,圆画在 `::before` 80.8rpx(=42px@390),左 27.2rpx+3.6rpx=16px |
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
| 圣诞选城 / 城市路线 | 原型 `xmasCities` / `xmasCity` 的 `.tophd` | cy-nav-bar 的裸箭头 + 居中标题 | 页面自己摆 `.cyb` + `.cyb-t`(胶囊中线 = 状态栏 + 导航条半高),cy-nav-bar 只留透明条(`back=false`);圣诞墨色由 `xm-tokens.wxss` 给;返回仍走 `goBack` | — |
| 开场飞越 / 章节门 / 通关纪念卡 / 拍照取景 | 原型这几屏没有左上返回钮(拍照是 `.pvpop` 的 ✕) | — | 不动 | 归 gates / finale / pop 道 |

## 没动的

- `cy-nav-bar` 没改(非玩家页的二级页裸箭头是 2026-07-29 设计裁决;它在主包,主包没有体积余量)。
- 返回行为一律没改:每颗钮的 `bindtap` / `catchtap` 与原来相同。
- 票夹底部的返回(`voucher__back`)在底栏里,不是左上返回钮,不动。

## 体积

- 主包源码棘轮(`startup-perf-guard`)只剩约 200B 余量,共用样式放不进主包;分包之间又不能互相 import,所以 `cy-back.wxss` 逐字三份:`pages/play/`、`pages/playkit/style/`、`subpackageJourney/pages/xmas/`,由 `proto-nav-r7-1208` 单测锁成相同(同 look-tokens 两份的做法)。
- `est`(对 master):MAIN 0,pages/play -624B(删掉的旧钮样式多于新增),pages/playkit +1084B,subpackageJourney +1.9KB 左右。

## 验证

- `node --test` 跑了所有引用到改动类名 / 文件的单测;改了 4 个测试文件里断言旧 class 串的 6 处(每处一行理由);新增 `tests/unit/proto-nav-r7-1208.test.js`。
- `bash chengyinhub-xcx/scripts/ds-hardcode-gate.sh --ci` 通过。
- 对照图:`nav/tophd-proto-vs-wxss.jpg`,左 = 原型 mp.html 实拍(各外观默认配色 + 纸本红 + 圣诞 + 星尘白),右 = 本 PR 的 WXSS 换算成 px 在同一 Chromium 里渲染。上 7 行普通顶栏,下 7 行整屏玩法;右侧底色是纯外观底(不含台面纹理),只看钮和字。

## r7b(proto/nav-r7b-1208,#154 DevTools 复核后的两条)

| 状态 | 原型 | 之前的差异 | 修法 | 还没做 |
|---|---|---|---|---|
| 章节门(试玩) | `.gate` z60、不透明底,`opacity` 1s ease 淡入、.8s 淡出,把 `.tophd`(z31)整块盖住;复核图里那层「虚影」是门淡入到一半 | 试玩返回钮 z = modal,浮在门(z130)上,实心一颗 | 门在场时 `.preview-back` 加 `cyb--gate`:1s ease 淡到 0、不可点;门走后 .8s 淡回。标题本来就在门下面 | — |
| 章节门(正式游玩) | 同上 | 阅读页返回钮在门上不挂,门盖住 | 不变 | — |
| 整屏玩法(相册 / 弹球 / 反应 / 倒计时 / 预测 / 随机 / 精准停表 / 找不同) | `.gfull .tophd .cb`,墨色 = 台面 `--ink` | 八个都走 `cy-play-stage`,#154 已对齐;唯一漏网:深色题皮 `.skin-qadark` 的规则会把返回钮颜色改成题皮色,纸本默认配色(台面浅纸)下变成浅色箭头 | 有外观(`.st--look`)时题皮不再改返回钮颜色,只跟 `--gk-ink`;没外观的老主题照旧 | — |
| 拍照取景 | 原型是 `.pvpop` 取景卡 + 右上 ✕,没有左上返回钮 | 小程序仍是整屏台面 + 左上返回钮(颜色已按外观) | 返回钮样子已对齐 | 换成取景卡属于 kitsB 道的结构改动,本道不动 |
| 大地图 / 通关 | 见上表 | — | #154 已改 | — |

体积:pages/play 余 227B(master 上其它道合入后),本次只加约 150B。
