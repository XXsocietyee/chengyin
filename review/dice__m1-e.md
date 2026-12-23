分支：dice/m1-e　提交：5b18fd45bf494864381b4107177f06eb797ec14f　PR：#597
结论：改完再合（只加 `tools/`，不影响小程序）
跑过：自己分支、以及和 `feat/dice-run` 试合后，`make.js --only stardust-default` → 都成功，1173 KB、核对 95 张、没过的：无，约 27 秒，和 PR 写的大小一致；再合进 dice-integ 等分支以后跑同一条 → 失败。没跑：另外十九套、真机。

### 1. [重要] dice-integ 一合进来，出图脚本就跑不起来
- 位置：tools/run-die-film/make.js:15（只打包 run-die 的 `engine/` 和 `stub/skin.js`）
- 触发：dice-integ 删了 run-die/stub，engine/skin.js 改成读 `playrun/skins/`，这些文件不在打包范围里。运行报 `ReferenceError: RD is not defined`
- 应该：顺着 require 把 `core/`、`skins/` 里用到的也装进去。PR 写着「正式的图要在 Mac 上重出一次」，不改就出不了
- 证据：同一条命令，合之前成功，合之后失败
- 把握：跑出来的

### 2. [重要] 清单和播放端 m1-f 对不上
- 位置：tools/run-die-film/pack.py:134（顶层只写 `cell`、`fps`，没有 `fill`）；make.js:9（`half 1.62`）；page.js:20（跳动画在图里）
- 触发：m1-f 按 0.86 画，骰子只有应有大小的约 72%，跳动叠两遍；m1-f 的 `check` 报 100 条
- 应该：至少补 `"fill"`，约 0.617，并和 m1-f 说定跳动归谁、`cap` 那格给不给。细节见 `dice__m1-f.md` 第 1 条。请在上传正式图之前定，定了再出
- 把握：跑出来的
