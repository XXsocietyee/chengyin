# 地图公开图层 — `POST /api/map/public-layers`

routes-v11 · 2026-12-19 · 分支 `feature/routes-v11-map-public-layers`

iOS 调用方（chein-app `origin/native/launch-1217`）：`Core/MapPublicLayerAdapter.swift`（请求体、边界、逐层 `accept()` 校验、
`readyItems / withheld`）、`Core/MapPublicLayerService.swift`（请求、信封解包、`MapPublicLayerReadRoute` 精确识别）、
`App/MapPublicLayerSectionView.swift`。

## 开关与鉴权

- `sys_config` `feature.flag.mapPublicLayers`，默认 `false`，经 `POST /api/config/features` 下发为 `mapPublicLayers`。
  关时 `{"code":403,"msg":"功能未开放"}`，不查库。
- 必须登录（iOS 只在登录后的独立授权下调用）；未登录 `{"code":401}`。只读，无写操作；返回内容对所有登录用户相同。
- IP 限流 60 次 / 分钟（`@RateLimiter`）。

## 请求（`Content-Type: application/json`）

```json
{"datum":"GCJ-02","minLat":31.2,"maxLat":31.24,"minLng":121.45,"maxLng":121.49,"limit":20,"layers":["store","roam_poi"],"cursor":"store:4"}
```

与 iOS `MapPublicLayerAdapter.open` 同一校验，不合即 `{"code":400}`：

- 只允许上述 8 个键；`datum` 必须为 `GCJ-02`。
- 纬度 `[-90, 90]`、经度 `[-180, 180]`、最多 8 位小数；`minLat ≤ maxLat`、`minLng ≤ maxLng`；面积 ≤ 1 平方度。
- `limit` 为 1–50 的整数。
- `layers` 1–5 个、不重复，取自 `roam_poi / store / activity / theme / story_node`。
- `cursor` 可省；给了必须是上一页返回的 `store:<id>`，且 `layers` 含 `store`。

## 响应 `data`

```json
{
  "datum": "GCJ-02",
  "aggregatedQueryEnabled": false,
  "layers": [
    {"sourceType":"store","status":"OK","reason":null,"capabilities":{"read":true},
     "items":[{"sourceType":"store","sourceId":3,"name":"城瘾咖啡","latitude":"31.22","longitude":"121.47123",
               "visibilityVersion":"2026-12-19T10:00:00","visualState":"open","businessStatus":1,
               "actions":["navigate"],"address":"某路 1 号","summary":"…"}]},
    {"sourceType":"roam_poi","status":"UNAVAILABLE","reason":"VISIBILITY_VERSION_ABSENT","capabilities":{"read":false},"items":[]}
  ],
  "nextCursor": null
}
```

- `layers` 与请求同序、同数量。
- `nextCursor`：store 图层本页满 `limit` 且还有更多时为 `store:<本页最后一家 id>`，否则 `null`（iOS 视为完整）。

### store（已接）

来自 `mms_merchant`：`status = 1`（审核通过）、`account_status = 1`、`del_flag = 0`、`location_verified ∈ {1 商家选点, 2 地址反查}`、
坐标在包围盒内、店名非空、有 `update_time` 或 `create_time`。按 id 升序 keyset 分页。

| 字段 | 来源 |
|---|---|
| `sourceId` | `mms_merchant.id` |
| `latitude / longitude` | `location_lat / location_lng`，十进制字符串，去尾零 |
| `visibilityVersion` | `coalesce(update_time, create_time)`，`yyyy-MM-dd'T'HH:mm:ss`；两者都空的行不返回（不拿默认值冒充） |
| `visualState` / `businessStatus` | `business_status` 1 → `open` / 1；0 → `closed` / 0 |
| `actions` | 恒为 `["navigate"]`；从不含 `register` |
| `address` / `summary` | `address` / `slogan`，空则不带键 |

不出电话、营业执照、会员号。

### 未接的图层（如实 `UNAVAILABLE`，`items: []`，`capabilities.read: false`）

| sourceType | reason | 原因 |
|---|---|---|
| `roam_poi` | `VISIBILITY_VERSION_ABSENT` | `roam_poi` 表没有更新时间 / 版本列，给不出 iOS 要求的正整数可见性版本；iOS 明确禁止用 1 或其他默认值冒充 |
| `activity` | `SOURCE_NOT_SERVED` | 本批未接 |
| `theme` | `SOURCE_NOT_SERVED` | 需要服务端公开读能力判定（iOS 要求 `capabilities.read` 显式为真），本批未接 |
| `story_node` | `SOURCE_NOT_SERVED` | 同上，且需显式 `topicId / chapterId` |

接 `roam_poi` 需要先给 `roam_poi` 加可维护的版本列（新迁移 + 所有写入口维护），属于后续工作。
