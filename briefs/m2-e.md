# M2-e 规则引擎（最急，别人都在等）
只写：`chengyinhub-system/src/main/java/com/chengyinhub/business/service/support/DiceRunEngine.java`、`chengyinhub-admin/src/test/java/com/chengyinhub/business/service/support/DiceRunEngineTest.java`。
做：把 `contract/dice-run/rules.js` 写成 Java，签名照合同第 8 节。状态就是一个 Jackson `ObjectNode`，出错抛 `DiceRunEngine.Refusal`（带 errorCode 和给玩家看的中文），出错时不许改动状态。骰子由外面传进来的 `IntSupplier` 给，引擎自己不产生随机数。`DiceRunRules` 归 M2-c，你先写最小替身。
测试：直接读 `contract/dice-run/dice-run-cases.json`，**每一条都是一个用例**，不许抄一份改掉。测试的工作目录不一定是仓库根，往上找到 `contract/` 目录为止。再加：带随机种子跑 2000 局乱走，数值永远在范围里、重复请求从不改变状态、每一局都能走到结尾。
**先做引擎，10 分钟内推第一版**，再补测试。
完成：考题每一条全过，附命令和输出。
