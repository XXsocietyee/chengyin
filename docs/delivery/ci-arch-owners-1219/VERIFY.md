# 12-18 车道架构登记:逐 PR 源级门禁回测

可信 policy:`ab0c282ef5ee798f7019774af6ced56af8927001`(本分支登记提交)。比较 target:master `9e7fa9e70b3bb060c4a572c1c57b5437de928c06`。

做法(同 #429 描述):把登记提交合入每个 PR head 形成 candidate,以登记提交的 `ci/architecture/gate.py` 调 `check_source`,
模拟 `pull_request` 上下文(head=candidate,base=master),compare-base 取 candidate 与 master 的唯一 merge-base。
脚本:`simulate_pr_gate.py`;原始输出:`verify-ab0c282ef.jsonl`。前向边由 `source_owner_edges.py` 按源码 import 计算(不是编译 jdeps 图)。

| PR | head | 登记前(master policy) | 登记后 | findings | review_items |
|---|---|---|---|---|---|
| #410 | `c207770076` | PASS_WITH_REVIEW_ITEMS | **PASS_WITH_REVIEW_ITEMS** | 0 | 1 |
| #411 | `7be5432a48` | PASS_WITH_REVIEW_ITEMS | **PASS_WITH_REVIEW_ITEMS** | 0 | 3 |
| #412 | `1cd32652c6` | PASS_WITH_REVIEW_ITEMS | **PASS_WITH_REVIEW_ITEMS** | 0 | 4 |
| #413 | `060f186501` | PASS_WITH_REVIEW_ITEMS | **PASS_WITH_REVIEW_ITEMS** | 0 | 3 |
| #414 | `cee5c037be` | BLOCKED (3× NEW_UNOWNED_BOUNDARY) | **PASS_WITH_REVIEW_ITEMS** | 0 | 9 |
| #415 | `d8ae29d79b` | PASS_WITH_REVIEW_ITEMS | **PASS_WITH_REVIEW_ITEMS** | 0 | 8 |
| #416 | `8648eaaf3a` | PASS_WITH_REVIEW_ITEMS | **PASS_WITH_REVIEW_ITEMS** | 0 | 26 |
| #417 | `61977b04bd` | BLOCKED (3× NEW_UNOWNED_BOUNDARY) | **PASS_WITH_REVIEW_ITEMS** | 0 | 12 |
| #418 | `d46487bcbe` | BLOCKED (4× NEW_UNOWNED_BOUNDARY) | **PASS_WITH_REVIEW_ITEMS** | 0 | 37 |
| #419 | `900d19bb9e` | BLOCKED (4× NEW_UNOWNED_BOUNDARY) | **PASS_WITH_REVIEW_ITEMS** | 0 | 22 |
| #421 | `20e94589f0` | PASS_WITH_REVIEW_ITEMS | **PASS_WITH_REVIEW_ITEMS** | 0 | 36 |
| #422 | `1051179f1d` | BLOCKED (4× NEW_UNOWNED_BOUNDARY) | **PASS_WITH_REVIEW_ITEMS** | 0 | 34 |
| #423 | `1331e31fc9` | BLOCKED (4× NEW_UNOWNED_BOUNDARY) | **PASS_WITH_REVIEW_ITEMS** | 0 | 12 |
| #424 | `e0024fe17c` | BLOCKED (5× NEW_UNOWNED_BOUNDARY) | **PASS_WITH_REVIEW_ITEMS** | 0 | 62 |
| #425 | `f4facda124` | BLOCKED (3× NEW_UNOWNED_BOUNDARY) | **PASS_WITH_REVIEW_ITEMS** | 0 | 44 |
| #426 | `2441efd6af` | PASS_WITH_REVIEW_ITEMS | **PASS_WITH_REVIEW_ITEMS** | 0 | 29 |
| #427 | `c389e6a27d` | PASS_WITH_REVIEW_ITEMS | **PASS_WITH_REVIEW_ITEMS** | 0 | 47 |
| #428 | `4c787151e4` | BLOCKED (8× NEW_UNOWNED_BOUNDARY) | **PASS_WITH_REVIEW_ITEMS** | 0 | 52 |
| #430 | `33ffb7b47c` | BLOCKED (3× NEW_UNOWNED_BOUNDARY) | **PASS_WITH_REVIEW_ITEMS** | 0 | 46 |
| #435 | `128607b755` | PASS_WITH_REVIEW_ITEMS | **PASS_WITH_REVIEW_ITEMS** | 0 | 5 |
| #436 | `ecb3c5051f` | PASS_WITH_REVIEW_ITEMS | **PASS_WITH_REVIEW_ITEMS** | 0 | 14 |
