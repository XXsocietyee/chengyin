分支：dice/dice-integ　提交：0aac0a24078e55a5c4b6b00e2b9bccefe9bbd87f　PR：没单独查
结论：可以合（对 `feat/dice-run` 53596af44）。有 1 个文件冲突，好收
试合并：只有 run-duel/engine/stage.js 开头引用那三行冲突。**照 `dice-integ` 的收**：要 `run-pet/pets.js` 的 `sizeOf`，不要 feat 那行的 `tallOf`（下面没人用了）

跑过
- 它自己：骰子、总控、故事页 47 份 → 445 过、4 红。4 红都在 `story-page/page.test.js`，是这一支里的假环境旧了
- 照上面收好以后：故事页、总控、底座 → 201 条全过，那 4 条也过了
- 收好以后静态检查 11 份：没有比 feat 多红的（feat 自己红 8 条）

没跑：开发者工具、真机、整套检查

## `dice__wx-keys.md` 记的两处：都不在了
- **按骰子上半截甩不出去**：好了。`ui.hand(on, keep)` 按着的时候不拆那个按钮。`drag.js` 用星尘、纸本两套，从骰子中心往上 60、45、20 三个高度按下往上甩，这一支和收进 feat 以后都掷得出去
- **列表键会变成 `[object Object]`**：不在。收进 feat 以后，`story-side/model.js` 给的一段还是一行字，只在 `index.js` 包一次，画的是 `item.t`
- 列表键总数：feat 10 处不过，收进来以后 8 处，都在题目组件里，不是这一支的

### 1. 上次那条「run-duel 收场时马上又打开会空白」
这次没重跑。总控用 `wx:if` 整个拆，碰不到，还是记后补。

### 2. [一般] 骰子快停时镜头该往前推，现在往旁边挪（记后补）
- 位置：run-duel/engine/stage.js 里 `DO` 的 `cam` 那一行。`flow.js` 发的是「往前多少、往旁边多少」，派发时第一个数被排到最后，这行又按原来的次序读
- 触发：任何一次掷骰，快停的那一下
- 看到：`QROOT=<叠了 r7-back、r5-win 的那份> node review/scripts/dice/cam.js` → 往前最多 0.000，往旁边最多 0.496
- 应该：往前推 0.2～0.55，不往旁边
- `r6-duel` 已经改对（`_: (x, z) => …`）。收它的时候留它那行；`r7-jia` 那行还是反的
- 把握：跑出来的
