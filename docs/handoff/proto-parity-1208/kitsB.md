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

## 变色就点 react → playkit-reaction(整屏)

| 状态 | 原型截图 | 差异 | 修复 | 仍未完成(原因) |
|---|---|---|---|---|
| 等变色 | `kitsB/react-0-wait.jpg` | 眉标 / 题目不是原型 `.gk--full` 的 104/22/40 内距与 22px 标题;色块按压只是变淡 | `8fe98742` 眉标 + 题目在上(margin-bottom:auto),300px 圆角色块贴底;按压照 spring.js 大件(.975 × .96 回弹) | 第一轮要先点一下色块才开始等(「点一下开始」),原型一打开就在等:开局要等服务端 START,且成绩从这一下起算 |
| 变色 | `kitsB/react-1-go.jpg` | — | 绿「点！」 | — |
| 读数 | `kitsB/react-2-ms.jpg` | 轮次进度「1/3 轮」写在色块上(原型只有「N 毫秒」) | 色块只留读数;轮次只留在实例上 | — |
| 抢跑 | `kitsB/react-3-early.jpg` | 「太早了」写在色块上并判整局输 | 原型 `api.bad('太早了')`:色块下一行红叉 + 一句(2.2s 淡出),色块立刻重新等;一下重震 + 台面点阵波(红) | — |
| 完成 | — | 台面绿色判定屏 | 原型 `api.ok`:绿勾 +「最快 N 毫秒」+「继续」(台面 `self-result`,判定照记) | 没达到目标毫秒(线上规则,原型没有)仍是台面失败屏 |

## 弹球 shake → playkit-ballshake(整屏)

| 状态 | 原型截图 | 差异 | 修复 | 仍未完成(原因) |
|---|---|---|---|---|
| 玩 | `kitsB/shake-0-play.jpg` | 版式不是眉标 + 题目 + 320×400 场地 + 一行计数 + ◀▲▼▶;方向键按压只变淡 | `8fe98742` 逐值照 `.bs / .bs__btns / .bs__btn`;方向键小件弹簧(.93 × .9),每推一下轻震,撞边轻震 | 开局前有「开始」和「拿成你打算玩的姿势」校准(原型直接开始):传感器要校零、次数要服务端开局;球是 DOM 圆不是画布径向渐变;限时 / 本队挑战两态原型没有,保留原样 |
| 撞够 | `kitsB/shake-1-done.jpg` | 台面判定屏 | 方向键下面绿勾 +「撞够了 N 次」+「继续」 | 限时到点仍走台面失败屏 |

## 倒计时 countdown → playkit-countdown(整屏)

| 状态 | 原型截图 | 差异 | 修复 | 仍未完成(原因) |
|---|---|---|---|---|
| 烧着 | `kitsB/countdown-0-burning.jpg` | 油位一秒一跳;主按钮写死星尘圆角 / 光晕 | `8fe98742` 油灯 120×190、油位连续退(每拍把下一秒的油位交给 1s 线性 transform 过渡);按钮跟外观(`--gk-btn-r` / `--gk-sel-sh`) | **合同不同**:原型是「找到了」= 赢、油烧完 = 输;服务端 SUBMIT_COUNTDOWN 只认「到点了」,所以主按钮仍是「开始 → 计时中」,到点才是完成 |
| 结束 | `kitsB/countdown-1-found.jpg` | 到点只换一句字 | 主按钮下面绿勾 + 商家那句话 +「继续」+ 点阵波 + 一次判对触感 | 文案是商家配置的那句,不是「在油烧完前找到了」 |

## 精准停表 stopwatch → playkit-stopwatch(整屏)

| 状态 | 原型截图 | 差异 | 修复 | 仍未完成(原因) |
|---|---|---|---|---|
| 就绪 / 跑 | `kitsB/stopwatch-0-ready.jpg`、`kitsB/stopwatch-1-running.jpg` | 版式 / 字号;圆钮按压 | `8fe98742` 72px 读数、150px 圆钮「开始 / 停 / 再来一次」、一行「目标 N 秒 · 3 秒后数字会藏起来」;按压照 `.hold:active` | 开局有 3-2-1(原型没有):成绩从第一毫秒起算 |
| 藏数 | `kitsB/stopwatch-2-blind.jpg` | 3 秒后直接换字 | 两层读数换透明度 .3s(清楚的一层 / 糊的 `?.??` 一层;不过渡 filter) | — |
| 没停准 | `kitsB/stopwatch-3-missed.jpg` | 偏差写成一段说明 +「还有 N 次机会」 | 红叉 +「差了 X 秒」(带容差,2.2s 淡出),圆钮变「再来一次」,一下重震 | 右上角「还能错」那排点、次数用完的台面失败屏原型没有(线上规则) |
| 停准 | — | 台面判定屏 | 绿勾 +「差 X 秒」+「继续」 | — |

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
