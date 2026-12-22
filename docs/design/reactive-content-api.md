# 反应式内容系统(RCS)API — L13 / 路线图 #17

> 决策 D6 = B:规则存在主题剧情配置 `journeyStory.reactive{}`,**零 DDL**。D5:不改任何剧情正文,只新增可选段。
> 思路:Valve Dynamic Response System(事实 → 规则 → 最具体者胜)+ Hades(优先级分层、只说一次、保底台词)+ Yarn Spinner(同一触发点多个候选、新鲜度)。

## 1. 数据形状(`journeyStory.reactive`)

```json
{
  "schemaVersion": 1,
  "reactive": {
    "version": 1,
    "rules": [
      { "id": "fail_fallback", "concept": "KIT_FAIL", "channel": "wrongReply", "speaker": "老张",
        "lines": [ { "id": "a", "text": "再看一眼。" } ] },
      { "id": "fail_twice_friend", "concept": "KIT_FAIL", "channel": "wrongReply", "speaker": "老张",
        "priority": 0, "once": "NONE", "cooldownSec": 0, "nodeId": 501,
        "criteria": [ { "op": "GTE", "var": "event.mistakes", "value": 2 },
                      { "op": "GTE", "var": "relation.laozhang", "value": 1 } ],
        "effects":  [ { "op": "INC", "var": "counter.laozhang_help", "value": 1 } ],
        "lines": [ { "id": "a", "text": "老朋友,我悄悄告诉你:看左边。", "weight": 1, "voice": "warm" } ] }
    ]
  }
}
```

| 字段 | 说明 |
|---|---|
| `id` | 规则 id,`[A-Za-z0-9_-]{1,32}`,主题内唯一;台词稳定 id = `ruleId/lineId`(TTS 缓存 / 审计键) |
| `concept` | 触发点:`ARRIVE` `NAV_PROGRESS` `KIT_PASS` `KIT_FAIL` `HINT_REQUEST` `IDLE` `RUN_END` `RETURN_HOME` `SHARE` |
| `channel` | 出口:`npc` `companion` `hint` `wrongReply` `finale` `share` |
| `criteria` | 条件数组,**就是** `TopicRouteEngine.conditionsPass` 的写法(EQ/NE/GT/GTE/LT/LTE、HAS_TAG、NODE_COMPLETED、AND/OR/NOT、VISIT_COUNT、ENV_IN、CHECK_RESULT…),最多 10 条 |
| `priority` | 0–9,高者先(Hades 分层:主线 > 回应 > 闲聊) |
| `once` | `NONE` / `RUN`(每局一次)/ `MEMBER`(每人一次,读本人在本主题最近 30 局) |
| `cooldownSec` | 冷却秒数 |
| `nodeId` | 可选,只在该节点生效;同分时绑节点的先于全主题的 |
| `weight` | 并列规则间随机权重;台词也有自己的 `weight` |
| `effects` | 只允许 `SET`/`INC` 写 `counter.*`/`relation.*`、`ADD_TAG` 写 `tag.*`;**只有服务端判定的触发点 KIT_PASS / KIT_FAIL / HINT_REQUEST 能带效果**,客户端能反复问的触发点写了会被保存闸 / 发布门(`CLIENT_EFFECT`)拒,引擎也不执行(反应层只决定「怎么说」,不发奖、不改判定) |
| `lines` | 1–8 句,每句 ≤ 120 字;`voice` 可选预设名 |

上限:每主题 ≤ 120 条规则、每个 concept×channel ≤ 50 条(剧情配置整体仍是 32 KiB)。

## 2. 事实(FactQuery)

事实是现有状态的只读视图,不新建存储:本局 `State` 的副本 + 注入的现算事实,于是条件求值直接复用 `conditionsPass`。

| 命名空间 | 来源 | 读法 |
|---|---|---|
| `sys.*` `clue.*` `relation.*` `counter.*` / `tag.*` `thought.*.done` / 环境键 | 本局 `state_json` | 原样(`sys.mistakes.{node}` 可用 `{node}` 占位) |
| `trust.{castId}` | `state.trust` | 数值比较 |
| `event.nodeId` `event.mistakes` `event.hintDepth` `event.elapsedSec` `event.doneCount` `event.totalCount` `event.progressPct` `event.steps` | 调用方传入的**服务端**事实 | 数值比较 |
| `event.pass` / `event.fail` | 判定结果(只有服务端判定后的调用方能给) | HAS_TAG |
| `member.runs` `member.endings` / `member.returning` `member.first` | 本人在本主题的历史局 | 数值 / HAS_TAG |
| `world.hour` `world.minuteOfDay` `world.weekday` `world.month` `world.day` | 服务端时钟(Asia/Shanghai) | 数值比较 |
| `memory.said.{ruleId}` `memory.at.{ruleId}` `memory.last.{ruleId}` | 引擎写回本局 `state.variables` | 数值比较(只读) |

## 3. 选句算法(确定、可测)

1. 候选:concept、channel 都对上;绑了 `nodeId` 的只在该节点生效。
2. 过滤:`criteria` 在事实视图上成立;`once` / `cooldownSec` 读 `memory.*`。**拿不到可写记忆时(无进行中的局)`once≠NONE` 的规则一律跳过**——宁可不说,不重复说。
3. 排序:`priority` → 条件个数(AND 求和、OR 取最小、NOT 看里面)→ 绑节点优先。
4. 并列组里先留说得最少的(新鲜度),再按 `weight` 用种子随机(种子 = 局 id + 局版本 + 触发点 + 出口 + 节点 + 事件,重试拿同一句)。
5. 规则内台词按 `weight` 随机,不连续重复上一句。
6. 没有命中 → 返回 `null`,调用方保留自己原来的文案。

写回:`commit` 应用规则效果 + `memory.said/at/last`,**必须与调用方的回执同一次 `updateStateCas`**。

## 4. 服务端 API(给 L09 提示、L10 NPC / 语音、答错回复、终章、分享接入)

### 4.1 持有本局 state 的运行期(在自己的 CAS 里提交)

```java
ReactiveLineEngine engine = new ReactiveLineEngine();
JsonNode story = ReactiveLineEngine.parseStory(NodeJourneySnapshot.journeyStory(session.getConfigSnapshotJson()));
if (ReactiveLineEngine.hasSlot(story, ReactiveVocabulary.KIT_FAIL, ReactiveVocabulary.CH_WRONG_REPLY)) {
    FactQuery facts = FactQuery.of(state).node(nodeId).outcome("FAIL")
            .event("hintDepth", depth).now(clock.instant().getEpochSecond());
    ReactiveLineEngine.Selection line = engine.select(story,
            new ReactiveLineEngine.Query(ReactiveVocabulary.KIT_FAIL, ReactiveVocabulary.CH_WRONG_REPLY, true, seedFromReceipt), facts);
    if (line != null) {
        engine.commit(state, line, now);              // 与回执同一次 updateStateCas
        receipt.put("reactiveLine", line.toPayload()); // 回执里存下,重放 / GET receipt 拿同一句
    }
}
```

> 本车道已接线:途中陪伴(`companionLine`)与客户端接口;下面四个出口的 API 已就绪,由各 owner 车道在自己的运行期里按上面的模板接线(本车道不改判定 / 提示运行期)。

- **提示(L09)**:`HINT_REQUEST × hint`。提示阶梯照旧决定「透露什么」(配额、LOCATION 禁用);反应层只挑框架台词。`hint` 出口**不得**带答案字段,发布门做答案泄露检查。
- **答错回复**:`KIT_FAIL × wrongReply`。建议顺序:`WrongReplies` 近似答案命中优先;没命中再问反应层;最后才是 `outcomeRules.fail.reply`。
- **NPC / 语音(L10)**:`ARRIVE|IDLE × npc`;语音按 `lineId`(`ruleId/lineId`)+ 规则版本缓存(`CastVoiceAudioCache`),`voice` 字段是预设名。
- **终章 / 分享**:`RUN_END × finale`、`SHARE × share`。

### 4.2 不持有 state 的调用方:`IReactiveLineService`

```java
Map<String, Object> line = reactiveLineService.query(
        ReactiveLineRequest.of(memberId, activityIdOrZero, topicId, concept, channel)
                .node(nodeId).event("progressPct", 60));   // null = 没有规则 / 没命中
```

服务自己解析本人当前局、组装事实、选句,并把记忆写回本局(CAS 带 `member_id` 与 `version`;冲突时照样返回这句,`remembered=false`)。

**独立调用(陪伴 / 客户端触发点)不递增路线 `version`**:记忆走 `TopicRouteSessionMapper.updateMemoryCas`(条件同 `updateStateCas`:本人 + 读到的 version + 进行中,但只写 `state_json`)。原因:客户端的背包操作 / 章末结算带 `expectedVersion`,一句台词若递增 version,玩家下一步就会拿到「状态已更新」。代价是若玩家的写入与它交错,这次记忆 / 规则效果会被玩家那次写带走(最多重复说一句),玩家状态不会丢。持有本局 state 的调用方(§4.1)仍与回执同一次 `updateStateCas`,那次本来就要递增。

### 4.3 客户端接口

| 接口 | 说明 |
|---|---|
| `GET /api/play/companionLine`(已有,向后兼容) | 主题有 `NAV_PROGRESS × companion` 规则时先问 RCS;`line` = 气泡一行(「说话人：台词」,旧客户端原样显示),新增 `reactiveLine` |
| `POST /api/play/reactive/line` | 表单 `activityId`(活动局)/ `topicId`(自玩)、`concept`、`channel`、`nodeId?`。**只开** `ARRIVE` `NAV_PROGRESS` `IDLE` `RUN_END` `RETURN_HOME` `SHARE`;判定类触发点一律拒。返回 `{reactiveLine: {...} | null}` |
| `POST /api/topic/reactive/table` | 作者端台词表:表单 `reactive`(JSON)或 `csv`。返回 `{reactive, rows, issues, errors, shapeError, csv}`;纯计算,不碰任何主题 |

`reactiveLine` 形状(两端渲染器读这几个键,只追加不改名):

```json
{ "text": "又见面啦。", "speaker": "老张", "channel": "companion", "concept": "NAV_PROGRESS",
  "ruleId": "nav_returning", "lineId": "nav_returning/a", "voice": "warm", "remembered": true }
```

渲染器:小程序直接显示 `line`(服务端已拼好说话人);iOS `ReactiveLine` / `ReactiveLineBubble`(说话人一行小字 + 台词)。

## 5. 作者端与发布门

- **台词表**(小程序 主题详情 → 台词表):列表 + 导入 CSV / 粘贴 / 导出 CSV;「完成」写回 `journeyStory.reactive`,随主题保存。CSV 一行一句台词,同 id 的多行合成一条规则;条件 / 效果用短语:
  `event.mistakes>=2 & has tag.met_li & not has member.first & env weather=rain|snow & done 501`、`counter.help+=1; relation.li=1; tag tag.heard`;短语表达不了的组合整格写 `json:[...]`。
- **保存闸**(`JourneyStoryValidator` → `ReactiveRulesValidator`):形状、字段白名单、事实命名空间、节点归属、上限。只在保存 / 发布侧执行,运行期读冻结快照不重验。
- **发布门 lint**(`TopicPublicationContentGuard.assertJourneyStoryReferences` → `ReactiveLint`):
  `MISSING_FALLBACK`(每个用到的 concept×channel 要有无条件、全主题、不限次、无冷却的兜底)、`SHADOWED`(被更高优先级、条件是子集且总能说的规则挡住)、`ANSWER_LEAK`(台词含某站答案;`RUN_END`/`SHARE` 豁免,`KIT_PASS` 只豁免本站)、`UNKNOWN_FACT`;`BUBBLE_TRUNCATED` 只提示。发布前检查(`collectPublicationProblems`)同样列出。
- **状态键注册**:规则里的 `clue./relation./counter./tag.` 键过既有注册闸(`StateKeyRefs.collectJourneyStory`)。
- **主题复制**:`JourneyStory.remapNodeIds` 同步重映射规则 `nodeId` 与条件里的节点引用。

## 6. kit 单一清单

`chengyinhub-system/src/main/resources/gameplay/kits.json`:每个玩法段一行 `{key, role, clientType, dispatcher, kind, mainGameplay, matrix[], actions[]}`,外加已知漂移的显式名单(`appOnlyActions` / `appActionGaps` / `appR5MainGaps` / `clientKindAliases`)。漂移测试:

- 服务端 `KitManifestDriftTest`:`GameplayOutcomeRules.MAIN_GAMEPLAYS`、`GameplaySupportMatrix` 行与 section;
- 小程序 `tests/unit/kits-manifest-drift.test.js`:`cy-playkit` 的 `KIT_TYPES`、`kit-kind.js` 角标;
- iOS `KitManifestDriftTests`:`PlayKitActionCatalog.actions`(含动作集合)、`TemplateR5Authoring.mains`;iOS 用 `Tests/Fixtures/Gameplay/kits.json` 字节副本,后端清单一改就要同步复制。
