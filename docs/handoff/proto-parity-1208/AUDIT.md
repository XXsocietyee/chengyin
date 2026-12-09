# AUDIT — 原型对齐独立核查（lane audit，branch proto/audit-1208）

基线：master + proto/integrate-1208（= Cursor PR #94–#111 全部合入）。原型 = origin/design/prototype-web `prototype/web/mp.html`，390×844 参考截图在 `audit/*.jpg`（home / home-open3 / brief-0..4 / brief-greet / route-0 / leave-confirm / toast / finale-0..4 / gallery）。
严重度：P0 坏了 / P1 看得出的不一致 / P2 打磨。owner = 负责车道（pop / read / gates / kitsA / kitsB / xmas / theme），`audit` = 本车道已修（commit cd34098f）。
小程序路径相对 `chengyinhub-xcx/`；原型路径相对 `prototype/web/src/world/`。

## 1 · 无人认领的界面（首页票夹、出发前、导航、结算/战报）

| id | area | sev | prototype reference | mini-program | owner | status |
|---|---|---|---|---|---|---|
| AU-01 | 出发前 ·「先听 X 说两句」弹层 | P1 | core.js:176 `greet()` = `pop({k:'出发前', extra:charStage, cls:'pop--chr'})`；world.css:883-916；audit/brief-greet.jpg | pages/play/index.wxml:598 原 `.st-greet` 固定星尘深色玻璃、居中、无角色 | audit | **已修**：改用 proto-pop（按外观换皮）+ 陪伴角色静帧 + `.cbub` 气泡（城市/末世气泡色逐值） |
| AU-02 | 出发前 · 标题字号 | P2 | world.css:95 末世/城市 44px | pages/play/index.wxss:2432 一律 46px | audit | **已修** index.wxss:2433 |
| AU-03 | 首页票夹 · 季节票「圣诞寻树」 | P1 | xmasgame.js:45 `homeExtras()`：No.000 置顶默认展开，7 座城/N 棵树/免费/圣诞，「去选城市」；audit/home.jpg | pages/topic/tickets/index.js:24 只列 /api/topic/list | xmas（数据）+ audit（票面） | open：需 scripts/xmas/build-xmas-topics.js 同时生成一份 pages/topic 分包可读的 entry（分包间不能 require subpackageRoam/utils/xmas-entry.js），且仅在圣诞主题已上架时显示；不想在未上架时放一张点进去走不通的票 |
| AU-04 | 首页票夹 · 票面外观名 | P1 | home.js:21-23 票条右侧「城市 · 外观名」、读数 章/外观 | pages/topic/utils/ticket-stack.js:19-45 显示「城市定向/自由探索」、读数 站/评分；列表接口无 look_json（CmsTopicMapper.xml:131） | audit（需后端） | open：列表 SQL 加 look_json 或只回 style，属跨模块改动，留给 lead 决定 |
| AU-05 | 首页票夹 · 点票条震动 | P2 | home.js:28 open() 不震 | pages/topic/tickets/index.js:46 vibrateShort 且不看减少动态效果 | audit | **已修** |
| AU-06 | 故事页 · 返回 → 暂停确认 | P1 | core.js:181 顶栏返回圆钮 → core.js:215 `leaveConfirm()`；audit/leave-confirm.jpg | pages/play/index.wxml:184-201 故事流左上只有罗盘，无返回、无「暂停 / 回到主题列表？」 | read | open |
| AU-07 | 居中弹层组件 | P1 | core.js:84 `pop()` 全部居中弹层同结构按外观换皮 | components/proto-pop 只被本车道 AU-01 接上；游玩页其它居中弹层仍走 cy-modal | pop | open |
| AU-08 | 结算 / 战报 / 我的卡页 | P2 | 原型无对应页（只有 finale.js 纪念卡与 stop.js:153 `record()` 列表弹层） | subpackageJourney/pages/{settle,report} | — | 无原型参照，未改版式；行为 bug 见 §3 |
| AU-09 | toast | P2 | core.js:70 `.toast` 2.2s；audit/toast.jpg | 全站 cyToast | pop | 未逐像素比对，交 pop 车道 |

## 2 · 交叉矩阵（5 个正式主题 × 外观；玩家主题 4 外观 × 5 配色）

结论：5 个正式主题在 look_json 已入库的前提下各组件取到的皮肤与原型 famOf/palOf 一致；**但** docs/handoff/official-20-topics-snapshot.json 不含 look_json，外观只在未执行的 `sql/draft_20261207_theme_fixes.sql:180-189` 与 `sql/draft_20261207_parity2_look_story.sql` 里 —— 没跑这两份 SQL，5 个主题都按「legacy」渲染（点阵门、无外观背景）。三份 theme-look.js 字节一致。

| id | area | sev | prototype reference | mini-program | owner | status |
|---|---|---|---|---|---|---|
| AU-X1 | 组件单项皮肤（gate/pop/bag/answer/weather/tod/press/intro） | P1 | core.js:24 原型只有 style/pal，皮肤跟外观走 | pages/play/utils/theme-look.js:200 输出 `look-gate--…` 等 class，但**没有任何 WXSS/JS 读它**：chapter-flip/gates.js:13-21、proto-pop/deckle.js:55、proto-bag/index.js:59、play-stage/index.js:66 都只认 style；编辑器(theme-look-editor.js:23-26)与 ThemeLook.java:236-246 却允许设置 | theme（+ 各组件车道） | open：消费方改用 `themeLook.skinOf(look,key)`，否则编辑器里这 8 项是空开关 |
| AU-X2 | 陪伴角色 | P1 | character.js:52,61 | pages/play/utils/play-companion.js:59 只认主题 id 表 + 后端从不下发的 `d.companion`；look_json.companion（含 NONE）被忽略 → 玩家主题永远没角色 | audit | **已修**：companionOf 先读 look.companion + story.guide/open，NONE 不出，id 表仅兜底；测试 tests/unit/audit-companion-look-1208.test.js |
| AU-X3 | 只选「星尘」不选配色 → 存成空 | P1 | core.js:25-26 无配色回落 default | theme-look.js:182-185 serializeLook 对 `{style:'STARDUST'}` 返回 ''，play-look.js:112 判 legacy：点阵门、无星尘背景 | theme | open |
| AU-X4 | 末世 RED 门天色 | P1 | weather.js:11 + mp.html `WEATHER_OF.red='rain'` | pages/play/components/chapter-flip/gates.js:86 `RED:'storm'`（阅读背景 proto-world.js:22 与背包已是 rain） | gates | open：改 `'rain'` |
| AU-X5 | 导航弹层卡片颜色 | P1 | v4.css:160-161 `.rcard` 用 --popc/--ink，主按钮 --ink/--bg | pages/play/components/map-popup/index.wxss:5,21 写死深色 | pop | open：改 var(--lk-pop/--lk-ink/--lk-bg) |
| AU-X6 | 剧情页底色 | P2 | games.css:260 / popskin.css `.sh` 按外观 | pages/play/components/story-sheet/index.wxss:40 `var(--cy-color-bg-page)` | pop | open |
| AU-X7 | 主题没设配色 | P2 | core.js:26 回落 default | 阅读背景按章节 atmospherePreset，弹层/背包/玩法卡按 default → 同一主题两套配色 | read + theme | open：无主题配色时把当前章节 `look-palette--<preset>` 并进 lookClass |
| AU-X8 | 主题页路线底图 | P2 | core.js:123 白配色 → 白底图 | utils/map-style.js:86 kindForLookJson 没传 palette | audit | **已修** |
| AU-X9 | 外观 / 配色名称 | P1 | core.js:28 `城市`；panel.js:3 蓝 =「松绿」 | theme-look.js:30「夜城」、:50,:53「绿」 | theme | open |
| AU-X10 | 圣诞识别 | P2 | xmas.js:12-15 | XmasCardClaimApplication.java:190 认种子 createBy、:195 不查 STARDUST；xmas-play.js:19 城市/徽章按 id 表 → 复制出来的圣诞主题没徽章 | xmas | open；未发现 XMAS 漏到非圣诞主题 |
| AU-X11 | look.story 前后端口径 | P2 | data.js EXTRA/POV | theme-look.js:168-177 宽松截断 vs ThemeLook.java:275-307 拒绝 | theme | open |

主题 id 硬编码（非测试代码）：play-companion.js:23-29（已降为兜底）、item-art.js:25 `PET_KIND`（死代码）、xmas-topics.js；ThemeLook.java 无 id 门控。

## 3 · 行为 bug（真机路径追踪）

| id | area | sev | mini-program | scenario → wrong result | owner | status |
|---|---|---|---|---|---|---|
| AU-B1 | 带领场轮询 | P1 | pages/play/index.js:1283 `_suspendForeground`；onShow :855-903 | 锁屏 <60s 回来：领队轮询不重启，章节门「等待放行」卡死 | read | open：onShow 里 `_startLeadPoll()` |
| AU-B2 | 留白仪式 | P1 | index.js:1282, 4148-4210 | 仪式中切后台：传感器和计时停了但 active 仍真，回来冻住，回退按钮隐藏 | read | open |
| AU-B3 | 完成页「查看成绩 / 本局战报」连点 | P1 | index.js:10736-10746 | 压两页 | audit | **已修** `_navOnce` |
| AU-B4 | 结算页「完成」/ 返回连点 | P1 | subpackageJourney/pages/settle/index.js:259-268 | navigateBack 两次，连下面一页也退掉 | audit | **已修** `_leaving` |
| AU-B5 | 票夹「选择」连点 | P2 | pages/topic/tickets/index.js:47-50 | 压两页主题详情 | audit | **已修** |
| AU-B6 | 战报「去结算」连点 | P2 | subpackageJourney/pages/report/index.js:103-121 | 开两页结算，第二页拿不到交接 | audit | **已修** |
| AU-B7 | 安卓物理返回 / iOS 侧滑 | P2 | index.wxml:1818 全屏玩法、:1132 节点 sheet、:599 导航弹层、walk、留白、finale | 返回直接离开游玩页，进行中的玩法 UI 丢失 | pop + kitsB | open：cy-back-guard 绑上述 show |
| AU-B8 | 主题页购买 sheet / 结算分步 | P2 | pages/topic/index/index.wxml:512-535；settle 步骤 | 物理返回直接退页，丢评价草稿 | audit | open（下轮） |
| AU-B9 | 加速度计共享无引用计数 | P2 | pages/play/utils/play-help-panel.js:190-235；index.js:4163-4205 | 摇一摇充提示时开着摇球玩法 → 结束时把玩法的传感器也关了 | kitsB | open：走 utils/play-shake.js holdAccelerometer |
| AU-B10 | 提示充能 / 定向面板切后台 | P2 | play-help-panel.js:190-201；orient-lifecycle.js:24-28 | 回来进度清零 / 面板被关 | read | open |
| AU-B11 | 纪念卡陀螺仪 | P2 | pages/play/components/chapter-flip/index.js:702-724 | 只在 detached 停，后台仍监听 | gates | open：pageLifetimes.hide/show |

已核对无问题：onHide/onUnload 共用 `_suspendForeground`；定位/罗盘防重复注册；各玩法 pageLifetimes.hide；倒计时按 Date.now() 重算；续玩 key 按账号+主题+runId 隔离并清理旧局；`startStoryIntro`/章节门 `_continue` 防连点；topic 页下单防重入；结算评价 requestId 复用、断网保留草稿；play loadData 失败落错误态可重试；票夹错误态「重试」可用；答案只在服务端判。

## 4 · 触感表（原型 vibrate → 小程序）

wx.vibrateShort 一次只有一下，多段图案需定时串联（flow-walk.js:241 已这么做）。**[noRM]** = 不看减少动态效果。

| event | prototype | mini-program | status | owner |
|---|---|---|---|---|
| 站点答对 | stop.js:69 `[15,40,25]` 立即 | index.js:8142-8143 稍后 2× medium **[noRM]** | DIFFERENT（晚、叠加） | read |
| 玩法答对 | games.js:74 `[15,40,25]` | gk-result.js:41 + play-stage:317 + onComplete 2× | DIFFERENT/EXTRA（连震 3–4 次） | kitsA/kitsB |
| 站点答错 | stop.js:70 `60` | index.js:7793 light | DIFFERENT（太轻） | read |
| 玩法答错 | games.js:77 `60` | gk-result.js:51 heavy + mistake-cooldown.js:26 light | EXTRA 第二下 | kitsA |
| 开场飞越终点旗 | map3d.js:85 `[10,50,10,50,30]` | route-fly 无 | MISSING | gates |
| 章末文字消散 | finale.js:20 `[8,30,8]` | chapter-flip `_dissolve` 无 | MISSING | gates |
| 纸本门盖章 | paper.js:115 `[6,30,14]` ≈2060ms | chapter-flip:575 light 1500ms | DIFFERENT | gates |
| 纪念卡落定 | finale.js:68 `[10,40,20]` 900ms | chapter-flip:698 medium | DIFFERENT（单下） | gates |
| 纪念卡拖动吸附 | finale.js:66 `6` | 无 | MISSING | gates |
| 戳角色 ×3 / ×4+ | pet3d.js:227-228 多段 | 单下 heavy | DIFFERENT | gates |
| 角色按下 | pet3d.js:231 `6` | 无 | MISSING | gates |
| 骰子选档 / 按住 / 失败重投 | dice3d.js:276/305/340 | 无 | MISSING | kitsB |
| 掷骰 / 硬币 | dice3d.js:317… 点下即震 | diceroll:292 / coinflip:201 落地才震 | DIFFERENT（时机） | kitsB |
| 拍照快门 | games.js:220 拍下 | photocheck:229 提交时 | DIFFERENT（时机） | kitsB |
| 圣诞分享卡 / 徽章 / 结局定下 | xmasgame.js:576/619/351/640 | 无 | MISSING | xmas |
| 导航去这里（三处入口） | core.js:244 `10` | map-popup:64 有；openHeroNav/openNextStopNav/sheetNav 无 | MISSING ×3 | read |
| 票夹点票条 | home.js 无 | 已删 | MATCH（AU-05） | audit |
| [noRM] 直接 vibrateShort | — | flow-walk.js:240-244、index.js:1591/8142/8240、fe-story-gate.js:178、settle:278/288/344、landing:139、rank-board:130、map-popup:64 | 应改走 utils/motion.js haptic() | 各页 |

已匹配：飞越逐站、走到站（walk）、圣诞针织门星、纪念卡点翻、戳角色 ×1/×2、提示充能、印章入包、摇球碰边、刮卡、指认、盲品、日签、时间线、沉默点单、慢任务、圣诞挂球/卡片。

## 测试

- `npm run lint`：通过。
- `bash chengyinhub-xcx/scripts/ds-hardcode-gate.sh --ci`：红在 playkit-musiccorner / playkit-qa 的 wxss（来自 integrate-1208 合入的 kitsA 改动，不是本车道文件）；本车道新增行均带 token 或 `/* ds-ok */`。
- `bash ci/xcx-check.sh`：除上条外，「全量可点击控件动作台账」的 verify-mini-artifacts（生成物 sha）在本容器 master 上同样红，属环境/生成物问题。
- 全量 `npm run test:unit`（修测试前）：19865 项，19861 过、3 挂；3 项都是本车道改了行为后旧断言没跟上（结算/战报连点锁的桩不回调 complete、星尘白配色改白底图、角色调用多带 look），已按新行为改测试并各写一行理由，单跑 audit-f01-1122-play 40/40、theme-map-palette-1122 10/10、xfer-games2-20261207 14/14、audit-companion-look-1208 4/4。没有见到 A3 包体积那条失败。
- 包体积：相对 integrate-1208 只改 14 个文件、+75/−24 行，没有新增图片；pages/play 不到 +1KB，MAIN 0。
