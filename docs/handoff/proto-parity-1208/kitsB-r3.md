# kitsB 第三轮(FEEDBACK-games-r4)

分支 `proto/kitsB-r3-1208`,基于 master b857321e。云端没有开发者工具,以下都是按 r4 热力图量出来再改的,**没有像素复核**。

| # | 反馈 | 根因 | 改动 |
|---|---|---|---|
| 1 | 内嵌卡比原型高 ~60px(图上;实际约 115px),眉标 + 标题进了顶栏渐隐 | 玩法块所在段落带入场动效 `translateY(1.95em) scale(.78)`;块内滚动锚点跟着缩放 / 位移,`scroll-into-view` 量到的位置比落定后低 `0.22 × (块高/2 + 锚点偏移) + 1.95em` ≈ 120–135px。按 r4 图核算:预期卡顶 98px,实测 105px | `pages/play/index.wxml` 玩法 / 检定段落加 `chfull__para--kit`;`index.wxss` 该类 `transform:none`(淡入照旧);`--chfull-kit-top` 385 → 350rpx,卡框顶 = 350 + 64 = 414rpx ≈ 原型 220px,在遮罩终点 377rpx 之下 |
| 2 | steps / dice 在小程序里是整屏 | 不是整屏:`story-kit-card.js` 的名单与原型 `KIT_FULL / KIT_POP` 本来一致,截图清单里两者 mount 都是 inline。是第 1 条把卡顶推出了屏,看上去像没有卡框 | 名单未改;单测钉住 kitsB 各玩法的 inline / full 与原型 modeOf 一致 |
| 3 | paper 骰子 / 硬币颜色反了(浅骰子深点) | 画布先取页面 `--lk-ink`,原型 `.gk` 里 `--ink / --bg / --acc` 是卡的 `--gk-ink / --gk-on / --gk-hi` | `playkit-diceroll`(D6 / D20)、`playkit-coinflip` 画布三色改成先取 `--gk-*` |
| 4 | steps 起始态不同(原型 ✓ 走够了,小程序 426/600) | 原型演示自动走,截到的是完成态 | 截图用例把步数摆到目标 |
| 5 | scan 起始态不同(原型二维码 + 扫一扫,小程序已是回执) | 用例开局就带 `reply` | 用例开局清空回执、补原型题目,「完成」那张再给回执 |
| 6 | 内嵌截图偶发偏移 | 用例只对准一次 | 与线上一样落定后再对准一次 |

## 没改的
- photoCheck / qaShot(45–61%):开发者工具没有相机,取景区无法对齐。
- react(survival 49.5%):截到的时刻不同(原型已变绿),另有预览提示浮层;不是样式差。
- typeIn:原型进卡即计时,小程序要点「开始」(计时在服务端起算);改成自动开始属于行为变更,未动。
- check 的全档 DC / 幸运值行仍缺后端字段(同前几轮)。

## 动到的别车道文件
- `pages/play/index.wxml`、`pages/play/index.wxss`(read 车道):只有上表第 1 条那一个类和两条规则。
- `scripts/_shot_states.js`(共用截图用例)。
