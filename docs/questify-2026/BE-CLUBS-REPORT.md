# be-clubs lane report: bet ③ club loop (cloud 12-18)

## Summary

> **Update 2026-12-19:** the owner dropped Local Legend (④). #422 is closed unmerged and its branch is kept. Its sections below are kept for reference only. Its owners (`BC_LEGEND*`) were already registered on master in #439, so that registration now has no code behind it.

This lane builds the backend for the club-loop prototype pages: `club-event`, `club-calendar`, `meetup-checkin`, `station-legend` plus the `poi-detail` row, and `pickup-teams` (chein-app `proto/bets-clubs-creators`, `proto/pages/zz-bets-clubs/*`). There are five draft PRs to `master`, one per feature. Each feature has:

- its own migration
- a `sys_config` flag that defaults to off and is listed in `POST /api/config/features`
- an API contract under `docs/api/`
- unit or H2 tests

Nothing ran on any database, and nothing was pushed to master or deployed.

| # | Feature | PR | Branch | Flag (`feature.flag.*`) | Contract |
|---|---|---|---|---|---|
| ① | RSVP, invite landing page, photo wall — **contained in #428** (all review fixes landed there; #418 can be closed) | #418 | `feature/club-loop-rsvp` | `clubRsvp`, server-only `clubGuestReply` | `docs/api/club-loop-rsvp.md` |
| ② | Club calendar: ICS feed and JSON list, plus all of ① | #428 | `feature/club-loop-calendar` | `clubCalendarFeed` | `docs/api/club-loop-calendar.md` |
| ③ | Meetup check-in, "attended in person" stamp, medals | #426 | `feature/club-loop-checkin` | `clubMeetupCheckin` | `docs/api/club-loop-checkin.md` |
| ④ | Local Legend (常客) — **dropped by owner 2026-12-19; #422 closed, branch kept** | #422 | `feature/club-loop-legend` | `localLegend` | `docs/api/club-loop-legend.md` (on that branch) |
| ⑤ | Pick-up teams | #419 | `feature/club-loop-pickup` | `pickupTeams` | `docs/api/club-loop-pickup.md` |

## CI status (when this report was written)

**#426 check-in is fully green.** It adds no new boundary classes: the code lives in `ApiClubLeadController` and `ClubLeadMapper`, which already write `club_lead_checkin`.

**Update 2026-12-22:** after #483, #426 merged master and registered its four helper classes inside the PR: `BC_CHECKIN` and `BC_CHECKIN_RULES`. The list and pin assertions are in `ca70c1607`, and the verifier is repinned to it in `ffccaebbc`. The local gate result is 0 findings, and the verifier self-tests pass (334). The full CI run is still pending; the lead starts it.

**#418, #419, #422 and #428 have green backend tests, migration gates, Funds IT, gitleaks and mini gates.** Each is red only on `Fast gates` → "Check architecture changes" (`NEW_UNOWNED_BOUNDARY`), plus the aggregate "Mini program static checks", which only repeats the `fast_gates` lane.

The pinned verifier (`bf2c50fa`) refuses any PR that edits `ci/architecture/owners.json` (`POLICY_CHANGE`), so a PR can't register its own classes. Each PR therefore carries a ready-to-apply proposal:

- `docs/delivery/club-loop-rsvp/architecture-owners-proposal.{md,diff}`: `BC_CLUB_EVENT_API`, `BC_CLUB_EVENT`, `BC_CLUB_EVENT_STORAGE`
- `docs/delivery/club-loop-calendar/…`: a superset of the RSVP proposal plus `BC_CLUB_CALENDAR_*`
- `docs/delivery/club-loop-legend/…`: `BC_LEGEND_API`, `BC_LEGEND`, `BC_LEGEND_STORAGE`
- `docs/delivery/club-loop-pickup/…`: `BC_PICKUP_API`, `BC_PICKUP_IDENTITY`, `BC_PICKUP_STORAGE`
- `docs/delivery/club-loop-checkin/…`: optional, `BC_CHECKIN*`

Each diff was applied as a local commit on top of its PR head, and the pinned `gate.py source` was run with the PR context simulated. Each returned `PASS_WITH_REVIEW_ITEMS` with 0 findings.

Root needs to land these on master in one registration change, the same way as #78 and `bf2c50fa`. That change must also update `test_gate.test_exact_34_primary_roles_…` and then repin `ci.yml` and `compiled_controls.VERIFIER`. After that, these PRs only need a rebase.

Other CI runs were cancelled by a newer push, hit a GitHub checkout timeout, or got a Maven 429. Each of those was re-run once, never skipped.

## Endpoints

All endpoints return `404` while their flag is off. Every write checks owner or scope in the `WHERE` clause.

**① RSVP** (`/api/club/event/*`)

| Endpoint | Auth | Notes |
|---|---|---|
| `rsvp` | login | Replies are GOING, INTERESTED or CANT. A reply is intent only: no seat, no ticket. |
| `rsvp/summary` | login | Counts and up to 8 faces. |
| `rsvp/guests` | login | Only people who replied, and the host, can see it. Link guests' names are masked. |
| `share-link` | login | One link per member per event, can be rotated. Always returns `rewarded:false`. |
| `GET invite/{token}` | none | Landing payload. No coordinates, contacts or member ids. Members-only clubs and topics are hidden. IP rate-limited. |
| `invite/{token}/rsvp` | none | Guest reply with a name and a phone number or email, so it works without an openid in any region. Idempotent per contact hash. IP rate-limited to 10 a minute. |
| `photos`, `photos/add`, `photos/remove` | login | Photos reference the uploader's own `app_media_asset`. The existing media review (`audit_task`) is the moderation; only `APPROVED` photos show. Uploaders delete their own; the host can hide any. |

**② Calendar** (`/api/club/calendar/*`)

| Endpoint | Auth | Notes |
|---|---|---|
| `feed/subscribe`, `feed/status`, `feed/revoke` | login | The token is 192 random bits and only its SHA-256 is stored. The plain token is shown once. Revoking takes effect immediately. |
| `GET feed/{token}.ics` | none | RFC 5545 with UTC times. Cancelled events are marked `CANCELLED`. A bad or revoked token gets a real HTTP 404. |
| `events` | login | `UPCOMING` or `PAST`. Includes my reply, and past events include their photo count. |

Visibility for ① and ② is the same SQL as the existing month calendar (`CmsTopicMapper.clubMemberOnlyGate`).

**③ Check-in** (`/api/club/lead/*`)

| Endpoint | Auth | Notes |
|---|---|---|
| `checkin` | login | GPS within 200 m, from 30 min before the start to the end (or start + 4 h). WGS84 and GCJ02 are accepted; coordinates are not stored. |
| `checkin/code` | login | Leader's 6-character group code; only its hash is stored, and it expires. |
| `checkin/leader` | login | Leader or club governor only. |
| `medals/my` | login | In-person medal: Bronze 1, Silver 10, Gold 25, Platinum 50. Leader medal: Bronze 3, Silver 10, Gold 30 led events, each with at least 3 check-ins. |

Eligibility matches the existing `/arrive`: the leader, or a paid, successful registration. Medals are written to `player_badge` (read by the badge wall), and repeating a call returns the same result.

**④ Local Legend** (`/api/legend/*`)

| Endpoint | Auth | Notes |
|---|---|---|
| `place` | login | Legend, top-20 board, my live count, 13-week chart, perk, new-place and opt-out states. |
| `row` | login | Compact row for `poi-detail`. |
| `opt-out`, `opt-in` | login | Own consent only. |
| `perk/save`, `perk/remove` | login | The merchant must hold `merchant:marketing:write` and own the place. Text that asks for sharing, reviews or referrals is rejected, then `checkText` runs. |

The nightly job `localLegendTask.run()` is registered in `sys_job` with cron `0 30 3,4,5 * * ?`. It works one place per transaction, can be rerun, and does nothing while the flag is off.

**⑤ Pick-up teams** (`/api/team/pickup/*`)

| Endpoint | Auth | Notes |
|---|---|---|
| `list` | login | Ticket holders only. Shows a verified flag per member; no member ids or invite codes. |
| `create` | login | 2–4 seats; the backend never allows more than 5. |
| `join` | login | A verified identity is needed to join strangers. Repeating a join returns `alreadyJoined`. |

Leave, disband and invite-code joins reuse `/api/team/quit`, `/api/team/disband` and `/api/team/join`.

## Tables and columns

| Feature | Change | Why |
|---|---|---|
| ① | New `club_event_rsvp` | A reply is not a registration. `cms_registration` is the paid order and seat record, and putting intent there would break refunds and capacity. Unique keys: one row per member and one per guest contact per event. |
| ① | New `club_event_share_link` | No existing share-token store fits. The token must be re-showable and rotatable per member per event. |
| ① | New `club_event_photo` | A thin join from an event to reviewed media. It reuses `app_media_asset` and the existing review, so no new moderation queue. |
| ② | New `club_calendar_feed` | A revocable, hashed per-member feed credential. The calendar content is read live; no copy of the schedule is stored. |
| ③ | `club_lead_checkin` + `method`, `distance_m`; `club_lead_state` + `checkin_code_hash`, `checkin_code_expires_at`; 7 disabled `growth_badge` rows | Reuses the existing attendance record. No new table. |
| ④ | New `local_legend_board` | Nightly top-20 snapshot. Counting distinct days over 90 days on every view is too expensive. |
| ④ | New `local_legend_perk` | No existing table holds a merchant perk tied to a place. |
| ④ | New `local_legend_preference` | There is no member privacy-preference table to reuse. |
| ④ | Index `idx_source_time` on `roam_shop_visit` | Supports the nightly count. |
| ⑤ | New `member_identity_verification` | No identity verification exists anywhere. The table stores the region-neutral result only, never ID data. |
| ⑤ | `play_team.join_mode = 3` | A new value only; no schema change. |

Every migration is named `chengyinhub-admin/sql/migration_20261219_club_loop_<x>.sql`, is idempotent, has its rollback in the header, declares `COLLATE=utf8mb4_general_ci`, and is registered in `ci/migration-dependencies.json`.

## Guardrails

- **Sharing:** sharing earns nothing; `rewarded:false`, and no points, stamps or perks are tied to it. Perks can't require sharing, reviews or referrals.
- **Collectibles:** stamps and medals are earned only and can't be transferred.
- **Paid draws:** there are no paid random draws.
- **Team size:** pick-up teams are 2–4, and the backend never allows more than 5.
- **Location:** check-in keeps only the distance, never coordinates. Local Legend has its own opt-out and opt-in, and uses visits already collected under location consent. Raw tracks are never stored.
- **Region-neutral:** no openid is needed (guest replies use phone or email). Times are UTC ISO-8601 plus a zone. Clients state their coordinate system (WGS84 or GCJ02), and points are converted to WGS84 server-side.

## #428 review round (2026-12-22)

All four items from the backend lead's review are done on `feature/club-loop-calendar` (head `9c3a0b6c8`, newest master merged once):

1. **Account deletion:** `AccountFootprintEraser` deletes the member's RSVPs, the share links they created, their wall photos and their calendar feeds. Photos they hid for others stay hidden, and only the hider is cleared. Files are queued through `AccountMediaErasureService.collect`. The one-off cleanup script mirrors these steps. A feed whose subscriber is deregistered answers 404.
2. **Guest contacts:** there is a separate switch, `feature.flag.clubGuestReply` (server-only). It is checked before the body is read, and the reply is 409 `GUEST_REPLY_OFF` when it is off or no PII key is set. The contact is stored only encrypted, `guest_key` is a blind index, and the name and contact are cleared 30 days after the event ends, keeping the count.
3. **Blocking:** the photo wall, guest list and faces use the community feed's `im_block` rule in both directions. Hosts aren't filtered.
4. **Docs and timezone:** photo reports use the existing `reports/submit` with `targetType: ACTIVITY`. There is no country field anywhere, so `timezone` is `null` when there's no series.

Local result: 148 tests across 16 classes, all green, and all migration gates pass. `AccountFootprintErasureMySqlIT` needs the full CI run.

## Open questions for the owner

1. **Architecture registration (blocking ①②④⑤ CI):** land the five `architecture-owners-proposal.diff` files on master and repin the verifier.
2. **RSVP and check-in:** should a member who only answered "I'm going" be able to check in? Today check-in needs a paid registration or the leader role, as `/arrive` does. Old `/arrive` check-ins (500 m) count toward the in-person medal; is that intended?
3. **Guest contacts:** retention is settled and built: 30 days after the event, through `DataRetentionServiceImpl`. Still open: which notification channel per region (SMS in cn, email in us)?
4. **Share host:** which web host serves `/e/{token}` landing pages in cn and in us? The app builds the full URL.
5. **Identity verification provider** per region (cn 实名, us ID check), and who writes `member_identity_verification`. Until a provider is chosen, strangers can't instant-join pick-up teams; invite codes still work.
6. **Local Legend:**
   - Do perks need human approval or redemption tracking? Should the legend-card QR be built? Neither is built.
   - Days are counted in UTC+8 everywhere. Should places outside China use their own timezone?
   - The board is opt-out, as in the prototype. Should it be opt-in?
   - Topic-game node arrivals don't count yet, because the guard log isn't written by default.
7. **Pick-up teams:**
   - When a game has no `end_date`, teams end at the start time. Is that the right fallback?
   - "One team per game" is enforced on pick-up paths only.
   - The mini-program shows mode 3 as 「仅邀请」.
8. **Group-code check-in:** wrong code attempts aren't rate-limited; only eligible members can try.
9. **Turning on the medals:** when the check-in flag is turned on, set the 7 `growth_badge` rows to `status='0'`.
10. **Merge order:** the five branches each add one line to `ApiConfigController.FLAG_KEYS`, `NpcFeatureFlagsTest`, `ci/migration-dependencies.json` and the reviewed anonymous-endpoint list. Expect trivial conflicts. #428 now contains #418, so merge #428 and close #418.
