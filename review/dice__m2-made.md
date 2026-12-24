分支：dice/m2-made　提交：79867e28e42f4ddb1efcb47f96ce1b0fba1cf625　PR：#707
结论：可以合（没有要拦的）
对着：`feat/dice-run` 的 53596af4
试合并：没有冲突
要不要改库表：不要。新东西都写在现有的 JSON 里

跑过：
- 三支后端叠在一起的 22 份 Java 测试 → 816 条，0 红，18 条跳过。含 `DiceRunRuntimeTest` 38、`DiceRunJudgeTest` 12、`DiceRunExtrasTest` 59、`StepCheckTest` 26、`DiceRunRulesTest` 33、`AdvancedGameRuntimeServiceImplTest` 255、`TopicRouteRuntimeServiceImplTest` 108
- `node contract/dice-run/check.js` → 98 过；`mock-check.js` → 35 过。和 PR 写的一样

没跑：真数据库、真机、整套 Java（PR 写整套 22041 条红 1 条，是缺一个音频文件）

## 老数据、老手机
- **没开掷骰的主题**：掷骰状态还是只回「没开」，不出 `made`。逐项判题判错时多一个 `text`，老手机不认识就当没有；原来的字段没少。
- **骰子放第几段（`afterPara`）**：没写就不出这个字段；老配置再存一次，一字不变。没选正文却写了它、不是大于 0 的整数，保存时会说清楚。
- **正在玩的老局**：`made` 从冻住的配置里取，没配过就是空的。老局判过的题存的是「做完了哪几类」，现在下发时换成几类，不改存着的。
- **结尾那句没写**：以前给默认那句，现在不给这个字段。小程序较量里有自己的默认话（`run-duel/engine/flow.js:81`），不会空着。
- **开场章里有站的局**：现在会认开场那一站，以前会回「还没轮到这一步」。没有开场章的局走的还是原来那条路。
- **判错的话会不会说漏答案**：还能接着做时，连线、分类、排序、点出答案的那句照样换成通用的，和整份交时同一段代码。

### 1. [一般] 升级前就做完的分类题，`rounds` 会少一类（记后补）
- 位置：chengyinhub-system/src/main/java/com/chengyinhub/business/service/support/DiceRunJudge.java 的 `shown`、`sorting`
- 触发：升级前已经全分对的一局，升级后重新打开
- 看到：合同写「全做完就等于类数」，这种老局是类数减一，因为最后一类以前没记
- 影响：`result` 已经是 `solved`，手机现在也还没用 `rounds`，看不出来。以后手机用它时，先看 `result`
- 把握：读代码追到的

### 2. [一般] 小程序还没接 `rounds`（提醒，不归这支）
- 位置：chengyinhub-xcx/pages/playrun/components/q-shell/machine.js:61 还在读 `done.cats`，服务器从来不下发它
- 所以「有一类是空的，退出再进会卡住」这件事，后端给了数，手机要改了才算好
- 把握：读代码看到的

## 收尾时对新主线 324d59f53 又验了一次
试合并没有冲突；没有重跑测试。
