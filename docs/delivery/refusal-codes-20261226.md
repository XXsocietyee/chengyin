# 拒绝原因机器码清单（refusal codes，2026-12-26）

> 只读梳理，本文件不改任何代码。服务端：`chengyin` master `da162c5e`；App：`chein-app` `ui/batch-1222-b34` `c2c59fb38`（只读）。
> 每行标注「代码已读」或「不确定」。未读到的不猜。

## 0. 背景与现状（代码已读）

- 服务端所有错误响应经 `ErrorEnvelope.decorate`（`chengyinhub-common/.../core/domain/ErrorEnvelope.java:35`）补 `errorCode`。调用点没给码时按 `classify`（同文件 `:76`）推断：数字码 401/403/404/400/429/5xx 直接对应；`code=500` 再看少量短语（售罄/名额已满/库存不足/已抢完 → `SOLD_OUT`，已报名/已注册 → `ALREADY_REGISTERED`，过于频繁 → `RATE_LIMITED`，请先登录 → `AUTH_EXPIRED`）；其余落 `BUSINESS_REJECTED`。
- 所以「只有中文句子」的拒绝今天下发的是推断码 `BUSINESS_REJECTED`（或 `VALIDATION_FAILED`/`CONFLICT`/`NOT_FOUND`/`FORBIDDEN`）。这些码说明类别，不说明原因，App 无法据此选出具体英文句子。下文「现有 errorCode」一列写「无（推断 X）」即指这种情况。
- 已有的领域码（不在 `ErrorCode` 枚举里，由调用点直接 `put("errorCode", …)` 或 `ServiceException.detailMessage` 经 `BaseController.codedServiceException`（`chengyinhub-common/.../core/controller/BaseController.java:148`）下发）原样保留，`decorate` 不覆盖。
- App 侧：`Core/BackendErrorCatalog.swift` 是唯一的通用码→英文表（`codes` 约 150 条、`messages` 约 30 条中文原句），但只有少数页面调用它；多数服务自行把错误映射成本地 key 或通用失败句。

（正文施工中，下文逐节补齐。）
