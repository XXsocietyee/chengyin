You build the SERVER side of starting a self-play route without contact details. Java backend, repo XXsocietyee/chengyin. The app side is built at the same time by another agent, from the same agreement.

WHY: version 1.0 also opens in the US. US players sign in with Apple and have no Chinese phone number. Today nobody can start a self-play route without a name and a mainland mobile number, so a US player who buys a pass could not play. In the App Store build the sign-up notice has no address either, which closes the current way for everyone. This task adds a start that collects nothing.

BRANCH: create `feature/pass-route-start-1222` from `feature/apple-pass-1222` (draft PR #505, which sells passes through Apple; its agent may still push, so merge that branch into yours before you finish). You are allowed to push `feature/pass-route-start-1222` only. The draft pull request goes to `feature/apple-pass-1222` as its base, so the difference stays small.

THE AGREEMENT (both sides build from it; do not change a name silently, write problems in the PR under 'Questions')
1. `POST /api/topic/info-to-user` gets three new fields:
   - `platformPassCovered` (boolean): the signed-in member holds a pass that opens this route now. Always false for guests. `selfPlayPrice` keeps the normal price.
   - `platformPassIncluded` (boolean): a pass opens this route, whether or not this member has one. Same rule as the real coverage check (published, self-play, claimable, on the pass list). False when no pass channel is set up.
   - `contactlessStart` (boolean): this member can start the route now without name and phone, because the server switch is on and the order would cost 0 (free route, or covered by the member's pass). False for guests.
2. `POST /api/registration/create` with `ownerType: 1`, `payChannel: "APP"` and the new optional field `contactless: true`:
   - `realName` and `phone` are not needed. If they are sent, they are ignored and not stored.
   - No `activity_host_data_sharing` consent is needed, because no contact detail is collected or shared.
   - Allowed only if the order costs 0. Otherwise no order is created: `code` 409, `errorCode` `SELF_PLAY_NOT_FREE`.
   - Switch off: `code` 403, `errorCode` `SELF_PLAY_CONTACTLESS_DISABLED`.
   - `requestId` works as today: the same request again gives the same order.
   - After the answer the order is usable at once: the member can open and play the route with no further step.
3. Without `contactless: true` nothing changes for anyone: same required fields, same consent, same messages.

READ FIRST: docs/api/apple-pass.md; ApiTopicController `info-to-user` and TopicInfoVO; ApiRegistrationController (create, the consent check around SIGNUP_DATA_SHARING_DOC, the answer for orders of 0); RegistrationRequest (realName and phone are @NotBlank); CmsRegistrationServiceImpl.createSelfPlayPassInternal, platformPassCoverage, projectPassCoverage; PlatformPassService.coverage / coveredTopics / claimableTopics; what turns an order of 0 into a usable ticket; every reader of the phone and name of a self-play order (host lists, exports, CRM, SMS and WeChat reminders, refunds, account closing, account joining in #455).

BUILD
1. The three fields. Keep the detail page as fast as it is: at most one extra query for a signed-in member, none for a guest beyond what the rule needs. Never put a member's own fields into a shared cache.
2. The contactless create behind a new switch, default off (`self-play.contactless.enabled`, env SELF_PLAY_CONTACTLESS_ENABLED). The price is decided once, inside the existing transaction and lock: if the pass ended a second ago, the result is SELF_PLAY_NOT_FREE and no order row.
3. Every reader of name and phone copes with an order that has neither. Hosts see the player without contact details. No reminder is sent to an empty number, and nothing fails.
4. If a column does not allow an empty value, prefer the smallest safe change and explain it. A new migration only if there is no other way; idempotent, with a rollback note, in the style of the newest ones.
5. Write the agreement as `docs/api/contactless-start.md`.

TESTS: unit tests and a MySQL integration test in the style of the existing ones. Cover: free route; route covered by a WeChat pass and by an Apple pass; not covered; pass ended; switch off; guest; same requestId twice; two at once; quota full; name and phone sent but not stored; the old way unchanged including its consent check; the order can be played; a host list and an export with such an order; account closing with such an order. Run what can run here and write the real output in the PR.

RULES
- Push early: a first commit within your first 15 minutes, then often. Every commit message contains [skip ci].
- DRAFT pull request, title starting with [WIP]. Do not merge anything, do not run migrations or clean-up scripts against any real database, do not switch anything on.
- The repo is public: no secrets, no personal data, no real member ids, no prices, no remarks about open legal points.
- Do not touch chengyinhub-xcx. Do not register new classes in the architecture owner files; say in the PR which classes are new. The backend lead does that step at the end.
- If an open PR already does part of this, say so and do not do it twice.
- Commit trailer: Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>. The PR text ends with: 🤖 Generated with [Claude Code](https://claude.com/claude-code)
- PR text: short, plain English. What it does, tests with results, settings (names only), questions, what is not done.
