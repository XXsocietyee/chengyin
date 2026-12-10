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
| `CR_EXTERNAL_GAME` (system) | `ExternalGameService`, `ExternalGamePackageValidator`, `ExternalGameSigner` | → `CR_EXTERNAL_GAME_STORAGE`, → `M_AUTHOR_WRITE_RECEIPT` |
| `CR_EXTERNAL_GAME_STORAGE` (system) | `ExternalGameSubmissionMapper` (consumer: `ExternalGameService` only) | |
| `CR_CLUB_ADMISSION_RECEIPT` (system) | `ClubAdmissionReceiptService` | → `M_AUTHOR_WRITE_RECEIPT` |
| `CR_CLUB_ROLE_RECEIPT` (system) | `ClubRoleReceiptService` | → `SHARED_BUSINESS_AUDIT_PORT` |

It also adds `ClubAdmissionReceiptService` and `ExternalGameService` to `M_AUTHOR_WRITE_RECEIPT.allowed_consumers`.

Checked locally: with this policy committed on top of this PR's head, `gate.py source` returns `PASS_WITH_REVIEW_ITEMS` with 0 findings (the CI context check was bypassed to run it locally).

Four architecture self-tests pin the exact owner and consumer sets. They must be updated in the same master change:

- `test_author_write_owners.test_only_exact_forward_roles_and_consumers_are_registered`
- `test_collect_jdeps.test_declared_owner_directions_use_verified_same_module_refs_without_a_second_jdeps`
- `test_gate.test_exact_34_primary_roles_preserve_all_old_bindings_and_business_contracts`
- `test_gate.test_exact_forward_edges_backrefs_and_foreign_storage_consumers_remain_bounded`

The last of these also reports `EXACT_STORAGE_PORT_CONSUMER` for `ExternalGamePackageValidator`. It sits in the same owner as `ExternalGameService`, which consumes `AuthorWriteReceiptService`. Either move the validator and signer into their own owner, or allow-list the owner rather than the class.
