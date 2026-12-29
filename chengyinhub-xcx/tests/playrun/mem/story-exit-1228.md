# 故事页进退时的图形资源和复测方法

本次查继续游戏进入正文、看见站卡、返回并确认离开。手机上的原生内存、显存、合成图层和图片缓存由协调人另测。没有把进程读数、路线内容、真实图片地址或设备资料放入本仓库。

## 三个独立对照

补丁初版 `4cde58175`，请取兼容新版角宠的 `f6ff5bdcb7a337cd116db50cc1ac941818ed8139`。已逐个验证应用、语法和反向恢复，包含同步点 `4f2d770a888b7b98c1c33c0dbe2334f896282927`。制补丁时的代码基线为 `91b2174d9c36f40c24db4b641c616734af340e01`。在远端分支 `feature/dice-1228n-mem4` 取文件。默认全部关闭，补丁只在 tests 目录。三份都可以单独应用或反向撤销。应用时工作区要有补丁文件，若用基线代码可先用 git show 从补丁提交取出。

|仓库根目录下的路径|应用后关闭|保留与注意点|
|---|---|---|
|chengyinhub-xcx/tests/playrun/mem/probes/01-static.patch|正文静底的原尺寸绘制和导出|用 1×1 场景读配色和天气，继续调用动层。无静底的平均颜色输入，边缘会有差异。保留飞越、站卡、角宠|
|chengyinhub-xcx/tests/playrun/mem/probes/02-air.patch|story/air.js 烘图及依赖 dice.air 的动层挂载|保留静底、独立的 wfx 粒子、遮层和角宠。低端机或减动本来就不烘，需先确认对照能看到动层|
|chengyinhub-xcx/tests/playrun/mem/probes/03-corner.patch|现代正文角宠的运行实例、取图和绘制|保留组件外框、题内宠物、球场、舞台预取。这个实验不能排除平台给空节点分配的内存|

仓库根目录每轮只选一个文件。例子中的文件名可换为另外两份。

```sh
p=chengyinhub-xcx/tests/playrun/mem/probes/01-static.patch
git apply --check "$p" && git apply "$p"
# 只用于本轮临时对照。结束后撤销
git apply -R --check "$p" && git apply -R "$p"
```

先测正常包，各包都从独立干净进程启动。固定同一设备、身份、存档、主题、站点和站图开关。继续游戏，正文停到天气和站图出现，再退出到同一入口。每包做六轮，不开题。每次分别记录入页前、在场稳定、退后 1 秒和退后 8 秒的进程及图形分项。分开比较首次跳升、后五轮每轮增量、延迟回落量。换站图开关时单独做另一组正常包，避免把地图常驻成本归给别的层。单个补丁有效才复核该路径，不能把三次差额相加。

## 核查口径

路径以下相对小程序目录。P 指 pages/play，R 指 pages/playrun，C 指 R/components，K 指 pages/playkit。屏幕 390×844 CSS px，DPR 3。用模拟微信接口记录创建尺寸和退出时对象状态，用 Chromium 本地画布核对静底、天气和章顶图。RGBA8 单面估算为宽×高×4 字节。1 MiB 为 1048576 字节。表中“0”表示没有活动的大画布、调用方持有或该项分配，不能换算成驱动已回收。文件路径、解码位图、上传纹理分别处理。同一资源不按引用次数相乘，各阶段、各天气及外观互斥项不相加。

### 进出正文的记录

- 基于 tests/playrun/story-gate/kit.js、story-page/mount.js 和 mem/{book,nodes}.js 临时插桩，复用分包和存档，每次新建真实页面和舞台，从 P/index.wxml 的 rd-back 与 leavePop 绑定走到 navigateBack，再执行 onUnload 和 detached。末世、无答题，各六次，分别不提供裁图输入及给站卡补一份合成烘图。后者走真实裁图逻辑和模拟像素、文件回调。首轮飞越以代码底为主，合成烘图只用于站卡。这不是手机上两种包的内存测量。
- 两组六次各有一张角宠画布。每轮 idle 引用 1 → 0，等待者 0，池中仍有同一份 idle。原生字体替身两组各注册一次。正常导出时每次退后账本仅余一张共享图。无大画布、题面 WebGL 或活动动画帧。短停夹具没有装完整天气，天气另走组件和浏览器验证。
- 正常裁图组六次，输入复用一个路径，六次 createImage、六次导出。文件名由导出替身逐次生成。每次导出后源图 src 为空、两个回调置空、目标 1×1，退后页面文件表和站图对象均已清。另一组三次故意不回导出，退页时仍能见到 620×256 和源图，超时后都变成 1×1 和空 src。以上为 368695cd7 同步时的无持久缓存路径。文件是否在微信里重解码、是否缓存多份及多久清理未知。保留站卡方案，未改 L 的文件。
- 同步 4f2d770a8 后又走六次同样的合成裁图，夹具没有持久文件系统和远程裁图。六次仍为 idle 的 1 → 0，角宠已按站卡档 396×410，先前首挂为 594×615。裁图每次回到 1×1。缓存命中与小图另由 tests/playrun/lead/station-picture.test.js 验证。
- 给页面加临时标记，做 Node 堆快照并沿强引用回溯。末次退出约 0.7 秒仍见一个 800 ms 定时回调，约 6 秒后这条路径消失。其余旧页未逐次增加，首个实例被夹具保留，路径可追到测试配置或 audio-session 持有的模拟 wx 上的页面闭包。没有据此修改音频模块。模拟对象和微信自身的保留关系要分开判断。
- 可独立复现的引用路径见 mem/export-exit.test.js。平台暂存 wx.canvasToTempFilePath 回调时，静底的 end 和动层的 save 都能沿闭包到达旧页，画布归零也一样。原版每个用例在释放后仍有 1 个标记页，去掉回调的负控为 0。现在 free 同时断开 page 和捕获页面的 then、sky，保留回调时也为 0。用 Node 的 v8.queryObjects 数实例，未在产品中请求强制回收。延迟多长和出现频率未知。

### 飞越与站卡

|块|字节 / MiB，改前后相同|创建、退出和复用|
|---|---:|---|
|飞越源 1616×2730|17646720 / 16.829|P/utils/play-fly.js 的 _flyDraw 调 K/utils/fly-land.js。生成缩底、近景后即缩到 1×1，和扩边错开|
|扩边 1436×1762|10120928 / 9.652|从缩底产生，导出后 free|
|近景 980×2165|8486800 / 8.094|从源裁出，和扩边一起导出，离场、成功、失败均有清理分支|
|站卡源 1350×1200 示例|6480000 / 6.180|P/utils/play-fly.js 的 _flyPrep 调 getImageInfo 取路径，P/utils/dice-lead.js 的 picture 交给 subpackagePass/play/utils/station-picture.js。render 在 finally 清 im 和回调。读取和导出分别有 1500、3000 ms 兜底，退页只使 live 失效，未中断平台导出|
|飞越缩底 808×1365|4411680 / 4.207|扩边完成后释放。扩边、近景未回时释放取决于导出回调，无法证明原生一定回调|
|站卡目标及像素读回各 620×256|各 634880 / 0.605|窄屏各 620×196 即 486080。tone 局部数组，putImageData 后无缓存。目标导出 PNG 后缩至 1×1。显示用 image 的解码量另取决于平台|
|末世工作图 131×221、160×160|115804 / 0.110、102400 / 0.098|飞越源图一并释放|

这组飞越尺寸来自合成布局，首次绘制组合峰值和时序详见 [GL-visit.md](GL-visit.md)。后五轮命中 drew 的两个文件路径，没有重复创建这组画布。P/index.js 的 onUnload 调用 _flyFree，清站图表、局部路径、平面图对象和路线画布。P/utils/play-fly.js 模块的 drew 留一组路径与布局数据。K/utils/fly-geo.js 的 capped 对合规地图地址已有长边限制，地面至多 2048，平面至多 1024。裁剪只取原图一部分，不能拿整图宽除以 620 就认定可以无损缩小。

新版 P/utils/station-cache.js 的 lookup、save、discard 按账号、主题、清单签名和站点等条件读写本地文件。最多 24 条提示、12 张 PNG，每张至多 320 KiB。这是磁盘预算。命中时 dice-lead 可直接用路径；未命中时符合条件的续玩先由 station-picture 的 smallImage 请求 OSS 按原图裁后缩到宽 620，再本地贴针。620×256 的输入只需约 634880 字节一面。小图取不到才有可能回退封顶大图，开场飞越仍取独立的底图。代码不能证明平台是否也复用了解码或显存。

### 稳定阅读与短暂绘制

|资源|字节，改前 → 改后|来源与释放|
|---|---:|---|
|同一只宠物 small 三张|16721920 → 16721920，告警且全部闲置时可到 0|C/run-pet/{clips,pool,sheets}.js、R/skins/assets-manifest.js。idle 1920×1016 为 7802880，walk 2240×560 为 5017600，sad 1920×508 为 3901440。按整张解码，每行 8 格，单格只取其一。三张是走过对应动作后可能共享的组合。本次纯阅读仅见 idle|
|晴天浮尘 1290×1266 两张|每张 6532560 → 不变|R/story/air.js 的 weather，一次烘一张。另有 400×400 光芒 640000 字节。和雷暴互斥|
|星点 628×1360 两张|每张 3416320 → 3416320|R/story/air.js 的 stardust，按 min(2,1360/H,1360/W) 烘图，逐张导出，前一张画布已卸。两个输出文件供动层使用|
|闪电 900×844|3038400 → 3038400|同文件 lightning，两格并排。工作图 450×844 为 1519200，用完 drop|
|星云源 546×1182|每张 2581488；两次创建 → 一次|R/story/ground.js 仍需要 P/utils/proto-world.js 的 neb，静底画完 world.free。城市、星尘的动层只取颜色，跳过重复 prep。两次原本不同时持有|
|静底 454×908，纸本 406×844|1648928 或 1370656 → 不变|R/story/backdrop.js 的 bake 用一次 2D 画布导出 JPEG，top、mid 取样数组 92040、394680 字节。end、cancel、free 均 drop。R/story/look.js 和 bank.js 跨页保留最多四套静底、三套动层路径、颜色和配置，文件失效重画|
|章顶图示例 812×487|可见 1581776 → 同值，已读远屏 1581776 → 0（卸下远屏节点）|P/utils/dice-cover.js 与 K/components/story-pic/index.js。原来自成一项的章顶图没有正文的 data-p。现看过才卸，两侧提前 1.5 屏恢复。保留高度、已读状态。返回时网络与平台缓存会影响是否及时出图|
|角宠 198×205 CSS|三倍 1461240 或两倍 649440 → 不变|C/run-pet/index.js 的 sizePet 和 _drop。普通和故事卡两档为 594×615、396×410，互斥。tint.js 仅描边需要同尺寸工作图，free 缩到 1×1。pool 留 1×1 建图垫片，sheets.clear 放掉解码用的 1×1 上下文，解除订阅，取消图引用|
|多余纸纹或玻璃 390×844|1316640 → 0|P/utils/proto-world.js 的 prep 原给纸本做 bgc，末世做 glass。R/story/ground.js 自画两者，只取配色和天气。末世另省 createImageData 1316640 字节。普通调用保持旧行为|
|雷暴底、亮度源各 390×844|各 1316640 → 不变|R/story/air.js 的 weather、brightest 先后创建，亮度缩到 12×64，两个源各自释放。天气组合互斥|
|两条云裁边后仍存的画布|1108380 → 0|609×246 和 609×209。strip 先用 390×246、390×209 环形源拼接，环形源随即 drop。首剪后源图释放，尺寸变时同种子重绘。测试上边距 150 时两片 609×184、609×170，像素读回各 448224、414120，clip 使用完释放。雾天同一逻辑，导出的临时文件仍用于显示|
|动层星云 306×518|634032 → 不变|R/story/air.js 自画星云，在 save 后归零。R/story/look.js 的 free 取消测量，释放静底及动层在途画布|
|纸齿及噪声|262144 与小图 → 不变|R/story/ground.js 的 via 在 finally 释放 256×256 纸齿和两轮 3×6、8×17、23×48 小图。tooth 的两份 256² 浮点数组各 262144，用后无缓存|

另有慢加载时 P/utils/dice-hold.js 的 390×844 过渡底，finish 清画布、场景和页面引用，last 只保留键与路径。上述工作画布、导出文件和平台贴图没有简单的一一对应关系。卡片题、地图或封面使用的原生 image 由微信解码，创建和卸载节点只能证明代码层的使用时段。

### 页面、组件及跨页引用

|路径|分配或绑定|退页时核到的动作和剩余项|
|---|---|---|
|P/index.js 的 onUnload、P/utils/play-boot.js 的 left|页级定时器、网络与音频回调、监听、章节预览、倾斜传感器|置离场标记，调用 _diceFree、_quizFree、_flyFree、_skyOff，清监听、时钟和音频。区分 hide 和 unload，只有退出才销毁页面。不能排除尚未应答的网络或平台回调|
|P/utils/story-sky.js、dice-cover.js|滚动和倾斜共享 top、gx、gy 共 3，最多五个背景选择器。字后粒子共享 1 个时钟，每个 #wfx-* 一个样式。纸本卷边按需 3 个值|_skyOff 停粒子、断观察器与量框、逐个解绑 _skyStyles，取消倾斜，清 top、curl 等。绑定编号晚回时由槽位核对。P/utils/dice-run.js 的 _diceFallSky 另有 5 个值，.chfull__stage 在 _diceFree 解绑并清 _diceG|
|K/components/story-pic/index.js|借用 top，另有 y0、H、h、p、fin。每扇窗两条样式，漂移另 1 条|detached 断观察器、从 _picAll 移除，清共享值引用、窗和漂移。编号迟到也清。远屏只卸已看过的位图，回滚可复用原有图框|
|R/story/reading.js|墨字为排字与时钟，未发现逐字新画布。仅点开大图的 _heroGrow 加 2 个弹簧值和 .lbx__img|_readingOff 清首读、墨字定时器，dropHero 取消弹簧和样式，迟到回执也清。六次未开大图|
|C/story-air/{index,sky,styles,flash}.js|P/index.wxml 在 dice.air 时一层。模块 clock、rest 共 2 个共享值，active 集合跟踪在场实例。每个有 updater 的图层一条绑定。星空 neb、s0、s1、met，晴天 rays、slow、fast，叶片按个数，云雾按实际片数。闪电亮度按选择器各 1 个值|_quiet 停动，_unbindSky 调 styles.free，hold 移出集合，最后一个离开时停钟。空闲的两个共享值仍可复用。现在换天气和 detached 都按编号清样式，迟到也清。不能据此断定微信已释放合成层|
|C/story-veil/index.js 和 index.wxml|正文挂 cover，不挂内部 over 的 story-air。转场按需 1 个 p，末世 1 个 melt，城市 11 个 slat。纸本 edge 按图带数，当前 cover 没有 edge|detached 取消动作并逐条解绑。波浪和纸片为样式或图路径，不为每条创建一张画布。mem/sky-exit.test.js 覆盖同步和延迟的编号|
|C/run-pet/index.js、sheets.js、pool.js|_build、_measure 建实例与 2D 画布，图池按路径共享。图池只在 Android 启用。单独 pin 的图片不算共享持有人|_drop 停帧、动作和计时，释放画布，_unpin 清图，sheets 取消每个订阅并归还 users。备图不占 users。常规退出不主动破坏共享图，trim 只移除 users 和 wait 同为零的条目。池的 1×1 垫片可跨页留存|
|C/run-stage/index.js 的 _warm、engine/ready.js|启动或 story 且 canRoll 为真时可预热。128×160 笔刷 81920 字节，1×1 WebGL 编译上下文及程序，已下载的舞台待机图。普通正文没有题目纹理、帧缓冲和渲染缓冲分配|drop、wipe 释放，不能丢上下文时可能保留一个 spare 复用。engine/dim.js 的题面淡入按需 1 个值，free 解绑。六轮未测得退出后活动的 WebGL。只读核查，未改舞台和骰子|
|P/index.wxml、C/run-feel/index.wxml|NPC、路线卡、snapActive 的 snapcv、反馈层画布和 root-portal 都带条件。P/index.js 的 routeCardMap.takeSnapshot 属于结算。未发现继续进正文自动创建的 snapshot 图|纯正文夹具未激活这些节点。story/air 与 backdrop 的临时导出文件另列。没有把存档 snapshot 字段当位图，未测结算页的原生回收|
|P/utils/story-font.js、paper-font.js、R/core/{fonts,assets}.js|CyStoryHand 全局一次，settle 清等待回调。普通纸本 URL 为空，不发起下载，掷骰按外观委托给 loadFont。按字族与渲染范围复用，失败可重试|文件 Promise 在装完删除，已注册字族和成功结果跨页保留。C/q-kit/pen.js 按字形缓存，不随退页清。六轮只见一次 CyMaShan 的 native 注册。微信保留的字体或字形纹理大小未知|

### 告警、图片和阶段性峰值

- K/utils/play-memory.js 复用一次注册的 wx.onMemoryWarning。非旧主题才走新增 quiet。覆盖页卸正文图，可见页不卸视口内的前章图。清未交付的照片预取和无持有者的宠物图。只有明确 level ≥ 15 才调用 _airRest 和让宠物停在原帧，动作未完先等，不打断球场，不重置进度。再次交互唤醒。见 mem/pressure.test.js。
- P/utils/dice-cover.js 的 _dicePicSrc 已对支持的上传地址走 utils/image-url.js 的 hero。375 CSS px 在三倍屏取 1280 档，343 的 card 取 1080。以 390×3 的显示宽看，1280 约为 1.09 倍。地址不符或降级时可能仍是原图。封面、站点照片和可放大的整屏图缺少真实原尺寸与最终裁切框，无法确认超出 1.5 倍且缩小无感，未改源图、倍数、色彩、时长。图集以单格比显示区域，不能按整张算过采样。
- 同步 40c585195 后的 P/utils/story-continuous.js 会对 dream 相册按需补齐四个滑动位置。P/index.wxml 的 photoAlbum 在每格正图和倒影都指向同一 card 地址，不按两个独立文件估算。节点随模板卸载，平台是否重复上传未知。夹具没有走相册。P/utils/story-sky.js 的 _skyDiag 在开发和体验环境包装实例的 setData，每次回调会经 forCheck 引用当页，未见该函数进入模块级列表。
- 题目阶段另算，详见 [question-return.md](question-return.md)。C/q-shell 的 qs__entry 和 _paper 进出各 1170×2532，即各 11849760 字节，分时使用，结束停帧并缩至 1×1。C/q-image 的三张 960×762 合成原图共 8778240 字节，ahead 移交给 engine/run 之后按题释放，和站图无关。以上数值改前后相同。
- 先前完成的 C/q-match/engine/type.js 复用 712×1008 读回区，独立全尺寸浮点数组由 3 份变为 1 份，累计少申请 5741568 字节。draw.js 上传后清 data，绘制闭包内 1435392 → 0 字节。上传纹理不变。mem/match-atlas.test.js 对四种材料比较双通道每个字节。这是峰值优化，不能解释退出正文后的变化。

### 验证范围

- 先用新测试复现远屏未卸、告警不让资源、云条未放、字图数组、样式晚回、重复整屏准备和导出闭包，再单项验证。见同目录 cover-away、pressure、weather-release、match-atlas、cover-exit、sky-exit、background-prep、export-exit 的 .test.js。未改旧断言。m7-paper/ground.test.js 的历史快照仍红，4cde58175 同样失败。对照改前后 21 组绘制记录全部相同，其中 18 组已偏离旧基准。未更新基准。
- Chromium 用本地公开素材对比纸本、城市、末世、星尘。章顶图初见、滑远再回、静底和连线字图蒙版共 16 对局部截图无像素差。天气按导出图对照。未取得微信渲染器和手机全屏截图，浏览器不支持本次完整 WebGL 场景，不能给整屏视觉验收。真机需看滚回时是否闪白、天气重剪、严重告警后点按恢复，以及三组退出读数。
- API 依据为微信官方 miniprogram-api-typings 5.3.2 的 lib.wx.component.d.ts 中 applyAnimatedStyle 回执与 clearAnimatedStyle，lib.wx.api.d.ts 中 onMemoryWarning 与等级说明。对应[共享值和动画样式](https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/worklet.html)及[内存告警](https://developers.weixin.qq.com/miniprogram/dev/api/device/memory/wx.onMemoryWarning.html)。本环境未直接读到网页正文。接口定义没有承诺清样式或缩画布后驱动在指定时刻归还内存。
