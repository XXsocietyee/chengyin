# 同一页反复开题、返回的图形资源

从站卡进题，点返回，不答题、不退故事。修到的是初始化或上传中断时漏清理的资源。正常绘制的四组里，没找到随次数增加的未归还题面对象。手机上是否走过这些异常路径、合成器何时真正归还显存，云端无法判断。

## 复现与结论

在小程序目录里运行，数据来自合成夹具。用 `tests/playrun/mem/question-return.test.js` 解析 `play/dice-card.wxml` 的 dc-go 和 `playrun/components/q-shell/index.wxml` 的 qs__back，从事件走到题面实际绘图、收题并回到原站。复用一个故事页、一座 run-stage，最后一次采样后才卸页。路径除测试外相对 `pages/`，下文 C 代表 `playrun/components/`。

```sh
node --test --test-force-exit tests/playrun/mem/question-return.test.js
for kind in spell order match image
do
  GL_FAULT=0 GL_KIND="$kind" node --test --test-force-exit --test-name-pattern='同一故事页' tests/playrun/mem/question-return.test.js
done
```

首条默认每偶数轮让片元编译失败。先等三张宠物图到齐，第三次后每次断言总存活数不超过第三次。末轮另查对象归属、着色器配对、是否画过已归还的资源。短用例分别挂载题组件，另有直接对选图明暗上传抛错的用例。计数用 `tests/playrun/mem/{book,nodes}.js`，按申请和释放记账，忽略不超过 64 像素的垫片，GL 对象单独记。无丢弃扩展时只允许留下模拟器无法主动销毁的上下文。该账本不测驱动、微信原生图片、合成图层或真实内存。

|选字 30 次，15 次模拟编译失败|第 3 次|第 10 次|第 20 次|第 30 次|
|---|---:|---:|---:|---:|
|基线 b4624b9db，收题后存活|7|19|34|49|
|改后同条件|4|4|4|4|
|改后未配对的着色器|0|0|0|0|

一次失败多一块未缩的画布、一个未主动丢弃的上下文和一支顶点着色器。三者有从属关系，不能当成三份像素相加。按选字单色面估计，15 次涉及约 32.58 MiB 的未缩画布，平台可能已经自动回收部分或全部。

|发现|原来少走的步骤|改动和验证|
|---|---|---|
|编译失败|C/q-kit/gl.js 的 compile 只删了失败的片元|program 同时删除先编好的顶点。六个组件逐个注入失败|
|选字、分类|C/q-spell/draw.js 的 build、C/q-sorting/draw.js 的 boot 抛出时，组件还没拿到实例。分类拿不到上下文时也直接返回|在创建处收回。分类另测 getContext 返回空，仍画出二维版本|
|配对、选图、选择、剧情|换掉 WebGL 节点时，组件仍在场，按复用节点清理，没请求丢弃上下文|C/q-{match,image,choice,story}/index.js 在放弃旧节点时传 true。同节点重画仍按原逻辑|
|选图、剧情的第二个程序|无丢弃扩展时，第一个程序或顶点缓冲仍在|C/q-{image,story}/engine/draw.js 释放已建的程序、缓冲。第二个程序编译失败时实测仅剩模拟上下文|
|选图明暗上传抛错|C/q-image/engine/draw.js 的 pics 跳过解绑和两次删除|在 finally 解绑并删除帧缓冲和采样纹理。关掉丢弃扩展复现，有 1 帧缓冲、1 贴图漏删，改后都是 0|

## 正常路径逐项核对

同一站每种题各 30 次，末世、390×844、设备倍率 3。额外用临时代理记录 getContext、纹理创建和删除、texImage2D、帧缓冲、src、组件挂拆和页面方法调用。题画好后约 330 毫秒点返回，回到故事后约 270 毫秒取样。第 3、10、20、30 次收题均为 1 块角宠画布和 3 张共享图。

|题型|上下文创建 / 请求丢弃|贴图创建 / 删除|上传调用|另建帧缓冲|另建渲染缓冲|每次收题后题面 GL|
|---|---:|---:|---:|---:|---:|---:|
|选图|30 / 30|300 / 300|390|90|0|0|
|选字|30 / 30|150 / 150|150|0|0|0|
|配对|30 / 30|90 / 90|90|0|0|0|
|排序|0 / 0|0 / 0|0|0|0|0|

### 一轮的像素预算

下表按单块或同组估算从大到小排。MiB = 宽 × 高 × 每像素字节数 ÷ 1048576。RGBA8 按 4、LA8 按 2、L8 按 1。二维和原图有可能只在原生堆，LA8 可能被驱动扩展。GL 前后色面各按一面估，默认帧缓冲已含在内，C/q-kit/stage.js 默认不请求深度和抗锯齿。平台实际缓冲数未知。题型互斥、过渡先后发生、临时图与稳态错开，不能跨行求和。

|资源|MiB|实际像素、去向和证据|
|---|---:|---|
|共享宠物图|15.947|Android 示例同一只宠物 small 档，idle 1920×1016、walk 2240×560、sad 1920×508 分别约 7.44、4.79、3.72。从 playrun/skins/assets-manifest.js 格数估算，详见 [前次分表](GL-visit.md)。C/run-pet/pool.js 按路径共用，留到下次，整组只算一遍|
|进、出过渡|各 11.301|C/q-shell/index.js 的 _paper 两次取 2D 节点，390×844 ×3 → 1170×2532。end 或倒放结束关帧钟、缩到 1×1。保留壳的 _canvasNode 指向最后一个已缩节点|
|选图三张原图|最多 8.372|模拟器给每张 960×762，单张 2.791。不是线上原图尺寸。原图解码由原宽高决定，裁图长边上限不能当作原图尺寸|
|排序画布|7.967|C/q-order/draw.js，390×595 ×3 → 1170×1785，一张 2D。index.js 的 drop → game.free → clock.stop、st.free|
|选图常驻贴图|6.843|C/q-image/engine/draw.js，RGBA8 共 7 张。795×631、787×625、779×618、第四槽 1×1、4×1、195×291、512×512。pen.free 删除|
|排序离屏|6.272|四条各 216×224、756×224 两块、209×76，另有 192×168 和 8×8 尺。C/q-order/strips.js 中另用 716×224 工作区，每条用完即缩，单块约 0.612。其余归 st.free|
|选图画布|每面 4.059|C/q-image/index.js，390×682 ×2 → 780×1364，一张 GL。裁图用同尺寸于对应照片贴图的 2D 临时画布，上传即缩。每批另有 48×48 画布，三批合计 0.026，随 stage 收。每批临时纹理和帧缓冲当批删除|
|配对画布|每面 4.005|C/q-match/index.js，390×673 ×2 → 780×1346，一张 GL。纹理由 engine/draw.js 的 free 删除|
|选字常驻贴图|2.740|C/q-kit/mat.js，RGBA8 780×730，LA8 512×512、195×183、1×1，L8 1×1。共 5 张，me.free 逐张删除|
|配对排字离屏|2.738|C/q-match/engine/type.js，712×1008，读完缩到 1×1|
|选字画布|每面 2.172|C/q-spell/draw.js，390×365 ×2 → 780×730，一张 GL。另见 780×730 和 748×296 两张 2D 工作图，分别 2.172、0.845，取样时已缩|
|配对贴图|1.871|LA8 712×1008、512×512、1024×1，3 张|
|题内宠物|1.394|C/run-pet/index.js，198×205 ×3 → 594×615，2D。回故事时题内宠物已拆|
|返回后的角宠|0.619|同逻辑框 ×2 → 396×410，下一次开题时拆。此时没有题面大画布|

### 保留到哪里，收题时走到哪一步

- **题面和回调。** C/q-shell/index.wxml 顶层 on 关掉即拆子题。正常四组每次均见题组件 detached，绘制对象 free，C/q-kit/clock.js 的 stop 清队列、停帧，C/q-kit/stage.js 的 free 清离屏列表及取图任务，调用 playrun/core/canvas.js 的 loseContext 和 freeCanvas。选字、配对各一程序一顶点缓冲，选图两程序一缓冲。每次编译后着色器删除，缓冲和程序由绘制对象删。若无扩展，不能声明上下文已经销毁。没有新建渲染缓冲的调用。题壳保存的是最近 12 题的进度，未见逐轮累积的题画布列表。playrun/core/fonts.js 的重排回调在结束或超时清空。小堆 Node 的选图弱引用抽查，末轮只见一个壳和一个角宠，无活的选图上下文引用。此项只检查 JS 引用。
- **其余题按源码与组件测试核对。** C/q-dot/engine/scene.js 用 2D，free 停钟、unpack、归还 stage。C/q-choice/engine/draw.js 删除 3 张纹理、程序与顶点缓冲。C/q-sorting/draw.js 的 free 删除 4 张纹理、程序和顶点缓冲，有旧图层时先 dropLayer。C/q-story/engine/draw.js 的 bag 统一收程序、缓冲、3 张底纹与字形等贴图、3 个半逻辑尺寸目标及其帧缓冲，城市另有 3 个全像素尺寸目标及帧缓冲。未将这些题计入前面四组的实测次数。
- **选图。** playrun/story/quiz.js 的 _quizPics → C/q-image/engine/ahead.js 的 want，按原地址预取。一个 1×1 离屏 2D，最多留四张，take 交出对象，不在池里再留一份。没预取到时 pics.js 在 1×1 画布上 createImage。run.js 的 start 或迟到回调清 src，free 取消未完成的任务。30 次选图记录 93 次非空 src、6 个不同地址，减去 3 张共用宠物图后为三张同址照片每轮重新取对象。没有看到每轮变更地址。重复创建可能带来解码压力，未见收题后仍持有整张题图。没有为省解码而加常驻缓存。原图特别大时 pics.js 还会用一张双倍裁图尺寸的临时画布，裁完即缩。
- **宠物和骰子。** C/run-stage/index.js 的 kept 保留同一题壳，index.wxml 的 run-duel 要有独立场景数据，本路径没挂骰子画布。run-feel、run-hp 各挂拆 30 次。题内宠物和角宠确实交替重建，含初始角宠共挂 61 次、拆 60 次。C/run-pet/index.js 的 _drop 停时钟、缩画布、清非共用图及描边缓冲。sheets.js 解码用 1×1 垫片，tint.js 仅描边时需要额外工作区。pool.js 保留共享图，离场撤自己的回调。站卡原生 image 由微信管理，未当作另一份已测的解码图相加。
- **正文。** play/index.wxml 第 228、231、235、239–241、367 行。worldBg 和 story-pic 的存在条件不随开题切换。playrun/story/quiz.js 的 _quizVeil 改透明度、可见段落范围，墨字是 item.chars 和 item.ink 控制的文字节点。play/utils/story-continuous.js 的 _imgSleep 由页面显示、离开驱动。底图准备好以后开始计数，未调用 _flyDraw、_dicePicLink 或 _skyBind。每 30 轮 _skyRest 60 次、_airWake 30 次。未见开题导致路线底图重算。模板显示和隐藏可能使平台重建合成层，云端没有原生层计数。
- **天空和 worklet。** play/utils/story-sky.js 的三项位置共享值和点动画时钟属于页面，_skyRest 暂停或恢复，_skyOff、_skyReset 清理绑定。C/story-air/index.js 的 stop 只调 _turn，sky.go/hold 共用时钟和静止值，换 air 或拆组件才 _unbindSky。C/story-veil 的盖字动作由 fall 触发。playkit/components/story-pic/index.js 在 detached 断开观察和动画。页面原生节点由模板及 story-air 测试核对，页面替身不会完整挂载微信图层。
- **题内 worklet。** 只开题和返回的组件代理没有新增 shared 或 applyAnimatedStyle 调用。拖选字才由 C/q-spell/sky.js 创建三个共享值并给 .qs__h 绑样式，rest 复位，未见按 styleId 显式清除此拖动绑定。没有拖动场景的原生残留证据。C/run-stage/engine/dim.js 的特殊反馈才为题干建共享值，free 会 cancelAnimation 和 clearAnimatedStyle。此次未触发这两项。
- **观察器。** 页面替身从进入后取样，每次返回剩一个观察器。play/utils/dice-seat.js、dice-lead.js 按站或页复用，换目标或退出 disconnect。dice-question-entry.js 的面板观察器在命中或关闭时断开。run-stage 的 Error、NetworkStatusChange 和页面 LocationChange 监听各一份，属于故事页，收题不注销。

## 文档与边界

微信开发者网站正文在云端返回 403。查阅微信团队发布的 [miniprogram-api-typings 5.3.2](https://www.npmjs.com/package/miniprogram-api-typings/v/5.3.2) 随包接口文档，未增加项目依赖。

- `types/wx/lib.wx.api.d.ts` 23388–23414、1707 行。[离屏画布](https://developers.weixin.qq.com/miniprogram/dev/api/canvas/wx.createOffscreenCanvas.html) 创建时指定类型，2D 与 WebGL 的 context 和图片不能混用。因此回退另拿节点，未把同一节点改作另一种画笔。
- 同文件 1684–1691、18605 行。[取消帧请求](https://developers.weixin.qq.com/miniprogram/dev/api/canvas/Canvas.cancelAnimationFrame.html) 和 [断开观察](https://developers.weixin.qq.com/miniprogram/dev/api/wxml/IntersectionObserver.disconnect.html) 的作用是停止相应回调。
- `types/wx/lib.wx.component.d.ts` 403–423 行。[worklet 动画](https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/worklet.html) 的绑定回调给出 styleId，clearAnimatedStyle 用于解绑。上述说明没有承诺 WEBGL_lose_context 必然可用或驱动立即归还物理显存。

## 真机对照方案

基线和改后各用一次干净进程，同一外观、设备、站和等待时长。先用同一选字题不拖动，重复开题、点返回 30 次。记初始和第 3、10、20、30 次收题后同一时点的 GL、EGL、原生堆，末次多等 30 秒再记。另跑一组纯二维排序。记录有无转二维、编译或上传失败及扩展可用性，出现回落也保留时间点。检查进出场、清晰度、宠物、动画、再次开题及拖动。只在私下保留读数。

若正常路径仍增长，以下仅为临时对照说明，产品代码无开关。每次从同一改后版本出发，只改一个因素，重复相同流程。

1. 选字只走现有二维回退，隔离题面 WebGL。
2. 只不挂 C/q-shell/index.wxml 的题内 run-pet，保留角宠。
3. 只不挂 play/index.wxml 底层 story-air，保留前景。
4. 只不挂 play/index.wxml 的 story-veil，保留底层天气。
