# Architecture gate: optional ownership registration for club-loop-checkin (proposal, not applied)

This branch adds **no new primary boundary types** (no new `*Controller` / `*Service(Impl)` / `*Mapper` / `@Service` /
`@RestController` / `@Mapper` class). The four endpoints are added to `ApiClubLeadController`, which already owns the
attendance fact `club_lead_checkin` (`/api/club/lead/arrive`); the new SQL lives in `ClubLeadMapper`, the existing writer of
`club_lead_checkin` / `club_lead_state`; badges go through the existing `PlayerBadgeMapper.insertPlayerBadge`.
This placement follows table ownership, not the gate: a separate controller/mapper would have duplicated the
`club_lead_checkin` writer.

Gate result with the pinned verifier (`bf2c50fa…`, CI context simulated locally for a `pull_request` event):
`PASS_WITH_REVIEW_ITEMS`, **0 findings** — so `Fast gates` is not expected to be blocked by `NEW_UNOWNED_BOUNDARY` on this PR.

Remaining review items are informational. Four new `@Component` helpers show as `BOUNDARY_ROLE_UNKNOWN`:

- `business.service.support.ClubMeetupCheckinFlow` (orchestration, transactional)
- `business.service.support.ClubMeetupCheckinPolicy` (pure rules: window, 200 m, coordSystem)
- `business.service.support.ClubAttendanceMedals` (level ladders + idempotent `player_badge` award)
- `business.service.impl.ClubMeetupCheckinFeatureGate` (flag `feature.flag.clubMeetupCheckin`)

If root wants them registered, `architecture-owners-proposal.diff` (apply with `git apply` against
`ci/architecture/owners.json` on master) adds:

| Owner | Members | Directions |
| --- | --- | --- |
| `BC_CHECKIN` (system) | `ClubMeetupCheckinFlow` | → `BC_CHECKIN_RULES`; forbidden backref `ApiClubLeadController` |
| `BC_CHECKIN_RULES` (system) | `ClubMeetupCheckinPolicy`, `ClubAttendanceMedals`, `ClubMeetupCheckinFeatureGate` | forbidden backrefs `ClubMeetupCheckinFlow`, `ApiClubLeadController` |

Their other dependencies (`ClubLeadMapper`, `PlayerBadgeMapper`, `ClubEventLeadResolver`, `ICmsActivityService`,
`IClubService`, `IClubMemberService`, `ISysConfigService`) are not registered owners, so no further edges are needed.
Checked locally: the pinned verifier with this diff applied also returns `PASS_WITH_REVIEW_ITEMS` with 0 findings.
Pin tests in `ci/architecture/test_*.py` that freeze owner counts would need updating in the same master change.
