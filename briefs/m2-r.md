# M2-r 老主题逐字段不变（只写测试，不改产品代码）
只写：`contract/dice-run/regress/`、`chengyinhub-admin/src/test/java/com/chengyinhub/business/dicerun/regress/`。
先读 `common.md` 的规矩。目标：没有 `diceRun` 的主题和局，上线前后每一个字节都一样。
做：
1. 先在 `feat/dice-run` 最早的起点（合同合入以前的那个提交，写明 SHA）上录标准答案，存成 JSON 放进 `regress/golden/`。录和比用同一段代码，录一次、比很多次。
2. 走真正的服务方法和真正的序列化，假的只有数据库、时间、骰子、单号。要覆盖：主题保存、草稿、发布（含快照）、审核后台、主题详情、开局、恢复一局、答题对和错、每种现有玩法的下发、看提示、跳过、到站、终点站（直线和有分支的都要）、结局、纪念卡、老 d20 检定的掷和重掷和休息、`state_json`、`topic_route_action` 的行。
3. 至少八份配置，全部用《最后一件失物》或瞎编的字，不写真实路线：没有 `journeyRules` 的；只有老规则的；开了 `checkEnabled` 的；有分支和多结局的；自由探索的；组队局；`journeyRules` 里有不认识的字段的；有 `diceRun` 但 `enabled=false` 的。
4. 比整段文本，不是比几个字段。字段多了、少了、顺序变了、null 变成没有，都要报，并指出是哪条路径。
5. 老局：快照里没有掷骰，主题后来开了，这一局每个出口照旧不变。
6. 数据库调用次数也比：老主题不许多查一次。
7. 用三处故意写坏的替身证明它会报错（多一个 null 字段；快照没有就去读实时主题；老检定第一次答错也扣）。
一条命令 `bash contract/dice-run/regress/run.sh`，编译以后约一分钟，互不相干的测试类同时跑。
产品代码还没推上来时，先对着起点跑，必须全过；等 `dice/backend-integ` 有东西再对着它跑，跑了哪个提交写进 PR。
