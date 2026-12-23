# M8-b 支线的题和当场试玩（小程序）
只写：`chengyinhub-xcx/pages/publishkit/components/run-try/`（组件、`demo.js`）和 `chengyinhub-xcx/tests/unit/dice-run-try.test.js`。
先读：`chengyinhub-xcx/AGENTS.md`；原型 `proto/run/src/panel.js` 里填题的一段、`proto/run/src/run.js` 开头的 `data()`、`proto/run/src/quiz.js`；现有编辑器里各玩法怎么填（搜 `hangman`、`letterPool`、`sort`、`match`、`classify`、`branch`）；`service/support/HangmanGameplay.java` 里 `pool` 的规则。
做：
- 选题型，填这一种题要的几栏，输出**现有玩法的配置格式**（`{"kind","kit","config"}`，合同第 6 节），一个字段都不自创。先把七种题各对应现有哪个玩法、哪几个字段列成表，放进 PR。选图题对应哪一种要查清楚。
- 选字：答案和候选字两栏。候选字自动补进答案的字、去重、去空格；字太少时标出来（后端已有的「字池太薄」标准）。
- 选择题的样子跟主题走，不给发布者选。
- 试玩：填完当场走一遍，用一份假的服务器回应（照 `contract/dice-run/samples.json`），能看到赢和输两条路、支线、两版结局、归零。各题和骰子的正式组件还没合进来，先用能点的简单样子占位，留好换成正式组件的口子，写清楚口子在哪。
- 组件属性：`value`（支线的题）、`rules`（整份掷骰配置）、`look`、`pal`、`pet`（默认 `peng`）；事件 `change`、`close`。不发网络请求。不新增页面，不写说明性小字。
- 四种宽度不出界；最长文字不溢出。
- 接到页面里的那几行写在 PR 里给 M0，你不改公用文件。
