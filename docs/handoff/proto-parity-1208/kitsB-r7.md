# kitsB 第七轮(REVIEW-r7-paper.md · kitsB 2–5 + 星尘 quiet)

分支 `proto/kitsB-r7-1208`,基于 master 71b68d47。原型参照:`mp.html` 新开页 `OVR={style,pal:'default'}; tryGame(key)`,四个外观 × 五个玩法的截图在 `shots/kitsB-r7/proto-<look>-<game>.jpg`。云端没有开发者工具,**没有小程序侧的像素复核**。

| # | 状态 | 原型截图 | 差异 | 改动 | 仍未对齐 |
|---|---|---|---|---|---|
| 2 | coin 静止 | `proto-*-coin.jpg` | 小程序硬币停着时慢慢自转(九秒一圈),截到的常是侧边的扁椭圆 | `d20-renderer.js createCoinRenderer.idle()` 改为停在 REST 角(正面朝人、只露一点滚花边),不再起帧;只有抛的时候翻 6–8 圈落到服务端那一面。单测改成「停着不起帧」并写明原因 | 原型本身停着也在自转(`coinCtl` idle);这里按评审要求停住 |
| 3 | compass | `proto-*-compass.jpg` | 小程序有「开始」+「找个能站稳的地方再开始」,没有左转 / 右转,「已经看到它了」只在服务端放行后出现;没读到方向前不画目标点 | 去掉「开始」,卡一出来就读罗盘;加 `◀ 左转 / 右转 ▶`(.cp__btn = 控件底 `--gk-tile` + 墨色字,按住连转 96°/s、点一下 15°)和拖动表盘(0.8°/px);一句改成「朝向 N° · 按住左转 / 右转，或拖动表盘」;「已经看到它了」常驻 | 见下方「罗盘的取舍」 |
| 4 | shake | `proto-*-shake.jpg` | 球是 `--gk-hi`(纸本砖红);多一颗「开始」,把场地挤上去 | 球改用外观强调色 `--lk-a`(= 原型 `#ph --acc`:纸本金 #D9A93F、星尘米白、城市黄、末世橙);去掉「开始」:没在跑时按方向键或摇一下就开局。只有挑战态(免费重试 / 正在确认 / 提交本次撞击)才出那颗按钮 | 开局仍会先出台面的「拿成你打算玩的姿势」校准(1.2s),原型没有 |
| 5 | shout | `proto-*-shout.jpg` | 圆钮中间一道竖线(两块半盘的接缝在空盘上露出来);标签「开始」;电平条静时全空 | 没在喊时不画两半扇面,圆钮是一整颗实心圆 + 卡面色内圈;标签「按住喊」;电平条静时露约 4% 强调色(原型底噪 0–15%),麦克风读数大过它就照读数 | 原型是「按住」计时;小程序计时只认麦克风读数,圆钮仍是点一下开局 |
| 星尘 quiet | quiet 环 | `proto-stardust-quiet.jpg` | 环里透明,看得到后面 | `.qt__trk` 加实心盘(`background-clip: padding-box`):`var(--gk-base, var(--gk-card))`;星尘外观给 `--gk-base: var(--lk-bg)`(原型 `gameskin.css` `--gk-base: var(--bg)`),其余外观与卡面同色 | — |

## 罗盘的取舍
- 评审写「没有 N/E/S/W 字」,但原型 `KIT.compass` 的表盘本身有 N/E/S/W(`.cp__rose`,随朝向整层反转,截图里朝向 200° 时 S 在上)。小程序原来没读到方向时 roseDeg = 0,四个字端正地摆在东西南北,这就是评审看到的差异。现在读不到方向时表盘从「目标 + 110°」起转(原型开局 200° 对目标 90°),字和原型一样是转过去的。**字没有删**;若 lead 确认要删,只需去掉 `.cp__rose` 那四个 `<text>`。
- 服务端 `AdvancedActionJudgement` 对罗盘只核对交上来的 `bearing`。按钮 / 拖动拨出来的方位如果交上去,判定就形同虚设,所以:**罗盘在读时**盘面跟手机走,左转 / 右转压暗(.45);**读不到方向时**(没罗盘 / 读取失败,含开发者工具)按钮和拖动转的是盘面,对准了只亮绿圈,**不交方位**。`hasHeading` 仍只指罗盘真读数(传感器单测原样通过)。
- 「已经看到它了」常驻,但跳过仍只听服务端的 `canSkip`(P-23):还没放行时点它 = 再读一次罗盘(读不到会照旧记一次失败,够两次服务端才放行),罗盘在读就提示「转身对准它就行」。

## 动到的别车道文件
- `pages/playkit/style/gk-looks.wxss`、`pages/play/flow.wxss`(read 车道):星尘那一行各加一个 `--gk-base: var(--lk-bg, #0A0A0A)`。

## 验证
- `npm run lint`:通过(UI-GATE-0 PASS,JS-SCOPE PASS)
- `bash chengyinhub-xcx/scripts/ds-hardcode-gate.sh --ci`:通过
- `bash ci/xcx-check.sh`:小程序静态门通过
- 相关单测:compass / ballshake / shout / quiethold / coin / d20-renderer 相关 23 个文件全部通过;全量结果见 PR 正文
- 包体:pages/playkit 811,577 → 813,891 B(+2,314 B),pages/play +29 B
