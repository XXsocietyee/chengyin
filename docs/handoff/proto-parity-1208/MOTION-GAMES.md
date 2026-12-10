# MOTION-GAMES — 玩法内的动作、物理、触感与原型逐项对照(2026-12-09)

来源全部是原型源码(`origin/design/prototype-web`:`prototype/web/src/world/games.js`、`dice3d.js`、`spring.js`、`dither.js`、`fx.js`、`core.js`、`games.css`),不是截图目测。
小程序侧是 `chengyinhub-xcx/pages/playkit/**`。四套外观(cyber / paper / stardust / survival)共用同一份动作参数:原型里动作不随外观变,只有颜色随 `--acc / --ink / --bg` 走,小程序也一样(物理与时长常量不读 look)。

单位:原型 px 按 320px 宽场地 / 390px 宽屏;一帧 = 1/60s(原型 rAF)。弹簧写成 `k / c`(F = −kx − cv,1/240s 子步;y 轴刚度 ×.82、阻尼 ×.9,形状会晃)。

## 慢放钩子

- `getApp().globalData.motionScale`(默认 1;4 = 慢 4 倍),读法在 `pages/playkit/utils/motion-scale.js`(`motionScale()` / `ms(n)`)。MOTION-POP 写同一个全局名;截图脚本的 `MOTION_SCALE` 写进它即可。
- 已接:弹球物理步(PR A)、骰子 / D20 / 硬币渲染时钟、点阵波、落定压扁弹簧、结果出现的停拍、蓄力满格时长(PR B);结果行(判对停拍 750ms、判错 2200ms 淡出 / 2700ms 收掉、闪一下 225ms)、翻卡 900ms、相册「看完了」600ms、变色就点读数停拍 900ms(PR D,经 `gk-result.slowMs`,组件不新增依赖)。变色就点的等待变色时间故意不放慢:那是计时的一部分。
- 没接的:纯 wxss transition(按压回弹、整屏入场、卡片翻面的 .8s)。时长写在样式里,JS 改不到;需要慢放截这些时请在开发者工具里调动画速度。

## 通用反馈(所有玩法)

| 项 | 原型源码与参数 | 小程序 | 差异 / 处理 |
|---|---|---|---|
| 按压(小件,宽 ≤ 200px) | `spring.js` LIQ_PRESS:按下 springTo(.93, .9, k520, c30);松手 springTo(1, 1, k300, c11)。实测:按下 ~0.5s 落定,几乎无过冲;松手 183ms 冲过头 34%(×1.024),1.25s 静止 | `gameskin.wxss` `--liq-in: .14s cubic-bezier(.25,.7,.35,1)`、`--liq-out: .52s cubic-bezier(.3,2.1,.45,1)`(过冲 29% @ 208ms) | 弹球方向键 / 继续、变色就点、倒计时、停表原来松手用 `.5s cubic-bezier(.3,1.5,.5,1)`(只冲 8%)、按下 `.12s ease-out`:改成 `--liq-in / --liq-out`(PR A 弹球、PR C 其余三个) |
| 按压(大件,宽 > 200px) | 同上,目标 .975 / .96 | `.sbtn2--press` / `.opt--press` 已是 .975 / .96 | 一致 |
| 选项判完 | `markIn` + `.opt.popback`:.55s cubic-bezier(.3,1.6,.45,1),.95 → 1.025 → 1 | `gk-kit.wxss` 已有 | 一致(本轮未改) |
| 判对 | `gameApi.ok`:`vibrate([15,40,25])`;点阵波 1050ms(从刚按的控件扫出,ease 1−(1−t)^2.2);内容弹一下 springs(.985,1.02 → 1,k200 c9);结果行 gkIn .4s(上移 12px + 模糊 6px 淡入) | `judge-haptic.ok`:vibrateShort light,55ms 后 medium(1200ms 去重);`dither-wave.js` DUR_OK 1050;`wobble(false)` 同弹簧采样;`gk-result` | 一致;点阵波与弹簧时长接上慢放(PR B) |
| 判错 | `gameApi.bad`:`vibrate(60)`;点阵波 520ms 全红;内容横顶(1.03,.985,vx −3,k420 c13);结果行 2200ms 后 .45s 淡出,2700ms 移除 | `judge-haptic.bad`:heavy(300ms 去重);DUR_BAD 520;`wobble(true)` | 一致;接上慢放(PR B) |
| 进整屏 | `.gfull`:opacity .45s,scale 1.04 → 1 用 .55s cubic-bezier(.2,.8,.2,1);退出 scale .98 + 淡出,500ms 后移除 | `play-stage` `.st--fullin` 同值 | 一致 |
| 进弹层(分支剧情) | `.gpopw` 背景 .35s 压暗 .38 + 模糊 10px;卡从按下的控件长出(spring2 k260 c19,~1.05s,过冲 9%) | POP 线负责 | 不在本线 |

## 逐个玩法

| 玩法 | 原型参数(源码) | 小程序实现 | 差异 | 处理 |
|---|---|---|---|---|
| 弹球 shake | 场地 320×400,球半径 16。每帧:`GR` 向 `TILT`(gamma/25°,clamp ±1)靠 .06;`vx += GR.x·.6`,`vy += GR.y·.6 + .05`(恒有一点向下的重力);`v *= .99`;撞墙 `v *= −.7`;**计一次**要求距上次 > 250ms 且反弹后速度 > 1.5,`vibrate(10)`;方向键 `v += ±7`,`vibrate(6)` | 原来:无默认重力、倾斜直接 ×.05、阻尼 .999、反弹 −.98 + 随机 ±.25、**每次碰墙都计数**、无 GR 平滑 | 手感完全不同:球不落、不减速、贴边蹭也计数 | **PR A** 全部照原型(按场地宽 /320 折算,零点校准保留,25° 满偏),慢放按帧缩;摇一摇踢一脚(小程序独有)保留 |
| 掷骰子 dice / D20 check / d20 | `dice3d.js`:蓄力 `(.03 + c·.38)·60` rad/s、离地 .06 + c·.18 抖 .02c,满格 1400ms;掷出 ROLL 220π ms,角速度 mix(10,26,蓄力) → 7.1,离地 \|sin(t/220)\|·.25;落定 1150ms slerp + 4π 余转 + hop(D20 sin·.28,D6 两跳 .5/.15);压扁 1.07/.93 → spring k300 c11;结果停 520ms(减弱 120)再出;`vibrate(8)` 按下、`vibrate(20)` 掷出、`vibrate(40)` 失败可重掷 | `utils/d20-renderer.js` 已是逐行移植(同常量);`playThud` 用 this.animate 播同一弹簧;组件同触感 | 参数一致;缺慢放 | **PR B** 渲染时钟、thud 时长、停拍、蓄力满格都乘 motionScale |
| 抛硬币 coin | 2200ms,cubic-bezier(.2,.62,.14,1);6–8 整圈;前 70% 抛物线离地 ·.6、放大 ·.14,之后一小跳 .07;落定压扁同骰子;停 520ms 出结果;`vibrate(20)` 抛 | 同常量;r7 评审定停着时正面朝人不自转(原型 idle 慢转 TAU/9 s⁻¹) | 只有 idle 自转差异,是评审定的,保留 | **PR B** 慢放 |
| 翻卡 random | 3 张扇面(±70px、±7°),透视 900px;点中:同一个 .8s cubic-bezier(.2,.8,.2,1) 里居中、rotateY 180°、×1.08,其余下沉 30px ×.9 淡出(.4s);900ms 后出结果 | 同值;但抽到哪张由服务端定,所以先 is-pick、回执到再 is-face(两段) | 两段是服务端契约所需,保留 | **PR D** FLIP_MS 接慢放 |
| 相册 album | 换图 alIn .6s cubic-bezier(.2,.8,.2,1):从 ×1.06、模糊 8px、透明进;翻到最后一张 600ms 后 ok | `.al__img--in` 同值;600ms | 一致 | **PR D** 600ms 接慢放 |
| 变色就点 react | 等待 900 + rand·1800 ms(0.9–2.7s);变绿背景 .05s;一轮读数停 900ms 再下一轮;抢跑 = bad | 等待 1400–4200ms | 等待窗口比原型长、上限多 1.5s(后端只校验 ≥120ms,不管等待) | **PR C** 改回 900–2700;按压弹簧改 liq;**PR D** 读数停拍接慢放 |
| 倒计时 countdown | 油灯 rAF 连续下降,秒数向上取整 | 1s linear 过渡逐秒下降 | 视觉等价 | 只改按压弹簧(PR C) |
| 精准停表 stopwatch | `.hold:active` scale .96;3 秒后数字 blur 10px(.3s) | .893/.864(= .96 × 小件 .93/.9),3000ms 后藏 | 一致 | 只改按压弹簧(PR C) |
| 罗盘 compass | 拖动 .8°/px;按住连转 1.6°/帧;轻点 15°;偏差 < 10° 保持 3s(每帧 1/60);对准时外圈绿 .3s | DRAG_K .8,3.2°/33ms(= 1.6°/帧),同阈值 | 一致 | 未改 |
| 排序 sort | 原型**没有拖动**:每行 ↑ ↓ 两颗 44px 按钮,行 gkIn .3s | 同(↑↓) | 一致 | 未改 |
| 连线 match | 选中 ×1.03 .2s;连线 drawL .5s | 同 | 一致 | 未改 |
| 分类 classify | 原型**没有拖动**:点箱子;卡 dropIn .45s cubic-bezier(.3,1.4,.5,1) 从 −24px ×.9 | `.cf__card.is-pre` 同起点 | 一致 | 未改 |
| 调音台 mixer | 原型**没有推子拖动**:四条轨是按钮,点出被静音的那条;对 = 绿描边,错 = 透明 .35 | 同 | 一致 | 未改 |
| 猜图 pricePair | .25s:对 ×1.02 + 绿圈,错 ×.96 透明 .3 | 同 | 一致 | 未改 |
| 问答 / 预测 / 留言 / 建档 / 九宫格 / 以物换物 | 只有按压弹簧 + 判对判错通用反馈 | 同 | 一致 | 未改 |

拖动、动量、吸附弹簧:原型里排序、分类、调音台、连线都**没有**拖动(全是按钮,业主规则「玩法用按钮,不只靠滑动」);只有罗盘表盘可拖,而且没有惯性(松手即停)。小程序同样没有惯性,所以这一项没有要补的。

## PR

| PR | 分支 | 内容 |
|---|---|---|
| A | `proto/motion-games-1208` | 慢放钩子 `motion-scale.js`;弹球物理全照原型;弹球按压弹簧;本表 |
| B | `proto/motion-games-dice-1208`(叠在 A 上) | 骰子 / D20 / 硬币 / 点阵波 / 落定弹簧接慢放 |
| C | `proto/motion-games-timing-1208`(从 master) | 变色就点等待窗口 900–2700ms;变色就点 / 倒计时 / 停表按压弹簧改 `--liq-in / --liq-out` |
| D | `proto/motion-games-cards-1208`(叠在 A 上) | 结果行、翻卡、相册、变色就点读数停拍接慢放 |
| E | `proto/motion-games-press-1208`(从 master) | `pages/playkit/utils/wxs/press.wxs`:原型 LIQ_PRESS 两根弹簧逐值(按下 k520 c30,松手 k300 c11,y 刚度 ×.82 阻尼 ×.9);弹球方向键 / 继续 / 重试、变色就点色块 / 继续、倒计时开始 / 继续、停表大圆钮 / 继续挂上 |

## 仍未完成

- 判对判错结果行的定时:已核对与原型逐值一致(gk-result FADE 2200 / DROP 2700 / WON 750 / FLASH 225;选项判完 .95 → 1 弹回 .55s cubic-bezier(.3,1.6,.45,1))。
- 纯 wxss 过渡(按压回弹、整屏入场、翻卡 .8s、相册 .6s)不受 motionScale 控制,见上。
- 按压弹簧:弹球、变色就点、倒计时、停表、拍照审核已是 WXS 真弹簧(PR E / pop.wxs);其余玩法的按钮(问答选项、排序箭头、连线卡、分类箱等)仍是 `--liq-in / --liq-out` 贝塞尔近似(松手过冲 29% vs 真弹簧 34%,横竖同步)。要换就在各自 wxml 挂 `press.wxs`,一个玩法一行。WXS 里读不到 motionScale,按压弹簧不随慢放。
- 没有在真机上量过倾斜手感;25° 满偏按原型 `gamma / 25` 换算成加速度计读数 `sin 25° ≈ .42 g`。
