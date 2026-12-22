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
- `canSubmitMedia` is unchanged, so publish-then-review gates still HOLD posts with pictures from members without an openid. Only private uploads (`AppMediaAssetService`, never public before `APPROVED`) now also ask `canMachineCheckMedia`.
- Not covered: IM chat pictures. `ImServiceImpl` calls the bare `checkMediaAsync` and waits for a WeChat callback, so pictures from app-only members are still refused there.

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

Plain `http` is used only for a loopback endpoint (`127.0.0.1:` / `localhost:`, for the local fake in tests). Every other endpoint uses `https`.

### Market rule

The repository has no market or country for a member. `ums_member` only has `area_id`, a city or area, and nothing in the code derives a market from it. The rule is therefore global for now: the checker is used only when `deployment-region` is in `allowed-regions`. To keep the US out, leave `US` out of the list, or run that deployment with `deployment-region=US`. A per-member market can replace `deployment-region` later without touching the call sites.

## Cost and rate protection

- Daily counter in Redis: `content-check:fallback:calls:<provider>:<yyyyMMdd Asia/Shanghai>`. Every attempt counts, retries included. Over `daily-limit` the result is `MSG_BUSY`, and one `ERROR` line `[内容安全告警] 第二通道当日调用已达上限` is written. If Redis is unavailable, or `daily-limit<=0`, the checker fails closed.
- Same text within `dedup-seconds`: key `content-check:fallback:dedup:<provider>:text:<sha256>`. The value is the verdict only. The text is not stored, and nothing is sent a second time. `checkText` has no member id, so this is per text for **all** members. That is stricter than per member.
- At most one retry, and only on timeout, network error or HTTP 5xx.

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
