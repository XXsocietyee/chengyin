# Local time zone on events, orders and tickets (plan)

Status: plan only. No code, script or switch changes in this PR. Read against master `cda53de87`.

## Goal

For a route or event outside China, every answer that carries a time also names the place's zone as an IANA id
(for example `America/Los_Angeles`), so the App shows the local time of the place, not of the phone.

## What exists today

- `cms_activity.timezone` (script `migration_20261222_club_event_timezone.sql`) and `club_event_series.timezone`.
- `ClubEventZone`: one place for the rules. Event zone first, then series zone, then none. Accepts region names only, refuses offsets.
- `feature.flag.clubEventTimezone`, off by default. It controls writing a zone.
- Club calendar, feed, replies, check-in and reminder texts already read the zone.

## What is missing

| Area | Today |
|---|---|
| Single events without a club | `CmsActivityServiceImpl` stores the zone only when the event has a club |
| Event page | `ActivityInfoVO` has no `timezone` field |
| Tickets | `PublicTicketVO` sends start, end and sign-up deadline without a zone |
| Orders | No zone; some texts are formatted in China time on the server (`RegistrationDetailDisplay`) |
| Routes | A published route keeps a country (`contentGeography.countryCode`), but no zone. A country is not enough: the US has several zones |

## The rule that matters most

Times are stored and sent as `yyyy-MM-dd HH:mm:ss` **in China time**, without saying so. Adding a zone id does not change that.
A client must first read the text as China time (GMT+8), then convert to the place's zone. Reading the text directly as local
time shows an event many hours wrong.

To remove the guesswork, each answer also gets the moment in UTC (`ClubEventZone.isoUtc` already makes it).

## Proposed answer fields (added, nothing renamed or removed)

| Answer | New fields |
|---|---|
| Event list and event page | `timezone`, `startAtUtc`, `endAtUtc` |
| Ticket | `timezone`, `startAtUtc`, `endAtUtc`, `signupDeadlineUtc` |
| Order list and order page | `timezone`, UTC form of each time shown (event start and end, ticket validity, refund deadline) |

- `timezone` is null when unknown. The server never guesses one. Old clients ignore the new fields.
- Existing time fields keep their format and meaning.

## Where the zone comes from

1. **Events:** the App sends the zone of the chosen place when publishing. The server checks it with `ClubEventZone.requested`.
   Allow it for events without a club too.
2. **Routes:** the App sends the zone of the first stop when publishing. It is frozen with the publication, next to
   `countryCode` in `contentGeography`, so a later edit does not change old orders.
3. **Tickets:** taken from their event or route. No own column.
4. **Orders:** a copy saved at purchase, so the order keeps showing what the buyer saw. New nullable column
   `cms_registration.timezone`, in a new script. Old rows stay null.

A route that crosses zones uses the first stop's zone. An outside look-up service is not needed.

## Not changed

Money, settlement, refund deadlines and sale periods keep being calculated in China time. Only the way they are shown changes.

## Steps

1. **Read side:** return `timezone` and the UTC fields for events and tickets. No script beyond the existing one.
2. **Events without a club:** store the zone, behind the existing switch.
3. **Routes:** accept, check and freeze the zone at publication. Refuse to publish a non-China route without one, behind the switch.
4. **Orders:** new column, copy at purchase, return it. Replace server-made time texts with `ClubEventZone.label`.
5. **App:** convert from the UTC fields; use the market's zone only when `timezone` is null.

Each step is its own draft PR. Steps 1 and 4 can be released before the switch is on.

## Tests

- Los Angeles in winter and summer, and the two nights when the clocks change.
- An event whose local date differs from the China date.
- No zone: the answer is the same as today, apart from the added fields.
- Offset forms (`+08:00`, `Etc/GMT+8`) are refused.
- An order keeps its zone after the route is published again with another one.

## Release order

1. `migration_20261222_club_event_timezone.sql` and the new order column, before the new server code.
2. Server code, switch off.
3. App version that reads the new fields.
4. Switch on. This is a production change and needs its own approval.

All of this must be live before the first US route is published.

## Open questions

- Show a zone label (`PST`) always, or only when the place's zone differs from the phone's? Suggested: only when it differs.
- Events already published without a zone outside China: ask the author to edit them, or leave them null? Suggested: leave null.
