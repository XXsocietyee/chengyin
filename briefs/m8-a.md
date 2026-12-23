# M8-a 发布者填掷骰的表（小程序）
只写：`chengyinhub-xcx/pages/publishkit/components/run-rules/`（组件、`demo.js`）和 `chengyinhub-xcx/tests/unit/dice-run-rules-form.test.js`。
先读：`chengyinhub-xcx/AGENTS.md`；现有的「d20 与角色设定」半屏 `chengyinhub-xcx/pages/publish/components/d20-settings/` 和 `pages/publish/fabu/theme-d20*.js`；同目录现有组件 `pages/publishkit/components/lines-table/`、`chapter-gate/`；原型的填表那一段 `proto/run/src/panel.js`（字段和顺序照它）。
做：
- 一组表：开关、三个门槛、骰子放在哪一站哪一段后面（选现有的站和段，看得到那句话）、四句台词、线索、没掷过那句、支线（标题、几段字、做完多一段）、圆满和遗憾的收尾、每个结局的遗憾版（列出这条主题现有的结局来填，不让人手写代码）、归零撞回几颗、哪几站扣体力／给幸运／不扣生命／宠物安静／不弹撞球（点选站）。支线那道题由 M8-b 的 `run-try` 填，你留一个位置。
- 样子、间距、控件全部照现有半屏，不另起一套。**不写说明性小字**，默认值直接填在框里；门槛旁边照原型显示过的机会。不新增页面。
- 组件属性：`value`（合同第 6 节那个对象或 null）、`stops`（站名和段落）、`endings`（代码和名字）、`readonly`；事件 `change`（整个对象）。不发网络请求。关掉开关时 `change` 给 null，但再打开时刚才填的还在。
- 填错当场标出来是哪一栏，和后端的范围一致。
- 四种宽度 320 360 390 430 不出界；最长文字不溢出；键盘弹起不挡正在填的那一栏。
- 接到半屏里的那几行属于公用文件，你不改，在 PR 里写出要加的确切代码，给 M0。
- 公用检查 `ci/xcx-check.sh` 里能在本地跑的都跑，不放宽基线。
- 合同后来加的：骰子的位置选「第几站之后」加「哪一段后面」，存 `afterChapter` 和 `afterKey`；哪几站送道具（`itemStops`，默认每一站，折起来放）。排序题那一栏可以多填一个大词 `word`。
