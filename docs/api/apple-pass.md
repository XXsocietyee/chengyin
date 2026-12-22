# Passes sold through Apple: what the server and the app agree on

Two non-renewing passes, sold only in the US App Store. One pass per account; it is valid in every country. Everything is off until the server switch is on.

| Plan | Product ID | Days |
|---|---|---|
| `MONTH` | `com.chengyinhub.chengyinApp.pass.month` | 30 |
| `YEAR` | `com.chengyinhub.chengyinApp.pass.year` | 365 |

A product ID can never be used again once it is deleted, so do not try out other names. The IDs live in the server settings; the app takes them from the server.

## The idea
The app does not create an order first. It buys from Apple, then sends Apple's signed receipt to the server. The server checks it and gives the pass. The same call is used for a new purchase, an unfinished one and a restore. So there are no half-open orders, and a purchase that Apple approves days later (Ask to Buy) still arrives.

## 1. Read: `GET /api/platform-pass?storefront=USA` (exists, gets one new field)
Sign-in optional. `storefront` is Apple's three-letter country code. The old fields do not change.

```json
"apple": {
  "available": true,
  "reasonCode": null,
  "appAccountToken": "2f1c…",
  "products": [
    { "planCode": "MONTH", "productId": "…", "validDays": 30 },
    { "planCode": "YEAR",  "productId": "…", "validDays": 365 }
  ]
}
```
- `available` is false without the switch, without products, or for a country that is not on the server's list (only `USA`). Then `products` is empty.
- A second switch, `open`, decides who is offered a pass. While it is off, `available` is true only for a signed-in member on the server's sandbox list. Everyone else, guests too, gets false with `APPLE_PASS_NOT_OPEN` and no products.
- While `self-play.contactless.enabled` is off, nobody is offered a pass (`APPLE_PASS_NOT_OPEN`), listed members included: a member without a phone number could not start a route. See `contactless-start.md`.
- `appAccountToken` is a random UUID, fixed per member. It is sent only to a signed-in member.
- **No price here.** The app shows the price that Apple returns.
- The pass a member holds stays in `holding`, whoever sold it and in every country.

## 2. Deliver: `POST /api/platform-pass/apple/transactions` (new, sign-in needed)
Body: `{ "signedTransactionInfo": "<Apple's signed transaction>" }`

Sending the same transaction again always gives the same result. Answer:
```json
{ "state": "ACTIVE", "orderNo": "PPO…", "planCode": "MONTH", "validFrom": "…", "validTo": "…", "holding": { } }
```
| `state` | Meaning |
|---|---|
| `ACTIVE` | the pass is given, now or earlier |
| `EXPIRED` | given earlier, its time is over |
| `REVOKED` | Apple has refunded it |

After any of these three the app finishes the transaction. Refusals use the existing form (`code`, `msg`, `reasonCode`):

| `reasonCode` | `code` | What the app does |
|---|---|---|
| `APPLE_PASS_OTHER_ACCOUNT` | 409 | does not finish; says the pass belongs to another Chein account, never which one |
| `APPLE_TRANSACTION_INVALID` | 422 | does not finish; offers support |
| `APPLE_SANDBOX_NOT_ALLOWED` | 403 | does not finish; offers support |
| `APPLE_PASS_DISABLED` | 503 | does not finish; tries again later |
| `APPLE_TEMPORARY` | 503 | does not finish; tries again later |

## 3. Messages from Apple: one address for everything
Apple allows one address per app and environment. Today only creator goods have one (`/api/workshop/v2/apple-iap/notifications`). Use one address that looks at the product and passes the message on.
- `ONE_TIME_CHARGE`: give the pass, even if the app never called.
- `REFUND`, `REVOKE`: take the pass back at once, also when routes were claimed with it. No approval by hand. Later periods move forward, as for other refunds.
- `REFUND_REVERSED`: give the remaining time back.
- `TEST` and types we do not use: answer 200.
- Only a message that could not be stored or applied gets an error, so that Apple sends it again.

## 4. Rules for the server
1. **Product type** is `NON_RENEWING_SUBSCRIPTION`. The existing check accepts `NON_CONSUMABLE` only.
2. **Trust the signed transaction for the price.** Store Apple's price, currency and country. Never refuse a paid transaction because the price differs from a setting.
3. **Never write dollars into `price_fen`.** Reports add that column up as yuan. Store currency and amount apart, and keep Apple sales out of yuan totals.
4. **Test purchases must work on the live server.** Apple's reviewers buy in the sandbox with the live app. The existing check allows one environment only and would refuse them, and the review would fail. Accept `Sandbox` for a list of member numbers (reviewer account, testers), mark those orders as tests and keep them out of all sales figures. Refuse everyone else, because TestFlight purchases are free.
5. **One transaction belongs to one member for good.** The account code decides. A transaction without a code goes to the first signed-in member who sends it.
6. **Joined accounts:** when two accounts become one, the account code of the closed one points to the kept one. Otherwise a restore fails after linking a phone. A code alone does not count as data, so opening the pass page does not stop a join; a bought pass does.
7. **Second purchase:** the new period starts when the current one ends, as today.
8. Our own refund steps are closed for Apple orders. The app sends people to Apple's refund form.
9. Its own switch, off by default. A second switch, `open`, also off by default, offers the pass to everyone; Apple reviews the app before the first US route is published. Delivery, messages, refunds and `holding` do not look at `open`: a purchase that Apple has signed is always given. It must not open sales in the mini-program, and it works while the general pass switch is off: a member with an Apple pass sees `holding` and opens routes.

## 5. Rules for the app
1. Sell only if all are true: the country list in the app contains the storefront (only `USA`, on in Release), Apple's storefront is `USA`, the server says `available`, Apple returned the product, and the person is signed in as a player. In every other case: no price and no buy button.
2. China keeps "no purchase" exactly as it is.
3. Listen to Apple's transaction updates from app start. After sign-in, send unfinished transactions.
4. Finish a transaction only after the server's answer.
   In the automatic sending, skip a transaction whose account code is not the signed-in member's. Only "Restore purchases" may tell the person that a pass belongs to another account.
5. After paying, never offer to buy again while the server has not answered.
6. "Restore purchases" is always reachable on the pass page in the US.
7. Never mention other places to buy.
