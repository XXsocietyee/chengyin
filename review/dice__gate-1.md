分支：dice/gate-1　提交：90744a389a12c07922a8d0a68d3f514b2fe685ad　PR：#687
结论：不能合（和 #685 同一个严重问题）。#685 已经整个包着这一份，建议关掉这个，只改、只合 #685
对着：`feat/dice-run` 的 6ee9cebe0
审完又取了一次：feat 到了 0cbcd3e85，只多了 #680 的后端和合同，没碰小程序；重新试合并，冲突和下面写的一样。这支没有新推送
试合并：1 个文件冲突，`run-duel/index.wxml` 第一行。留 feat 那行（有 `dz--park`），去掉 `hover-class="…dz--on…"`
跑过：这份改到的组件（run-die、run-win、run-duel、run-feel）和引用它们的旧测试，共 25 份 → 247 过、0 红。体积 pages/play 不变，playrun 少 0.2 KB
没跑：开发者工具、真机

### 1. [严重] 按骰子上半截甩不出去
- 位置：chengyinhub-xcx/pages/playrun/components/run-duel/index.wxml 的 `dz__sr`；index.wxss 的 `.dz__sr`；engine/ui.js:44
- 触发：轮到自己掷，手指按在骰子中心往上 45～60 像素的地方往上甩
- 看到：骰子拎着不动，不掷；合前同样的位置都能掷
- 应该：甩出去就掷
- 复现、原因、改法、数据见 `review/dice__wx-keys.md` 第 1 条
- 247 条测试全过也没发现，因为测试直接叫 `onDown`、`onUp`，不经过节点
- 把握：跑出来的（浏览器）
