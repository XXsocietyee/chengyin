# M7-s 那一页：倒下、立起、底色、上下两道边

分支 `dice/m7-s`，从 `origin/dice/story-real` 开，PR 目标 `dice/story-real`。先读 `01-第二批共同.md`。
下面每条是逐行对照网页查出来的，照网页改，数值写清网页源码的文件和行号。图在 `origin/dice/audit-cL2` 的 `docs/dice-audit/check/`。没开掷骰的主题一处不变。

- **L2-001** 角度、透明度、位置逐点一样（相差 0.3 像素内）；网页末世边沿化掉加两圈水纹加震 8，城市横条一条条收；小程序 Skyline 上末世、城市只有倒和淡出，水纹和震动没接。看 `chengyinhub-xcx/pages/play/utils/page-fall.js:28`；图 `shots/cL2-07.jpg`
- **L2-002** 立起 520 毫秒两边数一样；网页开局和结局标题先到、280 毫秒后才写正文，小程序写了 TITLE=280 但没人用，标题正文一起起。看 `chengyinhub-xcx/pages/play/utils/page-fall.js:7`
- **L2-003** 星尘、纸本、城市的纹理一样；末世网页是带天色的深蓝湿地，小程序是近黑灰（底色取纯色，不取故事底图）；城市红配色网页近黑、小程序偏紫。看 `chengyinhub-xcx/pages/playrun/components/run-ground/themes.js`；图 `shots/cL2-08.jpg`
- **L2-008** 网页亮底时顶栏后压一条淡影，最多六成；小程序各分支都没有。看 `chengyinhub-xcx/pages/play/index.wxml`
- **L2-009** 网页翻页、掷骰后停 1.6 秒不打闪；小程序打闪照自己的钟走，没有让开。看 `chengyinhub-xcx/pages/play/utils/proto-world.js:325`
- **L2-010** 网页掷骰时街景停住；小程序没有停的代码。看 `chengyinhub-xcx/pages/play/utils/proto-world.js`
- **L2-011** 网页两道边现量：上边约 131 像素起 34 像素渐显、下边留约 149；小程序写死上 118 到 196、下 70，字会从罗盘旁和底下透出来；量边的 page-edges.js 写了没接。看 `chengyinhub-xcx/pages/play/index.wxss:2366`；图 `shots/cL2-05.jpg`

`run-ground/themes.js` 是 dice 组的文件，只改末世底色和城市红那一处，PR 里写明。

每条一条测试；改了画面的，左网页右小程序各出一张（四个主题里挑差得最多的）。`index.wxml`、`index.js` 前面各行的行号不能动。别的条目不顺手改，发现了写进 PR。

- **背景层没赋值**（先做这条，003 多半就是它）：`pages/play/index.wxml` 的 `pw-bg`、`pw-sheet` 要 `worldBg`，现在全仓库只有清空、没有赋值，星云、纸纹、天都不出来。静层的画法是现成的（`utils/proto-world.js` 的 `backdrop`，`utils/play-fly.js` 的 `_briefBg` 有完整用法，后备页的做法看 `origin/dice/m1-h` 的 001c1e64）。先从提交历史里查清楚当初为什么没了，写进 PR；这一轮只给开了掷骰的主题赋值，普通主题一处不变。导成临时文件，不传大段 base64；离开页面释放画布。
