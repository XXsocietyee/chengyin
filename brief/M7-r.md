# M7-r 题里当场掉心、得星、进恢复球

分支 `dice/m7-r`，从 `origin/dice/story-real` 开，PR 目标 `dice/story-real`。先读 `01-第二批共同.md`。
下面每条是逐行对照网页查出来的，照网页改，数值写清网页源码的文件和行号。图在 `origin/dice/audit-cL2` 的 `docs/dice-audit/check/`。没开掷骰的主题一处不变。

- **L2-034** 网页答题时心没了，1.9 秒后当场开始，平时 0.5 秒；小程序题里不弹，要做完或退出这道题才开始（跑流程看到的）。看 `chengyinhub-xcx/pages/playrun/components/run-stage/engine/flow.js:293`
- **L2-035** 网页回到故事再等 1.7 秒；小程序题收起 0.64 秒就开始。看 `chengyinhub-xcx/pages/playrun/components/run-stage/engine/view.js:92`
- **L2-036** 网页 400 毫秒把故事的字退下去；小程序组件发了 quiet，故事页没接，字还在球后面。看 `chengyinhub-xcx/pages/playrun/story/host.js:83`；图 `shots/cL2-10.jpg`
- **L2-055** 1.5 秒后退下一样；网页回到没做完的那道题，小程序因为题里不弹，总是回到故事。看 `chengyinhub-xcx/pages/playrun/components/run-stage/engine/flow.js:293`；图 `shots/cL2-12.jpg`
- **L2-058** 组件一样（等 330、飞 260 毫秒）；但题里答错时不放，只换图标。看 `chengyinhub-xcx/pages/playrun/components/run-stage/engine/view.js:119`；图 `shots/cL2-31.jpg`
- **L2-060** 网页抖 300 毫秒加红边 600 毫秒；小程序题里两样都没有，平时有红边没有抖（stage 事件没人接）。看 `chengyinhub-xcx/pages/playrun/components/run-stage/index.wxml`；图 `shots/cL2-13.jpg`
- **L2-062** 组件跳法一样（1.05 秒一次）；题里走 calm，只是放大不跳，做完题才跳。看 `chengyinhub-xcx/pages/playrun/components/run-stage/engine/view.js:119`；图 `shots/cL2-14.jpg`
- **L2-063** 组件逐帧一样（只有纸本碎片背面网页红、小程序深绿，已定）；题里得星不拼、不飞，只亮图标。看 `chengyinhub-xcx/pages/playrun/components/run-stage/engine/view.js:119`；图 `shots/cL2-16.jpg`
- **L2-066** 网页满 5 颗再答对，那排亮一下；小程序数没变就不发事件，什么都没有（组件本身能亮）。看 `chengyinhub-xcx/pages/playrun/components/run-stage/engine/flow.js:85`；图 `shots/cL2-17.jpg`

要做到：题开着时答错，当场碎心、抖一下、红边；答对得星，当场拼出来飞过去；心没了，1.9 秒后当场进恢复球，补完回到那道没做完的题，做到哪一步还在哪一步。球出来时故事的字先退下去。
`run-stage/engine` 是总控的文件，base 知道你要改，只改上面点到的几处；`q-shell` 不改。普通主题的题没有心和星，一处不变。
必须有的测试：题做到一半心没了 → 球 → 回到同一题同一步 → 做完 → 下一站能走；球到一半杀掉重进；减弱动态。

每条一条测试；改了画面的，左网页右小程序各出一张（四个主题里挑差得最多的）。`index.wxml`、`index.js` 前面各行的行号不能动。别的条目不顺手改，发现了写进 PR。
