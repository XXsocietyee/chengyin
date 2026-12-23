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
>
> **Contract changes on 2026-12-23 (content decisions).** Routes keep their names. Added or changed:
>
> 6. Every answer's `data` has `notice`: 文件包含个人信息，请妥善保管 / This file contains personal information. Keep it
>    safe. Show it on the download page; the file carries the same text.
> 7. A request that was never downloaded does not count towards "3 in 30 days". Asking again while an unused,
>    still valid request exists returns **that** request (same `requestNo`) instead of a second one. The fresh
>    proof is still required, and the request is then bound to the session that gave the new proof.
> 8. Big accounts are no longer refused (`DATA_COPY_TOO_LARGE` is not returned any more). When a file reaches
>    its row or size limit it stops and lists every missing section (`missingSections`), and gives
>    `continueFrom`. Send `continueFrom` back on `/download` to get the next part. Each part counts as one download.
>    A wrong `continueFrom` gets the new code `DATA_COPY_CONTINUE_INVALID` and uses no download.
> 9. File content: the member's own phone number is shown in full; provider ids, bank account numbers and payment
>    references show the last 4 characters, with one line `maskedValues` saying the full value is available on
>    request. Follows show only the other member's public nickname and the date (no ids). Reports no longer show
>    who was reported, or the moderators' summary. Messages show `conversation` ("其他用户 / another member", the
>    group's name, system or customer service) instead of the conversation id. 13 new sections, see the table.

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

Sending the same `requestId` again returns the same request without a new proof (for a lost answer).

Limits:

- At most 3 requests in 30 days, counting only requests that were downloaded at least once. A download that
  broke off and was given back does not count either.
- While an unused request (never downloaded, not expired) exists, a new request with a new `requestId` and a
  fresh proof returns that same request. It is then bound to the session of the new proof; the old session can
  no longer download it.
- Two requests that arrive at the same moment cannot both slip under these limits: the server locks the member's
  own `ums_member` row, then looks for an unused request, counts and inserts in one transaction, so they queue.

Answer (`data`, same shape for `/status`):

| field | meaning |
|---|---|
| `requestNo` | 32 hex characters; needed for `/download` |
| `state` | `READY`, `EXPIRED` (7 days passed) or `USED_UP` (3 downloads used) |
| `requestedAt`, `expiresAt` | times |
| `maxDownloads`, `downloadCount`, `downloadsLeft` | download counter |
| `downloadableHere` | `true` only in the signed-in session that gave the proof; elsewhere request a new copy |
| `notice` | the text for the download page: 文件包含个人信息，请妥善保管 / This file contains personal information. Keep it safe. |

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
{ "requestNo": "...", "continueFrom": { "section": "usageEvents", "afterId": 123456 } }
```

`continueFrom` is optional: leave it out for the first file. To get the rest of a file that stopped at a limit,
send the `continueFrom` object of that file unchanged.

Success: the body **is the file** (`Content-Type: application/json`,
`Content-Disposition: attachment; filename="chengyin-my-data-<date>.json"`, `Cache-Control: no-store`).
Failure: a normal JSON answer with `code` 500 and an `errorCode`. The app can tell them apart because
a failure always has `code` and `errorCode` at the top level, and the file always has `format`.

Checks, in this order; a refused download does not use up a download:
the request must belong to the signed-in member (another member's `requestNo` gets the same
`DATA_COPY_NOT_FOUND` as a made-up one), be the signed-in **session** that gave the proof
(`DATA_COPY_OTHER_SESSION`), not be expired, and have downloads left. A `continueFrom` must name a paged section
and a whole number from 0 (`DATA_COPY_CONTINUE_INVALID`, checked first). Then one download is taken atomically and
the file is streamed.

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
| `DATA_COPY_CONTINUE_INVALID` | `continueFrom` is not a section and id from a file; no download is used |
| `DATA_COPY_TOO_LARGE` | not returned any more (2026-12-23): a big account gets the copy in parts |
| `DATA_COPY_INTERRUPTED` | writing the file failed before anything was sent; the download was given back, try again |

The Apple codes are the deletion codes of #473 with `DEREGISTER_` replaced by `DATA_COPY_`, and the same messages.

Rate limits: `/request` and `/download` 5 per minute per member.

## The file

```json
{
  "format": "chengyin.personal-data-copy.v1",
  "generatedAt": "2026-12-22T18:00:00+08:00",
  "memberId": 123,
  "notice": "文件包含个人信息，请妥善保管 / This file contains personal information. Keep it safe.",
  "maskedValues": "如需完整信息，请联系客服 / Full value on request: contact customer service.",
  "sections": {
    "profile": { "description": "账号资料", "rows": [ { "id": 123, "nickname": "...", "...": "..." } ] },
    "signInMethods": { "description": "登录方式（第三方账号 id 脱敏）", "rows": [ { "method": "phone", "linked": true, "value": "13800138000" } ] },
    "...": {}
  },
  "complete": true
}
```

A file that reached a limit ends like this instead (nothing is cut off silently):

```json
  "sections": { "...": {}, "usageEvents": { "description": "...", "rows": [ "..." ], "partial": true } },
  "complete": false,
  "stoppedAtSection": "usageEvents",
  "continueFrom": { "section": "usageEvents", "afterId": 123456 },
  "missingSections": [
    { "section": "usageEvents", "description": "...", "rows": 250000, "partial": true },
    { "section": "pageViews", "description": "...", "rows": 12 },
    { "section": "activeSignIns", "description": "当前仍有效的登录" }
  ],
  "howToGetTheRest": "再下载一次并带上 continueFrom 即可拿到其余部分，每一部分计一次下载；下载次数用完时可以重新申请，或联系客服 / Download again with continueFrom to get the rest; each part counts as one download. If no downloads are left, request a new copy or contact customer service."
```

`missingSections` lists the section where the file stopped, every section after it, and `activeSignIns`; `rows` is
the number of rows that section has in total. The next part starts with `"continuedFrom": {...}` and that section,
and is never `complete: true` on its own (the earlier sections are in the earlier file). If the person runs out of
downloads, a new request or customer service can give the rest.

**`lastPart`** is in every file. `true` = the file reached the end of the copy: a whole copy in one file
(`complete: true`), or the last part of a continued download (`complete: false`, `continuedFrom` present, no
`missingSections`). `false` = more parts follow (`continueFrom` and `missingSections` present). Clients should
read `lastPart`, not `complete`, to know whether to ask for another part; a file without `lastPart` is cut off.

- Times are ISO-8601 with the +08:00 offset. Columns are the database column names.
- Each section is read in pages of 500 rows (by id), and written as it is read, so a big account never
  sits in memory. `walks` and `tracks` are read 20 rows at a time, because one row can hold a whole track.
  One file holds at most 200,000 rows and 64 MB; then it stops as shown above.
- Some JSON columns are not copied whole. Only listed keys are kept, so whatever a writer adds later stays out
  (see "JSON columns" below).
- The member's own phone number and real name are shown in full. WeChat and Apple ids, payment references and
  bank account numbers show only the last 4 characters; `maskedValues` says the full value is available on request.
- Withdrawal name, phone, bank and bank account are stored encrypted (`*_enc`); they are decrypted for the copy
  (older rows from before the encryption are read as stored). If a value cannot be decrypted, the field is `null`
  and a field `<name>_unreadable: true` says so.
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
| `signInMethods` | `ums_member` | phone (in full), wx_open_id, union_id, apple_id, app_open_id (linked + last 4) | — |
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
| `messagesSent` | `im_message` (only `sender_id` = the member) | id, `conversation` instead of conversation_id ("其他用户 / another member" for a one-to-one chat, the group's name for a team, hangout or club chat, or system / customer service), msg_type, content, extra_json, status, create_time, visible_at | sender_id (owner); receiver_id (other person); check_status, trace_id (internal); request_hash (hash); client_message_id (technical). Messages written by others are not read at all. |
| `clubs` | `club_member` | id, del_flag, club_id, role, status, join_time, join_message | member_id (owner); reviewer_member_id (other person); review_reason, reviewed_at (internal) |
| `following`, `followers` | `ums_member_follow` | create_time and the other member's **public nickname** only (the row id is used for paging and not written) | the member's own id (owner); the other member's id (other person); create_by, update_by (staff); update_time (technical) |
| `reportsMade` | `community_report_case` (only `reporter_member_id` = the member) | id, target_type (kind of target), reason_code, reason_label_snapshot, description (the person's own words), evidence_asset_ids_json, stage (state), estimated_resolve_at, create_time, update_time | reporter_member_id (owner); target_id (other person: who or what was reported); decision_summary (staff: written by moderators, may describe the reported person); anonymity_policy, policy_version, priority_snapshot, first_response_minutes_snapshot (internal); payload_hash (hash); request_id, version (technical) |
| `shopVisits` | `roam_shop_visit` | id, session_id, source_type, source_id, shop_name, visited_at | member_id (owner); claim_fingerprint (hash) |
| `placesVisited` | `member_visited_poi` | id, geo_key, poi_name, lat, lng, first_visit_time, poi_key | member_id (owner) |
| `usageEvents` | `biz_event_log` | id, event_name, source, page_path (path only), biz_type, biz_id, city_code, properties_json (paths cut), occurred_at | member_id (owner); anonymous_id, session_id, idempotency_key, actor_scope, create_time (technical) |
| `pageViews` | `tms_browse_record` | id, browse_type, target_id, target_title, browse_time, browse_duration, ip_address, user_agent (the person's own address and device text) | member_id (owner); create_by, update_by (staff); create_time, update_time (technical) |
| `interestProfile` | `member_interest_profile` (one row) | city_code, category_weights_json, last_event_at, create_time, update_time | member_id (owner); creator_weights_json (other person: its keys are other members' ids) |
| `supportTickets` | `cms_support_ticket` (only `member_id` = the member) | id, ticket_no, ticket_type, contact, order_no, content, status, create_time, update_time, source_ip (the address the ticket was sent from) | member_id (owner) |

| `walks` | `roam_session` | id, started_at, finished_at, distance_m, tiles_revealed, pois_found, xp_awarded, status, create_time, location_cleared_at, presence_visible, track_json (the walked track), last_lat, last_lng, last_report_at, finish_result_json (listed keys only) | member_id (owner); recall_sent_at, recall_attempts, recall_last_attempt_at, client_session_key (technical: reminder bookkeeping) |
| `tracks` | `track_draft` | id, name, polyline, distance_m, duration_s, waypoint_json (listed keys only), lit_blocks, status, created_at, updated_at, raw_oss_url (path only, no signature) | member_id (owner) |
| `timeCapsules` | `member_time_capsule` | id, body, photo_key, unlock_at_ms, created_at_ms, deleted | member_id (owner); payload_hash (hash); request_id (technical) |
| `withdrawals` | `ums_member_withdrawal` | id, del_flag, withdrawal_amount, service_fee, received_amount, status, create_time, audit_time, handle_time, realname, bank_name, mobilephone (decrypted, in full), bank_account (last 4), payout_reference (last 4) | member_id (owner); the `*_enc` and `*_mask` copies, pii_cipher_version, pii_migrated_at, request_id, pending_member_key, update_time (technical); request_fingerprint (hash); remark, create_by, update_by, audit_by, handle_by (staff) |
| `wechatWithdrawals` | `member_cash_withdraw` | id, del_flag, amount, status, fail_reason, create_time, submit_time, finish_time, audit_time, openid (last 4) | member_id (owner); out_batch_no, out_detail_no, transfer_batch_id, wechat_detail_id, channel_error_code, wechat_batch_status, last_query_time, balance_deduct_id, balance_refund_id, pending_member_key (technical); trace_id, frozen, frozen_reason, frozen_at (internal: blocking markers); manual_operator, manual_verifier, manual_note, audit_by, frozen_by (staff) |
| `balance` | `ums_member_balance_detail` | id, del_flag, current_balance, after_balance, change_balance, change_reason, event_type, event_id, change_type, create_time | member_id (owner); coop_settlement_payout_id, update_time (technical); create_by, update_by (staff) |
| `refunds` | `refund_application` | id, del_flag, refund_no, source_type, source_id, owner_type, paid_amount, refund_amount, status, reason (the person's own), reject_reason (the answer the person was shown), reviewed_at, payout_status, payout_method, payout_handled_at, create_time, update_time | member_id (owner); owner_id, merchant_id (other person: depending on `owner_type` the host's member number; activity refunds write the host's member number into `merchant_id` too); reviewer_id, payout_handler_id, payout_reviewer2_id, payout_reviewed2_at, payout_remark, payout_receipt_url, created_by_user_id (staff); platform_takeover_at (internal); adjustment_created, idempotency_key, payout_submission_state, payout_lease_token, payout_lease_owner, payout_lease_expires_at, fulfillment_sync_queue_at (technical) |
| `passOrders` | `platform_pass_order` | id, order_no, plan_id, plan_code, price_fen, valid_days, channel, status, paid_time, refund_no, refund_reason, refund_requested_time, refunded_time, cancel_time, create_time, delivery_status, coverage_snapshot, refund_terms_ref, refund_amount_fen, refund_source, review_status, review_apply_reason, review_decision, review_time, transaction_id (last 4) | member_id (owner); request_fingerprint, payment_fact_hash, refund_fact_hash (hash); request_id, payment_fact_id, refund_fact_id, xpay_env, xpay_product_id, xpay_offer_id, delivery_attempts, delivery_next_time, review_channel_receipt, update_time (technical); review_usage_facts (internal: evidence for the refund check); refund_requested_by, review_handler (staff) |
| `passes` | `platform_pass_membership` | id, order_id, valid_from, valid_to, status, create_time | member_id (owner); update_time (technical) |
| `workshopOrders` | `workshop_order` | id, order_no, version_id, amount_fen, currency, amount_milliunits, provider, state, license_status, paid_at, refund_no, refund_requested_at, refunded_at, revoked_at, revoke_reason, created_at, apple_transaction_id, apple_original_transaction_id (last 4) | buyer_id (owner); app_account_token (secret); request_hash, payment_fact_hash, refund_fact_hash, apple_fact_hash, apple_revocation_hash, version_review_hash (hash); request_id, payment_fact_id, refund_fact_id, refund_dispatch, apple_bundle_id, apple_environment, apple_product_id (technical) |
| `bundleOrders` | `explore_bundle_order` | id, registration_id, topic_id, activity_id, paid_amount, valid_from, valid_to, create_time | holder_member_id (owner); snapshot_json, settlement_rule_version, contract_version (internal: the business's contract and settlement terms); product_version, quota_version, policy_version, idempotency_key (technical); request_fingerprint (hash) |
| `productOrders` | `marketing_product_order` | id, order_no, product_id, product_revision, fulfillment_kind, original_order_id, pay_mode, quantity, unit_cash_price, unit_points_price, total_cash_amount, total_points_amount, currency, product_snapshot_json (listed keys only), status, primary_registration_id, primary_registration_no, registration_ids_json, fulfillment_state, paid_at, refunded_at, revoked_reason, create_time | member_id (owner); gift_recipient_member_id (other person); quote_sign, request_fingerprint (hash); quote_expires_at, payment_fact_type, payment_fact_id, request_id, update_time (technical) |
| `ticketEntitlements` | `registration_entitlement` (no member column: joined through the member's own `cms_registration` rows) | id, registration_id, chapter_id, topic_id, status, invalid_reason, redeemed_at, create_time, update_time | — |
| `activeSignIns` | Redis app sessions (not a table) | for each session of this member that is still signed in: loginTime, expireTime, ipaddr, loginLocation, browser, os | the session token and the member id (secret / owner); sessions of other members are never read into the file. If the session store cannot be read, the section says `"unavailable": true` and the rest of the copy is still written. |

### JSON columns

Each JSON column copied into the file was checked against the code that writes it:

| Column | Written by | In the copy |
|---|---|---|
| `roam_session.finish_result_json` | the walk result (`ApiRoamController`, finish) | only `finishedAt`, `distanceM`, `zone`, `tileXp`, `poiXp`, `totalXp`, `newTiles`, `newPois`, `tilesEver`, `medal`, `sessionShops`, `routeStory`; the nested `badgeDelivery` and `shopMedal` (delivery state) are left out |
| `track_draft.waypoint_json` | the app (stops of a recorded track; the server reads `name`, `lng`, `lat`, `photo`, `note`) | only those five keys of each stop; `photo` cut at `?` or `#` |
| `marketing_product_order.product_snapshot_json` | `MarketingProductPurchaseServiceImpl.snapshot` at purchase | only the product's public facts (`productId`, `productCode`, `productName`, `productKind`, `purchaseKind`, `exploreCapacity`, `revision`, `termsVersion`, `validityKind`, `validDays`, `fixedValidFrom`, `fixedValidTo`, `fulfillmentKind`, `quantity`, `seatCount`) and per item `topicId`, `topicTitle`, `contentRevision` |
| `platform_pass_order.coverage_snapshot` | `PlatformPassService.coverageSnapshot` | as stored: it is only `ALL` or `IDS:` with the covered topic ids (public topics), not JSON |
| `explore_bundle_order.snapshot_json` | `FreeExploreBundleServiceImpl` | left out: holds the business's contract and settlement rule |

A kept value is never a nested object. Anything that is not JSON, or has the wrong shape, is written as `null`
rather than as the stored text. Text that looks like a path or web address is cut at `?` or `#`.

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

Other people appear without any internal id: follows give the public nickname and date, reports the kind of
target, date, reason and state, and messages "another member" or the group's name.

### Personal data that is NOT in the copy yet

The decisions of 2026-12-23 are made; the first three groups (walks and tracks; withdrawals, balance and refunds;
other orders and passes) are built above. These tables hold data about the member and are **not** read by the
copy yet. They are to be added in this order, the same way (allow-list per column, paging by index, a new index
migration only where a table is read without one):

| Table(s) | What it is | Decided |
|---|---|---|
| `merchant_crm_marketing_consent`, `minor_guardian_authorization`, `member_spoiler_preference` | other choices and consents | add |
| `community_post_media`, `app_media_asset` | uploaded photos and media | add (links only) |
| `member_badge`, `member_collectible`, `member_growth`, `member_exp_earned` | achievements and growth | add |
| `community_post_member_action`, `cms_topic_like`, `cms_activity_like`, `club_post_like`, `ums_comment_like` | likes and bookmarks | add |
| `community_report_appeal`, `community_post_appeal` | appeals the member made | add |
| `im_conversation_member`, `play_team_member`, `celebration_board_member` | memberships in chats and teams | add, without other people's ids |
| `ums_member_identity` | publishers: real name and ID card number (encrypted) | add: real name in full, ID number masked with the "full value on request" line |
| `merchant_lead`, merchant and club host applications | members who are also merchants or hosts | add only what the person gave about themselves in the application (name, phone, address, ID data under the same rule); never sales, settlement or staff data of the business, never customers |
| `member_analytics_preference` | the person's usage-data choice | add after `master` is merged into this branch (the table comes with #469) |

Decided as not needed, because they are data of a business, not of the person:

| Table | What it is | Why it is left out |
|---|---|---|
| `coop_order` | cooperation and revenue-share orders between a publisher and a partner (`from_id`, `to_id`, share rate, fees, deposit, terms) | sales and settlement data of the business |
| `oms_ticket` | ticket types a publisher created for an activity (`member_id` is the creator: price, inventory, meeting point, refund rule) | the business's product set-up; the person's own tickets are in `tickets` |

### Compared with account deletion

`AccountDeregistrationServiceImpl.executeOne` touches these member tables:

| Table | Deletion does | In the copy |
|---|---|---|
| `ums_member` | anonymises | yes (`profile`, `signInMethods`) |
| `cms_registration` | removes personal fields, keeps the money facts | yes (`tickets`) |
| `oms_order` | removes receiver details, keeps the money facts | yes (`orders`) |
| `ums_member_withdrawal`, `member_cash_withdraw` | removes name, bank account, phone, openid | yes (`withdrawals`, `wechatWithdrawals`) |
| `merchant_lead` | removes phone, name, address | **no** (see above) |
| `community_post`, `community_post_revision`, `community_post_appeal`, governance content, outbox, media | prepares erasure, scrubs, orphans media | posts yes; revisions, appeals, media **no** |
| `community_post_comment` | anonymises | yes (`postComments`) |
| post and comment actions, mutes, notifications and preferences, governance state, command receipts, guideline acks, mentions | deletes | **no** (actions are listed above as "likes and bookmarks"; the rest is internal) |
| `ums_member_identity` | deletes | **no** (see above) |
| `ums_member_address` | deletes | yes (`addresses`) |
| roam hangouts | closes | **no** |
| sessions | revoked | n/a |
| `member_data_copy_request` | keeps the row without content: `member_id` becomes 0, the client `requestId` and the session hash are cleared; date, kind of proof, counts and whether it was downloaded stay (added here) | n/a (the record of this feature) |

Tables in the copy that deletion does **not** touch on this branch: `consent_record`, `ums_member_points_detail`,
`roam_stamp`, `club_post`, `club_post_comment`, `ums_comment`, `im_message`, `club_member`,
`ums_member_follow`, `community_report_case`, `roam_shop_visit`, `member_visited_poi`.

This table is older than `master`: `AccountFootprintEraser` on `master` covers more. It is updated after `master`
is merged into this branch, together with `AccountFootprintErasureScenarios` and `AccountDataInspector` for the
kept request record.

## Joined accounts (#468, not built on here)

**Joined accounts must be covered by the copy before accounts can be joined (#468).** Until then a joined
person's copy would miss the rows listed below.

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
4. Count those rows in the per-file limits, and extend `PersonalDataCopyMySqlIT` with a joined pair.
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

Sections added on 2026-12-23: `refund_application` has no index that starts with `member_id`, so
`migration_20261224_personal_data_copy_refund_index.sql` adds `idx_refund_application_member_id (member_id, id)`
the same way (undo steps in its header). It skips when an index on `(member_id)` or `(member_id, id)` already
exists under another name, so the page query does **not** name an index; `PersonalDataCopyMySqlIT` reads the
section with the migration's index and with an older same-shape index under another name. The others already
have a member index:
`roam_session.idx_member`, `track_draft.idx_member (member_id, status)`,
`member_time_capsule.idx_capsule_member_page`, `ums_member_withdrawal.idx_member_id`, `member_cash_withdraw.idx_cw_member`,
`ums_member_balance_detail.idx_member_id`, `platform_pass_order.idx_platform_pass_order_member`,
`platform_pass_membership.idx_platform_pass_membership_member`, `workshop_order.idx_workshop_licenses (buyer_id, id)`,
`explore_bundle_order.idx_bundle_order_holder`, `marketing_product_order.idx_marketing_order_member`;
`registration_entitlement` is read through the member's `cms_registration` rows (`idx_reg_member_request`) and its
`uk_entitlement (registration_id, chapter_id)`. None of these page queries names an index: index names differ
between databases, and a named index that is missing makes MySQL refuse the query. Where the optimizer picks a
member index whose second column is not the id (`track_draft`, `ums_member_balance_detail.idx_select`, the pass,
bundle and product orders), it sorts that person's own rows of the table for each page.

Only `usageEvents` and `supportTickets` name their index (see above), because the optimizer was shown to choose
badly there. So `migration_20261223_personal_data_copy_usage_indexes.sql` creates `idx_biz_event_member_id` and
`idx_support_ticket_member_id` **by name** and skips only when that exact name exists; an older index of the same
shape under another name does not stop it (that leaves one duplicate index). `PersonalDataCopyUsageIndexMySqlIT`
checks this case.

**Order for switching on:** run the three index migrations before setting `feature.flag.personalDataCopy` to
`true`. Without `idx_biz_event_member_id` and `idx_support_ticket_member_id` those two page queries are refused by
MySQL, so the download would fail; without the refund index the refund section reads the whole table. With the switch off (the default) nothing
reads these tables.

## Storage

`member_data_copy_request` (migration `chengyinhub-admin/sql/migration_20261222_personal_data_copy.sql`,
undo steps in its header): member, random `request_no`, the client `requestId`, the SHA-256 of the session that
gave the proof (`proof_session_hash`), the kind of proof (`proof_method`: `SMS`, `WECHAT`, `WECHAT_APP`, `APPLE`),
requested time, expiry, max downloads, download count, last download time. Nothing about the content of the copy.

On account deletion the row is kept without content, as the record that the request was answered: `member_id`
becomes 0, `client_request_id` and `proof_session_hash` are cleared; the dates, the kind of proof, the counts and
whether it was downloaded stay. Such rows are kept until **three years after the request**. Removing them then is
to be added to the retention job later; it is not part of this change.
