# App-called routes with no backend route (cloud-1209 backend-routes)

Source of truth for "app calls it": the `.missing` rows in `Core/ChinaReviewedRouteCapability.swift` of XXsocietyee/chein-app, branch `parity/g11-integrated` (the app team's own diff against chengyin master, 349 rows). Each row was matched again against every `@*Mapping` in this branch (class prefix + method path, `{var}` = one segment). A raw grep of every `/api/...` literal in the app's Swift sources gives about 700 candidates, but most are prefixes, interpolations or test fixtures, so the curated registry is used here.

This branch adds 3 of those rows: `/api/club/admission/receipt`, `/api/club/roles/assign-receipt`, `/api/club/roles/revoke-receipt`. It also adds the `/api/external-game/*` author and catalog routes, which the app keeps in a separate grant list. **346 rows are still missing.** They are listed below, grouped by area, with the largest groups first.

A row ending in `/` covers every child path. `{}` is one path segment.


## /api/im (75)

- `/api/im/appeals`
- `/api/im/appeals/`
- `/api/im/appeals/{}/evidence`
- `/api/im/appeals/{}/withdraw`
- `/api/im/audit-log`
- `/api/im/chain/`
- `/api/im/chain/close`
- `/api/im/chain/create`
- `/api/im/chain/info`
- `/api/im/chain/join`
- `/api/im/chain/withdraw`
- `/api/im/channel/`
- `/api/im/channel/checkin`
- `/api/im/channel/checkin-rank`
- `/api/im/channel/checkin-request`
- `/api/im/channel/checkin-status`
- `/api/im/device/attempts`
- `/api/im/file/message/`
- `/api/im/file/message/{}/authorization`
- `/api/im/file/message/{}/preview`
- `/api/im/file/receipt`
- `/api/im/file/scan`
- `/api/im/file/upload`
- `/api/im/ingame/resolve`
- `/api/im/ingame/summary`
- `/api/im/interaction/request`
- `/api/im/members/{}/roles`
- `/api/im/message`
- `/api/im/message/`
- `/api/im/message/context`
- `/api/im/message/edit`
- `/api/im/message/mutations`
- `/api/im/message/recall`
- `/api/im/message/request`
- `/api/im/message/{}/attachment`
- `/api/im/message/{}/revisions`
- `/api/im/moderation/`
- `/api/im/moderation/actions`
- `/api/im/moderation/ban`
- `/api/im/moderation/kick`
- `/api/im/moderation/me`
- `/api/im/moderation/timeout`
- `/api/im/moderation/{}/revoke`
- `/api/im/mute-receipt`
- `/api/im/mute-state`
- `/api/im/notification-requests/`
- `/api/im/notify-log`
- `/api/im/notify-pref`
- `/api/im/pin`
- `/api/im/pins`
- `/api/im/pins/sort`
- `/api/im/poll/create-receipt`
- `/api/im/read-receipt`
- `/api/im/read-state`
- `/api/im/roles`
- `/api/im/roles/`
- `/api/im/roles/{}/members`
- `/api/im/route-share-source`
- `/api/im/search`
- `/api/im/unpin`
- `/api/im/unread-summary`
- `/api/im/video/message/`
- `/api/im/video/message/{}/authorization`
- `/api/im/video/message/{}/preview`
- `/api/im/video/policy`
- `/api/im/video/receipt`
- `/api/im/video/upload`
- `/api/im/voice/message/`
- `/api/im/voice/message/{}`
- `/api/im/voice/message/{}/authorization`
- `/api/im/voice/receipt`
- `/api/im/voice/upload`
- `/api/im/webhook`
- `/api/im/webhook/`
- `/api/im/webhook/context`

## /api/friend (32)

- `/api/friend/`
- `/api/friend/accept`
- `/api/friend/cancel`
- `/api/friend/channel-invite/batch`
- `/api/friend/channel-invite/command`
- `/api/friend/channel-invite/landing`
- `/api/friend/channel-invite/mine`
- `/api/friend/channel-invite/notice`
- `/api/friend/channel-invite/picker`
- `/api/friend/channel-invite/receipt`
- `/api/friend/directory`
- `/api/friend/directory/detail`
- `/api/friend/group/delete`
- `/api/friend/group/list`
- `/api/friend/group/save`
- `/api/friend/list`
- `/api/friend/metadata`
- `/api/friend/metadata/receipt`
- `/api/friend/metadata/settle`
- `/api/friend/progress`
- `/api/friend/receipt`
- `/api/friend/reject`
- `/api/friend/relationship`
- `/api/friend/remark`
- `/api/friend/removal/receipt`
- `/api/friend/removal/settle`
- `/api/friend/remove`
- `/api/friend/request`
- `/api/friend/requests`
- `/api/friend/team-invite/landing`
- `/api/friend/team-invite/mine`
- `/api/friend/team-invite/picker`

## /api/merchant (31)

- `/api/merchant/authoring/draft-selection/list`
- `/api/merchant/authoring/draft-selection/resolve`
- `/api/merchant/authoring/drafts`
- `/api/merchant/authoring/drafts/{}`
- `/api/merchant/authoring/environment`
- `/api/merchant/authoring/jobs`
- `/api/merchant/authoring/jobs/cancel`
- `/api/merchant/authoring/main-line`
- `/api/merchant/authoring/player`
- `/api/merchant/authoring/player/`
- `/api/merchant/authoring/player/{}/game`
- `/api/merchant/authoring/player/{}/requests/{}`
- `/api/merchant/authoring/public`
- `/api/merchant/authoring/releases`
- `/api/merchant/authoring/releases/{}/withdraw`
- `/api/merchant/city-value/event/{}/benefit`
- `/api/merchant/city-value/events`
- `/api/merchant/city-value/report`
- `/api/merchant/city-value/result/{}`
- `/api/merchant/insight`
- `/api/merchant/npc/avatar/generate`
- `/api/merchant/npc/avatar/status`
- `/api/merchant/npc/knowledge-review`
- `/api/merchant/npc/knowledge-review/request`
- `/api/merchant/npc/voice/revoke`
- `/api/merchant/npc/voice/script`
- `/api/merchant/offer-withdrawal/request/current`
- `/api/merchant/offer-withdrawal/request/result`
- `/api/merchant/offer-withdrawal/request/withdraw`
- `/api/merchant/poi/detail`
- `/api/merchant/shop/apply`

## /api/city-game (26)

- `/api/city-game/`
- `/api/city-game/acquisition`
- `/api/city-game/acquisition/`
- `/api/city-game/action-budget`
- `/api/city-game/action-budget/command`
- `/api/city-game/action-budget/request/{}`
- `/api/city-game/action-budget/state`
- `/api/city-game/arrival-evidence`
- `/api/city-game/arrival-evidence/`
- `/api/city-game/merchant/operations`
- `/api/city-game/merchant/operations/availability`
- `/api/city-game/merchant/operations/intent`
- `/api/city-game/merchant/operations/request/`
- `/api/city-game/neutral-tasks`
- `/api/city-game/neutral-tasks/`
- `/api/city-game/onsite-tasks`
- `/api/city-game/onsite-tasks/`
- `/api/city-game/player-rules`
- `/api/city-game/state/deltas`
- `/api/city-game/state/snapshot`
- `/api/city-game/task-history`
- `/api/city-game/team-participation`
- `/api/city-game/team-participation/command`
- `/api/city-game/team-participation/invite`
- `/api/city-game/team-participation/state`
- `/api/city-game/{}/request/{}`

## /api/club (23)

- `/api/club/activity/cancel`
- `/api/club/activity/detail`
- `/api/club/activity/join`
- `/api/club/badge/original-receipt`
- `/api/club/channels`
- `/api/club/event-ops/series/original-result`
- `/api/club/events`
- `/api/club/events/Checkin`
- `/api/club/events/proxy-enroll`
- `/api/club/events/save`
- `/api/club/group-code`
- `/api/club/group-code/save`
- `/api/club/join-requests/apply`
- `/api/club/notices`
- `/api/club/notices/send`
- `/api/club/open-settings/welcome-note-receipt`
- `/api/club/post/operation/`
- `/api/club/post/operation/comment/`
- `/api/club/post/operation/receipt`
- `/api/club/settings/notify-level`
- `/api/club/settlements`
- `/api/club/settlements/export`
- `/api/club/workbench`

## /api/reward-pledge (17)

- `/api/reward-pledge`
- `/api/reward-pledge/`
- `/api/reward-pledge/awards`
- `/api/reward-pledge/awards/`
- `/api/reward-pledge/drafts`
- `/api/reward-pledge/fulfilment/awards`
- `/api/reward-pledge/fulfilment/expire`
- `/api/reward-pledge/fulfilment/preview`
- `/api/reward-pledge/fulfilment/redeem`
- `/api/reward-pledge/fulfilment/resolve`
- `/api/reward-pledge/ops`
- `/api/reward-pledge/ops/`
- `/api/reward-pledge/pledges`
- `/api/reward-pledge/review`
- `/api/reward-pledge/review/`
- `/api/reward-pledge/versions/{}/hold`
- `/api/reward-pledge/versions/{}/withdraw`

## /api/workshop (16)

- `/api/workshop/creator/pending-packages`
- `/api/workshop/creator/pending-packages/`
- `/api/workshop/creator/public-theme-use`
- `/api/workshop/creator/public-theme-use/`
- `/api/workshop/owned`
- `/api/workshop/owned/`
- `/api/workshop/owned/detail`
- `/api/workshop/owned/list`
- `/api/workshop/owned/package`
- `/api/workshop/purchased/install`
- `/api/workshop/purchased/professional-operations/cancel`
- `/api/workshop/purchased/professional-operations/history`
- `/api/workshop/purchased/professional-operations/status`
- `/api/workshop/purchased/professional-operations/submit`
- `/api/workshop/purchased/professional-targets/detail`
- `/api/workshop/purchased/professional-targets/list`

## /api/topic (14)

- `/api/topic/attribute-author`
- `/api/topic/attribute-author/references`
- `/api/topic/attribute-author/request`
- `/api/topic/attribute-author/validate`
- `/api/topic/cover`
- `/api/topic/cover/selection`
- `/api/topic/cover/selection/current`
- `/api/topic/cover/selection/status`
- `/api/topic/cover/upload`
- `/api/topic/cover/{}/content`
- `/api/topic/edit-requests/read`
- `/api/topic/edit-requests/resume-post-processing`
- `/api/topic/edit-requests/submit`
- `/api/topic/module-preflight`

## /api/native (12)

- `/api/native/blacklist/current`
- `/api/native/blacklist/list`
- `/api/native/blacklist/receipt`
- `/api/native/blacklist/settle`
- `/api/native/blacklist/unblock`
- `/api/native/channels/read-through`
- `/api/native/device/enroll`
- `/api/native/device/enrollment-challenge`
- `/api/native/device/revoke`
- `/api/native/device/status`
- `/api/native/home`
- `/api/native/home/return`

## /api/channels (10)

- `/api/channels/`
- `/api/channels/member-state-requests/{}`
- `/api/channels/{}`
- `/api/channels/{}/archive`
- `/api/channels/{}/effective/{}`
- `/api/channels/{}/members`
- `/api/channels/{}/op-log`
- `/api/channels/{}/permissions`
- `/api/channels/{}/permissions/{}/{}`
- `/api/channels/{}/restore`

## /api/approved-topic-release (8)

- `/api/approved-topic-release/v1/prepare`
- `/api/approved-topic-release/v1/publish`
- `/api/approved-topic-release/v1/review/current`
- `/api/approved-topic-release/v1/review/prepare`
- `/api/approved-topic-release/v1/review/sources`
- `/api/approved-topic-release/v1/review/status`
- `/api/approved-topic-release/v1/review/submit`
- `/api/approved-topic-release/v1/status`

## /api/rewards (7)

- `/api/rewards/noncash`
- `/api/rewards/noncash/cases`
- `/api/rewards/noncash/claims`
- `/api/rewards/noncash/claims/recover`
- `/api/rewards/noncash/subjects/{}`
- `/api/rewards/noncash/versions/{}`
- `/api/rewards/noncash/{}`

## /api/play (6)

- `/api/play/advanced/time-window`
- `/api/play/city-orientation/`
- `/api/play/city-orientation/answer`
- `/api/play/city-orientation/receipt`
- `/api/play/egg/collect`
- `/api/play/route-action`

## /api/channel (5)

- `/api/channel/{}/board`
- `/api/channel/{}/board/`
- `/api/channel/{}/board/{}`
- `/api/channel/{}/progress/overview`
- `/api/channel/{}/progress/privacy`

## /api/channel-platform (5)

- `/api/channel-platform/admission/requests/`
- `/api/channel-platform/governance/moderation/requests/`
- `/api/channel-platform/governance/reports/requests/`
- `/api/channel-platform/governance/requests/`
- `/api/channel-platform/requests/`

## /api/city-value (4)

- `/api/city-value/visits`
- `/api/city-value/visits/`
- `/api/city-value/visits/feedback`
- `/api/city-value/visits/services`

## /api/join-request (4)

- `/api/join-request/approve`
- `/api/join-request/cancel`
- `/api/join-request/reject`
- `/api/join-request/submit`

## /api/progress (4)

- `/api/progress/meter`
- `/api/progress/requests`
- `/api/progress/requests/`
- `/api/progress/requests/{}`

## /api/activity (3)

- `/api/activity/create-requests/read`
- `/api/activity/create-requests/resume-post-processing`
- `/api/activity/create-requests/submit`

## /api/project (3)

- `/api/project/state-requests/context`
- `/api/project/state-requests/read`
- `/api/project/state-requests/submit`

## /api/us (3)

- `/api/us/auth/apple/challenges`
- `/api/us/auth/apple/exchange`
- `/api/us/auth/session`

## /api/free-explore (2)

- `/api/free-explore/bundle/transfer`
- `/api/free-explore/bundle/voucher/appeal`

## /api/guilds (2)

- `/api/guilds/{}/{}/channels`
- `/api/guilds/{}/{}/channels/manage`

## /api/mod-settlement (2)

- `/api/mod-settlement/mine`
- `/api/mod-settlement/mine/income`

## /api/onboarding (2)

- `/api/onboarding/get`
- `/api/onboarding/submit`

## /api/space (2)

- `/api/space/join-pause`
- `/api/space/leave`

## /api/template (2)

- `/api/template/author-requests/read`
- `/api/template/author-requests/submit`

## /api/user (2)

- `/api/user/follow-list`
- `/api/user/sms/send`

## /api/asset (1)

- `/api/asset/withdraw`

## /api/city (1)

- `/api/city/walking/target`

## /api/club-compensation (1)

- `/api/club-compensation/quality/evidence`

## /api/common (1)

- `/api/common/uploadOSS/receipt`

## /api/compliance (1)

- `/api/compliance/usage-records`

## /api/coupon (1)

- `/api/coupon/command-receipt`

## /api/growth (1)

- `/api/growth/leaderboard/anonymous`

## /api/invite (1)

- `/api/invite/revoke`

## /api/location-share (1)

- `/api/location-share/personal`

## /api/map (1)

- `/api/map/public-layers`

## /api/marketing (1)

- `/api/marketing/product`

## /api/mod-commerce (1)

- `/api/mod-commerce/`

## /api/mod-installation (1)

- `/api/mod-installation/`

## /api/mod-owned-report (1)

- `/api/mod-owned-report/licenses/`

## /api/mod-upgrade (1)

- `/api/mod-upgrade/`

## /api/npc (1)

- `/api/npc/chat/delete`

## /api/official (1)

- `/api/official/v2/events`

## /api/pay (1)

- `/api/pay/create`

## /api/privacy (1)

- `/api/privacy/progress`

## /api/registration (1)

- `/api/registration/original-event`

## /api/support (1)

- `/api/support/tickets`

## /api/team (1)

- `/api/team/original-request`

## /api/ugc (1)

- `/api/ugc/block`

## /api/welcome-screen (1)

- `/api/welcome-screen/get`
