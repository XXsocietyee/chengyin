# M7-u 故事页细处

分支 `dice/m7-u`，从 `origin/dice/story-real` 开，PR 目标 `dice/story-real`。先读 `01-第二批共同.md`。
下面每条是逐行对照网页查出来的，照网页改，数值写清网页源码的文件和行号。图在 `origin/dice/audit-cL2` 的 `docs/dice-audit/check/`。没开掷骰的主题一处不变。

- **L2-012** 网页停 0.9 秒就展开；小程序往回滑 24 像素或到底才展开（pillRest 写了没接）。看 `chengyinhub-xcx/pages/play/utils/flow-walk.js:223`
- **L2-013** 网页气泡碰到「边走边听」时按钮让开；小程序判断函数 yields 写了，页面没用。看 `chengyinhub-xcx/pages/play/utils/page-edges.js`
- **L2-014** 网页气泡在宠物左边、最宽 236；小程序在头顶、最宽 190。看 `chengyinhub-xcx/pages/playrun/components/run-pet/bubble.js:5`
- **L2-020** 记号、答案、132×88 小图、圆角都一样；「已完成」网页透明度 50%、小程序 72%（纸本牛皮配色 94%）。看 `chengyinhub-xcx/pages/playrun/components/story-echo/index.wxss:16`；图 `shots/cL2-01.jpg`
- **L2-021** 画法一样；网页按整局错几次缺口、按一次答对的比例画弧，小程序每一站只算自己的，一次答对画整圈。看 `chengyinhub-xcx/pages/playrun/story/place.js`；图 `shots/cL2-03.jpg`
- **L2-022** 网页是毛笔手写体；小程序故事页没把手写字体名传给回声，真机会落到系统楷体。传了字体时四套笔迹、断行一样。看 `chengyinhub-xcx/pages/play/index.wxml:297`；图 `shots/cL2-15.jpg`
- **L2-024** 静态一样；网页线一直在走、箭头每 2.6 秒点一下，小程序线和箭头一起来回走；纸本、末世的线两头没有网页那样收尖。看 `chengyinhub-xcx/pages/playrun/components/story-side/index.wxss`；图 `shots/cL2-02.jpg`
- **L2-107** 网页「第一章 · 主题名」，小程序「第 1 章 · 主题名」；纸本章名网页楷体、截图里小程序是黑体；末世主色待换橙。看 `chengyinhub-xcx/pages/play/index.js:5569`；图 `shots/cL2-05.jpg`
- **L2-112** 网页左右滑过 70 像素，故事和宠物互换；小程序故事页没有左右滑，只能点宠物进。看 `chengyinhub-xcx/pages/playrun/components/run-stage/engine/flow.js:187`
- **L2-114** 网页纸本每走一站多一个红印；小程序没有。看 `chengyinhub-xcx/pages/play/index.wxml`；图 `shots/cL2-09.jpg`
- **L2-116** 排法、实色圆一样；网页纸本直接写在纸上，小程序纸本垫了一张灰底卡片；末世主色待换橙。看 `chengyinhub-xcx/pages/play/index.wxss:2371`；图 `shots/cL2-30.jpg`

021 按整局算：把每一站的 `misses` 加起来定缺口，一次答对的站数除以做完的站数定弧长；服务器没给的不推算。112 左右滑不能和上下滑抢手势，也不能挡系统的侧滑返回。114 只在纸本。

每条一条测试；改了画面的，左网页右小程序各出一张（四个主题里挑差得最多的）。`index.wxml`、`index.js` 前面各行的行号不能动。别的条目不顺手改，发现了写进 PR。
