# Trusted publisher (priced self-play city orienteering)

The company's own publisher can put a priced self-play city orienteering route on sale from the phone.
The two commercial reviews (project review, sale review) are still created. When every condition below holds, they are approved automatically.
**The list is empty by default. With an empty list nothing changes.**

## Setting

| Property | Environment variable | Default |
|---|---|---|
| `chengyin.trusted-publishers.member-ids` | `CHENGYIN_TRUSTED_PUBLISHER_MEMBER_IDS` | empty (off) |

- Comma-separated member numbers (`ums_member.id`), for example `101,202`. Never put real numbers in the repo.
- Any entry that is not a positive whole number (empty item, `0`, `-5`, `12a`, `1.5`) stops the server start. The message names the position only (`… 第 2 项不是正整数会员号`), not the value.
- The start log prints only the count: `trusted publishers: N entries`.

**Switch off:** remove the variable or set it empty, then restart. Routes already on sale stay on sale. New publications go back to the hand review.

## When the approval is automatic

All must be true, both at publish and at price confirmation. Otherwise the hand review stays exactly as today:

1. The person who acts (the logged-in member) is on the list.
2. The same person owns the route (`cms_topic.member_id`). An employee acting for a shop (`scope=merchant`) does not count.
3. Product type is city orienteering (`product_type=1`).
4. Self-play is on and its price is above 0.
5. No merchant: not in the merchant pool (`merchant_status=1`) and no merchant supply offer.
6. No club other than the publisher's own: no foreign `club_id`, no open club pool, no club application. The publisher's own club (owned by the publisher, publisher is an active club leader) is allowed. `finalizeForSale` already accepts exactly this club as the organizer (P-01).
7. No cooperation: no cooperation invite, no effective cooperation order.
8. No recruiting: no recruiting deadline, no chapter open for recruiting.
9. No paid event tickets (topic tickets with a price above 0, for example a guided ticket).
10. No content-safety hold, no open report, no text marked for a check (`review_flag=1`, or an open spot check / recheck / relist task).

Not changed: real-name registration, price floor, fee rules, sale dates, content checks, limits, and `finalizeForSale` with everything it checks.
The content review after publishing (`TOPIC`, "public first, checked later") stays open for the web admin and is never approved automatically.

## Calls the app makes, in order

### 1. Publish

`POST /api/topic/publish-draft` (or `POST /api/topic/v2/create` / `/api/topic/create` without `saveDraft`). The request is unchanged.

The project review is created as today. In a second transaction right after, it is approved when the conditions hold. The route is then in `PRICING` (lifecycle 2).

Answer when it was approved automatically:

| Publish mode | `data` |
|---|---|
| pro (`publish-draft`, `v2/create`) | the usual `TopicBundleSubmitResultVO`, with `publicationStatus` / `commercialAwaitingReview` / `commercialNextStep` / `saleOpen` re-read after the approval |
| simple (`publish-draft`) | `{ "topicId": …, "publicationStatus": {…} }` (today this answer has no `data`) |
| `v1 /create` | unchanged (`data` = topicId). Read `GET /api/topic/publish-status?topicId=…` |

In every other case the answer is byte-for-byte today's answer.
`publicationStatus.sale.onSale=false` and `awaitingReview=true` mean "not on sale yet, confirm the price next".

### 2. Confirm the price

`POST /api/topic/pricing/confirm` with `{ "topicId": …, "selfPrice": 29.00 }`. Do not send `guidedPrice` or `ticketPrices`: a guided ticket is a paid event ticket and sends the route to the hand review.

The price is locked as today (`confirmPrice`), then the sale review is submitted as today. In a third transaction the sale review is approved and `finalizeForSale` runs.

| Result | `msg` | `data` |
|---|---|---|
| on sale | `终价已确认，已开售` | `{ "topicId", "lifecycle": 3, "publicationStatus": { "sale": { "onSale": true, … } } }` |
| waiting for hand review | today's text (`终价已确认，已提交开售审核，审核通过后开售`) | none (as today) |

**Same request again** (double tap, second device, lost answer): the route is already on sale through this path and `selfPrice` equals the price on sale. The answer is the same `终价已确认，已开售` with the same `data`. Nothing is locked or opened a second time.

### 3. Read the state any time

`GET /api/topic/publish-status?topicId=…` returns the same `publicationStatus` (`sale.onSale`, `sale.awaitingReview`, `sale.nextStep`).

## Failure and concurrency

- Each automatic step is its own transaction. The approval, the timeline record and the lifecycle change happen together or not at all. If anything fails (for example a sale check in `finalizeForSale`), it all rolls back, the review task stays pending and the hand review is open as today. The publish or price lock that came before it is kept.
- The step locks the open publication review tasks, then the route row: the same order as the web admin review. Two taps or two devices run one after the other. The second one finds no pending task and does nothing. There is one sale.

## What the web admin sees

- Both review tasks are shown as **approved**. Their timeline has an `APPROVE` record with `reason_code=TRUSTED_PUBLISHER` and `operator_id` = the acting member.
- To find them: `select t.* from audit_task t join audit_record r on r.task_id=t.id where r.reason_code='TRUSTED_PUBLISHER'`.

## How to take a route down

This change adds no new way and removes none. Use today's ways:

- **Pro routes:** the content review (`TOPIC`) is still open. Reject it in the audit workbench (`POST /business/audit/review`, `status=2`). The route goes offline.
- **Any route:** file a report in the workbench and uphold it (`举报成立`). It is taken down through the same moderation path.
- **The author:** host cancel (`POST /api/topic/cancel`) with today's refund rules.

## Changing a route that is on sale

Same rules as for everybody. From `SELLING` on, the price and structure are frozen (`TopicEditWindow.SELLING_FROZEN`). Text edits go to the normal content review, never approved automatically. No new commercial review is created for a route on sale, so nothing is approved automatically there. A route still in `PRICING` can be re-confirmed; the conditions are checked again each time.
