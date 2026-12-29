# 首次进故事 · 第三轮 · 续玩

## 真机复量

开发版或体验版，进票夹或详情前执行 `wx.setStorageSync('cy_first_open', true)`。杀掉微信进程，重新进入同一个已有进度的主题。每次读到正文后多留几秒，再看 `JSON.stringify(getApp().globalData.firstOpen)`。用完执行 `wx.removeStorageSync('cy_first_open')`。只记在本机内存，正式版不开，不上报。

先复现原直达入口，再独立量真实票夹的「继续游戏」和详情。每种各量冷、热，记录点前在票上停了多久。不要把脚本固定等待计入。首行取渲染回调，肉眼另看遮挡、停顿、换字、站卡位置和点按。对比同名事件的 ms 差。微信可能成批交付性能事件，下载看 duration 和 pack，不能把回调时间当成下载结束时间。

| 位置 | 原先怎么走 | 现在怎么核，预计节省 |
| --- | --- | --- |
| 点之前 | 主包首页静态预取 Topic，详情在 Wi-Fi 预取 Member，票夹不限网络预取 Playkit。详情识别开骰后异步取 Playrun，Wi-Fi 上并行取 Play。票夹列表就绪异步取 Play、Playkit，有开骰票才取 Playrun | `dice-ahead.test.js` 在票夹、详情实际回调截取分包路径，分别模拟 Wi-Fi、4G 及分包一直不回。请求发出不保证点时已完成。直达测试不会预取，实测 2611 ms 是一次下载时长，不能全算作可省时间 |
| 继续游戏 | 票夹已叫分包，但短版在点击后才启 Skyline、跑正文模块 | 7ba8acfcb 在票停稳时复用原有约 8 ms 一片的预热，换票、隐藏或点击即停止后台切片。点时有 playWarm 说明模块已跑完。进度请求不提前。直达省 0，票夹只省未与转场重叠的初始化，不能用这两条直达记录估算 |
| 页面和进度 | Play 代码执行后 playBoot。nodes 取章节、权限和局号，核过节点和角色，state 与 Playrun 并行，取到后复核请求身份再用。玩法组件占位，kitGrace 可以先放行正文 | 既有两处并行保留。首屏不等题库和案件册。新局仍须按开场、掷骰、分点、路线图、章节门顺序走 |
| 地图、骰子、站卡 | 地图和影片清单并行，慢时可先现算，站卡图片另取。进过的局跳过开场路线图。包到还要建立总控、接上舞台、按服务器状态分流。首屏不应等宠物出图 | stateReady 到 diceReady 分别 3029、2769 ms，含重叠工作。没有统计为独立可省时间。用四种外观模拟第三站服务端 PLAY、无待恢复，延迟 Playrun，在内存实验里提前露出正文。即使 dice.lock 为真，从站卡 WXML 绑定点按仍会到达模拟写入口，且 _diceSlow 要求 order 仍为 dice。保留原门控，省 0 |
| 正文和字 | 三处调用汇入同一个字体加载器。原先用逻辑线程处理字体时，段落定位回调可能排队 | 050083896 和本轮补测让续玩等首行露出、章节进场结束再让一帧。无文字章节只等画面。新局由开场场景触发，按钮不依赖加载成功。paragraphs 到 read 两次分别 2360 和 497 ms，差 1863 ms；firstLine 差 2988 ms，含其他波动。各一次，优先验证约 1.9 秒，不能相加 |
| 文件和字体 | 文字和轮廓已经共享一次读文件。旧路径读成 base64 后又解回原字节 | 0cd7ee169 保留原始字节供轮廓，普通文字才编码，分开调度。9c80b223f 纸本本章一旦用系统回退就不在章中换字，下一章重新选。两项在首行之外，额外首行预算均为 0 |

## 约束和数量

- [微信预下载](https://developers.weixin.qq.com/miniprogram/dev/framework/subpackages/preload.html) 的 network 默认 wifi，all 不限网络，同一来源分包的页面共享 2M。[分包异步化](https://developers.weixin.qq.com/miniprogram/dev/framework/subpackages/async.html) 说明占位和 require.async。未改 app.json 或预取额度。
- [微信 loadFontFace](https://developers.weixin.qq.com/miniprogram/dev/api/ui/font/wx.loadFontFace.html) 写明 HTTPS、下载类型、正确 MIME、同源或 CORS，基础库 3.7.9 起支持 Data URL，未写明支持本地文件路径。工程已有真机直接网址失败记录，画布还须读取轮廓，故不切本地路径或全量直连。保留旧系统降级。[readCompressedFile](https://developers.weixin.qq.com/miniprogram/dev/api/file/FileSystemManager.readCompressedFile.html) 仍用于 Brotli。
- 正常续玩仍是一次 nodes 和一次 state，无额外业务请求。按清单的冷缓存成功路径，初次加载毛笔字体 1597628 字节，纸本另有文楷 815452 字节。现在首行前两者均为 0 次下载、0 字节，挪到首行后。原有缓存命中原本就是 0 次下载。这里只算字体，非整页抓包；总素材量和画质不变。
- 对照 9a6d89b9f，仓库估算主包 1984193 字节不变，Play 2108320 → 2109203，Playrun 2025473 → 2027636，Pass 1311448 → 1312063。Play 和 Playrun 原已超过 1950 KiB 估算线，未改上限。需由减包线复核实际编译大小。
- 再并入 9d63b4c43 后，主包、Play、Playrun、Pass 分别为 1937.69、2057.91、1980.85、1288.96 KiB。此时同步分支已包含前三笔字体改动，不能直接把两次估算之差当成本线增量。
