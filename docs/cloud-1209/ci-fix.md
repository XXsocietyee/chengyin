# Lane ci-fix (cloud-1209, wave 3) — chengyin repo
Three draft PRs from this morning's lanes fail CI. Make each one green on its own branch, without weakening any gate.
- #250 `cloud/1209-content-en` (server content English: i18n columns, ContentLangResponseAdvice, translations). Failing: Fast gates (CWD / API existence / silentError), Mini impacted tests, Mini program static checks.
- #249 `cloud/1209-backend-routes` (external game routes, club receipts, universal links).
- #256 `cloud/1209-looks2-port` (mini-program looks port from xfer/looks2).
For each: open the failing workflow runs (`gh run list --branch <branch>`, `gh run view <id> --log-failed`), reproduce locally where possible (node tests: `cd chengyinhub-xcx && npm ci && npx …` as the workflow does; Java: mvn per module), fix the cause in the PR's code (not the gate), rebase on current master if master moved, push to the PR's own branch, and wait for / re-check CI. Also rebase #172 (`proto/motion-pop-harness-1208`) onto master if the mp-cleanup lane has not already opened a replacement PR (check for `cloud/1209-harness-rebased`).
Comment on each PR with what failed and what you changed. Never merge; never push to master; never touch production.
