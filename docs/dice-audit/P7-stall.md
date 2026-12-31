# P7 · Skyline 停帧排查

## 修改边界（动手前记录）

仅处理小程序画布和原生组件的生命周期。共享区预计涉及 `pages/playrun/components/run-pet` 的停画、截图回调和节点清理，以及必要时 `pages/play/index.wxml`、`index.wxss` 的挂载条件和隐藏方式。保持原来的画面、时间常量和判题链。遮罩、锁、业务状态和《圣诞颂歌》交给原负责人。**合并前移除仅用于此分支的 .github/workflows/line-1231.yml**。

## 证据范围

据甲组描述，07:55:50.6 选图答对后 ready 与停帧重合，脚本仍有心跳，查询 done 停在 91，两张地图均为 0。线程快照只说明采样时 UI 和 raster 睡眠、GL 和 JS 线程有活动，无法定位具体画布、等待对象或因果。Surface.release 警告、PSS 和 GL 用量也不能单独证明泄漏或死锁。云端没有手机和原始快照。下文把代码中能复现的时序缺口与引擎假设分开。

## 微信资料核对

- [基础库日志](https://developers.weixin.qq.com/miniprogram/dev/framework/release) 3.18.3（2026-12-04）列插件菜单、鸿蒙录音、横屏窗口信息，未列此类停帧。应另记 wx.getSkylineInfo 的引擎版本、微信客户端、机型和系统。
- [Skyline 引擎日志](https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/changelog.html) 0.9.8 修复 display none 的 Canvas Node 查询不回，0.9.10 修复 canvas 布局完成回调不触发，1.2.0 修复 snapshot 部分渲染异常，1.4.14 修复移除子组件可能崩溃。1.4.22 的手势返回卡死和 1.4.24 的 swiper transformer 卡死各有特定条件。不能把历史记录直接套在这次故障上。
- [canvas](https://developers.weixin.qq.com/miniprogram/dev/component/canvas.html) 的 WebGL 从 2.7.0、2D 从 2.9.0 支持，官方建议 WebGL 真机预览。[toDataURL](https://developers.weixin.qq.com/miniprogram/dev/api/canvas/Canvas.toDataURL.html) 从 2.11.0 支持，同步返回字符串。[canvasToTempFilePath](https://developers.weixin.qq.com/miniprogram/dev/api/canvas/wx.canvasToTempFilePath.html) 是异步导出，旧接口应在 draw 回调中调用。[1.7.0](https://developers.weixin.qq.com/miniprogram/dev/framework/release/v1.html) 记录不可见时导出失败和 crash，[2.12.2、2.17.0](https://developers.weixin.qq.com/miniprogram/dev/framework/release/v2.html) 也记录不可见时导出失败。
- [snapshot](https://developers.weixin.qq.com/miniprogram/dev/component/snapshot.html) 从 3.0.1 支持，离屏可移出屏幕，不可用 display:none 或 visibility:hidden 导出。picture 模式冻结子树。它与 Canvas 导出是两套接口。
- 开放社区有 [华为 P10 导出 create bitmap failed](https://developers.weixin.qq.com/community/develop/doc/000ee6527b8b58b7a5abe99925b000) 和 [小游戏 WebGL drawElements 闪退](https://developers.weixin.qq.com/community/develop/article/doc/000ac6fc7f44800bc7bfee0bd56c13) 个案。前者是导出失败，后者是小游戏崩溃。未找到能核实 3.18.3 上 WebGL、toDataURL、snapshot 或临时文件导出导致本例整页停帧的官方结论。两帧间隔是待验证的工程假设。

## 进题和答对时间表

以下均为 `chengyinhub-xcx/` 下的源码时序。毫秒数取自配置、动画和保护定时器，真机没有这样的逐帧记录。相邻的 setData 可能被视图层合并。

| 事件 | 挂载、绘制、换图与退出 | 本线验证点 |
|---|---|---|
| 故事停留 | `pages/play/index.wxml` 挂故事、天空图层和 `#diceStage`。掷骰局由 `run-stage/engine/view.js` 决定子树。角落宠物画 2D，故事底、云、雾、星空烘成图。 | 地图按条件出现，现场两图均关。天空动不代表在屏 Canvas 持续画。 |
| 点题 | 独立题由页面 `#qShell` 接手。掷骰局 `run-stage/index.js::_paint` 原来整包更新 d，同时撤角落宠物、挂 q-shell 和 run-feel。后者没有事件时没有画布。 | 现在已挂过的角落宠物只藏宿主，停钟、回收画笔与图，保留空节点。题壳自己的宠物另算。 |
| 开场 | `q-shell::_enter` 查 `.qs__entry`，2D 画故事字，首帧 ink。进度到第一段末就开真实题，第二段末停画。原有进场保护约 1400 ms。 | 允许进场与题面短时重叠。现在释放进场后留两个帧回调，撤进场，等提交和下一拍再开题宠。 |
| 可答 | 根据 kind 只进一块实时题板。选图在 `q-image/engine/pics.js` 预取或解码、裁切，交绘制器贴纹理。WebGL 不可用时原来一个更新换 2D。 | 四种双画布题先释放旧板，分开撤挂。逾期节点查询不能覆盖新节点。 |
| 答对 | 收到回执进入 right，题板完成最后一笔并导出。GL 同一绘制周期 readPixels 翻正，2D 读像素或重绘，把结果交给离屏 PNG。保留原有停留和亮光动画。 | `q-kit/shot.js` 在 stage 作废时结清导出，迟到或重复回调不再碰画布。同步读取仍可能阻塞，JS 无法取消已进入原生层的工作。 |
| read 与 ready | `machine.js` 的按钮 ready 和子题通知可提交的 onReady 是不同信号。掷骰局非终局可以先亮继续。量说明文字有最多 6 次重问。成品图先压在题面上，等待 image load，原有 300 ms 等待到点允许沿用画布移动，补偿最多 34 ms。 | 原来 hold 变 false 的一次 setData 会让 wx:if 同时拆题。现在成功换图的提交回调才停画、清贴图、释放并等两拍。图失败保留兜底，图序号拦旧回执。仅见 ready 不能证明已换图。题壳 14 秒保护期先到时，状态机还能接图，原来界面却只在回复文字改变时重排，画布继续留着。现在只补图，不重发 read，旧测量作废。若 13.8 秒已拿到图，620 ms 亮光尚未结束时先触发保护计时，旧代码也会清掉带图回调。现在在原时点接住同一回执的截图。 |
| 继续 | done 把成品图交故事，等落点后飞回，原有飞行动画 620 ms。场景 leave 时角落宠物可回到原位。 | 有飞行动画时在淡出后 300 ms 收剩余画板与题宠；无图、减弱动态走直接收壳时也先回收，点击当拍交回执，空节点延后撤。计时器和业务判定不延长，视觉交接另占帧。 |
| 返回或突然卸页 | 题宠退出，题面淡出，进场字倒放，原有收尾期限 240 或 900 ms。 | 宠物先释放再撤，再挂倒放画布，题面在淡出后收。刚返回就重新打开同类题时，旧组件会带着停掉的画笔被复用。现在有画布在退时等旧树撤完再另拍打开，没有画布要还时仍立即打开。宿主直接销毁时同步停止和作废，无法在已经拆走的节点上补等两帧。 |

## 节点清单

路径缩写 `Q` 表示 `pages/playrun/components/`，`K` 表示 `pages/playkit/components/`。未标注的组件入口均为各自的 index.wxml 和 index.js。下表分清屏上节点与临时离屏画布。单次导出完成后使用图片的行，不再有对应的逐帧绘制。

| 组件与节点 | 挂上与绘制 | 导出、接替、撤下及风险 |
|---|---|---|
| Q/q-shell .qs__entry、.qs__pet | inky 或 entry 挂 2D，进入、倒放；pets 挂 Q/run-pet | 字直接退场，不截图。旧查询、进题与返回的交换见上表。still 回看走静态分支。 |
| Q/q-choice .qc__cv、q-story .qst__cv | WebGL 文字选择、剧情，缺 GL 走普通排版 | 选择结果或最后一句交题壳，剧情可自动继续。切段重用画板，关闭释放。 |
| Q/q-dot .qd__cv、q-order #order、q-table .qt__cv | 2D 句号、排序和表格。句号受 alive 控制 | 末笔交图，题壳保留到替图可用；句号无图收口单独测。 |
| Q/q-image .qi__cv、q-match .qm__cv、q-sorting .qso__can、q-spell #gl/#flat | WebGL 与 2D 互斥，分别画图片、线、分类纸张和字块。拼字/猜字母共用，拼字还有 plate 静图 | 原来 GL 失败同帧换节点。现在 switching 空出位置。图片解码、截图和题板实例分开作废。 |
| Q/run-pet .rp__cv、run-ground .rg__cv | 角落、题宠、球场和对局地面，2D 帧图、头顶图、影子 | 隐藏页停钟，换角色或卸载清图与节点。角落和球场原本就复用。题宠在返回或飞走阶段提前收。 |
| Q/run-pet-mode #die、.rm__in、run-ball #ball、run-points .rp__cv | 宠物模式 dieOn 才挂 GL，聊天才挂输入框；球场与加点各一块 2D | 标签和手形有离屏 toDataURL 同步路径。切模式或退出清时钟和节点，异步查询按实例作废。 |
| Q/run-feel #rf-cv | 受 box 控制，拼星等事件临时开 2D | 播完先停快钟、缩画布，等两帧再清 box；旧版关闭把序号归零，重开会认回旧查询。 |
| Q/run-duel .dz__cv、run-ground | cvs 列表里按 film 选择 2D 逐帧图或 GL 骰子，静态骰面可接替。预热在离屏进行 | 胜负字另做 PNG。过去 _strip 先删节点再缩尺寸，随即通知地图。现在先停场景和时钟、清导出，原时点通知地图，空节点另等两拍撤下。显卡丢失重挂也要空拍。 |
| Q/story-die、run-trio、story-echo .ec__cv、story-next/look.js | 正文骰面用图，结算三骰与手写字离屏合成，回声用 1px 透明 2D 串行画圆点和字，下一站圆盘及卡底离屏画 | 回声旧轮查询曾可在换行后画旧字，_place 先撤后释放；同一批次复用透明节点，末张释放后等两拍撤下，换轮或离开时结清。三骰离开取消导出。下一站缓存图是共享任务，按 key 检查结果。 |
| Q/story-ending #se-ink、#se-die | solo 手写 2D，最后一屏点数 2D，plain 用文字 | 逐笔显露和骰面分开。隐藏或重排检查批次，_releaseCanvases 在 on=false 前释放。 |
| Q/story-air、story-veil、story/air.js、backdrop.js | 静态底离屏 JPG，空气层在约 500 ms 后分片做 PNG/JPG，间隔约 40 ms，屏上为图层与动画 | 换天气、换主题、离开作废导出。边缘裁片可临时保留来源；bank 存路径。页面 utils/dice-hold.js 还有开场底图。 |
| K/run-map #scene、subpackagePass/run-passport #scene、#up、#down、#turn | 结局路线图 GL，预备时可 hush。护照场景 GL，平页上下各一块 2D，翻页用 GL | 场景失败原来直接 scene=false 切三块。现在先还再换，三次查询同一组可并行。封面、贴纸、印章、书页和海报离屏，关闭作废海报。原有终场保留末帧的 LEAVE 延迟仍在，须实机检查。 |

### 页面宿主和其他原生组件

| 位置 | 出现、切换和撤下 |
|---|---|
| `pages/play/index.wxml` 236、1280、1294，`components/cy/free-map` | storyMap 且样式就绪时挂 #fmap 原生 map，标记用 cover-view、cover-image，#iconcv 2D 做标记。flat 分支只放静图，`utils/dice-map.js` 可离屏导 JPG。navMap 控制罗盘、折叠和占位，不能把这个布尔值直接当原生节点数。完成页路线图和完成面板另有 free-map 实例。K/map-popup 打开时另挂 map。 |
| 页面 836、1283、1533 | NPC 对话开着时 #npcFig 2D，路线卡 #routecv 2D 与路线底图配合，snapActive 时 #snapcv 2D 在屏外合图，结束清状态。页面切换图还见 `utils/play-fly.js` 的 PNG/JPG。 |
| 页面 1911、1958，K/route-fly | 章节视频 #chapter-video 连同海报、跳过和声音 cover 层；城市视频模板由 v 和减弱动态决定。转场 #flyVideo 与 fx 控制的 #flyFx 2D。视频退出随各自宿主，题壳不控制视频播放。 |
| 页面 865、1112、1804，K/各输入组件 | NPC、作答和任务编辑的 input/textarea。另有 typein、hangman、qa、profile、note、play-report、scene-roam-discover、scene-qr-ticket 和宠物聊天。各面板存在时按自身分支挂载，提交或退出收起，无画布截图。 |
| K/旧玩法，非 q-shell 路径 | playkit-journey-check #jcCanvas、coinflip #coinCanvas、diceroll #d20Canvas 和两处互斥 #d6Canvas、objectcard #ocStage、scratch #scratchCanvas。对应面板开时绘制，关面板拆。objectcard、scan 两处互斥的扫码框、photocheck 使用 camera。按各自模式拍摄或扫码，无题壳换图交接。 |
| K/其他效果 | chapter-flip #cf 翻章、play-stage #st-wave 波形、album-glass #ag 相册效果、xmas-finale #xfSnow 与 #xfCanvas。专属内容只清点入口，carol-item 的 ci__mesh、carol-end 的 ceCanvas 和输入框、carol-film 的 film__v 保持原样。 |
| 其他原生绘制 | 本次扫描的页面与上述组件未见 WXML 的 snapshot 标签。q-shell 的 _snapshot 是业务快照。scroll-view、普通 image、WXS 和 CSS 动画不等于多一块 JS 可持有的 WebGL 上下文。 |

## 验证规矩和交接

- 共用实现为 `utils/canvas-lifetime.js`。同一所有者的回调票据只结算一次。退出先关生产绘制循环，再作废未完的查询、截图或贴图，释放纹理和画布，保留宿主等两个帧回调，撤下与后续挂载分开提交。能留空节点的角落宠物和回声复用。并行护照查询按 job 作废。平台没有原生取消导出的承诺，应用只保证旧回调失效。
- 帧数来自画布 RAF。无可用画布时用每拍 16 ms 的时钟，RAF 不回时有保护拍。已还完 GL 的骰子在原有 200 ms 淡出结束通知地图，空槽再留两拍。这里不能观察 Surface 真正销毁或合成器上屏。页面被系统直接销毁、共享预取、终场末帧、旧玩法和地图原生层各有自己的所有者，不能据此断言所有原生节点已经全局串行。
- `tests/playrun/p7` 使用真实题壳、子组件、WXML、原题样例及仓库的判题夹具。10 个输入样例经现有合同映射到 9 种组件，四套外观分别跑正常和乱序路径。剧情沿用结束回执，分类按分步输入。守卫记录卸载后触碰画笔、截图、贴图、未清 GL 对象，另测缺 GL、快速返回、截图失败、拼星和护照。Java 服务、数据库和手机端不在这套替身的覆盖内。
- 首轮红测分别是旧节点回写、导出在途、GL 删除发生在拆题以后、开场与题宠同拍、四种双画布降级和角落宠物交接。外圈另复现拼星复用序号、旧回声查询、骰子先拆后还、护照场景同拍换页和天空导出迟回。各批次靠分支提交区分，浏览器用分支工作流的 Chrome Headless Shell，图片仅用仓内样例。
- 补测让截图回调晚于保护期，断言收到图后仍能完成换图。另测返回后 5 ms 重进同一道选图题、无图继续的当拍回执、回声连续两次导出后节点数归零。GitHub 初测有三套外观在 ready 后等不到成品图接替，仅凭超时日志不能判断是否与保护期相同。
- 甲组按同一机型、同一路段顺序对照基线、`c2c9d8988`（查询及导出）、`c762625a1`（进场、换图、返回）、`02743d63e`（角落宠物、降级）、`29b704b66`（天空、拼星和护照）、`511f79b93`（骰子和结算）及后续迟到成品图和快速重进修订。记录每轮分母、首个未回查询、ready、图片 load 或 error、继续、返回与上下后台。四外观都做第二站选图，穿插热进、连点、弱网、失败重试和 1228 地图返回开题。对齐微信、基础库、Skyline 版本、线程快照和 Surface 警告。区分 UI 卡住、画面丢帧和脚本停止。只有真机对照后才讨论因果。
