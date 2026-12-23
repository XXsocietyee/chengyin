# M1-d 截图工具  分支 `dice/m1-d`
只能写：`chengyinhub-xcx/scripts/dice-shot/`。各组单独验收都等着它，15 分钟内先推能用的版本。
现在的版本只能跑 `demo.js` 里自己画的画布。补：
1. **能把组件的真 `index.wxml`、`index.wxss`、`index.js` 渲染出来。** `demo.js` 的场景可以写 `component: true, props: {...}`。做一个够用的小渲染器：`{{ }}` 表达式、`wx:if/elif/else`、`wx:for/key/item/index`、`view text image canvas button scroll-view input slot block`、`<template>`/`import`、同分包子组件（读 `index.json` 的 `usingComponents`）、`bind*/catch*/mut-bind` 点触事件、`rpx`、`setData`、`properties` 和 `observers`、`lifetimes`、`Behavior`、`selectComponent`、`triggerEvent`、`createSelectorQuery` 取画布节点。`wx.*` 给最小假的，没实现的直接报错写清名字，不许悄悄吞掉。
2. 场景里可以写一串动作：`steps: [{tap:'.go'}, {drag:[x,y,x2,y2], ms}, {wait:500}, {server:{…假回执}}, {shot:'名字'}]`。
3. `sheet.js`：把一批截图拼成一张大图（行=状态，列=四主题或五配色），带标签。
4. `pair.js`：跑起 `proto/run/site`，用 `RP.set`、`RP.go`、`RP.q`、`DICE.force` 跳到同一状态，和组件截图左右拼在一起。原型目录用参数传。
5. `selftest.js`：一条命令，30 秒内测完上面每一项；用目录里自带的小样例组件，不依赖别的组。
完成：selftest 过；README 更新；贴两张样图在 PR 里说明路径（图不进仓库）。
Skyline 不支持的样式（clip-path、混合模式等）出现在 wxss 里要直接报错，免得浏览器里好看、手机里坏掉；依据官方文档 Skyline WXSS 样式支持列表。
