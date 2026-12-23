分支：dice/base-fonts　提交：36a47f08b2b826bca0847e00c995e95d8efbe9d8　PR：#628
结论：改完再合
跑过：playrun-fonts、core/test、run-assets 的 node 测试 → 59 过（在前两个提交 3805bd6cd 上跑的，之后只改了素材清单）；试合 `feat/dice-run` → 3 处冲突。没跑：开发者工具、真机、`fonts.py`（没装 fontTools，也没去下原字体）。

### 1. [重要] 字体地址拼错，两套手写字都下不到；和主干冲突的正好是这一处
- 位置：chengyinhub-xcx/pages/playrun/core/fonts.js:3、:11 读 `FONT_BASE`；chengyinhub-xcx/pages/playrun/skins/assets-manifest.js:36 没有导出它
- 触发：调 `loadFonts('paper')`。`FONT_BASE` 是 undefined，退回默认图片地址，去取「默认图片地址 + `fonts-1/ma-shan-zheng.woff2`」，不是清单里素材的那个前缀
- 应该：用 `feat/dice-run` 里已经有的 `FONT_BASE`。解冲突时 `FONT_BASE` 和这里新加的 `PROP_BASE` 两个都要留；整份取这一边，字体就全退成系统字
- 证据：跑出来打印的地址就是默认图片地址，`FONT_BASE undefined`。单测没抓到：tests/unit/playrun-fonts.test.js:33 只看结尾是不是 `fonts-1/…`，请改成核对前缀
- 把握：跑出来的。下不到会用系统字，不挡做题

### 2. [重要] 和 `feat/dice-run` 有三个文件冲突，现在合不进去
- 位置：core/test/haptic.test.js、skins/assets-manifest.js、tests/unit/playrun-fonts.test.js
- 应该：先并主干再推。`core/haptic.js` 里的 `take` 要留下：主干没有这一条，story-ending 收纪念卡时正在用

### 3. [一般] 普通页面和 Skyline 页面来回走，同一套字会再下一遍（记后补）
- 位置：chengyinhub-xcx/pages/playrun/core/assets.js:114，按渲染方式分开记
- 触发：先在普通页面装过，再进 Skyline 页面：毛笔字 1.6 MB 又下一次。可以把读好的内容留着，只再注册一次
- 把握：读代码追到的

### 和 m1-c 的重叠
`tools/run-assets/` 是从较早的 m1-c 带来的：这里单张上限写 12 MB，m1-c（#598）已改成 17 MB。两边互相试合，这个目录不冲突，会取 17 MB。建议先合 m1-c，再合这条。
