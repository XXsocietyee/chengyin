分支：dice/m5-look-os　提交：b38a0ba3c52389802bfccbe40d7c9f16d806ba89　PR：#620（草稿）
结论：可以合（比 `dice/questions-integ` 只多一个提交，只改了分类的箱名粗细，没有新错）。排序、分类原有的两处卡死在 integ 里照样有，见 `dice__questions-integ.md` 第 1、4 条，**这个组件的主人要接着改**
跑过：`m5-2/order`、`m5-5/sorting`、`m5-0` 的 machine / shell / pet → 全过；和 integ 试合并 → 无冲突
没跑：`m5-2/wiring`（在旧 integ 上过，这次没重跑）；对照图没重拍；真机、微信开发者工具

没有发现这次增量带来的会出错的行为。看了 `q-sorting/layout.js` 的 `heavy()`：只在文楷时把 600 换成 500，量字和画字用的是同一个字体串，不会量宽画窄。

### 说法核对
- 「排序交的答案照合同包成 `{answer}`」：外壳 `q-shell/index.js` 的 `onAnswer` 两种都认，对。
- 「答错那句作者写的话没有显示」：PR 如实写了。判题回执不带这句时 `contract.receipt` 只能回空，要后端和外壳一起补。
