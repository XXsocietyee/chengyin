# iPhone 静态检查 · 12 月 28 日晚

起点 `619c96e2f`，本表按并入 `a10558855` 后的客户端源码列出。未使用 WebKit、微信开发者工具或真机。测试中的 Date、窗口数据、音频状态和时钟均为模拟输入。下表记录代码路径和待验现象，不作为手机验收。

## 确认的问题

|位置|复现、改动和保留的约束|回归|
|---|---|---|
|组队详情和加入页|详情显示 `team.expireTime`，加入页显示 `invite.expiresAt`。原来全局把短横线改为斜线，负时差的负号一起被换掉，正时差也变成非标准 GMT 拼串。改为保留 ISO 正负号，紧凑偏移补冒号，裸日期补本地零点。过期仍由服务端决定。|入队页 onLoad → /api/team/info → WXML 的 inviteText。切后台回来重新请求，查正负偏移、毫秒、斜线、纯日期、无时区、跨日、坏值、失效和请求对象更新。UTC、上海、纽约各跑一遍。|
|宠物聊天|输入框聚焦后样式改成 bottom 为 0，原来用窗口高度减屏幕安全区底边。844 高屏、800 高窗口、底边 810 时仅抬 20。改用组件 size 已算出的屏幕底部留量，聚焦抬 54，键盘高 310 时抬 318，没有重复加 34。|点 WXML 输入框再派发键盘高度变化，读渲染出的 translateY。另跑等高屏、无底部留量、切输入法和收键盘。|
|答题与宠物音效|恢复被拒时仍写音头和 30 ms 节流，停钟时下一次点按被吞。保持触摸内调用 resume，异步获准后再排音，后来的有效事件、静音、离开或切页让旧回调作废。运行中的音色和节奏不变。|真实点地绑定送到共用 WebAudio。被拒时零音头，再点一次响一次。中断后恢复、静音再开、隐藏再回、页面仍隐藏、销毁、再点都检查发声次数。|
|订单详情组队|活动的 startDate 来源是 CmsActivity 的 yyyy-MM-dd HH:mm:ss。原来转成斜线加空格，严格解析失败时未来场次被判已开始，隐藏「仅邀请可加入」。改走页面已有 datetime.toTimestamp，按中国时间解析后端裸串。|组件 attached → /api/registration/info，核 WXML 和 teamOpen、teamStarted。未来场次、带 Z 的时间、过去、坏值，已开始或时间无法判明仍限制为仅邀请。|

### 时间契约

- `ApiPlayTeamController.info` 调 `PlayTeamServiceImpl.info`，已加入时返回 PlayTeam，未加入时 invitePreview 不给 expireTime。两种情况都通过 inviteProjection 把同一个 Java Date 放到 expiresAt。字段没有自定义非补零或 GMT 文本序列化。仓库没看到生产方下发 2026/1/2、GMT+0800、偏移前带空格，没有扩充这三种输入。
- 另核正文保存时间、章节翻页时间、护照完成日期和宠物场景时钟。数值路径没有把后端日期裸串再交给 Date.parse。旧探索的 circle-legacy 会替换日期短横线，漫游历史的本地记录和商家列表有原生日期校验。未确认这些入口真实收到会触发 iOS 差异的格式，保留原行为，复核有问题时先查字段类型与格式，勿带真实数据。

## 分项判断

|项|源码能确认的|手机复核|
|---|---|---|
|正则|扫描 JS、WXS、模板、样式，后行断言两种前缀均无命中。q-choice 的 type.js 逐段处理标点。|动态拼成的表达式不在字面检索范围。|
|安全区|q-shell 从菜单胶囊和屏幕底边取布局值，run-ground、章节翻页按屏幕底边留空。只修聊天的坐标混用。|带底条和无底条各看一次开局、题面底键、背包、聊天、结局及护照合上。通用尺寸由 G 处理。|
|回弹|正文增强滚动保留回弹，Skyline 经 skyScroll 和 _skyScrollJS，WebView 经 story-lines.wxs。flow-walk 在顶部和末端还原控件，题壳长题明确关回弹。没证据表明要全局禁用。|两端拉过界松手，立即点下一站或打开题。留意罗盘误收、滚动方向、快滑空行和关题位置。|
|首次发声|题目经 q-shell、总控或页面的 onQuizFeel 进 quiz-sound。未开掷骰不取此音源。宠物游戏的 tone 由宿主转交。旁白、NPC、章节与护照另用 InnerAudioContext，不能用 WebAudio 测试替代。|冷启第一次点按、系统静音、来电后首触、切后台、关音频，以及麦克风释放后的第一声。核微信实际 resume 返回类型和状态切换。|
|键盘|typein、note、profile 按字段接焦点和键盘高度，窗口缩小时不再重复扣高。QA、hangman 分整屏和内嵌，整屏自己收高。聊天换键盘延迟 250 ms 收起。|中文候选栏、表情键盘、外接键盘、换字段、连按完成与返回。|
|固定层|按同一模板的祖先、静态 class、内联和可追踪的导入样式比对 fixed 与 transform。票夹 deck 有转场，里面的 wc 实为 absolute。没有从这些规则证实固定子层被错误截住。|动态样式、组件穿透、模板插槽和原生合成不由静态结果背书。进出背包、半屏题和整屏视频时看遮罩边缘。|
|视频|非颂歌路径有首页轮播和开屏、漫游入场、路线飞行、章节视频、城市背景六处。首页开屏时卸下轮播，章节用 cover-image、cover-view 包含跳过，初始静音。路线飞行和城市视频有海报或底图。|点跳过和开声音，反复切前后台，检查画面是否压按钮、残留黑层或抢手势。|
|Skyline|故事页声明 skyline，story-sky 按实际 renderer、worklet、applyAnimatedStyle 三项分流，滚动从 UI 线程桥接，不靠行内覆盖已接管的变换。q-kit/touch 对左缘 24 px 起手单独判滑动。|左缘侧滑返回、拖动取消、快滑两屏、恢复后动画与视频层级，核 Skyline 与回退渲染器差异。|

## 玩法路径

- q-shell 按 spell、order、match、image、sorting、story、choice、choice-dot、table 分发。选字、排序、配对、分类要验拖动越界与 touchcancel。两种选择、图、表和剧情要验长题滚到底再点及音频开关。没有改判题或拖动阈值。
- playkit-view 的八种挑战逐个对照如下。其余玩法及组件见后表。宠物小游戏分包里的 14 个实现共用 run-pet-mode 的输入、计时、镜头和音效。表里游戏本体的空项不表示宿主也没有该行为。

|挑战|代码检查|留手机|
|---|---|---|
|reaction|onTap 处理点按，隐藏会停止本轮。|系统侧滑取消时是否误触。|
|ballshake|待机摇与开局摇分开，隐藏停监听。|首次授权与返回后是否重复响应。|
|quiethold|开麦有拒绝和失败分支，退出停麦。|接电话后回到安静检测。|
|shout|尝试标识隔离旧回调，隐藏终止录音。|拒绝授权、录音中退后台。|
|countdown|开始与停止成对，隐藏清理。|锁屏再回前台时的秒数。|
|stopwatch|开始、停止、退出分开。|连点停表、系统中断。|
|compass|隐藏和卸载走停止方向监听、停转。|权限、方向恢复与快捷返回。|
|typein|输入框 focus、blur、keyboardheightchange 与 resize 同步，隐藏清键盘。|输入法换高时题干和确认键。|

## 下表读法

按 app.json 的 171 条路由排除两条颂歌专页，共 169 页，另列 81 个故事和玩法组件、14 个宠物小游戏。路径从小程序目录起算。按各入口的 JS、WXML、WXSS、JSON，跟随声明的组件、静态 require 和 require.async、模板及样式导入去重。全局另扫 app、公共工具和组件。共享文件可出现在多行。文件数含配置，其他数字为相关代码出现次数，不能加总成缺陷数。破折号指该链没检出相应写法。S 为显式声明 Skyline 的页面。

日期计带参数的 Date 构造和 Date.parse，含数值用法。安全计安全区读数。滚动计 scroll-view，关弹只计显式 bounces 绑定 false。音频计上下文创建、sound.play、playSound 或 hear。输入计 input 与 textarea，键盘计 adjust-position 和高度事件。固定与变换分别计样式声明。工作线程计 worklet 绑定、wx.worklet 与 applyAnimatedStyle。只读源码，未遍历运行时才决定的模块、远端数据或手机系统行为。

## 页面

|入口|文件|日期|后行|安全|滚动|关弹|音频|输入|键盘|固定|变换|视频|工作线程|
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|pages/index/index|590|15|–|11|13|2|9|2|–|16|155|2|32|
|pages/template/index|118|–|–|5|12|2|–|2|–|11|118|–|–|
|pages/talent/list/index|171|8|–|8|7|2|–|3|1|11|143|–|–|
|pages/member/index/index|294|11|–|14|17|2|1|7|1|17|178|–|–|
|pages/roam/index|317|12|–|27|23|2|–|7|–|30|182|1|–|
|pages/play/index **S**|1629|20|–|191|66|9|55|29|14|107|1529|3|90|
|pages/play/merchant/index|149|7|–|8|7|2|–|5|–|12|112|–|–|
|pages/play/circle/index|115|2|–|4|4|2|–|4|–|7|93|–|–|
|pages/play/poi-challenge/index|235|–|–|39|12|3|–|4|3|14|243|–|2|
|pages/playkit/index/index|36|–|–|1|1|1|–|–|–|1|70|–|–|
|pages/playrun/index/index|542|5|–|35|9|7|41|1|2|3|327|–|23|
|pages/publishkit/index/index|4|–|–|–|–|–|–|–|–|–|–|–|–|
|pages/activity/detail/index|126|8|–|3|4|2|–|4|–|7|91|–|–|
|pages/activity/baoming/baoming|138|10|–|6|5|2|–|3|–|10|105|–|–|
|pages/activity/list/index|115|6|–|4|6|2|–|3|–|7|102|–|–|
|pages/activity/official-detail/index|146|9|–|9|9|2|–|4|–|12|110|–|–|
|pages/activity/official-inbox/index|114|6|–|3|4|2|–|2|–|8|91|–|–|
|pages/activity/official-mine/index|119|–|–|3|5|2|–|2|–|8|91|–|–|
|pages/activity/official-organizer/index|139|3|–|7|6|2|–|6|–|8|100|–|–|
|subpackageA/pages/myproject/index|129|6|–|3|6|2|–|2|–|7|102|–|–|
|subpackageA/pages/infomation/infomation|115|–|–|7|5|2|–|2|–|8|98|–|–|
|subpackageA/pages/infomationdetail/infomationdetail|102|–|–|3|4|2|–|2|–|7|91|–|–|
|subpackageA/pages/assetcenter/income-detail/income-detail|142|6|–|5|6|2|–|2|–|7|102|–|–|
|subpackageA/pages/assetcenter/earnings/index|164|8|–|10|7|2|–|2|–|8|118|–|–|
|subpackageA/pages/assetcenter/analysis/index|65|4|–|2|1|1|–|–|–|2|74|–|–|
|subpackageA/pages/video-bounty/index|123|6|–|4|6|2|–|4|–|8|102|–|–|
|subpackageP3/pages/growthcenter/index/index|114|7|–|3|5|2|–|2|–|9|105|–|–|
|subpackageP3/pages/growthcenter/leaderboard/index|113|–|–|3|6|2|–|2|–|7|105|–|–|
|subpackageP3/pages/stamp-camera/index/index|102|–|–|6|5|2|–|2|–|8|97|–|–|
|subpackageP3/pages/stamp-album/index/index|122|–|–|5|4|2|–|2|–|11|155|–|–|
|subpackageP3/pages/badge-wall/index/index|122|6|–|5|5|2|–|2|–|17|161|–|–|
|subpackageP3/pages/badge-3d/index|91|–|–|4|4|2|–|2|–|6|87|–|–|
|subpackageP3/pages/object-cards/index/index|106|–|–|5|3|1|–|2|–|6|162|–|–|
|subpackageB/pages/im/list/index|134|6|–|3|8|2|–|2|–|7|104|–|–|
|subpackageB/pages/im/chat/index|159|6|–|8|7|2|–|6|–|12|102|–|–|
|pages/publish/fabu/index|899|26|–|61|28|8|46|122|21|26|453|–|23|
|pages/publish/temp/index|659|4|–|103|31|9|12|223|12|32|610|–|5|
|pages/publish/activity/index|142|9|–|3|5|2|–|11|–|8|91|–|–|
|pages/publish/template-intro/index|91|–|–|4|4|2|–|2|–|9|92|–|–|
|pages/club/apply/index|113|–|–|6|6|2|–|8|–|9|96|–|–|
|pages/club/badges/index|114|–|–|3|4|2|–|4|–|7|93|–|–|
|pages/club/create/index|103|–|–|6|4|2|–|7|–|9|95|–|–|
|pages/club/customer-detail/index|116|–|–|3|4|2|–|4|–|8|91|–|–|
|pages/club/customers/index|119|–|–|3|5|2|–|3|–|8|91|–|–|
|pages/club/detail/index|226|9|–|14|8|2|–|15|1|10|141|–|–|
|pages/club/edit/index|121|–|–|5|4|2|–|8|–|9|91|–|–|
|pages/club/enroll/index|117|–|–|3|4|2|–|2|–|8|96|–|–|
|pages/club/checkin-detail/index|119|–|–|4|4|2|–|2|–|7|91|–|–|
|pages/club/event-ops/index|147|16|–|5|7|2|–|5|–|10|110|–|–|
|pages/club/governance/index|116|–|–|3|4|2|–|2|–|8|91|–|–|
|pages/club/group-code/index|117|–|–|6|5|2|–|2|–|8|98|–|–|
|pages/club/join-requests/index|116|–|–|3|4|2|–|2|–|8|91|–|–|
|pages/club/notify/index|111|–|–|3|4|2|–|4|–|8|91|–|–|
|pages/club/payout-receiver/index|99|–|–|3|4|2|–|2|–|6|91|–|–|
|pages/club/roles/index|116|–|–|3|4|2|–|2|–|8|91|–|–|
|pages/club/settlement/index|155|3|–|5|5|2|–|2|–|10|100|–|–|
|pages/club/topic-detail/index|189|10|–|10|8|2|–|9|–|12|107|–|–|
|pages/club/topic-story/index|124|–|–|7|8|2|–|2|–|8|109|–|–|
|pages/club/workbench/index|96|–|–|3|4|2|–|2|–|7|90|–|–|
|pages/topic/index/index|660|19|–|25|12|2|9|5|–|22|262|–|32|
|pages/topic/merchantinfo/merchantinfo|237|14|–|17|18|2|1|31|–|18|131|–|–|
|pages/topic/merchantapply/index|109|12|–|3|5|2|–|5|–|6|95|–|–|
|pages/topic/pricing/index|113|–|–|4|7|2|–|5|–|7|104|–|–|
|pages/topic/pricing/partner/index|102|–|–|3|5|2|–|2|–|7|92|–|–|
|pages/topic/catalog/index|3|–|–|–|–|–|–|–|–|–|–|–|–|
|pages/merchant/index/index|221|11|–|14|9|2|–|50|–|14|119|–|–|
|pages/merchant/apply/index|159|3|–|11|8|2|–|11|–|14|111|–|–|
|pages/merchant/ledger/index|163|4|–|5|7|2|–|2|–|10|111|–|–|
|pages/merchant/ledger/order-detail/index|126|–|–|3|4|2|–|2|–|8|99|–|–|
|pages/merchant/ledger/batch-detail/index|123|–|–|3|4|2|–|2|–|8|99|–|–|
|pages/merchant/aftercare/index|127|1|–|3|7|2|–|3|–|8|102|–|–|
|pages/merchant/predict/index|105|–|–|3|5|2|–|2|–|7|91|–|–|
|pages/merchant/aftercare/detail/index|126|1|–|3|5|2|–|3|–|7|93|–|–|
|pages/merchant/profile/index|99|–|–|4|4|2|–|2|–|7|91|–|–|
|pages/merchant/marketing/index|114|6|–|5|4|2|–|2|–|11|105|–|–|
|pages/merchant/reviews/index|113|–|–|3|5|2|–|6|–|8|90|–|–|
|pages/merchant/marketing/ai-insight/index|126|6|–|4|7|2|–|2|–|11|104|–|–|
|pages/merchant/relation/index|182|8|–|8|7|2|–|3|1|11|137|–|–|
|pages/merchant/citynode/index|142|1|–|6|5|2|–|2|–|9|99|–|–|
|pages/merchant/citynode/create/index|127|–|–|7|6|2|–|2|–|8|99|–|–|
|pages/merchant/decor/index|162|2|–|7|10|2|–|5|–|11|100|–|–|
|pages/merchant/decor/ai-npc/index|154|1|–|7|6|2|1|4|–|11|129|–|–|
|pages/merchant/decor/coop-setting/index|118|–|–|4|6|2|–|4|–|10|93|–|–|
|pages/merchant/decor/gallery/index|110|–|–|6|5|2|–|2|–|9|91|–|–|
|pages/merchant/decor/perks/index|131|9|–|8|7|2|–|6|–|11|98|–|–|
|pages/merchant/coop-center/index|122|6|–|3|7|2|–|2|–|9|102|–|–|
|pages/merchant/customer/index|139|11|–|5|6|2|–|4|–|10|99|–|–|
|pages/merchant/game-node/index|153|5|–|10|7|2|–|5|–|11|110|–|–|
|pages/merchant/customer/detail/index|115|6|–|3|5|2|–|4|–|8|91|–|–|
|pages/merchant/verify-records/index|124|6|–|3|7|2|–|2|–|8|102|–|–|
|pages/merchant/bundle-reservations/index|112|1|–|3|5|2|–|2|–|8|91|–|–|
|pages/merchant/payout-account/index|77|1|–|3|1|1|–|–|–|4|81|–|–|
|pages/merchant/crm-campaigns/index|114|3|–|3|5|2|–|2|–|8|91|–|–|
|pages/merchant/team/index|119|7|–|8|6|2|–|2|–|9|98|–|–|
|pages/coop/list/index|128|6|–|3|6|2|–|2|–|7|102|–|–|
|pages/coop/invite-detail/index|127|6|–|6|5|2|–|3|–|9|91|–|–|
|pages/coop/invite/index|121|7|–|5|5|2|–|4|–|9|93|–|–|
|pages/coop/nearby/index|131|–|–|6|5|2|–|2|–|8|98|–|–|
|pages/coop/finance/index|126|–|–|3|4|2|–|2|–|7|91|–|–|
|pages/coop/settlement-detail/index|127|–|–|3|4|2|–|2|–|8|99|–|–|
|pages/square/detail/index|157|8|–|11|5|2|–|5|1|11|102|–|–|
|pages/search2/index|112|2|–|5|4|2|–|5|–|8|95|–|–|
|pages/search2/result/index|134|–|–|3|6|2|–|3|–|7|103|–|–|
|pages/searchmap/index|144|2|–|11|5|2|–|7|–|12|104|–|–|
|pages/templatedetail/templatedetail|126|1|–|4|9|2|–|3|–|8|105|–|–|
|pages/templatedetail/topic-preview/index|95|–|–|5|4|2|–|2|–|8|97|–|–|
|pages/templatedetail/topic-detail/index|115|–|–|4|8|2|–|2|–|8|103|–|–|
|pages/address/address|112|–|–|4|4|2|–|2|–|9|92|–|–|
|pages/addressinfo/addressinfo|121|–|–|4|4|2|–|5|–|9|100|–|–|
|pages/shezhi/shezhi|187|8|–|11|5|2|–|48|–|9|98|–|–|
|pages/shezhi/about/index|103|–|–|6|5|2|–|2|–|8|96|–|–|
|pages/shezhi/marketing/index|111|–|–|4|4|2|–|2|–|8|90|–|–|
|pages/gerenziliao/gerenziliao|139|–|–|4|4|2|–|5|–|9|103|–|–|
|pages/userinfo/userinfo|293|11|–|14|17|2|1|7|1|17|178|–|–|
|pages/mylike/mylike|145|2|–|3|7|2|–|2|–|7|116|–|–|
|pages/crop/index|86|–|–|6|4|2|–|2|–|7|91|–|–|
|subpackageMember/free-explore/index|123|5|–|5|5|2|–|3|–|10|98|–|–|
|subpackageMember/character/index|119|–|–|7|5|2|–|2|–|8|98|–|–|
|subpackageMember/orient-score/index|96|3|–|4|4|2|–|4|–|6|92|–|–|
|subpackageMember/invoice/index|123|2|–|5|6|2|–|2|–|8|103|–|–|
|subpackageMember/invoice-detail/index|110|2|–|4|4|2|–|2|–|7|91|–|–|
|subpackageMember/invoice-apply/index|109|2|–|4|4|2|–|2|–|8|91|–|–|
|subpackageMember/invoice-titles/index|116|2|–|4|4|2|–|2|–|8|92|–|–|
|subpackageMember/invoice-title-edit/index|116|2|–|4|4|2|–|4|–|8|92|–|–|
|subpackageMember/complaint/index|102|–|–|3|4|2|–|4|–|7|91|–|–|
|subpackageMember/coupon-wallet/index|347|12|–|22|9|2|–|53|–|11|130|–|–|
|subpackageMember/coupon-qr/index|119|6|–|7|5|2|–|2|–|9|103|–|–|
|subpackageMember/coupon/coupon|121|6|–|4|4|2|–|2|–|8|91|–|–|
|subpackageMember/mycanyu/mycanyu|162|11|–|7|7|2|–|2|–|10|110|–|–|
|subpackageMember/mycanyuinfo/mycanyuinfo|146|11|–|7|5|2|–|2|–|9|99|–|–|
|subpackageMember/myinvite/myinvite|111|6|–|4|4|2|–|2|–|7|99|–|–|
|subpackageMember/order/order|177|8|–|9|7|2|–|4|–|8|110|–|–|
|subpackageMember/orderinfo/orderinfo|143|6|–|6|4|2|–|2|–|7|91|–|–|
|subpackageMember/points-history/index|121|–|–|4|6|2|–|2|–|8|102|–|–|
|subpackageMember/report-mine/index|130|3|–|4|6|2|–|2|–|8|102|–|–|
|subpackageMember/report-detail/index|124|3|–|4|4|2|–|4|–|7|95|–|–|
|subpackageMember/appeal-mine/index|122|3|–|4|6|2|–|2|–|7|102|–|–|
|subpackageMember/signup/index|560|16|–|10|6|2|9|2|–|21|161|–|32|
|subpackageMember/tixianjilu/tixianjilu|109|–|–|5|4|2|–|2|–|7|91|–|–|
|subpackageMember/market/passes/index|123|9|–|4|6|2|–|2|–|7|102|–|–|
|subpackageMember/market/pass/index|127|9|–|7|6|2|–|2|–|9|140|–|–|
|subpackageMember/market/gift/index|96|8|–|4|4|2|–|3|–|8|94|–|–|
|subpackageMember/market/membership/index|89|9|–|6|2|1|–|–|–|3|97|–|–|
|subpackageMember/market/pass-order/index|117|2|–|4|4|2|–|4|–|7|93|–|–|
|subpackageMember/market/library/index|37|–|–|1|–|–|–|–|–|1|5|–|–|
|subpackageRoam/citynode-code/index|115|–|–|6|5|2|–|2|–|9|99|–|–|
|subpackageRoam/history/index|126|7|–|3|4|2|–|2|–|8|92|–|–|
|subpackageRoam/poi-detail/index|348|12|–|22|9|2|–|53|–|11|130|–|–|
|subpackageRoam/session/index|150|6|–|7|5|2|–|2|–|9|112|–|–|
|subpackageRoam/nearby/index|251|10|–|36|16|2|–|3|–|13|194|–|2|
|subpackageRoam/citystamp/index|57|–|–|6|1|–|–|1|1|3|56|–|–|
|subpackageRoam/my-teams/index|121|7|–|8|6|2|–|2|–|8|98|–|–|
|subpackageRoam/official-routes/index|103|–|–|3|4|2|–|2|–|7|91|–|–|
|subpackageRoam/official-route/index|105|–|–|3|4|2|–|2|–|7|91|–|–|
|subpackageTools/monthly-recap/index|60|8|–|3|1|1|–|–|–|4|73|–|–|
|subpackageTools/exploration-goals/index|117|16|–|5|5|2|–|2|–|9|90|–|–|
|subpackageTools/anniversary/index|119|14|–|5|5|2|–|2|–|9|90|–|–|
|subpackageTools/exploration-export/index|117|14|–|7|5|2|–|2|–|10|97|–|–|
|pages/privacy/index|111|1|–|6|5|2|–|2|–|8|98|–|–|
|pages/agreement/index|93|–|–|3|4|2|–|2|–|7|90|–|–|
|pages/deregister/index|117|6|–|7|5|2|–|3|–|8|98|–|–|
|subpackageJourney/pages/report/index|68|4|–|3|3|1|–|–|–|3|72|–|–|
|subpackageJourney/pages/landing/index|45|4|–|2|–|–|–|–|–|2|22|–|–|
|subpackageJourney/pages/seats/index|118|4|–|7|6|2|–|4|–|9|103|–|–|
|subpackageJourney/pages/promo/index|97|10|–|8|2|1|–|–|–|5|99|–|–|
|subpackageJourney/pages/settle/index|107|5|–|9|5|1|–|1|–|8|109|–|–|
|pages/team/detail/index|142|8|–|8|7|2|–|2|–|11|108|–|–|
|pages/team/join/index|117|1|–|5|4|2|–|4|–|8|95|–|–|
|subpackagePass/reveal/index|32|–|–|1|–|–|–|–|–|1|13|–|–|

## 玩法和故事组件

|入口|文件|日期|后行|安全|滚动|关弹|音频|输入|键盘|固定|变换|视频|工作线程|
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|pages/play/components/advanced-game|68|7|–|1|1|–|1|–|–|2|13|–|16|
|chapter-flip|30|–|–|14|2|–|–|–|–|2|175|–|–|
|playkit-accusation|91|–|–|21|6|–|–|–|–|4|96|–|2|
|playkit-album|128|–|–|28|5|1|–|–|–|5|136|–|2|
|playkit-ballshake|89|–|–|19|4|–|–|–|–|2|67|–|2|
|playkit-barter|92|–|–|19|4|–|–|–|–|2|99|–|2|
|playkit-bingo|84|–|–|19|4|–|–|–|–|2|73|–|2|
|playkit-blindtaste|90|–|–|19|4|–|–|–|–|2|81|–|2|
|playkit-branch|81|–|–|18|4|–|–|–|–|2|69|–|2|
|playkit-casebook|87|–|–|18|4|–|–|–|–|2|62|–|2|
|playkit-classify|85|–|–|18|4|–|–|–|–|2|67|–|2|
|playkit-coinflip|86|–|–|20|4|–|–|–|–|2|65|–|2|
|playkit-compare|83|–|–|18|4|–|–|–|–|2|63|–|2|
|playkit-compass|87|–|–|19|4|–|–|–|–|2|70|–|2|
|playkit-countdown|84|–|–|18|4|–|–|–|–|2|69|–|2|
|playkit-dailysign|100|–|–|20|4|–|–|–|–|3|72|–|2|
|playkit-diceroll|85|–|–|21|4|–|–|–|–|2|71|–|2|
|playkit-estimate|88|–|–|18|4|–|–|–|–|2|89|–|2|
|playkit-hangman|91|–|–|19|5|–|–|2|3|2|97|–|2|
|playkit-hidden|87|–|–|18|4|–|–|–|–|2|87|–|2|
|playkit-journey-check|84|–|–|18|4|–|–|–|–|2|72|–|2|
|playkit-match|83|–|–|18|4|–|–|–|–|2|68|–|2|
|playkit-mixer|92|–|–|19|4|–|2|–|–|2|88|–|2|
|playkit-note|87|–|–|18|4|–|–|1|2|2|64|–|2|
|playkit-objectcard|110|–|–|27|5|1|–|–|–|5|129|–|2|
|playkit-photocheck|115|–|–|27|5|1|–|–|–|4|125|–|2|
|playkit-predict|86|–|–|19|4|–|–|–|–|2|81|–|2|
|playkit-pricepair|87|–|–|19|4|–|–|–|–|2|67|–|2|
|playkit-profile|90|–|–|18|5|–|–|1|2|2|67|–|2|
|playkit-qa|103|–|–|22|7|1|–|2|3|4|116|–|2|
|playkit-quiethold|85|–|–|19|4|–|–|–|–|2|63|–|2|
|playkit-random|85|–|–|19|6|–|–|–|–|2|90|–|2|
|playkit-reaction|85|–|–|18|4|–|–|–|–|2|63|–|2|
|playkit-scan|94|–|–|23|4|–|–|–|–|5|77|–|2|
|playkit-shout|85|–|–|18|4|–|–|–|–|2|63|–|2|
|playkit-sort|86|–|–|18|4|–|–|–|–|2|65|–|2|
|playkit-steps|83|–|–|19|4|–|–|–|–|2|64|–|2|
|playkit-stopwatch|84|–|–|19|4|–|–|–|–|2|64|–|2|
|playkit-streetseq|90|–|–|19|4|–|–|–|–|2|88|–|2|
|playkit-testimony|91|–|–|18|4|–|–|–|–|2|89|–|2|
|playkit-timewindow|25|–|–|1|1|1|–|–|–|1|46|–|–|
|playkit-typein|82|–|–|19|4|–|–|1|2|2|64|–|2|
|playkit-walk|86|–|–|19|4|–|–|–|–|2|65|–|2|
|playkit|357|–|–|79|14|2|2|7|12|14|494|–|2|
|route-fly|14|–|–|4|–|–|–|–|–|–|50|1|8|
|run-map|18|–|–|–|–|–|–|–|–|–|–|–|–|
|walk-player|8|–|–|2|–|–|–|–|–|1|20|–|–|
|q-choice|52|–|–|–|1|1|1|–|–|–|4|–|–|
|q-dot|55|–|–|–|–|–|–|–|–|–|4|–|–|
|q-image|58|–|–|–|–|–|2|–|–|–|5|–|–|
|q-match|54|–|–|–|–|–|2|–|–|–|4|–|–|
|q-order|55|–|–|–|–|–|2|–|–|–|4|–|–|
|q-shell|171|–|–|7|6|6|9|–|–|–|50|–|3|
|q-sorting|55|–|–|–|–|–|–|–|–|–|5|–|–|
|q-spell|56|–|–|–|–|–|–|–|–|–|13|–|3|
|q-story|55|–|–|–|1|1|–|–|–|–|4|–|–|
|q-table|53|–|–|–|–|–|2|–|–|–|4|–|–|
|run-ball|42|–|–|1|–|–|2|–|–|–|51|–|–|
|run-duel|133|–|–|3|–|–|4|–|–|–|49|–|3|
|run-feel|33|–|–|–|–|–|–|–|–|1|43|–|–|
|run-ground|53|–|–|2|–|–|–|–|–|–|15|–|3|
|run-hint|17|–|–|–|–|–|–|–|–|–|2|–|–|
|run-hp|19|–|–|–|–|–|–|–|–|–|39|–|–|
|run-open|33|–|–|4|–|–|–|–|–|–|29|–|–|
|run-pet-mode|120|1|–|14|2|–|19|1|2|–|48|–|9|
|run-pet|34|–|–|5|–|–|–|–|–|–|17|–|–|
|run-points|37|–|–|3|–|–|–|–|–|–|42|–|5|
|run-stage|518|5|–|34|8|6|41|1|2|1|264|–|23|
|run-trio|20|–|–|–|–|–|–|–|–|–|–|–|–|
|scene-pic|13|–|–|–|–|–|–|–|–|–|4|–|–|
|story-air|10|–|–|–|–|–|–|–|–|–|16|–|12|
|story-die|18|–|–|–|–|–|–|–|–|–|5|–|–|
|story-echo|18|–|–|–|–|–|–|–|–|–|–|–|–|
|story-ending|25|–|–|2|–|–|–|–|–|–|2|–|–|
|story-next|16|–|–|–|–|–|–|–|–|–|20|–|–|
|story-side|31|–|–|1|–|–|–|–|–|–|13|–|–|
|story-stop|13|–|–|1|–|–|–|–|–|–|4|–|–|
|story-thought|7|–|–|–|–|–|–|–|–|–|–|–|–|
|story-veil|32|–|–|–|–|–|–|–|–|–|22|–|16|
|story-voice|8|–|–|–|–|–|–|–|–|–|4|–|–|
|subpackagePass/run-passport|125|2|–|3|–|–|5|–|–|–|7|–|–|

## 宠物小游戏本体

|入口|文件|日期|后行|安全|滚动|关弹|音频|输入|键盘|固定|变换|视频|工作线程|
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|ask|2|–|–|–|–|–|–|–|–|–|–|–|–|
|catch|2|–|–|–|–|–|–|–|–|–|–|–|–|
|code|2|–|–|–|–|–|–|–|–|–|–|–|–|
|d20|2|–|–|–|–|–|–|–|–|–|–|–|–|
|dice|2|–|–|–|–|–|–|–|–|–|–|–|–|
|fit|2|–|–|–|–|–|–|–|–|–|–|–|–|
|hide|2|–|–|–|–|–|–|–|–|–|–|–|–|
|hop|2|–|–|–|–|–|–|–|–|–|–|–|–|
|light|2|–|–|–|–|–|–|–|–|–|–|–|–|
|pose|2|–|–|–|–|–|–|–|–|–|–|–|–|
|strike|2|–|–|–|–|–|–|–|–|–|–|–|–|
|toss|2|–|–|–|–|–|–|–|–|–|–|–|–|
|turn|2|–|–|–|–|–|–|–|–|–|–|–|–|
|watch|2|–|–|–|–|–|–|–|–|–|–|–|–|
