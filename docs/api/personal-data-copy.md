# Get a copy of my data (personal data copy)

Status: draft, 2026-12-22. Behind `feature.flag.personalDataCopy` (sys_config), **off** by default.

A signed-in member asks for a copy, proves it is really them (the same fresh proof as account
deletion), and can then download one readable JSON file for 7 days, up to 3 times. The server
keeps **no export file**: the copy is built from the database at the moment of download, page by
page, and streamed. The server only records that a copy was requested and downloaded.

## Routes

All three need the member token. While the flag is off they answer `DATA_COPY_FEATURE_OFF`.
`/api/config/features` returns `personalDataCopy: true|false` so the app can hide the entry.

### `POST /api/privacy/data-copy/request`

```json
{ "requestId": "8-64 chars [A-Za-z0-9_-], new per attempt", "smscode": "123456" }
```

or, for a member without a phone number, `{ "requestId": "...", "wxcode": "<fresh wx.login code>" }`.

The proof is exactly the account-deletion proof (shared code: `MemberFreshProofService`): a member
with a bound phone **must** pass the SMS code (a WeChat code does not replace it); a member without a
phone must pass a fresh WeChat sign-in. The app gets the SMS code from the same send endpoint it uses
for account deletion. Sending the same `requestId` again returns the same request without a new
proof (for a lost answer). At most 3 requests in 30 days.

Answer (`data`, same shape for `/status`):

| field | meaning |
|---|---|
| `requestNo` | 32 hex characters; needed for `/download` |
| `state` | `READY`, `EXPIRED` (7 days passed) or `USED_UP` (3 downloads used) |
| `requestedAt`, `expiresAt` | times |
| `maxDownloads`, `downloadCount`, `downloadsLeft` | download counter |

### `POST /api/privacy/data-copy/status`

No body. `data` is the latest request, or `null` if there is none.

### `POST /api/privacy/data-copy/download`

```json
{ "requestNo": "..." }
```

Success: the body **is the file** (`Content-Type: application/json`,
`Content-Disposition: attachment; filename="chengyin-my-data-<date>.json"`, `Cache-Control: no-store`).
Failure: a normal JSON answer with `code` 500 and an `errorCode`. The app can tell them apart because
a failure always has `code` and `errorCode` at the top level, and the file always has `format`.

Checks, in this order; a refused download does not use up a download:
the request must belong to the signed-in member (another member's `requestNo` gets the same
`DATA_COPY_NOT_FOUND` as a made-up one), not be expired, have downloads left, and the account must not
be over the size limit. Then one download is taken atomically and the file is streamed.

### Error codes

| `errorCode` | when |
|---|---|
| `DATA_COPY_FEATURE_OFF` | flag off |
| `DATA_COPY_LOGIN_REQUIRED` | no member session |
| `DATA_COPY_REQUEST_ID_INVALID` | `requestId` missing or not 8-64 of `[A-Za-z0-9_-]` |
| `DATA_COPY_PROOF_SMS_FAILED` | member has a phone and the SMS code is missing, wrong, expired or used |
| `DATA_COPY_PROOF_WECHAT_FAILED` | member has no phone and the WeChat proof failed or is missing |
| `DATA_COPY_REQUEST_LIMIT` | already 3 requests in the last 30 days |
| `DATA_COPY_NOT_FOUND` | no such request for this member |
| `DATA_COPY_EXPIRED` | more than 7 days after the request |
| `DATA_COPY_DOWNLOAD_LIMIT` | all 3 downloads used |
| `DATA_COPY_TOO_LARGE` | more than 200,000 rows; support has to help |

Rate limits: `/request` and `/download` 5 per minute per member.

## The file

```json
{
  "format": "chengyin.personal-data-copy.v1",
  "generatedAt": "2026-12-22T18:00:00+08:00",
  "memberId": 123,
  "sections": {
    "profile": { "description": "账号资料", "rows": [ { "id": 123, "nickname": "...", "...": "..." } ] },
    "signInMethods": { "description": "登录方式（脱敏）", "rows": [ { "method": "phone", "linked": true, "value": "138****8000" } ] },
    "...": {}
  },
  "complete": true
}
```

- Times are ISO-8601 with the +08:00 offset. Columns are the database column names.
- Each section is read in pages of 500 rows (by id), and written as it is read, so a big account never
  sits in memory. Above 64 MB the file stops cleanly: `"complete": false, "stoppedAtSection": "<key>"`.
- Phone numbers in `signInMethods` show the first 3 and last 4 digits; WeChat, Apple and payment
  provider ids show only "linked" and the last 4 characters.
- Contact details the member typed into tickets and orders (name, phone, email, address) are stored
  encrypted and are decrypted for the copy; they are the member's own input.

## What is in the copy, what is left out, and why

The allow-list is code: `PersonalDataCopyCatalog`. Every column of every listed table has a decision.
`PersonalDataCopyCatalogCoverageTest` fails when a migration adds a column to one of these tables and
nobody decided, and checks that the SQL in `PersonalDataCopyMapper.xml` selects exactly the included
columns. Reasons for leaving a column out:

- **owner**: the member's own id (the whole copy is theirs)
- **secret**: passwords, ticket redemption codes and their QR images; whoever has the file would hold the account or ticket
- **hash**: hashes, blind indexes and fingerprints; not information the person gave
- **internal risk**: moderation, risk, audit, pricing and operations fields
- **staff**: written by staff or the system (`create_by`, `update_by`, staff notes)
- **other person**: another person's data
- **technical**: idempotency keys, versions, update times

### Tables in the copy

| Section | Table | Included | Left out (reason) |
|---|---|---|---|
| `profile` | `ums_member` | id, user_type, role, level_id, name, wechat, status, freeze_end_time, login_time, nickname, avatar, sex, area_id, birthday, tag_ids, case_pics, case_introducton, website, work_address, introduction, point, balance, deregister_status, create_time, deregister_apply_time, deregister_execute_after, hero_bg | password (secret); invite_user_id (other person); login_ip, mark (internal risk); create_by, update_by (staff); del_flag, update_time, nickname_key (technical) |
| `signInMethods` | `ums_member` | phone (masked), wx_open_id, union_id, apple_id, app_open_id (linked + last 4) | — |
| `addresses` | `ums_member_address` | id, del_flag, full_name, area_code, mobile_phone, province, detail_address, is_default, create_time | member_id (owner); create_by, update_by (staff); update_time, request_id (technical) |
| `consents` | `consent_record` | id, doc_type, doc_version, scene, event_type, occurred_at, scope_type, scope_id | member_id (owner); ip_address (internal risk: audit evidence); request_id, create_time (technical) |
| `tickets` | `cms_registration` | id, registration_no, parent_order_no, owner_type, owner_id, activity_title, ticket_id, ticket_name, ticket_price, real_name, phone, email, address (decrypted), participate_date, order_num, amounts and points used, payment_status, payment_type, payment_time, registration_status, pay_expire_time, create_time, verification_status, verification_time, points_returned, topic_id, purchase_kind, expires_at, refund_policy_code, refund_policy_version, refund_deadline, source_club_id, first_successful_scan_at, transaction_id (last 4) | member_id (owner); verification_code, qrcode_url (secret); request_fingerprint, phone_hash (hash); verifier_id, party_snapshot_json (other person: staff who scanned, family members on a family ticket); point_deduct_rate, max_point_deduct, fee_platform_rate, source_channel_code (internal); create_by, update_by (staff); request_id, address_id, update_time, source_frozen_at (technical) |
| `orders` | `oms_order` | id, del_flag, order type and entitlement, order_sn, mms_merchant_id, quantities and amounts, pay_type, status, aftersale_status, delivery_company, delivery_sn, receiver_name, receiver_phone, receiver_detail_address (decrypted), receiver_phone_code, receiver_province, order_note, confirm_status, payment/delivery/receive times, member_coupon_id, coupon_amount, create_time, payment_transaction_id (last 4) | member_id (owner); receiver_phone_hash, verified_payment_fact_hash (hash); merchant_note, auto_confirm_day (internal); create_by, update_by (staff); pay_id, update_time, commerce_request_id, verified_payment_fact_id (technical) |
| `points` | `ums_member_points_detail` | id, del_flag, current_points, after_points, change_points, change_reason, event_type, event_id, change_type, create_time | member_id (owner); points_rule_id, points_rule_version, points_rule_value, publisher_settlement_topic_id (internal); create_by, update_by (staff); reward_business_key, update_time (technical) |
| `stamps` | `roam_stamp` | id, del_flag, pic_url, caption, kind, geohash7, lat, lng, city_code, create_time | member_id (owner); check_state, check_trace (internal: content check); idem_key (technical) |
| `posts` | `community_post` | id, community_id, post_type, title, body, audience, comment_policy, reply_approval_enabled, slow_mode_seconds, lifecycle, location_precision, city_code, poi_name, approximate_geohash, interaction_enabled, disclosure_type, like/comment/bookmark/share counts, published_at, edited_at, deleted_at, create_time | author_id (owner); recommendation_eligible, search_eligible, safety_labels_json, guideline_version_id, audit_level, audit_before_publish, review_flag (internal); client_request_id, version, update_time (technical) |
| `postComments` | `community_post_comment` | id, post_id, root_id, parent_id, body, lifecycle, like_count, published_at, deleted_at, create_time | author_id (owner); replied_to_member_id (other person); author_approval_state (internal); client_request_id, version, update_time (technical) |
| `clubPosts` | `club_post` | id, del_flag, club_id, content, images, type, like/comment/repost counts, is_pinned, pinned_at, ref_type, ref_id, create_time | author_member_id (owner); hide_lane (internal); version, update_time (technical) |
| `clubPostComments` | `club_post_comment` | id, del_flag, post_id, content, create_time | member_id (owner) |
| `reviews` | `ums_comment` | id, del_flag, owner_type, owner_id, rating, contents, reply_id, img_arr, status, create_time | member_id (owner); create_by, update_by (staff); update_time (technical) |
| `messagesSent` | `im_message` (only `sender_id` = the member) | id, conversation_id, msg_type, content, extra_json, status, create_time, visible_at | sender_id (owner); receiver_id (other person); check_status, trace_id (internal); request_hash (hash); client_message_id (technical). Messages written by others are not read at all. |
| `clubs` | `club_member` | id, del_flag, club_id, role, status, join_time, join_message | member_id (owner); reviewer_member_id (other person); review_reason, reviewed_at (internal) |
| `following`, `followers` | `ums_member_follow` | id, the other member's id, create_time, plus that member's **public nickname** only | the member's own id (owner); create_by, update_by (staff); update_time (technical) |
| `reportsMade` | `community_report_case` (only `reporter_member_id` = the member) | id, target_type, target_id, reason_code, reason_label_snapshot, description, evidence_asset_ids_json, stage, estimated_resolve_at, decision_summary, create_time, update_time | reporter_member_id (owner); anonymity_policy, policy_version, priority_snapshot, first_response_minutes_snapshot (internal); payload_hash (hash); request_id, version (technical) |
| `shopVisits` | `roam_shop_visit` | id, session_id, source_type, source_id, shop_name, visited_at | member_id (owner); claim_fingerprint (hash) |
| `placesVisited` | `member_visited_poi` | id, geo_key, poi_name, lat, lng, first_visit_time, poi_key | member_id (owner) |

`target_id` of a report and the ids in follows can point at another member; only the id (and, for
follows, the public nickname) is given, never more.

### Personal data that is NOT in this first copy (needs a decision)

These tables hold data about the member and are **not** read by the copy yet. Each must be either
added (a new section in `PersonalDataCopyCatalog`) or confirmed by the lawyer as not required:

| Table(s) | What it is | Proposed |
|---|---|---|
| `ums_member_identity` | real name and ID card number (encrypted), for publishers | ask lawyer; if required, include masked |
| `ums_member_withdrawal`, `member_cash_withdraw`, `ums_member_balance_detail` | withdrawals with bank details, balance history | add, with bank account masked |
| `refund_application` | refunds | add |
| `platform_pass_order`, `platform_pass_membership`, `workshop_order`, `coop_order`, `explore_bundle_order`, `marketing_product_order`, `oms_ticket`, `registration_entitlement` | other order and pass types | add |
| `member_badge`, `member_collectible`, `member_growth`, `member_exp_earned` | achievements | add |
| `roam_session`, `track_draft`, `member_time_capsule` | walks, recorded tracks, time capsules (location history) | add |
| `community_post_member_action`, `cms_topic_like`, `cms_activity_like`, `club_post_like`, `ums_comment_like` | likes and bookmarks | add |
| `community_post_media`, `app_media_asset` | uploaded photos and media | add (links only) |
| `community_report_appeal`, `community_post_appeal` | appeals the member made | add |
| `im_conversation_member`, `play_team_member`, `celebration_board_member` | memberships in chats and teams | add ids only |
| `merchant_crm_marketing_consent`, `minor_guardian_authorization`, `member_spoiler_preference` | other choices and consents | add |
| `biz_event_log`, `tms_browse_record`, `member_interest_profile` | usage data and the profile derived from it | ask lawyer (usage data; see `docs/api/analytics-opt-out.md`) |
| `sys_logininfor` | sign-in log (IP, device) | ask lawyer (security log) |
| `merchant_lead`, merchant and club owner tables | data of members who are also merchants or club hosts | ask lawyer |

### Compared with account deletion

`AccountDeregistrationServiceImpl.executeOne` touches these member tables:

| Table | Deletion does | In the copy |
|---|---|---|
| `ums_member` | anonymises | yes (`profile`, `signInMethods`) |
| `cms_registration` | removes personal fields, keeps the money facts | yes (`tickets`) |
| `oms_order` | removes receiver details, keeps the money facts | yes (`orders`) |
| `ums_member_withdrawal`, `member_cash_withdraw` | removes name, bank account, phone, openid | **no** (see above) |
| `merchant_lead` | removes phone, name, address | **no** (see above) |
| `community_post`, `community_post_revision`, `community_post_appeal`, governance content, outbox, media | prepares erasure, scrubs, orphans media | posts yes; revisions, appeals, media **no** |
| `community_post_comment` | anonymises | yes (`postComments`) |
| post and comment actions, mutes, notifications and preferences, governance state, command receipts, guideline acks, mentions | deletes | **no** (actions are listed above as "likes and bookmarks"; the rest is internal) |
| `ums_member_identity` | deletes | **no** (see above) |
| `ums_member_address` | deletes | yes (`addresses`) |
| roam hangouts | closes | **no** |
| sessions | revoked | n/a |
| `member_data_copy_request` | deletes (added here) | n/a (the record of this feature) |

Tables in the copy that deletion does **not** touch today: `consent_record`, `ums_member_points_detail`,
`roam_stamp`, `club_post`, `club_post_comment`, `ums_comment`, `im_message`, `club_member`,
`ums_member_follow`, `community_report_case`, `roam_shop_visit`, `member_visited_poi`. Whether
deletion must also clear them is a separate legal question.

## Storage

`member_data_copy_request` (migration `chengyinhub-admin/sql/migration_20261222_personal_data_copy.sql`,
undo steps in its header): member, random `request_no`, the client `requestId`, requested time,
expiry, max downloads, download count, last download time. Nothing about the content of the copy.
Deleted on account deletion.
