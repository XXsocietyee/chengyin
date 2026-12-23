分支：dice/m1-g　提交：1000c7ebcbafba66a3d6c105ac19a858b7efad42　PR：#648
结论：可以合（收好一处冲突）。合了以后玩家看不到变化：外壳还没接线，手机跑不动 WebGL 时换的仍是平面骰子
对着：`feat/dice-run` 的 6ee9cebe0
审完又取了一次：feat 到了 0cbcd3e85，只多了 #680 的后端和合同，没碰小程序；重新试合并，冲突和下面写的一样。这支没有新推送
试合并：1 个文件冲突，`run-duel/engine/stage.js` 开头和 `dice()` 两段。两边都要留：
- `from`、`seen0`、`seenDie` 用 feat 的（要能改，提前挂好停着靠它）；`rgb`、`tallOf` 两行引用留着
- 开画布、`plain()`、`pick`、`drawn` 用这支的
- `dice()` 用这支那行，但 `puffs(scene)` 要改成 feat 的 `puffs(scene, rgb(parts.lightOf(look, pal).g1))`

跑过（照上面收好以后）：
- run-die-film、run-duel 和引用它们的旧测试共 24 份 → 212 过、0 红。含 1000 次掷骰「图上的数等于服务器给的数」、换 60 次点数不变
- `make.js --only stardust-default` 真的重出一套 → 34 秒，核对 95 张没有不过的；`check.js` 合格，27 张图都在；清单和仓库里那份逐字相同
- 仓库里二十套清单逐个过 `art.check` → 全部合格
- 体积：playrun 1198.9 → 1233.3（+34.4），pages/play 不变
没跑：其余十九套真图、真机、`ci/xcx-check.sh` 整套

## 两边对上了没有：对上了
| 上次 #599 报的 | 现在 |
|---|---|
| 骰子小四分之一多 | 已改。清单写了 `fill 0.6127`、`cy 0.55`。量样例图：静止那几张骰子宽 0.625 格、中心在 0.564 高，对得上 |
| `check` 报 100 条 | 已改，`face-luckN` 只要 1～N，二十套都是 0 条 |
| 跳两遍 | 已改，代码只挪左右前后，上下跳归图 |
| 示范不动、越抬越高 | 已改，`hint(p)` 每次从原位算，`wait(on)` 也有了 |

### 1. [一般] 接线补丁打不上了（记后补）
- 位置：tools/run-die-film/duel-index.patch
- 触发：合完以后照 PR 正文跑 `git apply tools/run-die-film/duel-index.patch`
- 看到：`index.js`、`index.wxml`、`parts.js` 三个都 `patch does not apply`。加 `--3way` 后 `index.wxml` 能上，`index.js`、`parts.js` 冲突
- 为什么：feat 后来加了提前挂好停着（`park`），`_start` 少了一个参数，`parts.js` 多导出了东西
- 应该：接线时照新的外壳重做；#685 还会把 `cvs` 从字改成 `{id}`，补丁里 `wx:key="*this"` 和 `` `${token}-${…}` `` 也要跟着改
- 把握：跑出来的

### 2. [一般] `check.js` 不带参数会直接报错（记后补）
- 位置：tools/run-die-film/check.js:4
- 触发：没出过图就跑 `node tools/run-die-film/check.js`，报找不到 `out/manifest.json`。要写清先跑 `make.js`，或者给路径
- 把握：跑出来的

### 还没做到的（PR 正文自己写明了）
放图时没有输赢的光效；总控没人给 `data.film`；图没上传；星尘、末世、城市的字要在 Mac 上重出。
