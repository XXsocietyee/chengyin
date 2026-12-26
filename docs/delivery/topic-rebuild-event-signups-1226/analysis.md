# Rebuild rule with a way out: analysis only

**Status: not implemented.** I could not build a strict and reliable comparison between the play the editor sends and the stored play with a moderate change. This page gives the reasons and the options. It changes no code.

Base: master `0017133c`. Rule reused for reference: `ade4d13b` (branch `fix/topic-rule-event-signups-1226`, reverted there by `2462e54a`).

## The problem (unchanged)

`CmsTopicServiceImpl.rebuildTopicContent` deletes and re-creates chapters and stops, so stop ids and check-in codes change. Its money check `assertTopicDeletable` counts only sign-ups on the play itself (`owner_type = 1`). Sign-ups on the play's dated events (`cms_activity.topic_id`, `owner_type = 2`) are not counted. A refused play whose events have sold tickets can still be rebuilt.

`ade4d13b` adds `assertNoLiveEventSignupsBeforeRebuild` and `CmsRegistrationMapper.countLiveTopicEventRegistrations(topicId, now)`. These count status 0, 1 and 2 on events that are not deleted, not cancelled and not over. On its own, this rule leaves the author no way to fix even a title. The goal was to add a way out: when only these sign-ups block the save, and the route, dates and tickets sent equal the stored ones, save only the `applyWhitelistEdit` fields.

## Why the comparison is not reliable today

A safe "same" answer must cover **every** non-whitelist field in the request. If a field is skipped, a change to it is silently dropped while the author is told "saved". `applyWhitelistEdit` refuses rather than ignores on purpose, to avoid exactly that.

The request (`TopicUpdateDTO` → `TopicCreateDTO`, `ChapterDTO`, `NodeDTO`, `ChapterBlockDTO` and its nested types, `ActivityTicketRequest`) has well over a hundred fields. Its shape is not the stored shape, and only tickets have existing comparison code.

### Can be compared with existing code

| Area | Existing code | Limit |
| --- | --- | --- |
| Tickets: id, name, price, start, end, stock | `topicTicketPairingKey`, `ticketsDifferOnlyInPrice` (`CmsTopicServiceImpl`) | Both compare only these keys. |

### Cannot be compared without new two-sided normalising code

| Area | Why |
| --- | --- |
| Ticket `description` | `OmsTicket` has no description column. A sent ticket with a description can never be shown equal (see the note in `ApiTopicController.savedReviewTexts`). |
| Ticket `mode`, `adultCount`, `childCount`, `minPeople`, `signupDeadline` | `saveTickets` replaces `mode` with the product type's value and fills adult and child defaults. `minPeople` and `signupDeadline` are no longer written. A sent value and a stored value differ for reasons other than an edit. |
| Chapter `blocks` (v2 editor) | They are sent with `nodeIndex` and stored by `compileChapterFlow` as materialised blocks that carry new `nodeId`s (`TopicContentGraphAuthoringServiceImpl` `materializeBlocks`). The legacy path clears `blocks_json`. On the read side, `ChapterBlockReadSupport.resolve` builds blocks for chapters that have none stored. No code maps a request block list and a stored one to one shape. |
| Stops (nodes) | During a rebuild the server, not the request, supplies the hidden state, unlocks, template bindings, alternatives and runtime bindings. They are re-applied through the old→new id maps (`restoreHiddenNodes`, `restoreNodeUnlocks`, `remapRebuiltTemplateNodes`, `copyRebuiltNodeAlternatives`, `persistRebuiltRuntimeBindings`). Coordinates come in as strings. Nothing has been checked to round-trip from the edit-detail readback to a sent request. |
| Route graph, story | `routeGraphJson` and `journeyStory` refer to node and chapter ids. They are rewritten through the id maps and a version CAS (`saveRouteDefinition`, `persistJourneyStoryAfterChapterRebuild`). Comparing them means comparing references, not text. |
| Topic-level rule JSON | `completeRuleJson` is normalised with the stop count and product type. Other fields have their own normalisers: `journeyRules` (validator), `themeRuntimeConfig` (`withoutClientBindings`), `look` (`normalizeForCreator`) and `castConfig` (`normalize`). Each needs the same normaliser on both sides, plus a rule for a missing value. |
| Derived topic columns | `publishMode` defaults to `pro`. `xpBudget` defaults to 3000. `selfPlay` is forced to 0 unless the play is orienteering with a price. `openClubPool`, `merchantStatus` and `clubId` are resolved on the server. Team config is normalised. |
| Dates | `startDate`, `endDate`, `saleEndAt` and `recruitDeadline` are `Date` values in milliseconds against stored values. `defaultClubSaleEnd` and `fillMerchantSignUpWindow` derive dates on the server. A missing date means "keep" for topic columns, while a missing child collection means "clear". That rule differs per field. |

### A trial rebuild is not safe either

Another approach would run the full rebuild under a savepoint, compare the stored snapshots before and after, and roll back. The rebuild calls more than ten collaborators, among them the audit task submit, XP budget allocation, the self-host activity refresh and the review snapshots. I have not checked that each of them keeps its effects inside the transaction. Rolling back a savepoint does not undo after-commit hooks or cache writes.

## What a reliable comparison would need

1. One "authored content" projection with two producers: one from the request and one from the stored rows. Both would apply the same normalisers, with ids taken from the request (old ids) and the stored rows.
2. A field-coverage test. It would use reflection over the request classes and fail when a field is neither whitelisted nor covered by the projection, so new fields cannot slip through.
3. Round-trip tests for each product type and for the legacy and v2 editors: edit-detail readback → editor-shaped request → projection equal.

This is a new support component with its own test suite, not a moderate change to `rebuildTopicContent`.

## Option that needs no comparison (for decision)

The editor already strips dates, chapters and tickets from the request when `edit-detail` returns `editScope = WHITELIST`. See `chengyinhub-xcx/tests/unit/fabu-edit-existing-topic.test.js`, test "editScope=WHITELIST". `applyWhitelistEdit` already refuses a request that still carries them.

So the way out could be:

- the server reports `WHITELIST` for a draft, pending or refused play while `countLiveTopicEventRegistrations > 0`;
- `updateTopicByOwnerInternal` takes the `applyWhitelistEdit` path for such a play, then sends it to review again as a corrected play is sent today;
- a request that carries a route, dates or tickets is refused by the existing locked-field check, and nothing is written.

This avoids comparing structures entirely. It does change the edit-window rule (`TopicEditWindow`) and the review hand-off for refused plays. Both are owner decisions under AGENTS.md, so it is not done here.

## Not changed

No code, SQL, migration, switch, AI flag or default. Deleting a play is unchanged. Nothing in `dice/*` or `feat/dice-run`.
