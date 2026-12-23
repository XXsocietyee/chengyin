分支：dice/m2-r　提交：cba3d926e6022052e03394d457c4f6fcb427ad3c　PR：#640
结论：可以合（只有测试和标准答案，没有产品代码）

跑过：
- `bash contract/dice-run/regress/run.sh origin/dice/m2-r` → 全过，文本和 SQL 都比，编译以后最慢一组 30 秒
- 拿它去比 m2-y → 红 8 条，指得出是哪一步、哪个字段（见 m2-y 的报告）。说明它真会失败
- GitHub 上这个提交的 Backend tests：查的时候在重跑，没有结果。PR 评论说前一次整套只红一条别处的并发测试
没跑：整套 22035 条；真的 MySQL（这组用的是 H2）
和 feat/dice-run（28aae710e，审完又用 6ee9cebe0 试了一次）试合并：没有冲突

### 上次的问题（e92d813e）
- 1 标准答案收不下合同同意的变化：**已改**。`agreed.json` 写明哪一步、哪条路径、合同第几节，只扣那一处；`stub` 只放过还空着的格子。`CatchesMistakesTest.agreedListLetsOnlyThatThrough` 验了旁边几种（放错格子、多别的字段、小数写法变了）照样报
- 2 每条 SQL 都算进默认那一套：**改了大半，剩一处**。`OldTheme*Test` 平时只比文本了；但 `CatchesMistakesTest.standsAloneChangeNothing`（第 94 行）写死 `withSql = true`

### 记后补
1. `CatchesMistakesTest.java:94`：别组给开局或答题正常多加一次查询，默认整套里这一条还是会红，而 `agreed.json` 又没有办法登记 SQL 的变化。把这里的 `true` 换成 `Boolean.getBoolean("regress.sql")` 就行。证据：和 m2-y 合在一起、没开 SQL 开关时，这一条的报错里有「数据库语句 16 条，第 16 条不一样」
2. `agreed.json` 的 `.diceRun` 那一条只写给 `diceOff` 一份，以后别的「关着」的例子要另外登记；这是对的，不是错，记一下

### 核过、没问题的
- 没开掷骰的十二份老主题，在这个提交上逐字段一样
- 在两个时区的机器上都过（这里是 UTC，GitHub 那边是东八区）
- 合同同意的变化以外，多一项、少一项、换顺序、null 变没有，都会报
- 标准答案里没有看到密钥、服务器地址、真实剧情
