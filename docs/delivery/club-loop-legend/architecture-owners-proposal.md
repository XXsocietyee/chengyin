# 架构归属登记提案:常客(Local Legend)

固定版本的架构门禁(`ci/architecture/gate.py`,ci.yml 固定在 `bf2c50fa…`)对本 PR 新增的 4 个边界类型报 `NEW_UNOWNED_BOUNDARY`。

PR 自己不能改 `ci/architecture/owners.json`,改了会被判为 `POLICY_CHANGE`。所以这里按 `docs/delivery/cloud-1209-backend-routes/` 的先例,只附上提案。需要 root 在 master 上评审并登记 `architecture-owners-proposal.diff`。

| owner id | 模块 | members | 约束 |
|---|---|---|---|
| `BC_LEGEND_API` | chengyinhub-admin | `ApiLocalLegendController` | 服务层不得反向引用 |
| `BC_LEGEND` | chengyinhub-system | `ILocalLegendService`、`LocalLegendServiceImpl` | 不得反向引用控制器 |
| `BC_LEGEND_STORAGE` | chengyinhub-system | `LocalLegendMapper` | 只允许 `LocalLegendServiceImpl` 使用 |

新增方向:`BC_LEGEND_API → BC_LEGEND`、`BC_LEGEND → BC_LEGEND_STORAGE`。

服务层还会调用 `IMerchantAccessService`、`IUmsMemberService`、`IWxContentSecurityService` 和 `LocalLegendFeatureGate`。门禁没有要求为这几处加额外的边。`LocalLegendTask`(web/task)也不在门禁扫描范围内。

本地验证:用固定版本的门禁,在 CI 上下文(pull_request 事件)下运行 `gate.py source`。

- 当前分支:4 条 `NEW_UNOWNED_BOUNDARY`,结论 `BLOCKED`。
- 把本 diff 同时应用到门禁副本和候选副本(候选的 `owners.json` 必须与门禁一致)后重跑:0 条 findings,结论 `PASS_WITH_REVIEW_ITEMS`。

在 master 登记之前,Fast gates 会一直是红的。
