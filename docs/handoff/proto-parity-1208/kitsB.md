# proto/kitsB-1208 — 挑战 / 决定 / 营销 15 个玩法 + 整屏玩法外壳

车道:kitsB · 分支 `proto/kitsB-1208`(自 master,已并入 PR #104 / #105 / #110)· 日期 2026-12-08

原型真源:`origin/design/prototype-web` 的 `prototype/web/mp.html`(390×844,默认外观 星尘 / default)。
参考截图在本目录 `kitsB/<原型 key>-<序号>-<状态>.jpg`(47 张,每张 ≤ 60KB),由无头 Chromium 驱动 `tryGame('<key>')` 逐状态截出;
同一批状态的 DOM + 计算样式用来逐值换算(px × 750/390 → rpx)。

> 本车道在云端跑,**没有微信开发者工具**:下面每一行的「修了」都是按原型渲染值改的源码 + 单测 / 门禁,**没有做过小程序侧截图和像素对比**。
> 像素对比(目标 ≤5%)由主车道在 DevTools 里做。

## 外壳(cy-play-stage)

| 状态 | 原型截图 | 差异 | 修复提交 | 仍未完成(原因) |
|---|---|---|---|---|
| 整屏玩法背景 | `kitsB/react-0-wait.jpg`、`kitsB/stopwatch-0-ready.jpg` | 原型 `.gfull` 打开后故事层淡出,后面是外观世界 + 一层本外观的色(星尘 rgba(6,7,12,.38) / 纸本 卡色 88% / 末世 竖向渐变 / 城市 rgba(6,10,22,.5) + 6px 糊);正式是一块不透明的 `--bg` | `3cf10c3c` 台面读玩家页烘好的世界静帧 `worldBg` 垫底 + 逐外观色层 | 世界是静帧,不随手势动(原型整屏时世界还在慢慢飘);没有外观世界的老主题 / 编辑页试玩照旧纯色 |
| 整屏入场 | — (动效) | 原型 `.gfull → .on`:淡入 .45s + scale 1.04 → 1 用 .55s cubic-bezier(.2,.8,.2,1);正式没有整屏入场 | `3cf10c3c` `.st--fullin`(只在入场那两秒挂着) | 退场(原型 `.out` 淡出 + 缩到 .98,500ms)没做:台面由宿主 `wx:if="{{show}}"` 直接摘掉,要做得改宿主的收起时序(不在本车道文件内) |
| 内嵌卡框 | `kitsB/quiet-0-ready.jpg` 等 | 原型内嵌玩法都是一张 `.gk--inline` 卡(20/18 内距、26px 圆角、卡色、星尘虹彩发丝边、右上角种类角标);正式这一框只给了问答 / 推理九种,本车道 8 种内嵌时没有卡框 | `3cf10c3c` `CARD_TYPES` 加 quiethold / compass / shout / typein / journeycheck / coinflip / diceroll / scan;不经 cy-playkit 的检定用 `card-type` / `card-inline` 直给 | — |
| 判对 / 判错反馈 | — (动效,原型 dither.js `ditherWave`) | 原型:彩色有序抖动点阵从刚按下的控件往外扫过整张卡(对 1050ms / 错 红色 520ms),内容同时弹一下(弹簧);正式只有卡外那圈发丝边 | `fe0e81ee` `utils/dither-wave.js` + 台面 2D 画布,经 `stage.ring(bad)` 触发;弹簧采样成 `this.animate` 关键帧 | 文字的彩色错位重影(原型 `dchroma`,text-shadow 关键帧)没做:不能加 @keyframes,`this.animate` 也不支持 text-shadow |

## 安静挑战 quiet → playkit-quiethold

| 状态 | 原型截图 | 差异 | 修复 | 仍未完成(原因) |
|---|---|---|---|---|
| 就绪 | `kitsB/quiet-0-ready.jpg` | 眉标没让出角标、没有 16px 最小高、字距不对;题目右侧没留 30px;「开始」32rpx(原型 14px)且写死星尘光晕 / 圆角 | 眉标 flex + min-height 31rpx + 右留 85rpx + .04em;题目右留 58rpx;按钮走 `--cy-type-body` / `--gk-btn-r` / `--gk-sel-sh` | 整屏时题目仍是 18px 而不是 22px(字号契约只认直接写 `var(--cy-…)`) |
| 进行中 | `kitsB/quiet-1-running.jpg` | 「开始」消失时把 18px 的 `.acts` 间距一起带走,下面那句跳得比原型多 | 按钮放进常驻的 `.qt__acts` 行 | — |
| 完成 | `kitsB/quiet-2-done.jpg` | 正式是台面的绿色判定屏 +「通过」章;原型是点阵勾 +「够安静」+ 继续,内嵌 750ms 后收成一条 | 结果行(cy-gk-mark + 一句 + 继续)+ 内嵌收拢 + `stage.ring(false)` | 卡外一圈绿闪(原型 gkFlash)没做;卡高直接收,不滑 |
| 太吵(原型没有失败态) | — | 正式是判定屏「失败」 | 红叉 +「太吵了，再来一次」2.2s 淡出,重触感,`stage.ring(true)`,「开始」留着重试 | 这句文案是本车道写的(原型这里不会失败) |

## 喊一嗓子 shout → playkit-shout

| 状态 | 原型截图 | 差异 | 修复 | 仍未完成(原因) |
|---|---|---|---|---|
| 待机 | `kitsB/shout-0-idle.jpg` | 眉标 / 题目同上 | 同上 | 圆钮文案仍是「开始 / 准备中 / 喊！」不是「按住喊」:真机是点一下开局、只认麦克风读数(单测钉住);「需要麦克风；别对着人喊…」保留 |
| 喊着 | `kitsB/shout-1-holding.jpg` | 尺寸 / 按压缩放未发现差异 | — | — |
| 完成 | `kitsB/shout-2-done.jpg` | 判定屏而不是结果行 | 结果行「够响！」+ 继续,内嵌收成「喊满 N 秒」,`stage.ring(false)` | 同安静;整屏赢了以后圆钮仍可再来(既有重试合同) |

## 输入挑战 typeIn → playkit-typein(只动非终端分支)

| 状态 | 原型截图 | 差异 | 修复 | 仍未完成(原因) |
|---|---|---|---|---|
| 就绪 | `kitsB/typeIn-0-ready.jpg` | 开局前只有一句提示和「开始」,原型一上来就有输入框和满格条;输入框底色用了 `--gk-tile`(原型是墨色 8% + 顶高光);时间出了两遍(台面「限时」行 + 自己的条) | 输入框和满条一开始就在(开局前禁用);输入框 `rgba(--gk-ink-rgb,.08)` + `--gk-opt-sh`;台面限时行经 `self-result` 收起(截止仍归台面) | 「开始」、提示行和 3-2-1 还在(要等服务端开局),原型是立刻开始 |
| 打偏 | `kitsB/typeIn-1-err.jpg` | 红内描边已一致 | — | — |
| 完成 | `kitsB/typeIn-2-done.jpg` | 判定屏 + 绿字「一字不差」 | 结果行「一字不差」+ 继续,内嵌收成「输入完成」 | 同上 |
| 超时(原型 `api.bad('超时了')`) | — | 判定屏「时间到」 | 红叉 +「超时了」2.2s 淡出 | 打错(非超时)仍是原来的提示行 + 台面闪红,没有红叉行 |

## 计步挑战 steps → playkit-steps(重写)

| 状态 | 原型截图 | 差异 | 修复 | 仍未完成(原因) |
|---|---|---|---|---|
| 走着 | `kitsB/steps-0-walking.jpg` | 整个还是旧 Figma 半屏(cy-sheet、图标步骤行、分段环、碳减排行、绿按钮) | 改走 cy-play-stage:眉标「计步挑战」、题目、385rpx 双半环(数字 + 「/ N 步」)、居中「以微信运动的步数为准」;「刷新步数」留作次级按钮;进 `CARD_TYPES`;删 body.wxml | ⚠️ 线上服务端的 steps 段实际映射到 `walk` 组件(`playkit-view.js`),`playkit-steps` 只有 mock / 截图矩阵走得到;`playkit-walk` 12-07 已有环的移植,本次没动,它不在卡框名单里、也没有结果行 |
| 走够 | `kitsB/steps-1-done.jpg` | 没有结果态 | 达标:点阵勾 +「走够了」+ 继续,内嵌 750ms 后收成「N 步」,`stage.ring(false)` | 同上 |

