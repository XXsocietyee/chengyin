# 掷骰一局：接口合同 v1

- `rules.js`：参考实现，纯函数。`dice-run-cases.json`：三端共用考题。`node contract/dice-run/check.js` 跑一遍。
- `mock-server.js`：假服务器，`node contract/dice-run/mock-server.js 8787`，照本合同回应，能从开局玩到结局；用法在文件开头。`node contract/dice-run/mock-check.js` 自检。
- `samples.json`：每个状态一份完整的服务器回应，各组件的 `demo.js` 直接用。
- 数字有出入时，以考题为准。要改合同找后端组长，不自己改。

## 1. 接口

全部在 `/api/play/check/run/` 下，表单参数，和现有 `/api/play/check/*` 同一种写法，要登录。
公共参数：`topicId`（必填）、`activityId`（活动局才有）、`sessionId`（拿到以后每次都带）。

| 方法 | 路径 | 另外的参数 | 什么时候 |
|---|---|---|---|
| GET | `state` | `pet`（可不传，只用来填开局前台词里的名字） | 随时，只读。还没开局时 `phase=START` |
| POST | `start` | `pet=peng\|douya\|gudu\|mashu\|mian` | 开局那一掷。没有局就先建局。宠物从这一刻起定死，中途换了下一局才算。没传 `pet` 就用会员选过的那只，再没有就是阿蓬 |
| POST | `points` | `hp` `sta` `luck` | 分点 |
| POST | `roll` | `at=mid\|end` | `canRoll` 等于这个值时 |
| POST | `reroll` | `at` `seq` | `canReroll=true` 时，花 1 点体力再掷一次，有几点就能再掷几次。`seq` 传这一颗的 `rerolls`；重发只扣一次。没过也不自动定，不想掷了走 `accept`。不传 `seq` 是旧版：只再掷一次，掷完就定 |
| POST | `nudge` | `at` `seq` `rerolls` | `canNudge=true` 时，花 1 点幸运，这一颗的总点数 +1，可以连着花，够了就算过。`seq` 传这一颗的 `nudges`；重发、连点只扣一次。开局那一掷不能用 |
| POST | `accept` | `at` `rerolls` | 不重掷，认了 |
| POST | `heal` | `what=hp\|sta\|all` `seq` | 球撞满以后。`seq` 传 `heals[what]`；`all` 是一颗球补齐所有归零的，`seq` 传 `heals.hp+heals.sta`。带 `ball=1` 是弹满 `healTo.ball.hits` 下的球：`what` 只收 `hp`、`sta`，一次补 `ball.n` 点，没归零也能补，补到上限为止；离上次补完或归零那一刻不到 `ball.wait` 秒回 `DR_TOO_SOON`，过一秒再交同一个 `seq`。手机收不到晃动数据的带 `ball=2`：不看这个时间，只在那一样归零时收。`healTo` 里没有 `ball` 就是还不认它的后端 |
| POST | `deed` | `stop`（第几站，从 1 数） | 宠物模式里这一段路的小游戏赢了。算做成一件事，同时发奖励，都在这一次里。每站一次，再玩再赢也不再给 |
| POST | `touch` | `stop` | 摸一件：花 1 点幸运，随机得一样。只能摸现在该去的那一站或走过的站，每站一次；重发回现在的样子，不再扣、不再掷。摸到什么看 `touched` 里这一站那条 |
| POST | `take` | `stop` | 宠物在这一段路上挖到了零件，放进背包。只有 `stop` 一个参数：是哪一件由服务器按这一局冻住的配置定（就是 `leg.part` 那一件），另外传的名字、图、代号一概不看。只收现在该去的那一站，每站一件；重发、连点、两台手机都只有一件，回现在的样子，走过那一站以后重发也不报错。这一站没配零件、或者是安静的站，回 `DR_BAD_REQUEST`；别的站、路走完了回 `DR_ORDER` |
| POST | `side` | `seq` `payload`（JSON 字符串） | 交支线那道题。`seq` 传 `side.tries` |
| POST | `check` | `stop` `seq` `payload`（JSON 字符串） | 逐项判题：连线、分类、排序、选字，有没有掷骰都能用。没有掷骰的局传 `nodeId`。见第 9 节。`seq` 传 `judges[站号].seq`，没有就是 0；支线的题 `stop=0` |
| POST | `hint` | `stop` `seq` | 用 1 点幸运换这一站下一条提示。`seq` 传 `swaps`。成功以后照现有接口去看那条提示，不再扣东西。`stop=0` 是支线的提示：点了就给下一条，不扣东西，`seq` 传 `side.hints.length`，字直接在 `side.hints` 里 |
| POST | `item` | `do=use\|drop\|take` `stop`（哪一站送的） | 用掉、丢掉、把放不下的装进背包。问话送的那件另外带 `from=ask`，摸到的带 `from=touch`，挖到的零件带 `from=part`，不传就是答对送的那件。零件只收 `do=take`，`use`、`drop` 回 `DR_ORDER` |
| POST | `ask` | `stop` `i`（第几句，从 0 数） | 宠物模式里问了这一句。带着东西就给，一站只给一次；没带东西也可以调，原样回整份状态，所以手机不用知道哪一句有 |

每个接口成功都回**整份一局状态**：`{"code":200,"msg":"…","data":{…}}`。组件的 `run` 属性就是 `data`。

答题、到站沿用现有接口，不变。它们会改一局的状态，所以**交完题、走完站以后再 GET 一次 `state`**。

票夹在进游戏以前要先备骰子、定底色，所以 `/api/registration/list` 的 `cmsTopic` 里多给两样：`lookJson`（外观和配色，和公开主题列表同一份，没设就没有值）、`diceOn`（现在新开一局有掷骰才有，值是 `true`；没有就不出这个字段）。已经开着的局以 `state` 为准。

## 2. 一局的状态

```jsonc
{
  "v": 1,
  "enabled": true,              // false 时没有别的字段：照今天的样子玩，一个骰子都不出现
  "pet": "peng",                // 这一局是谁。开局掷完才有，之前是 null：先用玩家当下选中的
  "sessionId": "123",           // 字符串
  "stateVersion": 12,
  "phase": "PLAY",              // START 没掷开局 | POINTS 等分点 | PLAY 走故事 | ASK 没掷过、在问要不要重掷 | DONE 结尾掷完
  "canRoll": "mid",             // "" | "mid" | "end"
  "road": {"now":4,"over":false,"nodeId":"9004","chapterId":"702"},   // 该去第几站；over = 走到终点站了，这条路走完，这时 now=0。nodeId、chapterId 是「接着上次」要回到的那一站和那一章，走完了是最后走的那一站
  "answers": [{"stop":1,"nodeId":"9001","kind":"choice","payload":{}}],   // 已经走完的各站，玩家当时交的那份（和提交的格式一样），回看用。跳过的、没存到的 payload=null
  "stat": {"hp":5,"sta":8,"luck":1},          // 分点以前是 null
  "caps": {"hp":5,"sta":10,"luck":5},
  "zero": ["sta"],              // 归零的，要先进恢复球。两样都归零就两样都在
  "heals": {"hp":0,"sta":1},    // 各恢复过几次，也是下一次 heal 的 seq
  "healTo": {"hp":2,"sta":3,"hits":3,"ball":{"hits":60,"n":1,"wait":12}},        // 撞回几颗、每颗撞几下
  "need": {"start":11,"mid":16,"end":22},
  "place": {"afterStop":3,"afterLine":1,"afterChapter":"","afterKey":"",   // 骰子长在第几站之后、哪一段的末尾。正文（`text`）和一章的结语（`type=cap` 且 `cap=end`）都能放；这一站之后、下一站之前跨到下一章开头也能放。`afterLine` 只数正文，不数结语，放在结语后面要写 `afterKey`。afterKey 是正文段落的 key，有就用它，没有才用第几段。段落 key 只在一章里不重复，要和 afterChapter（章 id）一起认；没写章，就只在这一站到下一站之间找，绝不在整条路线里找。作者写了 `afterPara` 才多一个 `"afterPara":2`：骰子放在 afterKey 那一块的第 2 段后面，从 1 数；没有这个字段就是最后一段后面
            "quiet":[2],"noBall":[5]},        // 宠物安静的站；去这几站的路上不弹撞球，等到下一站再弹
  "start": {/* 一颗骰子 */},
  "suggest": {"hp":4,"sta":6,"luck":4},       // 只在 POINTS 时有：先替玩家分好的样子
  "mid": null,
  "end": null,
  "deeds": [1,2],               // 跟宠物一起做成的，按站号
  "made": [{"stop":1,"thing":"mailbox","part":"stamp"},{"stop":2,"word":"旧书店"}],   // 那几件事是在什么东西上做的，照 deeds 的先后，一站一条。thing 或 word、part 照作者配的，那一站没配就只有 stop。没做过，或者主题没配过宠物模式，是 []
  "gifts": [{"stop":1,"k":"hint","n":1},{"stop":2,"k":"luck","n":1}],  // 每件事给了什么。n=0：幸运已经满了，没加上
  "items": [{"stop":1,"id":"cake","in":"bag","name":"桂花糕","stat":"sta","d":2}],   // 一次答对送的。in=wait：背包满了，先放着
                                 // 问话送的那种多一个 "from":"ask"，名字、图是作者写的：{"stop":2,"from":"ask","id":"…","in":"bag","name":"…","img":"…","stat":null,"d":0}。stat=null 只能给人看，不能用
                                 // 摸到的多一个 "from":"touch"，别的字段和答对送的一样
                                 // 挖到的零件：{"stop":4,"from":"part","id":"rope","part":true,"in":"bag","name":"麻绳","stat":null,"d":0}。放不下的 in=wait，再多一个 "pending":true，装进背包以后就没有了。没有 img，手机照 id 用自己的图
  "leg": {"stop":4,"thing":"rail","part":"rope","play":"catch","count":7,"paper":"card"},   // 主题配过宠物模式才有这个字段。只给现在该去的那一站；没配、安静的站、走完了是 null。ask 里不标哪一句有东西
  "passes": {"2":1},            // 哪一站还有几条免费提示没看（小游戏送的、幸运换的）
  "swaps": 0,                   // 用幸运换过几次，也是下一次 hint 的 seq
  "touched": [{"stop":1,"got":"item","id":"cake"}],   // 摸过的站，按摸的先后。got：sta 体力 +1 | hp 生命 +1 | next 下一掷 +2 | item 小东西，这时才有 id
  "next": 0,                    // 攒着的「下一掷 +2」：2 或 0。下一次 roll 用掉
  "canTouch": true,             // 现在该去的这一站还能不能摸：没摸过、有幸运、没归零、还有东西可得
  "judge": null,                // 刚刚逐项判的那一题，见第 9 节
  "judges": {},                 // 每一站判到哪了，键是站号，支线是 "0"。重进、换手机、在主线和支线之间来回，都照这里摆回来
  "words": [{"stop":6,"text":"灯"}],          // 排序拼出来的大词，答对才有；作者没填就没有这一条
  "misses": {"2":1,"0":1},      // 每一站答错过几次，键是站号，支线是 "0"。没有这一站就是一次没错。加起来等于 tally.wrong
  "log": [{"k":"sta","n":-1,"why":"stop","stop":3,"text":"走到旧书店 -1"}],  // 最近 12 次变化，新的在前。why：stop wrong clean pet reroll nudge heal use swap touch
  "tally": {"first":2,"wrong":3,"act":4},     // 一次答对几题、答错几次、走过几站
  "say": {"lead":"跟我摇骰子\n决定你的点数","start":"…","mid":"…","end":"…"},   // end：作者没写就没有这个字段，手机用宠物自己的话；写了，没轮到以前是 ""
  "hasClue": true,              // 作者写没写线索，开局以前就有。false 时赢了也没有东西可递，别演递纸条
  "clue": null,                 // 线索。开局赢了或路上赢了才有
  "miss": null,                 // 路上没掷过时接的那一句
  "side": null,                 // 支线，路上赢了才有
  "ending": null,               // 结尾掷完才有
  // "ahead": {…}               主题配了第 10 节那几样、而且现在能掷，才有这个字段：掷 canRoll 那一颗会有什么加成、掷几颗
  "echo": [{"stop":4,"text":"…","after":["…"]}],            // 玩家在剧情选择里选过的话，服务器存着，换手机也在。支线的 stop 是 0。after 是选完以后已经给他看过的那几段；一站选了几步就有几条，按先后；没走到的分支不下发
  "card": null                  // {"serial":"004217","completedAt":"2026-12-23 20:15"}
}
```

一颗骰子（`start` / `mid` / `end`）：
```jsonc
{
  "kind": "mid", "n": 9, "need": 16, "total": 16, "ok": true,
  "crit": false,                // 掷出 20
  "lucky": false,               // 落在幸运面上
  "luck": 4,                    // 掷的那一刻有几颗幸运，1～luck 是幸运面。开局没有这个字段
  "bonus": [{"k":"hp","n":1},{"k":"deed","n":1,"stop":2},{"k":"clue","n":2},{"k":"side","n":2}],   // 另外还有 {"k":"touch","n":2} 摸来的下一掷 +2、{"k":"luck","n":3} 花幸运补的，只有一条，n 是补了几点
  "canReroll": false, "rerolled": false, "rerolls": 0, "final": true,
  "canNudge": false, "nudges": 0,             // 路上、结尾才有：能不能花幸运补、这一颗补过几次
  "first": {"n":8,"total":9,"luck":1},        // 重掷过才有：重掷以前那一次
                                // 主题配了第 10 节那几样，还可能有 rolls、mode、why、fumble，bonus 里还可能有 thought、mod
  "extra": 3, "base": 6         // 只有开局有：宠物补了几点、一共可以分几点
}
```

支线：
```jsonc
{"title":"…","lines":["…","…"],"tries":0,"done":false,
 "hints":[],"hintLeft":2,       // 看过的提示、还有几条没看。作者没写就是 [] 和 0，不出「提示」按钮
 "question":{"kind":"story","kit":"branch","config":{"enabled":true,"steps":[…]}},   // 已去掉答案。没有题就是 null，读到就算做完
 "reply":null,                  // 最近一次交题的回话
 "gift":null}                   // 做完才下发
```
`kind`：`choice image spell order match sorting story`。`kit` 和 `config` 与现有玩法的下发格式一字不差，`payload` 也和现有玩法提交的一样。
剧情选择一次只下发现在这一步：`{"enabled":true,"steps":[{"id","title","body","terminal":false,"options":[{"id","label"}]}]}`，交 `{"optionId":"…"}`。服务器换到下一步，下一次的 `seq` 还是 `side.tries`；走到 `terminal` 的那一步才 `done`。选了会去哪不下发。

结局：
```jsonc
{"version":"whole","endingId":"…","replace":false,"lines":["…"]}
```
`version`：`whole` 圆满；`regret` 遗憾；`plain` 没掷过，但作者没写遗憾版，原结局照给，什么都不接。
`endingId` 是现有的结局代码（`PlayJourneyStoryServiceImpl.endingCode`，从 `ending.endings` 里挑），有没有结局章都给；一个结局代码都没有的主题才是 null，照样有 `lines`。`replace` 换掉的是掷完以后结局页的正文，最后一站里已经读过的不收回。
`replace=false`：原来的结局照讲，后面接 `lines`。`replace=true`：结局里的图留着，字换成 `lines`。没选中的那一版不下发，也不提它存在。

## 3. 规则（公式）

- 骰子由服务器掷，1～20 均匀。
- 开局：`n==20` 或 `n>=start 门槛` 赢。可分 `base = max(6, n)`，加起来等于 `base`。生命 1～5，体力 1～10，幸运 0～5。（生命、体力至少 1：不然故意分 0，马上撞球白拿 2 颗心。）
- 建议分法：`hp=luck=⌊base×0.25+0.5⌋`，剩下的给体力；体力超过 10 就退回来，先补生命再补幸运。
- 加成：每颗心 +1；最近做成的事每件 +1，最多 3 件；**路上**再加 开局赢来的线索 +2；**结尾**再加 做完支线 +2。
- 输赢，按这个顺序看：
  1. `n==20`：赢，`total=20`，不算加成
  2. `n<=luck`：赢，`total=n`，不算加成
  3. `total = n + 加成`，`total>=门槛` 赢
- 重掷：没掷过、有幸运、没重掷过。幸运先归 0，再掷。加成用第一次那份，中间多做的事、掉的心都不算。重掷完就定了。
- 赢了、或者没有幸运，掷完就定（`final=true`），不用 `accept`。
- 差一点就花幸运（`nudge`）：没过、还没认，而且差的点数（`need-total`）不超过手里的幸运才能花，不然花了也过不了，回 `DR_NO_LUCK`。体力、生命归零时也能花：再掷常常正好用完体力，补一点就过了。每次幸运 −1、`total` +1，记进 `bonus` 的 `luck` 那一条。骰面 `n` 不变，`lucky`、`crit` 不重判。`total>=need` 就算过，和掷过了一样定下来，支线照开。补过以后再花体力重掷：新的一颗从头算，补的点不带过去，`nudges` 回到 0，花掉的幸运不退；`first.total` 是重掷以前实际的总点数，含补的。
- 摸一件（`touch`）：体力 +1、生命 +1、下一掷 +2、一件小东西，四样机会相同。已经满的（体力满、生命满、已经攒着一个 +2、背包满 6 格）先拿掉，在剩下的里面机会相同；四样都没得给就不扣，回 `DR_FULL`。小东西按站号照道具那张表轮（第 1 站桂花糕，第 2 站护身符……），和答对送的、问话送的分开认，互不顶掉。「下一掷 +2」在下一次 `roll`（路上或结尾）进加成，掷出 20 或落在幸运面也算用掉；重掷沿用第一次那份。归零时不能摸。
- 不用这两样的局，除了多出来的字段，和以前一字不差。
- **有对错的题**：选择、选图、选字、排序、连线、分类、估数（`choice image spell order match sorting estimate`）。只有它们答错扣生命、一次答对给幸运。拍照、罗盘、留言、剧情选择都不算。
- 到站：体力 −1；有对错的题一次答对，幸运 +1（封顶 5）。**走到终点站那一次不扣体力**，免得撞球挡在结局前面。作者可以指定哪几站扣体力（`staStops`，10 站以上的路线用）、哪几站给幸运（`luckStops`），不填就是每一站。用「跳过」离开的站：不扣、不给、不算跟宠物一起做过，但算走完了。
- 支线那道题：一次答对幸运也 +1，答错也扣生命，不扣体力。
- 答错：生命 −1，**第一次也扣**，到 0 为止。`safeStops` 里的站不扣。
- 小游戏赢了（`deed`）：这一站的题还没做完、而且有没看过的提示，就送这道题的下一条提示（`k=hint`，去看时不扣东西）；不然幸运 +1（`k=luck`，封顶 5）。给哪一种由服务器定，手机不能选。
- 主题配过 `petStops` 的：这一站没写 `play`，`deed` 不收（`DR_BAD_REQUEST`）。比大小、二十面骰和别的小游戏一样，赢了就给，每站一次。没配过的主题不受影响。
- 问话送的东西和答对送的共用 6 格背包，分开认；`ask` 只收走过的站和现在该去的站。
- 挖到的零件（`take`）：`petStops` 里这一站的 `part`。占一格，和别的东西共用 6 格，满了先放着，腾出一格再用 `item` 的 `do=take` 装。不能丢、不能用；不加体力、生命、幸运，不进 `log`、`deeds`、加成和 `tally`，不影响判定和结局。拿没拿都能往下走，走过去就不能再拿。这一站的小游戏记成做过（`deed`）那一刻零件从背包拿掉（装着的、等着的都拿），格子空出来，之后再 `take` 不变、不报错。归零时也能拿。和同一站别的东西分开认，不算进护照里「漏掉的」。
- 道具：有对错的题一次答对，那一站送一件，`桂花糕（体力+2）→ 护身符（幸运+1）→ 旧车票（纪念品，不能用）→ 创可贴（生命+1）→ 凉茶（体力+3）` 按站号轮着来，第 6 站又是桂花糕。背包 6 格，满了先放着。已经是满的不让用。`itemStops` 可以指定哪几站送。这一份和主题自己配的物品、线索分开记，手机上放在一起显示。
- 幸运换提示：1 点换 1 条，不论第几条。一次一条，看完再换。要这一站还有没看过的提示才能换。
- 「一次答对几题」只算有对错的题，而且没看过提示；幸运和道具不管看没看过提示。
- 答错次数：有对错的题每错一次加一，不扣生命的站也算。
- 归零：生命回到 2，体力回到 3，不限次数，不收费。归零只挡掷骰，不挡答题、到站，也不清掉题目和已填的内容。**这三个数永远不能让人走不到结局。**
- 路上那一掷：走过指定的那一站以后才有。有支线就有；只有线索没有支线，开局没赢到线索的才有。走过了还没掷，随时能补，但不掷它就掷不了结尾。**那一站被分支绕过去了，这一局就没有路上那一掷，也没有支线，不挡结尾。**
- 结尾那一掷：**这条路走完**（现有走站引擎走到任何一个终点站，本局变成 `COMPLETED`）、路上那一掷定了以后。不要求每一站都走过，不许拿站数去数。支线没做完也能掷。
- **站号从哪里来**：掷开局的那一次写回里，把这一局冻住的发布快照里作者排的站序存进 `run.order`（nodeId 数组，和玩家看到的站点列表同一个顺序），分支局、直线局都存。站号 = 在 `run.order` 里的位置，从 1 数，以后只读它。不许从 `State` 的 `nodeStates`、`nodeOrder` 或实时主题里数；作者后来删站、下架站，号不变，那一站照样占着号。没开局时用已发布快照的同一个顺序。发布过、却没有发布快照的老主题，用开局那一刻的站序，另记在这一局快照的 `diceStations` 里，只有掷骰读它。现在该去的站不在里面，回 `DR_NEED_UPDATE`。
- 开了掷骰的路线不许绕回走过的站（`allowLoop`），发布时拦下。
- 站号不是玩家走到的第几个。`deed` 只收走过的站和现在该去的站；`check`、`hint` 只收现在该去的站。

## 4. 重复请求

不用传请求号。每一掷、分点一局只有一次，服务器自己认得：再发一遍，或者两台手机一起发，都回已经定下的那一份。`heal`、`reroll`、`nudge` 和 `side` 用 `seq` 认，`touch`、`take` 一站只认一次。`nudge` 的 `seq` 只在这一颗里数，重掷以后从 0 重新数：重掷的回应到了再发下一次 `nudge`，别把重掷以前没回的那次再发出去。
收到 409 `DR_CONFLICT`：两边同时改了，重新 GET `state` 再决定，不要自动重发。
`nudge`、`accept` 带上玩家点按钮时这一颗的 `rerolls`（第一次为 0）。另一台手机已再掷则回 `DR_CONFLICT`，重读显示新结果，等玩家重新选，不把旧决定补到新骰子上。旧客户端省略此字段时沿用原行为。

断网：GET `state`。骰子有结果就演那个结果，没有就让玩家再扔。

## 5. 错误

回应带 `code`、`msg`（给玩家看的中文）、`errorCode`。

| errorCode | code | 意思 |
|---|---|---|
| `DR_LOGIN` | 401 | 没登录 |
| `DR_BAD_REQUEST` | 400 | 参数不对 |
| `DR_POINTS` | 400 | 分点加起来不对或超过上限 |
| `DR_NOT_YOURS` | 404 | 这一局不存在，或不是你的（两种不区分） |
| `DR_OFF` | 409 | 这个主题没开掷骰，或是多人局 |
| `DR_ORDER` | 409 | 还没轮到这一步 |
| `DR_ZERO` | 409 | 归零了，先恢复。掷、摸一件都是它；补点不看这个 |
| `DR_NO_STA` | 409 | 没有体力可以再掷 |
| `DR_TOO_SOON` | 409 | 恢复球弹得太快，过一秒再交，不用报错 |
| `DR_NO_LUCK` | 409 | 幸运不够：换提示、摸一件时一点都没有，或者补点时差得比手里的多 |
| `DR_SETTLED` | 409 | 已经定了 |
| `DR_FULL` | 409 | 已经是满的，东西没用掉；摸一件时四样都没得给，幸运没扣 |
| `DR_BAG_FULL` | 409 | 背包满了，先用掉或丢掉一件 |
| `DR_ENDED` | 409 | 这一局已经结束（作废、重开）；没有掷骰的题次数用完、过时也是它 |
| `DR_WAIT` | 409 | 题目答错以后要等一会儿，`data.wait` 是秒数。只有没有掷骰的局会遇到 |
| `DR_CONFLICT` | 409 | 同时改了，重新读 |
| `DR_NEED_UPDATE` | 409 | 现在该去的站不在这一局冻住的站序里，提示更新。没掷开局就到了站不报错：不会掷的老版本，这一局按没开掷骰走完，`enabled` 从此是 `false` |

出错时什么都不改。

## 6. 发布者填的（主题 `journeyRules.diceRun`）

```jsonc
{
  "enabled": true,
  "startNeed": 11, "midNeed": 16, "endNeed": 22,      // 5～20 / 8～26 / 8～30
  "afterStop": 3, "afterLine": 1, "afterChapter": "", "afterKey": "",   // 第几站之后（不能是终点站）、第几段；章和段落 key 一起写
  "afterPara": 2,   // 可不写：afterKey 那一块正文里的第几段，从 1 数；一个换行就是一段，空行不算。不写就是最后一段。没写 afterKey 却写了它、不是大于 0 的整数，保存时拒绝；超过那一块的段数，发布时拒绝
  "lead": "", "sayStart": "", "sayMid": "", "sayEnd": "",   // 空着用默认；只有 sayEnd 没有默认
  "clue": "", "miss": "",
  // 掷输给的东西 loseGive、结尾掷之前按路上输赢换的台词 sayEndIf，见第 11 节，都可以不写
  "side": {"title":"","lines":["…"],"gift":"","question":{"kind":"story","kit":"branch","config":{},"q":"","ok":"","no":"","hints":["",""]}},  // 可以整个没有
  "win": ["…"], "lose": ["…"],                        // 圆满、遗憾各接哪几段
  "bad": [{"endingId":"…","lines":["…"]}],            // 某个结局的遗憾版，整段换掉
  "heal": {"hp":2,"sta":3,"hits":3},                  // 1～5 / 1～5 / 1～6
  "staStops": null, "luckStops": null, "itemStops": null,                // null = 每一站；数组 = 只有这几站；[] = 哪站都不
  "safeStops": [], "quietStops": [], "noBallStops": [],
  // 加值、念头、封顶、优势劣势、掷完打标签：bonusCap thoughtBonus mods advantageIf disadvantageIf outcomeTags，见第 10 节，都可以不写
  "petPaper": "card",                                 // 整条线一张纸：card letter poster sketch notice note ticket
  "petStops": {"4": {"thing":"rail","part":"rope","play":"catch","count":7}}    // 每一站的宠物模式，按站号。整个可以没有
}
```
- 支线、线索、`win`、`lose`、`bad` 都可以不写。`lose` 和这个结局的 `bad` 都没写，没掷过就是 `plain`。`bad` 只按结局代码对，对不上任何结局的，发布时拦下，不能悄悄不生效。
- 支线的题：`config` 就是那个玩法现有的配置段。选择 `qa`（`mode=PICK`），选图 `qa`（每个选项都带 `img` 和 `alt`，可以 2～6 张；有一个没图就还是 2～4 个），选字 `hangman`，排序 `sort`，连线 `match`，分类 `classify`，剧情选择 `branch`。`q` 是题目，最多 60 字，只有选字用（`hangman` 自己没有题目栏），下发时在 `question.q`。`ok` 答对以后说的，最多 300 字；`no` 答错以后说的，最多 300 字；都可以不写，七种题都有；选择和选图的选项自己写了 `fb` 就先用 `fb`；选字题的 `wrongReplies` 命中了就先用命中的那句。交完题从 `side.reply` 回，不进 `question`。支线名字最多 40 字。`hints` 支线的提示，最多两条，每条最多 120 字，按先后给；不写就没有提示按钮。
- 连线可以多填 `extra`：`[{"id","label"}]`，右边多出来的几条，`right` 加 `extra` 最多 7 条。下发时混进 `right` 一起打乱，不说哪条是多的。没填就和今天一样，左右条数必须相同。
- **每一站的宠物模式 `petStops`**：字段全部可以不写；不写剧情，不写地点。
  - `thing` 立着什么：`gramo telegraph clock rail portico camera frame mailbox sign gate tree safe well meter radio boat seal crate`；没有东西就写 `word`，1～4 个字，两样只写一样。
  - `part` 路上刨出来的：`crank knob hand rope wing film lens stamp key ring leaf bulb bucket brush coin`。
  - `play` 玩哪个：`turn code strike catch hide pose fit toss hop light watch dice d20 ask`。
  - `count` 只有 catch、toss 用，3～20。`item` 只有 catch、toss 用，`part` 或 `petPaper` 里的代号。`cover` 只有 hide 用，`column` 或 `tree`。`dc` 只有 d20 用，2～20。
  - `ask` 只有 `play=ask` 用，而且必须有：`{"open","more","items":[{"q","say","back":[{"t","say"}],"give":{"id","name","img","stat","d"}}]}`。items 1～10 句，back 最多 3 条，一站最多一句带 give。open、more、say 最多 120 字，q、t 30 字，name 12 字。give 的 stat 是 `hp sta luck` 或不写，写了才有 d，1～3。
  - 不认识的代号、超出的站号、用错地方的字段，发布时拦下。所有字进内容审核，图和别的图走同一个检查。
- 台词和故事里写 `{pet}`，服务器换成这一局那只宠物的名字（peng 阿蓬、douya 豆芽、gudu 咕嘟、mashu 麻薯、mian 绵绵）再下发，手机不用管。
- 站号按作者排的站序从 1 数（第 3 节）；超出站数的站号，发布时拦下。
- 存草稿只查格式和大小：没填完的（支线缺名字、缺故事、题没出完，选了章没选段，问话缺一句，遗憾版没选结局）原样存下，再读还在；发布时一项一项指出来，补齐才能发。代号不认识、字段用错地方、超过字数，存的时候就拒绝。
- 没有 `diceRun`：保存、发布、下发的内容和今天**逐字节一样**，字段都不出现。
- `enabled=false`：**内容照存**（草稿、复制、重开都带着），编辑页能原样读回来，再打开就接着用；这时只查格式，发布不查站号和段落。冻结进局的快照、主题详情、`nodes` 里当没有这个字段，玩家那边和没配过一字不差。
- 掷骰和本局状态（`stateEnabled`）可以一起开：站上有答对答错的话，也不会编成章节任务，剧情选择的 `effects` 照样记进状态、决定结局。检定、扣费、奖励、接着的下一段、章节完成要求和任务规则不能和掷骰一起用：草稿照存，发布时说是哪一站。以前服务器自己编进草稿的那份任务，开掷骰再存一次就去掉；作者动过的留着。没开掷骰的主题不变。
- 主题详情和 `GET /api/play/nodes` 的 `data.diceRun`（故事页一进来读的就是它，活动局也一样）只下发 `{"enabled":true,"v":1}`，没开就没有这个字段；其余全部拿掉。支线答案、线索、两版结局只出现在编辑器和审核后台。
- 所有文字进现有的内容审核。
- 排序题可以多填一个 `word`（拼出来的大词，1～6 个字），放在那道题自己的配置里。不进下发的题面，答对以后从 `words` 拿。没填就没有，手机别自己编。
- 选字题的候选字用现有的 `hangman.pool`，不新增字段；编辑器补一栏就行。
- 第一版：开了掷骰的主题不能同时有老的 d20 检定（`checkEnabled`），发布时拦下。一局只有一套生命。

默认的话：`lead`「跟我摇骰子\n决定你的点数」，`sayStart`「掷到 11，我给你看样东西。」（数字跟着门槛变），`sayMid`「那边好像有东西，要不要看看？」，`miss`「{pet}绕了一圈回来，什么也没找着。」。`sayEnd` 没有默认：没写时 `say` 里就没有 `end` 这个字段，手机用宠物自己的话。

## 9. 逐项判题（所有的局都能用）

原型里连线推上去一对就当场判，分类拽住分错的那一句，排序接不上的地方裂开。答案只在服务器，所以一步一问。
`payload`：
| 题 | 交什么 | 错了回什么 |
|---|---|---|
| 连线 match | `{"pair":["左id","右id"]}` 一次一对，左边全对上就算完，多出来的不用管 | `bad=[左id,右id]` |
| 分类 sorting | `{"cat":"这一轮的类","rows":["画面从上到下剩下的每一条"],"in":["划到这一类的"]}`，按类的顺序一轮一轮来 | `bad=[第一条分错的]`，它上面的都对 |
| 排序 order | `{"order":[…整份]}` | `bad=[每条缝下面那一项]` |
| 选字 spell | `{"text":"等她来"}` | `bad=[错在第几个字，从 0 数]` |

```jsonc
"judge": {"stop":5,"kind":"match","seq":2,
  "result":"wrong",             // step 这一步对，还没完 | solved 全部做完 | wrong 错
  "bad":["b","3"],
  "done":{"pairs":[["a","1"]]}} // 已经判对的，重进、换手机照它摆回来。分类是 {"placement":{条:类},"rounds":1}，rounds 是做完了几类（空的一类也算，全做完就等于类数），排序是 {"order":[…]}，选字是 {"text":"…"}
```
掷骰的局：
- 不算进题目自己的冷却和次数上限。
- 每错一步生命 −1、答错次数 +1，这一站就不算一次答对；支线也一样，错过就不给幸运。`safeStops` 里的不扣生命。重发同一个 `seq` 不多扣，回同一份。
- 暂时不能交（没到这一站、参数不对、判过的又交）：回错误，不扣东西。
- `solved` 以后，照现有接口把整份交上去（连线 `pairs`、分类 `placement`、排序 `order`、选字的字，就用 `done` 里的），完成这一站。直接整份交也行，和今天一样判；答错按一次算。
- 逐字猜词（hangman）那种选字，`text` 是整个词，本来就写好的字和中间的间隔符也算格子，一格一个；`bad` 按这个数。服务器比的时候也用整个词。
- **排序排错以后看一眼（`peek`）**：两条都要满足才下发：这道题填了大词，而且这一次判成 `wrong`（已经排错过）。这时 `judge` 里多一个 `"peek":{"text":"末班船","at":{"c":2,"a":0}}`，手机照它在每条上画出错位的碎字。连着接得上的几条算一截，`at` 只写每一截头一条该在第几条（从 0 数），后面的顺着往下数。别的情况一律没有这个字段：没填大词（排错几次都没有）、还没排过、排对了、重新来过以后还没再错、别的题型。题目下发、`GET state`、整份交的回应也守这一条，不提前带。掷骰的局、普通主题一样。
- **作者写的那句话（`text`）**：判成 `wrong` 时 `judge` 里多一个 `"text":"有一件放错了边。"`，和整份交错时玩家看到的是同一句（`outcomeRules` 里答错的回话，或者题目自己的答错反馈；作者按第几次错写了几句的，照现有规则挑）。作者没写就没有这个字段，手机用自己的默认话。只给答错的那句，答对以后的话还是整份交的时候给。名字已经换好，不用再换 `{pet}`。掷骰的局、支线、普通主题一样。支线原来的 `side.reply` 照旧。
- 分类的「类的顺序」就是下发的 `bins` 的顺序。重进、换手机从第 `rounds` 类（从 0 数）接着做，别拿 `placement` 里有没有条目去猜：有一类可以是空的。
- 选择、选图、估数一次就判完，用现有接口。

没有掷骰的局（老主题、普通主题、组队局、急停的局）：
- 同一个 `POST check`，用 `nodeId` 认题，不传 `stop`；`topicId`、`activityId`、`seq`、`payload` 一样。先照现有接口把这一题开起来（`/api/play/advanced/start`），没开就回 `DR_ORDER`。
- 回 `{"v":1,"enabled":false,"judges":{"9004":{"nodeId":"9004","kind":"match","seq":2,"result":"wrong","bad":["b","3"],"done":{…},"left":2}}}`，键是 `nodeId`。`left` 是题目还剩几次，不限次数是 null。没有生命、道具、幸运，也不动它们。
- 重进：`GET state` 带上 `nodeId`，判过就回同一份；没判过回 `{"v":1,"enabled":false}`，和不带一样。
- **一道题错几步只算一次。** 第一次错的时候算一次，和整份交错一样：题目自己的次数、冷却、答错的后果只走这一回。接着再错不再加，手里这道接着做，冷却也不拦，做完交整份也不拦。答对的一步不算。重发同一个 `seq` 不多算。
- **重新来过**：`payload={"again":true}`，判对的全拿掉，从头做，`seq` 接着数。之后再错，再算一次。冷却只拦这一下，没过回 `DR_WAIT`，`data.wait` 是还要等几秒。退出再进、换手机不是重新来过，进度和「算过一次」都还在。成功以后 `judges[nodeId]` 还在：`result` 是空字符串，`bad` 是 []，`done` 回到什么都没做，`seq` 加 1，`kind` 不变，`GET state` 同一份。从来没判过，才没有 `judges`。照现有接口重开一局，也从头算。
- 次数用完、过时、已经结束回 `DR_ENDED`，也不能再重新来过。
- 「一次答对」照旧看有没有错过：错过一步就不是，重新来过也不洗掉。
- 照样查：是不是本人（或本队）这一局、这一站现在能不能答、票和场次还有没有效。不是的回 `DR_NOT_YOURS` 或 `DR_ORDER`。
- `solved` 以后照现有接口把整份交上去才算完成，奖励和到站一样不变。没调过 `check` 的局，存的东西和现在一字不差。
- 每人每 10 秒最多 60 次，掷骰的局也一样。超了照现有的限流回应，手机等一下再发，不当答错。
- 回应里没有答案（排序的 `peek` 是唯一的例外，只在这道题有大词、并且排错过以后给）：分错、连错时只说错在哪一条。
- 排序题配了大词的，答对以后（逐项判到 `solved`，或者整份交对）回应里多一个 `words:[{"nodeId":"9004","text":"…"}]`，`POST check` 和带 `nodeId` 的 `GET state` 都有；没配、没答对就没有这个字段，不出大字。和掷骰的局 `run.words` 是同一份字。
- 手机退回「整份交」的情况：HTTP 404（老后端没有这个接口）、`DR_OFF`、`DR_BAD_REQUEST`（这种题不能逐项判）。别的错误照提示走，不退回。

### 选字题的残笔（主线、支线、普通主题都有）

选字（逐字猜词）下发的 `slots` 里，还空着的格子多一个 `stub`：这个字露在缺口外面的那几笔的轮廓，没有字本身。填上、答对以后就没有了。字体是马善政楷书，和两端匾上用的同一个。

```jsonc
{"i":0,"kind":"BLANK","stub":{
  "box":[20,-801,981,94],        // 整个字的框：左、上、右、下
  "o":[-0.08,-0.1],              // 缺口往哪边偏，就是原型里的 v.o，按格子的宽高算
  "d":[[786,-660,789,-669,…],…]  // 一圈一个数组，x y x y…，首尾相连。奇偶填充（evenodd），粗细已经在轮廓里，不用再描边
}}
```
- 单位是千分之一个字，y 朝下，0 是基线。放大多少、摆在哪，和自己画别的字用同一个算法：把 `measureText` 量出来的框换成 `box`，字号 `h*.9`，框的中心对格子中心。灯管那种材质照旧再描成管子。
- 缺口用 `o` 画：椭圆、毛边都照原型，画完把缺口里的抹掉。下发的轮廓比缺口多伸进去一点点，毛边不会露白。
- 字体里没有的字没有 `stub`，那一格就画一个空缺口。
- 提示揭开的字照旧是 `FILLED`，不带 `stub`。

### 排序题有没有大词（主线、支线、普通主题都有）

- 配了大词，题面里多一个 `"hasWord":true`；没配就没有这个字段，把右边让给字。
- 开场示范工具刷过去时，手机自己画一段没有字的墨，每道题都一样。大词和各条的位置照旧：排错以后看 `peek`，排对以后看 `words`。
- 摆出来的先后只看条目，不看答案；碰巧已经排好，就照样摆。

## 10. 加值、念头、优势劣势、掷出 1、掷输另一条路

六样配置全部可选。**一样都没写，下发和现在一字不差**，这一节的字段一个都不出（连 `fumble` 也不出）。写了任何一样，这一节才生效。接口、参数都不变，全由服务器算。

```jsonc
// journeyRules.diceRun 里
{
  "bonusCap": 6,        // 1～6。全部加值合计最多这么多，连生命那份也算。不写 = 不封
  "thoughtBonus": 1,    // 1～3。每个想通的念头（本局标签 thought.<key>.done）加几。不写 = 不加
  "mods": [             // 最多 16 条。label 最多 12 个字，不能重复；value 是 -3～3 的整数，不收 0；at 不写 = 两颗都加；when 必填
    {"label":"收着那封信","value":1,"at":["mid","end"],"when":{"op":"HAS_TAG","value":"tag.kept_letter"}},
    {"label":"店主不信你","value":-1,"at":["end"],"when":{"op":"LT","var":"relation.keeper","value":0}}
  ],
  "advantageIf":    {"mid":[{"op":"NODE_COMPLETED","nodeId":9002,"label":"登记簿翻过了"}],"end":[]},   // 每一串任一条满足就算，最多 16 条。label 可以不写
  "disadvantageIf": {"mid":[],"end":[{"op":"HAS_TAG","value":"tag.door_shut","label":"门关上了"}]},
  "outcomeTags":    {"mid":{"ok":"tag.lost_item_found","no":"tag.lost_item_missed"},"end":{"ok":"","no":""}}   // 每一格都可以不写
}
```
- 条件就是旧检定 `check.mods[].when`、`advantageIf` 的写法，同一套检查、同一个求值器：`HAS_TAG`、`NODE_COMPLETED`、`ITEM_HELD`、`AND/OR/NOT`、比较 `clue. relation. counter.` 变量等等。看的是整份本局状态。`relation.*` 是状态里的变量；人物表那种信任（选项的 `trust`）是另一份，条件读不到。

骰子（`mid` / `end`）多出来的：
```jsonc
{
  "n": 14, "rolls": [14,6], "mode": "advantage", "why": "登记簿翻过了",   // 真的掷了两颗才有 rolls、mode；n 是留下的那颗。why 是满足的那条的 label，没写就没有这个键
  "bonus": [{"k":"hp","n":1},{"k":"clue","n":2},
            {"k":"thought","n":1,"key":"umbrella","label":"没人领的伞"},     // label 是念头的名字
            {"k":"mod","n":-1,"label":"店主不信你"}],                       // n 可以是负数
  "fumble": true                                                         // 掷出 1 才有
}
```
整份状态多出来的：`"ahead": {"bonus":[…],"mode":"advantage","why":"…"}`，只在 `canRoll` 不是空的时候有，说的就是 `canRoll` 那一颗，和真掷用同一段代码算。没有优劣势就没有 `mode`、`why`。它在最外层，不放进 `mid`、`end`：那两个没掷以前还是 null，旧版照旧认。

规矩：
- **先后固定**：`hp deed clue side thought mod`，再接摸来的 `touch`、补的 `luck`；念头照念头清单的先后，加值照作者写的先后。没想通的念头、没满足的加值，一个字都不下发。
- **封顶**：合计超过 `bonusCap`，先减 `hp`，再减 `deed`，再 `side`、`clue`，最后 `thought`、`mod`。同一种从最后一条减起，减到 0 的那条不出，2 可以减成 1。负数不减。合计永远等于各条相加。`touch`、`luck` 是玩家花幸运换的，不受封顶。
- **优势劣势**：服务器掷两颗，优势留大的，劣势留小的；两边都满足就抵消，照常一颗。20、幸运面都看留下的那颗。
- **再掷**：优劣势照那一刻的条件重新看，是就再掷两颗；加值还是第一次那份。
- **掷出 1**：只加记号，不改输赢。幸运面盖住 1 就还是赢，不给 `fumble`；加起来够了也照旧赢，`fumble` 照给，所以输赢只看 `ok`。开局掷出 1 也给。
- **掷输另一条路**：这一颗定了（`final`，花幸运补过去也算）的那一笔里，照 `ok` 往本局打对应的标签，一颗只打一次，重发不重复。分叉、`when`、路线条件、念头的条件照常读它。标签不下发，手机掷完要重新拉章节。
- **支线剧情选择**：选项配了 `effects`、`trust`，照主线选项结进本局。同一步的同一项只结一次，信任一步只结一次，绕回来再选不重复。别的题型的选项不结。没配就不变。这一条和上面六样无关，不用写它们。选了会怎样不下发。
- **发布时**：数超范围、名字重复或太长、条件写错、标签名不对，说清是哪一条；没填完的草稿存得下，发布时指出来。条件用到的站不在路线里、背包里没有那样东西、标签或变量主题里没有，发布时拦下。标签算有：登记过的，站点选项、章节、结局里用到的，自己 `outcomeTags` 打的，支线选项打的。
- 跟着开局冻进快照（第 7 节）；已经在玩的局没有这些字段，照旧。

`rules.js` 里的条件只照着写了考题和假服务器用得到的几种，别拿它当求值器抄；Java 只用现成的那一个。

## 11. 掷输给的东西、结尾掷之前的两版台词

两样都可以不写，各管各的。不写，下发和现在一字不差。没有新接口、新参数。

```jsonc
// journeyRules.diceRun 里
{
  "loseGive": {"mid":{"id":"umbrella","name":"还回来的伞","img":""},"end":{"id":"postcard","name":"对岸寄来的明信片"}},   // 每一颗都可以不写；img 可以不写；不收 stat
  "sayEndIf": {"ok":"那张纸条，我看了三遍呢。","no":"那把伞是我拖出来的，你记得吧。"}                                    // 每一句都可以不写，最多 600 字
}
```
- **什么时候给**：`mid`、`end` 定了（`final`）而且 `ok=false` 的那一笔里，由服务器给，和 `outcomeTags` 同一处。还能再掷、还能补点、还没认，都不给。一颗只定一次，所以重发、重进、两台手机同时点都只有一件。
- **`items` 里的样子**：`{"stop":3,"from":"mid","id":"umbrella","name":"还回来的伞","stat":null,"d":0,"in":"bag"}`，结尾那件 `from` 是 `end`；`stop` 是掷的时候刚走完的那一站；配了图才有 `img`。
- **不占格子**：永远是 `bag`，不算进 6 格，没有 `wait`，不用领取。不能用、不能丢：`item` 带 `from=mid`、`from=end` 的 `use`、`drop` 回 `DR_ORDER`。
- 赢了不给，也不告诉：`missed`（一次都没得到过的）里没有它们，`loseGive` 本身不下发。
- **`sayEndIf`**：路上那颗定了，`say.end` 按它的输赢换成这一句；没掷过路上那颗、那一边没写，还是 `sayEnd`，`sayEnd` 也没写就没有这个字段。和 `say.end` 一样，轮到结尾才给。
- **保存时拒绝**：`id` 和答对送的、零件、问话送的重了，两件用了同一个 `id`；带了 `stat`；名字超过 12 字。没填 `id`、没填名字，草稿照存，发布时指出来。
- 跟着开局冻进快照（第 7 节）；已经在玩的局没有这两栏，掷输不给，也不报错。

## 7. 老局、快照、急停

- **掷骰配置在建局那一刻冻进这一局的快照，之后只读快照。快照里没有 `journeyRules.diceRun`，这一局就是不掷。绝不回退去读主题现在的配置。** 现有的 `sessionRules()` / `journeyRules(session, topic)` 在快照缺规则时会读实时主题，掷骰不能走这两个方法，只能走 `DiceRunRules.frozen(快照)`。
- 所以：已经开局的照老样子走完；走完再玩一次、买了票没开局的，新局才有骰子。票价、有效期、退款不变。
- **`state` 只读，绝不建局。** 有没有一局没走完：`sessionId` 不是 null，而且 `road.over=false` 或 `phase` 不是 `DONE`。出发页就用它。
- 没开局时 `state` 看的是主题现在**已发布**的那一份，只用来决定显示不显示开局。
- 组队局不掷（`enabled=false`）。双人票、四人票：每个人各开各的一局，互不影响。
- **急停**：系统参数 `play.diceRun.bypass=true`。打开以后，没走完的局一律回 `{"v":1,"enabled":false}`，不扣任何东西，给原结局；已经掷完结尾的（`DONE`）照旧显示。关掉以后接着原来的状态走。默认关。

## 8. 后端怎么放，为什么

- **放在旁边，不接进老检定。** 老检定一站一次、重掷扣 1 点幸运、第一次答错不扣、站末回血、有力竭；这里一样都对不上。混在一起，老主题一定会变。
- **共用同一局、同一次写入。** 状态放 `TopicRouteEngine.State.diceRun`（对象，为空不序列化），跟着现有 `state_json` 和版本号一起写；每一步在 `topic_route_action` 登记一行，靠它的唯一键挡重复。**不用改表。**
- **不建新的 Service / Controller / Mapper**：接口加在 `ApiPlayCheckController`，方法加在 `ITopicRouteRuntimeService` / `TopicRouteRuntimeServiceImpl`；规则是 `service.support` 里的纯函数类 `DiceRunEngine`、`DiceRunRules`。所以这一版**没有要登记的新边界**。
- **没掷过开局、却已经走过站的局**（开掷骰以前就在玩的、急停时走过来的）：照没有掷骰的样子走完，`state` 回 `enabled:false`，不再请他掷。
- 有掷骰的局，每交一次答案 `stateVersion` 都会变。到站之前先 GET 一次 `state`，用最新的那个。
- 走到终点站，本局会变成 `COMPLETED`。结尾那一掷必须在这之后还能掷：掷骰接口接受 `RUNNING` 和 `COMPLETED`，别的状态回 `DR_ENDED`。

Java 约定（B、C、D 三人照这个互相接）：
```java
// service.support.DiceRunRules（C 写）：不可变，字段同第 6 节
static ObjectNode normalize(JsonNode raw);            // null 进 null 出；坏配置抛 IllegalArgumentException，中文
static DiceRunRules frozen(String configSnapshotJson); // 只认快照；没有、没开都回 null，不查库
static DiceRunRules published(String journeyRulesJson); // 还没开局时看已发布的配置用
String text(String raw, String pet);                  // 换掉 {pet}
// JourneyRules 加字段 ObjectNode diceRun，null 不输出

// service.support.DiceRunEngine（B 写）：rules.js 的 Java 版，状态就是 State.diceRun 那个 ObjectNode
static ObjectNode state(TopicRouteEngine.State s);    // 没有就建空的
// Road 由服务层每次用 run.order 和 TopicRouteEngine.State 现算，不存进 run：stops = run.order 的长度，now 该去第几站（走完是 0），over 走完没有
static final class Road { final int stops, now; final boolean over; }
// 第 10 节在 service.support.DiceRunOdds；c.odds 是 null 就是一样都没配。roll、reroll 多一个带整份 State 的写法，走完再调 DiceRunOdds.tag，下发前调 DiceRunOdds.ahead
static boolean start(DiceRunRules c, ObjectNode run, String pet, IntSupplier d20);   // 返回有没有改动；出错抛 DiceRunEngine.Refusal(errorCode, 中文)
static boolean points(…); roll(c, run, road, at, d20); reroll(…); nudge(c, run, at, seq); accept(…); heal(…); deed(c, run, road, stop, hint); side(…);
static boolean wrong(DiceRunRules c, ObjectNode run, int stop, String kind);   // D 在答错时调
static boolean stop(DiceRunRules c, ObjectNode run, Road road, int stop, String kind, boolean clean, boolean skip);  // D 在到站时调，road 是走完这一站以后的
// service.support.DiceRunExtras：rules.js 里 core 外面那一层（记录、计数、道具、幸运换提示、逐项判题）的 Java 版。
// DiceRunEngine 不改，调用的人先存一份旧数，走完一步再交给它：DiceRunExtras.after(c, run, before, op, stop, kind, clean, skip)
static boolean touch(ObjectNode run, Road road, int stop, IntSupplier d20);   // DiceRunExtras：摸一件，自己记变化，不用再调 after
static boolean take(DiceRunRules c, ObjectNode run, Road road, int stop);   // DiceRunExtras：零件进背包，没有变化可记，也不用再调 after
static ObjectNode view(DiceRunRules c, ObjectNode run, Road road);       // 第 2 节里纯数字的部分
```
