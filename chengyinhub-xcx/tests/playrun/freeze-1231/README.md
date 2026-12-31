# P1b 故事页停住排查

基线 3beb18a56，含 7ff68182f。只查第四站进题、绘制与退出。前三站进度和第四站开题成功不能证明首帧已画出。本次能复现下面的异常顺序，尚无那次手机的触摸、生命周期或绘制轨迹，不能据此指定唯一根因。没有改继续、提交、判定、奖励、计时上限或画面。

**合并前去掉 .github/workflows/line-1231.yml**。它只供本分支在 GitHub 上截合成页面。未改 run-pet、pages/play/index.wxml、index.wxss 或《圣诞颂歌》。

## 先看第四站

1. pages/play/utils/dice-seat.js 的 goStop 进入到站逻辑，advanced-game 开题。play-quiz.js 的 _quizTake 选壳。pages/playrun/story/quiz.js 的 _quizOpen 先在 _quizAim 设置 quiz.lock，才测量、停止惯性、等进度、取入场文字、发题和装 _quizWatch。_quizRects 有 200ms 兜底，但回调已登记完成后 scrollTo 抛错会跳过后续步骤。现在按未移动继续。Skyline 掷骰局本来就跳过这次 scrollTo。
2. q-shell 的 enter、ink、up 和首帧是不同事件。页面收到 ink 会淡出正文。总控找到 .qs__kid 也能算 up，组件存在尚不能证明画布显示。组件 _alive 另查 drawn，超时走 onDead / fallback。返回先进入 fold，等 gone 或 900ms。原先迟到的 up 能清掉同一 _quizW 上的收题计时器，ink 能重新盖住正文。现在收题后忽略两者和开题轮询。根题壳缺 gone 的回归可重现，总控另有退场保护。
3. 题内 onHint 显示短消息，触摸消失。页面 openHelpPanel 打开的提示面板独立存在。面板显示与返回或已发出的确认交错时，原先退题仍 show。现在 _quizFold / _quizDone 只关闭相同 nodeId 的面板，保留提示回执。不能据此推断真机打开的是哪一种提示。
4. play-look.js 的 _withLookTransition 调 look-transition.run。phase 非空即有全屏 catchtouchmove，透明也能截触摸。swap 抛错或连点时前一次 swap 抛错会漏掉揭幕。现在保留旧定时器直到交接，正常回调在 finally 安排揭幕，异常仍抛出。另一路是 continueChapterStory 已消耗 _chapterTrailNext，旧 story-side._leave 量完才发 next。way.js 的 _wayGo 以前读空值报错，现在忽略，未证明这次报错会单独锁死。
5. 站卡走 dice-lead 和 subpackagePass/play/utils/station-picture.js 的图片裁切。原图、解码、导出分别有等待边界，失败清图，finally 释放画布，onStationImageError 丢弃坏缓存。迟到的图片不负责解锁。这里没有原生地图盖在站卡上。

## 故事页层与锁

路径以 pages/play 为准，run 指 pages/playrun。表中未标复现的项是源码检查与残留条件，不代表在设备上逐项触发过。

| 层或标志 | 打开和拦截 | 关闭和可能残留的路径 |
|---|---|---|
| index.wxml 的 chfull、chfull__scroll | gamePlay、album、独占 playKit 或独占 advancedPlay 令正文 is-covered。滚动条件为 dice.slip 或同时没有 dice.lock 与 quiz.lock && playKit.quiz && playKit.show 组合锁 | closeGame、关闭相册、closePlayKit、onAdvancedClose 与 host.view 恢复。只淡出没有清 show 仍会挡。story-tail 临时 slip 也要复位 |
| rd-back、cy-back-guard | chapterFull、阅读顺序、地图、章节门、答题、相册、heroBox、预览及游戏决定挂载。quiz.veil、ownBack、fold=in 隐藏，backFx、gone、背包、工具、开局选择、线索、证据可禁点 | openLeaveConfirm 优先交给背包、宠物或 _diceBack，最后开 leavePop。closeLeaveConfirm 有退场保留期。原生返回按最上层走 onCardSystemBack、closeStoryMap、onProtoSheetClose 等 |
| 章表、章首、章节飞行 | gpill-hit → any-pass.onPassPill → openStackOrChapters 或 onDiceBook。play-order 控制 enterIn、storyIntro、routeFly、chapterGate、chWait、chEnter、chRide。way 设 fly/hush | closeChapterPick / onPickChapter、合书、_orderDone / _orderUp、_wayLand / _wayDone。滑动或量不到标题时收飞行。遮盖时 _wayC 延迟重查。旧测量报错见上 |
| 骰子开局、幕、回看 | dice-run._diceOpen 置 boot、veil、lock。tap.js 拦非返回点击。run/story/host.view 据场景写 lock、veil、ownBack、shade、quiet、rise、fold。diceReview 接管回看 | 开局 20 秒失败走重试或恢复入口。story/read/off 交回阅读。look.free 清动效，_clearDiceReview 收回看。若没有回到阅读场景，不能仅凭屏幕没动画判为残留 |
| 弹球、积分、对战、宠物 | run-stage 的 run-ball 连同 rs__shade 吞按下、移动、抬起和点击。run-points、run-duel、run-pet-mode、run-passport、still 各自接管。角宠只占自身区域 | heal、flow.ballOver、离场清对应 d 分支，dice-pet 的 close / back / free，关闭回看。只藏画布但 d 仍在就会留遮罩 |
| 背包、工具和详情 | themeBackpackOpen、themeCostChoice、themeItemDetail、themeRewardPreview、themePendingClaim、themeQuestChoice、sessionToolsOpen、startModeSheetShow、clueDrawer、evidence | theme-backpack.closeThemeBackpack 与各子面板关闭事件分别清。themeBagBusy / Unknown 限制交易或核对，不能因返回伪造成功 |
| 地图、护照、离线 | openStoryMap / _diceMapOpen、dice.map / pin、pass.on、netOff 和离线任务。独立地图与站图分开 | closeStoryMap、舞台返回、合护照、联网恢复。旧任务按场次与存活检查。地图打开时左上交由地图 |
| 到站、定位、点击 | _heldStation、_going、dice.going、_chapterContinuing、_arrivalWriteInFlight、定位中、_acts、_tapJobs 阻止重复操作 | 下次 touchstart 清旧命中。_goLook 每 100ms 看开题、完成、切后台或失效，慢请求进入 late 可重试，_goEnd 清轮询。写入与定位回调按原请求收尾 |
| 分包、答题、画布 | _quizHold 等包或站，playKit.quiz=wait。题壳 qs 和 run-stage 接触摸，_held / _moving 暂缓刷新。advanced-game 的 acting、unknown、readingBack、pending 等待核对 | 2500ms 走 _quizAgain，切根壳或 _quizPlain。_quizWatch 缺壳 1000ms 或绘制 2500ms 回退。_alive 给题至少 1300ms。_quizDrop 清定时器和锁，答完保留飞行 760ms。请求超时走原核对，不代替回执 |
| 提示、确认、弹窗 | play-help-panel 的 busy、_helpHold、charge 与 _helpEpoch，sceneCurrent、sceneConfirm、sheet、journeyCheck、roleCard、medal、frag、r5Verdict、loading mask、原生弹窗 | closeHelpPanel 停计费提示，迟到结果按场次、站和代次检查。其余由场景关闭、closeSheet、关闭题卡、确认或取消、颁发完成、加载结束分别释放。只关题壳不能关闭根面板 |
| 其他全屏层 | chapStory、相册、heroBox、showJournal、showFinish、结局、排行、游戏线索、faceDown、举报 | 相应的返回或关闭、仪式结束、结局按钮释放。完成态可能禁止点遮罩关闭。way.covered 在这些业务流程中的部分状态还会暂停自动翻章 |
| 切后台与销毁 | onHide 暂停前台任务、音频和回看。q-shell.hide 做快照、停 alive、清手势忙态 | onShow 恢复前台，题壳 show 重查未绘制题。onUnload 才用 _diceFree / _quizFree 做彻底清理。若系统冻结 JS 或合成线程，JS 超时不能证明真机能恢复 |

## 重放与边界

在 chengyinhub-xcx 下执行

```sh
TZ=Asia/Shanghai node --test --test-concurrency=4 --test-timeout=180000 tests/playrun/freeze-1231/*.test.js
TZ=Asia/Shanghai node --test --test-name-pattern=123101 tests/playrun/freeze-1231/cyber.test.js
```

四套外观依次 cyber、paper、stardust、survival，实地偶数种子，桌面奇数，123100 到 123107。每组先做三题，第三题开提示，第四站 512 次操作，共 4096 步，最后做完第四题。失败报种子和从 0 开始的步号。随机序列固定，异步调度由运行环境决定。每步包含一次操作及必要的等待和退出，回到阅读时按模板条件检查滚动、返回、各层和忙态，实调章表、返回确认和滚动。题内合法遮挡期间检查题壳接管。100 秒用页面快钟，未对手机像素做 100 秒采样。

沿用 q-stuck、m7-q、story-page 的 Page、总控、题壳、玩法和转场代码。合成站点、接口回包、定位和滚动几何来自测试环境。没有访问真实路线、数据库或线上服务。Node 挂载不提供微信画布。GitHub 中用 Playwright 自带 headless shell 分别渲染模板和同一次开题参数驱动的题壳，在 320、366、430 × 814 查命中、滚动、入场画布卸载、首帧和 up。DOM 命中与 Node 事件分开验证。下载后逐张对照原 PNG 再拼图。仍需真机看 Skyline、原生返回、系统暂停计时器、惯性滚动、低内存画布和实际定位。

## 操作分布

| 滑动 | 点正文 | 返回 | 切后台 | 进题滑动 | 慢开题 | 提示开关 | 旧提示后到 | 连点到达 | 转场切后台 |
|---|---|---|---|---|---|---|---|---|---|
| 700 | 666 | 859 | 842 | 154 | 155 | 186 | 189 | 174 | 171 |

统计只算每步抽到的动作，不重复计入检查时的章表、返回和滑动。另测第四站画布查找一直不回、图片解码超时、100 秒空闲和同站帮助面板。题壳和页面退场有先后，分别检查页面锁、题壳 on、返回弹窗 keep。浏览器截图在移动视口下另验题壳覆盖整个视口。现有 story-open 的五种入场按原用例尺寸和上限另跑。
