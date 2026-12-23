分支：dice/m8-d　提交：545c70ac31762420a402989e285efbd4f0792dda　PR：#649（进 feat/dice-run 28aae710e）
结论：**改完再合**。支线试玩本身没问题，差两件：带来的 `q-try` 换成 #616 的新版；自己的测试引用了一个已经删掉的文件，和最新的目标分支合完起不来。**先合 #616，再合这一条。**

试合并：单独和 feat/dice-run 合，没有冲突。#616 合了以后再合，`q-try/` 的 `index.js`、`index.wxss`、`steps.js` 三个文件冲突。
只看了 `run-try/` 和它的测试。这一条里还带着 questions-integ、dice-integ、pet-integ 的文件，那三条要先合，不然等于绕过它们的审查一起进去。

### 1. [重要] 带来的 `q-try` 和 #616 的已经不是同一份
- 位置：chengyinhub-xcx/pages/publishkit/components/q-try/index.js、index.wxss、steps.js
- 现在：PR 里写「原样取来，一个字节没改」，取的时候是对的，后来 #616 又改了三处。这边还是旧的，少了：
  - 选字的别的写法也算对（旧的只认第一个答案，字数不同直接不判）
  - 提示从页面传进来时不丢（旧的写成 `Array`，#616 说真机上会变成空的）
  - 排错以后给一眼大词；逐项判错头一次记一次；分包没到时先盖住的底色
- 应该：先合 #616；这一条冲突的三个文件全用 #616 的，`run-try/` 不用改。
- 证据：照这个办法合好以后，`dice-run-try.test.js` 和 `question-try.test.js` 一起跑 54 条全过；再合上 #641 也没有冲突，掷骰和试玩的测试 94 条全过。
- 反过来先合这一条，#616 会在同样三个文件上冲突，还容易把旧的留下来。

### 2. [重要] 和最新的 feat/dice-run 合完，自己的测试一条都跑不了
- 位置：chengyinhub-xcx/tests/unit/dice-run-try.test.js:556，引用 `run-stage/ph/model.js`
- 触发：#623 合进来以后占位画面整个目录删了，那个文件搬到了 `run-stage/test/moves.js`。跑这份测试直接报「找不到模块」，35 条都没跑。`ci.yml` 跑 `tests/unit`，合进去就红。
- 应该：改成引 `run-stage/test/moves.js`。在临时副本里只改这一个路径，35 条全过，所以 `run-try/` 的产品代码不用动。
- 把握：跑出来的

跑过（前两行是和 28aae710e 合的那一份）：
- `tests/unit/dice-run-try.test.js` → 35 条全过。里面有真画面随机走 500 局（同屏最多两块画布、没有死路）、分包没下到、画布起不来、总控没换上都退回占位、连点快速开关收得干净
- 引用了 `publishkit`、`playrun` 的旧单测 53 个文件 658 条 → 3 没过：两条 feat/dice-run 上也没过，一条是「布局属性动画只减不增」，多出来的那一处在 `q-shell/index.wxss:29`，是 questions-integ 带来的，不是这一条的
没跑：真机、微信开发者工具；PR 里的对照图没有逐张看。

`run-try/` 里没有发现会出错的行为。PR 里问的「错几步算几次」已照合同改，和参考实现随机对过 400 局，一样。

### 审完再取一次（同一天）
这条分支没有新推送。feat/dice-run 推到了 0cbcd3e85，按新的重合一遍：没有冲突，但自己的测试整份起不来，见第 2 条。
