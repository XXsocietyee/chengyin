# pet 名下故障逐条对账（39 号）

- 核的头：`dice/base-10` `6e27ead94`，`dice/pet-11-wire` `f32950fce`。核完时 base-10 到了 `f96d33fd8`，新改的 6 个文件不在下表引用里。
- 在第10包 23 ／ 只在第11包 0 ／ 没修 0 ／ 拿不准 3（99、A2、A3）。
- 「在第10包」指照现在的代码读到了修法，**不等于真机验过**。本次没有任何一条上过真机。
- 测试只在现头上跑过，没有回旧代码验证会不会红。
- 行号是 `6e27ead94` 的。路径都在 `chengyinhub-xcx/` 下。缩写：PM=`pages/playrun/components/run-pet-mode`，RP=同目录 `run-pet`，C=`pages/playrun/components`，U=`pages/play/utils`，T=`tests/playrun`。

| 号 | 判 | 提交号 | 文件:行 | 守着它的测试 | 手机上看 |
|---|---|---|---|---|---|
| 26 | 在第10包 | 507058cc2、b1160fc76 | PM/index.wxss:49-53；PM/index.wxml:23 | T/dg-petmode「球和饼干是图…没有靠渐变画的」 | 饼干和数字都在 |
| 27 | 在第10包 | 563826d09、fa24c5cf3 | C/run-ground/themes.js:47-51；PM/index.wxml:3 | T/dg-scene「四套五色：脚下都看得见地和影子」 | 脚下有地有影 |
| 40 | 在第10包 | 46fa72189 | C/run-duel/engine/bubble.js:16-20；C/run-duel/index.wxss:63-64 | T/measure/three.test「小纸条随字撑高…」 | 纸条末行完整 |
| 47 | 在第10包 | f5194d562、b1160fc76 | U/dice-pet.js:222-226；U/theme-backpack.js:187-188；PM/index.wxml:21-27 | T/dg-petmode「捡到东西只出一张提示」「到站：问话在上面一行」 | 一条提示不盖字 |
| 48 | 在第10包 | 0aa022b5c、04feac2c1 | U/dice-pet.js:114；pages/play/index.wxss:2515 | T/dg-gear「层级」「开关三次」；T/base-fix/bar | 齿轮后还是宠物 |
| 49 | 在第10包 | b1160fc76 | PM/index.js:338-343 | T/dg-petmode「点饼干就吃…3 都变 2」 | 远处点，3变2 |
| 54 | 在第10包 | b1160fc76 | PM/asks.js；PM/index.wxml:20,27；PM/index.wxss:57-60 | T/dg-petmode「问话：最多两行」「浏览器里量」 | 问话整句不切 |
| 55 | 在第10包 | 46fa72189、85ae8a25e | RP/core.js:155-159；pages/playrun/core/lines.js:69 | T/measure/three.test「只剩一颗心…整张脸」「至少停 3 秒」 | 露嘴，话停3秒多 |
| 65 | 在第10包 | e1eb92487、a7d8ce56f | C/run-duel/engine/pet-port.js:19,27；reach.js:13-17；C/q-dot/engine/model.js:56；scene.js:30 | C/run-duel/test/edge.test.js；T/q-demo/dot.test.js | 胳膊和圆不出屏 |
| 70 | 在第10包 | 6191bf05e | subpackagePass/enter/land.js:25-60；paper-land.js:27；game.js:44-49 | tests/unit/enter-land.test.js（只守场景图，不守灯、骰子大小） | 进场末尾不跳 |
| 71 | 在第10包 | 1c0d67ebe | C/run-duel/index.wxml:3；index.wxss:24-28；index.js:73 | C/run-duel/test/sky.test.js | 只见雨巷无封面 |
| 72 | 在第10包 | dff21d547（黑一格）、6191bf05e（天色） | subpackagePass/enter/wallet.js:184-191；survival-world.js:120 | 没有测试 | 票不黑天不突变 |
| 77 | 在第10包 | 2c06dc7be | C/run-duel/engine/stage.js:136,138,144-145 | 没有测试 | 半空脚下都能抓 |
| 85 | 在第10包（分页已删） | 2c06dc7be | PM/index.wxml:13-15；pages/play/dice-top.wxml:2 | 没有测试 | 只剩顶上书本键 |
| 96 | 在第10包 | 99bc666db、b68a1f901 | C/run-die/engine/sim.js:113,116 | C/run-die/test/heft1.test.js「一下比一下低」 | 弹两三下再停 |
| 99 | **拿不准** | 没找到对应修复 | U/dice-pet.js:127；pages/play/proto-rows.wxss:6 | T/m7-k/page.test「五只都换得过来」（不证明颜色） | 顶栏和跳出同一只 |
| 102 | 在第10包 | 2c06dc7be | C/run-duel/engine/art.js:9,18；C/run-duel/index.wxml:17 | C/run-duel/test/arrow.test.js | 箭头和字同色 |
| 103 | 在第10包 | 2c06dc7be | C/run-duel/engine/art.js:9；C/run-duel/index.js:53；index.wxss:74 | C/run-duel/test/arrow.test.js | 四套字色各自对 |
| 104 | 在第10包 | 2c06dc7be | C/run-open/engine/flow.js:179 | C/run-open/test/flow.test.js「输了：…发布者没写就不说话」 | 举纸时不说话 |
| A1 | 在第10包 | 2c06dc7be、b3c904af3 | PM/index.wxml:13-15；pages/play/dice-top.wxml:2 | 没有测试 | 没有故事分页 |
| A2 | **拿不准**（只修了一部分） | facdf5a0f、55de1986e | U/theme-backpack.js:184-194；U/dice-pet.js:221-227 | PN-021「…排一队，不叠着」（只守卡片之间） | 答完依次出不叠 |
| A3 | **拿不准** | 663cbf1ed | C/run-ball/index.wxml:5-6；index.js:200-201 | 没有测试 | 收球滑动不作答 |
| B1 | 在第10包 | 38b90deac、45a07ac17 | C/run-die/engine/sim.js:121,176 | C/run-die/test/strict.test.js | 掷完一定停 |
| B4 | 在第10包 | b39704280 | C/run-duel/engine/flow.js:70；stage.js:103 | C/run-duel/test/again-in.test.js | 重进宠物站地上 |
| B12 | 在第10包 | bc24b97f1、87a1e835c（并入 e02a30ee7） | C/scene-pic/scene.js:19-20 | 没有测试 | 地是整张平纸 |
| B13 | 在第10包 | ad6db66d0 | pages/playrun/skins/bubble.wxss:6 | 没有会红的测试 | 气泡实底不透线 |

## 拿不准的三条差在哪

- **99**：代码里顶栏头像和跳出的宠物用同一套图，但这写法 12-23 就有，没找到哪一笔声称修过「灰色那只」，灰色从哪来没复现。要真机看。
- **A2**：只有「获得」卡片之间（含明信片）排队。卡片和得星、得体力动效、成品图飞回之间没有互等。「捡闪电」指哪段动画没在代码里认出来。
- **A3**：恢复球改成只能摇，手指滑球的触发场景没了；但「回到题后等手指离开再收手势」没有专门代码，收球时手指还按着会不会漏给题没核到。

## 要真机才能定的保留

- 26、B13：Skyline 画不画。B13 的测试叠多层背景时也不会红，且 ad6db66d0 去掉了原来的 background-color 兜底。
- 27、B12：场景图在线上能不能取到，本环境连不上，没核到。
- 47：真机是否只出一条。
- 55：坐低时嘴约再低 4–6 px，测试没打开坐低；无安全区机型可能贴屏底。
- 65：「怀表」题面仓库里没找到，按句号题的圆认的。
- 70、72、77：进场交接、天色、半空抓取的实际效果。
- 71：顶上黑边的成因只照源码推过。
- 96：升多高、多久落地。
- B4：「认输？」和标题是否重叠，测试没量。
