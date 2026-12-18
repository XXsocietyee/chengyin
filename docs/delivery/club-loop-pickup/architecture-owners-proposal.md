# Architecture gate: ownership registration this PR needs (proposal, not applied)

The `Fast gates` job blocks this PR with four `NEW_UNOWNED_BOUNDARY` findings:

- `ApiPlayTeamPickupController`
- `IMemberIdentityVerificationService`
- `MemberIdentityVerificationServiceImpl`
- `MemberIdentityVerificationMapper`

The gate reads `ci/architecture/owners.json` from trusted master and refuses any candidate that edits it (`POLICY_CHANGE`). This PR cannot register its own classes, so the registration has to land on master first as a separately reviewed change.

`architecture-owners-proposal.diff` (apply with `git apply`, against `ci/architecture/owners.json`) adds:

| Owner | Members | Directions |
| --- | --- | --- |
| `BC_PICKUP_API` (admin) | `ApiPlayTeamPickupController` | none registered. It calls the legacy, unowned `IPlayTeamService` and `PlayTeamPickupFeatureGate`. |
| `BC_PICKUP_IDENTITY` (system) | `IMemberIdentityVerificationService`, `MemberIdentityVerificationServiceImpl` | → `BC_PICKUP_STORAGE` |
| `BC_PICKUP_STORAGE` (system) | `MemberIdentityVerificationMapper` (consumer: `MemberIdentityVerificationServiceImpl` only) | |

`PlayTeamServiceImpl` (legacy, unowned) consumes `IMemberIdentityVerificationService`. It is listed in `BC_PICKUP_IDENTITY.forbidden_backrefs`, so the identity service can never call back into the team service.

Checked locally against verifier `bf2c50fa`. With this diff committed on top of this PR's head, `gate.py source` (run with a simulated pull_request event) returns `PASS_WITH_REVIEW_ITEMS`: 0 findings and 22 review items. Without the diff it returns the four findings above.

One architecture self-test pins the exact set of primary roles, so it must be updated in the same master change:

- `test_gate.MergedMasterBoundaryPolicyTest.test_exact_34_primary_roles_preserve_all_old_bindings_and_business_contracts`

The full `ci/architecture` suite (334 tests) was run locally with the diff applied. This pin test is the only failure.
