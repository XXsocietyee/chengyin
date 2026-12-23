分支：dice/m2-y　提交：edba567243031a8128ae1262383ab139d94cfdd8　PR：#691
结论：改完再合

跑过：
- `check.js` 94 条、`mock-check.js` 33 条 → 全过
- 五个分支合在一起，跑改到的 Java 测试 730 条 → 红 10 条，全部来自这个分支（见第 2、3 条）；`WordStripTest` 7、`SpellStubsTest` 1、`ShownOrderTest` 2 都过
- 用 #640 的 `run.sh` 单独比这个提交 → 18 条红 8 条
- GitHub 上这个提交的 Backend tests → 失败，2 条，就是第 3 条那两个
- 自己写的小脚本：排序、连线 2～5 条的全部答案，空数组、缺字段、只有一条、编号一样；三种字体、17 个词、3～6 条的开场大字
没跑：真机；单独这个分支的整套 Java（用的是合在一起的那份）
和 feat/dice-run（28aae710e）试合并：没有冲突

### 1. [严重] 答案泄露，有两处，见总结
- 位置：AdvancedGamePublicProjection.java:522（`awayFrom`）；WordStrip.java:69（`first`），由 AdvancedGameRuntimeServiceImpl.java:3610 和 DiceRunSide.java:64 下发
- 应该：答案不下发；排序只有在作者填了大字、而且已经答错过一次以后，才许露出哪条在哪个位置（合同第 9 节 `peek`）
- 把握：跑出来的。怎么触发不写在这里

### 2. [严重] 没填大字的老排序题，回应里多了一个字段
- 位置：AdvancedGameRuntimeServiceImpl.java:3610，`value.put("hasWord", …)` 不看有没有填
- 触发：任何老主题打开、答错、答对、重新打开一道排序题
- 看到：`$.data.playKit.sort.hasWord 多出来了，值是 false`。`run.sh` 比出来的 rules、unknown、check、team、oldRun、diceOff、kits3 七份都变了，存进库的回执也跟着变
- 应该：老题没有大字，回应一个字节不变。只在填了大字时下发 `hasWord:true`，没填就不带；或者只放进掷骰的局。手机那边「没有这个字段按有大字画」的约定要一起改
- 后果：#640 和这一个谁后合，谁就让整套 Java 检查变红

### 3. [重要] 两条原有的检查红了，其中一条守的正是「下发的先后和答案无关」
- 位置：AdvancedGamePublicProjectionTest.java:316 `matchDisplayOrderIsIndependentOfThePairs`；MatchExtraTest.java:28
- 触发：老连线题打乱以后碰巧和答案一样
- 看到：换一份答案，下发的右边先后就变了
- 应该：这条检查是对的，不要改它来变绿。要么先后只由题面决定，要么用服务器私有、玩家推不出来的种子重新打乱
- 老题也受影响：没填大字的老排序、老连线，碰巧一样时先后会变，不是「老题一点不变」

### 核过、没问题的
- 不会死循环：只挪一位，没有循环。空数组、缺字段、只有一条、编号重复都不报错
- 条目文字一样时按编号比，照常返回
- 大字太长、有字没有轮廓、答案里没有这一条：不下发，不报错
- 残字补全：3737 行里只改了 49 个字，补的是框里面的笔画；没有把字本身放进去

### 记后补
- 三份字形表解开以后约 16 MB，第一次遇到填了大字的题才读进来并一直留着；发版前看一眼内存
- 合同第 9 节写着排序的 `peek` 是唯一例外，这次加的 `first` 和它对不上，定下来以后两处要一致
