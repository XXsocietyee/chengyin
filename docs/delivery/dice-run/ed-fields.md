# 编辑页主线七种题：每一栏填得了吗

网页的填题栏：`proto/run/src/panel.js` 50～66 行；每种题自己的栏：`proto/kinds/*/kind.js` 的 `fields`。
字段和上限照 #583 的表。文件都在 `chengyinhub-xcx/pages/publish/`。

## 网页有、现在填不了

标「只缺编辑页」的，这个分支都已补上。

| 题 | 网页的栏 | 编辑页现在 | 存在哪 | 后端收不收 | 归类 | 补在哪 |
|---|---|---|---|---|---|---|
| 选字 | 备选的字 | 没有。没有它，新画面不接，玩家只能看到旧的键盘版 | `hangman.inputMode="pool"`、`hangman.pool` | 收，最多 30 个字 | 只缺编辑页 | `temp/index.wxml`、`temp/questo-author.js` |
| 选字 | 题目 | 没有 | `hangman.prompt`，120 字 | #612 收 | 已补，等 #612 合入才生效 | `temp/index.wxml`、`advanced-game-config.js` |
| 排序 | 捋出来的词 | 没有 | `sort.word`，1～6 字 | #582 收；没开掷骰的主题照 #619 下发 | 已补 | `temp/index.wxml`、`advanced-game-config.js` |
| 排序 | 先后 | 只能删了重写 | `sort.items` 的顺序 | 收 | 只缺编辑页 | 每行加一个往前的箭头 |
| 连线 | 多出来的 | 没有 | `match.extra`，和右边合起来最多 7 条 | #585 收 | 只缺编辑页，等 #585 合入才生效 | `temp/index.wxml`、`advanced-game-config.js` |
| 选图 | 最多 6 张 | 4 张 | `qa.options` | 收，2～6 个（#612） | 有图没图都到 6 个；开了指认结案 4 个 | `temp/index.wxml`、`advanced-game-config.js` |
| 选择、选图、连线、分类、剧情选择 | 选项的先后 | 只能删了重写 | 各自列表的顺序 | 收 | 只缺编辑页 | 同排序的箭头 |
| 选择（带证据表） | 选项最多 12 个 | 4 个，超过就存不了 | `qa.options` | 收，12 个 | 只缺编辑页 | `temp/index.wxml`、`advanced-game-config.js` |
| 剧情选择 | 新写一道 | 「选择玩法」列表里没有它，只有老题打得开 | `branch` | 收 | 等组长定（`generic-gameplay-r5-editor.test.js` 写明不许列） | `node-game-catalog.js` |
| 剧情选择 | 每一段的故事 | 多行框没写上限，小程序默认只收 140 字，多的打不进去 | `branch.steps[].body` | 收，1000 字 | 只缺编辑页 | `temp/index.wxml` |
| 选字 | 从右往左读（只在 `kinds/spell` 有，`panel.js` 没有） | 没有 | 没有字段 | 不收，题面也没做 | 后端、题面都要做 | base 定了先不做 |

## 现在就填得了

| 题 | 网页的栏 | 编辑页里叫什么 | 存在哪 |
|---|---|---|---|
| 选择、选图 | 题目 | 题干 | `qa.title`，120 字 |
| 选择、选图 | 选项、哪个对、图 | 选项、设为正确答案、配图 | `qa.options[].label/correct/img` |
| 选择、选图 | 每一项的回应，答对以后，答错以后 | 选中后的反馈 | `qa.options[].fb`，300 字（#612） |
| 选字 | 答案、哪几个字缺着 | 答案、格子 | `hangman.answer`、`hangman.format` |
| 排序、连线、分类 | 题目 | 题干 | `prompt`，200 字 |
| 排序、连线、分类 | 每一条，分类归哪一类 | 同名 | `items`、`left/right`、`bins/items/answer` |
| 剧情选择 | 选项、去哪一段 | 选项、下一段 | `branch.steps[].options` |
| 选字、排序、连线、分类 | 答对以后、答错以后 | 结果反馈：成功反馈、失败反馈 | `outcomeRules.pass/fail.reply`，2000 字 |
| 全部 | 提示 | 提示 | `hintLadder` |

## 一起带上的
排序、连线题编辑后保存时保持答案对应，和 #615 同一份。
