分支：dice/m2-b　提交：46c87aee6b04beaebc592debd3c9e8d2b57eb4e8　PR：#594
结论：可以合（最新提交的 Java 检查还在排队，变绿再按）

跑过：
- `node contract/dice-run/check.js` → 85 条全过；`node contract/dice-run/mock-check.js` → 23 条全过（在 cb69df543 上跑的）
- GitHub 检查，cb69df543：DiceRunRuntimeTest 28 过、DiceRunExtrasTest 46 过、DiceRunJudgeTest 8 过，整套还没跑完；46c87aee6 还没开始
没跑：Java 没在云端跑；真 MySQL 没跑

## 那 6 条红的 Java 测试
真修好了，不是改测试迁就代码。
- 走站引擎 `TopicRouteEngine.advance`（:52-70）只有「终点站自己也走完」才把这一局变成 COMPLETED。旧测试走到终点站门口就断言能掷结尾，是测试少走一步。新提交补了 `walk("COMPLETED")`，断言一条没删、没放宽。
- `theOtherEndingComesFromTheEndingCode` 改了分点，让体力够走到终点。原来的分法走两站体力正好归零，按合同第 3 节本来就该先撞回来（`DR_ZERO`）。
- 走完没有看的是 COMPLETED，不数站数，和合同一致。

## 问题

### 1. [重要] 分叉路线带「开场章」，开场章里又有站：在开场那一站里逐项判题、小游戏、换提示都会被拒
- 位置：chengyinhub-system/…/service/impl/TopicRouteRuntimeServiceImpl.java 的 `diceRoad`，用 `state.getCurrentNodeId()` 算该去第几站；对照同文件 :638-644（advanceOriginal）和 TopicRouteNarrativeProgress.java:144-160
- 触发：路线是分叉的（BRANCH_GRAPH），故事设了开场章，开场章里放了一站连线题，开了掷骰。开局、分点以后到这一站连一对，手机发 `check stop=这一站`
- 看到：回 `DR_ORDER`「还没轮到这一步」。合同说这个码不退回整份交，所以这题逐项做不下去。`GET state` 的 `road.now`、`road.nodeId` 也指到分叉图的起点，不是玩家在的站
- 应该：开场没做完时，该去的站是 `nextOpeningNode`（现有的走站、放行都这么认），和合同第 3 节「check、deed 只收现在该去的站」对上
- 证据：现有代码专门写着开场站和 `currentNodeId` 不是同一个时走另一条路；`diceRoad` 没看开场。DiceRunRuntimeTest、DiceRunWiringTest 都没有带开场章的分叉路线
- 把握：读代码追到的，没跑
- 不拦合并：只有「分叉 + 开场章里有站 + 掷骰」三样都有才碰到。请在真路线开掷骰以前补上，并加一条测试

## 记后补
- 支线提示做进来时，动作编号要带站号。现在是 `"dr:hint:" + seq`，支线提示和幸运换提示各数各的 seq，都从 0 开始。同一局先看支线提示再换主线提示，第二个会撞上唯一键，被当成重发：回旧状态，提示拿不到，以后一直拿不到。写成 `dr:hint:站号:seq` 就行。`item` 接 `from=ask` 时同理。
- 合同新加的 `ask`、支线提示、`misses`、`leg` 这里还没有。feat/dice-run 上的考题已经带着它们，所以合进去以后 DiceRunEngineTest、DiceRunExtrasTest 会跟底座一样红，不是这个分支弄坏的（见 dice__m2-p.md）。
- `dicePetOf` 是替身，永远回 null：手机没传 `pet` 就是阿蓬。

## 核过、没问题的
- 登录、本人、在进行：带局号的按局号加会员查，别人的和不存在回同一句；作废的局回 `DR_ENDED`；走完的局只能掷骰、支线、道具，不能改回进行中
- 重发：先看引擎认不认，再登记动作（一局内唯一），再按版本号写回。两台手机同时掷，后到的回先定的那份；做不同的事，后到的回 `DR_CONFLICT`，整笔回滚
- 没有掷骰的局：`diceRun` 空的不写出，`state_json` 不变；走了一半才开掷骰的老玩家照旧
- 下发：支线题用现有安全投影，`ok` `no`、下一步去哪、没走到的分支、另一版结局、没赢到的线索都不给
