# 续玩站卡地图核对

在 Chromium 用小程序站卡模板、样式和绘图代码逐张检查。图上用虚构站名和非站点的测试落针，街道和水面来自仓库已有的开放街图底图。用本地裁切模拟 OSS 返回的 JPEG，未连接业务库。下表为浏览器截图，真机还需核对 Skyline 的过渡和触摸命中。

| 外观 | 普通 320 | 普通 390 | 掷骰 320 | 掷骰 390 |
| --- | --- | --- | --- | --- |
| 纸本 | [320](ordinary-paper-320.png) | [390](ordinary-paper-390.png) | [320](dice-paper-320.png) | [390](dice-paper-390.png) |
| 末世 | [320](ordinary-survival-320.png) | [390](ordinary-survival-390.png) | [320](dice-survival-320.png) | [390](dice-survival-390.png) |
| 星尘 | [320](ordinary-stardust-320.png) | [390](ordinary-stardust-390.png) | [320](dice-stardust-320.png) | [390](dice-stardust-390.png) |
| 城市 | [320](ordinary-cyber-320.png) | [390](ordinary-cyber-390.png) | [320](dice-cyber-320.png) | [390](dice-cyber-390.png) |

- 16 张图都能看到针、站名、两个完整按钮和右下角的「© OpenStreetMap 贡献者」。已经留位的站卡在图片载入前后，卡片与两颗按钮的矩形分别相同。
- 末世水面压暗并降低饱和度。掷骰仍是橙针，普通仍是紫针。纸本、城市、星尘用两种源图的同一组色样对照原值。
- 在有原图的 5 份清单上用两种高度核对共 102 个裁框。按清单的像素倍数换算，中心在两个方向各自偏差最多半个原图像素，裁框都在原图内。
- 本地样图按质量 85 编码，620 × 196 为 18,502 字节，620 × 256 为 22,574 字节。真机流量和内存需要单独测量。
