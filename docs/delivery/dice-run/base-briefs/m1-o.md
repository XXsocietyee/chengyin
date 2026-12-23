# M1-o 开了掷骰的末世主题用橙色  分支 `dice/m1-o`
总负责定的：开了掷骰的末世主题，整页用网页的橙；没开掷骰的保持现在的紫，一字不变；一局里不出现两种颜色。
从最新 `origin/feat/dice-run` 拉。

| 末世配色 | 现在 | 开了掷骰 |
|---|---|---|
| default | #A99BFF | #FF8A3D |
| blue | #F2CF63 | #FFB35C |
| white | #185F6D | #D4561E |
| red、yellow | #7FE6C4、#8FD3FF | 不变 |

只能写：`chengyinhub-xcx/scripts/gen-look-palettes.js`（有的话）和它生成的那几处、`pages/play/look-tokens.wxss`、`pages/play/utils/look-colors.js`、`pages/play/` 里给根节点加一个类名的那一行、`pages/playrun/skins/`、对应单测。
1. 故事页根节点在开了掷骰时多一个类名；样式变量 `--lk-a`、`--lk-a-rgb`、`--lk-on-a` 在这个类名下换。章节自己的配色（`.atmosphere--*`）也要跟着换。
2. 画布用的 `look-colors.js` 给同样的三个值，`colorsFor` 收一个「开了掷骰」。所有调用它的地方都查一遍：章节门、章节印、圆点、分享图。
3. 掷骰那一层的 `playrun/skins` 用同一组值；它自己写的末世颜色和这里对不上的，以这张表为准。只留一处来源，两处有单测逐项比。
4. 主按钮上的字是黑是白按新底色重算：选对比度高的那个，三个都写出对比度。橙色当字用在底上时低于 3:1 的地方列出来。
5. 没开掷骰的主题：样式和数据前后逐字相等，写成测试。
图：末世五种配色 × 开、没开掷骰，故事页一屏、掷骰一屏，共 20 张拼一张。
完成：相关单测过，跑一遍小程序单测并和 `feat/dice-run` 对比有没有新增没过的。
