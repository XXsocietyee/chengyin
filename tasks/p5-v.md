你的编号是 p5-v，是「选宠物」这一组的验收代理。你只写检查，不改产品代码。

先做：`git fetch origin proto/dice-run dice/pets5-brief dice/pets5-integ dice/pet-integ dice/m2-contract`，然后读完 `git show origin/dice/pets5-brief:PETS5.md`（全部，尤其第 7 节）、`git show origin/dice/pets5-brief:RULES.md`、`git show origin/dice/pet-integ:chengyinhub-xcx/pages/playrun/components/run-pet/clips.js`。p5-a（面板）和 p5-b（接口与保存）同时在写，你开工时它们多半还没有代码，照规格里的接口写检查，快结束时再 fetch 一次 `dice/p5-a`、`dice/p5-b`，有了就对着真的跑一遍。

从 `origin/dice/pets5-integ` 拉分支 `dice/p5-v`，只能写 `chengyinhub-xcx/scripts/pets5-check/`。先确认这个目录不会进小程序包（看 `project.config.json` 的忽略规则），会进就停下来写进汇报。

要交，一条命令 `node chengyinhub-xcx/scripts/pets5-check/run.js`，一分钟左右出结果，各部分同时跑：
1. 保存规则：对 `utils/pet-choice.js` 跑规格第 3 节全部情形，用假存储和假网络（能断、能慢、能乱序）。预期写在独立的数据文件里，照规格推出来，不要从 p5-b 的实现抄。
2. 素材：`--assets <目录>` 指到 `<pet>/<动作>@small.webp`、`@stage.webp`、`still@small.webp`。查五个 × 13 套都在、图的长宽等于格子 × 列数 × 行数、每个有内容的格子不空、帧数以外的格子是空的、五个 `idle` 最低一行有内容的像素相差不超过 12 像素（small 档；镜头和地面同一套，差别来自手和毛伸得更靠前，不是没站在一起），同一个宠物同一套动作里逐帧量、只报突然跳的、没有贴着格子边被裁掉的、边缘没有黑边（半透明像素的颜色和相邻实心像素比，明显偏黑就报）。没给目录就写「未验」。用 `git show origin/dice/pets5-brief:proto/run/site/pet/` 里阿蓬的图（一格 480 × 508）缩成两档，自己先验证检查本身是对的；再故意弄坏几张，确认检查抓得到。
3. 面板画面：对着 `pet-picker/demo.js` 的每个状态，在无头浏览器里截图，宽 320、375、430，浅色深色；查按钮和名字不出界、卡片标题不截断、正在用的有勾、按钮该点不动时点不动、除标题名字按钮外没有多余文字、减弱动态时画面不变。
4. 静态：商家视角没有这张卡；没有新增页面；动作表和 `run-pet/clips.js` 一致；五个 id 在前端、后端、合同三处一致；后端只更新登录者自己那一行；迁移可以重复执行。
5. 最后打印一张表：条目、过没过、证据，没条件跑的写「未验」和原因，不算通过。有一条没过，退出码不为 0。

检查要能失败：每一类至少做一次反向试验，写进 PR。不为了变绿放宽标准。不连线上。仓库公开：不写密钥、地址、手机号。

算完成：推到 `dice/p5-v`，开草稿 PR，目标 `dice/pets5-integ`。PR 正文第一行写 `STATUS: DONE`，或 `STATUS: PARTIAL 还差…`，或 `STATUS: BLOCKED 因为…`；贴真实输出，发现 p5-a、p5-b 的问题逐条列出，不替它们改。时间不够就先推能跑的部分。结束时用中文写三五句总结。