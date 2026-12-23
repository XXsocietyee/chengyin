# Get a copy of my data (personal data copy)

Status: draft, 2026-12-22. Behind `feature.flag.personalDataCopy` (sys_config), **off** by default.
Depends on #472 (Apple sign-in nonce) and #473 (account-deletion proof for Apple / WeChat for iPhone).

> **Contract changes in the review round (2026-12-22, for the app teams).** Routes and every existing
> field keep their name and meaning. Added:
>
> 1. `/request` takes an optional `method` (`SMS`, `WECHAT`, `WECHAT_APP`, `APPLE`) and, for Apple,
>    `identityToken` + `rawNonce`. Members who signed in only with Apple or only with WeChat for iPhone can now
>    prove it is them. `wxcode` is also the WeChat-for-iPhone code when `method` is `WECHAT_APP`.
> 2. `/status` answers, next to `data`, `verificationMethod` and `availableMethods` (same names and values as the
>    account-deletion precheck in #473). Empty `availableMethods` = this member cannot prove it is them: hide the entry.
> 3. `data` has a new `downloadableHere` (boolean). A copy can only be downloaded by the **signed-in session that
>    gave the proof**; any other session gets `DATA_COPY_OTHER_SESSION` and should offer "request a new copy".
> 4. New error codes: `DATA_COPY_METHOD_NOT_AVAILABLE`, `DATA_COPY_PROOF_WECHAT_APP_FAILED`, `DATA_COPY_APPLE_*`
>    (one per Apple failure), `DATA_COPY_OTHER_SESSION`, `DATA_COPY_INTERRUPTED`.
> 5. A download that breaks off (lost connection, server error while writing) does **not** use up a download.

A signed-in member asks for a copy, proves it is really them (the same fresh proof as account
deletion), and can then download one readable JSON file for 7 days, up to 3 times. The server
keeps **no export file**: the copy is built from the database at the moment of download, page by
page, and streamed. The server only records that a copy was requested and downloaded.

## Routes

All three need the member token. While the flag is off they answer `DATA_COPY_FEATURE_OFF`.
`/api/config/features` returns `personalDataCopy: true|false` so the app can hide the entry.

### `POST /api/privacy/data-copy/request`

```json
{ "requestId": "8-64 chars [A-Za-z0-9_-], new per attempt", "method": "SMS", "smscode": "123456" }
```

The proof is exactly the account-deletion proof of #473, from the same code (`MemberFreshProofService`, which the
deletion route also calls; which methods an account has comes from `DeregistrationVerification`):

| `method` | when the account has it | send |
|---|---|---|
| `SMS` | a bound phone. **Then it is the only method**: WeChat or Apple proof never replaces the SMS code | `smscode` (same send endpoint as account deletion) |
| `WECHAT` | no phone, a mini-program openid | `wxcode`: a fresh `wx.login` code |
| `WECHAT_APP` | no phone, a WeChat-for-iPhone openid | `wxcode`: a fresh WeChat authorisation code from the iPhone app |
| `APPLE` | no phone, an Apple id | `identityToken` from a fresh Sign in with Apple, and `rawNonce` from `/api/login/apple/nonce` |

- `method` is optional. Without it the server uses `verificationMethod` (the first of `availableMethods`), which is
  the old behaviour. A `method` that is not in `availableMethods` is refused with `DATA_COPY_METHOD_NOT_AVAILABLE`
  and nothing is checked or written.
- Apple: the token must be signed by Apple for our client id, belong to this account's Apple id, be at most
  5 minutes old, and carry the nonce. The nonce is **always required and works once**, whatever the sign-in nonce
  mode is (as in #472). Ask for a new nonce for every attempt.
- WeChat codes also work once; a failed attempt needs a new code.
- A member with no method at all gets `DATA_COPY_METHOD_NOT_AVAILABLE`.

Sending the same `requestId` again returns the same request without a new proof (for a lost answer). At most
3 requests in 30 days. Two requests that arrive at the same moment cannot both slip under that limit: the server
locks the member's own `ums_member` row, then counts and inserts in one transaction, so they queue.

Answer (`data`, same shape for `/status`):

| field | meaning |
|---|---|
| `requestNo` | 32 hex characters; needed for `/download` |
| `state` | `READY`, `EXPIRED` (7 days passed) or `USED_UP` (3 downloads used) |
| `requestedAt`, `expiresAt` | times |
| `maxDownloads`, `downloadCount`, `downloadsLeft` | download counter |
| `downloadableHere` | `true` only in the signed-in session that gave the proof; elsewhere request a new copy |

### `POST /api/privacy/data-copy/status`

No body. `data` is the latest request, or `null` if there is none (unchanged). Next to `data`:

```json
{ "code": 200, "data": null, "verificationMethod": "APPLE", "availableMethods": ["APPLE"] }
```

`verificationMethod` / `availableMethods` have the same names, values and order as the account-deletion precheck
(#473): `SMS` alone when a phone is bound, otherwise any of `WECHAT`, `WECHAT_APP`, `APPLE`; `verificationMethod`
is `UNAVAILABLE` when the list is empty. Hide the entry when `availableMethods` is empty.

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
`DATA_COPY_NOT_FOUND` as a made-up one), be the signed-in **session** that gave the proof
(`DATA_COPY_OTHER_SESSION`), not be expired, have downloads left, and the account must not
be over the size limit. Then one download is taken atomically and the file is streamed.

If writing the file fails (the connection drops, the database fails half way), the download is given back. If
nothing had reached the app yet, it gets `DATA_COPY_INTERRUPTED`; otherwise the file it got is cut off and has no
`complete` field, so the app treats it as failed and tries again. A cut-off file is never counted.

**Why only the session that gave the proof.** Otherwise any signed-in session of the member, for example an old
phone, a shared tablet or a stolen session token, could read `requestNo` from `/status` and download for 7 days
without ever proving anything. Now a stolen session has to pass the SMS / WeChat / Apple proof itself. The
database keeps only the SHA-256 of the session id, not the session id. The session id stays the same through
the automatic renewal, so the 7 days hold as long as the member stays signed in (the session's own limit is also
7 days). After signing in again or reinstalling, `downloadableHere` is `false` and the member simply requests a
new copy (within 3 per 30 days).

The file never appears in logs: it is written straight to the answer, nothing logs answer bodies, the route is
`POST` with the `requestNo` in the body, and a broken-off download logs one line with the member id and the
error type only (no message, no stack).

### Error codes

| `errorCode` | when |
|---|---|
| `DATA_COPY_FEATURE_OFF` | flag off |
| `DATA_COPY_LOGIN_REQUIRED` | no member session |
| `DATA_COPY_REQUEST_ID_INVALID` | `requestId` missing or not 8-64 of `[A-Za-z0-9_-]` |
| `DATA_COPY_METHOD_NOT_AVAILABLE` | `method` is not one of this member's `availableMethods`, or the member has none |
| `DATA_COPY_PROOF_SMS_FAILED` | member has a phone and the SMS code is missing, wrong, expired or used |
| `DATA_COPY_PROOF_WECHAT_FAILED` | method `WECHAT`: the mini-program proof failed or is missing |
| `DATA_COPY_PROOF_WECHAT_APP_FAILED` | method `WECHAT_APP`: the WeChat-for-iPhone proof failed or is missing |
| `DATA_COPY_APPLE_PROOF_MISSING` | method `APPLE`, no `identityToken` |
| `DATA_COPY_APPLE_PROOF_INVALID` | token not signed by Apple, wrong audience, expired or too long |
| `DATA_COPY_APPLE_NONCE_MISSING` | no `rawNonce`, or the token has no nonce |
| `DATA_COPY_APPLE_NONCE_INVALID` | `rawNonce` does not match the token |
| `DATA_COPY_APPLE_NONCE_USED` | nonce already used or expired: get a new one |
| `DATA_COPY_APPLE_NONCE_UNAVAILABLE`, `DATA_COPY_APPLE_NOT_CONFIGURED` | server side not available; retry later |
| `DATA_COPY_APPLE_WRONG_ACCOUNT` | the Apple id is not the one of this account |
| `DATA_COPY_APPLE_PROOF_EXPIRED` | the Apple sign-in is older than 5 minutes |
| `DATA_COPY_REQUEST_LIMIT` | already 3 requests in the last 30 days |
| `DATA_COPY_NOT_FOUND` | no such request for this member |
| `DATA_COPY_OTHER_SESSION` | the request is this member's, but was proved in another session: request a new copy |
| `DATA_COPY_EXPIRED` | more than 7 days after the request |
| `DATA_COPY_DOWNLOAD_LIMIT` | all 3 downloads used |
| `DATA_COPY_TOO_LARGE` | more than 200,000 rows; support has to help |
| `DATA_COPY_INTERRUPTED` | writing the file failed before anything was sent; the download was given back, try again |

The Apple codes are the deletion codes of #473 with `DEREGISTER_` replaced by `DATA_COPY_`, and the same messages.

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
| `profile` | `ums_member` | id, user_type, role, level_id, name, wechat, status, freeze_end_time, login_time, nickname, avatar, sex, area_id, birthday, tag_ids, case_pics, case_introducton, website, work_address, introduction, point, balance, deregister_status, create_time, deregister_apply_time, deregister_execute_after, hero_bg, login_ip (the newest sign-in's address) | password (secret); invite_user_id (other person); mark (staff note); create_by, update_by (staff); del_flag, update_time, nickname_key (technical) |
| `signInMethods` | `ums_member` | phone (masked), wx_open_id, union_id, apple_id, app_open_id (linked + last 4) | — |
| `addresses` | `ums_member_address` | id, del_flag, full_name, area_code, mobile_phone, province, detail_address, is_default, create_time | member_id (owner); create_by, update_by (staff); update_time, request_id (technical) |
| `consents` | `consent_record` | id, doc_type, doc_version, scene, event_type, occurred_at, scope_type, scope_id, ip_address (the address the consent was given from) | member_id (owner); request_id, create_time (technical) |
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
| `usageEvents` | `biz_event_log` | id, event_name, source, page_path (path only), biz_type, biz_id, city_code, properties_json (paths cut), occurred_at | member_id (owner); anonymous_id, session_id, idempotency_key, actor_scope, create_time (technical) |
| `pageViews` | `tms_browse_record` | id, browse_type, target_id, target_title, browse_time, browse_duration, ip_address, user_agent (the person's own address and device text) | member_id (owner); create_by, update_by (staff); create_time, update_time (technical) |
| `interestProfile` | `member_interest_profile` (one row) | city_code, category_weights_json, last_event_at, create_time, update_time | member_id (owner); creator_weights_json (other person: its keys are other members' ids) |
| `supportTickets` | `cms_support_ticket` (only `member_id` = the member) | id, ticket_no, ticket_type, contact, order_no, content, status, create_time, update_time, source_ip (the address the ticket was sent from) | member_id (owner) |

| `activeSignIns` | Redis app sessions (not a table) | for each session of this member that is still signed in: loginTime, expireTime, ipaddr, loginLocation, browser, os | the session token and the member id (secret / owner); sessions of other members are never read into the file. If the session store cannot be read, the section says `"unavailable": true` and the rest of the copy is still written. |

### Own IP addresses and device text

The person's own address and device text are in the copy wherever the server stored them on a row of
theirs: `profile.login_ip`, `consents.ip_address`, `pageViews.ip_address` and `pageViews.user_agent`,
`supportTickets.source_ip`, and the address and device of each live session in `activeSignIns`.

Where sign-ins are stored for a member (searched in all mappers and migrations):

- `ums_member.login_time` and `ums_member.login_ip`: **only the newest sign-in** is kept, each new sign-in
  overwrites it. App sign-in updates `login_time`; no current code path writes a member's `login_ip`, so it
  is usually empty.
- Redis app sessions: one entry per signed-in device until it expires (`activeSignIns`).
- There is no sign-in history table for members. `sys_logininfor` and `sys_user.login_ip` hold **staff**
  sign-ins of the admin site only and are not read.

Still left out: anything that shows how abuse is detected (risk scores, rules, reasons of automatic
checks, internal flags, blocked or limited markers, staff notes such as `ums_member.mark`), and every
address or device text of another person or of staff. No listed table has a staff address column
today (`cms_support_ticket` has no staff answer columns at all). No listed table has a shared row where
it is unclear whose address it is, so nothing was left out for that reason. Two tables outside the copy
hold addresses: `fund_action_preflight.context_device` (a risk check before money actions, left out as
risk data) and `content_draft.updated_by_device` (draft bookkeeping, not in this first copy).

### Usage records in plain words

- **`usageEvents`**: things the app or mini-program reported while the person used it, one row each.
  `event_name` says what happened, for example `content_view` (opened a topic, activity or post),
  `content_like` / `content_favorite` / `content_share`, `search_submit` (searched), `checkout_open`,
  `pay_start`, `pay_cancel`, `pay_fail` (steps of buying), `play_start` / `route_finish` / `stage_enter` /
  `hint_open` (playing a route), `roam_start` / `roam_poi_found` / `roam_finish` (free walks),
  `community_post_open` (opened a post), `client_perf` (how fast a screen loaded). `source` is the app
  that sent it (`ios_app` or the mini-program), `page_path` the screen (only the path: everything from `?` or `#` on is cut when the copy is written, because a stored path can carry invite codes, share tokens or another member's id; the stored row is not changed), `biz_type` and `biz_id` what it was
  about (for example `topic` and the topic id), `city_code` the city chosen in the app,
  `properties_json` extra codes such as a share channel or a problem category (never free text or
  location; the server refuses those; any value in it that looks like a page path or web address is cut at `?` or `#` the same way), `occurred_at` when it happened. The same cut applies to paths inside `messagesSent.extra_json` (message cards). `pageViews` has no path column.
- **`pageViews`**: the server's own note that the person opened an activity detail page: `browse_type`
  (1 topic, 2 activity), `target_id` and `target_title` what was opened, `browse_time` when.
- **`interestProfile`**: what the recommendations learned from those records: `category_weights_json`
  gives a weight per kind of content, `city_code` the main city, `last_event_at` the latest record used.
- **`supportTickets`**: messages sent to customer service while signed in: number, type, the contact the
  person gave, an order number if given, the text, status (0 open, 1 in progress, 2 done) and times.
  Tickets sent as a guest are stored with member id 0 and cannot be matched to the person safely, so
  they are not in the copy. The table has no staff notes, staff names or answers today; if such a
  column is added, `PersonalDataCopyCatalogCoverageTest` fails until someone decides about it.
  Not to be confused with `tickets`, which are event tickets.

These sections are read in pages of 500 by `(member, id)` like the others and count towards the same
row and size limits; `biz_event_log` can be the largest section.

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
| `member_analytics_preference` | the person's usage-data choice | add after `master` is merged into this branch (the table comes with #469, which this branch does not have yet) |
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

## Joined accounts (#468, not built on here)

Draft #468 lets support join two accounts of one person; the closed account keeps some of its rows. The copy reads
by the signed-in member id only, so today a member whose accounts were joined would **not** get, from the closed
account (classification from #468's `member-columns.tsv` as of 2026-12-22):

| Copy section | Table | #468 | What stays on the closed account and is missing |
|---|---|---|---|
| `profile`, `signInMethods` | `ums_member` | closed | the closed account's own profile and which sign-in methods it had |
| `consents` | `consent_record` | STAY | every consent the closed account gave or withdrew |
| `messagesSent` | `im_message` | STAY | every message sent from the closed account |
| `reportsMade` | `community_report_case` | STAY | every report made from the closed account |
| `stamps`, `placesVisited`, `following`, `followers`, `clubs`, `points` | `roam_stamp`, `member_visited_poi`, `ums_member_follow`, `club_member`, `ums_member_points_detail` | MERGE | the duplicates (the same stamp, place, follow, club or once-only reward on both accounts) that stay behind |

Rows that #468 moves (posts, comments, reviews, tickets, orders, addresses, shop visits) are complete.

What the later step has to do, once #468 is merged:

1. Find every account closed into the signed-in one from #468's join record (not from anything the app sends).
2. Read each section for the surviving id **and** those closed ids, and mark each row with the account it is
   stored on (`sourceAccount: "current" | "joined"`), so the copy is complete and the person can tell them apart.
3. Add the closed account's profile and sign-in methods as their own section, masked like today.
4. Count those rows in the 200,000-row limit, and extend `PersonalDataCopyMySqlIT` with a joined pair.
5. The proof and the download stay with the surviving account; a closed account cannot sign in.
   (Whether account deletion must also clear the closed account's rows is a separate question for #468.)

## Read indexes

Each section is counted (`count(*) where <member> = ?`) and paged (`where <member> = ? and id > ? order by id
limit 500`). In the repository schema (base schema plus every migration) five of them have no index that starts
with the member column, so both read the whole table for every copy. `migration_20261222_personal_data_copy_indexes.sql`
adds `(member column, id)` online (`ALGORITHM=INPLACE, LOCK=NONE`), skips any that already exist (also under
another name with the same columns), and has undo steps in its header:

| Table | Section | New index | Existing indexes (none start with the member column) |
|---|---|---|---|
| `club_post` | `clubPosts` | `idx_club_post_author (author_member_id, id)` | `idx_club_post_club`, `idx_club_post_pinned` |
| `club_post_comment` | `clubPostComments` | `idx_club_post_comment_member (member_id, id)` | `idx_comment_post` |
| `ums_comment` | `reviews` | `idx_ums_comment_member (member_id, id)` | none; #458 adds `(owner_type, owner_id)`, a different index |
| `im_message` | `messagesSent` | `idx_im_message_sender (sender_id, id)` | `idx_conv`, `idx_receiver`, `uk_im_message_client (conversation_id, sender_id, …)` |
| `ums_member_follow` | `followers` | `idx_member_follow_target (follow_member_id, id)` | `uk_member_follow_pair (member_id, follow_member_id)`, used by `following` |

Neither #451 (club and club member) nor #458 adds any of these. `PersonalDataCopyIndexMySqlIT` runs `EXPLAIN` on the
real mapper statements before and after the migration on MySQL 8.0.45.

`usageEvents` and `supportTickets` have a member index already, but its second column is a time
(`biz_event_log.idx_biz_event_member_time (member_id, occurred_at)`,
`cms_support_ticket.idx_member_create (member_id, create_time)`), so paging by id has to read all of the
person's rows and sort them for every page. `migration_20261223_personal_data_copy_usage_indexes.sql` (a new
file; no existing migration is changed) adds `idx_biz_event_member_id (member_id, id)` and
`idx_support_ticket_member_id (member_id, id)` the same way. On MySQL 8.0.45 the optimizer still keeps
choosing the old index plus a sort for a large account even after the new one exists (it overestimates the
rows of the id range), so the two page queries name the index with `force index`, as some other mappers in
this repository do. `PersonalDataCopyUsageIndexMySqlIT` shows it on 40 members with 600 events each plus one
member with 5,600: before the migration the plain query uses `idx_biz_event_member_time` with
`Using filesort`; after it, the first and later pages use `idx_biz_event_member_id` as a range with no sort.
`tms_browse_record` already has `idx_member_id (member_id)` (InnoDB adds the id), and `member_interest_profile`
is keyed by `member_id`, so they need nothing.

**Order for switching on:** run both index migrations before setting `feature.flag.personalDataCopy` to
`true`. Without `idx_biz_event_member_id` and `idx_support_ticket_member_id` the two page queries are refused
by MySQL, so the download would fail. With the switch off (the default) nothing reads these tables.

## Storage

`member_data_copy_request` (migration `chengyinhub-admin/sql/migration_20261222_personal_data_copy.sql`,
undo steps in its header): member, random `request_no`, the client `requestId`, the SHA-256 of the session that
gave the proof (`proof_session_hash`), requested time, expiry, max downloads, download count, last download time.
Nothing about the content of the copy. Deleted on account deletion.
