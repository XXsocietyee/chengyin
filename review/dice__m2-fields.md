分支：dice/m2-fields　提交：a249f659d4fb9a34aa85b0f271f878502001aff9　PR：#612
结论：可以合（等这个提交的 Java 检查出结果；合同那句要跟着改）

跑过：GitHub 检查，上一个提交 83d942704 是绿的；最新提交 a249f659d 还在跑
没跑：Java 没在云端跑

### 1. [一般] 不配图的选择题放到 6 个，合同和小程序编辑页还写着 4 个
- 位置：chengyinhub-system/…/support/AdvancedGameConfigValidator.java:1474-1479；对照合同第 6 节「有一个没图就还是 2～4 个」、chengyinhub-xcx/pages/publish/utils/publish/advanced-game-config.js:1832
- 触发：发布者给选择题写 5 个不带图的选项
- 看到：后端收，编辑页说「选项问答须为 2 至 4 个选项」不让存；照合同写的别的端也会拦
- 应该：三处写成同一个数。PR 正文说编辑页由 M2-c 接着放，合同也要一起改
- 把握：读代码追到的
- 不拦：现在只是多收，不会坏旧题

没有别的会出错的行为。看过：
- 选字的题目没写就没有这个字段，别的字段不变；进内容审核（`prompt` 在按字段名兜底的清单里）
- 带证据表的仍是 12 个，指认结案仍有自己的 4 个上限（AccusationTemplateSupport.java:151）
