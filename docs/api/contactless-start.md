# Starting a self-play route without contact details

A signed-in player can start a self-play route without giving a name or a phone number, if the order costs 0: the route is free, or the player's pass opens it. It is off until the server switch is on.

| Setting | Env | Default |
|---|---|---|
| `self-play.contactless.enabled` | `SELF_PLAY_CONTACTLESS_ENABLED` | off |

**Order of switching on:** switch this on first, then the Apple pass. While this switch is off, the Apple pass is offered to nobody (`APPLE_PASS_NOT_OPEN`), listed reviewers and testers included. Deliveries, restores, refunds and active passes do not depend on it.

## 1. Read: `POST /api/topic/info-to-user` (exists, gets three new fields)

| Field | Meaning |
|---|---|
| `platformPassCovered` | This member holds a pass that opens this route now. Always `false` for guests. `selfPlayPrice` keeps the normal price. |
| `platformPassIncluded` | A pass opens this route, whether or not this member has one: published, self-play, claimable, on the pass list. `false` when no pass channel is set up. |
| `contactlessStart` | This member can start now without name and phone: the switch is on and the order would cost 0. Always `false` for guests. |

- The fields come only from this call. Other calls that use the same object send `null`.
- They contain facts about the member. Do not put this answer into a shared cache.
- `contactlessStart` does not look at the quota or at a ticket the member already holds. `isSignUp` = 1 means the member already has a ticket and can just play.
- The server decides again when the order is made. `contactlessStart: true` is a hint, not a promise.

## 2. Start: `POST /api/registration/create` (exists, gets one new field)

```json
{ "ownerType": 1, "ownerId": 123, "payChannel": "APP", "contactless": true, "requestId": "<uuid>" }
```

- `realName` and `phone` are not needed. If they, or `email` / `address` / `addressId`, are sent, they are ignored and not stored.
- No `activity_host_data_sharing` consent is needed, because no contact detail is collected or shared. A phone number on the account is not needed either.
- `contactless` works only together with `ownerType: 1` and `payChannel: "APP"`. In any other combination it has no effect and all the normal rules apply.
- The answer is the normal one. The order is usable at once: the player can open and play the route with no further step.

| `code` | `errorCode` | Meaning |
|---|---|---|
| 409 | `SELF_PLAY_NOT_FREE` | The order would cost money, for example because the pass has just ended. No order was made. |
| 403 | `SELF_PLAY_CONTACTLESS_DISABLED` | The switch is off. |

All other refusals (sold out, route closed, shop closed, already holding a ticket) are the same as for the normal way.

**Repeating a request.** The same `requestId` gives the same order, also after the switch is turned off. If the app does not get an answer, it must send the same `requestId` again. A new `requestId` while the first order is not finished gets a 409, as today.

## 3. Without `contactless: true`
Nothing changes: same required fields, same consent, same messages.

## 4. Rules for the server
1. The price is decided once, inside the order transaction and under the route lock. There is no separate check before it.
2. Name and phone stay `NULL` in the order. No made-up value is written.
3. Hosts see the player by nickname, without contact details. The host lists must not fall back to the phone number of the account for such an order.
