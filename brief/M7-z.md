# M7-z 飞越地图挪到 playkit，故事页包减到 1850 KB 以下

分支 `dice/m7-z`，从 `origin/dice/story-real` 开，PR 目标 `dice/story-real`。先读 `01-第二批共同.md`。只搬家，画面和行为一处不变。

1. `cy-route-fly`（route-fly 的 index、fly-sky、样式，约 41 KB）挪到 `pages/playkit/components/`，写法照 `chapter-flip`：`pages/play/index.json` 指过去，加占位组件；playkit 本来就预先下载。别处还引用的一起改。分包还没到时点「看路线，出发」要能照常进第一章，不许卡住，补一条测试。
2. 静态检查三条：`pages/play/utils/dice-run.js` 有一句提示 17 个字，上限 16；`.dice-stage` 缺底色；`story-echo` 一处动态 setData 没登记（按现有登记办法写清是哪个键，不是加白名单）。
3. **不要挪 `dice-plain.js`**：它就是分包下不来时用的，挪进分包等于没有。`dice-cover.js` 也先不动。
4. 用 `node scripts/lib/package-graph.js` 看 est 那一列，PR 里写搬以前、搬以后各多少 KB。

`index.wxml`、`index.js` 前面各行的行号不能动。不许加白名单、不许调高登记数。
