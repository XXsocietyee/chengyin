# POP-GEOMETRY — 弹层几何对齐原型(lane POP-GEOMETRY,分支 proto/pop-geometry-1208)

业主:「有些弹层左右边距错位、不连贯」。本表把原型每张底部卡 / 居中弹窗的离边、圆角、内边距、关闭钮和每个内容块的左右沿量出来,
再用同一把尺子量小程序,标出差异并修掉。只管几何;动效归 MOTION-POP,内容归 sheetsA / sheetsB。

## 怎么量的

- **原型**:`origin/design/prototype-web` 的 `prototype/web/mp.html`,headless Chromium,`#ph` 手机框按 390 宽换算(`pop-geometry/measure-proto.js`)。
  每个外观(星尘 / 纸本 / 末世 / 城市)`OVR={style}` 后 `startGame(GAMES[0])`,逐个调用 `openTools / openBag / mapPopup / cast / charCard / cluesList / evidence /
  record / rewards / settings / recapSheet / shareCard / hintPop / leaveConfirm / branchView / openStop / toast / fullShell`,对最上层的 `.sh / .pop / .sheet / .toast / .gfull`
  取 `getBoundingClientRect`,内容块 = `.sh__v` 的直接子元素(相对卡的左右距离)。原始数据 `pop-geometry/proto.json`。
- **小程序**:`pop-geometry/measure-mp.js` + `render.js` 把真实的 WXML / WXSS(`rpx × 390/750`,`@import`、`env()`、组件 `usingComponents`、slot)按组件挂进 shadow DOM,
  在同一个 Chromium 里量,和原型用同一段量法。所以表里小程序这一行是**真实样式表算出来的布局**,不是手抄的数。原始数据 `pop-geometry/mp.json`;
  `node pop-geometry/table.js` 重出 `pop-geometry/table.md`(全量四外观表)。
- rpx 取整:8px = 15.38rpx 写 15rpx → 7.8px,22px = 42.3rpx 写 42rpx → 21.8px。误差 ≤ 0.4px,不算差异。

## 原型的一把尺子

| 种类 | 离边 左 / 右 / 下 | 圆角(星尘 / 纸本 / 末世 / 城市) | 内边距 | 关闭钮 | 内容块左右沿 |
|---|---|---|---|---|---|
| 底部卡 `.sh`(tools / bag / map / cast / cluesList / evidence / record / rewards / settings / recap / station / branch) | 8 / 8 / 8(安全区在内边距里) | 34 / 0 / 34 / 22;map 是 `.neutral` 恒 34 | 16 22 30 | 30px,右沿 = 正文右沿(距卡 22),上 29(纸本 26) | 全部 22 / 22,宽 330 |
| 居中弹窗 `.pop`(charCard / hintPop / leaveConfirm) | 30 / 30,竖直居中 | 34 / 0 / 30 / 16 | 26 24 20;城市 24 22 20 30(让出 7px 线路色条) | 32px,右 12 上 12 | 24 / 24(城市 30 / 22) |
| shareCard `.sheet.light` | 0 / 0 / 0 贴底 | 22 22 0 0 | 10 18 34 | 无 | 18 / 18 |
| toast | 居中,下 120 | 18 | 10 16 | — | — |
| 游戏全屏 `.gfull` | 0 / 0 / 0 / 0 | 0 | 0 | 顶栏返回钮 | 0 / 0 |

## 差异与修复

| 弹层 | 原型 | 小程序(修前) | 差异 | 修复 |
|---|---|---|---|---|
| 背包 bag | 离边 8 / 8 / 8,与工具卡同 | `proto-sheet switching` → `.sh--float` 离边 24rpx = 12.5px | 背包比工具卡 / 列表卡每边窄 4.5px,相邻两张卡左右边对不齐 | `.sh--float` 改回 15rpx(原型 `.sh` 8px),测试同步改并注明理由 |
| 所有 proto-sheet(tools / bag / map / cast / clues / evidence / settings / rewards / record) | `.sh__b { scrollbar-width:none }`,左右内边距 22 / 22 | `scroll-view.sh__b` 只靠 `show-scrollbar=false`;开发者工具里竖滚动条仍占位 | 长卡(工具卡、背包)右侧内容区被滚动条吃掉 ~6px:左 22 / 右 ~16 | `.sh__b::-webkit-scrollbar { display:none; width:0 }` |
| 各站奖励 rewards | `listSheet` = 同一张 `.sh`:8 / 34 / 内容 30 | 全站通用 `cy-sheet`:离边 12rpx 外加安全区、圆角 24px、正文边 12.5+16.6 = 29px,自带「×」在左上一行 | 左右边、圆角、底边都和工具卡不同;行没有右侧状态列 | 换成 `list-sheet`(眉标「各站奖励」+ 标题「每站完成，得一枚城印」+ 行 ✓/站序 · 站名 · 奖励 · 右侧状态),list-sheet 加 `r` 列(原型 `.row__r`) |
| 我的游玩记录 record | `listSheet` 同上 | `cy-theme-records` 两张 `cy-sheet`(列表 / 单局卡) | 同上 | 两张都换成 `proto-sheet`(眉标 + 关闭 + 标题由壳画),去掉自带的关闭钮与标题行;`look` 由游玩页传。组件在主题详情页有逐字副本(`pages/topic/components/cy/theme-records`,分包副本门禁要求一致),那里不传 look,得到中性深色原型卡(离边 8、圆角 34) |
| 剧情全文卡 story-sheet | 关闭圆钮右沿 = 正文右沿 | 88rpx 点按区贴内边距,58rpx 圆居中 → 圆的右沿在正文右沿里面 15rpx(8px) | 「×」和下面的段落右边不齐 | `.sts__close { margin-right:-15rpx }`,滚动条同上隐藏 |
| 本局结算单 recap(chapter-flip `.cfs__sheet`) | 离边 8 / 8 / 8,安全区在内边距里;圆角随外观 | `bottom: calc(15rpx + env(safe-area-inset-bottom))`;圆角恒 65rpx | 全面屏上底边比两侧多出 34px;城市 / 纸本圆角不对 | 底边 15rpx,安全区移进 `.cfs__shb` 下内边距;`cf--v-board` 圆角 42rpx、`cf--v-brush` 0;滚动条隐藏 |
| tools / cast / clues / evidence / settings / map | 见上一把尺子 | 一致(≤0.4px) | — | 无需改 |
| charCard / hintPop / leaveConfirm(proto-pop) | 30 / 30;26 24 20;× 12 / 12 | 29.9 / 29.9;26 23.9 19.8;× 12 / 12;城市 24 21.8 19.8 30.2 | — | 无需改 |
| station / branch / shareCard | 原型是底部卡 | 小程序没有对应的底部卡:到站 / 分支在故事流内联,分享走系统分享与离屏画布 | 结构不同,不属于几何 | 不改(列入 still open,归内容车道) |
| toast | 居中,下 120,圆角 18,10 16 | `cy-toast lift` + `proto-rows.wxss` 的外观变量(圆角 35rpx = 18px,17/29rpx) | 一致 | 无需改 |
| 游戏全屏 | 0 / 0 / 0 / 0 | playkit 全屏 | 一致 | 无需改 |

## 同一批卡里的数据缺口

| 现象 | 根因 | 修复 |
|---|---|---|
| 背包三格读数 生命值 / 体力 / 幸运值 显示「—」(原型 5 / 10 / 3) | `proto-bag` 的 `statModel` 用 `Array.isArray(valueRows)`;嵌套数组经页面 → 组件属性转一手可能成类数组对象 `{0:…,1:…}`,被当成空 → 三格全走「这条线没有」的「—」 | `toList()` 把数组 / 类数组都摊成真数组,读数卡、物品、待领取都走它 |
| 「路上的邮票 0 / 0 枚」(应 0 / 8、0 / 11) | 同上:`stampModel` 的 `nodes` 类数组 → `total = 0` | 同上 |
| 背包「还没有线索」常亮、线索 / 任务 / 交换行不出,工具卡「背包与任务」行判不出 | WXML 里 `themeBag.xxx.length`,本项目视图层读不到 `.length`(#148) | `present()` 里算 `themeBag.counts.{items,clues,pendingRows,actionRows,planRows,planMaterials,tradeTargets,tradeRows}`,背包 / 计划列表 / 工具卡改读 counts;奖励预览 `owner.empty` 同理;游玩记录 `_hasRows / _hasVals` |

> 注:如果某条线服务端确实没开生命值 / 幸运值、也没有体力通道,三格仍写「—」—— 那是服务端没有这个数,不编数字。原型的 5 / 10 / 3 是原型本地默认状态。

## Still open

- 游玩工具卡里 `storyThoughts.length`(伏笔行)仍读 `.length`,属故事数据,不在背包读数里;留给 sheetsA。
- 顶栏背包角标 `themeBag.items.length + themeBag.clues.length` 等在故事流顶栏(HUD 车道的文件),这次没动;`themeBag.counts` 已就绪,一行可换。
- station / branch / shareCard 在小程序里不是底部卡(见上表),结构差异归内容车道。
- 案件册 `casebook` 仍是 `cy-sheet`:原型里没有这张卡,未纳入。
- 业主早先规则「带切换的弹层离边 24rpx」与原型 8px 冲突;本次按原型实测统一为 8px(背包与工具卡左右边对齐)。如要恢复 24rpx,改 `components/proto-pop/sheet/index.wxss` 的 `.sh--float` 一行,并同步 `tests/unit/proto-pop-1208.test.js`、`tests/unit/pop-geometry-1208.test.js`。

## 测试

`node --test tests/unit/pop-geometry-1208.test.js` 把每张卡的离边、对称性、圆角、内边距、× 位置钉在上面的原型值上(允差 0.5px),
并覆盖类数组读数 / 邮票、`countsOf`、各站奖励行、WXML 不读 `.length`。

## 全量四外观表

见 `pop-geometry/table.md`(由 `pop-geometry/table.js` 从 `proto.json` / `mp.json` 生成;小程序列是修后的值)。
