# 常客(Local Legend)接口

原型:`proto/pages/zz-bets-clubs/legend.js` 的 `station-legend` 页(状态 normal / legend / merchant / place / new / none / opted-out)和 `poi-detail` 上的常客行「常客 · 小鹿 / 你：4 次 · 常客：9 次 · 近 90 天」。

规则:近 90 天在某个地点到访**天数**最多的玩家就是这里的常客。每天最多算一次,快慢、停留多久都不影响。90 天前的到访会自动移出。

## 功能闸

`feature.flag.localLegend`。只有值严格为 `true` 时开启,没有这一行、值不是 `true` 或读取失败都算关闭。迁移不写这一行。

- 关闭时下面每个端点都返回 `code: 404`(`常客功能暂未开放`),不读任何数据。
- 关闭时夜间任务 `localLegendTask` 什么都不做。
- `POST /api/config/features` 会下发 `localLegend: true|false`,客户端据此决定是否显示入口。

## 地点与到访来源

| placeType | placeId | 计入的到访 |
|---|---|---|
| `STATION` | `roam_poi.id`(城市据点,地标或商家据点) | 这个据点的 `roam_shop_visit` 行(`source_type=1`) |
| `MERCHANT` | `mms_merchant.id` | 该商家名下所有 `type=2` 据点的 `roam_shop_visit` 行;同一天去两家分店只算一天 |

**为什么用 `roam_shop_visit`。** 这些行只由 `POST /api/roam/shop/visit` 写入。写入前服务端会检查位置授权(`locationConsent`)、只认已过审的上架据点,并用据点在库里的真实坐标做到点校验(半径 + GPS 容差)。每次漫游会话、每个据点只写一行。所以「不同到访日」就是一个可信的到访计数。

**没有采用的来源:**

- `play_arrive_guard_log`:只有在 `play.arrive.location_guard.mode` 为 shadow 或 enforce 时才写,默认关闭时一行都不写。它的 `node_id` 是主题节点(`cms_topic_node`),不是城市据点。
- `member_visited_poi`、`roam_poi_found`、`roam_poi_reward_log`:每人每地点只有一行(只记首次),不能计次数。
- 商家核销记录:这是交易事实。把它变成公开榜单会暴露玩家的消费记录,而且按 CONTEXT.md,核销和玩家自助记录不能互相推导。
- `roam_shop_visit.source_type=2`(`cms_registration_merchant`):这是主题报名记录,不是长期存在的店。v1 不计入。

**这个来源的限制:**

- 只统计漫游(roam)里的探店打卡,不统计主题玩法里的节点到达。
- 定位保留策略擦除原始行(`source_id` 置空)或会话被删除后,这些到访不再计入,删除位置历史会同时影响常客榜。
- 一个会话跨午夜时只算一行,所以只计入一天。

**到访日的时区:** `Asia/Shanghai`(UTC+8)。`visited_at` 是 DATETIME 墙钟,连接串是 `serverTimezone=GMT+8`,到访日直接取它的日期部分。所有响应都带 `timezone: "Asia/Shanghai"`,日期用 `yyyy-MM-dd`,`computedAt` 用 epoch 毫秒。v1 中国以外的地点也按 UTC+8 切日。

## 计算方式

- **快照榜**(`local_legend_board`):`localLegendTask` 每天 03:30 重算,04:30、05:30 两次只补当天没算完的地点。窗口是截至昨天的 90 个整日 `[今天-90, 今天)`,每个地点保留前 20 名。
- **排名:** 先比不同到访日数,多的在前;天数相同时比最后计入日,更早的在前(也就是更早达到这个天数的人在前);再相同时按 `member_id` 升序,保证结果确定。
- **不计入的人:** 已退出的成员和已注销的成员(`ums_member.del_flag<>0`)。重新加入的成员只计入加入当天及以后的到访。
- **「你自己」**实时计算,窗口是含今天在内的 90 天 `[今天-89, 今天]`,所以白天你的次数可能比榜单先更新。
- **重跑:** 每个地点在自己的事务里先删后插,重跑结果相同。每轮每类地点最多处理 3000 个,单个地点失败不影响其它地点。

## 端点

所有端点都是 `POST`,需要登录(小程序 / App 的 JWT),返回 `AjaxResult`。处理顺序固定:先检查功能闸(关闭返回 404),再检查登录(未登录返回 401)。

### POST /api/legend/place

常客页,对应原型 `station-legend` 的全部状态。

请求:

```json
{ "placeType": "STATION", "placeId": 12 }
```

响应 `data`:

```json
{
  "placeType": "STATION", "placeId": 12, "name": "老建筑咖啡", "coverImg": "https://…",
  "windowDays": 90, "timezone": "Asia/Shanghai", "today": "2026-12-19",
  "state": "LEGEND",
  "dataDays": 34, "newPlace": true,
  "computedForDate": "2026-12-19", "computedAt": 1797622200000,
  "legend": { "rank": 1, "memberId": 3, "nickname": "小鹿", "avatar": "https://…", "visitDays": 9, "lastVisitDay": "2026-12-17", "me": false },
  "board": [
    { "rank": 1, "memberId": 3, "nickname": "小鹿", "avatar": "…", "visitDays": 9, "lastVisitDay": "2026-12-17", "me": false },
    { "rank": 2, "memberId": 11, "nickname": "探索者", "avatar": "…", "visitDays": 4, "lastVisitDay": "2026-12-18", "me": true }
  ],
  "visitorCount": 42,
  "me": { "visitDays": 4, "rank": 2, "isLegend": false, "optedOut": false, "visitsToBecomeLegend": 6 },
  "weeks": { "me": [0,0,1,0,0,0,1,0,0,1,0,0,1], "rival": [1,0,1,1,0,1,0,1,1,0,1,1,1], "rivalRole": "LEGEND" },
  "perk": { "text": "每月一杯手冲", "monthlyLimit": 1, "merchantName": "老建筑咖啡", "eligible": false },
  "canManagePerk": false
}
```

各状态在原型里的对应:

| 原型状态 | 响应 |
|---|---|
| normal | `state=LEGEND`,显示条形图、13 周图和「再来 `visitsToBecomeLegend` 次」 |
| legend | `state=YOU_ARE_LEGEND`。`weeks.rival` 是第二名,`rivalRole=SECOND`;`perk.eligible=true` |
| none | `state=NO_LEGEND`,`board=[]`,`legend=null` |
| new | `newPlace=true`,`dataDays<90`。横幅「这个据点开放 N 天」 |
| place | 地标据点:`perk=null`,`canManagePerk=false` |
| merchant | `canManagePerk=true`。显示福利编辑入口和 `visitorCount`(「近 90 天到店 N 人」) |
| opted-out | `me.optedOut=true`。`me.visitDays` 仍是自己的原始次数,`visitsToBecomeLegend=null`,自己不在 `board` 里 |

- `weeks.*` 固定 13 个数,下标 0 是最早的一周,12 是以今天结尾的这 7 天。
- 读榜时会立即滤掉此刻已退出或已注销的人,剩下的名次重新从 1 排。
- `dataDays` 从据点的 `create_time` 开始算;商家取名下最早的据点。取不到时按 90 处理。

错误:

| code | 情况 |
|---|---|
| 404 | 功能闸关闭;或地点不存在、已下线、未过审,或所属商家已停用 |
| 401 | 未登录 |
| 400 | `placeType` 不是 `STATION` / `MERCHANT`;或缺少 `placeId` |

### POST /api/legend/row

据点卡上的紧凑常客行,对应 `poi-detail` 里「常客 · 小鹿 / 你：4 次 · 常客：9 次 · 近 90 天」。

请求同 `/place`。响应 `data`:

```json
{ "placeType": "STATION", "placeId": 12, "windowDays": 90,
  "legendNickname": "小鹿", "legendVisitDays": 9, "myVisitDays": 4, "isLegend": false, "optedOut": false }
```

还没有常客时 `legendNickname=null`、`legendVisitDays=0`。错误码同 `/place`。

### POST /api/legend/opt-out

本人退出常客榜,对应原型「… → 退出常客榜」确认框。请求体为空。退出后立即从所有榜单上隐藏,下次重算时不再计入。

响应:`{ "optedOut": true }`。幂等,可重复调用。

### POST /api/legend/opt-in

本人重新加入,对应 opted-out 状态的「重新加入」。请求体为空。只计入加入当天(Asia/Shanghai)及以后的到访。从没退出过的人调用不会有任何变化。

响应:`{ "optedOut": false, "countedFrom": "2026-12-19", "timezone": "Asia/Shanghai" }`。从没退出过时 `countedFrom` 为 `null`。幂等。

### POST /api/legend/perk/save

商家保存常客福利,对应 `lg-perk` 表单。

请求:

```json
{ "placeType": "STATION", "placeId": 12, "text": "每月一杯手冲", "monthlyLimit": 1 }
```

- `monthlyLimit` 取 1–10;传 `null` 或省略表示不限。
- **身份:** 必须是商家主账号,或拥有 `merchant:marketing:write` 权限的店员,通过 `IMerchantAccessService.require` 校验。
- **归属:** `STATION` 要求 `roam_poi.type=2` 且 `merchant_id` 等于当前商家;`MERCHANT` 要求 `placeId` 等于当前商家 id。不满足时一律返回 403,不透露这个地点是否存在。
- **文本:** 去掉首尾空白后为 1–40 字。不能含有要求分享、转发、好评、拉新、关注的字样(例如 分享、转发、朋友圈、好评、点评、小红书、邀请、集赞、关注、share、review…),然后再过 `IWxContentSecurityService.checkText`。
- 福利由商家自己提供和兑现,平台不结算、不收费。常客换人后,福利自动给新的常客。

响应:`{ "placeType": "STATION", "placeId": 12, "text": "每月一杯手冲", "monthlyLimit": 1 }`。

幂等:每个地点只有一条福利(唯一键 `place_type, place_id`),重复保存会覆盖。

错误:

| code | 情况 |
|---|---|
| 403 | 不是商家或店员;或不是这个地点的商家 |
| 400 | 文本为空或太长;要求分享;没通过内容安全;`monthlyLimit` 越界 |
| 404 | 功能闸关闭 |

### POST /api/legend/perk/remove

商家移除福利。请求 `{ "placeType": "STATION", "placeId": 12 }`。身份和归属校验同 `/perk/save`。更新语句的 WHERE 带 `merchant_id`。

响应:`{ "removed": true }`;本来就没有生效的福利时为 `false`。幂等。

## 表

| 表 | 用途 |
|---|---|
| `local_legend_board` | 夜间快照榜。唯一键 `(place_type, place_id, rank_no)`,每个地点前 20 名 |
| `local_legend_perk` | 商家福利。唯一键 `(place_type, place_id)`,`status` 1 生效 / 0 已移除 |
| `local_legend_preference` | 本人退出 / 重新加入。主键 `member_id`,没有行等于参与 |

迁移 `migration_20261219_club_loop_legend.sql` 还在 `roam_shop_visit` 上加了索引 `idx_source_time (source_type, source_id, visited_at)`,并在 `sys_job` 注册 `localLegendTask.run()`(cron `0 30 3,4,5 * * ?`)。回滚语句见迁移文件头。

## 未做 / 待定

- 常客卡二维码和到店兑现记录(「本月已兑换 1 次」)。v1 只展示福利,由商家线下兑现,不记录兑现。
- 福利目前不需要平台审核,只做机审和关键词拦截。是否要人工审核待产品确认。
- 中国以外的地点按当地时区切日。
- 主题玩法里的节点到达是否计入(需要一个始终写入的到达事实)。
