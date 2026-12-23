# 骰子序列图

手机跑不动 WebGL 骰子时的退路：把同一颗骰子提前画成图，照着放。着色器、形状、配色直接用 `chengyinhub-xcx/pages/playrun/components/run-die/`（原型 `die.js` 搬过来的那份），这里不另抄一份。

## 出全部
```sh
node tools/run-die-film/make.js --font-paper 文楷.woff2
```
要 Node、Playwright 带的 Chromium、Python 3 加 Pillow 和 numpy。文楷用原型分支里的 `proto/run/site/assets/fonts/wenkai-sub.woff2`。
另外三套的字是苹果自带的 SF Pro Rounded、DIN Condensed，**正式出图在 Mac 上跑**才和原型一样；别的机器会用系统字，也可以用 `--font-round`、`--font-din` 指定字体文件。

只出几套：`--only stardust-default,paper-yellow`。结果在 `out/`（不进仓库）。有一张数字不对、碰到格子边、接缝不平、超过体积，命令就失败。

## 上传
把 `out/` 里的 `manifest.json` 和二十个文件夹原样传到 OSS 的 `playrun/die-film/v1/`，例如 `playrun/die-film/v1/stardust-default/loop.webp`。`report.json` 和各套的 `set.json` 不用传。改了图就换成 `v2/`，不要盖旧的。

## 怎么放
1. 每一格都先画 `ground` 那一格，再画骰子那一格，同一个位置同样大小。骰子自己会跳，外面只管整张左右、前后挪。
2. 等点数：循环放 `loop`，地面用 `ground.index.roll`，透明度用 `ground.loop[第几格]`。
3. 点数到了：放完这一圈 `loop`，从 `land[n]` 第 0 格接着放（和 `loop` 第 0 格是同一个姿势），地面透明度用 `ground.land[第几格]`。
4. `land` 最后一格已经停稳、数字朝人，但灯没亮。从它淡到静止图，约 250 毫秒，姿势完全一样，只是灯亮起来：
   | 图 | 什么时候 | 地面 |
   |---|---|---|
   | `face[n]` | 停下、还没判输赢 | `face` |
   | `face-ok[n]` | 赢；20 是金的 | `face-ok`，20 用 `crit` |
   | `face-no[n]` | 输 | `face-no` |
   | `face-luckN[n]` | N 颗幸运、落在幸运面上（n ≤ N） | `luck` |
   | `face-wait[N]` | 还没扔，手里有 N 颗幸运 | `wait` |

`manifest.json` 里 `index` 是第几格，`cols` 是一行几格。`fill` 是骰子半径占半格的几成，`cy` 是骰子中心在格子高的几成（横着在正中），都从出图的镜头算出来。

出完图查一遍：`node tools/run-die-film/check.js`（用播放那边的 `art.check`，另外看图齐不齐）。

接进整场较量的截图：`shots.js`，成品在 `shots/`。`duel-index.patch` 是 run-duel 外壳还要改的几行。

## 体积怎么定的
同一套（stardust-default）压到 1200 KB 以内，看各能给到多高的压缩质量，见下表。

| 格子 | 帧率 | 滚／落定几格 | 大小 | 质量 | |
|---|---|---|---|---|---|
| 192 | 24 | 30／15 | 878 KB | 48 | 省 295 KB，但骰子只有约 119 像素宽，手机上要放大更多 |
| **256** | **24** | **30／15** | **1173 KB** | **40** | **选这个** |
| 256 | 30 | 36／18 | 1164 KB | 24 | 同样大小，质量要从 40 降到 24 |
| 256 | 20 | 24／12 | 1051 KB | 48 | 省 122 KB，快滚时每格多转两成 |
| 320 | 24 | 30／15 | 1232 KB | 16 | 压到最低还超，滚的那张解开也超 12 MB |

二十套实际出图：共 22.9 MB，最小 1091 KB，最大 1198 KB。解开后单张最大 8.4 MB，演一把（滚、一段落定、一张静止、地面）约 21 MB。每套明细见 PR。


- 每套只有动作，亮灯靠淡入，所以一段落定只要 15 格。
- 地面单独一层。影子和光是大片渐变，跟每一格存在一起，一段落定约从 49 KB 变成 97 KB（survival-default，质量 30），压狠了还会出一圈圈色带。
- 没有把底色和数字拆开、也没有二十套共用再染色：四套主题肚子里的光、材质、数字被光透出来的样子都不同，染色出不来；玩家一局只下一套，总共多大只影响存储。
- 按需下载：一局先取 `loop`、`ground`、`face-wait`，点数来了再取那一段 `land`，不用下整套。

## 取舍
- 滚动和落定时，幸运面没有单独上色；停下前后有（`face-wait`、`face-luckN`）。要全程有，就得每种幸运各出一整套，体积乘六。
- 有幸运但没落在幸运面上时，用普通的 `face-ok` / `face-no`，旁边几面不显示铜色。
- 所有点数落定时的跳法一样，只是转法不同。
