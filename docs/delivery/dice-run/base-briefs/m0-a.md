# M0-a 故事页挂钩  分支 `dice/m0-a`
只能写：`chengyinhub-xcx/app.json`、`app.js`、`project.config.json`、`chengyinhub-xcx/pages/play/index.{js,json,wxml,wxss}`、`pages/play/utils/run-hook.js`、对应的 `tests/unit/`。
`components/run-stage/` 由 m0-c 写，它是唯一入口；故事页只接它一个，不直接认识别的组件。
1. 先读故事页现有流程：主题配置怎么来、答题提交、章节推进、结局、`playkit` 组件怎么跨分包引用（`componentPlaceholder`）、连续滚动。在 PR 里画一张表：开局、分点、路上一掷、支线、归零、结尾、纪念卡、宠物开关、题目换新画法，各自接在现有代码哪一行（`文件:行`）。
2. 加钩子：主题里有掷骰配置才挂 `run-stage`；没有配置时**不建节点、不发请求、不加载分包里的组件**，页面和现在逐字节一样的数据。分包没下来、加载失败时有一个能继续玩的样子，不白屏。
3. 正文里的小骰子、支线那行字、回声、图片揭开、做完的站，由故事组的组件给，接口看它们各自的 `HOOK.md`（分支 `dice/m7-*`、`dice/story-*`）。没到先留插槽。
4. 开局时从 `utils/pet-choice.js` 的 `current()` 取选中的宠物传给 `start`（pets5 组在写，没到先传空，服务器会用会员选过的）。开了掷骰的主题收起主题自己的角色按钮。题目只接 `q-shell` 一个组件，接口在分支 `dice/questions-integ` 的 `components/q-shell/API.md`。
5. 一局状态放在 `run-hook.js`：从服务器拿、恢复；杀掉重进能接上；换账号清掉。
6. 老版本遇到开了掷骰的主题要提示更新：查现有版本门槛怎么做，沿用。
7. `project.config.json` 的 `packOptions.ignore` 排除 `pages/playrun` 里的 `demo.js`、`test/`、`stub/`、`*.md`。
8. 按需取分包：`playrun` 不预下载。主题开了掷骰时，在进故事页后尽早 `require.async('../playrun/entry.js')`，拿到 `createRunApi`；没开掷骰的主题一次都不取，写测试证明。组件用 `componentPlaceholder`。取失败能重试，不白屏。
9. 请求全走 `playrun/core/run-api.js`，`send` 传故事页现有的请求函数；答完题、到站以后再读一次 `state`。合同在 `contract/dice-run/README.md`，假服务器 `contract/dice-run/mock-server.js`。
10. 故事页分包仍 ≤ 1950 KB，用 `scripts/mainpkg-size-report.js` 或现有的包大小检查给出改前改后数字。
完成：现有单元测试全过；新测试证明没有掷骰配置时 `setData` 内容和节点与改前一致。
