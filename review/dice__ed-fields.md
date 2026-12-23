分支：dice/ed-fields　提交：bce5106d283928b7d5ec0f0e8c0c300facb27d27　PR：#622
结论：改完再合（第 1 条改一行就行；先合 #612）

跑过：
- `node --test` station-seven-questions-editor、editor-answer-order-kept、qa-image-options-six、all-page-back-stack-contract、r17-l20-skyline-divergence-register、require-paths-resolve-1125 → 48 过，0 没过
- 自己写的小脚本：存着的答案和条目先后不一样的排序、连线题，打开不改再存一个字不变；改字、往前挪、加、删以后，答案都跟着原来那几条
- GitHub 检查，上一个提交 daa7b68f9：小程序测试红的里，和底座比多四条。三条是当时没跟上底座，合进新底座以后本机跑已经绿；剩一条见第 2 条
没跑：微信开发者工具、真机；引用这些文件的 149 份旧测试没重跑

### 1. [重要] 旧版编辑页存下的没填完的草稿，补填完以后存不进去
- 位置：chengyinhub-xcx/pages/publish/utils/publish/advanced-game-config.js:2365（`entriesKept`），用在 `withDerivedKeys`
- 触发：用现在线上的编辑页，给排序题加了一条、没填字，存草稿。升级以后打开这份草稿，把那一条的字填上，再存
- 看到：条目 4 条，存出去的 `answerOrder` 还是旧的 3 条；连线同样，3 对只有 2 对答案。编辑页自己查不出错，后端回「排序答案必须覆盖全部待排项」「连线答案必须让每一侧都恰好连到对面一条」。发布者看着题是填完的，不知道要改哪；要再挪一下、加一条或删一条才好
- 应该：条目没动过、而且原来那份答案盖得住现在的全部条目，才留原来那份；盖不住就重算。原来根本没有答案的（采用来的模板）照旧留空
- 证据：同一份草稿走 `parse` → 填字 → `serializeChanges`：改之前的代码出 `["a","b","c","d"]`，这个分支出 `["a","b","c"]`。旧代码存没填完的草稿是整份直接存、不重算答案，所以这种草稿是真的会有
- 把握：跑出来的；后端那句是读代码追到的（AdvancedGameConfigValidator.java 的 validateSort、validateMatch）

### 2. [一般] 往前挪的箭头样式没登记，一条门禁会红
- 位置：chengyinhub-xcx/pages/publish/temp/index.wxss:175（`.cg-adv-del--up`）
- 触发：GitHub 跑 r17-l17-journey.test.js 里的 skyline-webview-equiv
- 看到：「无 Skyline 门的选择器新增」三处，红
- 应该：照那条门的办法登记理由
- 把握：看 GitHub 日志

### 记后补
- 带证据表的选择题：选项要和表里的行一一对应、先后相同，可编辑页看不到那张表。现在多了「往前」（temp/index.js:1307）和加到 12 个，点了以后后端都会拒：「证据表选项 id 必须与表行 id 一致且顺序相同」。带表的题先别出这两个按钮，或者挪、加、删时连表里的行一起动。
- 剧情选择：新写时「选择玩法」里还没有它，只能改老题。发布者自己配不出一道新的，等组长定。

### 核过、没问题的
- 不带答案的采用稿：打开不拿默认答案顶上，留给后端从原题补
- 选字：旧的键盘题不变成点字；换答案、换格子以后旧字拿走、干扰字留着；同一个字出现两次就留两份
- 连线多出来的那几条清空以后，后端收空的
