# 七条要改的

做了：L5-452、053、207、449、618、L4-087（每条一个提交）。L5-045 没改，见「要问的」。细节在 result.json。

## 跑过的
- `node contract/dice-run/check.js`：142 条，142 过，0 没过；`mock-check.js`：53 条全过。原有考题没有改动，新增三条。
- `node --test` run-pet-mode/test、tests/unit/playrun-*、m7-aa、m7-u2/story：906 过 0 挂；bag、m7-k：45 过 0 挂；run-duel 的 flow/index/sum/nocanvas 加 made：70 过 0 挂。
- 包体估算：pages/playrun 1945.6 KB（上限 1950）。改到的页面文件压缩前一共多 2962 字节。没加图。

## 没跑 / 没做
- Java 测试没跑（maven 离线缺依赖，没编译过）。
- 整套小程序测试没跑。真机、Skyline 没看。
- L5-053、L4-087 的改前改后图没出；L5-452 是行为，无图。现有两张图是示意，不是真页面截图（素材 CDN 在本环境被代理挡住）。
- 320×568 / 390×844 / 390×867 和四套外观的整屏核对没做。

## 要接的
- 截图工具 `scripts/dice-shot/runtime.js` 不认 cy 弹层的 `relations`，整屏截图现在开不起来。

## 要问的
- L5-045：恢复球这一场只有一只宠物，藏掉就没有了。要换成球场里那只大的（run-pet mode=ball），还是你在真机上见到两只？
- L5-452：「已到站」按服务器 `arrived` 或罗盘 `here` 认；只认前者的话，玩完多半开不了题。这样对吗？
