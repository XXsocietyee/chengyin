分支：dice/m2-r　提交：e92d813e323ba882cad0b325a660ceb5ce389d1b　PR：#640
结论：改完再合（PR 自己也写着还没做完：和别的分支还没比完，还差三处「故意写坏」的检查）

跑过：读代码；查标准答案里的内容（没有报错堆栈，没有 5xx 假答案，没有真实剧情、地址、密钥）
没跑：`contract/dice-run/regress/run.sh` 要编译整个后端，没在云端跑；这个提交在 GitHub 上没有检查记录

### 1. [重要] 标准答案没法收下「合同同意的变化」，#632 一合进来，默认那一套 Java 检查就一直红
- 位置：contract/dice-run/regress/run.sh:13（`--record` 写死回到起点提交去录）；chengyinhub-admin/src/test/java/…/dicerun/regress/OldThemeKitsTest.java 的 `kits1`；contract/dice-run/regress/golden/kits1.json 里选字题的 `slots`
- 触发：#640 和 #632 都合进 feat/dice-run，GitHub 照例跑 chengyinhub-admin 全部测试
- 看到：合同第 9 节让普通主题的选字题空格子多一个 `stub`；标准答案是 `{"i":0,"kind":"BLANK"}`，一个字节一个字节地比，`kits1` 必红。想重录也录不进去：`--record` 永远拿起点那份老代码来录，录出来还是没有 `stub`
- 应该：留一张「同意的变化」清单（哪一步、哪条路径、合同第几节），比的时候先扣掉；或者 `--record` 可以指定在哪个提交上录，并要求写明原因。不要整份放宽
- 把握：读代码和标准答案追到的，没跑

### 2. [重要] 逐条 SQL 都算进标准答案，又放在默认那一套里，别组正常改查询也会红
- 位置：Difference.java 的 `sql`；四个 `OldTheme*Test` 类名以 Test 结尾，pom 的 surefire 没有排除
- 触发：任何人给存主题、开局、答题多加一次查询，或给某条查询多加一个条件，和掷骰无关
- 看到：Backend tests 红，提示「数据库语句原来 N 条，现在 M 条」；而且同第 1 条，没有正当的办法更新
- 应该：掷骰这阵子由 `run.sh` 单独跑，放进只有它才编的目录；或者默认那一套只比接口回来的文本，SQL 条数只在 `run.sh` 里比
- 把握：读代码追到的

### 核过、没问题的
- 走的是真的接口、服务、Mapper、XML 和序列化，换掉的只有库、Redis、时间、随机数、内容审核
- 改字节码定住时间和随机数，关掉以后每个调用回到 JDK 原来的，不影响同一个进程里别的测试
- 十二份里有「骰子关着」和「开局以后主题才开骰子的老局」，正好对着合同第 7 节
- 多一项、少一项、换顺序、null 变成没有，都算不一样，不会漏
