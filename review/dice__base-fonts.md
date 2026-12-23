分支：dice/base-fonts　提交：4be737aec　PR：#628，已合进 `feat/dice-run`（a2576465c）
结论：可以合（已经合了）。上次两条要改的都修好了

跑过，在合进去以后的 `feat/dice-run` 上：`playrun-fonts`、`core/test`、`playrun-feel-names` → 57 过，0 不过；`review/scripts/fonts.js`
没跑：开发者工具、真机、真的去下字体

### 上次的问题
1. 字体地址拼错：**修好了**。两套字都从 `FONT_BASE` 下，前缀对。`FONT_BASE`、`PROP_BASE` 都在清单里，地上的东西不给 `art` 也有地址。
2. 和主干三处冲突：**修好了**。中间那个提交 3008a552a 曾经把 `tools/run-assets/` 整个删掉，最后合进去的一份里都在，没丢。
3. 普通页面和 Skyline 页面来回走，同一套字再下一遍：没修（记后补）。装过再进，又下了 2 次。

单测仍只核对地址结尾，没核对前缀（`tests/unit/playrun-fonts.test.js`），再拼错一次还是抓不到，记后补。
