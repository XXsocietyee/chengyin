# M1-b 底座 core  分支 `dice/m1-b`
只能写：`chengyinhub-xcx/pages/playrun/core/`（`haptic.js`、`nudge.js` 除外）、`chengyinhub-xcx/tests/unit/playrun-core.test.js` 和同名前缀 `playrun-*.test.js`。
骨架已在。**已有函数的名字、参数、返回值不许改**，别的组正在用。补齐：
1. `touch.js`：点、拖、连线、横滑、双指取消，全部换算成组件内坐标；松手只触发一次；拖出边界、系统打断（`touchcancel`）都能收场。逻辑和 `wx` 分开，node 能测。
2. `nudge.js` 归 m1-n，不用你写。
3. `reduced.js`：是不是减弱动态。先查现有代码怎么判断（全仓搜 reduce、减弱），沿用。
4. `assets.js`：取图和字体。地址从一张清单来（M1-c 产出 `skins/assets-manifest.js`，先放空表）；同一张只下一次；失败给 null 不抛错；`free()` 放掉；同时在用的大图不超过两张。图片域名沿用现有配置，不新写域名。
5. `run-api.js`：发掷骰类请求。先读现有 `pages/play` 和 `playkit` 怎么调 `/api/play/check/`、怎么拿 token、怎么重试，沿用同一个请求工具。同一个 `rid` 重发；8 秒没回来交还给调用方；断网后恢复能接着交；重复回执只认一次。路径和字段等 `contract/dice-run/`（`git fetch` 看 feat/dice-run 或 `dice/backend-*` 分支有没有），全部集中在 `core/contract.js` 一处翻译。
`skins/` 归 m1-s，不用你写。
完成：每个文件都有测试；`node --test` 全过。先推 1 和 5，别的组等着用。
