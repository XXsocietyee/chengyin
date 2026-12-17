# 城印 iOS App(多端应用)· owner 操作步骤

2026-12-11 · lane `donut-compat`

每一步写明:谁来做、在哪里做,以及做完之后 lead 跑什么。依据的文档编号见 `docs/donut/compat-audit.md` §0。

## 占位符

| 占位符 | 含义 | 填在哪里 |
| --- | --- | --- |
| `__BUNDLE_ID__` | iOS Bundle ID,例如 `com.<公司>.chein` | 1) Apple Developer → Identifiers(第 3 步)<br>2) 微信开放平台移动应用的 iOS 开发信息(第 2 步)。绑定后多端应用会同步这个值(D23)<br>**不写进 `project.miniapp.json`**:它的 schema 里没有 Bundle ID 字段,IPA 的 Bundle ID 取自多端应用控制台(D24 §三) |
| `__MINIAPP_APPID__` | 要绑定的小程序 AppID,即 `wxdf8fd71ea3c614b4`(见 `chengyinhub-xcx/project.config.json`) | 第 1 步创建多端应用时选这个小程序。注意:**绑定后不能更换**(D27 §1.2) |

## 第 1 步 · 创建多端应用并绑定小程序(owner)

1. 用小程序管理员微信登录[微信开发者平台](https://dev.weixin.qq.com/),创建多端应用,绑定小程序 `__MINIAPP_APPID__`(`wxdf8fd71ea3c614b4`)。也可以在开发者工具里切到「多端应用模式」扫码创建(D27 §1.2)。
2. 在多端应用控制台记下**多端应用 ID**。它不是小程序 AppID,运行时由 `host.appId` 返回(D8)。

**owner 做完后,lead 执行:**

- 在 Mac 上用最新 nightly 开发者工具打开 `chengyinhub-xcx/`,切到「多端应用模式」。工具会生成 `project.miniapp.json`,并在 `project.config.json` 写入 `projectArchitecture: multiPlatform`(D27)。**这次 `project.config.json` 的改动不提交**:等多端分支评审定稿后再决定是否提交。
- 把 `docs/donut/draft/` 下的文件拷进 `chengyinhub-xcx/`:
  - `project.miniapp.json`:合并到工具生成的版本里,保留工具写入的 SDK 版本号和 toolkit 版本号;
  - `app.miniapp.json`;
  - `i18n/` 整个目录。
- 这三样在 `chengyinhub-xcx/.gitignore` 里本来就被忽略,不会误提交。
- 在开发者工具「工具 → SDK 版本检测」把 iOS SDK 升到最新。

## 第 2 步 · 微信开放平台移动应用(owner;要保留微信登录、分享、支付就必须做)

1. 在[微信开放平台](https://open.weixin.qq.com/)完成开发者认证。客服能力要求账号已认证(D18)。
2. 进「管理中心 → 移动应用 → 创建移动应用」,iOS 开发信息填 `__BUNDLE_ID__` 和 Universal Link,提交审核(D3 §一,D23 §2.3)。
3. 审核通过后,在多端应用控制台「详情 → 移动应用配置 → 立即绑定移动应用账号」(D28 §二,D23 §2.3.1)。
4. 小程序也绑到同一个开放平台账号,这样有 unionid(D3 §二)。
5. 多端应用控制台 →「身份管理」→ 同意协议开通,确认状态为「可使用」(D11 §二)。

**owner 做完后,lead 执行:**

- 开发者工具里执行「工具 → 配置小程序登录服务」(D11 §3.3)。
  - 工具会在 `app.json` 加 `miniApp.useAuthorizePage`、改写 `app.miniapp.json`。和草稿对一下:`adaptWxLogin: true`;`authorizeMiniprogramType` 联调用 1(开发版),上线前改成 0(正式版)。
  - 把 `app.json` 的这处改动单独提一个 PR。**它会进小程序**,所以小程序必须重新发版,否则 App 跳过去授权时提示「页面不存在」(D11 §3.5)。
- `project.miniapp.json` → iOS → 扩展 SDK:勾 OpenFuns。
  - **含不含支付按 §4 第 2 项的决定**。两个版本不能同时勾;没有真实支付却勾了含支付版会被驳回(D6 §3.1,D26 第 8 条)。
- 真机运行(第 5 步)后验证:App 内登录走 `wx.getMiniProgramCode`,后端 `/api/login/code` 原样返回 JWT,账号和小程序是同一个。

## 第 3 步 · Apple 证书与 Profile(owner;需要付费 Apple Developer 账号)

1. 在 [Apple Developer](https://developer.apple.com/account) →「Certificates, Identifiers & Profiles → Identifiers」注册 App ID,填 `__BUNDLE_ID__`(D23 §2.1)。Capabilities 勾选:
   - **Sign in with Apple**(审核 4.8,D26 第 1 条)。
   - 不要勾用不到的能力(D26 第 7、12 条)。例如勾了 Default Calling App,上传时会报 voip 错误。
   - D26 第 11 条:上传时如果报 ITMS-90793 Missing fonts,回到这里把 Fonts 能力勾上,重新生成 Profile。
2. 创建 **Apple Distribution** 证书,导出 `.p12` 并设置密码。再创建 **App Store** 类型的 Provisioning Profile(D24 §四)。
3. 把 `.p12` 和 `.mobileprovision` 放进**项目目录下的一个本地私有目录**,例如 `chengyinhub-xcx/.ios-signing/`(D24 要求文件在项目目录内)。这个目录必须加进本地 `.git/info/exclude`,**绝不提交**。p12 密码只存在 owner 本机。

**owner 做完后,lead 执行:**

- 在开发者工具「构建 → 打包生成 IPA」里选「证书签名 + 分发证书」,资源包选「正式版」(D24 §四、§五)。
- 也可以在 Mac 上用命令行:`cli build-ipa --project <abs> --output <abs> --isDistribute true --profilePath <rel> --certificateName <name>`(D24 §七)。
- 构建前要先完成第 4 步的 LBS Key 和权限描述。

## 第 4 步 · 腾讯位置服务 Key(owner)与权限、隐私配置(lead)

1. **owner**:在[腾讯位置服务](https://lbs.qq.com/)创建应用并添加 Key,勾选 WebServiceAPI 和 SDK,域名白名单留空(D20 §二.1)。认证为企业开发者可以获得更高配额。
2. **lead**:
   - 在 `project.miniapp.json` 可视化面板 → iOS → 扩展 SDK,勾 LBS 并填 `qmapAPIKey`。D20 只给了截图,没写 JSON 键的位置,所以用面板填;Key 不写进公开仓。
   - 同一面板里开「Background Modes → Location updates」。**是否开,按 §4 第 4 项的决定。**
   - 核对隐私信息访问许可描述是否全部来自 `%…%` 多语言键。**不能勾**「使用默认隐私信息访问许可描述」(D21)。
   - App 名称:`zh-Hans` 是「城印」,`en` / `base` 是「Chein」(D22)。

## 第 5 步 · 真机联调(lead)

在开发者工具「运行 → 真机」,用 USB 连 iPhone,打开开发者模式(D27 §2.1)。逐项验证:

- 登录:首次跳微信授权,返回后静默登录;
- 定位:首页城市、到点打卡;
- 地图:漫游页、`chooseLocation`;
- 相机打卡、扫码核销、保存相册、录音玩法;
- 分享卡片发给微信好友;
- 支付:等后端 App 支付就绪后再测;没就绪时应如实失败,不卡死;
- 自定义 tabBar 和安全区;
- AR 入口:VK 不可用时应自动走非 AR 路径。

另外两点:

- 调试时可以开 vConsole(草稿里是 `close`),**提交审核前要关掉**。
- 真机日志可以按「上传 SDK 运行日志」交给官方排查。

## 第 6 步 · App Store Connect(owner)

1. 在 [App Store Connect](https://appstoreconnect.apple.com/) 新建 App:
   - 平台 iOS,Bundle ID 选 `__BUNDLE_ID__`;
   - 名称「城印」,英文本地化「Chein」;
   - 主语言简体中文,另加英文;SKU 自定。
2. 在「App 隐私」里如实填写数据收集情况:位置、照片、用户 ID、购买记录等。另外需要准备:
   - 隐私政策 URL;
   - 账号注销入口说明(D26 第 3 条;本项目已有注销页);
   - 审核用测试账号;
   - 能体现核心功能的截图(D26 第 5 条)。
3. 加密合规:草稿已经在 `customInfoPlist` 里写了 `ITSAppUsesNonExemptEncryption: false`(D7 §十五,D26 第 10 条)。如果工具面板有「Disable App Users Non-Exempt Encryption」开关,一并勾上。

**owner 做完后,lead 执行:**

- 在 Mac 上用 Transporter 上传第 3 步构建的 IPA。约 30 分钟后,「构建版本」里会出现新版本(D25)。
- owner 选定构建版本后提交审核。

## 不在本 lane 范围、需要另开工单的事

- **后端**:
  - 苹果登录(`code2Verifyinfo` → 签发 JWT);
  - App 微信支付 V3 下单和签名;
  - 数字商品走 IAP(如果 owner 决定在 App 内售卖)。
- **前端**(会改界面):
  - App 登录页:微信登录(先用 `hasWechatInstalled` 判断)和苹果登录同级展示;
  - 客服按钮改用 `wx.miniapp.openCustomerServiceChat`;
  - 头像:`chooseAvatar` → 相册选图;
  - 手机号:`getPhoneNumber` → 一键登录或短信。
