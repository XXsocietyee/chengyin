# AUDIT — 原型对齐独立核查（lane audit，branch proto/audit-1208）

基线：master + proto/integrate-1208（= Cursor PR #94–#111 全部合入）。原型 = origin/design/prototype-web `prototype/web/mp.html`，390×844 截图在 `audit/`。
严重度：P0 坏了 / P1 看得出的不一致 / P2 打磨。owner = 负责车道（pop / read / gates / kitsA / kitsB / xmas / theme），`audit` = 本车道已修。

> 进度：第 1 版（只含首页票夹、出发前、离开确认三块的首轮比对）。交叉矩阵、行为 bug、触感表随后补入。

| id | area | sev | prototype reference | mini-program | owner | status |
|---|---|---|---|---|---|---|
| AU-01 | 出发前 · 「先听 X 说两句」弹层 | P1 | core.js:176 `greet()` = `pop({k:'出发前', t:角色名, extra:charStage, cls:'pop--chr'})`；截图 audit/brief-greet.jpg（城市外观：黄色侧条、角色立绘 + 气泡） | pages/play/index.wxml:598 `.st-greet` + index.wxss:2419-2425：固定星尘深色玻璃，文字居中，没有角色、没有外观皮肤 | audit | 修复中 |
| AU-02 | 出发前 · 标题字号 | P2 | world.css:95 末世 / 城市 `.brief__t` 44px（其余 46px） | index.wxss:2430 一律 46px | audit | 修复中 |
| AU-03 | 首页票夹 · 季节票 | P1 | xmasgame.js:45 `homeExtras()`：「圣诞寻树」票在整摞最上、默认展开，No.000，读数 城/棵树/免费/圣诞，按钮「去选城市」；截图 audit/home.jpg | pages/topic/tickets/index.js:24 只列 /api/topic/list，没有季节票 | audit | 待修 |
| AU-04 | 首页票夹 · 票面外观 | P1 | home.js:21-23 票条右侧「城市 · 外观名」（如「上海 · 星尘」），展开读数第 3/4 格 = 章 / 外观 | pages/topic/utils/ticket-stack.js:19-45 右侧是「城市 · 城市定向/自由探索」，读数 = 分钟/公里/站/评分；/api/topic/list 不带 look_json（CmsTopicMapper.xml:131 selectCmsTopicVo 无该列） | audit | 待定（需后端列表带 look style） |
| AU-05 | 首页票夹 · 点票条震动 | P2 | home.js:28 open() 不震 | pages/topic/tickets/index.js:46 `wx.vibrateShort` 且不看减少动态效果 | audit | 待修 |
| AU-06 | 故事页 · 返回 → 暂停确认 | P1 | core.js:181 顶栏左上返回圆钮 → core.js:215 `leaveConfirm()`「暂停 / 回到主题列表？/ 进度会保存在这一站…」（留在故事里 / 回到主题）；截图 audit/leave-confirm.jpg | pages/play/index.wxml:184-201 故事流顶栏左上是罗盘，没有返回钮，也没有暂停确认；只能靠系统手势离开 | read | open |
| AU-07 | 居中弹层组件未接线 | P1 | core.js:84 `pop()` 所有居中弹层同一结构、按外观换皮 | components/proto-pop/index.* 已做好，但除 sheet 子组件外没有任何页面 usingComponents 引用 `proto-pop/index`（grep `proto-pop/index"` 只有 0 处） | pop | open |
