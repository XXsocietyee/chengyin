# Second content checker (text and pictures people write)

## Why it exists

Every text a person writes goes through `IWxContentSecurityService.checkText(content, openid)`.
That calls WeChat `msgSecCheck` v2. It needs the member's **mini-program** openid (`ums_member.wx_open_id`).
People who only use the iPhone app have none: Apple sign-in, phone sign-in, or WeChat inside the app (that one gives `app_open_id`).
WeChat also answers `61010` when the openid has not visited the mini-program in the last two hours.
For all of these, the server refused everything they wrote.

The second checker takes over **only** in these cases:

| Case | Without the second checker (today, and when it is off) | With the second checker on |
|---|---|---|
| openid missing or blank | `MSG_UNAVAILABLE` | second checker |
| WeChat errcode `40003` (invalid openid) | `MSG_UNAVAILABLE` | second checker |
| WeChat errcode `61010` (not active within 2 h) | `MSG_BUSY` | second checker |
| anything else | WeChat, unchanged | WeChat, unchanged |

The own sensitive-word library still runs first. When WeChat is switched off (`wx.sec-check.enabled=false`), text is still refused with `MSG_UNAVAILABLE`, and the second checker is not used.

## Results (unchanged contract)

| Second checker answer | `checkText` returns |
|---|---|
| `RiskLevel=none` or `low` | `null` (pass) |
| `RiskLevel=high` | `内容包含违规信息，请修改后重试` (same text as WeChat 87014) |
| `RiskLevel=medium` | `REVIEW_REQUIRED` |
| switched off / not configured / market not allowed / provider name unknown | the refusal from the table above (`MSG_UNAVAILABLE` or `MSG_BUSY`) |
| timeout, HTTP error, `Code`≠200, missing or unknown `RiskLevel`, daily maximum reached, Redis counter unavailable, text longer than `max-chunks` parts | `MSG_BUSY` |

Long texts are split at grapheme-cluster boundaries (`java.text.BreakIterator`). A part never cuts a surrogate pair or an emoji sequence, and no part is longer than 2000 UTF-16 units. If one part is a violation, the whole text is refused.

## Pictures

`submitMediaCheck` / `submitMediaCheckOne` (images only, `media_type=2`). This needs `enabled` **and** `images-enabled`.

- No openid, or WeChat `media_check_async` answers `61010` / `40003`: the picture goes to `ImageModeration` synchronously.
- The answer is fed into the **same** path as the WeChat callback. A trace `fallback-media:<uuid>` is registered in the MySQL inbox under the stable media identity, for example the object key `#v=<version>`, never the signed fetch URL. Then `handleMediaCheckResult` runs. The inbox claim gives "only once". The existing `isCurrentSubmittedMedia` check gives "right file, right version". When this runs inside a transaction, the result is applied only after commit.
- `none` and `low` count as pass, like a WeChat pass callback: no-op for most types, `APPROVED` for private media assets. `high` and `medium` count as risky, the same as the Round5C rule that WeChat `review` = risky.
- No answer (off, timeout, unknown, over limit) means nothing is registered. The picture stays exactly as today: not machine-checked, held or waiting for a person.
- Only pictures the server already accepts are fetched, and the server makes the fetch URL itself (see "Which addresses are fetched" below). Anything else is not sent and stays as today.
- Duplicates are not sent again: the verdict is cached under the stable identity (object key, and `#v=<version>` for a registered upload), not under the signed URL. A registered upload that is already `APPROVED` in its current version counts as checked and costs no call.
- Only private uploads (`AppMediaAssetService`, never public before `APPROVED`) also ask `canMachineCheckMedia`.

### Chat pictures (`POST /api/im/send`, `msg_type=2`)

Same switches: `enabled` **and** `images-enabled`, the market rule and the daily maximum. The WeChat master switch must be on too.

- People WeChat can check: unchanged. The message is stored as pending and the WeChat callback decides.
- WeChat gives no trace because there is no openid, or it answered `61010` / `40003`: `ImServiceImpl.send` asks `checkChatImageWithoutWechat`. The picture is checked synchronously, inside the send.
  - This happens after the blocked-account, blocked-pair, club, group and membership checks and after the `clientMessageId` look-up. Someone who may not write here never causes a call.
  - Only addresses from the upload chain go to the provider: `http(s)`, the own OSS bucket host, no port, no user info, no fragment, and an object key `upload/<32 hex>.(jpg|jpeg|png|gif)`. Signing query parameters are allowed. Anything else is refused with today's text, and nothing is sent.
- **Pass:** the message is stored exactly like a WeChat-pending picture, with the trace `fallback-media:<uuid>` and the inbox row. After commit, `handleMediaCheckResult(trace, false)` runs, which is the approved-callback path. That sets `visible_at`, adds the unread count, unhides a hidden private chat, and the preview follows. The response is returned after that, but its `checkStatus` still reads `0`; reading it again shows `1`.
- **Violation or review** (`high`, `medium`): stored the same way. After commit, `handleMediaCheckResult(trace, true)` blocks it (`status=2`, `check_status=2`), which is what a WeChat risky callback leaves. Nobody sees it, no unread count is added, and the preview stays empty. The sender gets `内容包含违规信息，请修改后重试`. A retry with the same `clientMessageId` gets `该消息未通过审核` (409) and is not checked again.
- **No answer** (timeout, HTTP error, unknown answer, daily maximum, Redis counter unavailable): `内容审核服务繁忙，请稍后重试`, the transaction rolls back and nothing is stored. The same `clientMessageId` can be sent again.
- **Off, not configured, market not allowed, address refused, or other WeChat errors:** exactly today's behaviour and text, with no call to the provider.
- The outside call runs inside `send()`'s transaction. At that point `send()` already holds the conversation row lock, the sender's member row lock and the `clientMessageId` lock. The WeChat call already ran at the same point. Worst case is about 4.6 s (connect 800 ms + read 1500 ms, twice). Other sends to the same conversation wait for that long.
- If applying the verdict after commit fails, the message stays pending. The recipient does not see it, the same as when a WeChat callback never arrives. An error line is logged for manual review.

Posts, stories, events, the recheck queue and the club-post picture outbox no longer depend on a mini-program openid for pictures when the picture switch is on: see the next section.

### Posts with pictures from members without an openid: check first, then publish

`canSubmitMedia(openid)` itself is unchanged: it is still true only when WeChat can take the picture. Where a place decided "WeChat cannot take it, so HOLD", it now first asks **one** method, `IWxContentSecurityService.checkPicturesWithoutWechat(memberId, pictures, openid)`:

| Answer | Meaning | What the place does |
|---|---|---|
| `PASS` | every picture passed, or is an upload already `APPROVED` in this version | the same as for a member WeChat can check |
| `RISKY` | at least one picture is `high` or `medium` (`medium` = review = risky, Round5C rule) | not public; the author gets that kind's existing refusal |
| `UNAVAILABLE` | switch off, checker not usable, address not accepted, more than 9 pictures, over a limit, no answer in time, called inside a transaction | exactly today's HOLD / retry |

Places that use it:

| Kind | Place | `PASS` | `RISKY` | `UNAVAILABLE` |
|---|---|---|---|---|
| Event (activity, publish-then-review) | `ContentSafetyGateImpl` step 3' | `PASS` | `BLOCK MEDIA_RISK`, caller says "活动内容包含违规信息，请修改后重试" | `HOLD MEDIA_UNCHECKED` as today |
| Story (topic) create / edit | `ApiTopicController.topicPictures`, before the topic is written | published directly | not saved, `400` "主题内容包含违规信息，请修改后重试" | saved, then held (`MEDIA_UNCHECKED`) as today |
| Anything waiting in the recheck queue only for its pictures (community post, activity, topic) | `ContentSafetyRecheckServiceImpl.check` | released (`APPROVED`), then the usual `submitMediaCheck` | rejected with `REASON_RISKY`, author notified as for any risky recheck | `MEDIA_UNCHECKABLE` retry as today |

The club-post picture outbox (`ClubPostMediaReviewServiceImpl`) is a second check after publishing; club-post pictures must already be `APPROVED` uploads. For a member without an openid it no longer marks the task `SUBMITTER_IDENTITY_UNAVAILABLE` when `canMachineCheckMedia` is true; it calls `submitMediaCheckOne` like for everyone, which counts the approved upload as checked (no call). While pictures are off, the task is marked exactly as today.

Comments, profile, club and merchant profile, template, stamp, hangout and NPC pictures do not go through these places. They are published and then sent with `submitMediaCheck` / `submitMediaCheckOne` (publish, then check), as before #480. The rules above about addresses, approved uploads and duplicates apply to them too.

Rules of the method:

- Members with an openid never reach it. With the switch off or the checker unusable it returns `UNAVAILABLE` at once: no request, no counter, no cache write, no log line.
- At most 9 different pictures per call. Two limits: at most `image-concurrency` (default 3) pictures of one publish at the same time, on one pool shared by the whole server, `image-server-concurrency` (default 16, at most 64) threads with a bounded queue. One total limit per publish (`image-batch-timeout-millis`, default 6000). What is not answered by then is no answer. Every provider call (and its retry) gets a connect and read timeout no longer than the time left for that publish, so a cancelled job gives its thread back quickly.
- It refuses to run while a database transaction is open (`TransactionSynchronizationManager.isActualTransactionActive()`), so no transaction or row lock is held during outside calls. The topic check runs in the controller before `createTopic` / `updateTopicByOwner`; the activity gate already runs before `publishActivity`; the recheck job has no transaction around `check`.
- Per-person daily counter: `content-check:fallback:person-images:<yyyyMMdd>:<memberId>`, default `person-daily-image-limit=100` pictures. Only pictures that are really sent count; cached and approved ones do not. Over it = `UNAVAILABLE` (held for a person). The global `daily-limit` still applies.
- A retry of the same request within `dedup-seconds` costs no call, and the later `submitMediaCheck` of the same request costs no call. With `dedup-seconds=0` both are checked again.

### Which addresses are fetched

Outside chat, the client never chooses what the provider downloads. A picture reference is accepted only if it is:

- `media-asset:<id>` of a registered `IMAGE` upload: fetch URL from `AppMediaAssetService.securityCheckFetchUrl`;
- `<object key>#v=<version>` of a registered upload, and the version is the current one;
- `upload/<32 hex>.(jpg|jpeg|png|gif|webp)`, either as a bare key or as an `http(s)` URL on this bucket's host (`FileOssUploadUtils.isChengyinPhotoAddress`), default port, no user info, no fragment. Any query string from the client is dropped; the server signs a new 5-minute URL for the key;
- a local `/profile/upload/yyyy/mm/dd/<name>.(jpg|jpeg|png|gif)` path, fetched from the configured public base URL.

Everything else (other hosts, other paths, other ports, videos, unknown ids) is not fetched.

Chat pictures keep their own, narrower rule (see "Chat pictures" above): only an `http(s)` URL on this bucket's host with key `upload/<32 hex>.(jpg|jpeg|png|gif)`, default port, no user info, no fragment. That URL is the one the upload chain produced and is sent as given, signing query included; bare keys, `media-asset:`, `#v=`, `webp` and `/profile/upload` paths are not accepted there.

## What is sent to the provider

- Text: `Service` (service code) and `ServiceParameters` = `{"content": <text part>, "dataId": <random UUID>}`.
- Picture: `Service` and `ServiceParameters` = `{"imageUrl": <fetch URL>, "dataId": <random UUID>}`.
- Never sent: the member id, phone, openid, nickname as its own field, location.
- The request is signed with the AccessKey (ACS3-HMAC-SHA256, done by the SDK). The secret itself is never sent; the AccessKey **ID** is part of the `Authorization` header, as with any Alibaba Cloud call.
- While `enabled=false`, nothing is sent. A test checks for zero requests.

## Settings (environment or configuration only, no values in the repo)

Prefix `chengyin.content-check.fallback`. `application.yml` maps each setting to an environment variable:

| Setting | Env var | Default |
|---|---|---|
| `enabled` | `CHENGYIN_CONTENT_CHECK_FALLBACK_ENABLED` | `false` |
| `images-enabled` | `CHENGYIN_CONTENT_CHECK_FALLBACK_IMAGES_ENABLED` | `false` |
| `provider` | `CHENGYIN_CONTENT_CHECK_FALLBACK_PROVIDER` | `aliyun` |
| `endpoint` (host only, no scheme) | `CHENGYIN_CONTENT_CHECK_FALLBACK_ENDPOINT` | empty, so the checker is unused |
| `region-id` | `CHENGYIN_CONTENT_CHECK_FALLBACK_REGION_ID` | empty, so the checker is unused |
| `deployment-region` | `CHENGYIN_CONTENT_CHECK_DEPLOYMENT_REGION` | empty, so the checker is unused |
| `allowed-regions` (comma list) | `CHENGYIN_CONTENT_CHECK_FALLBACK_ALLOWED_REGIONS` | empty, so the checker is unused |
| `daily-limit` | `CHENGYIN_CONTENT_CHECK_FALLBACK_DAILY_LIMIT` | `20000` |
| `access-key-id-env` | (name of the env var that holds the key id) | `CHENGYIN_CONTENT_CHECK_ACCESS_KEY_ID` |
| `access-key-secret-env` | (name of the env var that holds the secret) | `CHENGYIN_CONTENT_CHECK_ACCESS_KEY_SECRET` |
| `text-service` | (yml/args only) | `comment_detection_pro` |
| `image-service` | (yml/args only) | `baselineCheck` |
| `connect-timeout-millis` / `read-timeout-millis` | (yml/args only) | `800` / `1500` |
| `max-retries` | (yml/args only; capped at 1) | `1` |
| `dedup-seconds` | (yml/args only) | `300` |
| `max-chunks` | (yml/args only) | `20` |
| `person-daily-image-limit` | (yml/args only) | `100` pictures per member and day |
| `image-concurrency` | (yml/args only) | `3` |
| `image-server-concurrency` | (yml/args only; capped at 64) | `16` |
| `image-batch-timeout-millis` | (yml/args only) | `6000` |

Plain `http` is used only for a loopback endpoint (`127.0.0.1:` / `localhost:`, for the local fake in tests). Every other endpoint uses `https`.

### Market rule

The repository has no market or country for a member. `ums_member` only has `area_id`, a city or area, and nothing in the code derives a market from it. The rule is therefore global for now: the checker is used only when `deployment-region` is in `allowed-regions`. To keep the US out, leave `US` out of the list, or run that deployment with `deployment-region=US`. A per-member market can replace `deployment-region` later without touching the call sites.

## Cost and rate protection

- Daily counter in Redis: `content-check:fallback:calls:<provider>:<yyyyMMdd Asia/Shanghai>`. Every attempt counts, retries included. Over `daily-limit` the result is `MSG_BUSY`, and one `ERROR` line `[内容安全告警] 第二通道当日调用已达上限` is written. If Redis is unavailable, or `daily-limit<=0`, the checker fails closed.
- Same text within `dedup-seconds`: key `content-check:fallback:dedup:<provider>:text:<sha256>`. The value is the verdict only. The text is not stored, and nothing is sent a second time. `checkText` has no member id, so this is per text for **all** members. That is stricter than per member.
- At most one retry, and only on timeout, network error or HTTP 5xx.
- Pictures: verdict cache `content-check:fallback:dedup:<provider>:image-id:<sha256 of the stable identity>`, verdict only. Per-member picture counter, see "Posts with pictures" above.

## Counting and logs

- Counter per provider and outcome: `content-check:stats:<yyyyMMdd>:<provider>:<outcome>`, kept for 8 days. Providers are `wechat`, `aliyun` and `none`. `none:unavailable` counts texts refused because no checker was available. Outcomes are `pass`, `violation`, `review`, `error`, `limit`, `too-long`, `unavailable`, and `image-*` for pictures.
- Log lines carry only provider, outcome, reason (`NO_OPENID`, `WX_61010`, `WX_40003`) and exception class name. They never carry the text, the picture URL, the openid or keys, and a test asserts this.

## Alibaba Cloud API facts relied on

The first version was written without access to the provider's documentation. The rows marked **docs** were checked on 2026-12-22 against the provider's own pages; the others still carry their original source.

| Fact | Value | Source |
|---|---|---|
| Product / API version | Content Moderation (Green), `2022-03-02` (SDK package `green-20220302`) | search snippets of the official SDK pages |
| Text action | `TextModerationPlus` (Text Moderation 2.0 PLUS / "enhanced plus") | search snippets |
| Text limit per call | 2000 characters (the English TextModerationPlus reference). An older multilingual service page says 600, so the limit depends on the edition. | search snippets |
| Text result | `Data.RiskLevel` ∈ `high`, `medium`, `low`, `none`. Handling: `high` act at once, `medium` manual review, `low` act only when high recall is needed, otherwise treat as no risk | **docs**, [Text moderation enhanced plus](https://help.aliyun.com/en/document_detail/2684669.html) (the page of the LLM services) |
| Image action | `ImageModeration` (Image Moderation 2.0 synchronous API) | search snippets |
| Image result | `Data.RiskLevel` ∈ `high`, `medium`, `low`, `none`, the highest label wins. `Data.Result[]` has `Label`, `Confidence`, `Description`, `RiskLevel`. Automate on `Label`/`RiskLevel`, never on `Description`. | search snippets |
| Endpoints | `green-cip.<region>.aliyuncs.com`. Shanghai, Beijing, Hangzhou, Shenzhen and others exist, with public and VPC variants. Shanghai is `green-cip.cn-shanghai.aliyuncs.com`, or `green-cip-vpc.cn-shanghai.aliyuncs.com` from inside the same VPC. | **docs**, [Text moderation enhanced plus](https://help.aliyun.com/en/document_detail/2684669.html) |
| Rate | 50 requests per second per user on the LLM services page; only HTTP 200 responses are billed | **docs**, [Text moderation enhanced plus](https://help.aliyun.com/en/document_detail/2684669.html) (not confirmed for `comment_detection_pro`) |
| Text service code | `comment_detection_pro`; `chat_detection_pro` and `nickname_detection_pro` exist too | **docs**, [TextModerationPlus](https://www.alibabacloud.com/help/en/content-moderation/latest/api-green-2022-03-02-textmoderationplus), configurable |
| Image service code | `baselineCheck` | **docs**, [image moderation](https://help.aliyun.com/en/document_detail/2862201.html), configurable |
| Request parameters | `Service`, `ServiceParameters` (JSON string). Text: `content`, `dataId`. Image: `imageUrl`, `dataId`. | `Service`, `ServiceParameters` and `content`: **docs**, [TextModerationPlus](https://www.alibabacloud.com/help/en/content-moderation/latest/api-green-2022-03-02-textmoderationplus). The image fields: **from memory** |
| Success code | body `Code` = `200` | **docs**, [TextModerationPlus](https://www.alibabacloud.com/help/en/content-moderation/latest/api-green-2022-03-02-textmoderationplus) |
| Signing | the SDK's ACS3-HMAC-SHA256 signature; action and version travel in `x-acs-action` / `x-acs-version` headers | **observed** in this repo's tests against the local fake |

Before switching on, check two things in the Alibaba Cloud console or OpenAPI Explorer: the image request fields, and that `comment_detection_pro` accepts 2000 characters in one call.

## Client

The provider reuses `com.aliyun.teaopenapi.Client#callApi` (tea-openapi 0.3.4) and its signing. These classes come in with the existing SMS dependency `com.aliyun:dysmsapi20170525:3.0.0`. **No new dependency.**
