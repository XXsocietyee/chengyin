# Lane owners-policy (cloud-1209, wave 4) — chengyin repo
#250 (content-en) and #249 (backend-routes) are green except the architecture gate (`NEW_UNOWNED_BOUNDARY`). Their ci-fix comments include ready proposals:
- #250: `docs/delivery/cloud-1209-content-en/architecture-owners-proposal.{md,diff}` (owners CI_CONTENT_I18N, CI_CONTENT_I18N_STORAGE + edges).
- #249: the matching owner proposal in its ci-fix follow-up comment (`CR_EXTERNAL_GAME_PACKAGE` for ExternalGamePackageValidator/ExternalGameSigner, `CR_EXTERNAL_GAME → CR_EXTERNAL_GAME_PACKAGE`, plus any other owners it needed).
Precedents in this repo: PR #53 (8655ab94) registered SUP_/PROMO_ owners; commit 24317034 shows the repin that must follow any change to `ci/architecture/owners.json` (the architecture verifier SHA is pinned in several places, e.g. ci.yml — #54 db2bf407 repinned it in 4 places).

Do:
1. Branch `cloud/1209-owners-policy` from current master. Apply BOTH proposals to `ci/architecture/owners.json` (+ the matching test_gate changes the proposals describe), as one policy PR. Do not loosen any rule; only register the new boundaries.
2. Repin exactly as 24317034 / db2bf407 did (find every place the verifier SHA / owners hash is pinned; update consistently). Run the architecture gate and its self-tests locally (`gate.py source`, verifier self-tests) — 0 blockers.
3. Open a non-draft PR into master titled `[cloud-1209-owners-policy] Register content-i18n and external-game architecture owners + repin`, explain the policy change and link #249/#250. Wait for CI; fix until green.
4. Then rebase #249 and #250 onto this branch (or onto master after the lead merges it) so their architecture gate passes; push to their own branches; comment on each.
Never merge; never push to master; never touch production.
