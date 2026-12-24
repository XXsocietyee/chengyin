分支：dice/play-slim　提交：b68749eacc502233365270985d164f3f184016af　PR：#716
结论：不能合（同一件事 #694 已经在主线里做完了，建议关掉）
对着：`feat/dice-run` 的 53596af4
试合并：10 个文件冲突（3 个产品文件：`play-fly.js`、`route-fly/index.js`、`route-fly/fly-sky.js`；7 份测试）

## 查重
两支都把飞越地图从 `pages/play` 搬到 `pages/playkit`，做法不一样：
- 主线（#694）：把算画面的那一半拆成 `timeline.js`，跟组件一起搬走。
- 这支：算画面的整份留在 `pages/play`，再用新文件 `parts.js` 递给组件。

## 包的大小（真的算的，`scripts/lib/package-graph.js`，单位 KB，上限 1950）
| 包 | 主线现在 | 冲突全留主线的 | 冲突全留这支的 |
|---|---|---|---|
| pages/play | 1824.6 | 1825.0 | 1824.9 |
| pages/playkit | 1411.2 | 1411.3 | 1396.8 |

`pages/play` 一点没再省，还多 0.3～0.4。playkit 少的 14.4 是因为丢了 `timeline.js`，那样会坏，见下。

### 1. [严重] 冲突收成这支的，飞越地图画不出来
- 位置：pages/playkit/components/route-fly/parts.js；pages/play/utils/play-fly.js 的 `flyPack`
- 触发：合并时冲突处选这支的写法，然后点「出发」
- 看到：主线的 `pages/play/utils/route-fly.js` 已经没有 `timeline`、`legTimeline`、`segments`、`project`、`camMatrix`、`flagWave`，递给组件的那份里这六个都是 undefined，组件一叫就报错
- 应该：留主线的写法
- 把握：把合并结果装起来跑出来的（查了这六个函数在不在），没有在开发者工具里点

### 2. [一般] 冲突收成主线的，这支几乎什么都不剩
- `parts.js` 没人用；这支自己的新测试 `route-fly-pack.test.js` 10 条红 2 条（「没取到走到通关、飞越一次都没挂」「关页以后不再写界面」），因为它测的是这支的写法
- 把握：跑出来的

## 还剩什么有用的（要就另开一个小改动，都记后补）
1. **没下到就不飞，直接进故事。** 主线现在是先出底色，等三秒再进。
2. **关页以后，路线清单晚回来不再写界面。** 这支在 `take` 里多查一句 `_playDisposed`。
3. `scripts/perf-audit-play.js` 三处旧路径。只改路径还不够，`RF.segments` 也要改去 `timeline.js` 拿（#694 那份审查第 1 条）。

没跑：开发者工具、真机。因为不建议合，没有手工收冲突后再跑全部旧测试。

## 收尾时对新主线 324d59f53 又验了一次
还是那 10 个文件冲突，结论不变。
