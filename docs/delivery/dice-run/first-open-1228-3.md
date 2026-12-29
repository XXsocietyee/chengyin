# 首次进故事 · 第三轮 · 续玩

## 真机复量

开发版或体验版，进票夹或详情前执行 `wx.setStorageSync('cy_first_open', true)`。杀掉微信进程，重新进入同一个已有进度的主题。每次读到正文后多留几秒，再看 `JSON.stringify(getApp().globalData.firstOpen)`。用完执行 `wx.removeStorageSync('cy_first_open')`。只记在本机内存，正式版不开，不上报。

先复现原直达入口，再独立量真实票夹的「继续游戏」和详情。每种各量冷、热，记录点前在票上停了多久。不要把脚本固定等待计入。首行取渲染回调，肉眼另看遮挡、停顿、换字、站卡位置和点按。对比同名事件的 ms 差。微信可能成批交付性能事件，下载看 duration 和 pack，不能把回调时间当成下载结束时间。

| 位置 | 原先怎么走 | 现在怎么核，预计节省 |
| --- | --- | --- |
| 点之前 | 主包首页静态预取 Topic，详情在 Wi-Fi 预取 Member，票夹不限网络预取 Playkit。详情识别开骰后异步取 Playrun，Wi-Fi 上并行取 Play。票夹列表就绪异步取 Play、Playkit，有开骰票才取 Playrun | `dice-ahead.test.js` 在票夹、详情实际回调截取分包路径，分别模拟 Wi-Fi、4G 及分包一直不回。请求发出不保证点时已完成。直达测试不会预取，实测 2611 ms 是一次下载时长，不能全算作可省时间 |
| 继续游戏 | 票夹已叫分包，但短版在点击后才启 Skyline、跑正文模块 | 7ba8acfcb 在票停稳时复用原有约 8 ms 一片的预热，换票、隐藏或点击即停止后台切片。点时有 playWarm 说明模块已跑完。进度请求不提前。直达省 0，票夹只省未与转场重叠的初始化，不能用这两条直达记录估算 |
| 页面和进度 | Play 代码执行后 playBoot。nodes 取章节、权限和局号，核过节点和角色，state 与 Playrun 并行，取到后复核请求身份再用。玩法组件占位，kitGrace 可以先放行正文 | 既有两处并行保留。首屏不等题库和案件册。新局仍须按开场、掷骰、分点、路线图、章节门顺序走 |
| 地图、骰子、站卡 | 地图和影片清单并行，慢时可先现算，站卡图片另取。进过的局跳过开场路线图。包到还要建立总控、接上舞台、按服务器状态分流。首屏不应等宠物出图 | 第三站实测 stateReady 到 diceReady 3266 ms。c1d0422dd 加上接回前的拦截和重试后，已核实的续玩可先读。四套外观从站卡绑定按下、跨接回松手均未到达模拟写入口，下一次正常点按只到达一次 |
| 正文和字 | 三处调用汇入同一个字体加载器。原先用逻辑线程处理字体时，段落定位回调可能排队 | 050083896 和本轮补测让续玩等首行露出、章节进场结束再让一帧。无文字章节只等画面。新局由开场场景触发，按钮不依赖加载成功。paragraphs 到 read 两次分别 2360 和 497 ms，差 1863 ms；firstLine 差 2988 ms，含其他波动。各一次，优先验证约 1.9 秒，不能相加 |
| 文件和字体 | 文字和轮廓已经共享一次读文件。旧路径读成 base64 后又解回原字节 | 0cd7ee169 保留原始字节供轮廓，普通文字才编码，分开调度。9c80b223f 纸本本章一旦用系统回退就不在章中换字，下一章重新选。两项在首行之外，额外首行预算均为 0 |

## 同机续玩复测

旧包直达，stateReady 4825 → diceReady 8091 → paragraphs 8776 → read 9701 → firstLine 9859 ms。首行前已不读字体。以下预算有重叠，不能相加。

1. c1d0422dd 把「核局 → 等分包 → 舞台回话 → 铺段落」缩为「核局 → 铺段落」。只认同一局、版本、章和站的 PLAY，仍在开局、待恢复、结局、换局等走原流程。分包和舞台在旁边继续，接回前只读。最多挪开本次 3266 ms 的包等待，执行占用和渲染仍可能排队。首行可能早于 diceReady。
2. 047d9d441 分开记 dicePack、diceReady、diceFrame、stageSend、stageView、chapterBuild、paragraphs、paragraphFrame、land、cardLay、spot、read 和 firstLine。用相邻时间和发生顺序分辨舞台、视图提交、定位。spotSilent 表示测量回调未到，spotEmpty 表示回了空框，spotBox 的 duration 是单次测量耗时，spotStable 和 spotLimit 区分稳定和超时。模拟首次测量丢失、有前章且换锚时，读到正文从约 731 降到 453 ms。正常测量不扣这 280 ms。同步调用达到 16 ms 记同名 JS 后缀，可能嵌套。loopLag 是 50 ms 定时器晚醒至少 80 ms 的延迟。模拟卡住 160 ms 能记录到，旧真机的 685 和 925 ms 各由谁占用仍需新记录。
3. 清单在 map 发起，影片清单独立并行。mapReply 是进入清单解析的回调，包含请求、解码和调度，不能当作纯网络用时。mapMiss 表示回调没带可用响应体。mapGeo 是 Playkit 的校验代码开始执行。mapReady 是布局已决后触发路线检查，备用布局也能触发。模拟清单迟回和立即回但校验包迟到，原先两者都会在两秒时启动备用画布。旧包 mapFallback 6617 早于 kitReady 7179，不能据此判断网络慢。新包已开章续玩记 mapNoFly，先撤掉开场的计时。正文交付且舞台接回后才开始计两秒，若还没收到布局，再为后续换章备底。完全不备底时，模拟请求永不回的 gl-visit 用例会等不到路线图导出。站卡仍可收到迟到的清单，新局飞越和实际请求失败的兜底保留。两秒是并行计时，直接等待节省按 0 计，避免的绘制开销待实测。

复测仍用同一入口、清进程、同一站。首行出来后再等到舞台和地图接回，查看上面的本机记录。另核新局路线图、续玩站卡高度及早按、迟到图片、分包失败再试。无新增业务请求，掷骰分包仍并行下载，未把它的体积算成节省量。

## 约束和数量

- [微信预下载](https://developers.weixin.qq.com/miniprogram/dev/framework/subpackages/preload.html) 的 network 默认 wifi，all 不限网络，同一来源分包的页面共享 2M。[分包异步化](https://developers.weixin.qq.com/miniprogram/dev/framework/subpackages/async.html) 说明占位和 require.async。未改 app.json 或预取额度。
- [微信 loadFontFace](https://developers.weixin.qq.com/miniprogram/dev/api/ui/font/wx.loadFontFace.html) 写明 HTTPS、下载类型、正确 MIME、同源或 CORS，基础库 3.7.9 起支持 Data URL，未写明支持本地文件路径。工程已有真机直接网址失败记录，画布还须读取轮廓，故不切本地路径或全量直连。保留旧系统降级。[readCompressedFile](https://developers.weixin.qq.com/miniprogram/dev/api/file/FileSystemManager.readCompressedFile.html) 仍用于 Brotli。
- 正常续玩仍是一次 nodes 和一次 state，无额外业务请求。按清单的冷缓存成功路径，初次加载毛笔字体 1597628 字节，纸本另有文楷 815452 字节。现在首行前两者均为 0 次下载、0 字节，挪到首行后。原有缓存命中原本就是 0 次下载。这里只算字体，非整页抓包；总素材量和画质不变。
- 对照 9a6d89b9f，仓库估算主包 1984193 字节不变，Play 2108320 → 2109203，Playrun 2025473 → 2027636，Pass 1311448 → 1312063。Play 和 Playrun 原已超过 1950 KiB 估算线，未改上限。需由减包线复核实际编译大小。
- 再并入 9d63b4c43 后，主包、Play、Playrun、Pass 分别为 1937.69、2057.91、1980.85、1288.96 KiB。此时同步分支已包含前三笔字体改动，不能直接把两次估算之差当成本线增量。
- 对照 7dc60e508，本次三步合计主包不变，Play 2058.90 → 2062.60 KiB，Playkit 1948.78 → 1948.85 KiB，Playrun 1982.14 KiB 不变，Pass 1288.96 → 1289.05 KiB。包估算和总量检查在两边均超线，未改上限。
- 最新同步 c384cbbfc 已含前两步。第三步单独增加 Play 743 字节、Playkit 78 字节，分别估为 2062.78 和 1949.28 KiB。主包、Playrun、Pass 无变化。
