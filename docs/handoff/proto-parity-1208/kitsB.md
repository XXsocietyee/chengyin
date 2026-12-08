# proto/kitsB-1208 — 挑战 / 决定 / 营销 15 个玩法 + 整屏玩法外壳

车道:kitsB · 分支 `proto/kitsB-1208`(第 2 轮已并入 master `9efec70d`,含 PR #112 = Cursor #94–#111)· 日期 2026-12-08

**进度:15 / 15 个玩法都过了一遍并改了源码**(计步 steps、变色就点 react、弹球 shake、安静 quiet、罗盘 compass、喊一嗓子 shout、倒计时 countdown、精准停表 stopwatch、拍照审核 photoCheck、拍照打卡 qaShot、D20 检定 check、输入 typeIn、硬币 coin、骰子 dice、扫码 scan)+ 整屏外壳。
其中 qaShot 只换了「审核中」那一层(它的屏在 kitsA 的 `playkit-qa` 里,见该节);每个玩法没搬完的地方都写在各表最后一列和文末「仍未完成」里。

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

## 拍照审核 / 拍照打卡 photoCheck · qaShot → playkit-photocheck

原型的「审核中」不是从底往上涨的水面:是从刚按下的「提交」往外长的一个圆(`clip-path: circle(0 → 160%)`,.95s cubic-bezier(.3,.7,.2,1),18px 糊,不透明度 .9)+ 点纹 + 转圈「审核中」,退场 .6s 淡出 + 一圈扩散环。照这个搬的。

| 状态 | 原型截图 | 差异 | 修复 | 仍未完成(原因) |
|---|---|---|---|---|
| 打开 | `kitsB/photoCheck-0-viewfinder.jpg` | 取景卡用一条 CSS 贝塞尔落下,还被台面整屏入场一起淡入缩放;背景不淡入 | `pop.wxs` 按原型弹簧(210 / 19,−105% → 0)落下;遮罩 `.pc__dim` .35s 淡入;台面底透明、世界图不垫 | — |
| 关闭 | — | 立刻关,没有退场 | 卡 .36s 滑回 −105%,遮罩淡出,380ms 后才发 close(内嵌 / 减弱动态仍立即) | — |
| 取景 | `kitsB/photoCheck-0-viewfinder.jpg`、`kitsB/qaShot-0-viewfinder.jpg` | 版式已一致;取景角 / 标签 / 题目是 #F8F8F8(原型 #fff),要求那句是白 .82(原型 `--gk-mute`),卡高了 2px,关闭图标 44rpx(原型 22px) | 逐项改;量得卡 [14,96.1,361.9,470.1] 对 [14,96,362,470],快门 71.8 / 56.2 对 72 / 56 | 「跳过拍照」只在记录型站点、相机被拒后出现(服务端对审核站没有跳过,单测钉住);空闲时是相机占位图标不是实时画面(合同要求没有 frameUrl 时快门走 `wx.chooseMedia`);关闭钮 88rpx(触控下限)对 44px |
| 按压 | — | 按下只是变淡 | 快门 / 从相册选 / 重拍 / 提交 / 跳过 / 继续按原型弹簧挤一下(k520 c30,松手 k300 c11) | — |
| 已拍下 | `kitsB/photoCheck-1-taken.jpg` | 没有拍下那一下的闪(原型 pvSnap 亮度 2.2 → 1、1.08 → 1,.45s),没有触感 | `pop.wxs` snap + 轻触感;按钮字号走 `--cy-type-body` | — |
| 提交后、判定前 | `kitsB/photoCheck-2-washing.jpg` | 上传时底栏退回快门 + 相册,还能再拍一张 | 新增 `sending` 态:重拍 + 提交留着、.55 不可点 | 绿色那一层要等页面置 `judging`(上传完)才起;上传中是页面自己的「正在上传」 |
| 审核中 | `kitsB/photoCheck-2-washing.jpg`、`kitsB/photoCheck-3-washing2.jpg` | 一块平绿从底弹上来,没有糊、点纹、转圈,字是深色 | `wash.wxs` 加 `data-mode="circle"` 分支 + 原型值的 CSS;照片在下面糊并放大 1.25 | 转圈用一条 80s 线性过渡(100 圈)代替关键帧;内嵌没有这一层 |
| 结果 | `kitsB/photoCheck-4-result.jpg` | 标题是绿的、记号是平图标、间距少 8px,没有通过的触感 / 波 | 标题墨色 18/700 靠左,记号换共用点阵勾,触感 + `stage.ring(false)`;量得继续 [21.8,766,346.3,49.9] 对 [22,766,346,50] | 文案仍是服务端那几句(「这张过了」等),没换成原型的「通过审核，照片收进证据卡」:信任边界单测钉住,且这里的证据卡是文字卡 |

`playkit-qa` 的拍照模式(别的车道的文件,没动)与原型 qaShot 仍有差:取景框是流里 40vh、没有落下的卡和弹簧、取景角是圆角描边、没有关闭钮和题目叠字、拍完直接交(没有重拍 / 提交一步)、绿层还是旧的从底往上。要换:给它的 `.pcw` 加 `data-mode="circle"` 和三个子节点,拷 `playkit-photocheck/index.wxss` 里的 `.pcw*`。

## D20 三档难度 check → playkit-journey-check · 掷骰子 dice → playkit-diceroll · utils/d20-renderer.js

渲染器:与原型画布逐像素比过(无头 Chromium 里把 `d20-renderer.js` 和 `dice3d.js` 画到同尺寸画布)。D20 修了一个面朝向的错(顶点反转后才取 up,一半的面转了 120°:停在 20 时邻面读成 18/15/19,原型是 15/19/18);修后静止最大通道差 3、落定面差 1。D6 本来就一致(差 0)。相机 / 光 / 描边 / 影子 / 数字字重 / 蓄力抖动 / 滚 220π ms / 落定 1150ms 等常数逐项读过,与原型相同;**没有逐帧比动画中途**。落地那一下的压扁改成原型弹簧(k300 c11)采样的 `this.animate` 关键帧。

| 状态 | 原型截图 | 差异 | 修复 | 仍未完成(原因) |
|---|---|---|---|---|
| 检定 就绪 | `kitsB/check-0-ready.jpg` | 内嵌没有卡框、没有眉标;块之间多 24rpx 间距;掷骰钮是 112rpx 的旧钮;灰字读的是故事氛围色 | journey-check 加 `inline`,给台面 `card-type` / `card-inline`;眉标「D20 三档难度」;`gap:0` 后各块与原型差 ≤1.3px;内嵌钮 96rpx 胶囊;字色走 `--gk-ink` / `--gk-mute` | 没有题目行(「翻过这道矮墙？」):遭遇数据没给组件标题;原型三档都显示 DC、掷前就有 DC 刻度、有幸运值行 —— 服务端只在回执里给 DC 和幸运,档位是作者定死的;钮字 16.6px 对 15.5px |
| 检定 摇 / 滚 | `kitsB/check-1-rolling.jpg`、`kitsB/check-2-rolling2.jpg` | 按住时没有触感;D20 面朝向 | 按住轻触感;渲染器修正 | — |
| 检定 落定 | — | 明细写成「骰面 19 · 敏捷 +2」;压扁是贝塞尔近似;大失败没有抖;大成功光晕是静的 | 「骰面 19 + 敏捷 2 = 21 ≥ DC 12」;弹簧压扁;大失败抖 500ms;光晕 1.5s 呼吸一次 | 成败色仍是状态绿 / 红(既有业主规则);光晕只呼吸一个来回 |
| 检定 结果 | `kitsB/check-3-result.jpg` | 大字「过线了 / 没过线」+ 旧按钮 | 内嵌收成 眉标 +「D20 21」/「D20 失败」+ 点阵勾 + 一句 + 继续;判定圈 + 点阵波;失败只有一句不出叉(原型 inPlace) | — |
| 骰子 就绪 | `kitsB/dice-0-ready.jpg` | 内嵌在卡里又画了一层底和圆角;没有眉标;钮 112rpx | 底透明;眉标「掷骰子」;96rpx 胶囊;各块与原型差 ≤1.3px | — |
| 骰子 滚 | `kitsB/dice-1-rolling.jpg`、`kitsB/dice-2-rolling2.jpg` | 扔出去没有触感;压扁近似 | 轻触感;弹簧压扁 | — |
| 骰子 结果 | `kitsB/dice-3-result.jpg` | 落定后任务文字压在点数下,没有结果行和继续 | 落定只显点数,520ms 后 触感 + 点阵勾 +「掷到 n：任务」+ 继续 + 判定圈;内嵌再 750ms 收成一条 | 骰子里的 D20 自定 DC 模式不在参考状态里,只吃到共用部分 |

共享文件挂钩:`pages/play/index.wxml` 故事流里的 `<cy-playkit-journey-check>` 加了 `inline="{{true}}"`(一行)。
卡宽 348px 对原型 358px(页面 40rpx 边距,不在本车道);组件内眉标没有逐外观的字距(纸本 .24em 等,那些选择器在台面样式里)。

## 抛硬币 coin → playkit-coinflip · 罗盘指向 compass → playkit-compass · 扫码参与 scan → playkit-scan

三个的根都换成 `.gk`(内嵌透明、0 内距,卡框归台面),眉标 `.gk__k` 让出角标,按钮是流里的 `.sbtn2.pri`(不再有贴底的 `.g-btn`),结果走 `utils/gk-result.js` + 点阵勾 + 继续 + `stage.ring(false)`。
共享文件挂钩:`pages/play/index.js` 「玩法就绪 900ms 后自动接着走」的排除名单加了 compass / scan / quiethold / shout / typein / steps / diceroll(一行)—— 否则新的结果行和「继续」只露 0.9 秒。

| 状态 | 原型截图 | 差异 | 修复 | 仍未完成(原因) |
|---|---|---|---|---|
| 硬币 就绪 | `kitsB/coin-0-ready.jpg` | 没有眉标「抛硬币」;根在卡里又有内距和黑底;按钮是 112rpx 旧钮;画布材质把 `--gk-on` 当底色 | 眉标 + 题目;根透明;`.acts > .sbtn2.pri` 96rpx;画布读 `--lk-ink / --lk-bg / --lk-a` | 大字 56rpx(29px)对原型 26px(没有 50rpx 档,字号基线钉住);卡高 500.9 对 492.7px |
| 硬币 翻 | `kitsB/coin-1-flipping.jpg`、`kitsB/coin-2-flipping2.jpg` | 按下没有触感;禁用钮是描边 | 轻触感;「翻着…」.55 不带光晕 | 翻转曲线 / 2200ms / 6–8 圈 / 弧线 / 影子在 `d20-renderer.js` 里本来就与原型相同(只在浏览器里渲染确认过) |
| 硬币 结果 | `kitsB/coin-3-result.jpg` | 落地就震;两行说明又回来;没有勾、一句、继续;压扁是贝塞尔 | 落地只压扁(原型弹簧)+ 落字;520ms 后 触感 + 点阵勾 +「正面：…」+ 继续 + 判定圈;内嵌 750ms 后收成一条。哪一面只来自服务端 FLIP_COIN | 已有结果时重开仍会闪一下绿;收拢后 267.3 对 265.2px |
| 罗盘 未对准 | `kitsB/compass-0-off.jpg` | 眉标字距 .12em、题目 22px/600;间距翻倍;「开始」是贴底旧钮 | `.gk__k` / `.gk__t` 18px/700;间距按原型折叠后的值;「开始」进 `.cp__btns` 那一行 | **没有「◀ 左转 / 右转 ▶」**:原型里它们顶替传感器;真机上手拨的朝向交上去等于伪造读数给服务端判。按钮路径是「开始 / 再试一次」+ 服务端给了 canSkip 后的「已经看到它了」 |
| 罗盘 对准 | `kitsB/compass-1-on.jpg` | 外壳以外没有差异(表盘 240.2px、目标点、副行位置与原型一致) | — | 副行 14.56px 对 13.5px(最近的字号档) |
| 罗盘 完成 | `kitsB/compass-2-done.jpg` | 绿字「已对准」+ 一句,没有继续 | 结果行:勾 +「对准了，就是这个方向」+ 继续,收成「罗盘对准」 | 结果行等服务端的 `done`,不是本地保持满 3 秒就出(中间显示「这次的方向交上去了」) |
| 扫码 就绪 | `kitsB/scan-0-ready.jpg` | 根是带间距的 `.g-col`;题目 22px/600;框圆角跟 `--gk-r`、底是墨色 10% | 框 423rpx / 46rpx 圆角 / `--gk-tile`;按钮行在下 35rpx;卡 423.1 对 420.4px | 按钮下那句信任说明(`matchNote`)保留(既有合同,原型没有);显形 / AR 分支没动 |
| 扫码 扫描中 | `kitsB/scan-1-scanning.jpg` | 禁用钮还带光晕 | .55、无光晕 | 原型扫描线 1.2s 扫完弹回顶部,这里停在底部 |
| 扫码 结果 | `kitsB/scan-2-result.jpg` | 勾是图标;内嵌没有继续;回执到了没有触感 / 判定圈 | `.gres` 行:点阵勾 + 回复(或语音泡 / 图)+ 继续;本次扫的回执才震 + 圈;收成「扫码」 | — |

## 整屏四个:变色就点 react → playkit-reaction · 弹球 shake → playkit-ballshake · 倒计时 countdown → playkit-countdown · 精准停表 stopwatch → playkit-stopwatch

共同:赢了不再盖整屏判定屏,出原型结果行(点阵勾 56px + 一句 + 50px「继续」),台面仍记判定 / 触感 / 角标填满 / 点阵波;可重试的失手是红叉 + 一句 2.2s 淡出 + 重触感 + 红波;按压按原型弹簧比例(宽控件 .975×.96,小控件 .93×.9);胶囊按钮圆角 / 光晕跟外观变量。
没有原型状态的终局失败(反应没达标、停表次数用完、弹球超时)仍是台面的失败屏。
顶栏(台面):返回钮换成墨色 8% 底 + 14px 糊;右边写玩法名(原型 `.tophd__t`),右上角 32px 种类角标;这四个玩法不再叠「第 N 站 + 章名」抬头。返回钮 88rpx(触控下限)对原型 44px;内容起点 106 对 104px。

| 状态 | 原型截图 | 差异 | 修复 | 仍未完成(原因) |
|---|---|---|---|---|
| 反应 等 | `kitsB/react-0-wait.jpg` | 版式已一致(色块 346×300,y 503.9 对 504);按压只变淡;色块下多一行「1/3 轮」 | 弹簧按压;轮次不再上屏 | 保留:点一下才开局(服务端 start 挂在这一下)、随机等待 1.4–4.2s(原型 0.9–2.7s,恢复单测写死)、色块字 22.9px 对 24px |
| 反应 变色 | `kitsB/react-1-go.jpg` | 无 | — | — |
| 反应 读数 | `kitsB/react-2-ms.jpg` | 最后显示的是最好成绩(原型是最后一轮);数字和单位间距;每轮都震 | 留最后一轮的毫秒;间距 .27em;去掉每轮触感 | 读数那 900ms 里再点会提前开下一轮(原型忽略) |
| 反应 抢跑 | `kitsB/react-3-early.jpg` | 「太早了」写在色块上 900ms | 红叉行 + 重触感 + 红波,色块立刻回到「等它变色…」;量得色块 y 386.2 对 386.8 | — |
| 弹球 玩 | `kitsB/shake-0-play.jpg` | 场地 / 方向键已一致(320×400,y 305.6 对 307.1);箭头偏小;「开始」是 112rpx 白钮 | 箭头放大;弹簧按压;「开始」改 50px 胶囊;球的渐变 | 保留:物理(无默认重力、.98 反弹)及其单测、开始 / 校准 / 跳过;场地边是随圆角的内描边(原型画布描边在圆角处被裁) |
| 弹球 撞够 | `kitsB/shake-1-done.jpg` | 判定屏「撞满了」;不滚到结果 | 结果行「撞够了 N 次」+ 继续;内容高过屏时停在底部 | 赢了球就停(原型还在动);队伍共享挑战仍是旧判定屏 |
| 倒计时 烧着 | `kitsB/countdown-0-burning.jpg` | 灯已一致(120×190);按钮字 32rpx(原型 14px);光晕写死;油位比钟慢一整秒 | 字号 / 光晕 / 圆角走变量;每跳把下一秒的油位交给 1s 线性过渡 | 按钮流程不变(开始 → 计时中 → 再来一次):服务端只认「到点了」,原型的「找到了 / 油烧完判负」合同没有;星尘专有的灯背景糊 16px 没搬;数字 43.7px 对 40px |
| 倒计时 到点 | `kitsB/countdown-1-found.jpg` | 只有一行字 | 结果行:勾 + 商家那句(没写就「时间到」)+ 继续 + 点阵波;各块与原型差 <1px | 「时间到」是本车道的兜底文案 |
| 停表 就绪 | `kitsB/stopwatch-0-ready.jpg` | 除字号档外已一致;按压只有 .96 | 按压 .893×.864;字距 -.03em | 读数 68.6px 对 72px(最近的字号档),读数低约 2.4px、圆钮高约 1.3px |
| 停表 跑 | `kitsB/stopwatch-1-running.jpg` | 无 | — | — |
| 停表 藏数 | `kitsB/stopwatch-2-blind.jpg` | 模糊是瞬间切的(原型 filter .3s) | 清晰 / 模糊两层叠着,.3s 换不透明度 | 星尘专有的读数背景糊没搬 |
| 停表 没停准 | `kitsB/stopwatch-3-missed.jpg` | 一行「早 2.400 秒 · 允许差…」,没有叉、不淡出 | 红叉行「差了 X.XX 秒」2.2s 淡出 + 重触感 + 红波,按钮「再来一次」 | 那行后面仍带「· 允许差 ±N 秒」(原型没有) |

play-countin(3-2-1)/ play-calibrate(传感器校准)原型里没有对应物,没动:换成外观色需要一个保证不透明的外观变量,现在没有。

## 第 2 轮(ROUND2-kits.md · AUDIT §3–§4)

| 项 | 原型 / 审计 | 之前 | 现在 | 仍未完成 |
|---|---|---|---|---|
| 判对触感 | games.js:74 `[15,40,25]` 一次 | 台面 `win` 震一下 + 玩法自己再震一下(安静 / 喊 / 罗盘 / 计步 / 倒计时 / 走路各两三下) | 新增 `utils/judge-haptic.js`:一下轻的,55ms 后一下稍重的(`wx.vibrateShort` 定时串起来,经 `motion.haptic`,减少动态不震);按极性去重(判对 1.2s 内只出一次)。台面 `win` 和本车道玩法都走它,台面里不再有别的触感 | `utils/gk-result.js` 归 kitsA,没动:硬币 / 扫码 / 罗盘的结果行经它震,在 kitsA 把它改成图案之前是单下 medium;页面 `onComplete` 那两下(pages/play/index.js:8142)归 read |
| 判错触感 | games.js:77 `60` 一次 | 台面 `fail` medium | `judgeHaptic.bad` 一下 heavy(300ms 去重);变色就点抢跑、停表没停准同 | `mistake-cooldown.js` 那下轻的归 kitsA |
| 检定 | dice3d.js:305 按住 8、:317 掷出 20、:340 没过线还能重掷 40、结算 = api.ok | 落地按成败震;点「接受结果」震 | 按住轻、掷出 / 重掷 medium、落地不震;只有「没过线且还能重掷」一下 heavy;结算回执到了出判对图案 | :276 选档那下没有对应:档位是作者定的,玩家不选 |
| 骰子 / 硬币 | 点下去 `vibrate(20)`,落地不震 | 点下去 light + 落地再震 | 点下去 medium,落地只压扁;520ms 后结果行出判对图案 | — |
| 拍照快门 | games.js:220 拍下那一下 | (第 1 轮已改)拍下轻震,提交不震 | 判过那一下改走判对图案 | — |
| AU-B9 加速度计 | — | 提示充能(play-help-panel.js)和留白仪式(index.js)各自 `start / stopAccelerometer`,收起时把摇球 / 硬币 / 骰子的传感器一起关掉 | 两处都改成 `utils/play-shake.js` 的 `holdAccelerometer`(引用计数,读数只给最上面的持有者) | — |
| AU-B7 物理返回 | — | 整屏玩法开着时安卓返回 / iOS 侧滑直接退出游玩页 | `pages/play/index.wxml` 加一行 `cy-back-guard`(整屏玩法或整屏检定开着时挂),返回 = 玩法左上角的「退出」(`onGameStageBack`) | 守卫挂着时页面自己 `wx.navigateBack` 要先 `releaseNativeBackGuards`(现有调用点没有在玩法开着时退页的);编辑页试玩没挂(那一页有自己的 page-container) |
| 答对记号读 look_json.answer | AU-X1 | 选项尾标的形状变量只按 `.look--<外观>` | `pages/play/flow.wxss` 加 `.look-answer--*` 四行(作者单独设了就盖过外观,与 `themeLook.skinOf(look,'answer')` 同值);结果行的点阵勾(`cy-gk-mark`)经 `utils/answer-skin.js` 读同一个值:没单独设 = 原型那枚圆,设了换形(流星 圆 + 光 / 印章 斜方章 / 雨滴 / 电线),判定色不变 | 四种形状原型游戏里没有(原型游戏的勾各外观同一枚),是按编辑页样张的说法画的,**没有参考截图可比** |
| qaShot 审核中 | games.css `.gwash` | 从底往上涨的平绿 | `playkit-qa` 的 `.pcw` 换成与拍照审核同一层(圆 + 点纹 + 转圈,`wash.wxs` circle 档) | qaShot 其余差异见「拍照审核」节末 |

并入 master 后的门禁修补:`死数据字段门禁`红了 4 条(反应 `sub`、停表 `dev` / `left` 只进读屏标签,拍照 `snapMs` 只进 data-*)—— 前三个挪到实例字段,`snapMs` 改由 `washed` 推出。

## 动了别的车道的文件

| 文件 | 改了什么 | 为什么 |
|---|---|---|
| `pages/play/index.wxml` | `<cy-playkit-journey-check>` 加 `inline`(第 1 轮);加一行 `cy-back-guard`(AU-B7) | 指派给本车道的审计项 |
| `pages/play/index.js` | 自动接着走的排除名单(第 1 轮);`onGameStageBack`;留白仪式改 `holdAccelerometer` | 同上 / AU-B9 |
| `pages/play/utils/play-help-panel.js` | 提示充能改 `holdAccelerometer` | AU-B9 |
| `pages/play/flow.wxss` | `.look-answer--*` 四行 | 答对记号读 look_json.answer |
| `pages/playkit/components/playkit-qa/index.{wxml,wxss}` | 只换 `.pcw` 那一层 | qaShot 审核中(kitsA 的文件,和它的改动可能要手工合一下) |
| `pages/playkit/components/playkit-shout`(本车道) | `rm` → `reducedMotion` | 入场动效合同要求根上是 `reducedMotion ? 'pk--reduced'` |

没有动 `utils/gk-result.js`、`play-verdict`、`mistake-cooldown.js`(kitsA)。

## 仍未完成(汇总)

1. **没有小程序侧截图 / 像素对比**:云端没有微信开发者工具,以上都是按原型渲染值改源码 + 单测 / 门禁;≤5% 要主车道在 DevTools 里量。
2. **合同不同、没法照搬的**:倒计时(原型「找到了」/ 烧完判负,服务端只认到点);罗盘没有「◀ 左转 / 右转 ▶」(会变成伪造读数);喊一嗓子不是「按住喊」(只认麦克风);检定三档由作者定、掷前不显示 DC 和幸运值;拍照结果文案是服务端那几句;反应 / 弹球 / 停表 / 输入开局要等服务端开局(多一步「开始」或 3-2-1)。
3. **动效缺口**:整屏退场(淡出 + 缩到 .98,500ms)没做(台面由宿主 `wx:if` 直接摘);整屏时世界是静帧;判定时文字的彩色错位重影(text-shadow 关键帧,不能加 @keyframes);内嵌收卡不滑高(不过渡 height);扫码线停在底部不弹回;审核中的转圈是一条 80s 线性过渡。
4. **qaShot**:取景卡落下 / 重拍 + 提交两步 / 关闭钮 / 题目叠字仍是 `playkit-qa` 的旧版式(kitsA 的文件,本车道只换了绿层)。
5. **计步**:线上 steps 段实际渲染的是 `playkit-walk`;`playkit-steps` 按原型重写了但线上走不到,`playkit-walk` 没有卡框和结果行。
6. **字号**:原型的 26px / 13.5px / 15.5px 等没有对应的全站字号档,取了最近一档(字号契约只认 `var(--cy-type-*)`)。
7. **包体积**:见下。

## 验证(第 2 轮,并入 master 与远端后的最终树)

| 检查 | 结果 |
|---|---|
| `npm run lint` | 通过 |
| `bash chengyinhub-xcx/scripts/ds-hardcode-gate.sh --ci` | 通过 |
| `bash ci/xcx-check.sh` | 通过(小程序静态门:通过) |
| `npm run test:unit` | 19892 项:19890 过,**1 挂**(见下),其余 1 项为跳过 |
| 新增单测 | `tests/unit/kitsB-round2-1208.test.js` 13 项全过 |

**挂的那 1 项**:`play-package-split-guard` 的「预下载合计 est < 2MB」—— `pages/topic/index/index` 预下载 `subpackageMember`(1279KB)+ `subpackagePlaykit`,master 上合计 2012KB,只剩 36KB 余量;本车道给 playkit 加了 56KB(预算是 +150KB)后是 2068KB ≥ 2048KB。
这是本车道的预算和这条预下载上限互相打架,不是 A3 那条已知红。没有改 `app.json` 的 preloadRule(共享文件、要主车道定):要么主题详情页不再预下载 playkit / member 其中一个,要么 playkit 再拆。kitsA 往 playkit 加东西后会更超。
简报里说的 A3「全部包合计」在这次跑里没有红。

## 包体积(`scripts/lib/package-graph.js` estimate,相对 master `9efec70d`)

| 包 | master | 本分支 | 差 |
|---|---|---|---|
| MAIN | 1,974,675 | 1,974,675 | 0 |
| pages/play | 1,941,641 | 1,941,839 | +0.2KB |
| pages/playkit | 750,780 | 808,251 | **+56.1KB**(预算 +150KB) |

没有新增图片进包(`assets/xfer-20261208/kitsB/` 为空,不需要 OSS 清单);没有新 @keyframes、没有新页面 / 路由;没有改 `scripts/baselines/package-size.json`。

## 第 3 轮(lead `FEEDBACK-games-r1.md`,DevTools 首批结果:steps 16.5%、react 37.8%)

| 反馈 | 查到的原因 | 改了什么 | 仍未完成 |
|---|---|---|---|
| 呈现方式要跟原型 `modeOf`(整屏 / 弹窗 / 内嵌) | 游玩页本来就按同一张表分(`story-kit-card.js` 的 `KIT_FULLSCREEN_FROM_CARD` = 原型 `KIT_FULL`);是截图脚本 `_shot_states.js` 把每个玩法都 `present:'full'` 塞进整屏外壳 | `scripts/_shot_states.js` 加 `gameMount(kit)`:用游玩页真实的 `playKitState` 判 —— 整屏 / 弹窗那批进 `#playKit`,其余在正文末尾补一段 `kind:'kit'` 由故事流里的内嵌 `cy-playkit` 渲染并滚到它。本车道 15 个里:整屏 = react / shake / countdown / stopwatch,其余 11 个内嵌 | **驱动那几行没在 DevTools 里跑过**(云端没有),只有纯函数单测;kitsA 的 sort / music 等也会跟着变成内嵌 |
| react 打开停在「点一下开始」 | 线上要点第一下才开表 | `playkit-reaction` 打开就 `_arm()`(红「等它变色…」→ 自己转绿),开表事件仍只报一次;切后台回来仍是「点一下开始」。新增属性 `autoArm`(默认开) | 原型参考图里的绿「点！」是截图时刻碰巧已变绿,不是初始态;等待时长仍是 1.4–4.2s(原型 0.9–2.7s),截图时落在红还是绿看时机 |
| steps 16.5% | 线上计步段下发的是 `walk`(整屏「同步微信运动」),原型是正文里的一张环形卡 | 分发器:`walk` 在内嵌、目标已锁、没有读失败 / 跳过时改画 `cy-playkit-steps`(原型那张卡,带卡框);其余情况仍是 `playkit-walk` | 原型参考图是走够后的「走够了 + 继续」(演示会自己走),这边起始态是 426 / 600 的环 |
| 题面跟原型演示数据对不上 | 夹具没给题目,落到构造器默认眉题(「变绿就点」「撞够 30 次」「别出声」等) | 夹具补 react / shake / quiet / compass / shout / stopwatch / dice 的原型题目 | — |
| 四个外观逐个对 | 看了 15 个玩法 × 4 外观的原型参考图:卡色 / 按钮 / 圆角已由 `gk-looks.wxss` 变量覆盖;缺的是本车道自带眉标类没吃到逐外观的眉标处理,以及末世 / 城市的等宽读数 | 9 个玩法的眉标(`xx__k`)读 `--gk-k-case / -mark / -font / -ls`(末世大写 + 等宽 + .12em,城市前置小方块);停表读数、计步 / 安静环里的数字读 `--gk-num-font`;`gk-looks.wxss` 加两行变量 | **只对了原型参考图,没有小程序侧截图可比**;末世卡顶的斜纹条、城市卡顶的亮线是否已由卡框画出没法在这里确认 |

验证(本轮最终树):`npm run lint` 过;`ds-hardcode-gate.sh --ci` 过;`ci/xcx-check.sh` 过;`npm run test:unit` 19910 项,19908 过、1 跳过、1 挂(仍是上面那条预下载合计)。

## 第 4 轮(lead:并入 master、把三条红修绿)

- 并入 master `4c276540`(theme #122 / gates #121 / xmas #119)。唯一冲突在 `pages/play/flow.wxss`:theme 车道也加了 `look-answer--*` 四行(带 `.play` 前缀),取它那一份,本车道的四行撤掉。
- **预下载合计(原来挂的那条)**:`app.json` 里主题详情页 `pages/topic/index/index` 的预下载从 `[subpackageMember, subpackagePlaykit]` 改成 `[subpackageMember]`。原因:member 1279KB + playkit 790KB 过了微信单页预下载 2MB 上限,靠瘦身补不回来(还要再减约 21KB)。影响:从主题详情直接进游玩页时,玩法分包改由游玩页自己预下载(那一页本来就有 `network: all` 的规则),第一次打开玩法可能晚一点下载完。`startup-perf-guard` / `play-package-split-guard` 两条钉住旧规则的断言按新规则改了并写了理由。**这是共享文件里的产品取舍,不同意就把这一行和两条断言改回去(那条预下载测试会再红)。**
- **A3 全部包合计**:把拍照审核 / 拍照打卡各一份的绿色水圈样式收成 `style/wash-circle.wxss`,九个玩法各一份的眉标规则收成 `style/gk-eyebrow.wxss`,合计回到棘轮以内;没有改 `scripts/baselines/package-size.json`。
- **Mini program static checks**:它红只是因为上面两条单测;现在随之转绿。

验证(最终树):`npm run lint` 过;`ds-hardcode-gate.sh --ci` 过;`ci/xcx-check.sh` 过;`npm run test:unit` 19924 项,19923 过、1 跳过、**0 挂**。

## 第 5 轮(coordinator:并入 master、把包体积瘦回棘轮内)

并入 master `4c9e63d4`(pop #123 / read #118 等),无冲突。**A3 仍然红,而且靠本车道瘦身到不了绿**,账如下(`package-graph.js` estimate):

| | 全部包 est 合计 | 相对棘轮 17896.1KB |
|---|---|---|
| master `4c9e63d4` 自己 | 17891.6KB | 只剩 4.5KB |
| 本分支 | 17945.4KB | 超 49.3KB |
| 本车道净增 | +53.8KB(pages/playkit 752,070 → 807,337;预算 +150KB) | — |

要绿,本车道的净增得压到 4.5KB 以内,也就是把移植撤掉九成以上。增量摊在约 45 个文件里,最大的单项是:拍照取景卡的弹簧(`pop.wxs` 3.9KB)、判定点阵波(`dither-wave.js` 3.5KB)、台面(`play-stage` js + wxss 4.2KB)、检定(4.7KB)、计步卡(4.5KB)、绿色水圈(1.9KB),其余每个文件 0.5–2KB,都是原型对齐的实际代码,没有可丢的资源文件(`--unreached` 列出的那几张图在主包、由首页按 key 拼路径在用)。

这一轮能做的都做了:
- 重复样式已在第 4 轮收成共享文件(水圈、眉标);
- 撤掉第 2 轮自己画的「结果行点阵勾四种外形」(`utils/answer-skin.js` + `gk-mark` 的四条规则,约 2KB):没有原型依据,「答对记号读 look_json.answer」由 theme #122 的选项尾标规则承担。

没有改 `scripts/baselines/package-size.json`。要合入只有两条路:主车道按简报在集成时重定这条棘轮,或者指定本车道砍掉哪几项移植(比如点阵波 + 取景卡弹簧 + 计步卡 ≈ 12KB,仍差 37KB)。「Mini program static checks」本身没有静态红项,它红只是因为这条单测。

验证(最终树):`npm run lint` 过;`ds-hardcode-gate.sh --ci` 过;`ci/xcx-check.sh` 过;`npm run test:unit` 19935 项,19933 过、1 跳过、1 挂(A3)。

## 第 6 轮(coordinator `FEEDBACK-games-r2.md`)

- **r2 的小程序截图没有带上本 PR 第 3 轮的改动**。证据:`cyber-default-quiet-start` 里题目还是构造器默认的「别出声」、整屏打开;`survival-default-react-start` 还是「点一下开始 / 变绿就点」;星尘的 steps 16.49 / react 37.82 与 r1 一字不差。这两条系统性原因(呈现方式跟 `modeOf`、演示内容对上原型 `tryGame`)正是第 3 轮修的:`scripts/_shot_states.js` 的 `gameMount` + 夹具题目 + react 打开即等变色 + 内嵌 walk 画成环形卡(提交 `027b0eae`)。**请用本分支的 `_shot_states.js` 重拍**(master 上那份仍把所有玩法塞进整屏外壳)。
- 本轮新增(看 `cyber-default-check-start` 那一对):分发器给检定传 `inline`(内嵌时才有卡框和眉标「D20 三档难度」);夹具给检定补原型演示的加值「敏捷 +2」。
- 检定仍对不上、且不打算改的:三档都写 DC、掷前就有 DC 刻度、幸运值行、题目「翻过这道矮墙？」—— 服务端只在回执里给 DC 和幸运,遭遇数据没有题目字段。
- 整屏四个(react / shake / countdown / stopwatch)底部比原型高约 34px:真机 / DevTools 机型有底部安全区,原型画框没有。
- 包体积:本轮只动了分发器一个属性(+20 字节)和不进包的脚本;A3 的结论同第 5 轮,等 coordinator 定。
