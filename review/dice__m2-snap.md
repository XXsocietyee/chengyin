分支：dice/m2-snap　提交：8922b2fdd014023f811bd56f0420bf1c820d4f20　PR：#698
结论：可以合（一条记后补）
对着：`feat/dice-run` 的 53596af4
试合并：没有冲突。和 `dice/m2-made`、`dice/m2-desc` 三支叠在一起也没有冲突，能编译
要不要改库表：不要，也不加索引

跑过：三支叠在一起，相关 Java 测试 22 份 → 816 条，0 红，18 条跳过（`DiceRunEngineTest` 自己跳的）。里面有这支新加的 `TopicRouteSessionBigSnapshotTest` 2 条（用的是内存库 H2）
没跑：真 MySQL。照任务要求没在云端起数据库，所以「超过 256KB 不再报错」我没有亲手复现，只有 PR 写的测试机结果

## 三个问题
**大快照读写：读的写法对，写没有动。** 五条查询都改成先挑编号、再按编号取整行。写入、更新、加锁那几条没改。

**老局：不受影响。** 只换了取法，取出的列一个没少，默认实例还是最早两条、历史还是新的在前。测试把结果和顺序都对过。

**并发改同一局会不会丢：不会比以前差。** 加锁取局（`for update`）和按版本号更新的那几条一个字没改。取当前局现在是一句话里先找最大编号再取那一行，两步在同一次读里，看到的是同一份数据。
- 把握：读代码追到的，没有跑两边同时写

### 1. [一般] 「走完的局」那条，在很小的表上可能还会带着整行排（记后补）
- 位置：chengyinhub-system/src/main/resources/mapper/business/TopicRouteSessionMapper.xml:169 `selectCompletedByMember`
- 触发：数据库自己决定先读哪张表。会员的局数和整张表差不多多时（多半是测试库），它可能先扫整张局表，再排，大快照就又进了排序
- 应该：把 `join` 写成 `straight_join`，固定先读挑出来的编号
- 把握：没把握，没有在 MySQL 上看过执行计划。PR 说测试机上 500KB 时这条正常

### 2. [一般] 别的表还有同样写法（记后补，不归这支）
- `GameRuntimeSessionMapper.xml` 的 `selectByOwner`、`selectPlayerSessionsByTopic` 等也是带着配置和进度一起排。那里只装一站的内容，一般到不了 256KB；一站写得特别长时会一样报错
- 把握：读代码看到的
