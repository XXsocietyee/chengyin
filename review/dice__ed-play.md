分支：dice/ed-play　提交：4a152668d16432207c7bb74cdfab5e5c3efab063　PR：#616
结论：改完再合（先合 #622 和 dice/questions-integ；自己要改的是第 1 条）

跑过：
- `node --test` question-try、gameplay-feedback-images-bgm、packaged-test-dirs、reduced-motion-coverage-contract，加 #622 那三份 → 70 条，69 过，1 没过。没过的是「会真位移的动画必须全部尊重减少动态效果」，底座的 GitHub 检查里也红
- 逐项判的小脚本，见第 1 条
没跑：微信开发者工具、真机

### 1. [重要] 刚采用来的排序、连线题点「试玩」，怎么做都没反应
- 位置：chengyinhub-xcx/pages/publishkit/components/q-try/index.js:126（`_check`）；q-try/steps.js 的 `order`、`match`
- 触发：从公共模板库采用一道排序或连线题（服务端把答案剥掉了），没挪过条目，直接点试玩，排一次或连一条
- 看到：配置里没有 `answerOrder`、`pairs`，`steps.check` 直接抛 TypeError，又被 `throw err` 原样抛出去。题停在那里，没有对错，只能点左上角退出
- 应该：没有答案的不逐项判，退回现有试玩画面，或者说一句「先排好先后」
- 证据：用 #622 的 `parse` 打开没带答案的配置，再交一步：`Cannot read properties of undefined (reading 'length')`、`(reading 'some')`
- 把握：跑出来的
- 不会丢东西，只是试玩用不了

### 2. [重要] 不能比 q-shell 先合
- 位置：chengyinhub-xcx/pages/publishkit/components/q-try/index.json 引用 `/pages/playrun/components/q-shell/index`
- 触发：feat/dice-run 上那个目录现在只有 contract.js 和 API.md，没有组件本体
- 看到：引用了不存在的组件，开发者工具编译会报错；能打开的话每道题也要先等一下才退回旧画面
- 应该：等 dice/questions-integ 合进来再按。PR 正文自己也写了
- 把握：读代码追到的，没在开发者工具里编过

### 记后补
- #622 第 1 条的代码这里也带着，那边改完要合过来。
- `steps.js` 和 #583 的 `fake.js` 是两份一样的判题，后者还没有排错的 `peek`，两处试玩会不一样。合成一份。

### 上次以后新加的，核过没问题
- 补丁已经放进编辑页，原来红的那条测试绿了
- 一道题错几步只发一次「错」；只给一次机会的，错了就结束
- `peek` 只在填了大词、这一次排错时有，再判一次就清掉，和 rules.js 一样
- 试玩全在本机，不发请求
