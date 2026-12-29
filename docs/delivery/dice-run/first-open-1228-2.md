# 第一次进故事的等待和手机计时 · 12 月 28 日第二轮

安卓 Wi-Fi 最新两次记录扣掉脚本固定的 5 秒，约 8.7 秒和 2.4 秒。还差约 6.3 秒。没有这两次的分段记录，不能把差值算给某一个分包或超时。下文把首次开局、继续游戏分开，按相同入口和游戏进度比较。若一次走完开局、另一次直接续读，要单列玩家操作和开场演出。

## 一、从点击到第一行

| 阶段 | 必须等的事 | 能并行或后做的事 |
| --- | --- | --- |
| 进入前 | 主包已经运行。页面所属包先下载和执行，才有可点按钮。计时从按钮开始 | 核过 app.json。首页 all 预取 Topic，详情 wifi 预取 Member，票夹和游玩页 all 预取 Playkit。首页延时尝试 Member、Topic、Play。掷骰详情另取 Playrun，Wi-Fi 下同时取 Play。票夹列表就绪取 Play、Playkit，有掷骰票才取 Playrun |
| 选择入口 | 详情准备按钮先过安全预检。票夹先验票、归属和去向。邀请入局有单独校验 | 直接进 Play 不走票夹前半。继续游戏用短交接，不重演进场。查看记录只复用同账号、同主题、有效期内的预读 |
| 票夹完整进场 | require.async 取 Pass 的 enter/wallet.js。画布就绪 → 量票 → 取票面 → 准备前半素材 → kit.front → 取最后一帧、存交接图和旁票 → 起飞 | Play、Playrun 同时取。宠物和骰面贴图并行，命中缓存可复用。只有进场画面本身用的素材才在这里等。已停稳的票点开始立即准备，省掉剩余 0 到 500 毫秒空闲计时。滑动中仍等停稳。6 秒是异常保护，不能据此推断手机多出的时间 |
| 跨页 | 有 Play 才能交接，微信还要注入并执行页面脚本。先保留票夹图和底色，再取 Pass 的 enter/game.js，在盖图下画后半 | warm 分批让帧，完整进场停点附近借最多 420 毫秒。短交接沿用原预热保护。交接模块单次 3.5 秒后可再取一次，仍未回来则离开交接，走原进度。后半或首帧卡住有 8 秒保护 |
| 页面启动 | onLoad 安装阅读、返回和账号保护，恢复必要偏好。GET /api/play/nodes 取正文、站点、权限和局号，核对当前账号、轮次与会话，再应用数据 | 同时启动 Playkit 阅读动效、跨包组件和字体准备。没有额外等一份 content-manifest。节点可能涉及建局，不把它提前到浏览详情时 |
| 玩法就绪 | loading 等节点。bootHold 在全屏章节、出发页、结局或错误可显示时释放，loading 结束后另有 3.5 秒保护。kitReady 跟随 Playkit 阅读动效，失败隔 800 毫秒重试，最多重试三次后放行 | kitGrace 有 1.2 秒保护，掷骰开局和普通可读内容可提前放行。index.json 的 run-stage、story-stop、q-shell、story-pic 等先用 view，章节门和路线飞越等先用隐藏的 cy-kit-hold。正文段落来自 Play。组件替换和 kitReady 均不能证明屏幕已经出字 |
| 核对局状态 | 节点和角色检查完成后，用本局身份 GET /api/play/check/run/state。需要开局时，必须同时有 Playrun 代码和局状态 | 完整进场已有提前读取。直达入口现在也可让未完成的 Playrun 与查询并行。核对原请求再复用，不提前写入。禁用掷骰时保留出发页 |
| 正文前的演出 | 新开局依次进场、掷骰、分点、路线图、章节门，最后开放阅读。只有玩家动作才能写开局和分点。继续游戏依已有进度跳过已完成环节 | 路线和飞越影片清单可先取，路线清单 2 秒可退回现算，分点交接路线图有 3 秒保护。开场路线图与站卡底图分开。后者不作为正文条件，图片实现由地图线负责 |
| 第一屏 | 章节数据排好段落、解除盖层、文字进入可见状态。交接图或原有等待画面留到下层接住 | 有题时，题面合同、题型逻辑、振动模块及案件册移到 read 的 setData 回调后，权限判定照常。题图、站卡图、角宠、声音不作为首行条件。未新增占位、动效或修改配色。未改画布、地图与素材质量 |

对照微信[分包预下载](https://developers.weixin.qq.com/miniprogram/dev/framework/subpackages/preload.html)和[分包异步化](https://developers.weixin.qq.com/miniprogram/dev/framework/subpackages/async.html)。同一来源包页面共享 2M 预下载额度，默认 wifi，all 不限网络。require.async 调用数不能等同 HTTP 数。没加 preloadRule，没改额度。上轮的[逐入口检查与重试](first-open-1228.md)列了更多边界。

## 二、改动前后

下面按每个提交自己的父提交比较。KB 为 scripts/lib/package-graph.js 估算，四舍五入到一位。包已缓存、提前取到、分包合并下载都会影响首行前的实际字节。云端无法读到该安卓手机的网络面板。

| 提交 | 串行依赖和请求数 | 包体估算 KB |
| --- | --- | --- |
| 4db9f4b6b | 纸本有题新局，进入 read 回调前业务请求 6 → 5，题面异步模块调用 3 → 0。回调后总量仍为 6 和 3。原来并发的工作后移，必经环节数不变 | Play 2068.8 → 2069.5。三次调用共用包，不能算省掉三个包 |
| e74fcd516 | 只改测试指纹，运行时请求和等待均不变 | 运行包增量 0 |
| a6fbe26e2 | 手动开关的本机观察，无新增接口和网络等待。开启时本页不启动原有上报探针 | 主包 1935.1 → 1936.5，Play 2065.6 → 2067.6，Playrun 1975.2 → 1975.4，Pass 1258.6 → 1258.8，Member 1168.6 → 1168.9，Topic 969.8 → 970.1 |
| 7080b2fc5 | 直达时等分包再读局的两段变一段并行，读局 1 → 1，操作前写入 0 → 0。票停稳后点开始，额外计时 1 → 0，无额外下载 | Play 2067.6 → 2067.7，Pass 1258.8 → 1258.9 |

从同步点 368695cd7 到 7080b2fc5，Play、Playkit、Playrun 三包都需冷取时合计估算 5992.2 → 5994.5 KB。并非每条路径都要等三包。全项目估算 18018.6 → 18023.3 KB。计时代码占用包体，未调整任何上限。真实首行前下载 KB 仍待手机按点击到首行区间读取，切勿用项目大小代替。

- 直达测试固定 Playrun 延迟 700 毫秒、局状态约 500 毫秒。相同模拟开局从进入到开局骰子出现，单次 1363 → 812 毫秒。只证明两段能重叠，不能直接从手机差值中扣除。
- 纸本字体先走现有系统回退链，加载成功再由字体栈选用。普通手写体空地址不发请求。掷骰素材清单的 CyMaShan 约 1560 KB，纸本另有 CyWenKai 约 796 KB，先查文件缓存。两份字体一直不回仍读到正文。题内手写画布另有 2.5 秒保护，未改。
- Chromium 用站卡模板、合成段落和离线文楷子集，在 320、360、390、430 宽度切字体，段落、站卡、站名和两颗按钮的矩形均相同。未覆盖安卓 Skyline 的实际字形、换行和首帧合成。

## 三、手机怎样读

只在开发版或体验版，用小程序调试控制台在点击前执行 `wx.setStorageSync('cy_first_open', true)`。走票夹开始或继续、详情准备或揭票的真实按钮。脚本直接跳转页面会绕开起点。读到首行或卡住时执行 `JSON.stringify(getApp().globalData.firstOpen)`。第二次点击前先保存第一次的结果。用 `wx.removeStorageSync('cy_first_open')` 关闭后续采集。当前观察在页面卸载、下一次有效启动或两分钟后结束。计时只留在本次应用内存，不上传，不写入路线、账号、答案或请求内容。

- ms 为从点击算起的毫秒数，gap 为相邻记录间隔。用结束 ms 减开始 ms 算同一段。并行事件会穿插，不能累加各段。等待中的最后一行也有用。
- wallet、detail 或 reveal → passReady（经过 Pass 时）→ frontAssets 到 frontReady（前半素材和处理）→ flight → navigate → playBoot。提前备好的阶段可能在点击前结束。backAssets 到 backReady 是后半素材。
- nodes 到 nodesReady 覆盖启动查询至应用故事变量，nodesApplied 为提交加载完成。state 到 stateReady 或 stateFail 是读局。dice 到 diceReady 看掷骰初始化。kitReady 看玩法阅读模块。fonts 到 fontsReady 或 fontFallback 看字体。
- roll、points、fly、gate 区分玩家动作和开场。map 到 mapReady 或 mapFallback 是路线飞越准备。paragraphs、read、firstLine 区分段落数据、阅读放行和可见文字的视图更新回调。firstLine 排除仍在等或盖住的帧，不能替代像素录像，也不代表站卡图片下载完毕。
- 微信若提供 downloadPackage、evaluateScript、firstRender，取 duration 看实际耗时，pack 只保留已识别的包名。微信可能成批通知，回调的 ms 不等于下载结束。无条目不能当作 0 毫秒。参见 [PerformanceEntry](https://developers.weixin.qq.com/miniprogram/dev/api/base/performance/PerformanceEntry.html) 和 [Page.setData](https://developers.weixin.qq.com/miniprogram/dev/reference/api/Page.html)。

同机同版本、同一入口分别记冷进和热进。对比点击到 playBoot、nodes 到 nodesReady、state 与 diceReady 是否重叠、read 到 firstLine。对照录屏记首字与站卡可读时间，固定 5 秒仅从原脚本总数扣一次。另查慢网断开、重试、退出再进是否保留原局，字体迟到及站卡图替换是否跳动，交接有无空屏。

## 四、复核范围

- 在 7080b2fc5 验证已包含 368695cd7。新增开局推迟工作、回调晚于退出、直达读局、停稳点开始、计时开关及首行回调等用例先红再改。最后一组引用回归 511 项全部通过。合并去重的相关回归 300 个测试文件，3500 项中 3470 通过、28 失败、2 跳过。未派全量。
- 干净的 368695cd7 单独重跑四份失败文件，同样有 21 项 action-ledger-handler-sources 缺登记文件、3 项包体检查失败（全包、单包、Play 预留）。没有补登记或提高限制。缺 origin/master 和 origin/r16-z25 的两个跨分支检查跳过。
- M.r2 只改 trace.base.json 第 14、28、56、70 行。星尘、纸本、末世、城市的重进步骤在内存把 kitGrace 从 true 还原成 false 均能精确还原旧指纹。提前放行让正文不用等玩法包。没有重录其余指纹、格式或断言。
- 原 same.test.js 最后一次 3 过、4 失败，四个指定重进指纹均吻合。纸本、末世、城市的前 11 步及纸本减弱动态的 12 步仍有差异。另走一遍逐步比对时星尘前 11 步也出现过差异。只在内存翻转这些步骤的 kitGrace 即可还原其余指纹，没发现其他字段差异。颂歌 12 步一致。超出批准范围的步骤均未改。
