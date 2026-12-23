# 选宠物：接口与做法 v1（pets5 组长定，2026-12-23）

只放任务说明，这个分支不合并。先读本分支的 `RULES.md`，两边冲突时以 `RULES.md` 为准。

## 1. 五个
| id | 名字 |
|---|---|
| peng | 阿蓬（默认） |
| douya | 豆芽 |
| gudu | 咕嘟 |
| mashu | 麻薯 |
| mian | 绵绵 |

别的值一律当 `peng` 显示，但不许存进服务器。没有解锁，没有收费。名字以后可能改，只写在一张表里。

## 2. 服务器
- 存在会员表：`ums_member.pet varchar(16) NULL`，照 `hero_bg` 的做法（迁移 `chengyinhub-admin/sql/migration_20261217_member_hero_bg.sql`、`UmsMemberMapper.xml`、`SelfMemberVO`、`ApiUmsMemberController`）。只写迁移文件，不执行。
- `POST /api/user/pet`，表单参数 `pet`。要登录，只改自己。五个以外的值回 400，什么都不改。同一个值再发一次照样成功。成功回 `{"code":200,"data":{"pet":"mashu"}}`。
- `POST /api/user/info` 看自己时多一个字段 `pet`；**没选过就是 null**，不替他填 `peng`。看别人时不出现这个字段。
- 一局开始（掷骰合同的 `start`，在分支 `dice/m2-contract` 的 `contract/dice-run/README.md`）：手机会带 `pet`；没带就读会员表；都没有就 `peng`。这一处由 backend 组接，我们只提供读的方法。

## 3. 手机上存哪
- 小程序：`chengyinhub-xcx/utils/pet-choice.js`，纯逻辑，网络和存储从参数传进来，node 能直接测：
  - `current()` → 当前账号正在用的 id，同步返回，永远有值；
  - `choose(id)` → Promise。先存本机、界面马上变，再发服务器；发不出去就记成「待发」，不报错挡人；
  - `sync(serverPet)`：拿到自己的资料以后调。
- 本机按账号分开存：`{ "<会员 id 或 guest>": {pet, pending} }`。换账号立刻换成那个账号的，不串。
- 谁说了算，按这个顺序：① 本机有「待发」的 → 用本机的，并重发；② 服务器有值 → 用服务器的，盖掉本机；③ 服务器是 null、没登录时选过 → 用没登录时选的，发上去一次；④ 都没有 → `peng`。
- 连点几次换来换去：最后一次说了算，早发晚回的回应不能盖掉后选的。
- App 同样的规则，写成纯 Swift。

## 4. 卡片和面板
- 位置：个人页「我的资产」，现有「账户余额」「通行证与礼品」旁边加一张**同款**卡片，标题「我的伙伴」，右边同样的箭头，里面是当前那个宠物。商家视角不出现，和「通行证与礼品」一样。现有两张卡片、间距、字号都不改。
- 三张并排时「通行证与礼品」「账户余额」不能被截断，320 宽也不行。放不下就在汇报里给两种摆法的截图，由组长选，不自己缩字号。
- 点开是现有的底部面板（`components/cy/sheet`），**不新增页面**。
- 五个横着排，中间那个大、会动；左右滑着换，滑到边不空。点中间那个，它有反应（`poke`）；换到中间时 `cheer` 一次再回 `idle`。
- 中间那个下面是名字，正在用的那个名字旁有一个勾。底部一个按钮「就它了」；中间就是正在用的那个时，按钮是不可点的样子。按下去：面板收起，卡片马上换成新的。
- 除了标题、名字、按钮，没有别的字。没网也能选。
- 减弱动态：不自动动，换的时候直接换。图没到时先显示不动的那张，不闪空。
- 读屏：每个宠物读名字和「正在用」，按钮读得出能不能点。

## 5. 图
- 取法：`<图床前缀>/<pet>/<动作>@small.webp`。一格 240 × 254，8 列，从左到右、从上到下。不动的那张：`<pet>/still@small.webp`，就一格，取自 `idle` 第 12 帧（从 0 数）；第 0～4 帧正好闭着眼，不能拿来当不动的图。
- 帧数和帧率照 `dice/pet-integ` 分支的 `chengyinhub-xcx/pages/playrun/components/run-pet/clips.js`，不自己改。那个分包是独立的，别处引用不到，面板需要的三个动作（`idle` `poke` `cheer`）抄一份，并写检查保证两边一样。
- 五个的格子、帧数、脚底位置完全一样。图由组长在本机出，还没上传：前缀写成一处常量，先留空或用假图。阿蓬的现成图在本分支 `proto/run/site/pet/`（一格 480 × 508），另外四个先用它顶着看版式，截图里写明是顶替的。
- 面板打开才取大图，关上就放掉。同一时间解开的大图不超过两张。个人页首屏只多取一张 `still`。

## 6. 分工和文件
| 编号 | 做什么 | 只能写 |
|---|---|---|
| p5-a | 面板和卡片 | `chengyinhub-xcx/subpackageMember/components/cy/pet-picker/`；`subpackageMember/components/cy/profile/index.{js,json,wxml,wxss}` 里只加卡片和接线 |
| p5-b | 接口与保存 | `chengyinhub-admin/sql/migration_20261223_member_pet.sql`；`ApiUmsMemberController`、`UmsMember`、`SelfMemberVO`、`UmsMemberMapper` 及对应的 xml、现有会员服务里照 `heroBg` 加的几处和它们的测试；`chengyinhub-xcx/utils/pet-choice.js` 和它的测试 |
| p5-c | App 同样的卡片和面板 | chein-app：`CheinUI/Sources/L22StoryRun/PetPick/` 和它的测试 |
| p5-v | 验收检查 | `chengyinhub-xcx/scripts/pets5-check/` |

分支 `dice/p5-a` 这样起，小程序和后端从 `origin/dice/pets5-integ` 拉，草稿 PR 的目标也是 `dice/pets5-integ`。

## 7. 要验的
五个都能选、能换；没网时选了，回来能补上；没登录时选，登录后带过去；换账号不串；服务器有值时盖掉本机；连点只算最后一次；旧用户默认阿蓬；开局拿到的就是选中的；商家视角没有这张卡；最窄 320 不截断；减弱动态；重复提交；乱填的值被拒。
没跑过的写「未验」。
