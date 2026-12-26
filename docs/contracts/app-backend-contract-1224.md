# App ↔ 后端接口契约（wave-1224 K2）
来源：chein-app `origin/ui/preview-1220`（Core/*.swift 中全部 `api/...` 路径字面量，插值归一为 `{}`）对照 chengyin `master` 全部 `@*Mapping`（含类级前缀，路径变量归一为 `{}`）。脚本化提取，全部为静态分析，未连任何库或线上环境。
- App 引用的不同路径：1538；后端已存在：**944**；后端不存在：**478**；仅作拼接前缀（以 `/` 结尾）：103
- 注意：App 的 `ChinaReviewedRouteCapability.swift` 是路由白名单，列入不代表已接线；不存在的路由在 App 里由 `refuseUnwiredChinaProduction` 拒发或回落到本地/合成行为。

## 1. 已核对的核心契约（有 MockMvc / JSON 线形测试）

| 接口 | 方法/编码 | 请求字段 | 成功响应（App 解码要求） | 失败/错误码 → App 状态 | 测试 |
|---|---|---|---|---|---|
| `/api/login/phone` | POST multipart | phone(`^1\d{10}$`), code(6 位) | `code:200`(数字), `token`(非空 ASCII), `data{id:数字>0,nickname,avatar,role,userType:数字}` | `code:500,msg:"验证码错误或已过期"` → codeRejected；其它 500 → businessCode | AppAuthWireContractTest |
| `/api/sms/send` | POST multipart | phone | `code:200` | `code:500` + **`errorCode`**：SMS_RATE_LIMITED→rateLimited，SMS_DAILY_LIMIT→smsDailyLimit，SMS_INTL_NOT_CONFIGURED→smsRegionUnavailable；另有 SMS_INVALID_PHONE / SMS_NOT_CONFIGURED / SMS_SEND_FAILED（App 走通用失败） | AppAuthWireContractTest |
| `/api/userInfo` | POST 无 body，Header `Authorization: <token>` | — | `code:200`, `appUser{userId:数字>0,nickName,avatar,userType,`**`role`**`}`；role ∉ {player,club,merchant} 时 App 判为 malformed | `code:401`/HTTP 401 → unauthorized | AppAuthWireContractTest |
| `/api/login/apple` | POST multipart | identityToken, givenName?, familyName? | 同 login/phone | 未配置/校验失败 → `code:500` | AppAuthWireContractTest |
| `/api/login/wechat/app` | POST multipart | code | 同 login/phone（+linkedMiniProgram 仅展示） | `code:500` | 既有 ApiLoginControllerHttpContractTest |
| `/api/logout` | POST, Authorization | — | `code:200` | — | AppAuthWireContractTest |
| `/api/activity/list` | POST multipart | is_my, pageNum, pageSize, keyword? | `code:200`, `rows[]` 或 `data{rows,total}`；行：`id` 数字>0、`name` 字符串（必填）、`minAmout`(拼写如此)数字、`startDate/endDate` 字符串 `yyyy-MM-dd HH:mm:ss`、lat/lng/distance 字符串或数字、`sysCategoryList[].categoryName`、`isLiked` 0/1/2 | `code:401` → unauthorized | AppActivityListWireContractTest |
| `/api/activity/info` | POST multipart | id | `code:200`, `data` 为 null → 活动不存在；`errorCode:"ACTIVITY_CANCELLED"` → 已取消 | — | （App 侧解码已有测试） |
| `/api/team/info` | POST JSON | teamId 或 inviteCode | `code:200`, `data{team,members,joined,leader,seats,invite,viewer}`；**成员**另有 `session`。邀请预览（非成员凭有效邀请码）的 `team` 只有 `id,title,status,joinMode,joinedCount,maxMembers,activityId`；`activityId` = 场次队伍（ownerType 2）的 ownerId，否则 null。**成员**看到完整 `team`，外加 `session{activityId,name,startDate,placeName}`：`startDate` 与 `/api/team/nearby` 的 `startDate` 同名同格式（`yyyy-MM-dd HH:mm:ss`，Asia/Shanghai），`placeName` = 场次 `address_name`；不回完整地址、坐标、价格。非场次队伍、场次缺失/已删或读取失败时 `session:null`，其余照旧。非成员没有 `session` 键 | 非成员无邀请码 / 邀请失效 → `code:500,errorCode:"TEAM_INFO_REFUSED"`（不变） | PlayTeamServiceImplTest, ApiPlayTeamInfoRefusalTest |
| `/api/im/conversations` | POST | — | `code:200`, `data[]`；行：`conversationId,type,lastMsgType,lastMsgText,lastMsgAt,`**`lastMsgSenderId`**`,unread,muted,counterparty,dmRequest`。`lastMsgSenderId` 是生成 `lastMsgType/lastMsgText/lastMsgAt` 的同一条最新可见消息的发送者；无可见消息、发送者缺失或 ≤0（系统、客服）为 null；撤回的消息保留发送者。后台客服会话列表不变 | `code:401` → unauthorized | ImConversationBatchReadTest, ImConversationBatchReadMySqlIT, ImClubConversationBatchMySqlIT |

### 本 PR 的后端增量修复（只加字段，不改既有字段/语义）
1. `SmsVerificationService.SendResult` 增加 `errorCode`，`/api/sms/send` 失败时随包体下发 `errorCode`。此前 App 的 `AuthChannelError.sms(errorCode:)` 永远拿不到值，限流/日上限/海外号码全落到通用 "请求失败"。
2. `/api/userInfo` 的 `appUser` 增加 `role`（只读 token 本人 `ums_member.role`，空则不输出）。此前会话对象不含 role，App `currentAccount` 在未开 fallback 时一律 `malformedResponse`，冷启动恢复会话失败被踢回登录。

### 1224 只读增量（只加键，不改不删既有键）
3. `/api/team/info`：邀请预览的 `team` 加 `activityId`（没票的人凭它去买这一场的票）；成员加顶层 `session{activityId,name,startDate,placeName}`。非成员拿不到 `session`，也仍拿不到邀请码、队长/成员 id、ownerType 与创建时间。
4. `/api/im/conversations`：每行加 `lastMsgSenderId`（规则见上表）。

### 已知但未在后端修的差异
- `/api/login/apple`：App 发 `givenName/familyName`，master 的 `loginApple(String identityToken)` 不接收（被忽略，新账号仍叫默认昵称）。需新增参数，属行为变更，留给 owner。
- `/api/activity/list` 行没有 `clubName/merchantName/statusLabel`；App 已按可选处理（卡片角标为空），不算故障。
- 所有失败均是 HTTP 200 + `code:500`；App 只对 `code==401/429` 和上述 errorCode 有类型化处理。

## 2. App 调用但后端 master 不存在的接口（478 条，按前缀分组）
这些就是 App 功能回落到本地/合成/"暂不可用" 的原因。`(白名单)` 表示仅出现在 ChinaReviewedRouteCapability 等白名单/契约文件中。

<details><summary><code>/api/im</code> — 87</summary>

- `/api/im/appeals` — BusinessRuntimeConfiguration.swift, NativeChannelAppealFlow.swift
- `/api/im/appeals/{}` (白名单) — 
- `/api/im/appeals/{}/evidence` — NativeChannelAppealFlow.swift
- `/api/im/appeals/{}/withdraw` — NativeChannelAppealFlow.swift
- `/api/im/audit-log` — BusinessRuntimeConfiguration.swift, NativeChannelAuditFlow.swift
- `/api/im/chain` (白名单) — 
- `/api/im/chain/close` — BusinessRuntimeConfiguration.swift
- `/api/im/chain/create` — BusinessRuntimeConfiguration.swift
- `/api/im/chain/info` — BusinessRuntimeConfiguration.swift, NativeChannelChain.swift
- `/api/im/chain/join` — BusinessRuntimeConfiguration.swift
- `/api/im/chain/withdraw` — BusinessRuntimeConfiguration.swift
- `/api/im/channel` (白名单) — 
- `/api/im/channel/checkin` — BusinessRuntimeConfiguration.swift
- `/api/im/channel/checkin-rank` — BusinessRuntimeConfiguration.swift
- `/api/im/channel/checkin-request` — BusinessRuntimeConfiguration.swift
- `/api/im/channel/checkin-status` — BusinessRuntimeConfiguration.swift
- `/api/im/device/attempts` — NativePushAttemptRead.swift
- `/api/im/file/delete` (白名单) — 
- `/api/im/file/message` (白名单) — 
- `/api/im/file/message/{}/authorization` — BusinessRuntimeRouteTemplate.swift, IMFileService.swift
- `/api/im/file/message/{}/preview` — BusinessRuntimeRouteTemplate.swift, IMFileService.swift
- `/api/im/file/receipt` — BusinessRuntimeConfiguration.swift, IMFileService.swift
- `/api/im/file/scan` — BusinessRuntimeConfiguration.swift, IMFileService.swift
- `/api/im/file/upload` — BusinessRuntimeConfiguration.swift, IMFileService.swift
- `/api/im/ingame/resolve` — BusinessRuntimeConfiguration.swift, InGameChannels.swift
- `/api/im/ingame/summary` — BusinessRuntimeConfiguration.swift, InGameChannels.swift
- `/api/im/interaction/request` — BusinessRuntimeConfiguration.swift, NativeChannelChain.swift
- `/api/im/members/{}/roles` — NativeChannelRoleFlow.swift
- `/api/im/message` — NativeChannelMessageFinalForward.swift
- `/api/im/message/context` — NativeChannelMessageFinalForward.swift, NativeChannelMessageService.swift
- `/api/im/message/edit` — NativeChannelMessageFinalForward.swift, NativeChannelMessageService.swift
- `/api/im/message/mutations` — NativeChannelMessageFinalForward.swift, NativeChannelMessageService.swift
- `/api/im/message/recall` — NativeChannelMessageFinalForward.swift, NativeChannelMessageService.swift
- `/api/im/message/request` — NativeChannelMessageFinalForward.swift, NativeChannelMessageService.swift
- `/api/im/message/{}/attachment` — NativeChannelAttachmentDescriptorTransport.swift, NativeChannelAttachmentPreviewFlow.swift
- `/api/im/message/{}/revisions` — NativeChannelMessageFinalForward.swift, NativeChannelMessageService.swift
- `/api/im/moderation` (白名单) — 
- `/api/im/moderation/actions` — BusinessRuntimeConfiguration.swift, NativeChannelModerationFlow.swift
- `/api/im/moderation/ban` — BusinessRuntimeConfiguration.swift
- `/api/im/moderation/kick` — BusinessRuntimeConfiguration.swift
- `/api/im/moderation/me` — BusinessRuntimeConfiguration.swift, NativeChannelAppealFlow.swift
- `/api/im/moderation/timeout` — BusinessRuntimeConfiguration.swift
- `/api/im/moderation/{}/revoke` — NativeChannelModerationFlow.swift
- `/api/im/mute-receipt` — BusinessRuntimeConfiguration.swift, IMExpandedService.swift
- `/api/im/mute-state` — BusinessRuntimeConfiguration.swift, IMExpandedService.swift
- `/api/im/notification-requests` (白名单) — 
- `/api/im/notification-requests/{}` (白名单) — 
- `/api/im/notify-log` — NativeChannelNotificationFinalForward.swift, NativeChannelNotificationService.swift
- `/api/im/notify-pref` — NativeChannelNotificationFinalForward.swift, NativeChannelNotificationService.swift
- `/api/im/pin` — NativeChannelMessageFinalForward.swift, NativeChannelMessageService.swift
- `/api/im/pins` — NativeChannelMessageFinalForward.swift, NativeChannelMessageService.swift
- `/api/im/pins/sort` — NativeChannelMessageFinalForward.swift, NativeChannelMessageService.swift
- `/api/im/poll/create-receipt` — BusinessRuntimeConfiguration.swift, GroupPollCoordinator.swift
- `/api/im/read-receipt` — BusinessRuntimeConfiguration.swift, IMExpandedService.swift
- `/api/im/read-state` — BusinessRuntimeConfiguration.swift, IMExpandedService.swift
- `/api/im/roles` — BusinessRuntimeConfiguration.swift, NativeChannelManagementFinalForward.swift
- `/api/im/roles/{}` (白名单) — 
- `/api/im/roles/{}/members` — NativeChannelRoleFlow.swift
- `/api/im/route-share-source` — BusinessRuntimeConfiguration.swift, IMExpandedService.swift
- `/api/im/search` — NativeChannelMessageFinalForward.swift, NativeChannelMessageService.swift
- `/api/im/unpin` — NativeChannelMessageFinalForward.swift, NativeChannelMessageService.swift
- `/api/im/unread-summary` — NativeChannelNotificationFinalForward.swift, NativeChannelNotificationService.swift
- `/api/im/video/delete` (白名单) — 
- `/api/im/video/message` (白名单) — 
- `/api/im/video/message/{}/authorization` — BusinessRuntimeRouteTemplate.swift, IMVideoService.swift
- `/api/im/video/message/{}/preview` — BusinessRuntimeRouteTemplate.swift, IMVideoService.swift
- `/api/im/video/policy` — BusinessRuntimeConfiguration.swift, IMVideoService.swift
- `/api/im/video/receipt` — BusinessRuntimeConfiguration.swift, IMVideoService.swift
- `/api/im/video/upload` — BusinessRuntimeConfiguration.swift, IMVideoService.swift
- `/api/im/voice/delete` (白名单) — 
- `/api/im/voice/message` (白名单) — 
- `/api/im/voice/message/{}` — BusinessRuntimeRouteTemplate.swift, IMVoiceService.swift
- `/api/im/voice/message/{}/authorization` — BusinessRuntimeRouteTemplate.swift, IMVoiceService.swift
- `/api/im/voice/receipt` — BusinessRuntimeConfiguration.swift, IMVoiceService.swift
- `/api/im/voice/upload` — BusinessRuntimeConfiguration.swift, IMVoiceService.swift
- `/api/im/webhook` — NativeWebhookRuntimeRoute.swift
- `/api/im/webhook/context` — NativeWebhookFinalForwardTransport.swift, NativeWebhookScopeProvider.swift
- `/api/im/webhook/endpoints` (白名单) — 
- `/api/im/webhook/endpoints/{}` (白名单) — 
- `/api/im/webhook/endpoints/{}/logs` (白名单) — 
- `/api/im/webhook/endpoints/{}/rotate-token` (白名单) — 
- `/api/im/webhook/subscriptions` (白名单) — 
- `/api/im/webhook/subscriptions/{}` (白名单) — 
- `/api/im/webhook/subscriptions/{}/deliveries` (白名单) — 
- `/api/im/webhook/subscriptions/{}/deliveries/{}/retry` (白名单) — 
- `/api/im/webhook/subscriptions/{}/rotate-secret` (白名单) — 
- `/api/im/webhook/subscriptions/{}/test` (白名单) — 

</details>

<details><summary><code>/api/city-game</code> — 65</summary>

- `/api/city-game/acquisition` — CityAcquisitionService.swift
- `/api/city-game/acquisition/command` — CityGameHTTPService.swift
- `/api/city-game/acquisition/quote/{}` — CityGameHTTPService.swift
- `/api/city-game/acquisition/request/{}` — CityGameHTTPService.swift
- `/api/city-game/acquisition/state` — CityGameHTTPService.swift
- `/api/city-game/acquisition/titles` — CityGameHTTPService.swift
- `/api/city-game/action-budget` — CityActionBudgetScopedTransport.swift
- `/api/city-game/action-budget/command` — CityActionBudgetRecovery.swift, CityGameHTTPService.swift
- `/api/city-game/action-budget/request/{}` — CityActionBudgetReader.swift, CityGameHTTPService.swift
- `/api/city-game/action-budget/state` — CityActionBudgetReader.swift, CityGameHTTPService.swift
- `/api/city-game/arrival-evidence` — CityArrivalEvidenceService.swift
- `/api/city-game/arrival-evidence/command` — CityGameHTTPService.swift
- `/api/city-game/arrival-evidence/evidence/{}` — CityGameHTTPService.swift
- `/api/city-game/arrival-evidence/merchant` — CityGameHTTPService.swift
- `/api/city-game/arrival-evidence/request/{}` — CityGameHTTPService.swift
- `/api/city-game/arrival-evidence/state` — CityGameHTTPService.swift
- `/api/city-game/current` — CityGameHTTPService.swift
- `/api/city-game/dice/audit` — CityGameHTTPService.swift
- `/api/city-game/dice/roll` — CityGameHTTPService.swift
- `/api/city-game/fairness/outing` — CityGameHTTPService.swift
- `/api/city-game/fairness/report` — CityGameHTTPService.swift
- `/api/city-game/game/action` — CityGameHTTPService.swift
- `/api/city-game/game/action/{}` — CityGameHTTPService.swift
- `/api/city-game/game/deltas` — CityGameHTTPService.swift
- `/api/city-game/game/quote` — CityGameHTTPService.swift
- `/api/city-game/game/snapshot` — CityGameHTTPService.swift
- `/api/city-game/merchant/operations` — CityMerchantOperationsService.swift
- `/api/city-game/merchant/operations/availability` — CityGameHTTPService.swift, CityMerchantOperationsService.swift
- `/api/city-game/merchant/operations/intent` — CityMerchantOperationsService.swift
- `/api/city-game/merchant/operations/request/{}` — CityGameHTTPService.swift
- `/api/city-game/neutral-tasks` — CityNeutralTaskService.swift
- `/api/city-game/neutral-tasks/command` — CityGameHTTPService.swift
- `/api/city-game/neutral-tasks/request/{}` — CityGameHTTPService.swift
- `/api/city-game/neutral-tasks/state` — CityGameHTTPService.swift
- `/api/city-game/onsite-tasks` — CityOnsiteTaskService.swift
- `/api/city-game/onsite-tasks/command` — CityGameHTTPService.swift
- `/api/city-game/onsite-tasks/request/{}` — CityGameHTTPService.swift
- `/api/city-game/onsite-tasks/result/{}` — CityGameHTTPService.swift
- `/api/city-game/onsite-tasks/state` — CityGameHTTPService.swift
- `/api/city-game/participation` — CityGameHTTPService.swift
- `/api/city-game/player-rules` — CityGameHTTPService.swift, CityPlayerRulesClient.swift
- `/api/city-game/points` — CityGameHTTPService.swift
- `/api/city-game/season/current` — CityGameHTTPService.swift, CityMonopolyService.swift
- `/api/city-game/season/leaderboard` — CityGameHTTPService.swift, CityMonopolyService.swift
- `/api/city-game/state/deltas` — CityOrderedMapScopedTransport.swift
- `/api/city-game/state/snapshot` — CityCurrentSnapshotReading.swift, CityCurrentSnapshotScopedTransport.swift
- `/api/city-game/task-history` — CityTaskHistoryService.swift
- `/api/city-game/team-participation` — CityParticipationScopedTransport.swift
- `/api/city-game/team-participation/command` — CityGameHTTPService.swift, CityParticipationCommandRecovery.swift
- `/api/city-game/team-participation/invite` — CityGameHTTPService.swift, CityParticipationInvitationReading.swift
- `/api/city-game/team-participation/request/{}` — CityGameHTTPService.swift
- `/api/city-game/team-participation/state` — CityGameHTTPService.swift, CityParticipationStateReading.swift
- `/api/city-game/territory/challenge/command` — CityGameHTTPService.swift, CityMonopolyService.swift
- `/api/city-game/territory/challenge/quote` — CityGameHTTPService.swift, CityMonopolyService.swift
- `/api/city-game/territory/claim/command` — CityGameHTTPService.swift, CityMonopolyService.swift
- `/api/city-game/territory/claim/quote` — CityGameHTTPService.swift, CityMonopolyService.swift
- `/api/city-game/territory/map` — CityGameHTTPService.swift, CityMonopolyService.swift
- `/api/city-game/territory/points` — CityGameHTTPService.swift, CityMonopolyService.swift
- `/api/city-game/territory/property/{}` — CityGameHTTPService.swift, CityMonopolyService.swift
- `/api/city-game/territory/revenue` — CityGameHTTPService.swift, CityMonopolyService.swift
- `/api/city-game/territory/scout` — CityGameHTTPService.swift, CityMonopolyService.swift
- `/api/city-game/territory/shield` — CityGameHTTPService.swift, CityMonopolyService.swift
- `/api/city-game/territory/upgrade/command` — CityGameHTTPService.swift, CityMonopolyService.swift
- `/api/city-game/territory/upgrade/quote` — CityGameHTTPService.swift, CityMonopolyService.swift
- `/api/city-game/{}/request/{}` — CityOriginalReceiptReading.swift

</details>

<details><summary><code>/api/merchant</code> — 34</summary>

- `/api/merchant/authoring/draft-selection/list` — ProjectMerchantDraftSelection.swift
- `/api/merchant/authoring/draft-selection/resolve` — ProjectMerchantDraftSelection.swift
- `/api/merchant/authoring/drafts` — MerchantAuthoringService.swift
- `/api/merchant/authoring/drafts/{}` — MerchantAuthoringService.swift
- `/api/merchant/authoring/environment` — MerchantAuthoringService.swift
- `/api/merchant/authoring/jobs` — MerchantAuthoringService.swift
- `/api/merchant/authoring/jobs/cancel` — MerchantAuthoringService.swift, OfflineIdempotentWriteQueue.swift
- `/api/merchant/authoring/main-line` — MerchantAuthoringService.swift
- `/api/merchant/authoring/player` — MerchantGamePlayerReadGrant.swift
- `/api/merchant/authoring/player/{}/game` — MerchantGamePlayer.swift, MerchantGamePlayerReadGrant.swift
- `/api/merchant/authoring/player/{}/requests/{}` — MerchantGamePlayer.swift, MerchantGamePlayerReadGrant.swift
- `/api/merchant/authoring/public` — MerchantAuthoringService.swift
- `/api/merchant/authoring/releases` — MerchantAuthoringService.swift, OfflineIdempotentWriteQueue.swift
- `/api/merchant/authoring/releases/{}/withdraw` — MerchantAuthoringService.swift
- `/api/merchant/city-node` — TestHostOnlyRouteAdmission.swift
- `/api/merchant/city-value/event/{}/benefit` — CityMerchantValueService.swift
- `/api/merchant/city-value/events` — CityMerchantValueService.swift
- `/api/merchant/city-value/report` — CityMerchantValueService.swift
- `/api/merchant/city-value/result/{}` — CityMerchantValueService.swift
- `/api/merchant/crm/customers` — MerchantEngagementProduction.swift
- `/api/merchant/crm/marketing-consents/result` — MerchantMarketingConsentOriginal.swift
- `/api/merchant/insight` — Adapt2MerchantTopicRoutes.swift, MerchantAndPublishAuthoringAudit.swift
- `/api/merchant/npc/avatar/generate` — MerchantBusinessMutation.swift, MerchantNPCAuthenticatedTransport.swift
- `/api/merchant/npc/avatar/status` — MerchantOperationsService.swift
- `/api/merchant/npc/knowledge-review` — MerchantNPCKnowledgeReviewWriter.swift
- `/api/merchant/npc/knowledge-review/request` — MerchantNPCKnowledgeReviewWriter.swift
- `/api/merchant/npc/voice/revoke` — Adapt2MerchantTopicRoutes.swift, MerchantBusinessMutation.swift
- `/api/merchant/npc/voice/script` — MerchantNPCAuthenticatedTransport.swift, MerchantNPCHTTP.swift
- `/api/merchant/offer-withdrawal/request/current` (白名单) — 
- `/api/merchant/offer-withdrawal/request/result` (白名单) — 
- `/api/merchant/offer-withdrawal/request/withdraw` (白名单) — 
- `/api/merchant/poi/detail` — Adapt2MerchantTopicRoutes.swift, MerchantAndPublishAuthoringAudit.swift
- `/api/merchant/predict` — TestHostOnlyRouteAdmission.swift
- `/api/merchant/shop/apply` — Adapt2MerchantTopicRoutes.swift, MerchantAndPublishAuthoringAudit.swift

</details>

<details><summary><code>/api/friend</code> — 33</summary>

- `/api/friend/accept` — NativeFriendService.swift
- `/api/friend/cancel` — NativeFriendService.swift
- `/api/friend/channel-invite` (白名单) — 
- `/api/friend/channel-invite/batch` — NativeFriendChannelInviteService.swift
- `/api/friend/channel-invite/command` — NativeFriendChannelInviteService.swift
- `/api/friend/channel-invite/landing` — NativeFriendChannelInviteService.swift
- `/api/friend/channel-invite/mine` — NativeFriendChannelInviteService.swift
- `/api/friend/channel-invite/notice` — NativeFriendChannelInviteService.swift
- `/api/friend/channel-invite/picker` — NativeFriendChannelInviteService.swift
- `/api/friend/channel-invite/receipt` — NativeFriendChannelInviteService.swift
- `/api/friend/directory` — NativeFriendDirectoryService.swift
- `/api/friend/directory/detail` — NativeFriendDirectoryService.swift
- `/api/friend/group/delete` — NativeFriendMetadataContracts.swift
- `/api/friend/group/list` — NativeFriendMetadataService.swift
- `/api/friend/group/save` — NativeFriendMetadataContracts.swift
- `/api/friend/list` — NativeFriendService.swift
- `/api/friend/metadata` — NativeFriendMetadataService.swift
- `/api/friend/metadata/receipt` — NativeFriendMetadataService.swift
- `/api/friend/metadata/settle` — NativeFriendMetadataService.swift, OfflineIdempotentWriteQueue.swift
- `/api/friend/progress` — NativeFriendProgressService.swift
- `/api/friend/receipt` — NativeFriendService.swift
- `/api/friend/reject` — NativeFriendService.swift
- `/api/friend/relationship` — NativeFriendRemovalService.swift, NativeFriendService.swift
- `/api/friend/remark` — NativeFriendMetadataContracts.swift
- `/api/friend/removal/receipt` — NativeFriendRemovalService.swift
- `/api/friend/removal/settle` — NativeFriendRemovalService.swift, OfflineIdempotentWriteQueue.swift
- `/api/friend/remove` — NativeFriendRemovalService.swift
- `/api/friend/request` — NativeFriendService.swift
- `/api/friend/requests` — NativeFriendService.swift
- `/api/friend/team-invite` (白名单) — 
- `/api/friend/team-invite/landing` — NativeFriendTeamInviteService.swift
- `/api/friend/team-invite/mine` — NativeFriendTeamInviteService.swift
- `/api/friend/team-invite/picker` — NativeFriendTeamInviteService.swift

</details>

<details><summary><code>/api/club</code> — 27</summary>

- `/api/club/activity/cancel` — ChannelDiscordMessaging.swift, ClubGapClient.swift
- `/api/club/activity/detail` — ChannelDiscordMessaging.swift, ClubGapClient.swift
- `/api/club/activity/join` — ChannelDiscordMessaging.swift, ClubGapClient.swift
- `/api/club/badge/original-receipt` — ClubBadgeManagementModels.swift
- `/api/club/channels` — ChannelDiscordMessaging.swift, ClubDetailTabs.swift
- `/api/club/event-ops/series/original-result` — ClubSeriesOriginalResult.swift
- `/api/club/events` — ChannelDiscordMessaging.swift, ClubGapClient.swift
- `/api/club/events/Checkin` — ChannelDiscordMessaging.swift, ClubGapClient.swift
- `/api/club/events/proxy-enroll` — ChannelDiscordMessaging.swift, ClubGapClient.swift
- `/api/club/events/save` — ChannelDiscordMessaging.swift, ClubGapClient.swift
- `/api/club/group-code` — ChannelDiscordMessaging.swift, ClubGapClient.swift
- `/api/club/group-code/save` — ChannelDiscordMessaging.swift, ClubGapClient.swift
- `/api/club/join-requests/apply` — ChannelDiscordMessaging.swift, ClubGapClient.swift
- `/api/club/lead` — ClubGapClient.swift
- `/api/club/notices` — ChannelDiscordMessaging.swift, ClubGapClient.swift
- `/api/club/notices/send` — ChannelDiscordMessaging.swift, ClubGapClient.swift
- `/api/club/open-settings/welcome-note-receipt` — ClubWelcomeNoteFlow.swift
- `/api/club/post` — ClubGapClient.swift
- `/api/club/post/operation` — ClubGapClient.swift
- `/api/club/post/operation/comment` — ClubGapClient.swift
- `/api/club/post/operation/receipt` — ClubCommunityPendingJournal.swift
- `/api/club/roles` — ClubGapClient.swift
- `/api/club/settings/notify-level` — NativeChannelNotificationFinalForward.swift, NativeChannelNotificationService.swift
- `/api/club/settlements` — ChannelDiscordMessaging.swift
- `/api/club/settlements/export` — ChannelDiscordMessaging.swift, ClubGapClient.swift
- `/api/club/update` (白名单) — 
- `/api/club/workbench` — ChannelDiscordMessaging.swift, ClubGapClient.swift

</details>

<details><summary><code>/api/native</code> — 18</summary>

- `/api/native/blacklist/current` — NativeBlacklistService.swift
- `/api/native/blacklist/list` — NativeBlacklistService.swift
- `/api/native/blacklist/receipt` — NativeBlacklistService.swift
- `/api/native/blacklist/settle` — NativeBlacklistService.swift
- `/api/native/blacklist/unblock` — NativeBlacklistService.swift
- `/api/native/channels/read-through` — NativeChannelService.swift
- `/api/native/device/enroll` — NativeEnrollmentService.swift
- `/api/native/device/enrollment-challenge` — NativeEnrollmentService.swift
- `/api/native/device/revoke` — NativeEnrollmentService.swift
- `/api/native/device/status` — NativeEnrollmentService.swift
- `/api/native/home` — PrivateHomeService.swift
- `/api/native/home/return` — NativeHomeReturnService.swift
- `/api/native/home/return/account` (白名单) — 
- `/api/native/home/return/policy` (白名单) — 
- `/api/native/home/return/receipt` (白名单) — 
- `/api/native/home/return/restore` (白名单) — 
- `/api/native/home/return/runs` (白名单) — 
- `/api/native/home/return/verify` (白名单) — 

</details>

<details><summary><code>/api/workshop</code> — 16</summary>

- `/api/workshop/creator/pending-packages` — RePoint10Routes.swift
- `/api/workshop/creator/public-theme-use` — RePoint10Routes.swift
- `/api/workshop/owned` — RePoint10Routes.swift
- `/api/workshop/owned/detail` — RePoint10Routes.swift
- `/api/workshop/owned/list` — RePoint10Routes.swift
- `/api/workshop/owned/package` — RePoint10Routes.swift, WorkshopOwnedPackageService.swift
- `/api/workshop/purchased` (白名单) — 
- `/api/workshop/purchased/install` — RePoint10Routes.swift
- `/api/workshop/purchased/professional-operations` (白名单) — 
- `/api/workshop/purchased/professional-operations/cancel` — RePoint10Routes.swift, WorkshopPaidProfessionalService.swift
- `/api/workshop/purchased/professional-operations/history` — RePoint10Routes.swift, WorkshopPaidProfessionalService.swift
- `/api/workshop/purchased/professional-operations/status` — RePoint10Routes.swift, WorkshopPaidProfessionalService.swift
- `/api/workshop/purchased/professional-operations/submit` — RePoint10Routes.swift, WorkshopPaidProfessionalService.swift
- `/api/workshop/purchased/professional-targets` (白名单) — 
- `/api/workshop/purchased/professional-targets/detail` — RePoint10Routes.swift, WorkshopPaidProfessionalService.swift
- `/api/workshop/purchased/professional-targets/list` — RePoint10Routes.swift, WorkshopPaidProfessionalService.swift

</details>

<details><summary><code>/api/topic</code> — 15</summary>

- `/api/topic/attribute-author` — NativeAttributeAuthorExtendedContract.swift, NativeAttributeAuthorHostTransport.swift
- `/api/topic/attribute-author/references` — NativeAttributeAuthorExtendedContract.swift, NativeAttributeAuthorHostTransport.swift
- `/api/topic/attribute-author/request` — NativeAttributeAuthorExtendedContract.swift, NativeAttributeAuthorHostTransport.swift
- `/api/topic/attribute-author/validate` — NativeAttributeAuthorExtendedContract.swift, NativeAttributeAuthorHostTransport.swift
- `/api/topic/cover` (白名单) — 
- `/api/topic/cover/selection` — OwnedTopicCoverClient.swift
- `/api/topic/cover/selection/current` — OwnedTopicCoverClient.swift
- `/api/topic/cover/selection/status` — OwnedTopicCoverClient.swift
- `/api/topic/cover/upload` — OwnedTopicCoverClient.swift
- `/api/topic/cover/{}/content` — ApprovedTopicReviewSynthetic.swift, ApprovedTopicSelectedCover.swift
- `/api/topic/detail` (白名单) — 
- `/api/topic/edit-requests/read` — ProjectEditRequestContract.swift, RePoint10Routes.swift
- `/api/topic/edit-requests/resume-post-processing` — ProjectEditRequestContract.swift, RePoint10Routes.swift
- `/api/topic/edit-requests/submit` — ProjectEditRequestContract.swift, RePoint10Routes.swift
- `/api/topic/module-preflight` — NativeAttributeAuthorHostTransport.swift, NativeAttributeAuthorRuntimeConfiguration.swift

</details>

<details><summary><code>/api/reward-pledge</code> — 14</summary>

- `/api/reward-pledge` — RewardPledge.swift
- `/api/reward-pledge/awards` — RewardPledge.swift
- `/api/reward-pledge/drafts` — RewardPledge.swift
- `/api/reward-pledge/fulfilment/awards` — RewardPledge.swift
- `/api/reward-pledge/fulfilment/expire` — RewardPledge.swift
- `/api/reward-pledge/fulfilment/preview` — RewardPledge.swift
- `/api/reward-pledge/fulfilment/redeem` — RewardPledge.swift
- `/api/reward-pledge/fulfilment/resolve` — RewardPledge.swift
- `/api/reward-pledge/ops` — RewardPledge.swift
- `/api/reward-pledge/pledges` — RewardPledge.swift
- `/api/reward-pledge/review` — RewardPledge.swift
- `/api/reward-pledge/versions` (白名单) — 
- `/api/reward-pledge/versions/{}/hold` — RewardPledge.swift
- `/api/reward-pledge/versions/{}/withdraw` — RewardPledge.swift

</details>

<details><summary><code>/api/channels</code> — 11</summary>

- `/api/channels` (白名单) — 
- `/api/channels/member-state-requests/{}` — BusinessRuntimeConfiguration.swift, NativeChannelPersonalStateFlow.swift
- `/api/channels/{}` — ChannelDirectoryCatalogProducer.swift, NativeChannelManagementFinalForward.swift
- `/api/channels/{}/archive` — NativeChannelManagementFinalForward.swift
- `/api/channels/{}/effective/{}` — NativeChannelManagementFinalForward.swift, NativeChannelManagementService.swift
- `/api/channels/{}/member-state` (白名单) — 
- `/api/channels/{}/members` — NativeFriendChannelSourceFlow.swift
- `/api/channels/{}/op-log` — NativeChannelAuditFlow.swift
- `/api/channels/{}/permissions` — NativeChannelManagementFinalForward.swift, NativeChannelManagementService.swift
- `/api/channels/{}/permissions/{}/{}` — NativeChannelManagementFinalForward.swift
- `/api/channels/{}/restore` — NativeChannelManagementFinalForward.swift

</details>

<details><summary><code>/api/channel-platform</code> — 10</summary>

- `/api/channel-platform/admission/requests` (白名单) — 
- `/api/channel-platform/admission/requests/{}` (白名单) — 
- `/api/channel-platform/governance/moderation/requests` (白名单) — 
- `/api/channel-platform/governance/moderation/requests/{}` (白名单) — 
- `/api/channel-platform/governance/reports/requests` (白名单) — 
- `/api/channel-platform/governance/reports/requests/{}` (白名单) — 
- `/api/channel-platform/governance/requests` (白名单) — 
- `/api/channel-platform/governance/requests/{}` (白名单) — 
- `/api/channel-platform/requests` (白名单) — 
- `/api/channel-platform/requests/{}` (白名单) — 

</details>

<details><summary><code>/api/channel</code> — 9</summary>

- `/api/channel/{}/board` — NativeChannelProgressFinalForward.swift, NativeChannelProgressService.swift
- `/api/channel/{}/board/{}` — NativeChannelProgressService.swift
- `/api/channel/{}/board/{}/detail` (白名单) — 
- `/api/channel/{}/board/{}/me/best` (白名单) — 
- `/api/channel/{}/board/{}/me/recent` (白名单) — 
- `/api/channel/{}/board/{}/top` (白名单) — 
- `/api/channel/{}/board/{}/version` (白名单) — 
- `/api/channel/{}/progress/overview` — NativeChannelProgressFinalForward.swift, NativeChannelProgressService.swift
- `/api/channel/{}/progress/privacy` — NativeProgressPrivacyContracts.swift

</details>

<details><summary><code>/api/external-game</code> — 9</summary>

- `/api/external-game/catalog/{}/monetization` — ExternalGameReviewClient.swift
- `/api/external-game/creator/summary` — ExternalGameReviewClient.swift
- `/api/external-game/entitlements/mine` — ExternalGameReviewClient.swift
- `/api/external-game/nodes/{}/binding` — ExternalGameReviewClient.swift
- `/api/external-game/orders` — ExternalGameReviewClient.swift
- `/api/external-game/orders/{}` — ExternalGameReviewClient.swift
- `/api/external-game/orders/{}/confirm-test` — ExternalGameReviewClient.swift
- `/api/external-game/sessions/start` — ExternalGameReviewClient.swift
- `/api/external-game/sessions/{}/result` — ExternalGameReviewClient.swift

</details>

<details><summary><code>/api/location-share</code> — 9</summary>

- `/api/location-share/personal` — PersonalLocationShareHTTPService.swift
- `/api/location-share/personal/context` (白名单) — 
- `/api/location-share/personal/grants` (白名单) — 
- `/api/location-share/personal/grants/{}/observations` (白名单) — 
- `/api/location-share/personal/owned` (白名单) — 
- `/api/location-share/personal/received` (白名单) — 
- `/api/location-share/personal/received/events` (白名单) — 
- `/api/location-share/personal/requests/{}` (白名单) — 
- `/api/location-share/personal/requests/{}/revoke` (白名单) — 

</details>

<details><summary><code>/api/rewards</code> — 9</summary>

- `/api/rewards/noncash` — NonCashRewardService.swift, RewardPledge.swift
- `/api/rewards/noncash/cases` — RewardPledge.swift
- `/api/rewards/noncash/claims` — RewardPledge.swift
- `/api/rewards/noncash/claims/recover` — OfflineIdempotentWriteQueue.swift, RewardPledge.swift
- `/api/rewards/noncash/subjects` (白名单) — 
- `/api/rewards/noncash/subjects/{}` — RewardPledge.swift
- `/api/rewards/noncash/versions` (白名单) — 
- `/api/rewards/noncash/versions/{}` — RewardPledge.swift
- `/api/rewards/noncash/{}` (白名单) — 

</details>

<details><summary><code>/api/approved-topic-release</code> — 8</summary>

- `/api/approved-topic-release/v1/prepare` — ApprovedTopicReleaseDomain.swift, ApprovedTopicReleaseSyntheticFixtures.swift
- `/api/approved-topic-release/v1/publish` — ApprovedTopicReleasePublicationClient.swift, ApprovedTopicReleasePublicationSynthetic.swift
- `/api/approved-topic-release/v1/review/current` — ApprovedTopicReviewRequest.swift
- `/api/approved-topic-release/v1/review/prepare` — ApprovedTopicReviewRequest.swift
- `/api/approved-topic-release/v1/review/sources` — ApprovedTopicReviewRequest.swift
- `/api/approved-topic-release/v1/review/status` — ApprovedTopicReviewRequest.swift
- `/api/approved-topic-release/v1/review/submit` — ApprovedTopicReviewRequest.swift
- `/api/approved-topic-release/v1/status` — ApprovedTopicReleasePublicationClient.swift, ApprovedTopicReleasePublicationSynthetic.swift

</details>

<details><summary><code>/api/creator</code> — 7</summary>

- `/api/creator/analytics/post-game-outcome` — CreatorStudioContracts.swift
- `/api/creator/feedback` — CreatorStudioContracts.swift
- `/api/creator/maintenance/requests` — CreatorStudioContracts.swift
- `/api/creator/maintenance/requests/{}` (白名单) — 
- `/api/creator/maintenance/tickets` — CreatorStudioContracts.swift, OfflineIdempotentWriteQueue.swift
- `/api/creator/maintenance/tickets/{}` (白名单) — 
- `/api/creator/maintenance/tickets/{}/close` (白名单) — 

</details>

<details><summary><code>/api/play</code> — 7</summary>

- `/api/play/advanced/time-window` — NativePlatformService.swift
- `/api/play/city-orientation/answer` — CityOrientationTaskOriginalTransport.swift
- `/api/play/city-orientation/receipt` — CityOrientationTaskOriginalTransport.swift
- `/api/play/egg/collect` — JourneyContentService.swift
- `/api/play/environment` — PlayEnvironmentService.swift
- `/api/play/route-action` (白名单) — 
- `/api/play/seat-invitations/claim-phone/{}` — JourneyLoopSource.swift

</details>

<details><summary><code>/api/pay</code> — 6</summary>

- `/api/pay/alipay/order` — AlipayAppPay.swift
- `/api/pay/alipay/query` — AlipayAppPay.swift
- `/api/pay/create` — RegionalEndpointAllowlistAudit.swift
- `/api/pay/stripe/applepay` — StripePayContracts.swift
- `/api/pay/stripe/checkout` — StripePayContracts.swift
- `/api/pay/stripe/intent` — StripePayContracts.swift

</details>

<details><summary><code>/api/team</code> — 6</summary>

- `/api/team/original-request` — NativeFriendTeamInviteService.swift
- `/api/team/pool` — TeamPool.swift
- `/api/team/pool/hint` — TeamPool.swift
- `/api/team/pool/requests/{}` — TeamPool.swift
- `/api/team/pool/skip` — TeamPool.swift
- `/api/team/pool/timer/start` — TeamPool.swift

</details>

<details><summary><code>/api/roam</code> — 5</summary>

- `/api/roam/territory/checkin` — CityGameHTTPService.swift, RoamTerritoryService.swift
- `/api/roam/territory/claim` — CityGameHTTPService.swift, RoamTerritoryService.swift
- `/api/roam/territory/leaderboard` — CityGameHTTPService.swift, RoamTerritoryService.swift
- `/api/roam/territory/my` — CityGameHTTPService.swift, RoamTerritoryService.swift
- `/api/roam/territory/nearby` — CityGameHTTPService.swift, RoamTerritoryService.swift

</details>

<details><summary><code>/api/free-explore</code> — 4</summary>

- `/api/free-explore/bundle/order/refund` (白名单) — 
- `/api/free-explore/bundle/shelf` (白名单) — 
- `/api/free-explore/bundle/transfer` (白名单) — 
- `/api/free-explore/bundle/voucher/appeal` (白名单) — 

</details>

<details><summary><code>/api/join-request</code> — 4</summary>

- `/api/join-request/approve` — ChannelAdmissionGovernanceClient.swift
- `/api/join-request/cancel` — ChannelAdmissionGovernanceClient.swift
- `/api/join-request/reject` — ChannelAdmissionGovernanceClient.swift
- `/api/join-request/submit` — ChannelAdmissionGovernanceClient.swift

</details>

<details><summary><code>/api/activity</code> — 3</summary>

- `/api/activity/create-requests/read` — ActivityCreateRequestContract.swift, BusinessRuntimeConfiguration.swift
- `/api/activity/create-requests/resume-post-processing` — ActivityCreateRequestContract.swift, BusinessRuntimeConfiguration.swift
- `/api/activity/create-requests/submit` — ActivityCreateRequestContract.swift, BusinessRuntimeConfiguration.swift

</details>

<details><summary><code>/api/city-value</code> — 3</summary>

- `/api/city-value/visits` — CityPlayerValueService.swift
- `/api/city-value/visits/feedback` — CityPlayerValueService.swift
- `/api/city-value/visits/services` — CityPlayerValueService.swift

</details>

<details><summary><code>/api/member</code> — 3</summary>

- `/api/member/attributes` — CityGameHTTPService.swift, CityMonopolyService.swift
- `/api/member/attributes/ledger` — CityGameHTTPService.swift, CityMonopolyService.swift
- `/api/member/titles/equip` — CityGameHTTPService.swift, CityMonopolyService.swift

</details>

<details><summary><code>/api/official</code> — 3</summary>

- `/api/official/v2/events` (白名单) — 
- `/api/official/v2/events/{}` (白名单) — 
- `/api/official/v2/organizer-invites/{}/{})` — OfficialActionContracts.swift

</details>

<details><summary><code>/api/progress</code> — 3</summary>

- `/api/progress/meter` — NativeChannelProgressFinalForward.swift, NativeChannelProgressService.swift
- `/api/progress/requests` — NativeChannelProgressFinalForward.swift, NativeProgressPrivacyContracts.swift
- `/api/progress/requests/{}` — NativeChannelProgressService.swift

</details>

<details><summary><code>/api/project</code> — 3</summary>

- `/api/project/state-requests/context` — BusinessRuntimeConfiguration.swift, ProjectStateRequestContract.swift
- `/api/project/state-requests/read` — BusinessRuntimeConfiguration.swift, ProjectStateRequestContract.swift
- `/api/project/state-requests/submit` — BusinessRuntimeConfiguration.swift, ProjectStateRequestContract.swift

</details>

<details><summary><code>/api/support</code> — 3</summary>

- `/api/support/tickets` — SupportTicketReadContracts.swift
- `/api/support/tickets/detail` (白名单) — 
- `/api/support/tickets/list` (白名单) — 

</details>

<details><summary><code>/api/us</code> — 3</summary>

- `/api/us/auth/apple/challenges` — RePoint10Routes.swift, USAppleService.swift
- `/api/us/auth/apple/exchange` — RePoint10Routes.swift, USAppleService.swift
- `/api/us/auth/session` — RePoint10Routes.swift, USAppleService.swift

</details>

<details><summary><code>/api/user</code> — 3</summary>

- `/api/user/deregister/result` — DeregistrationStatusRules.swift
- `/api/user/follow-list` — ProfileFollowListService.swift, RePoint10Routes.swift
- `/api/user/sms/send` — RePoint10Routes.swift, RegionalEndpointAllowlistAudit.swift

</details>

<details><summary><code>/api/guilds</code> — 2</summary>

- `/api/guilds/{}/{}/channels` — NativeChannelManagementFinalForward.swift, NativeChannelManagementIntent.swift
- `/api/guilds/{}/{}/channels/manage` — NativeChannelManagementService.swift

</details>

<details><summary><code>/api/mod-commerce</code> — 2</summary>

- `/api/mod-commerce/native-transactions/restore` (白名单) — 
- `/api/mod-commerce/orders` (白名单) — 

</details>

<details><summary><code>/api/mod-settlement</code> — 2</summary>

- `/api/mod-settlement/mine` — ModSettlementService.swift
- `/api/mod-settlement/mine/income` — ModSettlementService.swift

</details>

<details><summary><code>/api/onboarding</code> — 2</summary>

- `/api/onboarding/get` — NativeChannelOnboarding.swift
- `/api/onboarding/submit` — NativeChannelOnboarding.swift

</details>

<details><summary><code>/api/space</code> — 2</summary>

- `/api/space/join-pause` — ChannelAdmissionGovernanceClient.swift
- `/api/space/leave` — ChannelAdmissionGovernanceClient.swift

</details>

<details><summary><code>/api/template</code> — 2</summary>

- `/api/template/author-requests/read` — TemplateAuthoringRequestReceipt.swift
- `/api/template/author-requests/submit` — OfflineIdempotentWriteQueue.swift, TemplateAuthoringRequestReceipt.swift

</details>

<details><summary><code>/api/app</code> — 1</summary>

- `/api/app/diagnostics/metrickit` — MetricKitDiagnosticsUpload.swift

</details>

<details><summary><code>/api/asset</code> — 1</summary>

- `/api/asset/withdraw` — OfflineIdempotentWriteQueue.swift, RegionalEndpointAllowlistAudit.swift

</details>

<details><summary><code>/api/cart</code> — 1</summary>

- `/api/cart/add` (白名单) — 

</details>

<details><summary><code>/api/city</code> — 1</summary>

- `/api/city/walking/target` — CityWalkingAuthorityReader.swift

</details>

<details><summary><code>/api/club-compensation</code> — 1</summary>

- `/api/club-compensation/quality/evidence` — ClubGapClient.swift, ClubGovernanceCommands.swift

</details>

<details><summary><code>/api/common</code> — 1</summary>

- `/api/common/uploadOSS/receipt` — BusinessRuntimeConfiguration.swift

</details>

<details><summary><code>/api/compliance</code> — 1</summary>

- `/api/compliance/usage-records` — UsageConsentRead.swift

</details>

<details><summary><code>/api/coop</code> — 1</summary>

- `/api/coop/candidates/reject` (白名单) — 

</details>

<details><summary><code>/api/coupon</code> — 1</summary>

- `/api/coupon/command-receipt` — CouponCommandReceipts.swift, CouponManagementRuntime.swift

</details>

<details><summary><code>/api/device</code> — 1</summary>

- `/api/device/push-token` — DevicePushTokenUpload.swift

</details>

<details><summary><code>/api/fund</code> — 1</summary>

- `/api/fund/preflight` — OfflineIdempotentWriteQueue.swift

</details>

<details><summary><code>/api/growth</code> — 1</summary>

- `/api/growth/leaderboard/anonymous` — GrowthCenterService.swift, RePoint04GrowthLeaderboard.swift

</details>

<details><summary><code>/api/invite</code> — 1</summary>

- `/api/invite/revoke` — ChannelAdmissionGovernanceClient.swift

</details>

<details><summary><code>/api/live-activity</code> — 1</summary>

- `/api/live-activity/token` — QuestPlanActivityTokenService.swift

</details>

<details><summary><code>/api/map</code> — 1</summary>

- `/api/map/public-layers` — MapPublicLayerAdapter.swift, MapPublicLayerService.swift

</details>

<details><summary><code>/api/marketing</code> — 1</summary>

- `/api/marketing/product` — PWaveReader.swift

</details>

<details><summary><code>/api/mod-installation</code> — 1</summary>

- `/api/mod-installation` (白名单) — 

</details>

<details><summary><code>/api/mod-owned-report</code> — 1</summary>

- `/api/mod-owned-report` — UGCContentSafetyService.swift

</details>

<details><summary><code>/api/mod-upgrade</code> — 1</summary>

- `/api/mod-upgrade` (白名单) — 

</details>

<details><summary><code>/api/npc</code> — 1</summary>

- `/api/npc/chat/delete` — NPCChatAndSceneAISafetyAudit.swift, RegionalEndpointAllowlistAudit.swift

</details>

<details><summary><code>/api/privacy</code> — 1</summary>

- `/api/privacy/progress` — NativeChannelProgressFinalForward.swift, NativeChannelProgressService.swift

</details>

<details><summary><code>/api/registration</code> — 1</summary>

- `/api/registration/original-event` — OwnedOrderRead.swift, ProfileOrderEventHost.swift

</details>

<details><summary><code>/api/ugc</code> — 1</summary>

- `/api/ugc/block` — RePoint10Routes.swift

</details>

<details><summary><code>/api/v1</code> — 1</summary>

- `/api/v1/community` — CommunityV1Wire.swift, OwnerDecisionGuards.swift

</details>

<details><summary><code>/api/video-bounty</code> — 1</summary>

- `/api/video-bounty/accrual` — OfflineIdempotentWriteQueue.swift

</details>

<details><summary><code>/api/welcome-screen</code> — 1</summary>

- `/api/welcome-screen/get` — NativeChannelWelcome.swift, RePoint10Routes.swift

</details>

## 3. 已存在（944 条）

<details><summary>展开</summary>

| App 路径 | 后端方法 | 后端位置 |
|---|---|---|
| `/api/activity/cancel` | POST | `ApiActivityController.java:564` |
| `/api/activity/cancel_preview` | POST | `ApiActivityController.java:631` |
| `/api/activity/delete` | POST | `ApiActivityController.java:508` |
| `/api/activity/info` | POST | `ApiActivityController.java:1310` |
| `/api/activity/list` | POST | `ApiActivityController.java:191` |
| `/api/activity/publish` | POST | `ApiActivityController.java:843` |
| `/api/activity/publish_precheck` | POST | `ApiActivityController.java:809` |
| `/api/activity/update` | POST | `ApiActivityController.java:947` |
| `/api/activity/update_publish_status` | POST | `ApiActivityController.java:668` |
| `/api/agreement/get` | GET | `ApiAgreementController.java:39` |
| `/api/ai/club/design` | POST | `ApiAiController.java:440` |
| `/api/ai/merchant/insight` | POST | `ApiAiController.java:404` |
| `/api/ai/npc/chat` | POST | `ApiAiNpcController.java:206` |
| `/api/ai/npc/chat/data/delete` | POST | `ApiAiNpcController.java:499` |
| `/api/ai/npc/chat/data/export` | GET | `ApiAiNpcController.java:488` |
| `/api/ai/npc/chat/request` | GET | `ApiAiNpcController.java:233` |
| `/api/ai/npc/event` | GET | `ApiAiNpcController.java:168` |
| `/api/ai/npc/merchant-chat` | POST | `ApiAiNpcController.java:464` |
| `/api/ai/npc/profile` | GET | `ApiAiNpcController.java:101` |
| `/api/ai/npc/shop-chat` | POST | `ApiAiNpcController.java:263` |
| `/api/ai/npc/voice-chat` | POST | `ApiAiNpcController.java:335` |
| `/api/ai/safety/precheck` | POST | `ApiAiController.java:364` |
| `/api/ai/template/fill` | POST | `ApiAiController.java:321` |
| `/api/ai/theme/draft` | POST | `ApiAiController.java:160` |
| `/api/ai/theme/draft/execute` | POST | `ApiAiController.java:185` |
| `/api/ai/theme/draft/prepare` | POST | `ApiAiController.java:169` |
| `/api/ai/theme/draft/quota` | POST | `ApiAiController.java:282` |
| `/api/ai/theme/draft/recovery` | GET | `ApiAiController.java:234` |
| `/api/ai/theme/draft/request` | GET | `ApiAiController.java:213` |
| `/api/analytics/events/batch` | POST | `ApiAnalyticsController.java:155` |
| `/api/audit/appeal` | POST | `ApiAuditController.java:52` |
| `/api/audit/appeal/receipt` | GET | `ApiAuditController.java:82` |
| `/api/audit/guard/appeal` | POST | `ApiAuditController.java:106` |
| `/api/audit/guard/appeal/receipt` | GET | `ApiAuditController.java:119` |
| `/api/audit/guard/reference` | GET | `ApiAuditController.java:95` |
| `/api/audit/timeline` | GET | `ApiAuditController.java:130` |
| `/api/audit/{}/detail` | GET | `ApiAuditController.java:31` |
| `/api/author-write/receipt` | GET | `ApiAuthorWriteReceiptController.java:16` |
| `/api/badge/wall-v2` | POST | `ApiBadgeController.java:27` |
| `/api/balance/list` | POST | `ApiBalanceController.java:36` |
| `/api/capsules/create` | POST | `CapsuleController.java:14` |
| `/api/capsules/delete` | POST | `CapsuleController.java:26` |
| `/api/capsules/detail` | GET | `CapsuleController.java:25` |
| `/api/capsules/list` | GET | `CapsuleController.java:23` |
| `/api/capsules/receipt` | GET | `CapsuleController.java:24` |
| `/api/cart/cart/add` | POST | `ApiCartController.java:75` |
| `/api/cart/delete` | POST | `ApiCartController.java:60` |
| `/api/cart/list` | POST | `ApiCartController.java:39` |
| `/api/cart/order/settlement` | POST | `ApiCartController.java:124` |
| `/api/cart/settlement` | POST | `ApiCartController.java:108` |
| `/api/cart/update` | POST | `ApiCartController.java:92` |
| `/api/category/list` | POST | `ApiCategoryController.java:36` |
| `/api/channel/redeem` | POST | `ApiChannelRedemptionController.java:48` |
| `/api/channel/redeem/status` | GET | `ApiChannelRedemptionController.java:40` |
| `/api/circle-theme/instance/configure` | POST | `ApiCircleThemeController.java:129` |
| `/api/circle-theme/instance/review` | POST | `ApiCircleThemeController.java:152` |
| `/api/circle-theme/instance/{}/offers` | GET | `ApiCircleThemeController.java:40` |
| `/api/circle-theme/session` | POST | `ApiCircleThemeController.java:53` |
| `/api/circle-theme/session/` | POST | `ApiCircleThemeController.java:53` |
| `/api/circle-theme/session/answer` | POST | `ApiCircleThemeController.java:94` |
| `/api/circle-theme/session/join` | POST | `ApiCircleThemeController.java:66` |
| `/api/circle-theme/session/record` | POST | `ApiCircleThemeController.java:79` |
| `/api/circle-theme/session/{}/card` | GET | `ApiCircleThemeController.java:109` |
| `/api/city/nodes` | GET | `ApiCityNodeController.java:77` |
| `/api/city/nodes/complete` | GET | `ApiCityNodeController.java:107` |
| `/api/city/nodes/favorite` | GET | `ApiCityNodeController.java:107` |
| `/api/city/nodes/favorites` | GET | `ApiCityNodeController.java:133` |
| `/api/city/nodes/merchant/{}` | GET | `ApiCityNodeController.java:123` |
| `/api/city/nodes/{}` | GET | `ApiCityNodeController.java:107` |
| `/api/city/nodes/{}/complete` | POST | `ApiCityNodeController.java:191` |
| `/api/city/nodes/{}/favorite` | POST | `ApiCityNodeController.java:143` |
| `/api/club-compensation/editions` | POST | `ApiClubCompensationController.java:93` |
| `/api/club-compensation/editions/empty-reason` | POST | `ApiClubCompensationController.java:113` |
| `/api/club-compensation/hours/report` | POST | `ApiClubCompensationController.java:72` |
| `/api/club-direct-merchant/club` | GET | `ApiClubDirectMerchantReceivableController.java:30` |
| `/api/club-direct-merchant/merchant` | GET | `ApiClubDirectMerchantReceivableController.java:21` |
| `/api/club/access/me` | POST | `ApiClubRoleController.java:93` |
| `/api/club/admission/receipt` | POST | `ApiClubController.java:1325` |
| `/api/club/badge/create` | POST | `ApiClubController.java:1580` |
| `/api/club/badge/grant` | POST | `ApiClubController.java:1628` |
| `/api/club/badge/list` | POST | `ApiClubController.java:1616` |
| `/api/club/become-leader` | POST | `ApiClubController.java:488` |
| `/api/club/calendar/sessions` | POST | `ApiClubCalendarController.java:50` |
| `/api/club/chat` | POST | `ApiClubController.java:1557` |
| `/api/club/create` | POST | `ApiClubController.java:526` |
| `/api/club/crm/checkin/detail` | POST | `ApiClubCrmController.java:107` |
| `/api/club/crm/customers/count` | POST | `ApiClubCrmController.java:58` |
| `/api/club/crm/customers/detail` | POST | `ApiClubCrmController.java:73` |
| `/api/club/crm/customers/list` | POST | `ApiClubCrmController.java:40` |
| `/api/club/crm/customers/tag-remark` | POST | `ApiClubCrmController.java:88` |
| `/api/club/crm/topic-customers` | POST | `ApiClubCrmController.java:122` |
| `/api/club/crm/topic-manage-stats` | POST | `ApiClubCrmController.java:138` |
| `/api/club/detail` | POST | `ApiClubController.java:678` |
| `/api/club/dissolution-blockers` | POST | `ApiClubController.java:1290` |
| `/api/club/dissolve` | POST | `ApiClubController.java:1225` |
| `/api/club/event-notification/audience-counts` | POST | `ApiClubEventNotificationController.java:34` |
| `/api/club/event-notification/preview` | POST | `ApiClubEventNotificationController.java:23` |
| `/api/club/event-notification/retry` | POST | `ApiClubEventNotificationController.java:64` |
| `/api/club/event-notification/send` | POST | `ApiClubEventNotificationController.java:28` |
| `/api/club/event-notification/status` | POST | `ApiClubEventNotificationController.java:52` |
| `/api/club/event-ops/attendance/correct` | POST | `ApiClubEventOpsController.java:239` |
| `/api/club/event-ops/cancel` | POST | `ApiClubEventOpsController.java:135` |
| `/api/club/event-ops/host/request` | POST | `ApiClubEventOpsController.java:175` |
| `/api/club/event-ops/occurrence/status` | POST | `ApiClubEventOpsController.java:150` |
| `/api/club/event-ops/roster` | POST | `ApiClubEventOpsController.java:227` |
| `/api/club/event-ops/series/create` | POST | `ApiClubEventOpsController.java:54` |
| `/api/club/event-ops/series/detail` | POST | `ApiClubEventOpsController.java:79` |
| `/api/club/event-ops/series/list` | POST | `ApiClubEventOpsController.java:66` |
| `/api/club/event-ops/series/occurrences` | POST | `ApiClubEventOpsController.java:95` |
| `/api/club/event-ops/series/update-future` | POST | `ApiClubEventOpsController.java:110` |
| `/api/club/event-ops/topics` | POST | `ApiClubEventOpsController.java:41` |
| `/api/club/event-ops/waitlist/cancel` | POST | `ApiClubEventOpsController.java:214` |
| `/api/club/event-ops/waitlist/join` | POST | `ApiClubEventOpsController.java:163` |
| `/api/club/event-ops/waitlist/status` | POST | `ApiClubEventOpsController.java:202` |
| `/api/club/event-ops/waitlist/{}` | POST | `ApiClubEventOpsController.java:163` |
| `/api/club/governance/ban` | POST | `ApiClubGovernanceController.java:60` |
| `/api/club/governance/cases/appeal` | POST | `ApiClubGovernanceController.java:121` |
| `/api/club/governance/cases/mine` | POST | `ApiClubGovernanceController.java:134` |
| `/api/club/governance/cases/report` | POST | `ApiClubGovernanceController.java:107` |
| `/api/club/governance/list` | POST | `ApiClubGovernanceController.java:42` |
| `/api/club/governance/owner/transfer` | POST | `ApiClubGovernanceController.java:93` |
| `/api/club/governance/unban` | POST | `ApiClubGovernanceController.java:79` |
| `/api/club/home` | POST | `ApiClubController.java:1428` |
| `/api/club/join` | POST | `ApiClubController.java:960` |
| `/api/club/join-request/approve` | POST | `ApiClubController.java:1195` |
| `/api/club/join-request/reject` | POST | `ApiClubController.java:1201` |
| `/api/club/join-requests` | POST | `ApiClubController.java:1179` |
| `/api/club/lead/arrive` | POST | `ApiClubLeadController.java:162` |
| `/api/club/lead/broadcast` | POST | `ApiClubLeadController.java:368` |
| `/api/club/lead/edit-ops` | POST | `ApiClubLeadController.java:307` |
| `/api/club/lead/release-station` | POST | `ApiClubLeadController.java:532` |
| `/api/club/lead/settle` | POST | `ApiClubLeadController.java:572` |
| `/api/club/lead/start` | POST | `ApiClubLeadController.java:194` |
| `/api/club/lead/team-progress` | GET | `ApiClubLeadController.java:390` |
| `/api/club/lead/unlock-chapter` | POST | `ApiClubLeadController.java:213` |
| `/api/club/lead/unlock-chapter-receipt` | GET | `ApiClubLeadController.java:275` |
| `/api/club/leaderboard` | POST | `ApiClubController.java:2806` |
| `/api/club/list` | POST | `ApiClubController.java:649` |
| `/api/club/members` | POST | `ApiClubController.java:738` |
| `/api/club/merchants` | POST | `ApiClubController.java:1515` |
| `/api/club/my` | POST | `ApiClubController.java:1395` |
| `/api/club/name-check` | POST | `ApiClubController.java:539` |
| `/api/club/open-settings/member-post` | POST | `ApiClubController.java:1032` |
| `/api/club/open-settings/merchant-coop` | POST | `ApiClubController.java:1160` |
| `/api/club/open-settings/public-visible` | POST | `ApiClubController.java:1141` |
| `/api/club/open-settings/welcome-note` | POST | `ApiClubController.java:1054` |
| `/api/club/personal-receiver/bind` | POST | `ApiClubController.java:2856` |
| `/api/club/personal-receiver/status` | GET | `ApiClubController.java:2866` |
| `/api/club/personal-receiver/unbind` | POST | `ApiClubController.java:2861` |
| `/api/club/post/comment/create` | POST | `ApiClubController.java:2691` |
| `/api/club/post/comment/delete` | POST | `ApiClubController.java:2738` |
| `/api/club/post/comment/list` | POST | `ApiClubController.java:2676` |
| `/api/club/post/comment/report` | POST | `ApiClubController.java:2777` |
| `/api/club/post/create` | POST | `ApiClubController.java:2556` |
| `/api/club/post/delete` | POST | `ApiClubController.java:2725` |
| `/api/club/post/feed` | POST | `ApiClubController.java:2292` |
| `/api/club/post/history` | POST | `ApiClubController.java:2660` |
| `/api/club/post/like` | POST | `ApiClubController.java:2409` |
| `/api/club/post/like-state` | POST | `ApiClubController.java:2387` |
| `/api/club/post/list` | POST | `ApiClubController.java:2075` |
| `/api/club/post/pin` | POST | `ApiClubController.java:2645` |
| `/api/club/post/report` | POST | `ApiClubController.java:2757` |
| `/api/club/post/repost` | POST | `ApiClubController.java:2448` |
| `/api/club/post/repost/undo` | POST | `ApiClubController.java:2455` |
| `/api/club/post/update` | POST | `ApiClubController.java:2624` |
| `/api/club/quit` | POST | `ApiClubController.java:1340` |
| `/api/club/recruit/overview` | POST | `ApiClubRecruitController.java:24` |
| `/api/club/remove-member` | POST | `ApiClubController.java:914` |
| `/api/club/roles/assign` | POST | `ApiClubRoleController.java:171` |
| `/api/club/roles/assign-receipt` | POST | `ApiClubRoleController.java:64` |
| `/api/club/roles/list` | POST | `ApiClubRoleController.java:152` |
| `/api/club/roles/revoke` | POST | `ApiClubRoleController.java:190` |
| `/api/club/roles/revoke-receipt` | POST | `ApiClubRoleController.java:78` |
| `/api/club/set-member-role` | POST | `ApiClubController.java:2494` |
| `/api/club/settlement/mine` | POST | `ApiClubSettlementController.java:71` |
| `/api/club/settlement/summary` | POST | `ApiClubSettlementController.java:80` |
| `/api/club/settlement/withdraw` | POST | `ApiClubSettlementController.java:210` |
| `/api/club/topic-node-answer` | POST | `ApiClubController.java:1847` |
| `/api/club/topic-registrations` | POST | `ApiClubController.java:1889` |
| `/api/club/topic-setting/detail` | POST | `ApiClubTopicSettingController.java:24` |
| `/api/club/topic-setting/end` | POST | `ApiClubTopicSettingController.java:53` |
| `/api/club/topic-setting/save` | POST | `ApiClubTopicSettingController.java:38` |
| `/api/club/topics` | POST | `ApiClubController.java:1659` |
| `/api/club/update-mine` | POST | `ApiClubController.java:560` |
| `/api/comment/add` | POST | `ApiCommentController.java:107` |
| `/api/comment/delete` | POST | `ApiCommentController.java:384` |
| `/api/comment/like` | POST | `ApiCommentController.java:456` |
| `/api/comment/list` | POST | `ApiCommentController.java:243` |
| `/api/comment/report` | POST | `ApiCommentController.java:423` |
| `/api/common/banner` | POST | `ApiCommonController.java:257` |
| `/api/common/dict` | POST | `ApiCommonController.java:87` |
| `/api/common/infomation_detail` | POST | `ApiCommonController.java:289` |
| `/api/common/infomation_list` | POST | `ApiCommonController.java:280` |
| `/api/common/uploadOSS` | POST | `ApiCommonController.java:107` |
| `/api/community-trust/contributions/submit` | POST | `ApiCommunityTrustController.java:107` |
| `/api/community-trust/contributions/taxonomy` | GET | `ApiCommunityTrustController.java:121` |
| `/api/community-trust/reports/appeal` | POST | `ApiCommunityTrustController.java:94` |
| `/api/community-trust/reports/mine` | GET | `ApiCommunityTrustController.java:60` |
| `/api/community-trust/reports/submit` | POST | `ApiCommunityTrustController.java:38` |
| `/api/community-trust/reports/taxonomy` | GET | `ApiCommunityTrustController.java:55` |
| `/api/community-trust/reports/{}` | GET | `ApiCommunityTrustController.java:72` |
| `/api/community-trust/safety/merchants/{}` | GET | `ApiCommunityTrustController.java:181` |
| `/api/community-trust/safety/ratings` | POST | `ApiCommunityTrustController.java:162` |
| `/api/community-trust/safety/taxonomy` | GET | `ApiCommunityTrustController.java:176` |
| `/api/compliance/consents` | POST | `ApiComplianceController.java:64` |
| `/api/compliance/consents/latest` | POST | `ApiComplianceController.java:125` |
| `/api/config/features` | POST | `ApiConfigController.java:66` |
| `/api/content-draft/delete` | POST | `ApiContentDraftController.java:41` |
| `/api/content-draft/list` | POST | `ApiContentDraftController.java:36` |
| `/api/content-draft/publish` | POST | `ApiContentDraftController.java:47` |
| `/api/content-draft/restore` | POST | `ApiContentDraftController.java:30` |
| `/api/content-draft/save` | POST | `ApiContentDraftController.java:25` |
| `/api/content-landing/info` | POST | `ApiContentLandingMetadataController.java:38` |
| `/api/content-landing/save` | POST | `ApiContentLandingMetadataController.java:48` |
| `/api/content-landing/translation/save` | POST | `ApiContentLandingMetadataController.java:58` |
| `/api/coop/candidates` | POST | `ApiCoopController.java:1453` |
| `/api/coop/candidates/confirm` | POST | `ApiCoopController.java:1521` |
| `/api/coop/candidates/received` | POST | `ApiCoopController.java:1574` |
| `/api/coop/complaint/mine` | POST | `ApiCoopController.java:1284` |
| `/api/coop/complaint/report` | POST | `ApiCoopController.java:1294` |
| `/api/coop/complaint/topics` | POST | `ApiCoopController.java:1267` |
| `/api/coop/contact` | POST | `ApiCoopController.java:1329` |
| `/api/coop/credit` | POST | `ApiCoopController.java:1440` |
| `/api/coop/deposit/create` | POST | `ApiCoopController.java:134` |
| `/api/coop/deposit/create/app` | POST | `ApiCoopController.java:211` |
| `/api/coop/deposit/refund/retry` | POST | `ApiCoopController.java:685` |
| `/api/coop/deposit/status` | POST | `ApiCoopController.java:159` |
| `/api/coop/finance` | POST | `ApiCoopController.java:1368` |
| `/api/coop/handle` | POST | `ApiCoopController.java:553` |
| `/api/coop/invite` | POST | `ApiCoopController.java:272` |
| `/api/coop/invite/read` | POST | `ApiCoopController.java:534` |
| `/api/coop/invite/request` | GET | `ApiCoopController.java:469` |
| `/api/coop/invite/requests` | GET | `ApiCoopController.java:479` |
| `/api/coop/list` | POST | `ApiCoopController.java:1782` |
| `/api/coop/mybiz` | POST | `ApiCoopController.java:1248` |
| `/api/coop/offer/circle-supply/pause` | POST | `ApiCoopController.java:1137` |
| `/api/coop/offer/circle-supply/reconfirm` | POST | `ApiCoopController.java:1092` |
| `/api/coop/offer/circle-supply/reconfirm-current` | POST | `ApiCoopController.java:1115` |
| `/api/coop/offer/display-terms` | GET/POST | `ApiCoopController.java:925` |
| `/api/coop/offer/enroll` | POST | `ApiCoopController.java:831` |
| `/api/coop/offer/withdraw` | POST | `ApiCoopController.java:863` |
| `/api/coop/perk-template/delete` | POST | `ApiCoopController.java:802` |
| `/api/coop/perk-template/list` | POST | `ApiCoopController.java:753` |
| `/api/coop/perk-template/save` | POST | `ApiCoopController.java:768` |
| `/api/coop/perks/attach` | POST | `ApiCoopController.java:1159` |
| `/api/coop/perks/list` | POST | `ApiCoopController.java:1192` |
| `/api/coop/pool/apply` | POST | `ApiCoopPoolController.java:193` |
| `/api/coop/pool/decline` | POST | `ApiCoopPoolController.java:246` |
| `/api/coop/pool/list` | POST | `ApiCoopPoolController.java:83` |
| `/api/coop/pool/mine` | POST | `ApiCoopPoolController.java:321` |
| `/api/coop/pool/received` | POST | `ApiCoopPoolController.java:289` |
| `/api/coop/pool/withdraw` | POST | `ApiCoopPoolController.java:229` |
| `/api/coop/review/save` | POST | `ApiCoopController.java:1216` |
| `/api/coop/review/summary` | POST | `ApiCoopController.java:1236` |
| `/api/coop/supply-stations` | GET | `ApiCoopController.java:489` |
| `/api/coupon/mypublishlist` | POST | `ApiCouponController.java:105` |
| `/api/coupon/myrecvlist` | POST | `ApiCouponController.java:324` |
| `/api/coupon/publish` | POST | `ApiCouponController.java:158` |
| `/api/coupon/qr-token` | POST | `ApiCouponController.java:423` |
| `/api/coupon/status` | POST | `ApiCouponController.java:471` |
| `/api/coupon/stop` | POST | `ApiCouponController.java:250` |
| `/api/coupon/usability` | POST | `ApiCouponController.java:598` |
| `/api/coupon/verification` | POST | `ApiCouponController.java:514` |
| `/api/creativesquare/action` | POST | `ApiCreativeSquareController.java:97` |
| `/api/creativesquare/bookmark` | POST | `ApiCreativeSquareController.java:97` |
| `/api/creativesquare/delete` | POST | `ApiCreativeSquareController.java:97` |
| `/api/creativesquare/info` | POST | `ApiCreativeSquareController.java:90` |
| `/api/creativesquare/like` | POST | `ApiCreativeSquareController.java:97` |
| `/api/creativesquare/list` | POST | `ApiCreativeSquareController.java:90` |
| `/api/creativesquare/report` | POST | `ApiCreativeSquareController.java:97` |
| `/api/creator/apply` | POST | `ApiCreatorCenterController.java:38` |
| `/api/creator/center` | POST | `ApiCreatorCenterController.java:26` |
| `/api/exploration-anniversary` | GET | `ExplorationAnniversaryController.java:12` |
| `/api/exploration-goals/cancel` | POST | `PersonalExplorationGoalController.java:37` |
| `/api/exploration-goals/create` | POST | `PersonalExplorationGoalController.java:31` |
| `/api/exploration-goals/detail` | GET | `PersonalExplorationGoalController.java:35` |
| `/api/exploration-goals/list` | GET | `PersonalExplorationGoalController.java:36` |
| `/api/exploration-goals/receipt` | GET | `PersonalExplorationGoalController.java:34` |
| `/api/external-game/catalog` | GET | `ApiExternalGameController.java:92` |
| `/api/external-game/catalog/` | GET | `ApiExternalGameController.java:92` |
| `/api/external-game/catalog/{}` | GET | `ApiExternalGameController.java:99` |
| `/api/external-game/catalog/{}/package` | GET | `ApiExternalGameController.java:105` |
| `/api/external-game/reports` | POST | `ApiExternalGameController.java:124` |
| `/api/external-game/signing-key` | GET | `ApiExternalGameController.java:118` |
| `/api/external-game/submissions` | POST | `ApiExternalGameController.java:42` |
| `/api/external-game/submissions/mine` | GET | `ApiExternalGameController.java:51` |
| `/api/external-game/submissions/{}` | GET | `ApiExternalGameController.java:58` |
| `/api/external-game/submissions/{}/cancel` | POST | `ApiExternalGameController.java:64` |
| `/api/external-game/submissions/{}/resubmit` | POST | `ApiExternalGameController.java:71` |
| `/api/fe/reference-settlement/dispute` | POST | `ApiFeReferenceSettlementController.java:117` |
| `/api/fe/reference-settlement/merchant` | GET | `ApiFeReferenceSettlementController.java:45` |
| `/api/fe/reference-settlement/merchant/export` | GET | `ApiFeReferenceSettlementController.java:69` |
| `/api/fe/reference-settlement/note` | GET | `ApiFeReferenceSettlementController.java:130` |
| `/api/fe/reference-settlement/payer` | GET | `ApiFeReferenceSettlementController.java:57` |
| `/api/fe/reference-settlement/payer/export` | GET | `ApiFeReferenceSettlementController.java:82` |
| `/api/fe/reference-settlement/settle` | POST | `ApiFeReferenceSettlementController.java:104` |
| `/api/free-explore/bundle/catalog` | GET | `ApiFreeExploreBundleController.java:44` |
| `/api/free-explore/bundle/exit-decision` | POST | `ApiFreeExploreBundleController.java:104` |
| `/api/free-explore/bundle/exit-options` | GET | `ApiFreeExploreBundleController.java:92` |
| `/api/free-explore/bundle/merchant/reservation/{}/no-show` | POST | `ApiFreeExploreBundleController.java:125` |
| `/api/free-explore/bundle/merchant/reservations` | GET | `ApiFreeExploreBundleController.java:118` |
| `/api/free-explore/bundle/order` | GET | `ApiFreeExploreBundleController.java:49` |
| `/api/free-explore/bundle/order/receipt` | GET | `ApiFreeExploreBundleController.java:55` |
| `/api/free-explore/bundle/order/refund-quote` | GET | `ApiFreeExploreBundleController.java:60` |
| `/api/free-explore/bundle/reservation` | POST | `ApiFreeExploreBundleController.java:65` |
| `/api/free-explore/bundle/reservation/` | POST | `ApiFreeExploreBundleController.java:65` |
| `/api/free-explore/bundle/reservation/receipt` | GET | `ApiFreeExploreBundleController.java:81` |
| `/api/free-explore/bundle/reservation/{}/cancel` | POST | `ApiFreeExploreBundleController.java:97` |
| `/api/free-explore/bundle/reservation/{}/cancel-quote` | GET | `ApiFreeExploreBundleController.java:86` |
| `/api/fund/preflight/bank-withdrawal` | POST | `ApiFundActionPreflightController.java:29` |
| `/api/fund/preflight/{}/` | POST | `ApiFundActionPreflightController.java:29` |
| `/api/fund/preflight/{}/confirm` | POST | `ApiFundActionPreflightController.java:40` |
| `/api/fund/preflight/{}/reject` | POST | `ApiFundActionPreflightController.java:50` |
| `/api/game/session/command` | POST | `ApiGameSessionController.java:97` |
| `/api/game/session/merchant/entries` | GET | `ApiGameSessionController.java:71` |
| `/api/game/session/recap/export` | GET | `ApiGameSessionController.java:83` |
| `/api/game/session/receipt` | GET | `ApiGameSessionController.java:134` |
| `/api/game/session/shared/control` | GET | `ApiGameSessionController.java:159` |
| `/api/game/session/shared/export` | GET | `ApiGameSessionController.java:172` |
| `/api/game/session/shared/export/anchor` | POST | `ApiGameSessionController.java:182` |
| `/api/game/session/shared/preview` | POST | `ApiGameSessionController.java:149` |
| `/api/game/session/view` | GET | `ApiGameSessionController.java:53` |
| `/api/growth/center` | POST | `ApiGrowthController.java:31` |
| `/api/growth/leaderboard` | GET/POST | `ApiGrowthController.java:43` |
| `/api/host-tip/config` | POST | `ApiHostTipController.java:45` |
| `/api/host-tip/config/mine` | GET | `ApiHostTipController.java:51` |
| `/api/host-tip/intent/mine` | GET | `ApiHostTipController.java:69` |
| `/api/host-tip/intent/{}/cancel` | POST | `ApiHostTipController.java:63` |
| `/api/host-tip/prepare` | POST | `ApiHostTipController.java:57` |
| `/api/im/block` | POST | `ApiImController.java:232` |
| `/api/im/conversations` | POST | `ApiImController.java:34` |
| `/api/im/delete` | POST | `ApiImController.java:158` |
| `/api/im/messages` | POST | `ApiImController.java:54` |
| `/api/im/mute` | POST | `ApiImController.java:178` |
| `/api/im/poll/close` | POST | `ApiImPollController.java:32` |
| `/api/im/poll/create` | POST | `ApiImPollController.java:22` |
| `/api/im/poll/result` | POST | `ApiImPollController.java:37` |
| `/api/im/poll/vote` | POST | `ApiImPollController.java:27` |
| `/api/im/read` | POST | `ApiImController.java:137` |
| `/api/im/report` | POST | `ApiImController.java:272` |
| `/api/im/send` | POST | `ApiImController.java:87` |
| `/api/im/send-receipt` | POST | `ApiImController.java:117` |
| `/api/im/start` | POST | `ApiImController.java:210` |
| `/api/im/unblock` | POST | `ApiImController.java:252` |
| `/api/im/unread-total` | POST | `ApiImController.java:195` |
| `/api/im/{}` | POST | `ApiImController.java:34` |
| `/api/invoice/apply` | POST | `ApiUserInvoiceController.java:97` |
| `/api/invoice/cancel` | POST | `ApiUserInvoiceController.java:119` |
| `/api/invoice/detail` | POST | `ApiUserInvoiceController.java:112` |
| `/api/invoice/list` | POST | `ApiUserInvoiceController.java:106` |
| `/api/invoice/orders/eligible` | POST | `ApiUserInvoiceController.java:91` |
| `/api/invoice/request` | POST | `ApiUserInvoiceController.java:126` |
| `/api/invoice/titles` | POST | `ApiUserInvoiceController.java:40` |
| `/api/invoice/titles/delete` | POST | `ApiUserInvoiceController.java:81` |
| `/api/invoice/titles/request` | POST | `ApiUserInvoiceController.java:74` |
| `/api/invoice/titles/save` | POST | `ApiUserInvoiceController.java:46` |
| `/api/invoice/titles/save-request` | POST | `ApiUserInvoiceController.java:52` |
| `/api/login` | POST | `ApiLoginController.java:123` |
| `/api/login/apple` | POST | `ApiLoginController.java:789` |
| `/api/login/code` | POST | `ApiLoginController.java:186` |
| `/api/login/phone` | POST | `ApiLoginController.java:507` |
| `/api/login/wechat/app` | POST | `ApiLoginController.java:649` |
| `/api/logout` | POST | `ApiLoginController.java:179` |
| `/api/map/geocode` | POST | `ApiMapController.java:161` |
| `/api/map/nearby` | POST | `ApiMapController.java:59` |
| `/api/map/place-search` | POST | `ApiMapController.java:129` |
| `/api/map/reverse-geocode` | POST | `ApiMapController.java:103` |
| `/api/map/weather` | GET | `ApiMapController.java:148` |
| `/api/marketing/affiliate/summary` | GET | `ApiPlayerAffiliateController.java:36` |
| `/api/marketing/attribution/claim` | POST | `ApiMarketingAttributionController.java:47` |
| `/api/marketing/group-checkout/create` | POST | `ApiMarketingGroupCheckoutController.java:45` |
| `/api/marketing/group-checkout/quote` | POST | `ApiMarketingGroupCheckoutController.java:39` |
| `/api/marketing/product/activate` | POST | `ApiMarketingProductController.java:105` |
| `/api/marketing/product/gifts/bought` | GET | `ApiMarketingProductController.java:117` |
| `/api/marketing/product/gifts/claim` | POST | `ApiMarketingProductController.java:111` |
| `/api/marketing/product/gifts/received` | GET | `ApiMarketingProductController.java:123` |
| `/api/marketing/product/list` | GET | `ApiMarketingProductController.java:49` |
| `/api/marketing/product/order` | POST | `ApiMarketingProductController.java:73` |
| `/api/marketing/product/orders` | GET | `ApiMarketingProductController.java:79` |
| `/api/marketing/product/orders/{}` | GET | `ApiMarketingProductController.java:85` |
| `/api/marketing/product/orders/{}/pay` | POST | `ApiMarketingProductController.java:91` |
| `/api/marketing/product/quote` | POST | `ApiMarketingProductController.java:67` |
| `/api/marketing/product/{}` | GET | `ApiMarketingProductController.java:61` |
| `/api/marketing/promotions/catalog` | GET | `ApiMarketingPromotionController.java:47` |
| `/api/marketing/referral/token` | POST | `ApiMarketingAttributionController.java:41` |
| `/api/marketing/revenue/author/mine` | GET | `ApiMarketingRevenueController.java:44` |
| `/api/medal/wall` | POST | `ApiMedalController.java:69` |
| `/api/media/asset/attribution` | GET | `ApiMediaAssetController.java:31` |
| `/api/media/asset/list` | GET | `ApiMediaAssetController.java:14` |
| `/api/media/asset/{}` | GET | `ApiMediaAssetController.java:15` |
| `/api/media/asset/{}/preview` | GET | `ApiMediaAssetController.java:20` |
| `/api/media/asset/{}/retry` | POST | `ApiMediaAssetController.java:23` |
| `/api/member/reputation` | GET | `ApiMemberAccountController.java:55` |
| `/api/merchant/access/me` | POST | `ApiMerchantOperatorController.java:41` |
| `/api/merchant/aftercare/detail` | POST | `ApiMerchantAftercareController.java:38` |
| `/api/merchant/aftercare/list` | POST | `ApiMerchantAftercareController.java:24` |
| `/api/merchant/aftercare/manual-case-detail` | POST | `ApiMerchantAftercareController.java:50` |
| `/api/merchant/aftercare/respond` | POST | `ApiMerchantAftercareController.java:62` |
| `/api/merchant/business-status` | POST | `ApiMerchantController.java:358` |
| `/api/merchant/business-status/update` | POST | `ApiMerchantController.java:375` |
| `/api/merchant/chapter-application/apply` | POST | `ApiMerchantChapterApplicationController.java:53` |
| `/api/merchant/chapter-application/audit` | POST | `ApiMerchantChapterApplicationController.java:205` |
| `/api/merchant/chapter-application/invitable` | POST | `ApiMerchantChapterApplicationController.java:101` |
| `/api/merchant/chapter-application/invite` | POST | `ApiMerchantChapterApplicationController.java:120` |
| `/api/merchant/chapter-application/invite/respond` | POST | `ApiMerchantChapterApplicationController.java:144` |
| `/api/merchant/chapter-application/invite/revoke` | POST | `ApiMerchantChapterApplicationController.java:161` |
| `/api/merchant/chapter-application/mine` | POST | `ApiMerchantChapterApplicationController.java:261` |
| `/api/merchant/chapter-application/offer/remove` | POST | `ApiMerchantChapterApplicationController.java:179` |
| `/api/merchant/chapter-application/owner-list` | POST | `ApiMerchantChapterApplicationController.java:228` |
| `/api/merchant/chapter-application/owner-mine` | POST | `ApiMerchantChapterApplicationController.java:246` |
| `/api/merchant/chapter-application/withdraw` | POST | `ApiMerchantChapterApplicationController.java:79` |
| `/api/merchant/chapter-node/audit` | POST | `ApiChapterMerchantNodeController.java:238` |
| `/api/merchant/chapter-node/live-checkin-code` | POST | `ApiChapterMerchantNodeController.java:214` |
| `/api/merchant/chapter-node/mine` | POST | `ApiChapterMerchantNodeController.java:122` |
| `/api/merchant/chapter-node/npc/detail` | POST | `ApiChapterMerchantNodeController.java:261` |
| `/api/merchant/chapter-node/npc/save` | POST | `ApiChapterMerchantNodeController.java:279` |
| `/api/merchant/chapter-node/npc/voice/enroll` | POST | `ApiChapterMerchantNodeController.java:297` |
| `/api/merchant/chapter-node/npc/voice/reset` | POST | `ApiChapterMerchantNodeController.java:346` |
| `/api/merchant/chapter-node/npc/voice/status` | POST | `ApiChapterMerchantNodeController.java:316` |
| `/api/merchant/chapter-node/pending` | POST | `ApiChapterMerchantNodeController.java:136` |
| `/api/merchant/chapter-node/poster-code` | POST | `ApiChapterMerchantNodeController.java:175` |
| `/api/merchant/chapter-node/submit` | POST | `ApiChapterMerchantNodeController.java:92` |
| `/api/merchant/city-node/claim` | POST | `ApiMerchantNodeController.java:333` |
| `/api/merchant/city-node/claim/cancel` | POST | `ApiMerchantNodeController.java:353` |
| `/api/merchant/city-node/claimable` | POST | `ApiMerchantNodeController.java:320` |
| `/api/merchant/city-node/list` | POST | `ApiMerchantNodeController.java:300` |
| `/api/merchant/city-node/offline` | POST | `ApiMerchantNodeController.java:414` |
| `/api/merchant/city-node/poster-code` | POST | `ApiMerchantNodeController.java:387` |
| `/api/merchant/city-node/save` | POST | `ApiMerchantNodeController.java:238` |
| `/api/merchant/city-node/template/submit` | POST | `ApiMerchantNodeController.java:173` |
| `/api/merchant/claims/status` | GET | `ApiMerchantClaimController.java:29` |
| `/api/merchant/claims/submit` | POST | `ApiMerchantClaimController.java:20` |
| `/api/merchant/clubs` | POST | `ApiMerchantController.java:1163` |
| `/api/merchant/commerce/capabilities` | POST | `ApiMerchantCommerceController.java:32` |
| `/api/merchant/commerce/order` | POST | `ApiMerchantCommerceController.java:51` |
| `/api/merchant/commerce/order/status` | POST | `ApiMerchantCommerceController.java:78` |
| `/api/merchant/coop-profile` | POST | `ApiMerchantController.java:633` |
| `/api/merchant/coop-profile/save` | POST | `ApiMerchantController.java:725` |
| `/api/merchant/coupon-summary` | POST | `ApiMerchantController.java:1674` |
| `/api/merchant/crm/broadcast` | POST | `ApiMerchantCrmController.java:146` |
| `/api/merchant/crm/broadcast/preview` | POST | `ApiMerchantCrmController.java:137` |
| `/api/merchant/crm/campaigns` | GET/POST | `ApiMerchantCrmController.java:92` |
| `/api/merchant/crm/campaigns/` | GET/POST | `ApiMerchantCrmController.java:92` |
| `/api/merchant/crm/campaigns/coupons` | GET | `ApiMerchantCrmController.java:74` |
| `/api/merchant/crm/campaigns/preview` | POST | `ApiMerchantCrmController.java:83` |
| `/api/merchant/crm/campaigns/{}` | GET | `ApiMerchantCrmController.java:128` |
| `/api/merchant/crm/campaigns/{}/{}` | POST | `ApiMerchantCrmController.java:101` |
| `/api/merchant/crm/customers/61001/contact` | POST | `ApiMerchantCrmController.java:182` |
| `/api/merchant/crm/customers/61001/detail` | POST | `ApiMerchantCrmController.java:173` |
| `/api/merchant/crm/customers/list` | POST | `ApiMerchantCrmController.java:155` |
| `/api/merchant/crm/customers/tags/batch` | POST | `ApiMerchantCrmController.java:229` |
| `/api/merchant/crm/customers/{}/contact` | POST | `ApiMerchantCrmController.java:182` |
| `/api/merchant/crm/customers/{}/detail` | POST | `ApiMerchantCrmController.java:173` |
| `/api/merchant/crm/customers/{}/notes` | POST | `ApiMerchantCrmController.java:194` |
| `/api/merchant/crm/customers/{}/notes/hide` | POST | `ApiMerchantCrmController.java:204` |
| `/api/merchant/crm/customers/{}/tags` | POST | `ApiMerchantCrmController.java:219` |
| `/api/merchant/crm/customers/{}/tags/remove` | POST | `ApiMerchantCrmController.java:238` |
| `/api/merchant/crm/exports` | POST | `ApiMerchantCrmController.java:270` |
| `/api/merchant/crm/exports/` | POST | `ApiMerchantCrmController.java:270` |
| `/api/merchant/crm/exports/74001/download` | GET | `ApiMerchantCrmController.java:288` |
| `/api/merchant/crm/exports/74001/status` | POST | `ApiMerchantCrmController.java:279` |
| `/api/merchant/crm/exports/{}/download` | GET | `ApiMerchantCrmController.java:288` |
| `/api/merchant/crm/exports/{}/status` | POST | `ApiMerchantCrmController.java:279` |
| `/api/merchant/crm/marketing-consents` | GET/POST | `ApiMerchantCrmController.java:56` |
| `/api/merchant/crm/segments` | GET/POST | `ApiMerchantCrmController.java:252` |
| `/api/merchant/dashboard` | POST | `ApiMerchantController.java:1365` |
| `/api/merchant/decor/save` | POST | `ApiMerchantController.java:762` |
| `/api/merchant/desk/anchor` | POST | `ApiMerchantDeskController.java:56` |
| `/api/merchant/desk/anchor/save` | POST | `ApiMerchantDeskController.java:62` |
| `/api/merchant/desk/arrivals/today` | POST | `ApiMerchantDeskController.java:120` |
| `/api/merchant/desk/products` | POST | `ApiMerchantDeskController.java:74` |
| `/api/merchant/desk/products/detail` | POST | `ApiMerchantDeskController.java:80` |
| `/api/merchant/desk/products/sku/save` | POST | `ApiMerchantDeskController.java:99` |
| `/api/merchant/desk/receipt` | POST | `ApiMerchantDeskController.java:44` |
| `/api/merchant/desk/redeem/resolve` | POST | `ApiMerchantDeskController.java:126` |
| `/api/merchant/desk/stores` | POST | `ApiMerchantDeskController.java:50` |
| `/api/merchant/events` | POST | `ApiMerchantController.java:1706` |
| `/api/merchant/finance/overview` | POST | `ApiMerchantController.java:2030` |
| `/api/merchant/finance/public-transfer-batch-detail` | POST | `ApiMerchantController.java:2090` |
| `/api/merchant/finance/public-transfer-batches` | POST | `ApiMerchantController.java:2077` |
| `/api/merchant/finance/redemption-detail` | POST | `ApiMerchantController.java:2060` |
| `/api/merchant/finance/redemptions` | POST | `ApiMerchantController.java:2040` |
| `/api/merchant/finance/settlement-entries` | POST | `ApiMerchantController.java:2103` |
| `/api/merchant/info` | POST | `ApiMerchantController.java:248` |
| `/api/merchant/list` | POST | `ApiMerchantController.java:540` |
| `/api/merchant/marketing-home` | POST | `ApiMerchantController.java:1223` |
| `/api/merchant/merchant_registration` | POST | `ApiMerchantController.java:2165` |
| `/api/merchant/nearby` | POST | `ApiMerchantController.java:318` |
| `/api/merchant/npc/profile` | POST | `ApiMerchantController.java:853` |
| `/api/merchant/npc/review` | GET | `ApiMerchantController.java:976` |
| `/api/merchant/npc/save` | POST | `ApiMerchantController.java:867` |
| `/api/merchant/npc/voice/enroll` | POST | `ApiMerchantController.java:1006` |
| `/api/merchant/npc/voice/reset` | POST | `ApiMerchantController.java:1081` |
| `/api/merchant/npc/voice/status` | POST | `ApiMerchantController.java:1052` |
| `/api/merchant/operators/invite` | POST | `ApiMerchantOperatorController.java:154` |
| `/api/merchant/operators/invite/accept` | POST | `ApiMerchantOperatorController.java:181` |
| `/api/merchant/operators/invite/preview` | POST | `ApiMerchantOperatorController.java:166` |
| `/api/merchant/operators/invite/revoke` | POST | `ApiMerchantOperatorController.java:218` |
| `/api/merchant/operators/list` | POST | `ApiMerchantOperatorController.java:146` |
| `/api/merchant/operators/remove` | POST | `ApiMerchantOperatorController.java:205` |
| `/api/merchant/operators/role` | POST | `ApiMerchantOperatorController.java:192` |
| `/api/merchant/operators/roles` | POST | `ApiMerchantOperatorController.java:126` |
| `/api/merchant/orders` | POST | `ApiMerchantController.java:1890` |
| `/api/merchant/payout-account` | POST | `ApiMerchantPayoutAccountController.java:26` |
| `/api/merchant/payout-account/` | POST | `ApiMerchantPayoutAccountController.java:26` |
| `/api/merchant/predict/inbox` | POST | `ApiPredictSettleController.java:139` |
| `/api/merchant/predict/settle` | POST | `ApiPredictSettleController.java:52` |
| `/api/merchant/public-detail` | POST | `ApiMerchantController.java:494` |
| `/api/merchant/public-home` | POST | `ApiMerchantController.java:404` |
| `/api/merchant/recruit-routes` | POST | `ApiMerchantController.java:1238` |
| `/api/merchant/relation-home` | POST | `ApiMerchantController.java:1195` |
| `/api/merchant/reviews/create` | POST | `ApiMerchantReviewController.java:56` |
| `/api/merchant/reviews/manage` | POST | `ApiMerchantReviewController.java:42` |
| `/api/merchant/reviews/public` | POST | `ApiMerchantReviewController.java:29` |
| `/api/merchant/reviews/reply` | POST | `ApiMerchantReviewController.java:68` |
| `/api/merchant/reviews/reply/delete` | POST | `ApiMerchantReviewController.java:92` |
| `/api/merchant/reviews/reply/receipt` | POST | `ApiMerchantReviewReplyReceiptController.java:17` |
| `/api/merchant/reviews/reply/update` | POST | `ApiMerchantReviewController.java:80` |
| `/api/merchant/reviews/report` | POST | `ApiMerchantReviewController.java:104` |
| `/api/merchant/reviews/{}` | POST | `ApiMerchantReviewController.java:29` |
| `/api/merchant/share-code` | POST | `ApiMerchantController.java:443` |
| `/api/merchant/subscription` | POST | `ApiMerchantController.java:619` |
| `/api/merchant/todo-summary` | POST | `ApiMerchantController.java:1450` |
| `/api/merchant/upcoming-runs` | POST | `ApiMerchantController.java:1657` |
| `/api/merchant/update` | POST | `ApiMerchantController.java:1273` |
| `/api/merchant/verification-records` | POST | `ApiMerchantController.java:1856` |
| `/api/monthly-recap` | GET | `MonthlyRecapController.java:12` |
| `/api/object-card/list` | POST | `ApiObjectCardController.java:54` |
| `/api/object-card/rename` | POST | `ApiObjectCardController.java:78` |
| `/api/official/active-for-roam` | GET | `ApiOfficialEventController.java:210` |
| `/api/official/broadcast` | POST | `ApiOfficialEventController.java:432` |
| `/api/official/broadcast/{}/click` | POST | `ApiOfficialEventController.java:262` |
| `/api/official/broadcast/{}/recover` | POST | `ApiOfficialEventController.java:457` |
| `/api/official/broadcast/{}/stats` | GET | `ApiOfficialEventController.java:464` |
| `/api/official/can-publish` | GET | `ApiOfficialEventController.java:496` |
| `/api/official/command` | POST | `ApiOfficialEventController.java:74` |
| `/api/official/command/cancel` | POST | `ApiOfficialEventController.java:86` |
| `/api/official/command/query` | POST | `ApiOfficialEventController.java:81` |
| `/api/official/events` | GET | `ApiOfficialEventController.java:142` |
| `/api/official/events/{}` | GET | `ApiOfficialEventController.java:170` |
| `/api/official/events/{}/arrivals` | POST | `ApiOfficialEventController.java:216` |
| `/api/official/events/{}/attendance` | GET | `ApiOfficialEventController.java:62` |
| `/api/official/events/{}/attendance/manage` | GET | `ApiOfficialEventController.java:65` |
| `/api/official/events/{}/complete` | POST | `ApiOfficialEventController.java:187` |
| `/api/official/events/{}/share-code` | POST | `ApiOfficialEventController.java:155` |
| `/api/official/events/{}/signup` | POST | `ApiOfficialEventController.java:178` |
| `/api/official/invites` | GET/POST | `ApiOfficialEventController.java:273` |
| `/api/official/merchant-invites` | GET | `ApiOfficialEventController.java:305` |
| `/api/official/my-events` | GET | `ApiOfficialEventController.java:202` |
| `/api/official/my-published` | GET | `ApiOfficialEventController.java:485` |
| `/api/official/publish` | POST | `ApiOfficialEventController.java:322` |
| `/api/official/signup-command` | POST | `ApiOfficialEventController.java:92` |
| `/api/official/signup-command/cancel` | POST | `ApiOfficialEventController.java:102` |
| `/api/official/signup-command/query` | POST | `ApiOfficialEventController.java:97` |
| `/api/official/v2/events/{}/publish-check` | GET | `ApiOfficialEventController.java:363` |
| `/api/official/v2/organizer-invites/{}/accept` | POST | `ApiOfficialEventController.java:234` |
| `/api/official/v2/organizer-invites/{}/decline` | POST | `ApiOfficialEventController.java:244` |
| `/api/official/v2/organizer-invites/{}/{}` | POST | `ApiOfficialEventController.java:234` |
| `/api/official/v2/parties/{}/ACCEPT` | POST | `ApiOfficialEventController.java:224` |
| `/api/official/v2/parties/{}/DECLINE` | POST | `ApiOfficialEventController.java:224` |
| `/api/official/v2/parties/{}/WITHDRAW` | POST | `ApiOfficialEventController.java:224` |
| `/api/official/v2/parties/{}/{}` | POST | `ApiOfficialEventController.java:224` |
| `/api/official/v2/party-inbox` | GET | `ApiOfficialEventController.java:254` |
| `/api/order-center/detail` | POST | `ApiOrderCenterController.java:17` |
| `/api/orient/safety/check` | POST | `ApiOrientController.java:155` |
| `/api/orient/scoring/appeal` | POST | `ApiOrientScoringController.java:74` |
| `/api/orient/scoring/dispute` | POST | `ApiOrientScoringController.java:83` |
| `/api/orient/scoring/mine` | GET | `ApiMemberAccountController.java:41` |
| `/api/orient/scoring/receipt` | GET | `ApiOrientScoringController.java:92` |
| `/api/orient/scoring/session/{}` | GET | `ApiOrientScoringController.java:34` |
| `/api/orient/scoring/session/{}/leaderboard` | GET | `ApiOrientScoringController.java:50` |
| `/api/orient/scoring/session/{}/recovery` | POST | `ApiOrientScoringController.java:42` |
| `/api/orient/scoring/session/{}/settle` | POST | `ApiOrientScoringController.java:66` |
| `/api/orient/scoring/session/{}/sync` | POST | `ApiOrientScoringController.java:58` |
| `/api/orient/task/alternative` | POST | `ApiOrientController.java:56` |
| `/api/orient/task/alternative/receipt` | GET | `ApiOrientTaskReceiptController.java:18` |
| `/api/orient/task/alternative/submit` | POST | `ApiOrientController.java:81` |
| `/api/orient/task/state` | GET | `ApiOrientController.java:70` |
| `/api/orient/team/detail` | GET | `ApiOrientController.java:135` |
| `/api/orient/team/lobby` | GET | `ApiOrientController.java:125` |
| `/api/orient/team/ranking` | GET | `ApiOrientController.java:145` |
| `/api/personal-exploration-export/page` | POST | `PersonalExplorationExportController.java:34` |
| `/api/personal-exploration-export/prepare` | POST | `PersonalExplorationExportController.java:33` |
| `/api/platform-pass` | GET | `ApiPlatformPassController.java:38` |
| `/api/platform-pass/library` | GET | `ApiPlatformPassController.java:52` |
| `/api/platform-pass/orders` | GET/POST | `ApiPlatformPassController.java:59` |
| `/api/platform-pass/orders/` | GET/POST | `ApiPlatformPassController.java:59` |
| `/api/platform-pass/orders/{}` | GET | `ApiPlatformPassController.java:73` |
| `/api/platform-pass/orders/{}/cancel` | POST | `ApiPlatformPassController.java:97` |
| `/api/platform-pass/orders/{}/confirm` | POST | `ApiPlatformPassController.java:85` |
| `/api/platform-pass/orders/{}/pay` | POST | `ApiPlatformPassController.java:79` |
| `/api/platform-pass/orders/{}/refund-apply` | POST | `ApiPlatformPassController.java:91` |
| `/api/play/achievements` | POST | `ApiPlayProgressController.java:400` |
| `/api/play/action-context` | GET | `ApiPlayProgressController.java:120` |
| `/api/play/action-receipt` | GET | `ApiPlayProgressController.java:125` |
| `/api/play/advanced/action` | POST | `ApiAdvancedPlayController.java:83` |
| `/api/play/advanced/leaderboard` | GET | `ApiAdvancedPlayController.java:146` |
| `/api/play/advanced/receipt` | GET | `ApiAdvancedPlayController.java:124` |
| `/api/play/advanced/start` | POST | `ApiAdvancedPlayController.java:45` |
| `/api/play/advanced/state` | GET | `ApiAdvancedPlayController.java:135` |
| `/api/play/answer` | POST | `ApiPlayProgressController.java:165` |
| `/api/play/arrive` | POST | `ApiPlayProgressController.java:277` |
| `/api/play/character` | GET | `ApiPlayCharacterController.java:30` |
| `/api/play/check/bargain` | POST | `ApiPlayCheckController.java:110` |
| `/api/play/check/momentum` | POST | `ApiPlayCheckController.java:128` |
| `/api/play/check/receipt` | GET | `ApiPlayCheckController.java:145` |
| `/api/play/check/reroll` | POST | `ApiPlayCheckController.java:62` |
| `/api/play/check/rest` | POST | `ApiPlayCheckController.java:96` |
| `/api/play/check/roll` | POST | `ApiPlayCheckController.java:45` |
| `/api/play/check/settle` | POST | `ApiPlayCheckController.java:79` |
| `/api/play/checkin` | POST | `ApiPlayProgressController.java:132` |
| `/api/play/companionLine` | GET | `ApiPlayProgressController.java:114` |
| `/api/play/contact` | GET | `ApiMemberAccountController.java:29` |
| `/api/play/content-manifest` | GET | `ApiPlayProgressController.java:64` |
| `/api/play/encounter` | GET | `ApiPlayEncounterController.java:27` |
| `/api/play/ending` | GET | `ApiPlayProgressController.java:96` |
| `/api/play/feedback/submit` | POST | `ApiPlayFeedbackController.java:36` |
| `/api/play/growth` | POST | `ApiPlayProgressController.java:394` |
| `/api/play/help` | GET | `ApiPlayHelpController.java:64` |
| `/api/play/help/advanced/receipt` | GET | `ApiPlayHelpController.java:120` |
| `/api/play/help/receipt` | GET | `ApiPlayHelpController.java:109` |
| `/api/play/help/shared` | POST | `ApiPlayHelpController.java:46` |
| `/api/play/help/skip` | POST | `ApiPlayHelpController.java:95` |
| `/api/play/help/use` | POST | `ApiPlayHelpController.java:75` |
| `/api/play/hint/unlock` | POST | `ApiPlayProgressController.java:408` |
| `/api/play/history` | GET | `ApiPlayProgressController.java:104` |
| `/api/play/journey/ask` | POST | `ApiPlayJourneyActionController.java:46` |
| `/api/play/journey/backpack` | GET | `ApiPlayJourneyReadController.java:44` |
| `/api/play/journey/call` | POST | `ApiPlayJourneyActionController.java:61` |
| `/api/play/journey/casebook` | GET | `ApiPlayJourneyReadController.java:31` |
| `/api/play/journey/ending` | GET | `ApiPlayJourneyController.java:40` |
| `/api/play/journey/opening/complete` | POST | `ApiPlayJourneyActionController.java:168` |
| `/api/play/journey/stage-end` | GET | `ApiPlayJourneyController.java:27` |
| `/api/play/journey/thought/sync` | POST | `ApiPlayJourneyActionController.java:101` |
| `/api/play/leaderboard` | GET | `ApiPlayProgressController.java:387` |
| `/api/play/my-completed` | POST | `ApiPlayProgressController.java:374` |
| `/api/play/nodes` | GET | `ApiPlayProgressController.java:51` |
| `/api/play/orient/session` | GET | `ApiOrientSessionController.java:112` |
| `/api/play/orient/session/abandon` | POST | `ApiOrientSessionController.java:92` |
| `/api/play/orient/session/current` | GET | `ApiOrientSessionController.java:106` |
| `/api/play/orient/session/prepare` | POST | `ApiOrientSessionController.java:46` |
| `/api/play/orient/session/receipt` | GET | `ApiOrientSessionController.java:118` |
| `/api/play/orient/session/start` | POST | `ApiOrientSessionController.java:61` |
| `/api/play/orient/session/task/{}/result` | POST | `ApiOrientSessionController.java:98` |
| `/api/play/os/{}` | GET | `ApiPlayProgressController.java:260` |
| `/api/play/photo` | POST | `ApiPlayProgressController.java:355` |
| `/api/play/player-journey/choices` | GET | `ApiPlayerJourneyController.java:43` |
| `/api/play/player-journey/memory` | GET | `ApiPlayerJourneyController.java:55` |
| `/api/play/player-journey/report` | GET | `ApiPlayerJourneyController.java:37` |
| `/api/play/player-journey/seats` | GET | `ApiPlayerJourneyController.java:49` |
| `/api/play/preference/{}` | GET | `ApiPlayProgressController.java:220` |
| `/api/play/preference/{}/submit` | POST | `ApiPlayProgressController.java:228` |
| `/api/play/puzzle/hint` | POST | `ApiPlayProgressController.java:213` |
| `/api/play/puzzle/reveal` | POST | `ApiPlayProgressController.java:193` |
| `/api/play/route-state` | GET | `ApiPlayProgressController.java:83` |
| `/api/play/rpg/status` | GET | `ApiPlayRpgController.java:31` |
| `/api/play/run-session` | GET | `ApiPlayRunSessionController.java:78` |
| `/api/play/run-session/` | GET | `ApiPlayRunSessionController.java:78` |
| `/api/play/run-session/clear` | POST | `ApiPlayRunSessionController.java:87` |
| `/api/play/run-session/list` | GET | `ApiPlayRunSessionController.java:99` |
| `/api/play/run-session/save` | POST | `ApiPlayRunSessionController.java:54` |
| `/api/play/run/branch` | POST | `ApiPlayProgressController.java:441` |
| `/api/play/run/profile` | POST | `ApiPlayProgressController.java:421` |
| `/api/play/scan-entry` | POST | `ApiPlayProgressController.java:157` |
| `/api/play/seat-invitations` | GET | `ApiRegistrationSeatInvitationController.java:63` |
| `/api/play/seat-invitations/claim` | POST | `ApiRegistrationSeatInvitationController.java:75` |
| `/api/play/seat-invitations/claim-phone` | POST | `ApiRegistrationSeatInvitationController.java:51` |
| `/api/play/seat-invitations/claim-phone/` | POST | `ApiRegistrationSeatInvitationController.java:51` |
| `/api/play/seat-invitations/invite` | POST | `ApiRegistrationSeatInvitationController.java:39` |
| `/api/play/seat-invitations/mine` | GET | `ApiRegistrationSeatInvitationController.java:57` |
| `/api/play/seat-invitations/transfer-phone` | POST | `ApiRegistrationSeatInvitationController.java:45` |
| `/api/play/seat-invitations/{}` | GET | `ApiRegistrationSeatInvitationController.java:69` |
| `/api/play/seat-invitations/{}/cancel` | POST | `ApiRegistrationSeatInvitationController.java:81` |
| `/api/play/sensor-result` | POST | `ApiPlayProgressController.java:268` |
| `/api/play/setup` | GET | `ApiTopicPlaySetupController.java:80` |
| `/api/play/tag/{}/confirm` | POST | `ApiPlayProgressController.java:236` |
| `/api/play/tag/{}/correct` | POST | `ApiPlayProgressController.java:252` |
| `/api/play/tag/{}/revoke` | POST | `ApiPlayProgressController.java:244` |
| `/api/play/theme/action` | POST | `ApiThemeRuntimeController.java:27` |
| `/api/play/theme/card` | GET | `ApiThemeRuntimeController.java:58` |
| `/api/play/theme/gameplay-action` | POST | `ApiThemeRuntimeController.java:44` |
| `/api/play/theme/gameplay-preview` | POST | `ApiThemeRuntimeController.java:36` |
| `/api/play/theme/history` | GET | `ApiThemeRuntimeController.java:60` |
| `/api/play/theme/replay` | POST | `ApiThemeRuntimeController.java:56` |
| `/api/play/theme/state` | GET | `ApiThemeRuntimeController.java:22` |
| `/api/play/theme/support-matrix` | GET | `ApiThemeRuntimeController.java:17` |
| `/api/points/list` | POST | `ApiPointsController.java:70` |
| `/api/points/result_list` | POST | `ApiPointsController.java:40` |
| `/api/preset/gameplay/draft` | POST | `ApiPresetController.java:131` |
| `/api/preset/gameplay/info` | GET | `ApiPresetController.java:110` |
| `/api/preset/gameplay/list` | GET | `ApiPresetController.java:98` |
| `/api/preset/route/info` | GET | `ApiPresetController.java:67` |
| `/api/preset/route/list` | GET | `ApiPresetController.java:59` |
| `/api/product/info` | POST | `ApiProductController.java:87` |
| `/api/product/list` | POST | `ApiProductController.java:55` |
| `/api/project/home` | POST | `ApiProjectController.java:93` |
| `/api/project/my` | POST | `ApiProjectController.java:205` |
| `/api/project/players` | POST | `ApiProjectController.java:152` |
| `/api/public-catalog/city/list` | POST | `ApiPublicContentCatalogController.java:64` |
| `/api/public-catalog/filters` | POST | `ApiPublicContentCatalogController.java:202` |
| `/api/public-catalog/ids` | POST | `ApiPublicContentCatalogController.java:158` |
| `/api/public-catalog/info` | POST | `ApiPublicContentCatalogController.java:188` |
| `/api/public-catalog/list` | POST | `ApiPublicContentCatalogController.java:97` |
| `/api/public-catalog/map` | POST | `ApiPublicContentCatalogController.java:132` |
| `/api/publish/home` | POST | `ApiPublishController.java:60` |
| `/api/publisher/identity` | POST | `ApiMemberIdentityController.java:42` |
| `/api/publisher/identity/status` | POST | `ApiMemberIdentityController.java:63` |
| `/api/rank/list` | GET | `ApiScopedLeaderboardController.java:33` |
| `/api/referral/landing/gift` | POST | `ApiReferralLandingController.java:49` |
| `/api/referral/landing/referral` | POST | `ApiReferralLandingController.java:38` |
| `/api/registration/cancel` | POST | `ApiRegistrationController.java:351` |
| `/api/registration/cancel-by-owner` | POST | `ApiRegistrationController.java:416` |
| `/api/registration/cancel-refund` | POST | `ApiRegistrationController.java:386` |
| `/api/registration/count_by_date` | POST | `ApiRegistrationController.java:505` |
| `/api/registration/create` | POST | `ApiRegistrationController.java:140` |
| `/api/registration/explore-completion` | POST | `ApiRegistrationController.java:461` |
| `/api/registration/info` | POST | `ApiRegistrationController.java:441` |
| `/api/registration/join_info` | POST | `ApiRegistrationController.java:475` |
| `/api/registration/list` | POST | `ApiRegistrationController.java:517` |
| `/api/registration/merchant/cancel` | POST | `ApiRegistrationMerchantController.java:85` |
| `/api/registration/merchant/create` | POST | `ApiRegistrationMerchantController.java:255` |
| `/api/registration/merchant/info` | POST | `ApiRegistrationMerchantController.java:185` |
| `/api/registration/merchant/list` | POST | `ApiRegistrationMerchantController.java:123` |
| `/api/registration/merchant/select` | POST | `ApiRegistrationMerchantController.java:214` |
| `/api/registration/merchant/update` | POST | `ApiRegistrationMerchantController.java:159` |
| `/api/registration/my-joined` | POST | `ApiRegistrationController.java:588` |
| `/api/registration/pay` | POST | `ApiRegistrationController.java:187` |
| `/api/registration/pay/app` | POST | `ApiRegistrationController.java:259` |
| `/api/registration/payment-readiness` | POST | `ApiRegistrationController.java:127` |
| `/api/registration/quote` | POST | `ApiRegistrationController.java:104` |
| `/api/registration/scan_dynamic_code` | POST | `ApiRegistrationController.java:616` |
| `/api/registration/scan_group_member_ticket` | POST | `ApiRegistrationController.java:623` |
| `/api/registration/scan_qr_code` | POST | `ApiRegistrationController.java:633` |
| `/api/registration/scan_qr_code_chapter` | POST | `ApiRegistrationController.java:596` |
| `/api/registration/scan_qr_code_station` | POST | `ApiRegistrationController.java:606` |
| `/api/registration/xpay/confirm` | POST | `ApiRegistrationController.java:230` |
| `/api/roam/badge/shop-streak` | GET | `ApiRoamController.java:542` |
| `/api/roam/checkin` | POST | `ApiRoamController.java:996` |
| `/api/roam/entry/nearby` | GET | `ApiRoamController.java:202` |
| `/api/roam/finish` | POST | `ApiRoamController.java:877` |
| `/api/roam/hangout/nearby` | GET | `ApiRoamHangoutController.java:47` |
| `/api/roam/nearby-exploreday` | GET | `ApiRoamController.java:194` |
| `/api/roam/nearby-runners` | POST | `ApiRoamController.java:813` |
| `/api/roam/passport/history` | GET | `ApiRoamPassportController.java:19` |
| `/api/roam/passport/record` | GET | `ApiRoamPassportController.java:23` |
| `/api/roam/passport/summary` | GET | `ApiRoamPassportController.java:25` |
| `/api/roam/poi/discover` | POST | `ApiRoamController.java:230` |
| `/api/roam/pois` | GET | `ApiRoamController.java:143` |
| `/api/roam/presence` | POST | `ApiRoamController.java:697` |
| `/api/roam/presence-visibility` | GET/POST | `ApiRoamController.java:737` |
| `/api/roam/reveal` | POST | `ApiRoamController.java:623` |
| `/api/roam/session` | GET | `ApiRoamController.java:599` |
| `/api/roam/session/records` | POST | `ApiRoamController.java:606` |
| `/api/roam/share/revoke` | POST | `ApiRoamShareController.java:111` |
| `/api/roam/share/snapshot` | GET/POST | `ApiRoamShareController.java:57` |
| `/api/roam/shop/visit` | POST | `ApiRoamController.java:332` |
| `/api/roam/shop/visitors` | POST | `ApiRoamController.java:442` |
| `/api/roam/stamp/create` | POST | `ApiRoamStampController.java:99` |
| `/api/roam/stamp/exchange` | POST | `ApiRoamStampController.java:177` |
| `/api/roam/stamp/list` | POST | `ApiRoamStampController.java:266` |
| `/api/roam/stamp/received` | POST | `ApiRoamStampController.java:246` |
| `/api/roam/tiles` | GET | `ApiRoamController.java:556` |
| `/api/roam/tiles/page` | GET | `ApiRoamController.java:565` |
| `/api/role/info` | POST | `ApiRoleController.java:75` |
| `/api/search/unified` | GET/POST | `ApiContentSearchController.java:40` |
| `/api/sms/send` | POST | `ApiLoginController.java:496` |
| `/api/stats/club` | POST | `ApiStatsController.java:68` |
| `/api/team/applications` | POST | `ApiPlayTeamController.java:177` |
| `/api/team/apply` | POST | `ApiPlayTeamController.java:152` |
| `/api/team/command` | POST | `ApiPlayTeamController.java:38` |
| `/api/team/command/cancel` | POST | `ApiPlayTeamController.java:50` |
| `/api/team/command/query` | POST | `ApiPlayTeamController.java:45` |
| `/api/team/create` | POST | `ApiPlayTeamController.java:66` |
| `/api/team/disband` | POST | `ApiPlayTeamController.java:245` |
| `/api/team/handle` | POST | `ApiPlayTeamController.java:210` |
| `/api/team/info` | POST | `ApiPlayTeamController.java:100` |
| `/api/team/invite-qrcode` | POST | `ApiPlayTeamController.java:261` |
| `/api/team/join` | POST | `ApiPlayTeamController.java:130` |
| `/api/team/join-mode` | POST | `ApiPlayTeamController.java:85` |
| `/api/team/kick` | POST | `ApiPlayTeamController.java:233` |
| `/api/team/my` | POST | `ApiPlayTeamController.java:273` |
| `/api/team/my-applications` | POST | `ApiPlayTeamController.java:187` |
| `/api/team/nearby` | GET | `ApiPlayTeamController.java:141` |
| `/api/team/quit` | POST | `ApiPlayTeamController.java:222` |
| `/api/team/report` | POST | `ApiPlayTeamController.java:197` |
| `/api/team/trail/consent` | POST | `ApiPlayTeamController.java:296` |
| `/api/team/trail/state` | GET | `ApiPlayTeamController.java:288` |
| `/api/team/trail/sync` | POST | `ApiPlayTeamController.java:306` |
| `/api/team/withdraw` | POST | `ApiPlayTeamController.java:166` |
| `/api/team/{}` | POST | `ApiPlayTeamController.java:38` |
| `/api/template/adopt-draft` | POST | `ApiTemplateController.java:222` |
| `/api/template/adoption-detail` | GET | `ApiTemplateController.java:251` |
| `/api/template/adoption-receipt` | GET | `ApiTemplateController.java:242` |
| `/api/template/adoption-source` | GET | `ApiTemplateController.java:233` |
| `/api/template/author-info` | POST | `ApiTemplateController.java:266` |
| `/api/template/author-myinfo` | POST | `ApiTemplateController.java:274` |
| `/api/template/delete` | POST | `ApiTemplateController.java:317` |
| `/api/template/draft` | POST | `ApiTemplateController.java:166` |
| `/api/template/homeData` | POST | `ApiTemplateController.java:652` |
| `/api/template/info` | POST | `ApiTemplateController.java:663` |
| `/api/template/list` | POST | `ApiTemplateController.java:574` |
| `/api/template/my-list` | POST | `ApiTemplateController.java:400` |
| `/api/template/myinfo` | POST | `ApiTemplateController.java:797` |
| `/api/template/personal-report` | POST | `ApiTemplateController.java:755` |
| `/api/template/publish` | POST | `ApiTemplateController.java:98` |
| `/api/template/report` | POST | `ApiTemplateController.java:735` |
| `/api/template/topic-template/binding` | POST | `ApiTopicTemplateController.java:292` |
| `/api/template/topic-template/binding-status` | POST | `ApiTopicTemplateController.java:361` |
| `/api/template/topic-template/info` | POST | `ApiTopicTemplateController.java:87` |
| `/api/template/topic-template/list` | POST | `ApiTopicTemplateController.java:73` |
| `/api/template/topic-template/save-as` | POST | `ApiTopicTemplateController.java:417` |
| `/api/template/topic-template/use` | POST | `ApiTopicTemplateController.java:180` |
| `/api/template/updateLibraryStatus` | POST | `ApiTemplateController.java:351` |
| `/api/template/{}/market-submit` | POST | `ApiTemplateController.java:293` |
| `/api/topic/attribute-binding` | GET | `ApiTopicAttributeBindingController.java:22` |
| `/api/topic/author-edit-detail` | POST | `ApiTopicController.java:1026` |
| `/api/topic/author-saved-detail` | POST | `ApiTopicController.java:1033` |
| `/api/topic/beta/graduate` | POST | `ApiTopicController.java:1804` |
| `/api/topic/cancel` | POST | `ApiTopicController.java:1371` |
| `/api/topic/cancel_preview` | POST | `ApiTopicController.java:1429` |
| `/api/topic/cast/voice` | GET | `ApiTopicController.java:3493` |
| `/api/topic/chapter/finish` | POST | `ApiTopicController.java:2154` |
| `/api/topic/chapter/recruit` | POST | `ApiTopicController.java:2023` |
| `/api/topic/chapter/self-supply` | POST | `ApiFreeExploreAuthorController.java:46` |
| `/api/topic/chapter/self-supply/withdraw` | POST | `ApiFreeExploreAuthorController.java:65` |
| `/api/topic/chapter/supply-terms` | POST | `ApiTopicController.java:2094` |
| `/api/topic/create` | POST | `ApiTopicController.java:386` |
| `/api/topic/delete` | POST | `ApiTopicController.java:1331` |
| `/api/topic/edit-detail` | POST | `ApiTopicController.java:1065` |
| `/api/topic/fe/publish-for-sale` | POST | `ApiFreeExploreAuthorController.java:95` |
| `/api/topic/fe/sale-readiness` | GET | `ApiFreeExploreAuthorController.java:83` |
| `/api/topic/free-explore/visit-config` | GET/POST | `ApiTopicController.java:2248` |
| `/api/topic/host-node-answer` | POST | `ApiTopicController.java:915` |
| `/api/topic/host-qrcode` | POST | `ApiTopicController.java:879` |
| `/api/topic/info-to-merchant` | POST | `ApiTopicController.java:3268` |
| `/api/topic/info-to-user` | POST | `ApiTopicController.java:2282` |
| `/api/topic/invite-chapters` | POST | `ApiTopicController.java:987` |
| `/api/topic/like` | POST | `ApiTopicController.java:1844` |
| `/api/topic/like_list` | POST | `ApiTopicController.java:2925` |
| `/api/topic/list` | POST | `ApiTopicController.java:2680` |
| `/api/topic/merchant-recruitment-chapters` | POST | `ApiTopicController.java:1871` |
| `/api/topic/play-setup` | GET/PUT | `ApiTopicPlaySetupController.java:41` |
| `/api/topic/pricing/confirm` | POST | `ApiPricingController.java:82` |
| `/api/topic/pricing/preview` | POST | `ApiPricingController.java:54` |
| `/api/topic/pricing/sale-status` | GET | `ApiPricingController.java:197` |
| `/api/topic/pricing/settlement-pending` | GET | `ApiPricingController.java:176` |
| `/api/topic/publish-check` | GET | `ApiTopicStateKeyController.java:246` |
| `/api/topic/publish-draft` | POST | `ApiTopicController.java:1678` |
| `/api/topic/publish-status` | GET | `ApiTopicStateKeyController.java:267` |
| `/api/topic/recruit-slot-qrcode` | POST | `ApiTopicController.java:1973` |
| `/api/topic/report` | POST | `ApiTopicController.java:1554` |
| `/api/topic/share-code` | POST | `ApiTopicController.java:963` |
| `/api/topic/state-keys` | DELETE/GET/POST | `ApiTopicStateKeyController.java:78` |
| `/api/topic/state-keys/` | DELETE/GET/POST | `ApiTopicStateKeyController.java:78` |
| `/api/topic/state-keys/named` | DELETE/POST | `ApiTopicAttributeController.java:90` |
| `/api/topic/state-keys/{}` | PUT | `ApiTopicStateKeyController.java:126` |
| `/api/topic/transfer-to-club` | POST | `ApiTopicController.java:1595` |
| `/api/topic/update` | POST | `ApiTopicController.java:749` |
| `/api/topic/update_user_status` | POST | `ApiTopicController.java:1468` |
| `/api/topic/v2/create` | POST | `ApiTopicController.java:393` |
| `/api/topic/v2/update` | POST | `ApiTopicController.java:756` |
| `/api/topic/xp-budget` | POST | `ApiTopicController.java:2669` |
| `/api/user/address/action` | POST | `ApiUmsMemberController.java:839` |
| `/api/user/address/delete` | POST | `ApiUmsMemberController.java:828` |
| `/api/user/address/info` | POST | `ApiUmsMemberController.java:817` |
| `/api/user/address/list` | POST | `ApiUmsMemberController.java:808` |
| `/api/user/address/setDefault` | POST | `ApiUmsMemberController.java:903` |
| `/api/user/balance/list` | POST | `ApiUmsMemberController.java:251` |
| `/api/user/deregister/apply` | POST | `ApiAccountDeregistrationController.java:54` |
| `/api/user/deregister/cancel` | POST | `ApiAccountDeregistrationController.java:92` |
| `/api/user/deregister/precheck` | POST | `ApiAccountDeregistrationController.java:46` |
| `/api/user/deregister/status` | GET | `ApiAccountDeregistrationController.java:104` |
| `/api/user/follow/action` | POST | `ApiUmsMemberController.java:924` |
| `/api/user/info` | POST | `ApiUmsMemberController.java:531` |
| `/api/user/invite_list` | POST | `ApiUmsMemberController.java:480` |
| `/api/user/list` | POST | `ApiUmsMemberController.java:466` |
| `/api/user/nickname/check` | POST | `ApiUmsMemberController.java:125` |
| `/api/user/nickname/suggest` | POST | `ApiUmsMemberController.java:131` |
| `/api/user/player-code` | POST | `ApiUmsMemberController.java:144` |
| `/api/user/points/list` | POST | `ApiUmsMemberController.java:215` |
| `/api/user/points/statistics` | POST | `ApiUmsMemberController.java:168` |
| `/api/user/profile/review` | GET | `ApiUmsMemberController.java:760` |
| `/api/user/public-info` | POST | `ApiUmsMemberController.java:505` |
| `/api/user/setInviter` | POST | `ApiUmsMemberController.java:779` |
| `/api/user/update` | POST | `ApiUmsMemberController.java:651` |
| `/api/userInfo` | POST | `ApiLoginController.java:265` |
| `/api/v1/community/appeals` | POST | `ApiCommunityPostController.java:215` |
| `/api/v1/community/capabilities` | GET | `ApiCommunityPostController.java:35` |
| `/api/v1/community/comments/{}/actions` | POST | `ApiCommunityPostController.java:174` |
| `/api/v1/community/comments/{}/actions/LIKE` | DELETE | `ApiCommunityPostController.java:179` |
| `/api/v1/community/drafts` | GET | `ApiCommunityPostController.java:78` |
| `/api/v1/community/feeds/{}` | GET | `ApiCommunityPostController.java:107` |
| `/api/v1/community/guidelines/ack` | POST | `ApiCommunityPostController.java:205` |
| `/api/v1/community/guidelines/active` | GET | `ApiCommunityPostController.java:198` |
| `/api/v1/community/me/bookmarks` | GET | `ApiCommunityPostController.java:84` |
| `/api/v1/community/me/enforcements` | GET | `ApiCommunityPostController.java:220` |
| `/api/v1/community/me/posts` | GET | `ApiCommunityPostController.java:90` |
| `/api/v1/community/me/{}` | GET | `ApiCommunityPostController.java:84` |
| `/api/v1/community/media/register` | POST | `ApiCommunityPostController.java:39` |
| `/api/v1/community/notification-preferences` | GET/PATCH | `ApiCommunityPostController.java:232` |
| `/api/v1/community/notifications` | GET | `ApiCommunityPostController.java:226` |
| `/api/v1/community/notifications/` | GET | `ApiCommunityPostController.java:226` |
| `/api/v1/community/notifications/{}/read` | POST | `ApiCommunityPostController.java:243` |
| `/api/v1/community/posts` | POST | `ApiCommunityPostController.java:44` |
| `/api/v1/community/posts/{}` | DELETE/GET/PATCH | `ApiCommunityPostController.java:49` |
| `/api/v1/community/posts/{}/actions` | POST | `ApiCommunityPostController.java:128` |
| `/api/v1/community/posts/{}/actions/BOOKMARK` | DELETE | `ApiCommunityPostController.java:133` |
| `/api/v1/community/posts/{}/actions/LIKE` | DELETE | `ApiCommunityPostController.java:133` |
| `/api/v1/community/posts/{}/actions/{}` | DELETE | `ApiCommunityPostController.java:133` |
| `/api/v1/community/posts/{}/comments` | GET/POST | `ApiCommunityPostController.java:140` |
| `/api/v1/community/posts/{}/comments/{}` | DELETE | `ApiCommunityPostController.java:160` |
| `/api/v1/community/posts/{}/comments/{}/approve` | POST | `ApiCommunityPostController.java:154` |
| `/api/v1/community/posts/{}/location` | DELETE | `ApiCommunityPostController.java:64` |
| `/api/v1/community/posts/{}/publish` | POST | `ApiCommunityPostController.java:54` |
| `/api/v1/community/posts/{}/revisions` | GET | `ApiCommunityPostController.java:96` |
| `/api/v1/community/reference-options/{}` | GET | `ApiCommunityPostController.java:101` |
| `/api/v1/community/reports` | POST | `ApiCommunityPostController.java:210` |
| `/api/verify/citynode/issue` | POST | `ApiVerifyController.java:59` |
| `/api/verify/citynode/receipt` | POST | `ApiVerifyController.java:71` |
| `/api/verify/citynode/redeem` | POST | `ApiVerifyController.java:65` |
| `/api/verify/dyncode/issue` | POST | `ApiVerifyController.java:44` |
| `/api/verify/groupcode/issue` | POST | `ApiVerifyController.java:77` |
| `/api/verify/groupcode/redeem` | POST | `ApiVerifyController.java:92` |
| `/api/verify/seat/receipt` | POST | `ApiVerifyController.java:53` |
| `/api/video-bounty/accrual/mine` | GET | `ApiVideoBountyController.java:90` |
| `/api/video-bounty/campaign/list` | GET | `ApiVideoBountyController.java:53` |
| `/api/video-bounty/campaign/{}/attribution` | GET | `ApiVideoBountyController.java:116` |
| `/api/video-bounty/submission` | POST | `ApiVideoBountyController.java:60` |
| `/api/video-bounty/submission/` | POST | `ApiVideoBountyController.java:60` |
| `/api/video-bounty/submission/mine` | GET | `ApiVideoBountyController.java:66` |
| `/api/video-bounty/submission/{}/appeal` | POST | `ApiVideoBountyController.java:72` |
| `/api/video-bounty/submission/{}/attribution` | GET | `ApiVideoBountyController.java:104` |
| `/api/video-bounty/submission/{}/cancel` | POST | `ApiVideoBountyController.java:80` |
| `/api/wallet/stages` | POST | `ApiWalletController.java:60` |
| `/api/wallet/withdraw` | POST | `ApiWalletController.java:72` |
| `/api/withdrawal/create` | POST | `ApiWithdrawalController.java:88` |
| `/api/withdrawal/list` | POST | `ApiWithdrawalController.java:63` |
| `/api/workshop/purchased/detail` | POST | `ApiWorkshopController.java:104` |
| `/api/workshop/purchased/installed-text/detail` | POST | `ApiWorkshopController.java:104` |
| `/api/workshop/purchased/list` | POST | `ApiWorkshopController.java:104` |
| `/api/workshop/v2/purchased/detail` | POST | `ApiWorkshopController.java:75` |
| `/api/workshop/v2/purchased/installed-text/detail` | POST | `ApiWorkshopController.java:98` |
| `/api/workshop/v2/purchased/list` | POST | `ApiWorkshopController.java:71` |
| `/api/{}/cancel` | POST | `ApiActivityController.java:564` |

</details>
