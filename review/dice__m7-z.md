分支：dice/m7-z　提交：f3b6de6c808383fbdbc6fc248b64ec6cbd96370a　PR：#694
结论：可以合（没有要拦的；三条记后补）
对着：`feat/dice-run` 的 6ee9cebe0（已含 #623、#676）
审完又取了一次：feat 到了 0cbcd3e85，只多了 #680 的后端和合同，没碰小程序；重新试合并，冲突和下面写的一样。这支没有新推送
试合并：没有冲突
跑过：改到的和引用这些文件的旧测试共 65 份 → 689 过、0 红、1 份跳过（原来就跳）；另单独跑 `play-chapter-flip-async-1209`、`package-graph-shipped`、`play-package-split-guard` → 20 过、1 红，红的是合计那条，feat 自己也红
没跑：开发者工具、真机、弱网真机

## 包的大小（两份测试同一个算法 `scripts/lib/package-graph.js`，单位 KB）
| 包 | 合前 | 合后 | 差 | 线 |
|---|---|---|---|---|
| pages/play | 1876.6 | 1820.7 | −55.9 | 1925（留 25 的余量）、1950 |
| pages/playkit | 1352.6 | 1409.8 | +57.2 | 1950，离得远 |
| pages/playrun | 1198.9 | 1198.9 | 0 | 1950 |
| 全部合计 | 15573.7 | 15575.1 | +1.4 | 15445.8 |

- 在 #623、#676 合进来之前的那一版（28aae710e）上也算过：play 1849.2 → 1793.3，playkit 1352.6 → 1409.8，合计 14956.5 → 14957.9。差值一样。
- 合计那条（`package-graph-shipped` 的 A3）现在是红的，但 `feat/dice-run` 自己就红，超 127.9；这支只再加 1.4。
- PR 正文写的「#623 并上以后 play 是 1962」已经不对：#623 后来把一半代码挪走了，现在合前是 1876.6，不靠这支也没超线。

## 查过、没有问题的
- 页面引用改到 `/pages/playkit/components/route-fly/index`；占位配的是 `cy-kit-hold`，这个占位组件在主包，画出来是空的。
- 进 `pages/play` 就会预先下载 playkit，每页预下载合计没超 2 MB。
- 组件没有同步引用 `pages/play` 的文件；留在 `pages/play/utils/route-fly.js` 的几个函数，导航弹层（`playkit/utils/flat-map.js`）用到的都还在。
- 分包没下到：开场和章间都会在三秒后当作飞完，照常进章。跑出来：「三秒后：地图还开着 false，进章 1」。三秒里那一屏是底色，点了没反应。

### 1. [一般] 两个工具脚本漏改引用，一跑就坏（记后补）
- 位置：chengyinhub-xcx/scripts/perf-audit-play.js:15、:39；chengyinhub-xcx/scripts/fly-render/render-fly.js:24、:59、:126
- 触发：`cd chengyinhub-xcx && node scripts/perf-audit-play.js`
- 看到：合前正常出表；合后 `routeFly` 里报错退出，因为 `RF.segments` 已经挪到 `timeline.js`。`render-fly.js` 要的 `RF.timeline`、`RF.project` 也都成了 undefined，重出开场视频会失败
- 应该：两处都像 `tests/helpers/route-fly.js` 那样把两半并起来用
- 为什么测试没红：`fly-render-1220.test.js` 只用了脚本里的 `unproject`，没有真的调 `render`
- 把握：perf-audit 跑出来的；render-fly 查了导出，没真的出片

### 2. [一般] 章间地图没下到时按返回再取消，会停在空白（记后补）
- 位置：chengyinhub-xcx/pages/play/utils/play-fly.js:217（`_flyGuard` 只定一次时）；play-look.js 的 `openLeaveConfirm`、`closeLeaveConfirm`
- 触发：Skyline 页，playkit 还没下到，进第二章出章间地图；三秒以内按返回（地图先收起），过了三秒再点取消
- 看到：地图那一屏放回来，但三秒那次检查已经过去，不会再查。跑出来：「一秒时按返回，两秒半后取消，再等四秒：地图还开着 true，进章 0」。分包一直下不来就一直空着，后来下到了会自己好
- 应该：`closeLeaveConfirm` 放回地图时再叫一次 `_flyGuard()`
- 把握：用真的两个方法、假的页面跑出来的；要很凑巧才碰得到

### 3. [一般] `skyline-inventory.js:181` 的分组还只认旧路径（记后补）
- 只影响清单里归哪一组，不影响画面
- 把握：读代码看到的
