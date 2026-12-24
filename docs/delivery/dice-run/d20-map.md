# 旧 d20 机制逐项核对

基线 `dice/base-10`（`7114a262`），只读代码，没跑编译、测试、真机。「现在用得上」= 按代码读出来的结论；标「没核实」的是猜的。

缩写：`S/` = `chengyinhub-system/src/main/java/com/chengyinhub/business/`，`A/` = `chengyinhub-admin/src/main/java/com/chengyinhub/web/`，`X/` = `chengyinhub-xcx/pages/`，`RT` = `S/service/impl/TopicRouteRuntimeServiceImpl.java`。

## 先看这 4 条

1. **现在加成最多 +10，不是 +6。** 生命 5（一心 +1）+ 做成的事 3 + 线索或支线 2，代码里没有总封顶：`S/service/support/DiceRunEngine.java:337`、`contract/dice-run/rules.js:32`。要 +6 得改规则和考题。
2. **开掷骰的主题看不到案件册。** 菜单那一行要 `!bagRunOn`（`X/play/play-tools.wxml:59`）；掷骰局的「本局线索」只有主题线索、这一局的线索、支线的礼物（`X/playrun/components/panel-items/index.js:57`）。信任以外的事实、关系、代价没地方看。
3. **掷骰和旧检定是两套，发布时就二选一。** `checkEnabled` 和掷骰不能同开（`S/service/support/JourneyRulesValidator.java:216`）；站上有检定、扣费、奖励、下一段，或有任务规则，也发不出去（`S/service/impl/TopicRoutePublicationCompiler.java:536`）。旧的加值、优劣势、大失败都带不过来，要在掷骰规则里接。
4. **念头能收、能想通，但对这套骰子没有任何加成。**

## 总表

| 机制 | 后端在哪 | 前端在哪 | 开了掷骰的主题现在用得上吗 | 要补的最小改动 | 归谁 |
|---|---|---|---|---|---|
| 加值（新） | `DiceRunEngine.java:337` 只有 `hp`、`deed`（最近 3 件）、`clue`（路上 +2）、`side`（结尾 +2） | `X/playrun/components/run-duel/engine/ui.js:19` 按 `k` 归组 | 用得上 | 总封顶 6；新来源见合同草稿 | 服务器；新图标归画面 |
| 做过的事 | 只有 `deed`（这一站的小游戏赢了）和支线做完算加值；剧情选择、拍照、答题、到过的站都不进（`DiceRunEngine.java:337`） | — | 部分 | 走 `mods`：用本局标签表达「做过某事」 | 服务器、故事 |
| 加值（旧检定） | `S/service/support/GameplayCheckEngine.java:71-97`：`mods[{var,value,when,label}]` 受 `modCap`（默认 6，`JourneyRulesValidator.java:50`）；`skill`=`counter.*` 属性和 `bargain` 不受封顶；动量、幸运重掷 `RT:869` 起的 `roll/reroll/settle`、`A/controller/api/ApiPlayCheckController.java` | `X/play/utils/journey-check-recovery.js`、`r5-player-runtime.js:45`、`X/playkit/components/playkit-journey-check/` | 用不上（见上第 3 条） | 把 `mods` 这个形状搬进 `diceRun`；`skill`、`bargain`、动量建议不搬（体力重掷、幸运面已占这个位置） | 服务器、故事（填条件） |
| `play-verdict` | 无 | `X/play/components/play-verdict/`：小游戏「过了／没过」整屏，不是掷骰判定 | 和掷骰无关 | 不用接 | — |
| 带着的东西 | 掷骰背包道具只改生命、体力、幸运（合同第 3 节；`S/service/support/DiceRunExtras.java`）；主题背包物品不进骰子 | `X/playrun/components/panel-items/` | 只能间接：回血 → 心数加成变多 | 要直接加值：主题 `mods` 条件引用标签 | 服务器、故事 |
| 优势、劣势 | 旧检定：`GameplayCheckEngine.java:55-70`（`advantageIf`／`disadvantageIf`，同时有就抵消）；遭遇视图 `S/service/impl/PlayEncounterServiceImpl.java:409`；小游戏掷骰 `rollMode`：`AdvancedActionJudgement.java:1671` | `playkit-journey-check/index.wxml:25`、`playkit-diceroll/index.wxml:14`、`X/playkit/utils/d20-renderer.js:290`（两颗取一）、作者端 `X/publish/temp/index.js:364` | 掷骰一局没有。站上的小游戏掷骰另算，只要没带结算规则或结果反馈就不在发布拦截里（`TopicRoutePublicationCompiler.java:489`，读代码得出） | `throwDie` 掷两颗取一，回 `rolls`、`mode`；两颗的画面要新做（现有的在 `playkit` 分包） | 服务器、画面 |
| 念头 | `S/domain/JourneyRules.java:45`；正文 `thought` 块 `ChapterFlowCompiler.java:50`；认领和步数 `A/controller/api/ApiPlayJourneyActionController.java:101`（`/api/play/journey/thought/sync`）；结算 `S/service/impl/TopicRouteNarrativeProgress.java:123,309`；想通后打 `thought.x.done` 标签、幸运上限 +1（`:139`） | 认领 `X/play/index.js:3860` 起；卡片 `X/play/index.wxml:309`；菜单叫「伏笔」`X/play/play-tools.wxml` | 收、显示、走路想通：代码上不受掷骰影响（没核实实跑）。加值：**没有**；+1 的是旧幸运 `sys.luck`，不是掷骰的 `stat.luck` | 掷的时候数 `thought.*.done` 标签，每个 +1，`k=thought` | 服务器、画面 |
| 内心声音 | 五种：规矩／窗外／心／精密／咔哒，`ChapterFlowCompiler.java:55`；条件 `when` 只认一个标签 `HAS_TAG`（`tag.*` 或 `thought.*.done`，`:58`）；按本局标签下发 `A/service/play/PlayNodeQueryApplication.java:772,853` | `X/play/index.js:209,4383`；`index.wxml:303`；`odd` 档位高时换名字 | 出得来（同一个故事页；没核实实跑）。**不跟 HP、幸运走**，这条链上没有读 `stat` 的地方 | 想让掷骰影响它：掷完往本局打 `tag.*`，现有 `when` 就能用；要按心数分，`when` 得加一种条件 | 服务器、故事 |
| 信任 | `state.trust`；剧情分支 `recordStoryBranch`（`RT`，接口 `/api/play/run/branch`）、站内选项 `RT:4467`；结局按信任挑 `S/service/support/CastRunRules.java`、`PlayJourneyStoryServiceImpl.java:532` | `X/play/utils/cast-play.js:80-170`；结局页 `X/play/index.wxml:1364` | 主线用得上，掷骰结局的 `endingId` 也按信任挑（`RT:5133`）。**掷骰支线那道题的选项不结信任、不结 `effects`**（`RT:5057` 只判对错和记下选了哪条） | 支线要影响信任的话，在 `diceSide` 里接 `applyTrust` | 服务器 |
| 代价 | 本局 `tags` 里的 `tag.*`：来自选项 `effects` 或旧检定 `failCostTag`（`RT` 的 `settle`）；读 `S/service/impl/PlayJourneyReadServiceImpl.java:208` | 案件册 `X/play/utils/play-topbar.js:99-125` | 选项 `effects` 照记（合同第 6 节；需主题开 `stateEnabled`）；`failCostTag` 走不到；**看不到**（第 2 条） | 掷输打 `tag.*`；案件册并进「本局线索」 | 服务器、画面 |
| 人物 | `castConfig`（主题字段），`S/service/support/CastConfigSupport.java` | 菜单「人物表」`play-tools.wxml:55` 一带 | 用得上 | 无 | — |
| 案件册 | `GET /api/play/journey/casebook`（`A/controller/api/ApiPlayJourneyReadController.java:31`）：`clue.*` 事实、`relation.*` 三态、代价、日志 | `play-topbar.js:99`、`play-tools.wxml:59` | 接口在，**入口被藏**（第 2 条） | 掷骰局的线索面板里追加案件册四组 | 画面 |
| 掷输走另一条路 | 掷骰只有固定两处：路上没过 → 一句 `miss`、没有支线（`S/service/support/DiceRunView.java:87`）；结尾没过 → `lose`／`bad` 遗憾版。开局没过 → 没线索 | 故事页掷骰组件 | 只有上面两处 | 现有的分叉（章节 `branch` 块、路线图边、条件正文）掷骰都不写进去。最小做法：掷定后打 `tag.dice_mid_ok/no` 之类，让现成的 `when` 和路线条件读；手机掷完要重拉章节（`X/play/utils/dice-run.js` 里没看到掷完重拉 `/api/play/nodes`，没实跑核实） | 服务器、故事、画面 |
| 大成功 20 | 直接赢、不算加成：`DiceRunEngine.java:350`；开局同样（`:78` 起） | `X/playrun/components/run-win/engine/timeline.js:26`（`crit` 档，单独时长、镜头、光圈）、`word.js:8`「掷出 20」、`run-duel/engine/flow.js:221,250` | 用得上 | 无 | — |
| 大失败 1 | **没有规则**。幸运 ≥1 时掷 1 落在幸运面，反而赢（`:352`） | `run-win/engine`、`run-duel/engine/flow.js` 里没搜到给 1 的分支 | 用不上 | 骰子对象加 `fumble`；画面加一档。要业主定：幸运面盖不盖得过 1 | 服务器、画面 |
| 大成功／大失败（旧） | `natAuto`、`critEffects`／`fumbleEffects`、`fumbleExtraDamage`：`GameplayCheckEngine.java:94`、`RT` 的 `settle` | `playkit-journey-check/index.js:44-90,223`、`playkit-diceroll/index.js:41-51` | 旧主题照旧 | 掷骰局要额外后果就用上面的标签做法 | — |

## 合同草稿

只加字段，不改现有字段含义。手机端**不新增接口参数**：加值、优劣势全由服务器算。

发布配置 `journeyRules.diceRun`（名字照旧检定）：

```jsonc
{
  "bonusCap": 6,                     // 不写 = 不封顶（已开的局照旧）
  "thoughtBonus": 1,                 // 每个想通的念头 +n；不写 = 0
  "mods": [{"label":"…","value":1,"at":["mid","end"],"when":{"type":"HAS_TAG","tag":"tag.kept_letter"}}],
  "advantageIf":    {"mid":[/* 同旧检定的条件 */], "end":[]},
  "disadvantageIf": {"mid":[], "end":[]},
  "fumble": false,                   // true = 掷出 1 必输
  "outcomeTags": {"mid":{"ok":"tag.lost_item_found","no":"tag.lost_item_missed"}}   // 《最后一件失物》举例
}
```

`run` 里的骰子（`mid`／`end`）：

```jsonc
{
  "n": 14,                                   // 仍是取用的那一颗
  "rolls": [14, 6], "mode": "advantage",     // 只有优劣势时才有
  "bonus": [{"k":"hp","n":1},
            {"k":"thought","n":1,"key":"umbrella"},
            {"k":"mod","n":1,"label":"…"}],  // 服务器裁到合计 ≤ bonusCap，各项相加仍等于实际加值
  "fumble": true                             // 只在 true 时出现
}
```

旧小程序：

- `n`、`total`、`need`、`ok` 含义不变，多出的字段不读。
- `run-duel` 按 `bonus[].k` 归组画图标（`ui.js:19`、`fields.js:3` 的顺序表只有 `hp deed clue side`）。新的 `k` 在旧版上画不画得出来**没核实**，发布前要拿旧包试。
- 第一版 `value` 只给正数：`ui.js` 扣数用 `Math.max(0, …)`，负数会画错。
- 配置要冻进开局快照（合同第 7 节），老局不受影响。
- 要同步改：`rules.js`、`dice-run-cases.json`、`mock-server.js`、Java 规则。改合同要后端组长点头。

## 没核实

- 没有实跑任何一项；「用得上」都是读代码得出的。
- 掷骰主题里念头认领、内心声音条件下发在真机上的表现。
- 宠物画面、台词里对掷出 1 有没有单独反应：只搜过 `run-win/engine`、`run-duel/engine/flow.js` 和几处台词文件，没有逐个组件看。
- 「合计最多 +6」按任务书当目标写；是不是连生命的 +5 一起算，要业主定。超过时先裁哪一项也要定。
