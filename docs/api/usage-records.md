# 同意记录（只读）— `GET /api/compliance/usage-records` · `GET /api/compliance/usage-records/request`

routes-v11 · 2026-12-19 · 分支 `feature/routes-v11-usage-records`

iOS 调用方（chein-app `origin/native/launch-1217`）：`Core/UsageConsentRead.swift`（路由识别、DTO 与分页校验、信封处理），
入口 `App/SettingsView.swift`（设置页「同意记录」，当前注释说明此路由未上线）。

## 开关

`sys_config` `feature.flag.usageRecords`，默认 `false`，经 `POST /api/config/features` 下发为 `usageRecords`。
关时两接口都返回 `{"code":403,"msg":"功能未开放"}`，不查库（iOS：非 200 → `failed`）。

## 鉴权与归属

- 必须登录；未登录 `{"code":401}`。会员只取自登录态。
- 只读 `consent_record` 中 `member_id = 当前会员`、`scene = 'app_launch'`、未限定范围（`scope_type/scope_id` 为空）、
  `doc_type ∈ {privacy_policy, user_service_agreement, privacy, user_agreement}`、`event_type ∈ {AGREE, REVOKE}` 的记录。
- 不返回 `ip_address`。他人记录与不存在的记录同为 `{"code":404}`（iOS → `missing`）。

## 列表 `GET /api/compliance/usage-records[?beforeId=N]`

`beforeId` 可省；给了就必须是无前导零的正整数（否则 `{"code":400}`），只返回 `id < beforeId`。每页最多 50 条，id 倒序。

```json
{"code":200,"data":{
  "accountId": 1001, "scene": "app_launch", "readOnly": true, "nativeMarketBinding": "UNPROVEN",
  "items": [
    {"id": 12, "docType": "privacy_policy", "docVersion": "v2.1", "eventType": "AGREE",
     "requestId": "…", "occurredAt": 1766000000012}
  ],
  "nextBeforeId": null
}}
```

- `occurredAt` 为毫秒时间戳。
- `nextBeforeId`：本页满 50 条且还有更早记录时为本页最后一条的 `id`，否则 `null`。
- `nativeMarketBinding` 恒为 `UNPROVEN`：记录里没有存客户端市场，服务端不声称已绑定。

## 原文 `GET /api/compliance/usage-records/request?requestId=…`

```json
{"code":200,"data":{
  "accountId": 1001, "scene": "app_launch", "readOnly": true, "nativeMarketBinding": "UNPROVEN",
  "record": { "…": "同列表一项" },
  "latestRecordId": 20,
  "document": {"docType": "privacy_policy", "version": "v2.1", "availability": "SOURCE_AVAILABLE",
               "title": "隐私政策", "content": "…", "publishedAt": 1700000000000}
}}
```

- `latestRecordId`：同一协议类型 app_launch 场景下本人最新一条记录的 id（无则 `null`）。
- `document` 来自 `agreement_doc`，按记录的 `docType + docVersion` 精确找；同意记录用 `privacy_policy / user_service_agreement`，
  文档表历史行用 `privacy / user_agreement`，两种都查。`document.docType / version` 原样回记录值（iOS 逐字比对）。
- `availability`：
  - `MISSING` 该类型没有任何文档；
  - `MISMATCH` 有该类型文档但没有这一版本（例如记录 `v2.1`、文档表只有 `v1.0-draft`）；
  - `UNPUBLISHED` 该版本存在但 `status ≠ 1` 或无 `publish_time`；
  - `INCOMPLETE` 已发布但标题或正文为空；
  - `SOURCE_AVAILABLE` 才带 `title / content / publishedAt`（毫秒）。其他状态不带这三个键，不编造原文。
- `requestId` 为空、超过 64 字或含控制字符 → `{"code":400}`。

## 现状提示

`application.yml` 的 `compliance.doc-versions` 写的是 `privacy_policy: v2.1`、`user_service_agreement: v2.2`，
而 `agreement_doc` 种子只有 `v1.0-draft`。上线前若不补对应版本的已发布文档，原文页会如实显示 `MISMATCH`。
