# Architecture gate: owner registration this PR needs (proposal, not applied)

The `Fast gates` job blocks this PR with four `NEW_UNOWNED_BOUNDARY` findings:

- `ApiClubEventRsvpController`
- `IClubEventRsvpService`
- `ClubEventRsvpServiceImpl`
- `ClubEventRsvpMapper`

The gate reads `ci/architecture/owners.json` from the pinned verifier (`bf2c50fa…`) and refuses any candidate that edits that file (`POLICY_CHANGE`). This PR therefore can't register its own classes. As with #78 and `bf2c50fa`, the registration has to land on master as a separately reviewed change, followed by a repin of the verifier ref in `ci.yml`.

`architecture-owners-proposal.diff` applies to `ci/architecture/owners.json` with `git apply`. It adds three owners and two edges:

| Owner | Members | Directions |
| --- | --- | --- |
| `BC_CLUB_EVENT_API` (admin) | `ApiClubEventRsvpController` | → `BC_CLUB_EVENT` |
| `BC_CLUB_EVENT` (system) | `IClubEventRsvpService`, `ClubEventRsvpServiceImpl` | → `BC_CLUB_EVENT_STORAGE` |
| `BC_CLUB_EVENT_STORAGE` (system) | `ClubEventRsvpMapper`. Its only allowed consumer is `ClubEventRsvpServiceImpl`. | |

Nothing is loosened. No existing owner gains a member, a consumer or an edge.

## Checked locally

I applied the policy as a local commit on top of this PR's head and ran `gate.py source` with the GitHub PR context simulated. The result was `PASS_WITH_REVIEW_ITEMS` with 0 findings.

I also ran the full verifier self-test suite (334 tests) with the policy applied:

- **Pin test:** `test_gate.test_exact_34_primary_roles_preserve_all_old_bindings_and_business_contracts` fails. It pins the exact set of primary roles, so the master change must update it, as the `CR_` and `CI_` registrations did.
- **Local-only errors:** five `test_command_checklist_references_real_baseline_sources` subtests error only because the verifier copy I used had no `.git`. They don't depend on this proposal.

The stacked calendar PR #428 has its own proposal. It contains these three owners plus `BC_CLUB_CALENDAR_*`, so applying the #428 proposal covers both PRs.
