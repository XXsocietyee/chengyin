你的编号是 p5-b，做「选宠物」的接口与保存。

先做：`git fetch origin proto/dice-run dice/pets5-brief dice/pets5-integ dice/m2-contract`，然后读完 `git show origin/dice/pets5-brief:PETS5.md`（你的规格）、`git show origin/dice/pets5-brief:RULES.md`、`git show origin/dice/m2-contract:contract/dice-run/README.md` 里 start 那一段，以及仓库根目录的 AGENTS.md。

从 `origin/dice/pets5-integ` 拉分支 `dice/p5-b`。

要交：
1. 后端。照 `heroBg` / `hero_bg` 在代码里走过的每一处做（先用 grep 找全）：迁移文件 `chengyinhub-admin/sql/migration_20261223_member_pet.sql`（幂等，只写不执行）、实体、`SelfMemberVO`、mapper xml、会员服务、`ApiUmsMemberController` 的 `POST /api/user/pet` 和 `/api/user/info` 的 `pet` 字段。只更新登录者自己那一行，不走资料审核那套流程，也不要碰别的字段。没选过回 null。看别人的资料时不带这个字段。不新建 Service、Controller、Mapper 类；如果架构检查要求登记，停下来写进汇报，不自己登记。普通查询不要因为这一列还没建就全部失败：查一查 `hero_bg` 是怎么隔开的，照做，并写清上线时迁移和发版谁先谁后。给 backend 组留一个按会员 id 读出当前宠物的方法，在汇报里写明方法名。
2. `chengyinhub-xcx/utils/pet-choice.js`，规则在规格第 3 节。会员 id、存储、请求都从参数传进来，另给一个用现有请求封装接好的默认实例。先看 `utils/` 里现有的写法。主包快满了，这个文件压到 3 KB 以内。
3. 测试。后端：五个值都能存、乱填被拒、没登录被拒、重复发一样、只改自己、没选过是 null、看别人没有这个字段。小程序：规格第 3 节四条先后顺序每条一个用例，加上断网后补发、换账号不串、没登录选的登录后带过去、连点只算最后一次（回应乱序）。

能跑的都跑，把命令和真实输出贴进 PR。环境里跑不了 Maven 就写「Java 测试没跑」，不要写成通过。

只能写规格第 6 节 p5-b 那一行列的文件，越界就停下来写进汇报。不连任何线上环境，不执行 SQL，不部署。仓库公开：不写密钥、地址、手机号。

算完成：代码和测试都推到 `dice/p5-b`，开草稿 PR，目标 `dice/pets5-integ`。PR 正文第一行写 `STATUS: DONE`，或 `STATUS: PARTIAL 还差…`，或 `STATUS: BLOCKED 因为…`。时间不够就先推能跑的部分。结束时用中文写三五句总结。