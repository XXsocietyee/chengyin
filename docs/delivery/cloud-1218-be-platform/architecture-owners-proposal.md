# Architecture gate: ownership registration #423 needs (proposal, not applied)

The `Fast gates` architecture check blocks #423 with four `NEW_UNOWNED_BOUNDARY` findings. Each one is a class this PR
adds:

- `ApiAppDiagnosticsController`
- `IAppDiagnosticsService`
- `AppDiagnosticsServiceImpl`
- `AppDiagnosticReportMapper`

The gate reads `ci/architecture/owners.json` from trusted master. It refuses any candidate that edits that file
(`POLICY_CHANGE`), so this PR cannot register its own classes. The registration has to land on master first, as its
own reviewed change. #78 (Christmas card) and the cloud-1209 routes did the same.

`architecture-owners-proposal.diff` applies with `git apply` from the repo root. It adds:

| Owner | Module | Members | forbidden_backrefs |
|---|---|---|---|
| `PL_APP_DIAGNOSTICS_API` | chengyinhub-admin | `ApiAppDiagnosticsController` | `ApiAnalyticsController` |
| `PL_APP_DIAGNOSTICS` | chengyinhub-system | `IAppDiagnosticsService`, `AppDiagnosticsServiceImpl` | `ApiAppDiagnosticsController` |
| `PL_APP_DIAGNOSTICS_STORAGE` | chengyinhub-system | `AppDiagnosticReportMapper` | `AppDiagnosticsServiceImpl` |

The proposal also adds two `allowed_directions`: `PL_APP_DIAGNOSTICS_API → PL_APP_DIAGNOSTICS` and
`PL_APP_DIAGNOSTICS → PL_APP_DIAGNOSTICS_STORAGE`. These match the source imports. The other consumer of the mapper,
`DataRetentionServiceImpl`, is not a registered owner, so it needs no edge.

In `ci/architecture/test_gate.py` (`MergedMasterBoundaryPolicyTest`), the exact pin gets a `PL_` block. `PL_` is also
added to the "pre-dbd12 owners/directions" prefix filter, the same way `XC_`, `CI_` and `CR_` were.

Checked locally (the CI context was simulated to run it outside GitHub):

1. With the diff committed on top of master (`M'`), the gate was run on #423's head merged with `M'`, using
   compare-base `M'`. Result: `gate.py source` returned `PASS_WITH_REVIEW_ITEMS` with **0 findings**.
2. The `ci/architecture` unit suite was run with the diff applied. The result is in the lane report.

#416 (be-platform B06) needs **no** registration. It puts its reads on the existing `BizFunnelDailyMapper` and
`AnalyticsEventServiceImpl`, and its `ums_member` write on the existing `UmsMemberMapper` owner. The gate passes with
0 findings on its head.
