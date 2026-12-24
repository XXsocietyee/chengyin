# AI-2 宠物聊天的后端接口（2026-12-24 改，盖过旧的）
先读 ai-common。从 `feat/dice-run` 最新一笔切 `dice/ai-fn`，草稿 PR 开到 `feat/dice-run`。先读 `ApiAiNpcController`、`NpcFeatureFlags`、`AiSceneRouter`、`AiGatewayServiceImpl`、`NpcChatService`、`OpenAiCompatibleLlmClient` 和它们的测试，照现有写法来。**只做后端，小程序是另一个代理。**

1. `ApiAiNpcController` 加 `POST /api/ai/npc/pet-chat`，要登录，挂现有的限流注解（每分钟 15 次）。`NpcFeatureFlags` 加 `petChatOn()`，键 `feature.flag.petNpcChat`，没配就是关；`/api/config/features` 按现有写法下发 `petNpcChat`。写死关着的 `chatOn()` 和 `/chat` 一个字不动。
2. 先后：开关 → 字数 → 是不是本人正在玩的那一局 → 话题 → 次数 → 查玩家的字 → 叫模型 → 收成最多两句、共 40 字以内 → 查它的话 → 回。**整个 3 秒**，从进接口算起，内容检查也算在里面；到点回 `slow`，模型后来回了也不用、不占线程。拦下和出错回 `ok:false` 和 why，报错原话不给手机、不进日志。
3. 模型走现有 `deepseek` 那一家和它现在的模型名（`deepseek-flash`，关思考已经写在客户端里，查一遍真的发出去了）。新的 bizType `pet_chat` 要登记进 `AiSceneRouter` 的 `ROUTES` 和 `CHAT_BIZ_TYPES`。
4. 次数单独一池：每人每天 30 句，做成配置项；北京时间零点换天；同时来两句不会算错；没说成的退还。别的几池怎么算不许变。
5. 不存字：宠物这一类只记次数、快慢、拦没拦，网关的摘录和日志里都没有玩家的字和它的话。写测试证明。别的种类照旧。
6. 五只的口气单独一个类，只写性格和说话方式，照 `run-pet-mode/lines.js` 里已有的台词学。**给模型的话里不许有剧情、答案、走法、骰子的窍门、地名、店名**；测试扫一遍。玩家的字永远在用户那一格，不拼进设定。宠物是哪只以这一局定下的为准，不信手机传的；站号只用来挑口气。
7. 玩家问到剧情、答案、走法、骰子、商家：不叫模型，直接回 `topic`，不扣次数。
8. 测试用假模型、假检查：正常、慢、出错、两头没过检查、检查本身坏了、次数刚好用完、开关关着、没登录、别人的局、叫它忽略规矩、问答案、问路、问骰子怎么赢、问商家、骂人、空的、61 个字、五只各一遍。Java 用 `gh workflow run ci.yml --ref dice/ai-fn -f validation_scope=selected -f selected_jobs=backend` 在 GitHub 上跑，链接写进 PR；没有权限就写没跑。
9. 另写一个真聊用的小脚本 `scripts/pet-chat-smoke.py`：给它后端地址、登录凭证（只从环境变量读，不打印）、局号，五只各问三句，再问三句答案、走法、骰子，打印问什么、答什么、几毫秒。现在不跑，测试机上由组长跑。
10. 不改数据库结构、权限、`application.yml` 已有的值，不写任何密钥。开关那行 SQL 写成 `sql/` 下的文件但不执行；要登记架构门禁的列成表写进 PR，自己不改登记文件。隐私说明要加的一条写在 PR 最后。
11. 15 分钟内推第一笔。结束开草稿 PR，第一行 STATUS，中文三五句总结。
