# Architecture gate: owner registration this PR needs (proposal, not applied)

This PR is stacked on #418, so `Fast gates` reports `NEW_UNOWNED_BOUNDARY` for #418's four classes as well as for these four:

- `ApiClubCalendarFeedController`
- `IClubCalendarFeedService`
- `ClubCalendarFeedServiceImpl`
- `ClubCalendarFeedMapper`

The PR can't change the pinned verifier's `owners.json` (`POLICY_CHANGE`), so root has to register these on master and then repin the verifier ref, the same way as #78 and `bf2c50fa`.

`architecture-owners-proposal.diff` applies to `ci/architecture/owners.json` with `git apply`. It is a superset of #418's proposal, so applying this one diff covers both PRs. It adds six owners and four edges:

| Owner | Members | Directions |
| --- | --- | --- |
| `BC_CLUB_EVENT_API` (admin) | `ApiClubEventRsvpController` | → `BC_CLUB_EVENT` |
| `BC_CLUB_EVENT` (system) | `IClubEventRsvpService`, `ClubEventRsvpServiceImpl` | → `BC_CLUB_EVENT_STORAGE` |
| `BC_CLUB_EVENT_STORAGE` (system) | `ClubEventRsvpMapper`. Its only allowed consumer is `ClubEventRsvpServiceImpl`. | |
| `BC_CLUB_CALENDAR_API` (admin) | `ApiClubCalendarFeedController` | → `BC_CLUB_CALENDAR` |
| `BC_CLUB_CALENDAR` (system) | `IClubCalendarFeedService`, `ClubCalendarFeedServiceImpl` | → `BC_CLUB_CALENDAR_STORAGE` |
| `BC_CLUB_CALENDAR_STORAGE` (system) | `ClubCalendarFeedMapper`. Its only allowed consumer is `ClubCalendarFeedServiceImpl`. | |

No existing owner is changed.

## Checked locally

I applied the policy as a local commit on top of this PR's head and ran `gate.py source` with the PR context simulated. The result was `PASS_WITH_REVIEW_ITEMS` with 0 findings.

As with every new registration, `test_gate.test_exact_34_primary_roles_preserve_all_old_bindings_and_business_contracts` has to be updated in the same master change.
