# Architecture gate: ownership registration this PR needs (proposal, not applied)

The `Fast gates` job blocks this PR with five `NEW_UNOWNED_BOUNDARY` findings:

- `ApiExternalGameController`
- `ExternalGameSubmissionMapper`
- `ClubAdmissionReceiptService`
- `ClubRoleReceiptService`
- `ExternalGameService`

The gate reads `ci/architecture/owners.json` from trusted master and refuses any candidate that edits it (`POLICY_CHANGE`). This PR therefore cannot register its own classes. The registration has to land on master first, as a separately reviewed change (the same way #78 registered the Christmas card code).

`architecture-owners-proposal.diff` (apply with `git apply`, against `ci/architecture/owners.json`) adds:

| Owner | Members | Directions |
| --- | --- | --- |
| `CR_EXTERNAL_GAME_API` (admin) | `ApiExternalGameController`, `ExternalGameReviewController` | → `CR_EXTERNAL_GAME` |
| `CR_EXTERNAL_GAME` (system) | `ExternalGameService` | → `CR_EXTERNAL_GAME_STORAGE`, → `CR_EXTERNAL_GAME_PACKAGE`, → `M_AUTHOR_WRITE_RECEIPT` |
| `CR_EXTERNAL_GAME_PACKAGE` (system) | `ExternalGamePackageValidator`, `ExternalGameSigner` (pure validation/signing, no storage) | |
| `CR_EXTERNAL_GAME_STORAGE` (system) | `ExternalGameSubmissionMapper` (consumer: `ExternalGameService` only) | |
| `CR_CLUB_ADMISSION_RECEIPT` (system) | `ClubAdmissionReceiptService` | → `M_AUTHOR_WRITE_RECEIPT` |
| `CR_CLUB_ROLE_RECEIPT` (system) | `ClubRoleReceiptService` | → `SHARED_BUSINESS_AUDIT_PORT` |

It also adds `ClubAdmissionReceiptService` and `ExternalGameService` to `M_AUTHOR_WRITE_RECEIPT.allowed_consumers`.

Checked locally: with this policy committed on top of this PR's head, `gate.py source` returns `PASS_WITH_REVIEW_ITEMS` with 0 findings (the CI context check was bypassed to run it locally).

Two architecture self-tests pin the exact owner and consumer sets, so they must be updated in the same master change:

- `test_author_write_owners.test_only_exact_forward_roles_and_consumers_are_registered`, for the two new `M_AUTHOR_WRITE_RECEIPT` consumers
- `test_gate.test_exact_34_primary_roles_preserve_all_old_bindings_and_business_contracts`, for the new primary roles

The full `ci/architecture` suite (334 tests) was run locally with this policy applied. Only these two pin tests fail. Putting the validator and signer in their own owner, `CR_EXTERNAL_GAME_PACKAGE`, removes the earlier `EXACT_STORAGE_PORT_CONSUMER` note. It also removes the `test_collect_jdeps` and `test_exact_forward_edges…` failures.
