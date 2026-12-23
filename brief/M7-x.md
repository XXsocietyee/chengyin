# M7-x 章首揭图：城市和末世露底色 · 分支 `dice/m7-x`
audit 看完 M7-i 的图：星尘、纸本和网页一样；城市和末世没揭开时看得出一块深色。
1. `story-pic` 现在是盖一层底色往上收，城市的背景是照片，盖不住。照网页把图自己抠掉（网页 `proto/run/src` 里章首图的遮罩），没揭时完全看不见，背景照常露出来；四套主题的揭法、进度和网页一样。Skyline 没有 clip-path、混合模式，遮罩只能一张图，也可以分条裁；两种页面都要能用，滑的时候不掉帧（只动 transform 和 opacity，少建节点）。
2. 减弱动态、加载失败、看过不再盖，这几条现有行为不变，`tests/playrun/m7-i/page.test.js` 要过。
3. 用 `tests/playrun/m7-i/shots.js` 重出四套「揭开」连续图，背景用主题真正的图层。
4. 补一张出发页：测试数据填上分钟、公里、角色名、第一站地名，四套主题左网页右小程序。小程序这几项和网页有差别就写进 COMPARE，不改别人的文件。
能写：`components/story-pic/`、`tests/playrun/m7-i/shots*`、`tests/playrun/m7-x/`。
