# 分享落地页与 App 链接文件：发布说明（草稿）

> **真实服务器配置没有看过。** 下面的 nginx 片段是按本仓库已有文档（`ops/universal-links/README.md`、`ops/runbook-1122/`）
> 和常见写法写的**示例**，不是从线上配置导出的。动手前先在服务器上 `nginx -T` 导出现行配置，对照本文逐条核对。
> 本 PR 没有部署任何东西，没有改任何服务器、接口、数据库或开关。

## 1. 是什么

- `web/share/`：给没装 App 的人看的静态页（纯 HTML/CSS/JS，无框架、无构建、无外部 CDN/字体/脚本）。
  一个 `index.html` 配一个小路由（`_share/core.js`），所有被接管的路径都返回同一个 `index.html`。
- `web/share/.well-known/apple-app-site-association.template`：App 链接文件模板，Team ID 处是占位符 `__APPLE_TEAM_ID__`，
  路径与 chein-app `docs/release/AASA.md`（`ui/u3-final-1226` @ `508726d9c`）逐条一致。
- `web/share/tools/build_aasa.py`：发布时用环境变量 `APPLE_TEAM_ID` 填占位符并校验 JSON。真实 Team ID 不写进本仓库。
- 唯一配置文件：`web/share/_share/config.js`（API 前缀、App Store 地址、小程序码、图片主机）。空值的按钮不显示。

要上线的文件只有：`index.html`、`_share/config.js`、`_share/core.js`、`_share/app.js`、`_share/share.css`，
以及第 4 步生成的 `.well-known/apple-app-site-association`。`tests/`、`tools/`、`.template` 不上传。

## 2. 各页面与游客接口

| 路径 | 页面 | 游客接口 | 证明 |
|---|---|---|---|
| `/pages/topic/index/index?id=N` | 主题：封面、名称、简介、时间、地点 | `POST /prod-api/api/topic/info-to-user`（表单 `id`、`commentLimit=1`） | 方法级 `@Anonymous`（`ApiTopicController#topicInfo`）；登记于 `anonymous-endpoints-reviewed.txt`；游客 `memberId=0` 只过公开闸 `del_flag=0 and status=1 and user_status=1` + 圈子公开闸 + `club_member_only=0`（`CmsTopicMapper.xml`）；票走 `PublicTicketVO`、发布者走 `PublicMemberSummaryVO{id,nickname,avatar}`；无手机号字段。测试：`GuestBrowseAnonymousReadTest`、`PublicReadEndpointsSecurityChainTest#guestBrowseReadsAreAnonymousButTheirWriteAndPersonalSiblingsAreNot` |
| `/pages/square/detail/index?id=N` | 动态：首张图、正文前 30 字为标题、前 80 字为简介；`noindex` | `GET /prod-api/api/v1/community/posts/{id}` | 方法级 `@Anonymous`（`ApiCommunityPostController#detail`），登记于 reviewed 清单；先过 `CommunityPostFeatureGate.canRead(0)`；`visibilityPolicy` 对游客只给 `lifecycle='PUBLISHED' AND audience='PUBLIC'`；`selectMedia` 只给 `review_state='PASS'`；非作者的 `poiName`/`approximate_geohash` 为 NULL；无手机号字段。旧的 `POST /api/creativesquare/info` 已停用（410），不用 |
| `/pages/activity/detail/index?id=N` | 活动：封面、名称、简介、时间（活动时区）、地点 | `POST /prod-api/api/activity/info`（表单 `id`） | 方法级 `@Anonymous`（`ApiActivityController#activityInfo`），登记于 reviewed 清单；`ActivityGuestProjection.publiclyVisible` 要求 `status=1 且 publishStatus=1`，否则 `success(null)`；`apply` 去掉报名名单、评价、票下报名名单；俱乐部活动对非成员只回门卡（页面按不可看处理）。测试：`ActivityInfoGuestProjectionTest` |
| `/pages/activity/official-detail/index?id=N` | 官方活动：封面、标题、副标题、时间（服务端给了 `timezone` + `startAtUtc` 时按活动时区，否则中国时间）、城市 | `GET /prod-api/api/official/events/{id}` | `SecurityConfig` 只对 GET 放行 `/api/official/events/*`（`PublicReadEndpointsSecurityChainTest#officialEventsAreAnonymousOnlyForGet`）；V1 草稿(0)/下架(9) 返回 null → `活动不存在`，V2 `status<1 或 =9` 抛「活动当前不可见」；本人态只在 `memberId>0` 时加；`participants` 是人数；无手机号与会员字段 |
| `/pages/club/detail/index?id=N` | 俱乐部：封面（没有用 logo）、名称、简介、城市、成员人数 | `POST /prod-api/api/club/detail`（JSON `{"id":N}`） | 方法级 `@Anonymous`（`ApiClubController#detail`）；#990 起游客走 `guestCanViewClub`（`status=1` 且公开可见），否则 `error("这个俱乐部只对成员开放")` → 页面「无法查看」；出参 `PublicClubVO` 白名单，游客不下发欢迎语与「公开可见」开关；`memberCount` 是人数；无手机号字段。测试：`GuestBrowseAnonymousReadTest` |
| 其余全部路径（见第 3 节） | 通用落地页：品牌名一句话 + 获取方式 | 无，不发请求 | — |

页面只显示上表列出的几项。各接口还会回一些页面不用的公开字段，浏览器开发者工具里看得到，列在这里供业主判断：

- 主题：发布者 `{id,nickname,avatar}`、最多 1 条公开评价（含评价人 `memberId/memberNickname/memberAvatar/memberUserType/memberLevelId`，`commentLimit` 最小为 1）、票价、章节等。
- 动态：作者 `authorId/authorNickname/authorAvatar`、计数。
- 活动：创建者 `memberId`、`collaboratorsList`（`PublicCollaboratorVO`）、`organizerShopName/Logo`、票价、评分。
- 官方活动：`story`、`contentJson`、`rewardJson`、`merchantIds`、`participants`（人数）。
- 俱乐部：主理人 `memberId`、`leaderName`、`level`、`tags`、`keywords`、`clubTypes`、`topicCount`、会员价 `memberDiscountPrice(Text)`、`memberReservedQuota`、`joinPolicy` 与游客本人态（`isJoined=false` 等）。页面不读，不显示主理人或任何成员名字。

**没有游客接口的页面（先给落地页）及所需服务端工作：**

| 路径 | 为什么 | 需要的服务端工作（本 PR 不做） |
|---|---|---|
| `/subpackageMember/market/passes/index` | `GET /api/platform-pass` 是游客可读，但内容是售卖方案、价格（分）、支付渠道与 Apple 购买参数；本次不碰支付相关内容 | 由业主决定是否需要一个只含方案名称的展示投影 |
| 其他 AASA 路径（模板详情、据点、足迹、商家主页、目录、邀请、队伍、旅程等） | 本次只做上表四类详情 | 各页面若要显示内容，需逐个确认游客接口与投影 |

图片：只加载 `config.js` 里 `imageHosts` 的 https 主机（与 App 的 `PlayStationImage.secured` / `QUESTIFY_IMAGE_ORIGINS` 一致）。
接口返回的媒体地址是 OSS 签名地址（动态的图片 300 秒有效），页面每次现取，不缓存。签名地址的主机由服务端环境变量决定，仓库里看不到；
若与 `chengyin-oss.oss-cn-shanghai.aliyuncs.com` 不同，封面不显示，需同时改 `config.js` 与 CSP 的 `img-src`。

### 2.1 各页面与当前服务端游客答复的核对（2026-12-26，按 master 源码，未请求任何服务器）

| 页面 | 结果 | 处理 |
|---|---|---|
| 主题 | `TopicInfoVO` 的 `name/description/imgUrl/addressName/timezone/startAtUtc/endAtUtc/startDate/endDate` 与页面读的一致（`startAtUtc` 为 `ClubEventZone.isoUtc` 的 `…Z` 写法） | 无需改 |
| 活动 | `ActivityInfoVO` 同上一致；俱乐部活动门卡 `gate:true` 仍按不可看 | 无需改 |
| 动态 | `data.post.title/body`、`data.media[].media_type/derived_object_key`（签名地址）一致 | 未改：媒体另有 `alt_text`（作者写的图片说明），页面图片说明仍用「封面：标题」，是否改用 `alt_text` 由业主定 |
| 官方活动 | 服务端在能定出时区时另给 `timezone` 与 `startAtUtc/endAtUtc`（`OfficialEventServiceImpl.attachEventTimes`），页面原来一律按中国时间写 | 已改：有效时区 + UTC 时刻时按活动时区写，否则照旧中国时间 |
| 全部 | 英文页图片说明用了中文全角冒号「Cover：…」 | 已改：英文用「Cover: …」 |

## 3. 服务器规则示例（nginx）

原则：

- 只新增下列精确路径和前缀；现有站点首页、其它页面、后台和 `/prod-api` 一律不动。
- 所有新 `location` 放在 `www.chengyinhub.com` 的 `server` 块里、现有重写规则之前；`=` 与 `^~` 的优先级高于正则 `location`，
  不会被现有 `location ~ ...` 抢走，也不会抢走 `/prod-api`。
- App 链接文件：HTTP 200、不跳转、`Content-Type: application/json`、无扩展名。
- `add_header` 写在 `location` 里时不再继承 `server` 级的 `add_header`，所以安全头在片段里写全。
- `<SHARE_ROOT>` 是新建的发布目录（例如站点根下的独立子目录），不要覆盖现有站点文件；`.well-known/acme-challenge/` 保持不动。

```nginx
# ---- http {} 级（只加一次）：/pages/index/index 只在带 inviter 或 scene 时由分享页接管 ----
map $args $chein_share_home {
    default 0;
    "~(^|&)(inviter|scene)=" 1;
}

# ---- snippets/chein-share-headers.conf ----
add_header Content-Security-Policy "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' https://chengyin-oss.oss-cn-shanghai.aliyuncs.com; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" always;
add_header Referrer-Policy "no-referrer" always;
add_header X-Content-Type-Options "nosniff" always;
add_header X-Robots-Tag "noindex, nofollow" always;
add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;
add_header Cache-Control "no-cache" always;

# ---- snippets/chein-share-page.conf ----
root <SHARE_ROOT>;
default_type text/html;
charset utf-8;
try_files /index.html =404;
include snippets/chein-share-headers.conf;

# ---- server { ... }（www.chengyinhub.com）里新增 ----
    # App 链接文件：两处地址，同一文件。
    location = /.well-known/apple-app-site-association {
        root <SHARE_ROOT>;
        default_type application/json;
        types { }
        try_files /.well-known/apple-app-site-association =404;
        add_header Cache-Control "max-age=3600" always;
        add_header X-Content-Type-Options "nosniff" always;
    }
    location = /apple-app-site-association {
        root <SHARE_ROOT>;
        default_type application/json;
        types { }
        try_files /.well-known/apple-app-site-association =404;
        add_header Cache-Control "max-age=3600" always;
        add_header X-Content-Type-Options "nosniff" always;
    }

    # 分享页静态资源。
    location ^~ /_share/ {
        root <SHARE_ROOT>;
        try_files $uri =404;
        include snippets/chein-share-headers.conf;
    }

    # App 链接文件声明的路径（与 docs/release/AASA.md 逐条一致）。
    location ^~ /app/ { include snippets/chein-share-page.conf; }
    location = /door { include snippets/chein-share-page.conf; }
    location = /team/join { include snippets/chein-share-page.conf; }
    location = /pages/team/join/index { include snippets/chein-share-page.conf; }
    location = /badge { include snippets/chein-share-page.conf; }
    location = /merchant/team { include snippets/chein-share-page.conf; }
    location ^~ /merchant/public-home/member/ { include snippets/chein-share-page.conf; }
    location ^~ /merchant/public-home/ { include snippets/chein-share-page.conf; }
    location = /catalog { include snippets/chein-share-page.conf; }
    location = /catalog/list { include snippets/chein-share-page.conf; }
    location = /catalog/filters { include snippets/chein-share-page.conf; }
    location = /catalog/info { include snippets/chein-share-page.conf; }
    location = /pages/activity/detail/index { include snippets/chein-share-page.conf; }
    location = /pages/club/detail/index { include snippets/chein-share-page.conf; }
    location = /pages/topic/index/index { include snippets/chein-share-page.conf; }
    location = /pages/templatedetail/templatedetail { include snippets/chein-share-page.conf; }
    location = /pages/square/detail/index { include snippets/chein-share-page.conf; }
    location = /subpackageRoam/poi-detail/index { include snippets/chein-share-page.conf; }
    location = /subpackageRoam/session/index { include snippets/chein-share-page.conf; }
    location = /pages/activity/list/index { include snippets/chein-share-page.conf; }
    location = /pages/userinfo/userinfo { include snippets/chein-share-page.conf; }
    location = /pages/templatedetail/topic-detail/index { include snippets/chein-share-page.conf; }
    location = /subpackageRoam/official-route/index { include snippets/chein-share-page.conf; }
    location = /pages/play/index { include snippets/chein-share-page.conf; }
    location = /pages/activity/official-detail/index { include snippets/chein-share-page.conf; }
    location = /subpackageA/pages/infomationdetail/infomationdetail { include snippets/chein-share-page.conf; }
    location = /subpackageA/pages/video-bounty/index { include snippets/chein-share-page.conf; }
    location = /subpackageMember/market/passes/index { include snippets/chein-share-page.conf; }
    location = /subpackageMember/market/pass/index { include snippets/chein-share-page.conf; }
    location = /subpackageMember/market/gift/index { include snippets/chein-share-page.conf; }
    location = /subpackageMember/market/membership/index { include snippets/chein-share-page.conf; }
    location = /subpackageMember/market/library/index { include snippets/chein-share-page.conf; }
    location = /subpackagePass/reveal/index { include snippets/chein-share-page.conf; }
    location = /subpackageJourney/pages/landing/index { include snippets/chein-share-page.conf; }
    location = /subpackageJourney/pages/seats/index { include snippets/chein-share-page.conf; }
    location = /subpackageJourney/pages/promo/index { include snippets/chein-share-page.conf; }
    location = /subpackageJourney/pages/report/index { include snippets/chein-share-page.conf; }
    location = /subpackageJourney/pages/settle/index { include snippets/chein-share-page.conf; }

    # /pages/index/index：不带 inviter/scene 的裸地址保持现站原样（AASA 也不声明它）。
    location = /pages/index/index {
        error_page 418 = @chein_share_page;
        if ($chein_share_home) { return 418; }
        # <这里原样放现站对 /pages/index/index 的处理；现站若没有专门规则，就照抄现有 location / 的内容>
    }
    location @chein_share_page { include snippets/chein-share-page.conf; }

    # App 会拼、但 App 链接文件未声明的路径（见第 6 节问题）。上线前先确认现站没有用这些地址。
    location = /share { include snippets/chein-share-page.conf; }
    location = /pages/merchant/apply/index { include snippets/chein-share-page.conf; }
    location ^~ /e/ { include snippets/chein-share-page.conf; }
    location ^~ /t/ { include snippets/chein-share-page.conf; }
    location ^~ /g/ { include snippets/chein-share-page.conf; }
```

注：`/app/*` 同时是微信 SDK 的 Universal Link 回调地址（`/app/<微信 AppID>/oauth`）。装了 App 时 iOS 直接交给 App，不会到网页；
没装 App 的人打开时看到落地页。上线前确认现站没有用 `/app/` 前缀。

## 4. 步骤（按顺序）

| # | 做什么 | 怎么查 | 怎么撤 |
|---|---|---|---|
| 1 | 在服务器上 `nginx -T > /root/nginx-before-<日期>.txt` 留底，并备份站点配置文件 | 文件存在、非空；在导出里搜第 3 节每条路径，确认现站没有在用（尤其 `/app/`、`/e/`、`/t/`、`/g/`、`/share`、`/_share/`） | 无需撤 |
| 2 | 填 `config.js`，**两项至少填一项才能上线**（都空时没装 App 的人没有下一步；App Store 上架前用小程序码）：`appStoreUrl`（App Store 地址）、`miniProgramCodeUrl`（如放小程序码图片） | `node --test web/share/tests/*.test.js` 全绿；`config.js` 里两项不都为空 | 还原文件 |
| 3 | 把第 1 节列出的 5 个文件上传到 `<SHARE_ROOT>`（保持 `_share/` 目录结构） | `ls -l <SHARE_ROOT> <SHARE_ROOT>/_share` | 删除 `<SHARE_ROOT>` |
| 4 | 生成 App 链接文件：`APPLE_TEAM_ID=<Team ID> python3 web/share/tools/build_aasa.py --out <SHARE_ROOT>/.well-known/apple-app-site-association`（Team ID 以 Apple Developer 里 App ID Prefix 为准） | 脚本打印「已写入」；`python3 -m json.tool <文件>` 通过；`grep -c __APPLE_TEAM_ID__ <文件>` 为 0 | 删除该文件 |
| 5 | 按第 3 节加 `map`、两个 snippet 和各 `location`；`nginx -t && nginx -s reload` | `nginx -t` 通过；再 `nginx -T` 与第 1 步留底对比，只多出第 3 节内容 | 用第 1 步备份覆盖配置，`nginx -t && nginx -s reload` |
| 6 | 外网验证（见第 5 节） | 全部符合 | 同第 5 步 |
| 7 | 等 Apple CDN 更新（可能约 24 小时）：`curl -sS https://app-site-association.cdn-apple.com/a/v1/www.chengyinhub.com` | 返回内容与第 4 步文件一致 | 删文件后 CDN 也会随之过期 |
| 8 | App 侧最后一步（chein-app，发版通道）：`Config/OwnerValues.xcconfig` 设 `QUESTIFY_SHARE_BASE_URL = https:/$()/www.chengyinhub.com`；Apple Developer 给 `com.chengyinhub.chengyinApp` 打开 Associated Domains 并重新生成描述文件；`Config/Base.xcconfig` 设 `QUESTIFY_ASSOCIATED_DOMAINS = YES` 后归档（与 App 仓 `docs/release/AASA.md` 第 2、3 节一致） | 真机：备忘录里长按 `https://www.chengyinhub.com/pages/topic/index/index?id=<真实 id>` → 出现「在“城瘾”中打开」→ 主题详情；未装 App 的手机打开同一链接看到分享页 | 把这两个值改回空 / `NO` 再发版 |

## 5. 外网验证

```sh
# App 链接文件：200、application/json、没有 Location
curl -sSI https://www.chengyinhub.com/.well-known/apple-app-site-association
curl -sSI https://www.chengyinhub.com/apple-app-site-association
curl -sS  https://www.chengyinhub.com/.well-known/apple-app-site-association | python3 -m json.tool >/dev/null && echo json-ok

# 分享页：200、text/html、带 CSP 与 Referrer-Policy、X-Robots-Tag
curl -sSI 'https://www.chengyinhub.com/pages/topic/index/index?id=1'
curl -sSI 'https://www.chengyinhub.com/_share/core.js'

# 现站不受影响：与第 1 步之前的结果一致
curl -sSI https://www.chengyinhub.com/
curl -sSI https://www.chengyinhub.com/pages/index/index
curl -sS  -o /dev/null -w '%{http_code}\n' https://www.chengyinhub.com/prod-api/api/config/features
```

浏览器里再看：坏 id（`?id=abc`）直接出落地页、网络里没有请求；断网时出「重试」；不存在的 id 出一句「这个内容现在无法查看。」。

## 6. 业主要定的事

见 PR 描述「Open questions」。
