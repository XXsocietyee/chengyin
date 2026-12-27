# 俱乐部聚会 · 到场签到 / 亲临现场印章 / 勋章

Bet ③ club loop。原型:`proto/pages/zz-bets-clubs/event.js` 的 `meetup-checkin` 页
(状态 `normal` / `near` / `checked` / `early` / `no-location` / `no-app` / `leader`)及活动页 `host` 的「现场签到 · 领队」。

- 功能开关:`feature.flag.clubMeetupCheckin`(短键 `clubMeetupCheckin`,由 `POST /api/config/features` 下发)。
  **默认关**(sys_config 无该行 = 关);关时下面 4 个接口一律 `code=404`,不读不写任何业务数据。
- 登录:全部需要登录(App 登录态,服务端取 `getAppUserId()`;请求体里的 memberId 一律忽略)。
- 时间:所有时间字段是 UTC ISO-8601(以 `Z` 结尾),并附 `...Ms` 毫秒时间戳;响应带 `timezone: "UTC"`(说的是这些字段的格式,**不变**)。
- 活动时区:`stamp.eventTimezone`、领队视图的 `eventTimezone`、`/medals/my` 每枚印章的 `eventTimezone` 是**这场活动自己的** IANA 时区
  (活动列 `cms_activity.timezone` → 所属系列 `club_event_series.timezone` → `null`),与 RSVP/日历同一口径(`ClubEventZone.resolve`)。
  `null` = 没有声明,客户端按设备时区显示 UTC 时间。国内系列场次给 `Asia/Shanghai`,国内单场给 `null`。签到窗口、团码过期与距离规则都按绝对时刻算,与时区无关。
- 失败:`code` 为 HTTP 语义码(400/403/404/409),`msg` 为中文提示,`data.errorCode` 为稳定错误码(客户端按它切页面状态)。

## 规则

| 规则 | 取值 |
| --- | --- |
| 适用场次 | `cms_activity.club_id` 非空、`del_flag=0`、`cancel_time` 为空、`status=1`(审核通过) |
| 谁能签到 | 本场领队(`ClubEventLeadResolver`)或本场已支付且报名成功(`cms_registration owner_type=2, payment_status=2, registration_status=2`)。与 `/api/club/lead/arrive` 同一口径 |
| 时间窗 | 开始前 30 分钟 ~ 结束时间;没有结束时间时 = 开始后 4 小时。`club_lead_state.status=3`(已结算)也视为结束 |
| 距离 | 集合点 = `cms_activity.longitude/latitude`(GCJ-02)换算为 WGS-84;客户端点按 `coordSystem` 换算为 WGS-84;半径 200 米 |
| 坐标系 | 客户端必须传 `coordSystem`:`WGS84` 或 `GCJ02`(小程序 `wx.getLocation({type:'gcj02'})` 传 `GCJ02`;iOS CoreLocation / 海外 Android 传 `WGS84`)。其它值(含 BD09)拒绝 |
| 定位精度 | `accuracyM` 可选;> 200 米拒绝(无法判断是否在 200 米内) |
| 隐私 | 坐标只在本次请求内存里算距离,**不落库、不存轨迹**;只落整数米数 `distance_m` 与方式 `method` |
| 印章 | 签到成功即一枚「亲临现场 / Attended in person」印章(= 这条到场事实)。重复签到返回同一枚 |
| 到场勋章 | 铜 1 / 银 10 / 金 25 / 铂金 50 次有效到场(俱乐部活动、未删除、最新到场更正不是「未到」;含旧 `/arrive` 记录) |
| 领队勋章 | 铜 3 / 银 10 / 金 30 场;一场算「带过」= 本人是该场领队且**除本人外**至少 3 人有效到场 |
| 勋章 | 计数派生,达到即幂等写入 `player_badge`(徽章墙读这张表),不可转赠/交易,分享不发任何奖励 |

## POST /api/club/lead/checkin — 定位签到

原型:`near` 点「签到」→ 全屏印章 `ck-stamp`;`normal`(太远)/`early`/`no-location` 由错误码驱动。

请求:
```json
{ "activityId": 100, "lng": 121.4901, "lat": 31.2421, "coordSystem": "GCJ02", "accuracyM": 18 }
```

成功(首次):
```json
{ "code": 200, "msg": "操作成功", "data": {
  "activityId": 100, "checkedIn": true, "alreadyCheckedIn": false,
  "method": "SELF_GPS", "distanceM": 37, "radiusM": 200,
  "checkedInAt": "2026-12-20T11:31:02Z", "checkedInAtMs": 1766230262000, "timezone": "UTC",
  "stamp": { "title": "亲临现场", "titleEn": "Attended in person", "eventName": "外滩夜行 · 周五夜游",
             "clubId": 5, "clubName": "外滩夜行俱乐部", "city": "上海", "eventStartAt": "2026-12-20T11:30:00Z",
             "eventTimezone": "Asia/Shanghai" },
  "inPerson": { "count": 7, "unit": "次", "levels": [
      { "code": "CLUB_INPERSON_BRONZE", "name": "亲临现场 · 铜章", "tier": "BRONZE", "threshold": 1, "unlocked": true },
      { "code": "CLUB_INPERSON_SILVER", "name": "亲临现场 · 银章", "tier": "SILVER", "threshold": 10, "unlocked": false },
      { "code": "CLUB_INPERSON_GOLD", "name": "亲临现场 · 金章", "tier": "GOLD", "threshold": 25, "unlocked": false },
      { "code": "CLUB_INPERSON_PLATINUM", "name": "亲临现场 · 铂金章", "tier": "PLATINUM", "threshold": 50, "unlocked": false } ],
    "currentCode": "CLUB_INPERSON_BRONZE", "nextCode": "CLUB_INPERSON_SILVER", "remainingToNext": 3 },
  "newlyUnlocked": [] } }
```
原型文案「第 7 次亲临现场 · 再来 3 次升银章」= `inPerson.count` + `remainingToNext`。

幂等:本人本场已有到场事实(任何方式,包括旧 `/arrive`)时,直接返回那一条(`alreadyCheckedIn: true`,时间/方式/距离都是原值),
不再校验位置、不写库、不重复发勋章。并发重复请求靠 `club_lead_checkin` 唯一键 `(activity_id, member_id)` 收敛到同一条。

错误码:

| errorCode | code | 场景 / 原型状态 |
| --- | --- | --- |
| `CHECKIN_NOT_CLUB_EVENT` | 404 | 场次不存在或不是俱乐部活动 |
| `CHECKIN_EVENT_UNAVAILABLE` | 400 | 已取消、已删除、未审核通过 |
| `CHECKIN_NOT_ELIGIBLE` | 403 | 不是本场领队也没有已付报名 |
| `CHECKIN_TIME_NOT_CONFIGURED` | 400 | 开始时间缺失或结束早于开始 |
| `CHECKIN_TOO_EARLY` | 400 | `early`;`data.opensAt` / `opensAtMs` 给按钮「19:00 开放签到」 |
| `CHECKIN_CLOSED` | 400 | 已过结束时间(或开始 +4h)或本场已结算 |
| `CHECKIN_COORD_SYSTEM_UNSUPPORTED` | 400 | `coordSystem` 缺失/未知/BD09 |
| `CHECKIN_LOCATION_INVALID` | 400 | 坐标缺失/非数/越界(`no-location` 走客户端权限分支,不发请求) |
| `CHECKIN_LOCATION_INACCURATE` | 400 | `accuracyM` > 200 |
| `CHECKIN_MEETING_POINT_MISSING` | 400 | 活动没有集合点坐标 |
| `CHECKIN_TOO_FAR` | 400 | `normal`;`data.distanceM`(整数米)、`data.radiusM=200`,用于「距集合点 1.2 公里」 |
| `CHECKIN_NOT_RECORDED` | 409 | 写入 0 行(重试即可) |

## POST /api/club/lead/checkin/code — 团码签到

原型:`leader` 页「出示团码 · 帮没网的人签到」;成员没信号/定位失败时输入领队给的 6 位码。

请求:`{ "activityId": 100, "code": "K7Q3MZ" }`(大小写、空格、`-` 都可)。

成功响应同上,`method: "GROUP_CODE"`,`distanceM: null`。资格、时间窗、已结算判断与定位签到完全相同;
**拿到码的非报名者也不能签到**。幂等同上。

额外错误码:`CHECKIN_CODE_INVALID`(400)— 码不对、未签发或已过期(过期 = 本场签到窗口结束)。

## POST /api/club/lead/checkin/leader — 领队签到视图(+ 换发团码)

原型:`meetup-checkin?state=leader`(已签到 / 回复我去 / 还没到、领队勋章、已签到名单、出示团码)。

权限:本场领队(`ClubEventLeadResolver`:EVENT_LEAD 委派 > 俱乐部主理人 > 活动创建者)或该俱乐部管理员
(`IClubMemberService.canGovernClub`)。其他人(含本场普通成员)`403 CHECKIN_LEADER_ONLY`,不返回名单、不签发码。

请求:`{ "activityId": 100, "issueCode": true }`(`issueCode` 省略/false 时只读)。

响应:
```json
{ "code": 200, "data": {
  "activityId": 100, "eventName": "外滩夜行 · 周五夜游", "isLeader": true, "timezone": "UTC", "eventTimezone": "Asia/Shanghai",
  "opensAt": "2026-12-20T11:00:00Z", "closesAt": "2026-12-20T13:30:00Z",
  "groupCode": { "code": "K7Q3MZ", "expiresAt": "2026-12-20T13:30:00Z", "expiresAtMs": 1766237400000 },
  "counts": { "checkedIn": 9, "registered": 13, "notYet": 4, "checkedInExcludingLeader": 9, "countsTowardLeaderMedal": true },
  "roster": [ { "memberId": 7, "nickname": "阿柚", "avatar": "https://…", "method": "SELF_GPS",
                "checkedInAt": "2026-12-20T11:12:00Z", "checkedInAtMs": 1766229120000 } ],
  "groupCodeStatus": { "active": true, "expiresAt": "2026-12-20T13:30:00Z" },
  "leaderMedal": { "count": 7, "unit": "场", "levels": [ … CLUB_LEADER_BRONZE/SILVER/GOLD … ],
                   "currentCode": "CLUB_LEADER_BRONZE", "nextCode": "CLUB_LEADER_SILVER", "remainingToNext": 3,
                   "minCheckinsPerEvent": 3 },
  "newlyUnlocked": [] } }
```
- `groupCode` 只在 `issueCode=true` 时出现;**明文只返回这一次**。库里只存 `SHA-256(activityId:code)`,
  再次 `issueCode=true` 即换新码、旧码作废。签发要求场次可用、未过签到窗口、未结算;否则 `CHECKIN_CLOSED` / `CHECKIN_EVENT_UNAVAILABLE`。
- `registered` = 本场已付报名去重人数(不是 RSVP「我去」人数;RSVP 由另一条线提供)。
- `leaderMedal` 是**调用者本人**的领队勋章(管理员看到的是自己的)。
- 签发团码时若本场还没有 `club_lead_state` 行,会按 `/arrive` 同口径建一行(status=1 集合中,领队=本场领队)。

## POST /api/club/lead/medals/my — 我的印章与勋章

原型:`meetup-checkin` 页下方「亲临现场勋章 · N 次」与印章护照。

请求体:无。

响应:
```json
{ "code": 200, "data": {
  "inPerson": { "count": 7, "unit": "次", "levels": [ … ], "currentCode": "CLUB_INPERSON_BRONZE", "nextCode": "CLUB_INPERSON_SILVER", "remainingToNext": 3 },
  "leader": { "count": 0, "unit": "场", "levels": [ … ], "currentCode": null, "nextCode": "CLUB_LEADER_BRONZE", "remainingToNext": 3, "minCheckinsPerEvent": 3 },
  "newlyUnlocked": [],
  "stamps": [ { "activityId": 100, "title": "亲临现场", "titleEn": "Attended in person", "eventName": "外滩夜行 · 周五夜游",
                "clubId": 5, "clubName": "外滩夜行俱乐部", "city": "上海", "method": "SELF_GPS",
                "checkedInAt": "2026-12-20T11:31:02Z", "checkedInAtMs": 1766230262000, "eventStartAt": "2026-12-20T11:30:00Z",
                "eventTimezone": "Asia/Shanghai" } ],
  "timezone": "UTC" } }
```
`stamps` 最近 50 枚,只有本人可读。调用时会把「已达到但还没落库」的等级补发(幂等),`newlyUnlocked` 列出本次新落库的 code。

## 时区示例(洛杉矶俱乐部,`eventTimezone = "America/Los_Angeles"`)

| 当地集合时间 | `eventStartAt` | 签到开放(`opensAt`,开始前 30 分钟) | 客户端显示 |
| --- | --- | --- | --- |
| 冬令时 2027-01-14 19:00 PST(UTC−8) | `2027-01-15T03:00:00Z` | `2027-01-15T02:30:00Z` | 18:30 开放签到 |
| 夏令时 2027-07-14 19:00 PDT(UTC−7) | `2027-07-15T02:00:00Z` | `2027-07-15T01:30:00Z` | 18:30 开放签到 |

## 表与字段(迁移 `chengyinhub-admin/sql/migration_20261219_club_loop_checkin.sql`)

不建新表。

| 表 | 改动 | 说明 |
| --- | --- | --- |
| `club_lead_checkin` | `+ method VARCHAR(16) NULL`、`+ distance_m INT NULL`、`+ INDEX (member_id, activity_id)` | 唯一到场事实不变;`method` = `SELF_GPS` / `GROUP_CODE`,NULL = 旧 `/arrive` 行 |
| `club_lead_state` | `+ checkin_code_hash CHAR(64) NULL`、`+ checkin_code_expires_at DATETIME NULL` | 团码哈希与失效时间,一场一码 |
| `growth_badge` | 7 行字典(`CLUB_INPERSON_BRONZE/SILVER/GOLD/PLATINUM`、`CLUB_LEADER_BRONZE/SILVER/GOLD`),`status='1'` | 开功能时运营改为 `'0'` 才上徽章墙 |
| `player_badge` | 不改结构;发放行 `source_type=6`(俱乐部)、`source_id=0` | 唯一键 `(member_id, badge_code, source_id)` 保证不重复 |

回滚语句见迁移文件头。
