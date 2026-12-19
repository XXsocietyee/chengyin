# Missing backend routes for the iOS app (lane be-missing-routes)

2026-12-18. Source: `Core/ChinaReviewedRouteCapability.swift` on chein-app `origin/native/launch-1217`, every row marked `.missing` (349 rows). Each row was checked against the controllers on chengyin `master` (`ce4fdaddd`) and the open PRs.

How to read this:

- **Fix**: `BUILD` the backend must add it. `REMAP` an equivalent route already exists; the fix is on iOS (point the call at it and adapt the payload). `STALE` the exact route now exists on master; only the iOS mark is out of date. `PR` an open backend draft PR covers it. `OWNER` touches auth/JWT, payments, settlement or device trust, so it waits for owner approval.

- **v1**: judged from `docs/release/LAUNCH-STATUS.md` (China 1.0.0: guest browse, SMS sign-in, topics and play, clubs browse/join, report and block for App Review, push entitlement in build 24, payments off), `handoff/QA-PLAYER-REPORT.md`, and which routes the CheinUI live providers (`App/CheinDataL*Live.swift`) reach. Only one `.missing` literal appears in a live provider (`/api/marketing/product`, a prefix artifact). Every other row sits behind a gate that is closed in the China build, so none of them breaks 1.0.0 today; `v1-blocker` means the 1.0.0 surface or App Review needs it.

- **iOS call sites**: the Swift files holding the literal (tests, the capability file and shared wiring files left out).


## Summary

| v1 tag | rows |
|---|---|
| v1-blocker | 9 |
| v1.1 | 79 |
| later | 259 |
| drop | 2 |

| Fix | rows |
|---|---|
| BUILD | 221 |
| REMAP | 70 |
| STALE | 3 |
| PR | 6 |
| OWNER | 49 |

## Routes outside the capability table

These two are called by iOS code but have no row in `marks`, so they are not in the 349. Both are v1-blocker and are built by this lane.

| Route | iOS | Backend today | v1 | Fix |
|---|---|---|---|---|
| `POST /api/device/push-token` | `Core/DevicePushTokenUpload.swift`, `App/RemotePushRegistrationClient.swift` (APNs device token; `registerForRemoteNotifications` waits for this route) | none | v1-blocker | BUILD — `feature/device-push-token` |
| `POST /api/live-activity/token` | `Core/QuestPlanActivityTokenService.swift`, `App/QuestPlanActivityCenter.swift` (installed on `SessionRootView` in release; currently 404s and re-queues) | none | v1-blocker | BUILD — `feature/live-activity-token` |

## v1-blockers and what to do

- `/api/club/admission/receipt` — STALE. POST /api/club/admission/receipt. Exists on master (ApiClubController). Mark is stale.
- `/api/club/join-requests/apply` — REMAP. POST /api/club/join-requests. QA club.yaml join/apply passes through the existing route; point the mark at it.
- `/api/native/blacklist/current` — PR. POST /api/im/block, POST /api/im/unblock (writes). Covered by open draft PR #385 (feature/native-im-blacklist-1215): list/current/receipt/unblock/settle. Block itself stays on /api/im/block.
- `/api/native/blacklist/list` — PR. POST /api/im/block, POST /api/im/unblock (writes). Covered by open draft PR #385 (feature/native-im-blacklist-1215): list/current/receipt/unblock/settle. Block itself stays on /api/im/block.
- `/api/native/blacklist/receipt` — PR. POST /api/im/block, POST /api/im/unblock (writes). Covered by open draft PR #385 (feature/native-im-blacklist-1215): list/current/receipt/unblock/settle. Block itself stays on /api/im/block.
- `/api/native/blacklist/settle` — PR. POST /api/im/block, POST /api/im/unblock (writes). Covered by open draft PR #385 (feature/native-im-blacklist-1215): list/current/receipt/unblock/settle. Block itself stays on /api/im/block.
- `/api/native/blacklist/unblock` — PR. POST /api/im/block, POST /api/im/unblock (writes). Covered by open draft PR #385 (feature/native-im-blacklist-1215): list/current/receipt/unblock/settle. Block itself stays on /api/im/block.
- `/api/ugc/block` — REMAP. POST /api/im/block (form target_member_id). RePoint10Routes already maps it. Use the repoint.
- `/api/user/sms/send` — REMAP. POST /api/sms/send (form phone). RePoint10Routes already maps it. Auth area: no backend change.

## iOS-side remapping list

Rows where the backend already serves the behaviour under another path (`REMAP`) or the same path (`STALE`). The iOS route table / `RePoint*` adapters should point at these; no backend work needed beyond payload checks.

| iOS route | Use instead | v1 | Note |
|---|---|---|---|
| `/api/club/admission/receipt` | POST /api/club/admission/receipt | v1-blocker | Exists on master (ApiClubController). Mark is stale. |
| `/api/club/join-requests/apply` | POST /api/club/join-requests | v1-blocker | QA club.yaml join/apply passes through the existing route; point the mark at it. |
| `/api/ugc/block` | POST /api/im/block (form target_member_id) | v1-blocker | RePoint10Routes already maps it. Use the repoint. |
| `/api/user/sms/send` | POST /api/sms/send (form phone) | v1-blocker | RePoint10Routes already maps it. Auth area: no backend change. |
| `/api/activity/create-requests/read` | POST /api/activity/publish, /publish_precheck | v1.1 | Receipt/resume semantics missing; publish itself exists. |
| `/api/activity/create-requests/resume-post-processing` | POST /api/activity/publish, /publish_precheck | v1.1 | Receipt/resume semantics missing; publish itself exists. |
| `/api/activity/create-requests/submit` | POST /api/activity/publish, /publish_precheck | v1.1 | Receipt/resume semantics missing; publish itself exists. |
| `/api/club/activity/cancel` | POST /api/registration/cancel | v1.1 |  |
| `/api/club/activity/detail` | POST /api/activity/info | v1.1 |  |
| `/api/club/activity/join` | POST /api/registration/create | v1.1 | Free activities only while payments are off. |
| `/api/club/event-ops/series/original-result` | POST /api/club/event-ops/series/detail | v1.1 |  |
| `/api/club/events` | POST /api/club/calendar/sessions, /api/club/event-ops/series/* | v1.1 |  |
| `/api/club/events/Checkin` | POST /api/club/lead/arrive | v1.1 |  |
| `/api/club/events/save` | POST /api/club/calendar/sessions, /api/club/event-ops/series/* | v1.1 |  |
| `/api/club/notices` | POST /api/club/event-notification/send, /api/club/lead/broadcast | v1.1 | Partial: event notices only. |
| `/api/club/notices/send` | POST /api/club/event-notification/send, /api/club/lead/broadcast | v1.1 | Partial: event notices only. |
| `/api/club/open-settings/welcome-note-receipt` | POST /api/club/open-settings/welcome-note | v1.1 |  |
| `/api/club/post/operation/` | POST /api/club/post/create|update|delete, /api/club/post/comment/* | v1.1 |  |
| `/api/club/post/operation/comment/` | POST /api/club/post/create|update|delete, /api/club/post/comment/* | v1.1 |  |
| `/api/club/post/operation/receipt` | POST /api/club/post/create|update|delete, /api/club/post/comment/* | v1.1 |  |
| `/api/club/roles/assign-receipt` | POST /api/club/roles/assign-receipt | v1.1 | Exists on master (ApiClubRoleController). |
| `/api/club/roles/revoke-receipt` | POST /api/club/roles/revoke-receipt | v1.1 | Exists on master (ApiClubRoleController). |
| `/api/club/workbench` | POST /api/club/home, /api/club/recruit/overview | v1.1 |  |
| `/api/common/uploadOSS/receipt` | POST /api/common/uploadOSS | v1.1 |  |
| `/api/friend/team-invite/landing` | GET /api/play/seat-invitations/mine, POST /api/team/invite-qrcode | v1.1 | Partial: seat invitations + team QR cover the MP flow. |
| `/api/friend/team-invite/mine` | GET /api/play/seat-invitations/mine, POST /api/team/invite-qrcode | v1.1 | Partial: seat invitations + team QR cover the MP flow. |
| `/api/friend/team-invite/picker` | GET /api/play/seat-invitations/mine, POST /api/team/invite-qrcode | v1.1 | Partial: seat invitations + team QR cover the MP flow. |
| `/api/growth/leaderboard/anonymous` | GET/POST /api/growth/leaderboard | v1.1 | RePoint04 already targets it. |
| `/api/im/message` | POST /api/im/messages | v1.1 | Prefix family; the DM list/send exist as /api/im/messages and /api/im/send. |
| `/api/im/mute-receipt` | POST /api/im/mute | v1.1 | No receipt table; response of /api/im/mute is the result. |
| `/api/im/mute-state` | POST /api/im/conversations (muted flag) | v1.1 |  |
| `/api/im/notify-log` | GET /api/v1/community/notifications (community only) | v1.1 | Partial. |
| `/api/im/notify-pref` | GET/PATCH /api/v1/community/notification-preferences (community only) | v1.1 | Partial: community prefs only. |
| `/api/im/read-receipt` | POST /api/im/read | v1.1 |  |
| `/api/im/read-state` | POST /api/im/conversations (unread per conversation) | v1.1 |  |
| `/api/im/unread-summary` | POST /api/im/unread-total | v1.1 |  |
| `/api/marketing/product` | GET /api/marketing/product/{productId} | v1.1 | Prefix literal, not a real call. The detail read already exists. Drop the bare row from the iOS mark table. |
| `/api/native/home` | POST /api/project/home | v1.1 | CheinUI home uses existing topic/activity reads; this native-only aggregate is not needed for v1. |
| `/api/native/home/return` | POST /api/project/home | v1.1 | Private-home restore. /api/project/home covers the home read; return-restore state is client-side. |
| `/api/official/v2/events` | GET /api/official/my-published, POST /api/official/v2/drafts | v1.1 |  |
| `/api/play/advanced/time-window` | GET /api/play/advanced/state | v1.1 |  |
| `/api/play/city-orientation/` | POST /api/play/orient/session/task/{taskId}/result, GET /api/play/orient/session/current | v1.1 |  |
| `/api/play/city-orientation/answer` | POST /api/play/orient/session/task/{taskId}/result, GET /api/play/orient/session/current | v1.1 |  |
| `/api/play/city-orientation/receipt` | POST /api/play/orient/session/task/{taskId}/result, GET /api/play/orient/session/current | v1.1 |  |
| `/api/play/route-action` | GET /api/play/route-state | v1.1 |  |
| `/api/registration/original-event` | POST /api/registration/info | v1.1 |  |
| `/api/team/original-request` | POST /api/team/command/query | v1.1 |  |
| `/api/club/badge/original-receipt` | POST /api/club/badge/grant | later |  |
| `/api/coupon/command-receipt` | POST /api/coupon/status | later |  |
| `/api/im/message/context` | POST /api/im/messages (cursorId) | later |  |
| `/api/im/poll/create-receipt` | POST /api/im/poll/create | later |  |
| `/api/merchant/insight` | POST /api/ai/merchant/insight | later |  |
| `/api/merchant/poi/detail` | POST /api/merchant/info | later |  |
| `/api/project/state-requests/context` | POST /api/project/my | later |  |
| `/api/project/state-requests/read` | POST /api/project/my | later |  |
| `/api/project/state-requests/submit` | POST /api/project/my | later |  |
| `/api/template/author-requests/read` | POST /api/template/author-info|author-myinfo | later |  |
| `/api/template/author-requests/submit` | POST /api/template/author-info|author-myinfo | later |  |
| `/api/topic/cover` | POST /api/common/uploadOSS + /api/topic/update (cover field) | later |  |
| `/api/topic/cover/selection` | POST /api/common/uploadOSS + /api/topic/update (cover field) | later |  |
| `/api/topic/cover/selection/current` | POST /api/common/uploadOSS + /api/topic/update (cover field) | later |  |
| `/api/topic/cover/selection/status` | POST /api/common/uploadOSS + /api/topic/update (cover field) | later |  |
| `/api/topic/cover/upload` | POST /api/common/uploadOSS + /api/topic/update (cover field) | later |  |
| `/api/topic/cover/{}/content` | POST /api/common/uploadOSS + /api/topic/update (cover field) | later |  |
| `/api/topic/edit-requests/read` | POST /api/topic/edit-detail, /api/topic/update | later |  |
| `/api/topic/edit-requests/resume-post-processing` | POST /api/topic/edit-detail, /api/topic/update | later |  |
| `/api/topic/edit-requests/submit` | POST /api/topic/edit-detail, /api/topic/update | later |  |
| `/api/workshop/owned` | POST /api/workshop/v2/purchased/list|detail | later | RePoint10 lists it as a gap; v2 purchased list is the closest read. |
| `/api/workshop/owned/` | POST /api/workshop/v2/purchased/list|detail | later | RePoint10 lists it as a gap; v2 purchased list is the closest read. |
| `/api/workshop/owned/detail` | POST /api/workshop/v2/purchased/list|detail | later | RePoint10 lists it as a gap; v2 purchased list is the closest read. |
| `/api/workshop/owned/list` | POST /api/workshop/v2/purchased/list|detail | later | RePoint10 lists it as a gap; v2 purchased list is the closest read. |
| `/api/workshop/owned/package` | POST /api/workshop/v2/purchased/list|detail | later | RePoint10 lists it as a gap; v2 purchased list is the closest read. |
| `/api/workshop/purchased/install` | POST /api/workshop/purchased/install/submit | later |  |

## Owner approval needed

Not implemented by this lane (auth/RBAC/JWT, payments, settlement, entitlement transfer, device trust).

| iOS route | Why | v1 |
|---|---|---|
| `/api/asset/withdraw` | Bank withdrawal. Release switch is constant off. Payments: owner only. | drop |
| `/api/club-compensation/quality/evidence` | Compensation = money. | later |
| `/api/club/settlements` | Money read/export; payouts off. | later |
| `/api/club/settlements/export` | Money read/export; payouts off. | later |
| `/api/free-explore/bundle/transfer` | Moves a paid entitlement. | later |
| `/api/mod-commerce/` | Paid mods; payments/settlement. Owner. | later |
| `/api/mod-installation/` | Paid mods; payments/settlement. Owner. | later |
| `/api/mod-owned-report/licenses/` | Paid mods; payments/settlement. Owner. | later |
| `/api/mod-settlement/mine` | Paid mods; payments/settlement. Owner. | later |
| `/api/mod-settlement/mine/income` | Paid mods; payments/settlement. Owner. | later |
| `/api/mod-upgrade/` | Paid mods; payments/settlement. Owner. | later |
| `/api/native/device/enroll` | NativeEnrollmentService is never constructed in the app. Device-trust/anti-fraud: needs owner approval and a CBOR/attestation verifier (new code or dependency). | later |
| `/api/native/device/enrollment-challenge` | NativeEnrollmentService is never constructed in the app. Device-trust/anti-fraud: needs owner approval and a CBOR/attestation verifier (new code or dependency). | later |
| `/api/native/device/revoke` | NativeEnrollmentService is never constructed in the app. Device-trust/anti-fraud: needs owner approval and a CBOR/attestation verifier (new code or dependency). | later |
| `/api/native/device/status` | NativeEnrollmentService is never constructed in the app. Device-trust/anti-fraud: needs owner approval and a CBOR/attestation verifier (new code or dependency). | later |
| `/api/pay/create` | Payments off in 1.0.0. Owner only. | drop |
| `/api/reward-pledge` | Rewards with fulfilment; money-adjacent. Owner approval. | later |
| `/api/reward-pledge/` | Rewards with fulfilment; money-adjacent. Owner approval. | later |
| `/api/reward-pledge/awards` | Rewards with fulfilment; money-adjacent. Owner approval. | later |
| `/api/reward-pledge/awards/` | Rewards with fulfilment; money-adjacent. Owner approval. | later |
| `/api/reward-pledge/drafts` | Rewards with fulfilment; money-adjacent. Owner approval. | later |
| `/api/reward-pledge/fulfilment/awards` | Rewards with fulfilment; money-adjacent. Owner approval. | later |
| `/api/reward-pledge/fulfilment/expire` | Rewards with fulfilment; money-adjacent. Owner approval. | later |
| `/api/reward-pledge/fulfilment/preview` | Rewards with fulfilment; money-adjacent. Owner approval. | later |
| `/api/reward-pledge/fulfilment/redeem` | Rewards with fulfilment; money-adjacent. Owner approval. | later |
| `/api/reward-pledge/fulfilment/resolve` | Rewards with fulfilment; money-adjacent. Owner approval. | later |
| `/api/reward-pledge/ops` | Rewards with fulfilment; money-adjacent. Owner approval. | later |
| `/api/reward-pledge/ops/` | Rewards with fulfilment; money-adjacent. Owner approval. | later |
| `/api/reward-pledge/pledges` | Rewards with fulfilment; money-adjacent. Owner approval. | later |
| `/api/reward-pledge/review` | Rewards with fulfilment; money-adjacent. Owner approval. | later |
| `/api/reward-pledge/review/` | Rewards with fulfilment; money-adjacent. Owner approval. | later |
| `/api/reward-pledge/versions/{}/hold` | Rewards with fulfilment; money-adjacent. Owner approval. | later |
| `/api/reward-pledge/versions/{}/withdraw` | Rewards with fulfilment; money-adjacent. Owner approval. | later |
| `/api/rewards/noncash` | Reward grants; needs idempotency design + owner approval. | later |
| `/api/rewards/noncash/cases` | Reward grants; needs idempotency design + owner approval. | later |
| `/api/rewards/noncash/claims` | Reward grants; needs idempotency design + owner approval. | later |
| `/api/rewards/noncash/claims/recover` | Reward grants; needs idempotency design + owner approval. | later |
| `/api/rewards/noncash/subjects/{}` | Reward grants; needs idempotency design + owner approval. | later |
| `/api/rewards/noncash/versions/{}` | Reward grants; needs idempotency design + owner approval. | later |
| `/api/rewards/noncash/{}` | Reward grants; needs idempotency design + owner approval. | later |
| `/api/us/auth/apple/challenges` | Auth/JWT. US market is not open in 1.0.0. Owner approval needed. | later |
| `/api/us/auth/apple/exchange` | Auth/JWT. US market is not open in 1.0.0. Owner approval needed. | later |
| `/api/us/auth/session` | Auth/JWT. US market is not open in 1.0.0. Owner approval needed. | later |
| `/api/workshop/purchased/professional-operations/cancel` | Paid service; owner. | later |
| `/api/workshop/purchased/professional-operations/history` | Paid service; owner. | later |
| `/api/workshop/purchased/professional-operations/status` | Paid service; owner. | later |
| `/api/workshop/purchased/professional-operations/submit` | Paid service; owner. | later |
| `/api/workshop/purchased/professional-targets/detail` | Paid service; owner. | later |
| `/api/workshop/purchased/professional-targets/list` | Paid service; owner. | later |

## Full table

| # | iOS route | Feature / screen | iOS call sites | Backend equivalent | Fix | v1 | Note |
|---|---|---|---|---|---|---|---|
| 1 | `/api/activity/create-requests/read` | Publish tab: create activity | ActivityCreateRequestContract, PublishingTabRoutes | POST /api/activity/publish, /publish_precheck | REMAP | v1.1 | Receipt/resume semantics missing; publish itself exists. |
| 2 | `/api/activity/create-requests/resume-post-processing` | Publish tab: create activity | ActivityCreateRequestContract, PublishingTabRoutes | POST /api/activity/publish, /publish_precheck | REMAP | v1.1 | Receipt/resume semantics missing; publish itself exists. |
| 3 | `/api/activity/create-requests/submit` | Publish tab: create activity | ActivityCreateRequestContract, PublishingTabRoutes | POST /api/activity/publish, /publish_precheck | REMAP | v1.1 | Receipt/resume semantics missing; publish itself exists. |
| 4 | `/api/approved-topic-release/v1/prepare` | Creator: topic release review | ApprovedTopicReleaseDomain, ApprovedTopicReleaseSyntheticFixtures | POST /api/topic/create|update + existing review chain | BUILD | later |  |
| 5 | `/api/approved-topic-release/v1/publish` | Creator: topic release review | ApprovedTopicReleasePublicationClient, ApprovedTopicReleasePublicationSynthetic | POST /api/topic/create|update + existing review chain | BUILD | later |  |
| 6 | `/api/approved-topic-release/v1/review/current` | Creator: topic release review | ApprovedTopicReviewRequest | POST /api/topic/create|update + existing review chain | BUILD | later |  |
| 7 | `/api/approved-topic-release/v1/review/prepare` | Creator: topic release review | ApprovedTopicReviewRequest | POST /api/topic/create|update + existing review chain | BUILD | later |  |
| 8 | `/api/approved-topic-release/v1/review/sources` | Creator: topic release review | ApprovedTopicReviewRequest | POST /api/topic/create|update + existing review chain | BUILD | later |  |
| 9 | `/api/approved-topic-release/v1/review/status` | Creator: topic release review | ApprovedTopicReviewRequest | POST /api/topic/create|update + existing review chain | BUILD | later |  |
| 10 | `/api/approved-topic-release/v1/review/submit` | Creator: topic release review | ApprovedTopicReviewRequest | POST /api/topic/create|update + existing review chain | BUILD | later |  |
| 11 | `/api/approved-topic-release/v1/status` | Creator: topic release review | ApprovedTopicReleasePublicationClient, ApprovedTopicReleasePublicationSynthetic | POST /api/topic/create|update + existing review chain | BUILD | later |  |
| 12 | `/api/asset/withdraw` | Wallet: withdraw | RegionalEndpointAllowlistSectionView, RegionalEndpointAllowlistAudit | — | OWNER | drop | Bank withdrawal. Release switch is constant off. Payments: owner only. |
| 13 | `/api/channel-platform/admission/requests/` | Channel platform: admission & governance | BeGapImDesk, ChannelAdmissionGovernanceClient, NativeChannelOnboarding | — | BUILD | later |  |
| 14 | `/api/channel-platform/governance/moderation/requests/` | Channel platform: admission & governance | BeGapImDesk, NativeChannelAppealFlow, NativeChannelAppealRuntime | — | BUILD | later |  |
| 15 | `/api/channel-platform/governance/reports/requests/` | Channel platform: admission & governance | BeGapImDesk, NativeChannelReportFlow | — | BUILD | later |  |
| 16 | `/api/channel-platform/governance/requests/` | Channel platform: admission & governance | BeGapImDesk, NativeChannelManagementFinalForward, NativeChannelManagementIntent | — | BUILD | later |  |
| 17 | `/api/channel-platform/requests/` | Channel platform: admission & governance | BeGapImDesk, NativeChannelManagementFinalForward, NativeChannelManagementIntent | — | BUILD | later |  |
| 18 | `/api/channel/{}/board` | Channel platform: boards & progress | BeGapImDesk, NativeChannelProgressFinalForward, NativeChannelProgressService | — | BUILD | later | Unrelated to existing /api/channel/redeem (voucher channel). |
| 19 | `/api/channel/{}/board/` | Channel platform: boards & progress | BeGapImDesk, NativeChannelProgressFinalForward, NativeChannelProgressService | — | BUILD | later | Unrelated to existing /api/channel/redeem (voucher channel). |
| 20 | `/api/channel/{}/board/{}` | Channel platform: boards & progress | BeGapImDesk, NativeChannelProgressFinalForward, NativeChannelProgressService | — | BUILD | later | Unrelated to existing /api/channel/redeem (voucher channel). |
| 21 | `/api/channel/{}/progress/overview` | Channel platform: boards & progress | NativeChannelProgressFinalForward, NativeChannelProgressService | — | BUILD | later | Unrelated to existing /api/channel/redeem (voucher channel). |
| 22 | `/api/channel/{}/progress/privacy` | Channel platform: boards & progress | NativeProgressPrivacyContracts | — | BUILD | later | Unrelated to existing /api/channel/redeem (voucher channel). |
| 23 | `/api/channels/` | Channel platform: channel directory & permissions | ChannelDirectoryCatalogProducer, NativeChannelAuditFlow, NativeChannelManagementFinalForward | — | BUILD | later |  |
| 24 | `/api/channels/member-state-requests/{}` | Channel platform: channel directory & permissions | NativeChannelPersonalStateFlow | — | BUILD | later |  |
| 25 | `/api/channels/{}` | Channel platform: channel directory & permissions | ChannelDirectoryCatalogProducer, NativeChannelAuditFlow, NativeChannelManagementFinalForward | — | BUILD | later |  |
| 26 | `/api/channels/{}/archive` | Channel platform: channel directory & permissions | NativeChannelManagementFinalForward, NativeChannelManagementIntent | — | BUILD | later |  |
| 27 | `/api/channels/{}/effective/{}` | Channel platform: channel directory & permissions | NativeChannelManagementFinalForward, NativeChannelManagementService | — | BUILD | later |  |
| 28 | `/api/channels/{}/members` | Channel platform: channel directory & permissions | NativeChannelMentionTargets, NativeChannelRoleFlow, NativeFriendChannelSourceFlow | — | BUILD | later |  |
| 29 | `/api/channels/{}/op-log` | Channel platform: channel directory & permissions | NativeChannelAuditFlow | — | BUILD | later |  |
| 30 | `/api/channels/{}/permissions` | Channel platform: channel directory & permissions | NativeChannelManagementFinalForward, NativeChannelManagementIntent, NativeChannelManagementService | — | BUILD | later |  |
| 31 | `/api/channels/{}/permissions/{}/{}` | Channel platform: channel directory & permissions | NativeChannelManagementFinalForward, NativeChannelManagementIntent, NativeChannelManagementService | — | BUILD | later |  |
| 32 | `/api/channels/{}/restore` | Channel platform: channel directory & permissions | NativeChannelManagementFinalForward, NativeChannelManagementIntent | — | BUILD | later |  |
| 33 | `/api/city-game/` | CITY board game (CityGameProductionLease) | ReviewedCityGameLease, CityAcquisitionService, CityActionBudgetReader | — | BUILD | later | Whole family absent. QA "city-game" flow is the Christmas hunt topic, not this family. |
| 34 | `/api/city-game/acquisition` | CITY board game (CityGameProductionLease) | CityAcquisitionService, CityGameHTTPService | — | BUILD | later | Whole family absent. QA "city-game" flow is the Christmas hunt topic, not this family. |
| 35 | `/api/city-game/acquisition/` | CITY board game (CityGameProductionLease) | CityAcquisitionService, CityGameHTTPService | — | BUILD | later | Whole family absent. QA "city-game" flow is the Christmas hunt topic, not this family. |
| 36 | `/api/city-game/action-budget` | CITY board game (CityGameProductionLease) | CityActionBudgetReader, CityActionBudgetRecovery, CityActionBudgetScopedTransport | — | BUILD | later | Whole family absent. QA "city-game" flow is the Christmas hunt topic, not this family. |
| 37 | `/api/city-game/action-budget/command` | CITY board game (CityGameProductionLease) | CityActionBudgetRecovery, CityGameHTTPService | — | BUILD | later | Whole family absent. QA "city-game" flow is the Christmas hunt topic, not this family. |
| 38 | `/api/city-game/action-budget/request/{}` | CITY board game (CityGameProductionLease) | CityActionBudgetReader, CityGameHTTPService | — | BUILD | later | Whole family absent. QA "city-game" flow is the Christmas hunt topic, not this family. |
| 39 | `/api/city-game/action-budget/state` | CITY board game (CityGameProductionLease) | CityActionBudgetReader, CityGameHTTPService | — | BUILD | later | Whole family absent. QA "city-game" flow is the Christmas hunt topic, not this family. |
| 40 | `/api/city-game/arrival-evidence` | CITY board game (CityGameProductionLease) | CityArrivalEvidenceService, CityGameHTTPService | — | BUILD | later | Whole family absent. QA "city-game" flow is the Christmas hunt topic, not this family. |
| 41 | `/api/city-game/arrival-evidence/` | CITY board game (CityGameProductionLease) | CityArrivalEvidenceService, CityGameHTTPService | — | BUILD | later | Whole family absent. QA "city-game" flow is the Christmas hunt topic, not this family. |
| 42 | `/api/city-game/merchant/operations` | CITY board game (CityGameProductionLease) | CityGameHTTPService, CityMerchantOperationsService | — | BUILD | later | Whole family absent. QA "city-game" flow is the Christmas hunt topic, not this family. |
| 43 | `/api/city-game/merchant/operations/availability` | CITY board game (CityGameProductionLease) | CityGameHTTPService, CityMerchantOperationsService | — | BUILD | later | Whole family absent. QA "city-game" flow is the Christmas hunt topic, not this family. |
| 44 | `/api/city-game/merchant/operations/intent` | CITY board game (CityGameProductionLease) | CityMerchantOperationsService | — | BUILD | later | Whole family absent. QA "city-game" flow is the Christmas hunt topic, not this family. |
| 45 | `/api/city-game/merchant/operations/request/` | CITY board game (CityGameProductionLease) | CityGameHTTPService, CityMerchantOperationsService | — | BUILD | later | Whole family absent. QA "city-game" flow is the Christmas hunt topic, not this family. |
| 46 | `/api/city-game/neutral-tasks` | CITY board game (CityGameProductionLease) | CityGameHTTPService, CityNeutralTaskService | — | BUILD | later | Whole family absent. QA "city-game" flow is the Christmas hunt topic, not this family. |
| 47 | `/api/city-game/neutral-tasks/` | CITY board game (CityGameProductionLease) | CityGameHTTPService, CityNeutralTaskService | — | BUILD | later | Whole family absent. QA "city-game" flow is the Christmas hunt topic, not this family. |
| 48 | `/api/city-game/onsite-tasks` | CITY board game (CityGameProductionLease) | CityGameHTTPService, CityOnsiteTaskService | — | BUILD | later | Whole family absent. QA "city-game" flow is the Christmas hunt topic, not this family. |
| 49 | `/api/city-game/onsite-tasks/` | CITY board game (CityGameProductionLease) | CityGameHTTPService, CityOnsiteTaskService | — | BUILD | later | Whole family absent. QA "city-game" flow is the Christmas hunt topic, not this family. |
| 50 | `/api/city-game/player-rules` | CITY board game (CityGameProductionLease) | CityGameHTTPService, CityPlayerRulesClient | — | BUILD | later | Whole family absent. QA "city-game" flow is the Christmas hunt topic, not this family. |
| 51 | `/api/city-game/state/deltas` | CITY board game (CityGameProductionLease) | CityOrderedMapScopedTransport | — | BUILD | later | Whole family absent. QA "city-game" flow is the Christmas hunt topic, not this family. |
| 52 | `/api/city-game/state/snapshot` | CITY board game (CityGameProductionLease) | CityCurrentSnapshotReading, CityCurrentSnapshotScopedTransport, CityOrderedMapScopedTransport | — | BUILD | later | Whole family absent. QA "city-game" flow is the Christmas hunt topic, not this family. |
| 53 | `/api/city-game/task-history` | CITY board game (CityGameProductionLease) | CityTaskHistoryService | — | BUILD | later | Whole family absent. QA "city-game" flow is the Christmas hunt topic, not this family. |
| 54 | `/api/city-game/team-participation` | CITY board game (CityGameProductionLease) | CityGameHTTPService, CityParticipationCommandRecovery, CityParticipationInvitationReading | — | BUILD | later | Whole family absent. QA "city-game" flow is the Christmas hunt topic, not this family. |
| 55 | `/api/city-game/team-participation/command` | CITY board game (CityGameProductionLease) | CityGameHTTPService, CityParticipationCommandRecovery | — | BUILD | later | Whole family absent. QA "city-game" flow is the Christmas hunt topic, not this family. |
| 56 | `/api/city-game/team-participation/invite` | CITY board game (CityGameProductionLease) | CityGameHTTPService, CityParticipationInvitationReading | — | BUILD | later | Whole family absent. QA "city-game" flow is the Christmas hunt topic, not this family. |
| 57 | `/api/city-game/team-participation/state` | CITY board game (CityGameProductionLease) | CityGameHTTPService, CityParticipationStateReading | — | BUILD | later | Whole family absent. QA "city-game" flow is the Christmas hunt topic, not this family. |
| 58 | `/api/city-game/{}/request/{}` | CITY board game (CityGameProductionLease) | CityAcquisitionService, CityActionBudgetReader, CityActionBudgetScopedTransport | — | BUILD | later | Whole family absent. QA "city-game" flow is the Christmas hunt topic, not this family. |
| 59 | `/api/city-value/visits` | City value visits | CityPlayerValueService | — | BUILD | later |  |
| 60 | `/api/city-value/visits/` | City value visits | CityPlayerValueService | — | BUILD | later |  |
| 61 | `/api/city-value/visits/feedback` | City value visits | CityPlayerValueService | — | BUILD | later |  |
| 62 | `/api/city-value/visits/services` | City value visits | CityPlayerValueService | — | BUILD | later |  |
| 63 | `/api/city/walking/target` | Roam: walking target | CityWalkingAuthorityReader | — | BUILD | later |  |
| 64 | `/api/club-compensation/quality/evidence` | Club compensation evidence | ClubGapClient, ClubGovernanceCommands | — | OWNER | later | Compensation = money. |
| 65 | `/api/club/activity/cancel` | Club activity cancel | ChannelDiscordMessaging, ClubGapClient | POST /api/registration/cancel | REMAP | v1.1 |  |
| 66 | `/api/club/activity/detail` | Club activity detail | ChannelDiscordMessaging, ClubGapClient | POST /api/activity/info | REMAP | v1.1 |  |
| 67 | `/api/club/activity/join` | Club activity join | ChannelDiscordMessaging, ClubGapClient | POST /api/registration/create | REMAP | v1.1 | Free activities only while payments are off. |
| 68 | `/api/club/admission/receipt` | Clubs: join receipt | ClubActionService, ClubOrdinaryAdmissionRoute | POST /api/club/admission/receipt | STALE | v1-blocker | Exists on master (ApiClubController). Mark is stale. |
| 69 | `/api/club/badge/original-receipt` | Club badges: grant receipt | ClubBadgeManagementModels | POST /api/club/badge/grant | REMAP | later |  |
| 70 | `/api/club/channels` | Club channels tab | ChannelDiscordMessaging, ClubDetailTabs, ClubGapClient | — | BUILD | later | Channel platform. |
| 71 | `/api/club/event-ops/series/original-result` | Club event ops: series result | ClubSeriesOriginalResult | POST /api/club/event-ops/series/detail | REMAP | v1.1 |  |
| 72 | `/api/club/events` | Club events: list / save | ChannelDiscordMessaging, ClubGapClient | POST /api/club/calendar/sessions, /api/club/event-ops/series/* | REMAP | v1.1 |  |
| 73 | `/api/club/events/Checkin` | Club events: check-in | ChannelDiscordMessaging, ClubGapClient | POST /api/club/lead/arrive | REMAP | v1.1 |  |
| 74 | `/api/club/events/proxy-enroll` | Club events: enroll on behalf | ChannelDiscordMessaging, ClubGapClient | — | BUILD | later |  |
| 75 | `/api/club/events/save` | Club events: list / save | ChannelDiscordMessaging, ClubGapClient | POST /api/club/calendar/sessions, /api/club/event-ops/series/* | REMAP | v1.1 |  |
| 76 | `/api/club/group-code` | Club group QR code | Adapt3GroupCodeIssueAdapter, ChannelDiscordMessaging, ClubGapClient | — | BUILD | later |  |
| 77 | `/api/club/group-code/save` | Club group QR code | ChannelDiscordMessaging, ClubGapClient | — | BUILD | later |  |
| 78 | `/api/club/join-requests/apply` | Clubs: apply to join | ChannelDiscordMessaging, ClubGapClient, ClubOpsJoinRequestPresentation | POST /api/club/join-requests | REMAP | v1-blocker | QA club.yaml join/apply passes through the existing route; point the mark at it. |
| 79 | `/api/club/notices` | Club notices | ChannelDiscordMessaging, ClubGapClient | POST /api/club/event-notification/send, /api/club/lead/broadcast | REMAP | v1.1 | Partial: event notices only. |
| 80 | `/api/club/notices/send` | Club notices | ChannelDiscordMessaging, ClubGapClient | POST /api/club/event-notification/send, /api/club/lead/broadcast | REMAP | v1.1 | Partial: event notices only. |
| 81 | `/api/club/open-settings/welcome-note-receipt` | Club settings: welcome note | ClubWelcomeNoteFlow | POST /api/club/open-settings/welcome-note | REMAP | v1.1 |  |
| 82 | `/api/club/post/operation/` | Club posts: operations | ClubCommentOriginalRuntime, ClubCommentOriginalService, ClubCommunityPendingJournal | POST /api/club/post/create|update|delete, /api/club/post/comment/* | REMAP | v1.1 |  |
| 83 | `/api/club/post/operation/comment/` | Club posts: operations | ClubCommentOriginalRuntime, ClubCommentOriginalService | POST /api/club/post/create|update|delete, /api/club/post/comment/* | REMAP | v1.1 |  |
| 84 | `/api/club/post/operation/receipt` | Club posts: operations | ClubCommunityPendingJournal | POST /api/club/post/create|update|delete, /api/club/post/comment/* | REMAP | v1.1 |  |
| 85 | `/api/club/roles/assign-receipt` | Club office: role assign receipt | ClubRoleAssignmentOriginal | POST /api/club/roles/assign-receipt | STALE | v1.1 | Exists on master (ApiClubRoleController). |
| 86 | `/api/club/roles/revoke-receipt` | Club office: role revoke receipt | ClubRoleRevocationOriginal | POST /api/club/roles/revoke-receipt | STALE | v1.1 | Exists on master (ApiClubRoleController). |
| 87 | `/api/club/settings/notify-level` | Club notification level | NativeChannelNotificationFinalForward, NativeChannelNotificationService | — | BUILD | v1.1 |  |
| 88 | `/api/club/settlements` | Club office: settlements | ChannelDiscordMessaging, ClubGapClient, RePoint03ClubSettlement | POST /api/club/settlement/mine|summary | OWNER | later | Money read/export; payouts off. |
| 89 | `/api/club/settlements/export` | Club office: settlements | ChannelDiscordMessaging, ClubGapClient | POST /api/club/settlement/mine|summary | OWNER | later | Money read/export; payouts off. |
| 90 | `/api/club/workbench` | Club office: workbench | ChannelDiscordMessaging, ClubGapClient | POST /api/club/home, /api/club/recruit/overview | REMAP | v1.1 |  |
| 91 | `/api/common/uploadOSS/receipt` | Upload receipt | — | POST /api/common/uploadOSS | REMAP | v1.1 |  |
| 92 | `/api/compliance/usage-records` | Settings: personal-data usage records | SettingsView, UsageConsentRead | POST /api/compliance/consents/latest (partial) | BUILD | v1.1 | PIPL disclosure list; consent history read not exposed. |
| 93 | `/api/coupon/command-receipt` | Merchant coupons: command receipt | CouponRuntimeFixture, CouponCommandReceipts, CouponManagementRuntime | POST /api/coupon/status | REMAP | later |  |
| 94 | `/api/free-explore/bundle/transfer` | Free-explore bundle: transfer to friend | BundleCommerceMount, BundleTransferTransport | — | OWNER | later | Moves a paid entitlement. |
| 95 | `/api/free-explore/bundle/voucher/appeal` | Free-explore bundle: voucher appeal | BundleAppealTransport, BundleCommerceMount | — | BUILD | later |  |
| 96 | `/api/friend/` | Friends (L06 People): requests, list, groups, remarks, channel invites | NativeFriendChannelInviteService, NativeFriendDirectoryService, NativeFriendMetadataContracts | POST /api/user/follow/action + follow-list (PR #386) | BUILD | v1.1 | Backend has a follow graph, not a mutual-friend graph. Product call: map friends onto mutual follows or build a friend table. |
| 97 | `/api/friend/accept` | Friends (L06 People): requests, list, groups, remarks, channel invites | NativeFriendService | POST /api/user/follow/action + follow-list (PR #386) | BUILD | v1.1 | Backend has a follow graph, not a mutual-friend graph. Product call: map friends onto mutual follows or build a friend table. |
| 98 | `/api/friend/cancel` | Friends (L06 People): requests, list, groups, remarks, channel invites | NativeFriendService | POST /api/user/follow/action + follow-list (PR #386) | BUILD | v1.1 | Backend has a follow graph, not a mutual-friend graph. Product call: map friends onto mutual follows or build a friend table. |
| 99 | `/api/friend/channel-invite/batch` | Friends (L06 People): requests, list, groups, remarks, channel invites | NativeFriendChannelInviteService | POST /api/user/follow/action + follow-list (PR #386) | BUILD | v1.1 | Backend has a follow graph, not a mutual-friend graph. Product call: map friends onto mutual follows or build a friend table. |
| 100 | `/api/friend/channel-invite/command` | Friends (L06 People): requests, list, groups, remarks, channel invites | NativeFriendChannelInviteService | POST /api/user/follow/action + follow-list (PR #386) | BUILD | v1.1 | Backend has a follow graph, not a mutual-friend graph. Product call: map friends onto mutual follows or build a friend table. |
| 101 | `/api/friend/channel-invite/landing` | Friends (L06 People): requests, list, groups, remarks, channel invites | NativeFriendChannelInviteService | POST /api/user/follow/action + follow-list (PR #386) | BUILD | v1.1 | Backend has a follow graph, not a mutual-friend graph. Product call: map friends onto mutual follows or build a friend table. |
| 102 | `/api/friend/channel-invite/mine` | Friends (L06 People): requests, list, groups, remarks, channel invites | NativeFriendChannelInviteService | POST /api/user/follow/action + follow-list (PR #386) | BUILD | v1.1 | Backend has a follow graph, not a mutual-friend graph. Product call: map friends onto mutual follows or build a friend table. |
| 103 | `/api/friend/channel-invite/notice` | Friends (L06 People): requests, list, groups, remarks, channel invites | NativeFriendChannelInviteService | POST /api/user/follow/action + follow-list (PR #386) | BUILD | v1.1 | Backend has a follow graph, not a mutual-friend graph. Product call: map friends onto mutual follows or build a friend table. |
| 104 | `/api/friend/channel-invite/picker` | Friends (L06 People): requests, list, groups, remarks, channel invites | NativeFriendChannelInviteService | POST /api/user/follow/action + follow-list (PR #386) | BUILD | v1.1 | Backend has a follow graph, not a mutual-friend graph. Product call: map friends onto mutual follows or build a friend table. |
| 105 | `/api/friend/channel-invite/receipt` | Friends (L06 People): requests, list, groups, remarks, channel invites | NativeFriendChannelInviteService | POST /api/user/follow/action + follow-list (PR #386) | BUILD | v1.1 | Backend has a follow graph, not a mutual-friend graph. Product call: map friends onto mutual follows or build a friend table. |
| 106 | `/api/friend/directory` | Friends (L06 People): requests, list, groups, remarks, channel invites | NativeFriendDirectoryService | POST /api/user/follow/action + follow-list (PR #386) | BUILD | v1.1 | Backend has a follow graph, not a mutual-friend graph. Product call: map friends onto mutual follows or build a friend table. |
| 107 | `/api/friend/directory/detail` | Friends (L06 People): requests, list, groups, remarks, channel invites | NativeFriendDirectoryService | POST /api/user/follow/action + follow-list (PR #386) | BUILD | v1.1 | Backend has a follow graph, not a mutual-friend graph. Product call: map friends onto mutual follows or build a friend table. |
| 108 | `/api/friend/group/delete` | Friends (L06 People): requests, list, groups, remarks, channel invites | NativeFriendMetadataContracts | POST /api/user/follow/action + follow-list (PR #386) | BUILD | v1.1 | Backend has a follow graph, not a mutual-friend graph. Product call: map friends onto mutual follows or build a friend table. |
| 109 | `/api/friend/group/list` | Friends (L06 People): requests, list, groups, remarks, channel invites | NativeFriendMetadataService | POST /api/user/follow/action + follow-list (PR #386) | BUILD | v1.1 | Backend has a follow graph, not a mutual-friend graph. Product call: map friends onto mutual follows or build a friend table. |
| 110 | `/api/friend/group/save` | Friends (L06 People): requests, list, groups, remarks, channel invites | NativeFriendMetadataContracts | POST /api/user/follow/action + follow-list (PR #386) | BUILD | v1.1 | Backend has a follow graph, not a mutual-friend graph. Product call: map friends onto mutual follows or build a friend table. |
| 111 | `/api/friend/list` | Friends (L06 People): requests, list, groups, remarks, channel invites | NativeFriendService | POST /api/user/follow/action + follow-list (PR #386) | BUILD | v1.1 | Backend has a follow graph, not a mutual-friend graph. Product call: map friends onto mutual follows or build a friend table. |
| 112 | `/api/friend/metadata` | Friends (L06 People): requests, list, groups, remarks, channel invites | NativeFriendMetadataService | POST /api/user/follow/action + follow-list (PR #386) | BUILD | v1.1 | Backend has a follow graph, not a mutual-friend graph. Product call: map friends onto mutual follows or build a friend table. |
| 113 | `/api/friend/metadata/receipt` | Friends (L06 People): requests, list, groups, remarks, channel invites | NativeFriendMetadataService | POST /api/user/follow/action + follow-list (PR #386) | BUILD | v1.1 | Backend has a follow graph, not a mutual-friend graph. Product call: map friends onto mutual follows or build a friend table. |
| 114 | `/api/friend/metadata/settle` | Friends (L06 People): requests, list, groups, remarks, channel invites | NativeFriendMetadataService | POST /api/user/follow/action + follow-list (PR #386) | BUILD | v1.1 | Backend has a follow graph, not a mutual-friend graph. Product call: map friends onto mutual follows or build a friend table. |
| 115 | `/api/friend/progress` | Friends (L06 People): requests, list, groups, remarks, channel invites | NativeFriendProgressService | POST /api/user/follow/action + follow-list (PR #386) | BUILD | v1.1 | Backend has a follow graph, not a mutual-friend graph. Product call: map friends onto mutual follows or build a friend table. |
| 116 | `/api/friend/receipt` | Friends (L06 People): requests, list, groups, remarks, channel invites | NativeFriendService | POST /api/user/follow/action + follow-list (PR #386) | BUILD | v1.1 | Backend has a follow graph, not a mutual-friend graph. Product call: map friends onto mutual follows or build a friend table. |
| 117 | `/api/friend/reject` | Friends (L06 People): requests, list, groups, remarks, channel invites | NativeFriendService | POST /api/user/follow/action + follow-list (PR #386) | BUILD | v1.1 | Backend has a follow graph, not a mutual-friend graph. Product call: map friends onto mutual follows or build a friend table. |
| 118 | `/api/friend/relationship` | Friends (L06 People): requests, list, groups, remarks, channel invites | NativeFriendRemovalService, NativeFriendService | POST /api/user/follow/action + follow-list (PR #386) | BUILD | v1.1 | Backend has a follow graph, not a mutual-friend graph. Product call: map friends onto mutual follows or build a friend table. |
| 119 | `/api/friend/remark` | Friends (L06 People): requests, list, groups, remarks, channel invites | NativeFriendMetadataContracts | POST /api/user/follow/action + follow-list (PR #386) | BUILD | v1.1 | Backend has a follow graph, not a mutual-friend graph. Product call: map friends onto mutual follows or build a friend table. |
| 120 | `/api/friend/removal/receipt` | Friends (L06 People): requests, list, groups, remarks, channel invites | NativeFriendRemovalService | POST /api/user/follow/action + follow-list (PR #386) | BUILD | v1.1 | Backend has a follow graph, not a mutual-friend graph. Product call: map friends onto mutual follows or build a friend table. |
| 121 | `/api/friend/removal/settle` | Friends (L06 People): requests, list, groups, remarks, channel invites | NativeFriendRemovalService | POST /api/user/follow/action + follow-list (PR #386) | BUILD | v1.1 | Backend has a follow graph, not a mutual-friend graph. Product call: map friends onto mutual follows or build a friend table. |
| 122 | `/api/friend/remove` | Friends (L06 People): requests, list, groups, remarks, channel invites | NativeFriendRemovalService | POST /api/user/follow/action + follow-list (PR #386) | BUILD | v1.1 | Backend has a follow graph, not a mutual-friend graph. Product call: map friends onto mutual follows or build a friend table. |
| 123 | `/api/friend/request` | Friends (L06 People): requests, list, groups, remarks, channel invites | NativeFriendService | POST /api/user/follow/action + follow-list (PR #386) | BUILD | v1.1 | Backend has a follow graph, not a mutual-friend graph. Product call: map friends onto mutual follows or build a friend table. |
| 124 | `/api/friend/requests` | Friends (L06 People): requests, list, groups, remarks, channel invites | NativeFriendService | POST /api/user/follow/action + follow-list (PR #386) | BUILD | v1.1 | Backend has a follow graph, not a mutual-friend graph. Product call: map friends onto mutual follows or build a friend table. |
| 125 | `/api/friend/team-invite/landing` | Teams: invite friends | NativeFriendTeamInviteService | GET /api/play/seat-invitations/mine, POST /api/team/invite-qrcode | REMAP | v1.1 | Partial: seat invitations + team QR cover the MP flow. |
| 126 | `/api/friend/team-invite/mine` | Teams: invite friends | NativeFriendTeamInviteService | GET /api/play/seat-invitations/mine, POST /api/team/invite-qrcode | REMAP | v1.1 | Partial: seat invitations + team QR cover the MP flow. |
| 127 | `/api/friend/team-invite/picker` | Teams: invite friends | NativeFriendTeamInviteService | GET /api/play/seat-invitations/mine, POST /api/team/invite-qrcode | REMAP | v1.1 | Partial: seat invitations + team QR cover the MP flow. |
| 128 | `/api/growth/leaderboard/anonymous` | Growth: leaderboard | GrowthCenterService, RePoint04GrowthLeaderboard | GET/POST /api/growth/leaderboard | REMAP | v1.1 | RePoint04 already targets it. |
| 129 | `/api/guilds/{}/{}/channels` | Channel platform: guild channels | ChannelDiscordMessaging, NativeChannelManagementFinalForward, NativeChannelManagementIntent | — | BUILD | later |  |
| 130 | `/api/guilds/{}/{}/channels/manage` | Channel platform: guild channels | NativeChannelManagementService | — | BUILD | later |  |
| 131 | `/api/im/appeals` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | BeGapImDesk, NativeChannelAppealFlow, NativeChannelAppealRuntime | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 132 | `/api/im/appeals/` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | BeGapImDesk, NativeChannelAppealFlow, NativeChannelAppealRuntime | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 133 | `/api/im/appeals/{}/evidence` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | BeGapImDesk, NativeChannelAppealFlow | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 134 | `/api/im/appeals/{}/withdraw` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | BeGapImDesk, NativeChannelAppealFlow | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 135 | `/api/im/audit-log` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | BeGapImDesk, NativeChannelAuditFlow | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 136 | `/api/im/chain/` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | BeGapImDesk, NativeChannelChain | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 137 | `/api/im/chain/close` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | — | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 138 | `/api/im/chain/create` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | — | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 139 | `/api/im/chain/info` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | BeGapImDesk, NativeChannelChain | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 140 | `/api/im/chain/join` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | — | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 141 | `/api/im/chain/withdraw` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | — | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 142 | `/api/im/channel/` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | BeGapImDesk, NativeChannelCheckin | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 143 | `/api/im/channel/checkin` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | BeGapImDesk | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 144 | `/api/im/channel/checkin-rank` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | — | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 145 | `/api/im/channel/checkin-request` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | — | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 146 | `/api/im/channel/checkin-status` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | BeGapImDesk | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 147 | `/api/im/device/attempts` | Push: delivery attempt log | NativePushAttemptRead | — | BUILD | v1.1 | Needs the push sender first (this lane only adds token registration). |
| 148 | `/api/im/file/message/` | Messages: file attachments | BeGapImDesk, IMFileService | — | BUILD | later | Needs upload scan + moderation. |
| 149 | `/api/im/file/message/{}/authorization` | Messages: file attachments | BeGapImDesk, IMFileService | — | BUILD | later | Needs upload scan + moderation. |
| 150 | `/api/im/file/message/{}/preview` | Messages: file attachments | BeGapImDesk, IMFileService | — | BUILD | later | Needs upload scan + moderation. |
| 151 | `/api/im/file/receipt` | Messages: file attachments | IMFileService | — | BUILD | later | Needs upload scan + moderation. |
| 152 | `/api/im/file/scan` | Messages: file attachments | IMFileService | — | BUILD | later | Needs upload scan + moderation. |
| 153 | `/api/im/file/upload` | Messages: file attachments | IMFileService | — | BUILD | later | Needs upload scan + moderation. |
| 154 | `/api/im/ingame/resolve` | In-game channels | InGameChannels | — | BUILD | later |  |
| 155 | `/api/im/ingame/summary` | In-game channels | InGameChannels | — | BUILD | later |  |
| 156 | `/api/im/interaction/request` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | NativeChannelChain | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 157 | `/api/im/members/{}/roles` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | NativeChannelRoleFlow | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 158 | `/api/im/message` | Messages: message list | BeGapImDesk, IntegratedNativeAcceptanceFixture, NativeChannelAttachmentPreviewAssembly | POST /api/im/messages | REMAP | v1.1 | Prefix family; the DM list/send exist as /api/im/messages and /api/im/send. |
| 159 | `/api/im/message/` | Channel messages: edit / recall / revisions / attachments | BeGapImDesk, NativeChannelAttachmentPreviewAssembly, NativeChannelAttachmentDescriptorTransport | — | BUILD | later | Channel-platform message features. |
| 160 | `/api/im/message/context` | Channel messages: context | NativeChannelMessageFinalForward, NativeChannelMessageService | POST /api/im/messages (cursorId) | REMAP | later |  |
| 161 | `/api/im/message/edit` | Channel messages: edit / recall / revisions / attachments | NativeChannelMessageFinalForward, NativeChannelMessageService | — | BUILD | later | Channel-platform message features. |
| 162 | `/api/im/message/mutations` | Channel messages: edit / recall / revisions / attachments | NativeChannelMessageFinalForward, NativeChannelMessageService | — | BUILD | later | Channel-platform message features. |
| 163 | `/api/im/message/recall` | Channel messages: edit / recall / revisions / attachments | NativeChannelMessageFinalForward, NativeChannelMessageService | — | BUILD | later | Channel-platform message features. |
| 164 | `/api/im/message/request` | Channel messages: edit / recall / revisions / attachments | NativeChannelMessageFinalForward, NativeChannelMessageService | — | BUILD | later | Channel-platform message features. |
| 165 | `/api/im/message/{}/attachment` | Channel messages: edit / recall / revisions / attachments | BeGapImDesk, NativeChannelAttachmentPreviewAssembly, NativeChannelAttachmentDescriptorTransport | — | BUILD | later | Channel-platform message features. |
| 166 | `/api/im/message/{}/revisions` | Channel messages: edit / recall / revisions / attachments | NativeChannelMessageFinalForward, NativeChannelMessageService | — | BUILD | later | Channel-platform message features. |
| 167 | `/api/im/moderation/` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | BeGapImDesk, NativeChannelAppealFlow, NativeChannelAppealRuntime | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 168 | `/api/im/moderation/actions` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | BeGapImDesk, NativeChannelModerationFlow | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 169 | `/api/im/moderation/ban` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | — | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 170 | `/api/im/moderation/kick` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | — | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 171 | `/api/im/moderation/me` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | NativeChannelAppealFlow, NativeChannelAppealRuntime | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 172 | `/api/im/moderation/timeout` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | — | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 173 | `/api/im/moderation/{}/revoke` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | NativeChannelModerationFlow | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 174 | `/api/im/mute-receipt` | Messages: mute receipt | IMExpandedService | POST /api/im/mute | REMAP | v1.1 | No receipt table; response of /api/im/mute is the result. |
| 175 | `/api/im/mute-state` | Messages: mute state | IMExpandedService | POST /api/im/conversations (muted flag) | REMAP | v1.1 |  |
| 176 | `/api/im/notification-requests/` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | BeGapImDesk, ChannelGovernanceProjection, NativeChannelNotificationContracts | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 177 | `/api/im/notify-log` | Notifications: log | NativeChannelNotificationFinalForward, NativeChannelNotificationService | GET /api/v1/community/notifications (community only) | REMAP | v1.1 | Partial. |
| 178 | `/api/im/notify-pref` | Notifications: preferences | NativeChannelNotificationFinalForward, NativeChannelNotificationService | GET/PATCH /api/v1/community/notification-preferences (community only) | REMAP | v1.1 | Partial: community prefs only. |
| 179 | `/api/im/pin` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | NativeChannelMessageFinalForward, NativeChannelMessageService | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 180 | `/api/im/pins` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | NativeChannelMessageFinalForward, NativeChannelMessageService | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 181 | `/api/im/pins/sort` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | NativeChannelMessageFinalForward, NativeChannelMessageService | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 182 | `/api/im/poll/create-receipt` | Group poll: create receipt | GroupPollCoordinator, GroupPollService | POST /api/im/poll/create | REMAP | later |  |
| 183 | `/api/im/read-receipt` | Messages: read receipt | IMExpandedService | POST /api/im/read | REMAP | v1.1 |  |
| 184 | `/api/im/read-state` | Messages: read state | IMExpandedService | POST /api/im/conversations (unread per conversation) | REMAP | v1.1 |  |
| 185 | `/api/im/roles` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | BeGapImDesk, NativeChannelManagementFinalForward, NativeChannelManagementService | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 186 | `/api/im/roles/` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | NativeChannelRoleFlow | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 187 | `/api/im/roles/{}/members` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | NativeChannelRoleFlow | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 188 | `/api/im/route-share-source` | Messages: share a route | IMExpandedService | — | BUILD | later |  |
| 189 | `/api/im/search` | Messages: search | ImmutableReceiptProducer, NativeChannelMessageFinalForward, NativeChannelMessageService | — | BUILD | later |  |
| 190 | `/api/im/unpin` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | NativeChannelMessageFinalForward, NativeChannelMessageService | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 191 | `/api/im/unread-summary` | Messages: unread badge | NativeChannelNotificationFinalForward, NativeChannelNotificationService | POST /api/im/unread-total | REMAP | v1.1 |  |
| 192 | `/api/im/video/message/` | Messages: video attachments | BeGapImDesk, IMVideoService | — | BUILD | later |  |
| 193 | `/api/im/video/message/{}/authorization` | Messages: video attachments | BeGapImDesk, IMVideoService | — | BUILD | later |  |
| 194 | `/api/im/video/message/{}/preview` | Messages: video attachments | BeGapImDesk, IMVideoService | — | BUILD | later |  |
| 195 | `/api/im/video/policy` | Messages: video attachments | IMVideoService | — | BUILD | later |  |
| 196 | `/api/im/video/receipt` | Messages: video attachments | IMVideoService | — | BUILD | later |  |
| 197 | `/api/im/video/upload` | Messages: video attachments | IMVideoService | — | BUILD | later |  |
| 198 | `/api/im/voice/message/` | Messages: voice messages | BeGapImDesk, IMVoiceService | — | BUILD | later |  |
| 199 | `/api/im/voice/message/{}` | Messages: voice messages | BeGapImDesk, IMVoiceService | — | BUILD | later |  |
| 200 | `/api/im/voice/message/{}/authorization` | Messages: voice messages | BeGapImDesk, IMVoiceService | — | BUILD | later |  |
| 201 | `/api/im/voice/receipt` | Messages: voice messages | IMVoiceService | — | BUILD | later |  |
| 202 | `/api/im/voice/upload` | Messages: voice messages | IMVoiceService | — | BUILD | later |  |
| 203 | `/api/im/webhook` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | BeGapImDesk, NativeWebhookRuntimeConfiguration, NativeWebhookFinalForwardTransport | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 204 | `/api/im/webhook/` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | BeGapImDesk, NativeWebhookRuntimeConfiguration, NativeWebhookFinalForwardTransport | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 205 | `/api/im/webhook/context` | Channel platform (L07Discord): pins / roles / moderation / appeals / webhooks / chain / check-in | BeGapImDesk, NativeWebhookRuntimeConfiguration, NativeWebhookFinalForwardTransport | — | BUILD | later | Discord-style channel platform; no backend family. Not in 1.0.0. |
| 206 | `/api/invite/revoke` | Channel platform: invite revoke | ChannelAdmissionGovernanceClient | — | BUILD | later |  |
| 207 | `/api/join-request/approve` | Channel platform: join requests | ChannelAdmissionGovernanceClient | — | BUILD | later |  |
| 208 | `/api/join-request/cancel` | Channel platform: join requests | ChannelAdmissionGovernanceClient | — | BUILD | later |  |
| 209 | `/api/join-request/reject` | Channel platform: join requests | ChannelAdmissionGovernanceClient | — | BUILD | later |  |
| 210 | `/api/join-request/submit` | Channel platform: join requests | ChannelAdmissionGovernanceClient | — | BUILD | later |  |
| 211 | `/api/location-share/personal` | Live location share | PersonalLocationShareHTTPService | — | BUILD | later | Needs its own consent + delete (guardrail). |
| 212 | `/api/map/public-layers` | Map: public layers | MapPublicLayerSectionView, MapPublicLayerAdapter, MapPublicLayerService | — | BUILD | v1.1 |  |
| 213 | `/api/marketing/product` | Passes (L12 live provider): pass detail | CheinDataL12PassesLive, MPParityPassSession, PassMarketViews | GET /api/marketing/product/{productId} | REMAP | v1.1 | Prefix literal, not a real call. The detail read already exists. Drop the bare row from the iOS mark table. |
| 214 | `/api/merchant/authoring/draft-selection/list` | Merchant: game authoring studio | ProjectMerchantDraftSelection | — | BUILD | later | Merchant side not in 1.0.0 player QA. |
| 215 | `/api/merchant/authoring/draft-selection/resolve` | Merchant: game authoring studio | ProjectMerchantDraftSelection | — | BUILD | later | Merchant side not in 1.0.0 player QA. |
| 216 | `/api/merchant/authoring/drafts` | Merchant: game authoring studio | MerchantAuthoringService | — | BUILD | later | Merchant side not in 1.0.0 player QA. |
| 217 | `/api/merchant/authoring/drafts/{}` | Merchant: game authoring studio | MerchantAuthoringService | — | BUILD | later | Merchant side not in 1.0.0 player QA. |
| 218 | `/api/merchant/authoring/environment` | Merchant: game authoring studio | MerchantAuthoringService | — | BUILD | later | Merchant side not in 1.0.0 player QA. |
| 219 | `/api/merchant/authoring/jobs` | Merchant: game authoring studio | MerchantAuthoringService | — | BUILD | later | Merchant side not in 1.0.0 player QA. |
| 220 | `/api/merchant/authoring/jobs/cancel` | Merchant: game authoring studio | MerchantAuthoringService | — | BUILD | later | Merchant side not in 1.0.0 player QA. |
| 221 | `/api/merchant/authoring/main-line` | Merchant: game authoring studio | MerchantAuthoringService | — | BUILD | later | Merchant side not in 1.0.0 player QA. |
| 222 | `/api/merchant/authoring/player` | Merchant: game authoring studio | MerchantGamePlayer, MerchantGamePlayerReadGrant | — | BUILD | later | Merchant side not in 1.0.0 player QA. |
| 223 | `/api/merchant/authoring/player/` | Merchant: game authoring studio | MerchantGamePlayer, MerchantGamePlayerReadGrant | — | BUILD | later | Merchant side not in 1.0.0 player QA. |
| 224 | `/api/merchant/authoring/player/{}/game` | Merchant: game authoring studio | MerchantGamePlayer, MerchantGamePlayerReadGrant | — | BUILD | later | Merchant side not in 1.0.0 player QA. |
| 225 | `/api/merchant/authoring/player/{}/requests/{}` | Merchant: game authoring studio | MerchantGamePlayer, MerchantGamePlayerReadGrant | — | BUILD | later | Merchant side not in 1.0.0 player QA. |
| 226 | `/api/merchant/authoring/public` | Merchant: game authoring studio | MerchantAuthoringService | — | BUILD | later | Merchant side not in 1.0.0 player QA. |
| 227 | `/api/merchant/authoring/releases` | Merchant: game authoring studio | MerchantAuthoringService | — | BUILD | later | Merchant side not in 1.0.0 player QA. |
| 228 | `/api/merchant/authoring/releases/{}/withdraw` | Merchant: game authoring studio | MerchantAuthoringService | — | BUILD | later | Merchant side not in 1.0.0 player QA. |
| 229 | `/api/merchant/city-value/event/{}/benefit` | Merchant: city value reports | CityMerchantValueService | — | BUILD | later |  |
| 230 | `/api/merchant/city-value/events` | Merchant: city value reports | CityMerchantValueService | — | BUILD | later |  |
| 231 | `/api/merchant/city-value/report` | Merchant: city value reports | CityMerchantValueService | — | BUILD | later |  |
| 232 | `/api/merchant/city-value/result/{}` | Merchant: city value reports | CityMerchantValueService | — | BUILD | later |  |
| 233 | `/api/merchant/insight` | Merchant: insight | MerchantDecorAndShopApplyWizardSectionView, Adapt2MerchantTopicRoutes, MerchantAndPublishAuthoringAudit | POST /api/ai/merchant/insight | REMAP | later |  |
| 234 | `/api/merchant/npc/avatar/generate` | Merchant: NPC avatar / voice / knowledge | MerchantBusinessMutation, MerchantNPCAuthenticatedTransport, MerchantNPCHTTP | POST /api/merchant/npc/voice/reset (closest to revoke) | BUILD | later | Voice clone + AI: compliance review first. |
| 235 | `/api/merchant/npc/avatar/status` | Merchant: NPC avatar / voice / knowledge | MerchantOperationsService | POST /api/merchant/npc/voice/reset (closest to revoke) | BUILD | later | Voice clone + AI: compliance review first. |
| 236 | `/api/merchant/npc/knowledge-review` | Merchant: NPC avatar / voice / knowledge | MerchantNPCKnowledgeReviewWriter | POST /api/merchant/npc/voice/reset (closest to revoke) | BUILD | later | Voice clone + AI: compliance review first. |
| 237 | `/api/merchant/npc/knowledge-review/request` | Merchant: NPC avatar / voice / knowledge | MerchantNPCKnowledgeReviewWriter | POST /api/merchant/npc/voice/reset (closest to revoke) | BUILD | later | Voice clone + AI: compliance review first. |
| 238 | `/api/merchant/npc/voice/revoke` | Merchant: NPC avatar / voice / knowledge | Adapt2MerchantTopicRoutes, MerchantBusinessMutation, MerchantNPCAuthenticatedTransport | POST /api/merchant/npc/voice/reset (closest to revoke) | BUILD | later | Voice clone + AI: compliance review first. |
| 239 | `/api/merchant/npc/voice/script` | Merchant: NPC avatar / voice / knowledge | MerchantNPCAuthenticatedTransport, MerchantNPCHTTP | POST /api/merchant/npc/voice/reset (closest to revoke) | BUILD | later | Voice clone + AI: compliance review first. |
| 240 | `/api/merchant/offer-withdrawal/request/current` | Merchant: withdraw chapter offer | — | — | BUILD | later | Not a money withdrawal; offer retraction. |
| 241 | `/api/merchant/offer-withdrawal/request/result` | Merchant: withdraw chapter offer | — | — | BUILD | later | Not a money withdrawal; offer retraction. |
| 242 | `/api/merchant/offer-withdrawal/request/withdraw` | Merchant: withdraw chapter offer | RePoint07OfferWithdrawal | — | BUILD | later | Not a money withdrawal; offer retraction. |
| 243 | `/api/merchant/poi/detail` | Merchant: POI detail | MerchantDecorAndShopApplyWizardSectionView, Adapt2MerchantTopicRoutes, MerchantAndPublishAuthoringAudit | POST /api/merchant/info | REMAP | later |  |
| 244 | `/api/merchant/shop/apply` | Become a merchant (Settings 成为商家) | MerchantDecorAndShopApplyWizardSectionView, Adapt2MerchantTopicRoutes, MerchantAndPublishAuthoringAudit | — | BUILD | v1.1 | Settings shows the entry; MP applies through an existing merchant apply flow — verify the MP path before building. |
| 245 | `/api/mod-commerce/` | Workshop mods: commerce / install / settlement / upgrade | WorkshopCommerceService | — | OWNER | later | Paid mods; payments/settlement. Owner. |
| 246 | `/api/mod-installation/` | Workshop mods: commerce / install / settlement / upgrade | ModInstallationService | — | OWNER | later | Paid mods; payments/settlement. Owner. |
| 247 | `/api/mod-owned-report/licenses/` | Workshop mods: commerce / install / settlement / upgrade | ModOwnedContentReport | — | OWNER | later | Paid mods; payments/settlement. Owner. |
| 248 | `/api/mod-settlement/mine` | Workshop mods: commerce / install / settlement / upgrade | ModSettlementService | — | OWNER | later | Paid mods; payments/settlement. Owner. |
| 249 | `/api/mod-settlement/mine/income` | Workshop mods: commerce / install / settlement / upgrade | ModSettlementService | — | OWNER | later | Paid mods; payments/settlement. Owner. |
| 250 | `/api/mod-upgrade/` | Workshop mods: commerce / install / settlement / upgrade | ModUpgradeService | — | OWNER | later | Paid mods; payments/settlement. Owner. |
| 251 | `/api/native/blacklist/current` | Settings / profile: block list (App Review UGC block) | NativeBlacklistService | POST /api/im/block, POST /api/im/unblock (writes) | PR | v1-blocker | Covered by open draft PR #385 (feature/native-im-blacklist-1215): list/current/receipt/unblock/settle. Block itself stays on /api/im/block. |
| 252 | `/api/native/blacklist/list` | Settings / profile: block list (App Review UGC block) | NativeBlacklistService, UGCContentSafetyService | POST /api/im/block, POST /api/im/unblock (writes) | PR | v1-blocker | Covered by open draft PR #385 (feature/native-im-blacklist-1215): list/current/receipt/unblock/settle. Block itself stays on /api/im/block. |
| 253 | `/api/native/blacklist/receipt` | Settings / profile: block list (App Review UGC block) | NativeBlacklistService | POST /api/im/block, POST /api/im/unblock (writes) | PR | v1-blocker | Covered by open draft PR #385 (feature/native-im-blacklist-1215): list/current/receipt/unblock/settle. Block itself stays on /api/im/block. |
| 254 | `/api/native/blacklist/settle` | Settings / profile: block list (App Review UGC block) | NativeBlacklistService | POST /api/im/block, POST /api/im/unblock (writes) | PR | v1-blocker | Covered by open draft PR #385 (feature/native-im-blacklist-1215): list/current/receipt/unblock/settle. Block itself stays on /api/im/block. |
| 255 | `/api/native/blacklist/unblock` | Settings / profile: block list (App Review UGC block) | NativeBlacklistService | POST /api/im/block, POST /api/im/unblock (writes) | PR | v1-blocker | Covered by open draft PR #385 (feature/native-im-blacklist-1215): list/current/receipt/unblock/settle. Block itself stays on /api/im/block. |
| 256 | `/api/native/channels/read-through` | Channels: read-through | NativeChannelService | — | BUILD | later | Part of the channel platform (L07Discord). |
| 257 | `/api/native/device/enroll` | App Attest device enrollment | NativeEnrollmentService | — | OWNER | later | NativeEnrollmentService is never constructed in the app. Device-trust/anti-fraud: needs owner approval and a CBOR/attestation verifier (new code or dependency). |
| 258 | `/api/native/device/enrollment-challenge` | App Attest device enrollment | NativeEnrollmentService | — | OWNER | later | NativeEnrollmentService is never constructed in the app. Device-trust/anti-fraud: needs owner approval and a CBOR/attestation verifier (new code or dependency). |
| 259 | `/api/native/device/revoke` | App Attest device enrollment | NativeEnrollmentService | — | OWNER | later | NativeEnrollmentService is never constructed in the app. Device-trust/anti-fraud: needs owner approval and a CBOR/attestation verifier (new code or dependency). |
| 260 | `/api/native/device/status` | App Attest device enrollment | NativeEnrollmentService | — | OWNER | later | NativeEnrollmentService is never constructed in the app. Device-trust/anti-fraud: needs owner approval and a CBOR/attestation verifier (new code or dependency). |
| 261 | `/api/native/home` | Home: private home composition | PrivateHomeComposition, HomeReturnRestore, NativeHomeReturnRestore | POST /api/project/home | REMAP | v1.1 | CheinUI home uses existing topic/activity reads; this native-only aggregate is not needed for v1. |
| 262 | `/api/native/home/return` | Home: return-restore | NativeHomeReturnService | POST /api/project/home | REMAP | v1.1 | Private-home restore. /api/project/home covers the home read; return-restore state is client-side. |
| 263 | `/api/npc/chat/delete` | NPC chat history delete | RegionalEndpointAllowlistSectionView, NPCChatAndSceneAISafetyAudit, RegionalEndpointAllowlistAudit | — | BUILD | later | Chat is fixed off in V1. |
| 264 | `/api/official/v2/events` | Club office: official event organizer list | OfficialOrganizer | GET /api/official/my-published, POST /api/official/v2/drafts | REMAP | v1.1 |  |
| 265 | `/api/onboarding/get` | Channel platform: onboarding questions | NativeChannelOnboarding | — | BUILD | later |  |
| 266 | `/api/onboarding/submit` | Channel platform: onboarding questions | NativeChannelOnboarding | — | BUILD | later |  |
| 267 | `/api/pay/create` | Payment create | RegionalEndpointAllowlistSectionView, Adapt5HighRiskWriteSupplement, RegionalEndpointAllowlistAudit | POST /api/platform-pass/orders/{orderNo}/pay etc. | OWNER | drop | Payments off in 1.0.0. Owner only. |
| 268 | `/api/play/advanced/time-window` | Play: advanced time window | NativePlatformService | GET /api/play/advanced/state | REMAP | v1.1 |  |
| 269 | `/api/play/city-orientation/` | Play: city orientation tasks | CityOrientationTaskOriginalSource, CityOrientationTaskOriginalTransport | POST /api/play/orient/session/task/{taskId}/result, GET /api/play/orient/session/current | REMAP | v1.1 |  |
| 270 | `/api/play/city-orientation/answer` | Play: city orientation tasks | CityOrientationTaskOriginalTransport | POST /api/play/orient/session/task/{taskId}/result, GET /api/play/orient/session/current | REMAP | v1.1 |  |
| 271 | `/api/play/city-orientation/receipt` | Play: city orientation tasks | CityOrientationTaskOriginalTransport | POST /api/play/orient/session/task/{taskId}/result, GET /api/play/orient/session/current | REMAP | v1.1 |  |
| 272 | `/api/play/egg/collect` | Journey: easter egg collect | JourneyContentService | — | BUILD | later | Flag eggs was removed (X09). |
| 273 | `/api/play/route-action` | Play route map action | PlayRouteMapView | GET /api/play/route-state | REMAP | v1.1 |  |
| 274 | `/api/privacy/progress` | Channel platform: progress privacy | NativeChannelProgressFinalForward, NativeChannelProgressService, NativeProgressPrivacyContracts | — | BUILD | later |  |
| 275 | `/api/progress/meter` | Channel platform: progress meter | NativeChannelProgressFinalForward, NativeChannelProgressService | — | BUILD | later |  |
| 276 | `/api/progress/requests` | Channel platform: progress meter | NativeChannelProgressFinalForward, NativeChannelProgressService, NativeProgressPrivacyContracts | — | BUILD | later |  |
| 277 | `/api/progress/requests/` | Channel platform: progress meter | NativeChannelProgressFinalForward, NativeChannelProgressService | — | BUILD | later |  |
| 278 | `/api/progress/requests/{}` | Channel platform: progress meter | NativeChannelProgressFinalForward, NativeChannelProgressService | — | BUILD | later |  |
| 279 | `/api/project/state-requests/context` | Publish tab: project state | ProjectStateRequestContract, PublishingTabRoutes | POST /api/project/my | REMAP | later |  |
| 280 | `/api/project/state-requests/read` | Publish tab: project state | ProjectStateRequestContract, PublishingTabRoutes | POST /api/project/my | REMAP | later |  |
| 281 | `/api/project/state-requests/submit` | Publish tab: project state | ProjectStateRequestContract, PublishingTabRoutes | POST /api/project/my | REMAP | later |  |
| 282 | `/api/registration/original-event` | Orders: event behind an order | OwnedOrderRead, ProfileOrderEventHost, ProfileService | POST /api/registration/info | REMAP | v1.1 |  |
| 283 | `/api/reward-pledge` | Creator reward pledges | RewardPledge | — | OWNER | later | Rewards with fulfilment; money-adjacent. Owner approval. |
| 284 | `/api/reward-pledge/` | Creator reward pledges | RewardPledge | — | OWNER | later | Rewards with fulfilment; money-adjacent. Owner approval. |
| 285 | `/api/reward-pledge/awards` | Creator reward pledges | RewardPledge | — | OWNER | later | Rewards with fulfilment; money-adjacent. Owner approval. |
| 286 | `/api/reward-pledge/awards/` | Creator reward pledges | RewardPledge | — | OWNER | later | Rewards with fulfilment; money-adjacent. Owner approval. |
| 287 | `/api/reward-pledge/drafts` | Creator reward pledges | RewardPledge | — | OWNER | later | Rewards with fulfilment; money-adjacent. Owner approval. |
| 288 | `/api/reward-pledge/fulfilment/awards` | Creator reward pledges | RewardPledge | — | OWNER | later | Rewards with fulfilment; money-adjacent. Owner approval. |
| 289 | `/api/reward-pledge/fulfilment/expire` | Creator reward pledges | RewardPledge | — | OWNER | later | Rewards with fulfilment; money-adjacent. Owner approval. |
| 290 | `/api/reward-pledge/fulfilment/preview` | Creator reward pledges | RewardPledge | — | OWNER | later | Rewards with fulfilment; money-adjacent. Owner approval. |
| 291 | `/api/reward-pledge/fulfilment/redeem` | Creator reward pledges | RewardPledge | — | OWNER | later | Rewards with fulfilment; money-adjacent. Owner approval. |
| 292 | `/api/reward-pledge/fulfilment/resolve` | Creator reward pledges | RewardPledge | — | OWNER | later | Rewards with fulfilment; money-adjacent. Owner approval. |
| 293 | `/api/reward-pledge/ops` | Creator reward pledges | RewardPledge | — | OWNER | later | Rewards with fulfilment; money-adjacent. Owner approval. |
| 294 | `/api/reward-pledge/ops/` | Creator reward pledges | RewardPledge | — | OWNER | later | Rewards with fulfilment; money-adjacent. Owner approval. |
| 295 | `/api/reward-pledge/pledges` | Creator reward pledges | RewardPledge | — | OWNER | later | Rewards with fulfilment; money-adjacent. Owner approval. |
| 296 | `/api/reward-pledge/review` | Creator reward pledges | RewardPledge | — | OWNER | later | Rewards with fulfilment; money-adjacent. Owner approval. |
| 297 | `/api/reward-pledge/review/` | Creator reward pledges | RewardPledge | — | OWNER | later | Rewards with fulfilment; money-adjacent. Owner approval. |
| 298 | `/api/reward-pledge/versions/{}/hold` | Creator reward pledges | RewardPledge | — | OWNER | later | Rewards with fulfilment; money-adjacent. Owner approval. |
| 299 | `/api/reward-pledge/versions/{}/withdraw` | Creator reward pledges | RewardPledge | — | OWNER | later | Rewards with fulfilment; money-adjacent. Owner approval. |
| 300 | `/api/rewards/noncash` | Non-cash reward claims | NonCashRewardService, RewardPledge | — | OWNER | later | Reward grants; needs idempotency design + owner approval. |
| 301 | `/api/rewards/noncash/cases` | Non-cash reward claims | RewardPledge | — | OWNER | later | Reward grants; needs idempotency design + owner approval. |
| 302 | `/api/rewards/noncash/claims` | Non-cash reward claims | RewardPledge | — | OWNER | later | Reward grants; needs idempotency design + owner approval. |
| 303 | `/api/rewards/noncash/claims/recover` | Non-cash reward claims | RewardPledge | — | OWNER | later | Reward grants; needs idempotency design + owner approval. |
| 304 | `/api/rewards/noncash/subjects/{}` | Non-cash reward claims | RewardPledge | — | OWNER | later | Reward grants; needs idempotency design + owner approval. |
| 305 | `/api/rewards/noncash/versions/{}` | Non-cash reward claims | RewardPledge | — | OWNER | later | Reward grants; needs idempotency design + owner approval. |
| 306 | `/api/rewards/noncash/{}` | Non-cash reward claims | NonCashRewardService, RewardPledge | — | OWNER | later | Reward grants; needs idempotency design + owner approval. |
| 307 | `/api/space/join-pause` | Channel platform: leave / pause | ChannelAdmissionGovernanceClient | — | BUILD | later |  |
| 308 | `/api/space/leave` | Channel platform: leave / pause | ChannelAdmissionGovernanceClient | — | BUILD | later |  |
| 309 | `/api/support/tickets` | Settings: my support tickets | SupportTicketReadContracts | POST /api/support/ticket (submit only) | BUILD | v1.1 | Read-back of own tickets missing. |
| 310 | `/api/team/original-request` | Teams: original request read | NativeFriendTeamInviteService | POST /api/team/command/query | REMAP | v1.1 |  |
| 311 | `/api/template/author-requests/read` | Creator: template author requests | TemplateAuthoringRequestReceipt | POST /api/template/author-info|author-myinfo | REMAP | later |  |
| 312 | `/api/template/author-requests/submit` | Creator: template author requests | MPFirstPublishApprovals, TemplateAuthoringRequestReceipt | POST /api/template/author-info|author-myinfo | REMAP | later |  |
| 313 | `/api/topic/attribute-author` | Creator: attribute authoring | NativeAttributeAuthorExtendedContract, NativeAttributeAuthorHostTransport, NativeAttributeAuthorRuntimeConfiguration | — | BUILD | later |  |
| 314 | `/api/topic/attribute-author/references` | Creator: attribute authoring | NativeAttributeAuthorExtendedContract, NativeAttributeAuthorHostTransport, NativeAttributeAuthorRuntimeConfiguration | — | BUILD | later |  |
| 315 | `/api/topic/attribute-author/request` | Creator: attribute authoring | NativeAttributeAuthorExtendedContract, NativeAttributeAuthorHostTransport, NativeAttributeAuthorRuntimeConfiguration | — | BUILD | later |  |
| 316 | `/api/topic/attribute-author/validate` | Creator: attribute authoring | NativeAttributeAuthorExtendedContract, NativeAttributeAuthorHostTransport, NativeAttributeAuthorRuntimeConfiguration | — | BUILD | later |  |
| 317 | `/api/topic/cover` | Creator: topic cover upload/selection | MPFirstPublishApprovals, OwnedTopicCoverCompositionRoute, ApprovedTopicReviewSynthetic | POST /api/common/uploadOSS + /api/topic/update (cover field) | REMAP | later |  |
| 318 | `/api/topic/cover/selection` | Creator: topic cover upload/selection | OwnedTopicCoverClient | POST /api/common/uploadOSS + /api/topic/update (cover field) | REMAP | later |  |
| 319 | `/api/topic/cover/selection/current` | Creator: topic cover upload/selection | OwnedTopicCoverClient | POST /api/common/uploadOSS + /api/topic/update (cover field) | REMAP | later |  |
| 320 | `/api/topic/cover/selection/status` | Creator: topic cover upload/selection | OwnedTopicCoverClient | POST /api/common/uploadOSS + /api/topic/update (cover field) | REMAP | later |  |
| 321 | `/api/topic/cover/upload` | Creator: topic cover upload/selection | OwnedTopicCoverClient | POST /api/common/uploadOSS + /api/topic/update (cover field) | REMAP | later |  |
| 322 | `/api/topic/cover/{}/content` | Creator: topic cover upload/selection | ApprovedTopicReviewSynthetic, ApprovedTopicSelectedCover, OwnedTopicCoverContracts | POST /api/common/uploadOSS + /api/topic/update (cover field) | REMAP | later |  |
| 323 | `/api/topic/edit-requests/read` | Creator: topic edit requests | ProjectEditRequestContract, TestHostOnlyRouteAdmission | POST /api/topic/edit-detail, /api/topic/update | REMAP | later |  |
| 324 | `/api/topic/edit-requests/resume-post-processing` | Creator: topic edit requests | ProjectEditRequestContract, TestHostOnlyRouteAdmission | POST /api/topic/edit-detail, /api/topic/update | REMAP | later |  |
| 325 | `/api/topic/edit-requests/submit` | Creator: topic edit requests | ProjectEditRequestContract, TestHostOnlyRouteAdmission | POST /api/topic/edit-detail, /api/topic/update | REMAP | later |  |
| 326 | `/api/topic/module-preflight` | Creator: module preflight | NativeAttributeAuthorHostTransport, NativeAttributeAuthorRuntimeConfiguration, NativeAttributeAuthorService | — | BUILD | later |  |
| 327 | `/api/ugc/block` | Publish moderation: block author | PublishTopicAndCommentModerationSectionView | POST /api/im/block (form target_member_id) | REMAP | v1-blocker | RePoint10Routes already maps it. Use the repoint. |
| 328 | `/api/us/auth/apple/challenges` | US build: Sign in with Apple session | USAppleService | — | OWNER | later | Auth/JWT. US market is not open in 1.0.0. Owner approval needed. |
| 329 | `/api/us/auth/apple/exchange` | US build: Sign in with Apple session | USAppleService | — | OWNER | later | Auth/JWT. US market is not open in 1.0.0. Owner approval needed. |
| 330 | `/api/us/auth/session` | US build: Sign in with Apple session | USAppleService | — | OWNER | later | Auth/JWT. US market is not open in 1.0.0. Owner approval needed. |
| 331 | `/api/user/follow-list` | Profile: following / followers | ProfileFollowListService | GET /api/user/follow-list (PR #386) | PR | v1.1 | Covered by open draft PR #386 (feature/native-follow-list-1215). |
| 332 | `/api/user/sms/send` | Sign-in: SMS code | RegionalEndpointAllowlistSectionView, Adapt5HighRiskWriteSupplement, RegionalEndpointAllowlistAudit | POST /api/sms/send (form phone) | REMAP | v1-blocker | RePoint10Routes already maps it. Auth area: no backend change. |
| 333 | `/api/welcome-screen/get` | Channel platform: welcome screen | NativeChannelWelcome | — | BUILD | later |  |
| 334 | `/api/workshop/creator/pending-packages` | Workshop: creator pending packages / consent | WorkshopCreatorPendingService | — | BUILD | later |  |
| 335 | `/api/workshop/creator/pending-packages/` | Workshop: creator pending packages / consent | WorkshopCreatorPendingService | — | BUILD | later |  |
| 336 | `/api/workshop/creator/public-theme-use` | Workshop: creator pending packages / consent | WorkshopCreatorConsentService | — | BUILD | later |  |
| 337 | `/api/workshop/creator/public-theme-use/` | Workshop: creator pending packages / consent | WorkshopCreatorConsentService | — | BUILD | later |  |
| 338 | `/api/workshop/owned` | Workshop: owned packages | WorkshopOwnedReadRoute, WorkshopOwnedPackageService, WorkshopOwnedService | POST /api/workshop/v2/purchased/list|detail | REMAP | later | RePoint10 lists it as a gap; v2 purchased list is the closest read. |
| 339 | `/api/workshop/owned/` | Workshop: owned packages | WorkshopOwnedReadRoute, WorkshopOwnedPackageService, WorkshopOwnedService | POST /api/workshop/v2/purchased/list|detail | REMAP | later | RePoint10 lists it as a gap; v2 purchased list is the closest read. |
| 340 | `/api/workshop/owned/detail` | Workshop: owned packages | WorkshopOwnedReadRoute | POST /api/workshop/v2/purchased/list|detail | REMAP | later | RePoint10 lists it as a gap; v2 purchased list is the closest read. |
| 341 | `/api/workshop/owned/list` | Workshop: owned packages | WorkshopOwnedReadRoute | POST /api/workshop/v2/purchased/list|detail | REMAP | later | RePoint10 lists it as a gap; v2 purchased list is the closest read. |
| 342 | `/api/workshop/owned/package` | Workshop: owned packages | WorkshopOwnedPackageService | POST /api/workshop/v2/purchased/list|detail | REMAP | later | RePoint10 lists it as a gap; v2 purchased list is the closest read. |
| 343 | `/api/workshop/purchased/install` | Workshop: install | — | POST /api/workshop/purchased/install/submit | REMAP | later |  |
| 344 | `/api/workshop/purchased/professional-operations/cancel` | Workshop: paid professional ops | WorkshopPaidProfessionalService | — | OWNER | later | Paid service; owner. |
| 345 | `/api/workshop/purchased/professional-operations/history` | Workshop: paid professional ops | WorkshopPaidProfessionalService | — | OWNER | later | Paid service; owner. |
| 346 | `/api/workshop/purchased/professional-operations/status` | Workshop: paid professional ops | WorkshopPaidProfessionalService | — | OWNER | later | Paid service; owner. |
| 347 | `/api/workshop/purchased/professional-operations/submit` | Workshop: paid professional ops | WorkshopPaidProfessionalService | — | OWNER | later | Paid service; owner. |
| 348 | `/api/workshop/purchased/professional-targets/detail` | Workshop: paid professional ops | WorkshopPaidProfessionalService | — | OWNER | later | Paid service; owner. |
| 349 | `/api/workshop/purchased/professional-targets/list` | Workshop: paid professional ops | WorkshopPaidProfessionalService | — | OWNER | later | Paid service; owner. |
