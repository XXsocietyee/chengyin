# 12 月 28 日独立复查

从 `328e5be23` 对照到 `b4624b9db`。初次抓取的分支起点为 `ebdf065fb`，共 201 个路径。复查期间同步分支又改了 7 个路径，3 个与前面重叠，最终为 205 个路径（新增 35，修改 170）。后段在独立干净目录核对，没有合并同步分支。同步分支后续已包含 `564fd5c58`，逐字比对该提交两个文件相同。

## 按严重程度列出的发现

|影响|结果|复现和证据|
|---|---|---|
|高|本轮修改 564fd5c58|一台手机补点或接受结果后丢回执，另一台再掷后补点或结算。回读误认旧操作成功。增加四例，网络回读和恢复都检查投次，冲突不重发。|
|高|原有检查仍红|在复查分支和无改动的 ebdf065fb 分别跑 play-package-split-guard。两次 pages/play 均估算 2057.6 KB，内部限制 1950 KB。估算不能代替微信实包。未调上限或登记。|
|中|本轮修改 8294d1e2e|章首滚出屏幕后，地图样式未就绪时掷骰玩家丢失路线入口。新断言原先找不到按钮，修后从渲染出的按钮打开平面路线。原普通模式条件未放宽。|
|中|本轮修改 8294d1e2e|站图退场时旧测试漏了第六站、跨容器切换、遮挡、滚动和离页。恢复行为覆盖，保留正文零活图约束。|
|中|本轮修改 575090483|孤立事件检查会把未实例化模板或同名形参当作调用。反例原先漏报，现能报错。实测局部导入和仓库内的 retryContinue 仍被识别。|
|中|本轮修改 3d20d8722|城市日课卸载后仍有两次界面写入，已答状态还会追加请求。卸载时作废请求归属，测试同一账号重新挂载。|
|中|本轮修改 35213894e|显式高度已在同步分支移除，但窄屏行高仍单独撑高按钮。320px 浏览器中创作页原为 44.97px，对照为 37.53px。去除局部行高后，320、360、374、375、430px 均与共享按钮同高。|
|中|待真机|共享按钮在小于 375px 的模拟窗口可能不足 44px。本轮遵守不单设创作页按钮高度的要求，未修改全站规格或给局部加高度。|
|低|记录，未改|站图移除后仍有无写入方的 mapBusy 初值、run-pet 中的 dice.stay 和 #dc-stay 查询条件，以及 index.wxss 与 play-topbar.wxss 的旧雷达选择器。未发现动态挂载，未顺手清理。|

站卡标题在抓取时已是公开地点优先，隐藏或空白时使用站名。普通和掷骰的章首及到站卡都核对了渲染结果。旧地图专用断言随宿主退场，不恢复读正文时的地图。剩余大地图、完成回放、路线卡分别核对。旧式宠物地图标记由卡片精灵代替，慢网切动作是否闪烁仍不能从单帧断言得出。

没有直接改动颂歌专属文件、商家或圈子页面。普通主题确有共用代码变化，包括站卡、罗盘、话题预览和玩法舞台。商家与圈子间接使用按钮、弹层、分享图标等共用样式。未发现新增说明小字。核对的新增延迟、交互观察和请求回调中，已复现的卸载回写见上表。未改画布内存与信笺画面工作线的文件。

## 旧测试和运行结果

按路径计，改动的既有测试及相关脚本共 53 个，含 47 个小程序测试文件、2 个辅助脚本、3 个 Java 测试和 1 个 Python 契约。逐个比较删改行、断言对象、样本范围、时间参数。未见原测试超时放宽。工作流后端作业从 30 调到 45 分钟为已批准项。保留旧约束的具体方式见逐文件表。

本轮改动的五个测试文件均先见失败。playrun-run-api 增加跨投次回执，publish-story-editor-hit-targets-contract 增加四个底部按钮与共享样式对照，city-daily-wire 增加卸载和重挂，stop-map-life 扩充站号及交互路径，ci-render-consumers 增加不可达模板、同名形参和局部导入。没有为了变绿替换旧期望值或延长等待。

下列批次有交叉，不相加。覆盖本轮改动实现的引用测试及同步差异中的全部小程序 .test.js 文件。

|批次|执行结果|
|---|---|
|回执、断网、重进与多端|269 / 269|
|编辑页样式及引用|1535 / 1536。唯一失败为上表的包体检查|
|站卡相关和初次抓取的 71 个变更测试文件，共 87 个文件|并行 1079 / 1082。连线中断、零体力恢复、Skyline 开题各一例等待超时。三文件原时限串行重跑 22 / 22。另复跑站卡 51 / 51|
|城市日课|28 / 28|
|静态检查引用|156 / 156。孤立处理器、界面有效性和界面完整性三项自证均通过。另对比 14 个使用 import 的生产宿主和组件调用，已识别的真实绑定不变|
|独立补查 b4624b9db|拾取与回执 26 / 26。双指手势 78 / 78，覆盖 13 种情形各 6 种手势|
|其他|CI 成本契约、设计硬编码门禁和自证、临时目录安全与 SQLite 只读预检共 4 个 Python 单测通过。后段复跑成本契约和 2 个预检用例通过|

未派全量。Java 编译和测试只允许在指定测试服务器进行，本环境没有可用的测试服务器连接，未执行。无微信真机、正式库或发布操作。手机需看窄屏按钮触达范围、站卡公开标题与隐藏回退、切后台后第六站路线入口、宠物换图、滚停避让、创作掷骰面板的遮罩与返回、双端断网再掷的决定归属，以及多次进入后的真实内存。

## 逐文件核对

小程序路径省略 `chengyinhub-xcx/`，其余为仓库相对路径。没有单列缺陷的行表示在所列范围内未发现回归，不代表真机验收。

|序号|类型|文件|核对依据或结果|
|---:|---|---|---|
|1|修改|`.github/workflows/ci.yml`|对照工作流和成本契约。仅后端作业时限按批准从 30 分钟改为 45 分钟，未增大测试内的等待窗口。 后续将只读预检加入变动筛选和迁移测试，旧测试仍在。|
|2|新增|`chengyinhub-admin/sql/_precheck_dice_release_20261228.sql`|检查只有查询，内存 SQLite 用只读模式覆盖字段缺失与已具备两种状态。未接数据库。|
|3|修改|`chengyinhub-admin/src/main/java/com/chengyinhub/web/controller/api/ApiAiNpcController.java`|核对表单入口与原聊天服务、开关和限流共用。新增入口测试，无删断言。Java 未运行。|
|4|修改|`chengyinhub-admin/src/main/java/com/chengyinhub/web/controller/api/ApiPlayCheckController.java`|核对补点、接受和恢复参数，旧请求可省略再掷次数，传入时服务端核对当前投次。测试只增。Java 未运行。|
|5|修改|`chengyinhub-admin/src/test/java/com/chengyinhub/business/dicerun/DiceRunRuntimeTest.java`|核对补点、接受和恢复参数，旧请求可省略再掷次数，传入时服务端核对当前投次。测试只增。Java 未运行。|
|6|修改|`chengyinhub-admin/src/test/java/com/chengyinhub/web/controller/api/ApiPlayDiceRunTest.java`|核对补点、接受和恢复参数，旧请求可省略再掷次数，传入时服务端核对当前投次。测试只增。Java 未运行。|
|7|修改|`chengyinhub-admin/src/test/java/com/chengyinhub/web/controller/api/PetNpcChatFlagGateTest.java`|核对表单入口与原聊天服务、开关和限流共用。新增入口测试，无删断言。Java 未运行。|
|8|修改|`chengyinhub-system/src/main/java/com/chengyinhub/business/service/impl/TopicRouteRuntimeServiceImpl.java`|核对补点、接受和恢复参数，旧请求可省略再掷次数，传入时服务端核对当前投次。测试只增。Java 未运行。|
|9|修改|`components/cy/btn/index.wxss`|比对转圈时长、减弱动态与按下态。删掉的是重复规则，末尾仍抑制晃动。|
|10|修改|`components/cy/date-sheet/index.wxss`|对照遮罩透明度起止、退出方向、缓动和时长。下拉减弱动态仍反向淡入，故事面板仍升起。|
|11|修改|`components/cy/dropdown/index.wxss`|对照遮罩透明度起止、退出方向、缓动和时长。下拉减弱动态仍反向淡入，故事面板仍升起。|
|12|修改|`components/cy/empty/index.wxss`|逐个核对共享转圈导入、360 度终点、原周期与循环次数。|
|13|修改|`components/cy/free-map/index.js`|查找剩余调用方、模板与动态选择器。站卡相机、宠物标记、遮罩和守卫已无挂载，保留大图缩放、轨迹及队伍钉。|
|14|修改|`components/cy/free-map/index.wxml`|查找剩余调用方、模板与动态选择器。站卡相机、宠物标记、遮罩和守卫已无挂载，保留大图缩放、轨迹及队伍钉。|
|15|修改|`components/cy/loading-mask/index.wxss`|逐个核对共享转圈导入、360 度终点、原周期与循环次数。|
|16|修改|`components/cy/modal/index.wxss`|对照遮罩透明度起止、退出方向、缓动和时长。下拉减弱动态仍反向淡入，故事面板仍升起。|
|17|修改|`components/cy/post-card/index.wxss`|检查圈子和商家共用的浅色帖子卡。分享图标的 filter 覆盖在文件末尾仍有一份，按钮仍绑定分享。|
|18|修改|`components/cy/qr-voucher/index.wxss`|逐个核对共享转圈导入、360 度终点、原周期与循环次数。|
|19|修改|`components/cy/search/index.wxss`|逐个核对共享转圈导入、360 度终点、原周期与循环次数。|
|20|修改|`components/cy/sheet/index.wxss`|对照遮罩透明度起止、退出方向、缓动和时长。下拉减弱动态仍反向淡入，故事面板仍升起。|
|21|修改|`components/cy/upload/index.wxss`|逐个核对共享转圈导入、360 度终点、原周期与循环次数。|
|22|修改|`pages/play/cast-play.wxss`|将字号和圆角变量回代到原 rpx 数值，检查动态类和大字选择器，未换色。 后续删除的 pb-bag-bounce 无动态挂载，storyBag 仍用 storyBounce 和减弱动态条件。|
|23|修改|`pages/play/dice-card.wxml`|核对章首及到站卡，公开地点作标题、隐藏或空白回退站名，按钮和读屏名仍在。无图时不挂活地图。换宠物动作时的慢加载待真机。|
|24|修改|`pages/play/dice-card.wxss`|核对章首及到站卡，公开地点作标题、隐藏或空白回退站名，按钮和读屏名仍在。无图时不挂活地图。换宠物动作时的慢加载待真机。|
|25|修改|`pages/play/dice-plain.wxml`|核对普通流程的投次与按钮版本，重复点击和另机再掷后不提交旧决定。|
|26|修改|`pages/play/index.js`|检查正文、旧章、座位、顶栏与显式大图条件。旧站图保活和守卫无发布方，仍有失效字段，见遗留项。|
|27|修改|`pages/play/index.wxml`|检查正文、旧章、座位、顶栏与显式大图条件。旧站图保活和守卫无发布方，仍有失效字段，见遗留项。|
|28|修改|`pages/play/nodes-failure.wxss`|将字号和圆角变量回代到原 rpx 数值，检查动态类和大字选择器，未换色。|
|29|修改|`pages/play/play-overlays.wxss`|原 .pov 基础规则仍设置同一个背景变量，保留进出动画及减弱动态。|
|30|修改|`pages/play/utils/audio-session.js`|核对系统打断与页面恢复的两种先后顺序，已有监听内记录打断状态，离页取消续播。|
|31|修改|`pages/play/utils/dice-lead.js`|本轮 8294d1e2e。补回第六站、滚动、遮挡、移位、退出及断开观察。通过顶栏真实绑定打开掷骰平面图，普通模式仍等地图样式。|
|32|修改|`pages/play/utils/dice-pet.js`|检查滚停和换站后的二次测量。重排先取消上次回调，再校验轮次与可见性。|
|33|修改|`pages/play/utils/dice-plain.js`|核对普通流程的投次与按钮版本，重复点击和另机再掷后不提交旧决定。|
|34|修改|`pages/play/utils/dice-run.js`|检查正文、旧章、座位、顶栏与显式大图条件。旧站图保活和守卫无发布方，仍有失效字段，见遗留项。|
|35|修改|`pages/play/utils/flow-walk.js`|核对选择回执在隐藏、离线、队长暂停后的重验，释放时取消重试，旧会话不能代填。|
|36|修改|`pages/play/utils/lead-chapter-hold.js`|用下一章标识核对队长回退，不假定章号递增。|
|37|修改|`pages/play/utils/play-help-panel.js`|比对跳过重复渲染的条件。检查有内容的操作、章节变化、背包任务、续播和归零字段仍更新。|
|38|修改|`pages/play/utils/play-quiz.js`|核对选择回执在隐藏、离线、队长暂停后的重验，释放时取消重试，旧会话不能代填。|
|39|修改|`pages/play/utils/play-topbar.js`|核对没有雷达图时的路线或导航入口和无坐标分支。普通流程与掷骰共用，排除颂歌。|
|40|修改|`pages/play/utils/story-pickup.js`|比对拾取者、当前局宠物与无宠物回退。保留入包确认、去重和姓名读屏。|
|41|修改|`pages/play/utils/story-sky.js`|检查离屏、章门和退页清理计时器，可见时观察器及滚停重启逐字播放。|
|42|修改|`pages/play/utils/theme-player-ops.js`|比对跳过重复渲染的条件。检查有内容的操作、章节变化、背包任务、续播和归零字段仍更新。|
|43|修改|`pages/playkit/components/album-glass/index.js`|初次挂载前不抢写页码，原起始图片与换图回调仍生效。|
|44|修改|`pages/playkit/components/cast-moment/index.wxss`|将字号和圆角变量回代到原 rpx 数值，检查动态类和大字选择器，未换色。|
|45|修改|`pages/playkit/components/play-stage/index.js`|核对安全区与判定分开更新后舞台的进入、重试和退出时序。|
|46|修改|`pages/playkit/components/playkit-album/index.js`|逐个对照判定调用与共享函数，保留指定舞台、缺舞台返回及相同结果去重，不替换判题逻辑。|
|47|修改|`pages/playkit/components/playkit-ballshake/index.js`|逐个对照判定调用与共享函数，保留指定舞台、缺舞台返回及相同结果去重，不替换判题逻辑。|
|48|修改|`pages/playkit/components/playkit-barter/item-art.wxss`|将字号和圆角变量回代到原 rpx 数值，检查动态类和大字选择器，未换色。|
|49|修改|`pages/playkit/components/playkit-bingo/index.js`|逐个对照判定调用与共享函数，保留指定舞台、缺舞台返回及相同结果去重，不替换判题逻辑。|
|50|修改|`pages/playkit/components/playkit-bingo/index.wxss`|将字号和圆角变量回代到原 rpx 数值，检查动态类和大字选择器，未换色。|
|51|修改|`pages/playkit/components/playkit-blindtaste/index.js`|逐个对照判定调用与共享函数，保留指定舞台、缺舞台返回及相同结果去重，不替换判题逻辑。|
|52|修改|`pages/playkit/components/playkit-coinflip/index.js`|逐个对照判定调用与共享函数，保留指定舞台、缺舞台返回及相同结果去重，不替换判题逻辑。|
|53|修改|`pages/playkit/components/playkit-compass/index.js`|逐个对照判定调用与共享函数，保留指定舞台、缺舞台返回及相同结果去重，不替换判题逻辑。|
|54|修改|`pages/playkit/components/playkit-countdown/index.js`|逐个对照判定调用与共享函数，保留指定舞台、缺舞台返回及相同结果去重，不替换判题逻辑。|
|55|修改|`pages/playkit/components/playkit-dailysign/index.js`|逐个对照判定调用与共享函数，保留指定舞台、缺舞台返回及相同结果去重，不替换判题逻辑。|
|56|修改|`pages/playkit/components/playkit-diceroll/index.js`|逐个对照判定调用与共享函数，保留指定舞台、缺舞台返回及相同结果去重，不替换判题逻辑。|
|57|修改|`pages/playkit/components/playkit-diceroll/index.wxss`|将字号和圆角变量回代到原 rpx 数值，检查动态类和大字选择器，未换色。|
|58|修改|`pages/playkit/components/playkit-hangman/index.js`|核对输入、禁用、读屏、确认绑定与同题判错后的释放。父层通过子组件方法通知，仍由提交事件判定。|
|59|修改|`pages/playkit/components/playkit-hangman/index.wxml`|核对输入、禁用、读屏、确认绑定与同题判错后的释放。父层通过子组件方法通知，仍由提交事件判定。|
|60|修改|`pages/playkit/components/playkit-hidden/index.wxss`|追踪动态布局类与题面、提示、底部输入栏，浏览器测遮挡与留白。|
|61|修改|`pages/playkit/components/playkit-journey-check/index.js`|逐个对照判定调用与共享函数，保留指定舞台、缺舞台返回及相同结果去重，不替换判题逻辑。|
|62|修改|`pages/playkit/components/playkit-note/index.js`|逐个对照判定调用与共享函数，保留指定舞台、缺舞台返回及相同结果去重，不替换判题逻辑。|
|63|修改|`pages/playkit/components/playkit-objectcard/index.js`|逐个对照判定调用与共享函数，保留指定舞台、缺舞台返回及相同结果去重，不替换判题逻辑。|
|64|修改|`pages/playkit/components/playkit-predict/index.js`|逐个对照判定调用与共享函数，保留指定舞台、缺舞台返回及相同结果去重，不替换判题逻辑。|
|65|修改|`pages/playkit/components/playkit-profile/index.js`|核对提交锁、就绪状态、原 8 秒恢复计时和卸载取消。移除的 sending 不再供界面消费。|
|66|修改|`pages/playkit/components/playkit-qa/index.wxml`|核对输入、禁用、读屏、确认绑定与同题判错后的释放。父层通过子组件方法通知，仍由提交事件判定。|
|67|修改|`pages/playkit/components/playkit-qa/index.wxss`|追踪动态布局类与题面、提示、底部输入栏，浏览器测遮挡与留白。|
|68|修改|`pages/playkit/components/playkit-quiethold/index.js`|逐个对照判定调用与共享函数，保留指定舞台、缺舞台返回及相同结果去重，不替换判题逻辑。|
|69|修改|`pages/playkit/components/playkit-random/index.js`|逐个对照判定调用与共享函数，保留指定舞台、缺舞台返回及相同结果去重，不替换判题逻辑。|
|70|修改|`pages/playkit/components/playkit-random/index.wxss`|将字号和圆角变量回代到原 rpx 数值，检查动态类和大字选择器，未换色。|
|71|修改|`pages/playkit/components/playkit-reaction/index.js`|逐个对照判定调用与共享函数，保留指定舞台、缺舞台返回及相同结果去重，不替换判题逻辑。|
|72|修改|`pages/playkit/components/playkit-scan/index.js`|逐个对照判定调用与共享函数，保留指定舞台、缺舞台返回及相同结果去重，不替换判题逻辑。|
|73|修改|`pages/playkit/components/playkit-shout/index.js`|逐个对照判定调用与共享函数，保留指定舞台、缺舞台返回及相同结果去重，不替换判题逻辑。|
|74|修改|`pages/playkit/components/playkit-steps/index.js`|逐个对照判定调用与共享函数，保留指定舞台、缺舞台返回及相同结果去重，不替换判题逻辑。|
|75|修改|`pages/playkit/components/playkit-stopwatch/index.js`|逐个对照判定调用与共享函数，保留指定舞台、缺舞台返回及相同结果去重，不替换判题逻辑。|
|76|修改|`pages/playkit/components/playkit-stopwatch/index.wxss`|将字号和圆角变量回代到原 rpx 数值，检查动态类和大字选择器，未换色。|
|77|修改|`pages/playkit/components/playkit-typein/index.js`|逐个对照判定调用与共享函数，保留指定舞台、缺舞台返回及相同结果去重，不替换判题逻辑。|
|78|修改|`pages/playkit/components/playkit-walk/index.js`|逐个对照判定调用与共享函数，保留指定舞台、缺舞台返回及相同结果去重，不替换判题逻辑。|
|79|修改|`pages/playkit/components/playkit-walk/meter.wxss`|将字号和圆角变量回代到原 rpx 数值，检查动态类和大字选择器，未换色。|
|80|修改|`pages/playkit/components/playkit/craft.wxss`|将字号和圆角变量回代到原 rpx 数值，检查动态类和大字选择器，未换色。|
|81|修改|`pages/playkit/components/playkit/index.js`|核对输入、禁用、读屏、确认绑定与同题判错后的释放。父层通过子组件方法通知，仍由提交事件判定。|
|82|修改|`pages/playkit/components/story-sheet/index.wxss`|对照遮罩透明度起止、退出方向、缓动和时长。下拉减弱动态仍反向淡入，故事面板仍升起。|
|83|修改|`pages/playkit/utils/fly-land.js`|分别查图像、异步回调、深度缓冲、光照、预编译、定位、字体和卸载释放路径。仅审查，模拟账本不能代替设备显存。|
|84|新增|`pages/playkit/utils/stage-verdict.js`|逐个对照判定调用与共享函数，保留指定舞台、缺舞台返回及相同结果去重，不替换判题逻辑。|
|85|修改|`pages/playrun/components/q-image/engine/pics.js`|分别查图像、异步回调、深度缓冲、光照、预编译、定位、字体和卸载释放路径。仅审查，模拟账本不能代替设备显存。|
|86|修改|`pages/playrun/components/q-image/engine/run.js`|分别查图像、异步回调、深度缓冲、光照、预编译、定位、字体和卸载释放路径。仅审查，模拟账本不能代替设备显存。|
|87|修改|`pages/playrun/components/q-kit/stage.js`|分别查图像、异步回调、深度缓冲、光照、预编译、定位、字体和卸载释放路径。仅审查，模拟账本不能代替设备显存。|
|88|修改|`pages/playrun/components/run-ground/scene.js`|分别查图像、异步回调、深度缓冲、光照、预编译、定位、字体和卸载释放路径。仅审查，模拟账本不能代替设备显存。|
|89|修改|`pages/playrun/components/run-pet-mode/chat.js`|核对聊天高度、触摸取消、切后台停声停震和换宠物。隐藏走 flow 再走 lift0，释放长按。|
|90|修改|`pages/playrun/components/run-pet-mode/index.js`|核对聊天高度、触摸取消、切后台停声停震和换宠物。隐藏走 flow 再走 lift0，释放长按。|
|91|修改|`pages/playrun/components/run-pet/index.js`|核对站名、按钮及底部区域的测量、滚动和换站。旧隐藏地图选择器无生产写入，见遗留项。|
|92|修改|`pages/playrun/components/run-stage/engine/dim.js`|分别查图像、异步回调、深度缓冲、光照、预编译、定位、字体和卸载释放路径。仅审查，模拟账本不能代替设备显存。|
|93|修改|`pages/playrun/components/run-stage/engine/ready.js`|分别查图像、异步回调、深度缓冲、光照、预编译、定位、字体和卸载释放路径。仅审查，模拟账本不能代替设备显存。|
|94|修改|`pages/playrun/components/run-stage/index.js`|分别查图像、异步回调、深度缓冲、光照、预编译、定位、字体和卸载释放路径。仅审查，模拟账本不能代替设备显存。|
|95|修改|`pages/playrun/components/story-stop/index.js`|检查移除旧地图后站卡高度、折叠态和展开条件，不保留空白地图高度。|
|96|修改|`pages/playrun/components/story-stop/index.wxml`|检查移除旧地图后站卡高度、折叠态和展开条件，不保留空白地图高度。|
|97|修改|`pages/playrun/core/contract.js`|逐项对照客户端动作、文档和模拟服务的投次参数及冲突处理。|
|98|修改|`pages/playrun/core/fonts.js`|分别查图像、异步回调、深度缓冲、光照、预编译、定位、字体和卸载释放路径。仅审查，模拟账本不能代替设备显存。|
|99|修改|`pages/playrun/core/run-api.js`|本轮 564fd5c58。双端交叉再掷，网络回读与离线恢复均核对原投次。|
|100|修改|`pages/playrun/core/sound.js`|核对临时停声与开关分离，页面隐藏不改声音偏好。|
|101|修改|`pages/playrun/story/quiz.js`|检查 Skyline 原地开题跳过无用滚动查询，仍单独量入场文字。|
|102|修改|`pages/playrun/story/reading.js`|检查离屏、章门和退页清理计时器，可见时观察器及滚停重启逐字播放。|
|103|修改|`pages/publish/fabu/index.js`|检查删站撤销编号、模板回读顺序和成员范围。触达类排除颂歌，齿轮及底部预览、完成仍在。|
|104|修改|`pages/publish/fabu/index.wxml`|检查删站撤销编号、模板回读顺序和成员范围。触达类排除颂歌，齿轮及底部预览、完成仍在。|
|105|修改|`pages/publish/fabu/index.wxss`|本轮 35213894e。去窄屏局部行高，实测五种宽度与共享按钮同高。小屏触达风险见遗留项。|
|106|修改|`pages/publish/fabu/theme-corridor.js`|换站按一对坐标更新，缺失时只留站号。颂歌保留原分支。|
|107|修改|`pages/publish/fabu/topic-detail-sheet.wxml`|追踪掷骰入口、同级表单、试玩插槽、返回和输入提交。表单移出压暗层，真机层叠仍待看。|
|108|修改|`pages/publish/temp/index.js`|核对从模板和编辑器进入预览时共用的步骤初始化和题面。|
|109|修改|`pages/publishkit/components/run-rules/form.js`|核对门槛较高时仍计入掷出 20 的成功概率。|
|110|修改|`pages/publishkit/components/run-rules/index.js`|追踪掷骰入口、同级表单、试玩插槽、返回和输入提交。表单移出压暗层，真机层叠仍待看。|
|111|修改|`pages/publishkit/components/run-rules/index.wxml`|追踪掷骰入口、同级表单、试玩插槽、返回和输入提交。表单移出压暗层，真机层叠仍待看。|
|112|修改|`pages/publishkit/components/run-rules/index.wxss`|追踪掷骰入口、同级表单、试玩插槽、返回和输入提交。表单移出压暗层，真机层叠仍待看。|
|113|修改|`pages/searchmap/index.wxss`|逐个核对共享转圈导入、360 度终点、原周期与循环次数。|
|114|修改|`scripts/js-orphan-handler-lint.js`|沿调用追到模板和子组件绑定。检查新增识别不会把同名方法当作调用，见 575090483。|
|115|新增|`scripts/lib/component-bindings.js`|本轮 575090483。未使用的本地模板和遮住导入的形参不得消除警报，真实局部导入和嵌套模板仍被识别。|
|116|修改|`scripts/lib/xcx-scan.js`|核对 include 去重和跨宿主字段检查，同一片段由各宿主分别检查。|
|117|修改|`scripts/setdata-dead-field-lint.js`|核对 include 去重和跨宿主字段检查，同一片段由各宿主分别检查。|
|118|修改|`scripts/ui-validity-gates.js`|沿调用追到模板和子组件绑定。检查新增识别不会把同名方法当作调用，见 575090483。|
|119|新增|`style/fade-out.wxss`|对照遮罩透明度起止、退出方向、缓动和时长。下拉减弱动态仍反向淡入，故事面板仍升起。|
|120|新增|`style/spin.wxss`|逐个核对共享转圈导入、360 度终点、原周期与循环次数。|
|121|修改|`subpackagePass/play/utils/theme-backpack-ops.js`|比对跳过重复渲染的条件。检查有内容的操作、章节变化、背包任务、续播和归零字段仍更新。|
|122|修改|`subpackageTools/components/city-daily/index.js`|本轮 3d20d8722。销毁后旧回执既不写界面也不拉格子，同账号重挂可刷新。|
|123|修改|`subpackageTools/lib/fmt.js`|对照请求封装与错误传递，旧服务 404、失败、重复点击及用户切换有用例。|
|124|修改|`tests/lint/ui-integrity.js`|沿调用追到模板和子组件绑定。检查新增识别不会把同名方法当作调用，见 575090483。|
|125|新增|`tests/playrun/bag/smooth.test.js`|检查重复回执、背包可见内容与更新次数，保留新任务及新奖励展示。|
|126|修改|`tests/playrun/guard/hands.test.js`|比对页面加载改用内存 HTML，增加组件就绪断言。题型、六种手势、全部完成数和零错误要求不变。|
|127|新增|`tests/playrun/hidden-layout/frame.test.js`|浏览器按布局测量题面和确认区、提示与固定输入栏，未跳过遮挡用例。|
|128|修改|`tests/playrun/lead/card-boundaries.test.js`|对照标题、隐私、步行点列和四外观无图状态。去掉的站卡钉、遮罩、相机依赖旧活地图，仍测大图的线和样式。|
|129|修改|`tests/playrun/lead/map-cards.test.js`|对照标题、隐私、步行点列和四外观无图状态。去掉的站卡钉、遮罩、相机依赖旧活地图，仍测大图的线和样式。|
|130|新增|`tests/playrun/lead/pet-layout-1228.test.js`|浏览器按站卡布局测量四套外观与宠物避让。Skyline 真机滚停仍待核。|
|131|修改|`tests/playrun/lead/stop-map-life.test.js`|本轮 8294d1e2e。补回第六站、滚动、遮挡、移位、退出及断开观察。通过顶栏真实绑定打开掷骰平面图，普通模式仍等地图样式。|
|132|新增|`tests/playrun/mem/GL-visit.md`|对照文档、画布分配账本、释放和多次进出检查。未以模拟计数推断设备实占。|
|133|新增|`tests/playrun/mem/gl-visit.test.js`|对照文档、画布分配账本、释放和多次进出检查。未以模拟计数推断设备实占。|
|134|新增|`tests/playrun/pet/sound-events-1228.test.js`|核对触摸和声音、切后台、换角色、五种宠物和不同场景的定位。|
|135|新增|`tests/playrun/pet/switch-closeup-1228.test.js`|核对触摸和声音、切后台、换角色、五种宠物和不同场景的定位。|
|136|修改|`tests/playrun/q-quick/layers.test.js`|提交后增加已发送断言。间隔改用真实定时，轮询仍为 400 次、每次 16 毫秒，原显式等待上限未加长。|
|137|新增|`tests/playrun/q-quick/live-send.test.js`|提交后增加已发送断言。间隔改用真实定时，轮询仍为 400 次、每次 16 毫秒，原显式等待上限未加长。|
|138|修改|`tests/playrun/q-quick/live.js`|提交后增加已发送断言。间隔改用真实定时，轮询仍为 400 次、每次 16 毫秒，原显式等待上限未加长。|
|139|新增|`tests/playrun/qa-layout/dock.test.js`|浏览器按布局测量题面和确认区、提示与固定输入栏，未跳过遮挡用例。|
|140|新增|`tests/playrun/robust-1228/back.test.js`|分别核返回、多端、提示、生命周期、账号、普通流程和队长切换用例的触发步骤与可见结果。|
|141|新增|`tests/playrun/robust-1228/concurrent.test.js`|分别核返回、多端、提示、生命周期、账号、普通流程和队长切换用例的触发步骤与可见结果。|
|142|新增|`tests/playrun/robust-1228/hint.test.js`|分别核返回、多端、提示、生命周期、账号、普通流程和队长切换用例的触发步骤与可见结果。|
|143|新增|`tests/playrun/robust-1228/lifecycle.test.js`|分别核返回、多端、提示、生命周期、账号、普通流程和队长切换用例的触发步骤与可见结果。|
|144|新增|`tests/playrun/robust-1228/members.test.js`|分别核返回、多端、提示、生命周期、账号、普通流程和队长切换用例的触发步骤与可见结果。|
|145|新增|`tests/playrun/robust-1228/plain.test.js`|分别核返回、多端、提示、生命周期、账号、普通流程和队长切换用例的触发步骤与可见结果。|
|146|新增|`tests/playrun/robust-1228/question.test.js`|中断重进、体力归零和原地开题。并行各有一例等候超时，原文件原时限串行复跑通过。|
|147|新增|`tests/playrun/robust-1228/restart.test.js`|中断重进、体力归零和原地开题。并行各有一例等候超时，原文件原时限串行复跑通过。|
|148|新增|`tests/playrun/robust-1228/team.test.js`|分别核返回、多端、提示、生命周期、账号、普通流程和队长切换用例的触发步骤与可见结果。|
|149|修改|`tests/playrun/story-entry/seat.test.js`|原站图固定高度随活地图退场，检查自动高度、折叠和续玩条件保留。|
|150|新增|`tests/playrun/story-entry/smooth.test.js`|中断重进、体力归零和原地开题。并行各有一例等候超时，原文件原时限串行复跑通过。|
|151|修改|`tests/playrun/story-paper/resume-ending.test.js`|原站图固定高度随活地图退场，检查自动高度、折叠和续玩条件保留。|
|152|新增|`tests/playrun/story-paper/smooth.test.js`|检查逐字与章门时钟、暂停及恢复，不用额外延长窗口。|
|153|新增|`tests/playrun/walk-1228/README.md`|对照复现步骤与作者、玩家用例。覆盖草稿、同局跨端、重复扣点，未发布真实内容。|
|154|新增|`tests/playrun/walk-1228/creator.test.js`|对照复现步骤与作者、玩家用例。覆盖草稿、同局跨端、重复扣点，未发布真实内容。|
|155|新增|`tests/playrun/walk-1228/player.test.js`|对照复现步骤与作者、玩家用例。覆盖草稿、同局跨端、重复扣点，未发布真实内容。|
|156|修改|`tests/unit/album-glass.test.js`|新增开图观察顺序检查，新增等待只服务新用例，旧超时未改。|
|157|修改|`tests/unit/ballshake-recovery.test.js`|检查加载器调用真实舞台判定函数，原动作、恢复、触感、终态及退出断言仍执行。|
|158|新增|`tests/unit/ci-render-consumers-1228.test.js`|本轮 575090483。未使用的本地模板和遮住导入的形参不得消除警报，真实局部导入和嵌套模板仍被识别。|
|159|新增|`tests/unit/city-daily-wire.test.js`|本轮 3d20d8722。销毁后旧回执既不写界面也不拉格子，同账号重挂可刷新。|
|160|修改|`tests/unit/compass-sensor-recovery.test.js`|检查加载器调用真实舞台判定函数，原动作、恢复、触感、终态及退出断言仍执行。|
|161|修改|`tests/unit/creator-roundtrip-line7-1228.test.js`|核对模板选回、编辑、失败恢复和旧回执，改为从界面绑定触发的路径仍对结果断言。|
|162|修改|`tests/unit/cy-dropdown-contract.test.js`|核对共享关键帧实际导入、起止值、时长、动效开关和负控，旧局部名称不再适用。|
|163|修改|`tests/unit/dice-run-rules-form.test.js`|核对掷骰表单、试玩绑定与高门槛时自然 20 的概率，新增检查未删除旧约束。|
|164|修改|`tests/unit/ds-ada-foundation-contract.test.js`|核对共享关键帧实际导入、起止值、时长、动效开关和负控，旧局部名称不再适用。|
|165|修改|`tests/unit/f-play-20261111.test.js`|检查加载器调用真实舞台判定函数，原动作、恢复、触感、终态及退出断言仍执行。|
|166|修改|`tests/unit/free-map-stopcard-scale-1228.test.js`|旧站卡锁比例已无消费者。保留大图取景、原生比例变化和不抢相机的验证。|
|167|修改|`tests/unit/kitsB-compass-scan-coin-1208.test.js`|检查加载器调用真实舞台判定函数，原动作、恢复、触感、终态及退出断言仍执行。|
|168|修改|`tests/unit/lead-pet-map-1228.test.js`|从原生地图标记切换到卡片实际精灵、物品与点击接收。旧图等待新图就绪的感受尚需慢网验证。|
|169|修改|`tests/unit/map-mount-timeline-1228.test.js`|对照各模板、旧章、换站和完成态，要求正文零活图，显式打开及完成页仍保留地图。|
|170|修改|`tests/unit/motion-1118-contract.test.js`|核对共享关键帧实际导入、起止值、时长、动效开关和负控，旧局部名称不再适用。|
|171|修改|`tests/unit/my-route-line.test.js`|移除雷达小活图后核对剩下的故事大图精确绑定轨迹和队伍位置，未只改数量。|
|172|修改|`tests/unit/one-map-1228.test.js`|对照各模板、旧章、换站和完成态，要求正文零活图，显式打开及完成页仍保留地图。|
|173|修改|`tests/unit/overlay-motion-20261023-contract.test.js`|核对共享关键帧实际导入、起止值、时长、动效开关和负控，旧局部名称不再适用。|
|174|修改|`tests/unit/play-chapter-story-blocks-contract.test.js`|对照旧雷达约束和新图片、方位、导航入口；正文不再挂原生雷达。|
|175|修改|`tests/unit/play-shake-device-lifecycle.test.js`|检查加载器调用真实舞台判定函数，原动作、恢复、触感、终态及退出断言仍执行。|
|176|修改|`tests/unit/play-topbar.test.js`|对照旧雷达约束和新图片、方位、导航入口；正文不再挂原生雷达。|
|177|修改|`tests/unit/playkit-haptic-coverage-contract.test.js`|检查加载器调用真实舞台判定函数，原动作、恢复、触感、终态及退出断言仍执行。|
|178|修改|`tests/unit/playkit-profile-sequence.test.js`|检查加载器调用真实舞台判定函数，原动作、恢复、触感、终态及退出断言仍执行。|
|179|修改|`tests/unit/playkit-typein-terminal.test.js`|检查加载器调用真实舞台判定函数，原动作、恢复、触感、终态及退出断言仍执行。|
|180|新增|`tests/unit/playrun-memory-1228.test.js`|对照文档、画布分配账本、释放和多次进出检查。未以模拟计数推断设备实占。|
|181|修改|`tests/unit/playrun-run-api.test.js`|补点与接受各测网络回读和离线恢复。同步分支后续纳入同一提交，源码与测试逐字一致。|
|182|修改|`tests/unit/proto-games-c-1209-1.test.js`|检查加载器调用真实舞台判定函数，原动作、恢复、触感、终态及退出断言仍执行。|
|183|修改|`tests/unit/proto-pop-1208.test.js`|核对共享关键帧实际导入、起止值、时长、动效开关和负控，旧局部名称不再适用。|
|184|修改|`tests/unit/publish-story-editor-hit-targets-contract.test.js`|本轮 35213894e。去窄屏局部行高，实测五种宽度与共享按钮同高。小屏触达风险见遗留项。|
|185|修改|`tests/unit/quiet-sensor-recovery.test.js`|检查加载器调用真实舞台判定函数，原动作、恢复、触感、终态及退出断言仍执行。|
|186|修改|`tests/unit/qx-a1-play-walkthrough.test.js`|对照旧雷达约束和新图片、方位、导航入口；正文不再挂原生雷达。|
|187|修改|`tests/unit/r5-player-runtime.test.js`|检查加载器调用真实舞台判定函数，原动作、恢复、触感、终态及退出断言仍执行。|
|188|修改|`tests/unit/reaction-recovery.test.js`|检查加载器调用真实舞台判定函数，原动作、恢复、触感、终态及退出断言仍执行。|
|189|修改|`tests/unit/round9-m4-map-look.test.js`|逐一按宿主核对故事大图、完成回放与路线图的样式和主题配色，删除的是阅读时的小地图。|
|190|新增|`tests/unit/shared-keyframes-1228.test.js`|核对共享关键帧实际导入、起止值、时长、动效开关和负控，旧局部名称不再适用。|
|191|修改|`tests/unit/sheet-modal-exit-motion-contract.test.js`|核对共享关键帧实际导入、起止值、时长、动效开关和负控，旧局部名称不再适用。|
|192|修改|`tests/unit/shout-sensor-recovery.test.js`|检查加载器调用真实舞台判定函数，原动作、恢复、触感、终态及退出断言仍执行。|
|193|新增|`tests/unit/smooth-styles-1228.test.js`|检查动效样式重复项与保留的选择器。|
|194|修改|`tests/unit/stop-map-scale-1228.test.js`|旧站卡锁比例已无消费者。保留大图取景、原生比例变化和不抢相机的验证。|
|195|修改|`tests/unit/stopdone-map-1228.test.js`|对照各模板、旧章、换站和完成态，要求正文零活图，显式打开及完成页仍保留地图。|
|196|修改|`tests/unit/story-handoff-1227.test.js`|普通和掷骰均检查当前站不挂活图、位置入口仍可用，选择接手后释放占位。|
|197|新增|`tests/unit/story-pickup-smooth2.test.js`|检查五宠和本人拾取、绑定关闭及背包动画仍使用 storyBounce。|
|198|修改|`tests/unit/story-preview-lifecycle.test.js`|检查加载器调用真实舞台判定函数，原动作、恢复、触感、终态及退出断言仍执行。|
|199|修改|`tests/unit/stranger-playtest-map-polish.test.js`|对照旧雷达约束和新图片、方位、导航入口；正文不再挂原生雷达。|
|200|修改|`tests/unit/team-trail.test.js`|移除雷达小活图后核对剩下的故事大图精确绑定轨迹和队伍位置，未只改数量。|
|201|修改|`tests/unit/theme-map-palette-1122.test.js`|逐一按宿主核对故事大图、完成回放与路线图的样式和主题配色，删除的是阅读时的小地图。|
|202|修改|`ci/test_ci_cost_contract.py`|对照工作流和成本契约。仅后端作业时限按批准从 30 分钟改为 45 分钟，未增大测试内的等待窗口。|
|203|新增|`ci/test_dice_release_precheck.py`|检查只有查询，内存 SQLite 用只读模式覆盖字段缺失与已具备两种状态。未接数据库。|
|204|修改|`contract/dice-run/README.md`|逐项对照客户端动作、文档和模拟服务的投次参数及冲突处理。|
|205|修改|`contract/dice-run/mock-server.js`|逐项对照客户端动作、文档和模拟服务的投次参数及冲突处理。|
