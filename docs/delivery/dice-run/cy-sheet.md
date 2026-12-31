# cy-sheet 交互约定

`chengyinhub-xcx/components/cy/sheet/index.js`

——— 拖拽(qx-u1,2026-11-10 业主定参数) ———
跟手在视图层跑:抓手和头部挂 utils/wxs/gesture.wxs 的 sheet* 处理器,位移只写面板行内 transform,
不经 setData。阈值 / 阻尼 / 吸附的数学见 utils/gesture-physics.js(WXS 内有镜像,parity 单测比对):
  跟随 —— 1:1 跟手;越过最高档往上拽只走 25% 并弹回(减动效下顶住不动)
  阈值 —— 松手「速度 > 0.5 px/ms」或「位移 > 面板高 30%」任一满足即关
  吸附 —— 没过阈值落回最近的档(standard 档 ease-out;减动效直接到位)
不许随手关(maskClosable=false)或有脏输入时,过了阈值也只弹回 —— 和点遮罩同一条闸,脏输入照样上报 requestclose。
正文 scroll-view 不起拖,内容照常滚动。

——— 弹簧(sheet-spring,业主 12-05 原型 §6) ———
挂载带 sh--spring-in(面板屏外、遮罩透明),量完档位发 _springCmd 'o…',gesture.wxs sheetSpring(k260/c26/m1)逐帧拉上来,
途中可接住;停稳回调 _onSpringSettled 摘类、发 's…' 撤行内值。减动效只淡入 150ms;morph(anchor-selector)不走弹簧。
Skyline:不挂进场类、page 直接落位(WXS 的 rAF 不回调,等不到停稳)。
松手:每次真拖拽结束(吸附 / 甩关 / 被拦)震一下轻触觉,拖拽途中不震。

G-2(2026-10-27):物理返回 / 侧滑先落在弹层上。full 有上一步就退一步;有脏输入只发 requestclose 交给宿主;
其余与用户能点到的出口一致 —— 遮罩可关或有 ✕ 才关,两者都没有的弹层只吞掉返回键,不替宿主关。

——— 2026-07-31 新增:全屏变体(弹窗规范类型 B) ———
variant='full' 用于"依附发起页的连续多步任务"(商家入驻、发起官方活动等)。
bottom 是默认值,既有 20 处调用不传 variant,行为完全不变。

dirty:有未保存输入。为 true 时遮罩不再直接关闭,只发 requestclose,
由父页面决定"保存草稿/放弃"。组件自己不清业务状态(状态所有权留在发起页)。

fixed:打开后内容会变(搜索 / 加载 / 分页签 / 多步)时固定在某档高度,不随内容跳。
'' = 贴内容高(默认,上限 full 80%);'peek' | 'half' | 'full' = 30% / 60% / 80%。
大编辑器与筛选弹窗一律 fixed="full"(2026-10-23 业主定)。

——— 悬浮卡 · 分页 · 长成整页(业主 2026-12-05 第二条:「带切换的弹窗都长这样」) ———
float:悬浮卡外观(三边等距离屏、上圆角小、下圆角跟屏幕圆角)。不传 = 自动:里面有 cy-tabs / cy-pane / 分页就开;
       传 true / false 强制。只对 bottom 变体生效。
pages / page:分页弹层。pages>1 时正文后面渲染命名 slot page0 … page5,横向切换、跟手、高度按进度插值
       (utils/wxs/fit.wxs pg*)。page 是当前页,宿主用页签 / 按钮改它;滑动换页后发 pagechange { index }。
grow / expanded:往上拉卡片会长成整页(插边距收到 0、下圆角变屏幕圆角、遮罩再压暗),往下拉还原;
       expanded 让按钮也能做同一件事;落定后发 growchange { expanded }。

full 变体的面板顶:按胶囊实测几何下发(见 attached),拿不到时 wxss 退回安全区 token。
⚠️ CU-M-163 改法:这里原来是 navTop + navRight —— 拿「把 ✕ 往左推约 100px」躲胶囊,
  结果右上角关闭停在面板中部偏右,和 bottom 档贴弹层右缘的 ✕ 长得不一样。
  顶边让开之后不再需要让位:用户统一规则是应用弹层不占微信导航区。

拖拽:_dragOut 面板已被甩出屏外(退场不再从 0 播 sh-down)· _gestureCmd 变一次 = 让视图层撤掉行内位移
窗口高由 WXS 起拖时量遮罩(data-whsel),不走 setData

档位(peek | half | full):决定升起 / 落下用哪一档时长。full 变体与 fixed 档直接知道;
贴内容高的弹窗挂载时先 _measuring(面板与遮罩不动、不可见),量完高度再起跑 —— 只多一帧。

——— 拖拽松手(WXS sheetEnd 回调) ———
dismiss:面板已在视图层往下落,这里走和 ✕ 同一条关闭出口;宿主没接(show 仍为 true)就拉回来。
blocked:过了阈值但不许关 —— 面板已在视图层弹回;脏输入照样上报 requestclose 让父页面决定。

视图层换页落定(滑动 / 页签 / 按钮都走这里):占位页换成新页,page 跟着对齐(宿主不接 pagechange 也不卡),
每次完成的切换震一下轻触觉(减动效不震;拖动途中从不震)。
