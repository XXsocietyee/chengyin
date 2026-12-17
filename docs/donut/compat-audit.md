# 城印 iOS App(多端应用 / Donut)兼容审计

2026-12-11 · lane `donut-compat` · 分支 `feature/donut-ios`

目标是把 `chengyinhub-xcx/` 这个小程序原样构建成 iOS App(微信「多端应用」框架,SDK 运行时)。本文列出小程序用到的每个 `wx.*` 接口、组件和 `open-type`,标出它们在 iOS 多端 App 里的状态,并给出替代方案。

## 0. 来源与可信度

**这次 agent 沙箱连不上官方文档站。** `dev.weixin.qq.com` 和 `developers.weixin.qq.com` 都被网络策略拦了(403 / DNS)。下面每条结论读的是 GitHub 上官方多端文档的逐页 Markdown 镜像 [`Marco9442/wx-miniprogram-doc`](https://github.com/Marco9442/wx-miniprogram-doc)。每条注明镜像路径(`开发/平台能力/多端能力/…`),现行官方站点在 `https://dev.weixin.qq.com/docs/framework/` 下有同名页面。镜像页面和官方站点在章节结构、表格内容上一致,但**合入前请 lead 抽查 D1、D3、D6、D7、D15 这几页是否还是现行版本**。

| 编号 | 页面(官方标题) | 镜像路径(`开发/平台能力/多端能力/` 下) |
| --- | --- | --- |
| D1 | API 总览 | `API.md` |
| D2 | 需适配的 API 汇总 | `API/需适配的 API 汇总.md` |
| D3 | 微信登录说明(官方:`dev.weixin.qq.com/docs/framework/dev/jsapi/WeChatLogin.html`) | `API/需适配的 API 汇总/微信登录说明.md` |
| D4 | 需适配的组件汇总 | `组件/需适配的组件汇总.md` |
| D5 | 组件总览 | `组件.md` |
| D6 | 扩展 SDK | `开发指南/SDK/扩展 SDK.md` |
| D7 | project.miniapp.json 配置文件 | `开发指南/project.miniapp.json.md` |
| D8 | wx.getSystemInfo(多端差异) | `API/需适配的 API 汇总/wx.getSystemInfo.md` |
| D9 | wx.getAppBaseInfo(多端差异) | `API/需适配的 API 汇总/wx.getAppBaseInfo.md` |
| D10 | 条件编译 | `开发指南/条件编译.md` |
| D11 | 快速接入小程序登录服务 | `新手指引/快速接入小程序登录服务.md` |
| D12 | 小程序登录适配方案说明 | `开放能力/身份管理服务/小程序登录适配方案说明.md` |
| D13 | wx.getMiniProgramCode | `API/身份管理API/getMiniProgramCode.md` |
| D14 | wx.appleLogin | `API/身份管理API/苹果登录.md` |
| D15 | wx.miniapp.requestPayment | `API/多端框架新增API/微信支付.md` |
| D16 | wx.miniapp.IAP | `API/多端框架新增API/苹果支付.md` |
| D17 | wx.miniapp.requestSubscribeMessage | `API/多端框架新增API/一次性订阅消息.md` |
| D18 | wx.miniapp.openCustomerServiceChat | `API/多端框架新增API/拉起微信客服.md` |
| D19 | wx.miniapp.shareImageMessage | `API/多端框架新增API/分享图片到微信.md` |
| D20 | 位置服务使用指南 | `操作指南/拓展能力/位置服务使用指南.md` |
| D21 | iOS 隐私信息访问许可描述 | `操作指南/iOS 配置专区/iOS 隐私信息访问许可描述.md` |
| D22 | 多语言适配 | `操作指南/开发者工具操作相关/多语言适配.md` |
| D23 | 多端应用 Bundle ID 配置 | `操作指南/iOS 配置专区/配置 iOS Bundle ID.md` |
| D24 | 打包生成 IPA | `操作指南/多端应用打包/打包生成 IPA.md` |
| D25 | IPA 上架 App Store | `操作指南/多端应用打包/IPA 上架 App Store.md` |
| D26 | 上架应用市场常见问题 | `排错指南/上架应用市场常见问题.md` |
| D27 | 快速构建多端应用(正式构建第一个 App) | `新手指引/正式构建第一个 App.md` |
| D28 | OpenSdk 能力初始化 | `开放能力.md` |
| D29 | wx.miniapp.chooseFile / shareFile / hasWechatInstall / closeApp / launchMiniProgram | `API/多端框架新增API/选择文件.md` 等同目录页 |
| D30 | wx.login mock | `操作指南/小程序登录服务/wx.login mock.md` |

D1 的基线写的是:最新多端 SDK(iOS ≥ 1.5.3)对齐小程序基础库 3.6.5。本项目 `libVersion` 是 3.7.3,**3.6.5 之后新增的基础库能力在 App 里不保证可用。**

## 1. 方法

- 清点脚本 `chengyinhub-xcx/scripts/donut-api-inventory.js` 扫 `git ls-files` 里全部生产 `.js/.wxml`,包括主包、32 个分包、`components/`、`behaviors/`、`utils/`、`custom-tab-bar/`,不含 `tests/ scripts/ docs/ artifacts/`。统计规则:
  - 计数是代码引用次数,整行注释不计;
  - 每个接口给前两处 `file:line`。
- `--check` 模式:只要出现没有多端状态的新接口、组件或 `open-type` 就退出 1。现在的结果是 101 个接口、7 个组件、6 个 open-type,全部有状态。
- 通过注入对象 `wxApi.*` 间接调用的接口,脚本扫不到,单独列在 §3.12。
- 状态取值:
  - `ok`:App 里可直接用;
  - `sdk:<名>`:可用,但要在 `project.miniapp.json` 勾选对应的 iOS 扩展 SDK(D6);
  - `adapter`:App 里由 `utils/platform` 的 `install()` 换成多端接口,调用点不用改(§2.1);
  - `no`:App 不支持,备注里写替代方案或现有的回落路径;
  - `unlisted`:D1 / D5 没有列出,需要真机验证。

## 2. 结论摘要

### 2.1 适配层怎么接

`chengyinhub-xcx/utils/platform/index.js` 提供 `isApp()`,以及 `login / requestPayment / requestSubscribeMessage / showShareImageMenu / chooseMessageFile / getSetting / openSetting / authorize` 八个替身,另有 `appleLogin`、`hasWechatInstalled` 两个 App 专用函数。

- **小程序里**:每个替身原样转发给同名 `wx.*`,参数、回调、返回值都不变。
- **接入只有一处**:`app.js` 在 `App()` 之前调 `require('./utils/platform/index.js').install()`。
  - 小程序里 `install()` 什么都不做,返回 `[]`。
  - 只有 `isApp()` 为真时,才把上面 8 个 `wx.*` 换成替身,并保存原实现用于回落。
- **为什么不逐个改调用点**:第一版就是逐个改的(40 个文件,把 `wx.X(` 换成 `appPlatform.X(`),结果有 16 个既有合同测试文件、174 条用例失败。原因有两类:
  - 这些测试用沙箱 `require` 白名单或 `vm` 加载源码,多出一个 `require` 就判红;
  - 有的测试锁死了 `wx.showShareImageMenu` 之类的源码原文。
- **改成 `install()` 的好处**:
  - 小程序产物里所有调用点逐字不变;
  - App 里**全部**调用点都生效,包括用 `typeof wx.openSetting === 'function'` 判断的守卫,以及 xmas-finale 这种被合同测试锁住原文的;
  - 新代码也可以直接 `require` 这个模块调替身,两种用法等价。
- 当前覆盖面:`openSetting` 36 处 / 24 个文件,`getSetting` 18 / 8,`requestPayment` 8 / 7,`login` 7 / 5,`showShareImageMenu` 6 / 4,`authorize` 5 / 3,`requestSubscribeMessage` 3 / 2,`chooseMessageFile` 2 / 2。

### 2.2 逐项结论

| 能力 | iOS App 结论 | 做了什么 / 还差什么 |
| --- | --- | --- |
| 登录 | 用 `wx.getMiniProgramCode` 替代 `wx.login`。它返回的是小程序 code,后端 `/api/login/code` 的 code2session 不用改(D11、D12、D13) | 全部 `wx.login` 都换成走 `getMiniProgramCode`;它不存在时回落原 `wx.login`,草稿 `app.miniapp.json` 打开了 `adaptWxLogin`。**还差:**开通身份管理服务;登录页加「通过 Apple 登录」(审核 4.8,D26);后端新增苹果登录 code2Verifyinfo 接口 |
| 支付(实体票、活动、门店服务) | 用 `wx.miniapp.requestPayment`,即移动应用微信支付:只支持 V3 签名,参数 `mchId/prepayId/package=Sign=WXPay/sign`(D15)。小程序 JSAPI 参数不能用 | 8 个 `wx.requestPayment` 在 App 里都走适配。后端还没有 App 支付下单,所以现在会**如实失败**,走各页原有的失败分支。**还差:**后端「移动应用 APP 下单 V3」+ 商户号绑定移动应用 |
| 虚拟支付(通行证、会员、自玩主题 xpay) | 小程序虚拟支付 `requestVirtualPayment` 在 App 里不存在。这些是数字内容,iOS 只能用 IAP(`wx.miniapp.IAP`,D16),否则不能在 App 内售卖 | 代码已有回落:`canIUse('requestVirtualPayment')` 为 false 时走非虚拟分支,`wxApi.requestVirtualPayment` 缺失时返回 `'fail'`。**需要 owner 决定:**接 IAP,还是 App 里不卖这些(只展示已购) |
| 订阅消息 | 小程序订阅消息不可用;App 只有开放平台一次性订阅(模板 id 不同,D17),或用 App 推送 | App 里 `wx.requestSubscribeMessage` 如实 fail:`utils/subscribe.js` 记 `FAILED`,玩法提醒提示「提醒开启失败」。调用方都已有失败分支 |
| 分享 | `showShareMenu / showShareImageMenu / hideShareMenu / shareFileMessage` 都不支持(D1「转发」)。替代是 `wx.miniapp.shareImageMessage` 等(D19);`button open-type=share` 仍支持(D5) | 4 个文件里的 `wx.showShareImageMenu` 在 App 里都改发 `wx.miniapp.shareImageMessage`。文件分享走原有的「复制」回落 |
| 定位、地图 | 支持,要勾 LBS SDK,还要填腾讯位置服务 Key(`qmapAPIKey`)(D6、D20)。`getLocation` 必须有 `NSLocationWhenInUseUsageDescription`(D20 FAQ)。后台定位还要开 Background Modes「Location updates」和 Always 描述(D1「位置」) | 草稿已勾 `WeAppLBS`、写了中英描述。`qmapAPIKey` 和 Background Modes 在开发者工具可视化面板里配(D20 是截图,JSON 键名文档没写) |
| 相机、相册、视频、录音、canvas | 支持;iOS 要勾 Media SDK,`chooseMedia` 在 iOS 还要勾 Video(D1「图片」)。`video` 组件依赖 video + audio 扩展(D4)。canvas 支持,XWeb 只是 Android 的事(D6 §3.3) | 草稿已勾 `WeAppMedia`,写了相机、相册读写、麦克风的中英描述 |
| 扫码、打电话 | 支持,iOS 要勾 Others SDK(D6 §3.2) | 草稿已勾 `WeAppOthers` |
| 设置页、授权 | `getSetting / openSetting / authorize` 不支持(D1「设置 / 授权」否[4])。替代是 `wx.getAppAuthorizeSetting / wx.openAppAuthorizeSetting`(D1「系统」) | 已包装。App 里 `wx.openSetting / getSetting / authorize` 都存在,并走系统授权,原有的 typeof 守卫自然生效 |
| 客服 | `open-type=contact` 不支持,替代是 `wx.miniapp.openCustomerServiceChat`,要企业微信客服 `corpId + url`,且开放平台账号已认证、App 已上架(D18) | 14 处在 WXML 里,改要动按钮绑定,本轮没改。**还差:**owner 开微信客服、绑定移动应用 |
| 手机号、头像 | `getPhoneNumber`、`chooseAvatar` 不支持。替代分别是本机号码一键登录(或短信),和 `wx.miniapp.login / weixinAppLogin`(D4) | 本轮没改(会改界面)。列为后续 |
| 隐私授权 | `agreePrivacyAuthorization / openPrivacyContract / onNeedPrivacyAuthorization` 是小程序隐私协议机制,App 改用 `project.miniapp.json` 的原生隐私弹窗(D7 §九,D26) | `app.js` 已经用 typeof 判断。草稿里 `privacy.enable` 暂为 false,**需要 owner 决定**(见 §4) |
| 跳其他小程序 | 本项目没有调用 `navigateToMiniProgram`(只在 `single-page-mode.js` 的名单字符串里出现)。真要用,替代是 `wx.miniapp.launchMiniProgram`(D29) | 无 |
| 文件系统 | 支持。App 模式下单个 storage key 上限 100 MB,总上限 2 GB;`downloadFile` 单文件上限 2 GB(D1「数据缓存 / 下载」)。`saveFileToDisk` 只在 PC 端 | 无需改 |
| 实况活动、后台定位 | 没有用 Live Activity。后台定位在用(`utils/location/bg-tracker.js`,行程中锁屏继续记录) | 见上「定位、地图」。审核会追问后台定位的用途,说明文案已写进描述 |
| 自定义 tabBar | `tabBar.custom = true` 加 `custom-tab-bar/` 组件。D1 的 tabBar 接口全部支持,`hideTabBar` 也是 ok | 需要真机确认自定义 tabBar 的渲染和安全区 |
| page-container、share-element、root-portal | D5 都写「支持」。本项目用了 `page-container` 11 处、`root-portal` 5 处,没用 `share-element` | 无 |
| 胶囊按钮 | App 不画胶囊,`getMenuButtonBoundingClientRect` 仍返回坐标(D2) | 顶栏布局保持不变,右上会多出一块空白,不影响操作 |
| AR(xr-frame + VisionKit) | `isVKSupport` 不支持(D1「视觉算法」否[4]);`xr-scene` 和 `getXrFrameSystem` D1、D5 都没列 | `ar-gate.js` 在 VK 不可用时返回 false,自动走非 AR 路径;真机再验证 |
| 微信运动 | `getWeRunData` 不支持(D1「微信运动」否[4]) | 调用点用 typeof 判断后走 `weRunDenied`,也就是伏笔只靠选项与剧情 |

## 3. 关键能力细节

### 3.1 登录与会话

- 来源:D3、D11、D12、D13、D30、D14、D26。
- D3 的说法:App 里的 `wx.login` 是**跳到小程序取 code**,只适用于开发版,不能当正式方案。正式方案有三种:
  1. `wx.miniapp.login`:开放平台移动应用 code,后端要用移动应用的 `sns/oauth2/access_token` 换 openid / unionid,**后端要改**;
  2. `wx.getMiniProgramCode`:返回**小程序 code**,原 code2session 不用改;
  3. `wx.weixinAppLogin`:配合身份管理使用。
- **选择方案 2**(D11「后台服务零改动方案」)。现有 `AppLoginService` 是 code2session → JWT,RBAC `role` 登录即落地,这一链路保持不变。
  - 用户 openid 和小程序里是同一个,账号天然打通,不需要 unionid 迁移。
  - 前提:多端应用绑定移动应用 → 开通身份管理 → 开发者工具里点「工具 → 配置小程序登录服务」。这一步会改 `app.json`(`miniApp.useAuthorizePage`)和 `app.miniapp.json`(D11 §3.4)。
  - **小程序要重新发版**,授权页才在线上存在,否则 App 跳过去会提示「页面不存在」(D11 §3.5)。
- 代码改动:
  - App 里 `wx.login` 被替换,改调 `wx.getMiniProgramCode`;失败原样回给调用方,不造 code、不造用户(遵守 F-W1-01)。
  - `getMiniProgramCode` 不存在时,回落 install 前的原 `wx.login`:草稿 `app.miniapp.json` 打开了 `adaptWxLogin: true`,由基础库适配(D30 写了这个键的含义);原接口也没有就如实 fail。
  - 经 `wxApi` 注入的 `login`(xpay、pass)是在调用时从全局 `wx` 取的,同样被覆盖。
- **Sign in with Apple**:D26 第 1、2 条写明,只给微信登录违反 4.2.3,苹果登录必须和其他方式同级展示,同时建议用 `wx.miniapp.hasWechatInstall` 判断:没装微信就不显示微信登录。
  - 接口是 `wx.appleLogin`(D14),返回的 code 要由**后端**调身份管理的 `code2Verifyinfo` 换用户标识。这是**新的后端接口**,不在本 lane 范围。
  - `utils/platform` 里的 `appleLogin()` 和 `hasWechatInstalled()` 已经备好,但还没有界面接入,因为本轮不做视觉改动。
  - D26 第 3 条要求能注销账号,本项目已有 `pages/deregister`。

### 3.2 支付

- 来源:D2、D15、D16、D6 §3.1、D26 第 8 条。
- 实体活动票、门店服务、押金走微信支付,符合 App Store 3.1.3(e)(App 外使用的商品和服务)。App 里必须用 `wx.miniapp.requestPayment`:
  - 依赖 Open SDK「含支付」版;
  - 商户号要绑定移动应用;
  - 签名**只支持 V3**;
  - 参数是 `mchId / prepayId / nonceStr / package='Sign=WXPay' / timeStamp / sign`,`appid` 由基础库自动带上(D15)。
- App 里 `wx.requestPayment` 被替换后的行为:
  - 收到 App 支付参数时转给 `wx.miniapp.requestPayment`;
  - 收到的还是 JSAPI 参数(`package='prepay_id=…'`、`paySign`)时,如实 `fail('requestPayment:fail app payment params missing')`;
  - 涉及的 8 个调用点:`baoming`、`coop/list`、`merchant/decor`、`topic/index`×2、会员订单详情、会员订单历史、`market/pass`,调用点都不用改。
- **后端待办:**按请求平台出 App 支付参数,即 V3 APP 下单再按 APP 调起支付签名。各页已经上报 `getSystemInfoSync().platform` 作为座位或支付平台字段;App 里这个值仍是 `ios`,区分 App 要看 `host.env`(D8)。
- **D26 第 8 条:**勾了含支付的 Open SDK,App 里就必须真能付款,否则按 2.3.1「隐藏功能」驳回。所以要么后端 App 支付先就绪,要么首版改勾「不含支付」版,同时隐藏支付入口。
- 数字内容:通行证、会员、自玩主题(xpay)现在走小程序虚拟支付。iOS App 里这些属于 3.1.1,只能用 IAP(D16),或者不在 App 里卖。

### 3.3 分享

- 来源:D1「转发」、D4、D19。
- 右上角菜单不存在,`showShareMenu` / `hideShareMenu` 都不支持;调用点已用 typeof 判断。
- `button open-type=share` 有 25 处,D5 写明支持。`onShareAppMessage` 在 App 里的具体表现,D4 指向单独一页,本次没有读到,**要真机确认**。
- 图片分享:App 里的 `wx.showShareImageMenu` 先把图压成缩略图,再 `wx.miniapp.shareImageMessage({scene:0})` 发给微信好友。依赖 Open SDK 和已绑定的移动应用,只能在真机测(D19)。
- 文件分享:`shareFileMessage` 不支持,替代是 `wx.miniapp.shareFile`(D29)。现有调用点没有这个函数时走「复制」回落,本轮没改。

### 3.4 订阅消息与推送

- D2:小程序订阅消息在 App 里不能用。替代有两种:开放平台一次性订阅 `wx.miniapp.requestSubscribeMessage`(模板 id 在开放平台单独申请,D17),或者 App 推送。
- 本轮的处理:App 里 `wx.requestSubscribeMessage` 如实 fail。`utils/subscribe.js` 记 `FAILED`,`play/index.js` 提示「提醒开启失败」。

### 3.5 定位、地图、传感器

- 来源:D6、D20、D1「位置」。
- 需要的配置:
  - LBS SDK,同时覆盖罗盘、加速计、设备方向;
  - 腾讯位置服务 Key(要勾 WebServiceAPI + SDK,域名白名单不填);
  - 「证书签名」构建,不能用临时签名。
- `chooseLocation` 依赖 Key 的逆地址解析、关键词提示、周边推荐配额(D20 FAQ 2)。
- 后台定位 `startLocationUpdateBackground` 需要:Background Modes「Location updates」、`NSLocationAlwaysAndWhenInUseUsageDescription`、`NSLocationAlwaysUsageDescription`(D1「位置」备注)。
  - 产品上确实在用:行程或漫游锁屏时记录足迹(`bg-tracker.js`)。
  - 描述里写明「仅在你开始的行程中,行程结束即停止」,和 `AGENTS.md`「仅前台按需采集,后台只为行程」的口径一致。
  - **owner 可以改选**:App 首版不申请 Always,`bg-tracker` 在没有后台权限时会自动走前台(`toForeground`)。

### 3.6 相机、媒体、canvas

- D1 和 D4 写明:`camera`、`video`、`chooseMedia`、`saveImageToPhotosAlbum`、`createInnerAudioContext`、`getRecorderManager`、`cropImage`(iOS SDK ≥ 1.5.12)都依赖 Media SDK。
- canvas(2d / webgl,40 个文件)和 `createOffscreenCanvas` 支持。
- 需要的描述:相机、相册读取(`chooseMedia` 选图)、相册写入(保存卡片和海报)、麦克风(喊声、静默玩法、AI 角色语音)。

### 3.7 设置与授权

- `wx.getAppAuthorizeSetting()` 返回 `locationAuthorized / cameraAuthorized / microphoneAuthorized / albumAuthorized`,取值 `'authorized' | 'denied' | 'not determined'`。适配层把它们映射成同形的 `authSetting`:
  - `scope.userLocation`、`scope.camera`、`scope.record`、`scope.writePhotosAlbum`;
  - `not determined` 不写键,和小程序「从没问过」一致。
- `authorize` 在 App 里没有预授权弹窗。已拒绝 → `fail(auth deny)`,调用方原有的「去设置」引导接上;未决定 → `success`,由后续真实调用触发系统弹窗;`scope.werun` 等没有系统对应项的 → `fail`。

### 3.8 客服

D18:App 能拉起的只有**企业微信客服**(`corpId + url`),要求开放平台已认证、App 已上架;未上架时每天最多 100 次,只够调试。现有 14 个 `open-type=contact` 按钮在 App 里点了没反应,需要后续改成 `bindtap → wx.miniapp.openCustomerServiceChat`,并由 owner 开通微信客服。

### 3.9 文件系统

D1「数据缓存 / 文件」:App 模式下 storage 单 key 上限 100 MB、总上限 2 GB,`getFileSystemManager` 和 `saveFile` 系列支持,`downloadFile` 单文件上限 2 GB。本项目没有超过这些上限的用法。`chooseMessageFile` 已改为 `wx.miniapp.chooseFile`(系统文件选择器,回包 `tempFiles[].path/name/size` 同形,D29)。

### 3.10 运行环境判断 `isApp()`

- brief 里写的是 `AppPlatform`,但多端文档里**没有这个字段**。`AppPlatform` 是 QQ 小程序的字段。
- 多端文档给的判据是 `wx.getAppBaseInfo().host.env === 'SAAASDK'`,`wx.getSystemInfoSync().host.env` 也一样(D8、D9)。`isApp()` 按这个实现:优先读 getAppBaseInfo,读不到回落 getSystemInfoSync,结果按 wx 对象缓存。
- 也可以用条件编译(`// #if IOS`,D10),但要在开发者工具勾「启用条件编译」,而且会影响小程序的产物。本轮选运行时判断,小程序产物逐字节不变的代码路径更多。

### 3.11 运行时配置

`utils/config.js` 的 `getExtConfigSync` 在 App 里不支持(D1 否[2])。这里已经有 try 包住,`getAccountInfoSync().miniProgram.envVersion` 读不到时按 `unknown` 处理,即正式 API。**App 的开发版构建同样会连正式 API**,lead 联调时要注意。

### 3.12 通过注入对象 `wxApi.*` 调用的接口(清点脚本扫不到)

| 接口 | 位置 | 多端 |
| --- | --- | --- |
| `requestVirtualPayment` | `subpackageMember/utils/platform-pass-pay.js`、`utils/checkout/selfplay-xpay-pay.js` | 不存在。缺失时返回 `'fail'`;iOS 数字商品走 IAP,见 §3.2 |
| `login` | 同上两处 | 调用时从全局 `wx` 取,被 `install()` 覆盖,走 `getMiniProgramCode` |
| `getUpdateManager` | `utils/app-update.js` | 支持,但更新由多端资源包发布控制(D1「更新」) |
| `getExtConfigSync` | `utils/config.js` | 否[2],已有 try |
| `getRealtimeLogManager` | `utils/client-error.js` 等 | 是[2],日志只在本地 |
| 其余(storage / file / network / modal / toast / systemInfo) | — | 支持 |

## 4. 需要 owner 决定的事

1. **苹果登录**(审核必须):后端新增 `wx.appleLogin` 的 code → `code2Verifyinfo` 登录接口,前端出一个和微信登录同级的苹果登录按钮。
2. **App 内支付**:后端出 App 支付(V3)参数之前,Open SDK 勾「含支付」会被 2.3.1 驳回(D26 第 8 条)。二选一:后端先就绪,或者首版勾「不含支付」并隐藏支付入口。
3. **数字商品**(通行证、会员、自玩主题):接 IAP,或者 App 内不售卖。
4. **后台定位**:申请 Always,还是首版只用前台。
5. **原生隐私弹窗**:`privacy.enable`。D26 写的是国内安卓市场硬要求;iOS 没有强制,但小程序的隐私闸在 App 里不生效。建议开启,并提供 `template`(隐私政策内容文件)。
6. **App 名称**:brief 写「城印 / Chein」,小程序标题是「城瘾」。草稿按 brief 用「城印」,需要确认。

## 5. 清点结果(由脚本生成,`node scripts/donut-api-inventory.js`)

### wx.* 接口

| 接口 | 次数 | 文件 | 示例 | iOS 多端 | 说明 / 替代 |
| --- | --- | --- | --- | --- | --- |
| `navigateTo` | 422 | 113 | `app.js:508`<br>`app.js:639` | ok |  |
| `getWindowInfo` | 176 | 75 | `app.js:83`<br>`components/cy/date-field/index.js:45` | ok |  |
| `navigateBack` | 173 | 147 | `app.js:564`<br>`components/cy/access-gate/index.js:133` | ok |  |
| `getStorageSync` | 140 | 76 | `app.js:452`<br>`components/cy/post-card/index.js:5` | ok |  |
| `switchTab` | 107 | 85 | `components/cy/profile-loading/index.js:52`<br>`components/tabBar/index.js:191` | ok |  |
| `getSystemInfoSync` | 102 | 82 | `components/cy/date-field/index.js:45`<br>`components/cy/date-sheet/index.js:38` | ok | 返回有差异:platform=ios,host.env=SAAASDK(isApp 判据) |
| `redirectTo` | 98 | 69 | `components/cy/access-gate/index.js:118`<br>`pages/activity/baoming/baoming.js:907` | ok |  |
| `stopPullDownRefresh` | 97 | 46 | `pages/activity/official-inbox/index.js:61`<br>`pages/activity/official-mine/index.js:93` | ok |  |
| `setStorageSync` | 93 | 55 | `app.js:453`<br>`pages/activity/baoming/baoming.js:499` | ok |  |
| `createSelectorQuery` | 92 | 38 | `behaviors/morph-entrance.js:104`<br>`pages/club/detail/index.js:4152` | ok |  |
| `removeStorageSync` | 89 | 39 | `app.js:65`<br>`app.js:348` | ok |  |
| `reLaunch` | 69 | 50 | `components/cy/access-gate/index.js:134`<br>`components/cy/error/index.js:78` | ok |  |
| `getMenuButtonBoundingClientRect` | 40 | 27 | `app.js:84`<br>`pages/club/topic-detail/index.js:308` | ok | App 不画胶囊,仍返回坐标;顶栏留白照旧 |
| `nextTick` | 37 | 23 | `behaviors/morph-entrance.js:111`<br>`components/cy/free-map/index.js:109` | ok |  |
| `setClipboardData` | 36 | 29 | `pages/activity/official-detail/index.js:587`<br>`pages/activity/official-organizer/index.js:149` | ok |  |
| `openSetting` | 36 | 24 | `pages/club/components/club-game-code-sheet/index.js:98`<br>`pages/coop/nearby/index.js:555` | adapter | App 用 wx.openAppAuthorizeSetting |
| `vibrateShort` | 36 | 10 | `pages/play/components/route-fly/index.js:22`<br>`pages/play/utils/flow-walk.js:313` | ok |  |
| `createOffscreenCanvas` | 33 | 17 | `pages/play/components/cy/dot-qr/index.js:48`<br>`pages/play/components/cy/dot-qr/index.js:52` | ok |  |
| `pageScrollTo` | 29 | 10 | `pages/activity/baoming/baoming.js:566`<br>`pages/activity/baoming/baoming.js:567` | ok |  |
| `canvasToTempFilePath` | 27 | 19 | `components/cy/free-map/index.js:160`<br>`pages/crop/index.js:312` | ok |  |
| `getLocation` | 24 | 12 | `pages/coop/nearby/index.js:258`<br>`pages/index/index.js:1832` | sdk:WeAppLBS |  |
| `openLocation` | 21 | 16 | `components/cy/map-address-search/index.js:95`<br>`components/cy/map-address-search/index.js:96` | sdk:WeAppLBS |  |
| `getFileSystemManager` | 21 | 11 | `pages/club/components/club-game-code-sheet/index.js:45`<br>`pages/club/components/cy/fe-reference-range/index.js:57` | ok |  |
| `previewImage` | 20 | 11 | `components/cy/post-card/index.js:167`<br>`components/cy/post-card/index.js:168` | sdk:WeAppMedia | 长按识别不支持 |
| `createInnerAudioContext` | 19 | 11 | `pages/merchant/decor/ai-npc/index.js:1224`<br>`pages/play/components/advanced-game/index.js:609` | sdk:WeAppMedia |  |
| `getSetting` | 18 | 8 | `pages/merchant/ledger/index.js:789`<br>`pages/merchant/ledger/index.js:791` | adapter | App 用 wx.getAppAuthorizeSetting |
| `scanCode` | 15 | 12 | `pages/activity/components/event-attendance/index.js:168`<br>`pages/club/detail/index.js:1186` | sdk:WeAppOthers |  |
| `getImageInfo` | 14 | 7 | `pages/crop/index.js:165`<br>`pages/play/chapter-video.js:49` | sdk:WeAppMedia |  |
| `getXrFrameSystem` | 13 | 4 | `pages/playkit/components/playkit-scan/ar-gate.js:19`<br>`pages/playkit/components/playkit-scan/ar/effect-plane-shadow.js:7` | unlisted | 不在 API 总览;真机验证,失败走 ar-gate 回落 |
| `createMapContext` | 11 | 5 | `components/cy/free-map/index.js:237`<br>`components/cy/free-map/index.js:337` | sdk:WeAppLBS |  |
| `env` | 11 | 8 | `pages/club/components/club-game-code-sheet/index.js:46`<br>`pages/club/components/cy/fe-reference-range/index.js:58` | ok |  |
| `saveImageToPhotosAlbum` | 11 | 11 | `pages/club/components/club-game-code-sheet/index.js:82`<br>`pages/play/components/xmas-finale/index.js:189` | sdk:WeAppMedia |  |
| `setNavigationBarColor` | 11 | 8 | `pages/club/detail/index.js:939`<br>`pages/crop/index.js:111` | ok |  |
| `getNetworkType` | 11 | 4 | `pages/index/index.js:1038`<br>`pages/index/index.js:1039` | ok |  |
| `chooseMedia` | 10 | 10 | `app.js:725`<br>`pages/merchant/decor/ai-npc/index.js:647` | sdk:WeAppMedia | iOS 还要勾 Video |
| `offCompassChange` | 10 | 4 | `pages/play/utils/flow-walk.js:423`<br>`pages/play/utils/flow-walk.js:423` | sdk:WeAppLBS |  |
| `requestPayment` | 8 | 7 | `pages/activity/baoming/baoming.js:1764`<br>`pages/coop/list/index.js:951` | adapter | App 用 wx.miniapp.requestPayment(App 支付 V3);后端需出 App 支付参数 |
| `getRecorderManager` | 8 | 5 | `pages/merchant/decor/ai-npc/index.js:997`<br>`pages/play/index.js:2457` | sdk:WeAppMedia |  |
| `onCompassChange` | 8 | 4 | `pages/play/utils/flow-walk.js:410`<br>`pages/play/utils/flow-walk.js:418` | sdk:WeAppLBS |  |
| `login` | 7 | 5 | `app.js:368`<br>`pages/club/payout-receiver/index.js:107` | adapter | App 用 wx.getMiniProgramCode(小程序 code,后端不改);需身份管理服务 |
| `makePhoneCall` | 7 | 6 | `pages/activity/components/event-attendance/index.js:175`<br>`pages/activity/components/event-attendance/index.js:182` | sdk:WeAppOthers |  |
| `downloadFile` | 7 | 6 | `pages/club/components/club-game-code-sheet/index.js:62`<br>`pages/merchant/customer/index.js:974` | ok | 单文件上限调为 2G |
| `stopCompass` | 7 | 4 | `pages/play/utils/flow-walk.js:426`<br>`pages/play/utils/play-topbar.js:83` | sdk:WeAppLBS |  |
| `startDeviceMotionListening` | 7 | 3 | `pages/play/utils/tilt.js:21`<br>`pages/play/utils/tilt.js:23` | sdk:WeAppLBS |  |
| `hideTabBar` | 6 | 4 | `app.js:70`<br>`app.js:73` | ok |  |
| `shareFileMessage` | 6 | 3 | `pages/club/components/cy/fe-reference-range/index.js:57`<br>`pages/club/components/cy/fe-reference-range/index.js:70` | no | 替代 wx.miniapp.shareFile;调用点已有复制回落 |
| `showShareImageMenu` | 6 | 4 | `pages/play/components/xmas-finale/index.js:195`<br>`pages/play/components/xmas-finale/index.js:196` | adapter | App 用 wx.miniapp.shareImageMessage |
| `onAccelerometerChange` | 6 | 4 | `pages/play/index.js:4171`<br>`pages/play/utils/play-help-panel.js:221` | sdk:WeAppLBS |  |
| `showShareMenu` | 6 | 3 | `pages/play/index.js:8433`<br>`pages/play/index.js:8433` | no | 无右上角菜单;调用点已判 typeof |
| `getDeviceInfo` | 6 | 3 | `pages/play/utils/play-look.js:419`<br>`pages/play/utils/play-look.js:419` | ok |  |
| `offDeviceMotionChange` | 6 | 3 | `pages/play/utils/tilt.js:39`<br>`pages/play/utils/tilt.js:39` | sdk:WeAppLBS |  |
| `canIUse` | 6 | 3 | `pages/playkit/components/playkit-scan/index.js:41`<br>`pages/playkit/components/playkit-scan/index.js:41` | ok |  |
| `getAccountInfoSync` | 5 | 4 | `app.js:33`<br>`pages/index/index.js:17` | ok | 返回的是小程序账号信息;App 版本号看 getAppBaseInfo().host |
| `chooseLocation` | 5 | 5 | `pages/merchant/apply/index.js:543`<br>`pages/merchant/citynode/create/index.js:321` | sdk:WeAppLBS |  |
| `authorize` | 5 | 3 | `pages/merchant/decor/ai-npc/index.js:1102`<br>`pages/play/index.js:2443` | adapter | App 无预授权;按系统授权状态判 |
| `startCompass` | 5 | 3 | `pages/play/utils/flow-walk.js:419`<br>`pages/play/utils/play-topbar.js:79` | sdk:WeAppLBS |  |
| `onDeviceMotionChange` | 5 | 3 | `pages/play/utils/tilt.js:21`<br>`pages/play/utils/tilt.js:34` | sdk:WeAppLBS |  |
| `request` | 4 | 3 | `app.js:377`<br>`app.js:398` | ok |  |
| `openPrivacyContract` | 4 | 4 | `components/cy/privacy-gate/index.js:29`<br>`pages/privacy/index.js:329` | unlisted | 小程序隐私协议;App 用原生隐私弹窗 + 自有隐私页 |
| `setBackgroundColor` | 4 | 2 | `pages/crop/index.js:112`<br>`pages/crop/index.js:112` | ok |  |
| `cropImage` | 4 | 2 | `pages/merchant/decor/ai-npc/index.js:667`<br>`pages/merchant/decor/ai-npc/index.js:668` | sdk:WeAppMedia | iOS SDK ≥ 1.5.12 |
| `offLocationChange` | 4 | 2 | `pages/play/index.js:1260`<br>`pages/play/index.js:6138` | sdk:WeAppLBS |  |
| `getWeRunData` | 4 | 2 | `pages/play/index.js:3949`<br>`pages/play/index.js:9398` | no | 微信运动只在小程序;调用点已有 weRunDenied 回落 |
| `getStorageInfoSync` | 4 | 2 | `pages/play/utils/cast-play.js:261`<br>`pages/play/utils/cast-play.js:261` | ok |  |
| `startAccelerometer` | 4 | 2 | `pages/play/utils/play-look.js:339`<br>`pages/play/utils/play-look.js:339` | sdk:WeAppLBS |  |
| `loadFontFace` | 4 | 2 | `pages/play/utils/story-font.js:64`<br>`pages/play/utils/story-font.js:70` | ok |  |
| `stopDeviceMotionListening` | 4 | 3 | `pages/play/utils/tilt.js:40`<br>`pages/playkit/components/chapter-flip/index.js:781` | sdk:WeAppLBS |  |
| `createCameraContext` | 4 | 4 | `pages/playkit/components/playkit-objectcard/index.js:192`<br>`pages/playkit/components/playkit-photocheck/index.js:371` | sdk:WeAppMedia |  |
| `getMenuButtonBoundingRect` | 4 | 4 | `pages/publish/fabu/index.js:2960`<br>`pages/roam/index.js:965` | ok | 旧名回落;同上 |
| `onNetworkStatusChange` | 4 | 2 | `pages/roam/index.js:2884`<br>`pages/roam/index.js:2886` | ok |  |
| `offNetworkStatusChange` | 4 | 2 | `pages/roam/index.js:2889`<br>`pages/roam/index.js:2889` | ok |  |
| `setKeepScreenOn` | 4 | 1 | `pages/roam/index.js:3968`<br>`pages/roam/index.js:3968` | ok |  |
| `hideShareMenu` | 4 | 2 | `pages/userinfo/userinfo.js:38`<br>`pages/userinfo/userinfo.js:38` | no | 无右上角菜单;调用点已判 typeof |
| `offLazyLoadError` | 3 | 1 | `components/cy/profile-loading/index.js:18`<br>`components/cy/profile-loading/index.js:26` | ok |  |
| `requestSubscribeMessage` | 3 | 2 | `pages/play/index.js:9498`<br>`utils/subscribe.js:98` | adapter | App 不支持;如实 fail,subscribe.js 记 FAILED |
| `isVKSupport` | 3 | 1 | `pages/playkit/components/playkit-scan/ar-gate.js:19`<br>`pages/playkit/components/playkit-scan/ar-gate.js:20` | no | VisionKit 不支持 → AR 门返回 false,走非 AR |
| `showModal` | 3 | 3 | `pages/publishkit/components/reward-selector/index.js:251`<br>`pages/roam/index.js:388` | ok |  |
| `onNeedPrivacyAuthorization` | 2 | 1 | `app.js:485`<br>`app.js:487` | unlisted | 同上;app.js 已判 typeof |
| `chooseMessageFile` | 2 | 2 | `app.js:753`<br>`pages/topic/components/cy/node-npc-form/index.js:375` | adapter | App 用 wx.miniapp.chooseFile |
| `exitMiniProgram` | 2 | 1 | `components/cy/nav-bar/index.js:95`<br>`components/cy/nav-bar/index.js:95` | no | App 不应自行退出;nav-bar 已判 typeof |
| `onLazyLoadError` | 2 | 1 | `components/cy/profile-loading/index.js:18`<br>`components/cy/profile-loading/index.js:19` | ok |  |
| `setNavigationBarTitle` | 2 | 2 | `pages/agreement/index.js:42`<br>`subpackageA/pages/infomationdetail/infomationdetail.js:91` | ok |  |
| `enableAlertBeforeUnload` | 2 | 1 | `pages/merchant/citynode/create/index.js:161`<br>`pages/merchant/citynode/create/index.js:162` | ok |  |
| `disableAlertBeforeUnload` | 2 | 1 | `pages/merchant/citynode/create/index.js:171`<br>`pages/merchant/citynode/create/index.js:172` | ok |  |
| `createVideoContext` | 2 | 2 | `pages/play/chapter-video.js:102`<br>`pages/play/components/route-fly/index.js:165` | sdk:WeAppMedia |  |
| `onLocationChange` | 2 | 2 | `pages/play/index.js:6214`<br>`pages/roam/index.js:3964` | sdk:WeAppLBS |  |
| `setInnerAudioOption` | 2 | 1 | `pages/play/index.js:10526`<br>`pages/play/index.js:10526` | sdk:WeAppMedia |  |
| `offAccelerometerChange` | 2 | 1 | `pages/playkit/components/playkit-ballshake/index.js:138`<br>`pages/playkit/components/playkit-ballshake/index.js:286` | sdk:WeAppLBS |  |
| `stopAccelerometer` | 2 | 1 | `pages/playkit/components/playkit-ballshake/index.js:138`<br>`pages/playkit/components/playkit-ballshake/index.js:286` | sdk:WeAppLBS |  |
| `showToast` | 2 | 2 | `pages/playkit/components/playkit-barter/index.js:19`<br>`utils/toast.js:34` | ok |  |
| `saveFileToDisk` | 2 | 1 | `subpackageTools/lib/files.js:25`<br>`subpackageTools/lib/files.js:26` | ok |  |
| `getAppBaseInfo` | 2 | 1 | `utils/font-scale.js:54`<br>`utils/font-scale.js:54` | ok | 返回有差异:host.appVersion/bundleIdentifier |
| `startLocationUpdateBackground` | 2 | 1 | `utils/location/bg-tracker.js:161`<br>`utils/location/bg-tracker.js:162` | sdk:WeAppLBS | 还要开 Background Modes「Location updates」+ Always 描述 |
| `uploadFile` | 1 | 1 | `app.js:424` | ok |  |
| `openDocument` | 1 | 1 | `pages/merchant/customer/index.js:986` | ok |  |
| `compressImage` | 1 | 1 | `subpackageP3/pages/stamp-camera/index/index.js:257` | sdk:WeAppMedia |  |
| `showLoading` | 1 | 1 | `utils/loading.js:22` | ok |  |
| `hideLoading` | 1 | 1 | `utils/loading.js:46` | ok |  |
| `stopLocationUpdate` | 1 | 1 | `utils/location/bg-tracker.js:73` | sdk:WeAppLBS |  |
| `startLocationUpdate` | 1 | 1 | `utils/location/bg-tracker.js:157` | sdk:WeAppLBS |  |
| `hideToast` | 1 | 1 | `utils/toast.js:75` | ok |  |

### WXML 组件

| 组件 | 次数 | 文件 | 示例 | iOS 多端 | 说明 / 替代 |
| --- | --- | --- | --- | --- | --- |
| `canvas` | 54 | 40 | `components/cy/free-map/index.wxml:45`<br>`pages/activity/components/promo-magic/index.wxml:2` | ok | 组件总览:支持(Android 才需 XWeb SDK) |
| `page-container` | 11 | 9 | `components/cy/back-guard/index.wxml:1`<br>`components/cy/date-sheet/index.wxml:21` | ok | 组件总览:支持 |
| `map` | 9 | 9 | `components/cy/free-map/index.wxml:2`<br>`pages/play/components/map-popup/index.wxml:3` | sdk:WeAppLBS | 支持;需腾讯位置服务 Key(qmapAPIKey) |
| `root-portal` | 5 | 4 | `components/cy/dropdown/index.wxml:12`<br>`pages/club/components/cy/scene-club-edit/index.wxml:210` | ok | 组件总览:支持 |
| `video` | 5 | 4 | `pages/index/index.wxml:22`<br>`pages/index/index.wxml:332` | sdk:WeAppMedia | iOS 依赖 video + audio 扩展 |
| `camera` | 5 | 5 | `pages/playkit/components/playkit-objectcard/index.wxml:21`<br>`pages/playkit/components/playkit-photocheck/index.wxml:27` | sdk:WeAppMedia | 组件总览:支持;相机描述必填 |
| `xr-scene` | 2 | 2 | `pages/playkit/components/playkit-scan/ar/index.wxml:5`<br>`pages/privacy/components/media-model-preview/index.wxml:1` | unlisted | 组件总览未列 xr-frame;真机验证,ar-gate 已有非 AR 回落 |

### button open-type

| open-type | 次数 | 文件 | 示例 | iOS 多端 | 说明 / 替代 |
| --- | --- | --- | --- | --- | --- |
| `share` | 25 | 19 | `components/cy/post-card/index.wxml:146`<br>`pages/club/detail/index.wxml:54` | ok | 组件总览:button 仅支持 open-type=share;App 内分享面板行为以真机为准 |
| `contact` | 14 | 10 | `components/cy/club-direct-ledger/index.wxml:30`<br>`components/cy/modal-host/index.wxml:14` | no | 小程序客服不可用 → wx.miniapp.openCustomerServiceChat(企业微信客服 corpId+url) |
| `agreePrivacyAuthorization` | 3 | 2 | `components/cy/privacy-gate/index.wxml:25`<br>`pages/privacy/index.wxml:17` | no | 小程序隐私授权 → App 用 project.miniapp.json privacy 原生弹窗 |
| `chooseAvatar` | 2 | 1 | `pages/gerenziliao/gerenziliao.wxml:26`<br>`pages/gerenziliao/gerenziliao.wxml:30` | no | → wx.miniapp.login / weixinAppLogin 拿头像昵称,或改用 chooseMedia 选图 |
| `getPhoneNumber` | 2 | 2 | `pages/gerenziliao/gerenziliao.wxml:54`<br>`pages/topic/components/cy/self-play-checkout/index.wxml:50` | no | → 本机号码一键登录组件 / 短信验证码 |
| `{{openType}}` | 1 | 1 | `components/cy/cell/index.wxml:19` | ok | cell 组件透传;调用方传的值按上面各行判断 |
