# 七种题的接口（questions 组定，第 2 版：逐项判）

改接口只由 questions 组长改。字段转换和提交都在 `contract.js`，别自己拼；自测 `node chengyinhub-xcx/tests/playrun/m5/contract.test.js`。

## 谁管什么
| 谁 | 管 |
|---|---|
| 故事页（base 组接） | 把现有 `playKit.kit` 原样给外壳；把外壳的 `kitaction` 原样交给现有 `onPlayKitAction` |
| `<q-shell>` | 选哪种题、进场、题面、提示、反馈那句话、等结果、断网、锁、「继续」、宠物、飞回故事 |
| `<q-spell>` 等八个 | 手做什么、东西怎么回应、对和错怎么演。不认服务器，不发请求，不画题面 |
| `components/q-kit/` | 公用底子：时钟、画布、着色器、材质、字形、进题动画 |

八个题组件：`q-spell` `q-order` `q-match` `q-image` `q-sorting` `q-story` `q-choice`（竹简卷轴：纸本、城市）`q-dot`（圆形句号：星尘、末世）。选择题用哪个由主题定，`contract.kindOf` 已经写死，发布者不能选。

## 外壳 `<q-shell>`
属性：`show` `look` `pal` `run` `reduced` `pet`（默认 `peng`），`data = { kit, hints:[], hintOn, word, name, from:[故事里正在读的那几行字和位置] }`。`kit` 就是现有玩法对象，页面按路径更新它（`attempts`、`passed`、`failureSeq`……），外壳自己看。
事件：
- `act {type:'kitaction', payload:{type, action, detail}}` —— `payload` 和现有 `cy-playkit` 的 `kitaction` 一模一样。
- `act {type:'hint'}`、`act {type:'close'}`。
- `feel {name}`：`touch` `snap` `wrong` `right` `end`。
- `done {kind, first, text, image, said}`：`first` 一次答对且没看提示；`image` 是成品图的临时路径，留在故事里；`said` 只有剧情选择有。
`contract.kindOf(kit, look)` 回空串的（多选、证据表、键盘输入、听歌题、拍照……）外壳不接，页面照旧用现有组件。

## 题组件（八个都一样）
属性：
- `show` `look` `pal` `reduced`
- `data`：`contract.question()` 的结果，只有题面，没有答案
- `phase`：`play` 能动 | `judging` 交了在等 | `wrong` 这一次错了 | `right` 整道题对了 | `off` 断网没交上
- `receipt`：`contract.receipt()`。`seq` 涨了才演一次对或错；`fail` 涨了 = 这次没交上，作答原样留着、能再交
- `area`：`{w, h, top, bottom, dpr}`，px。`top` 题面和反馈的底边，`bottom` 能用到的最下边。东西都画在 `top`～`bottom` 之间，画布宽高乘 `dpr` 不超过 1365

事件：
- `answer {answer}`：玩家做完了。`answer` 按题：选择和选图 `{index}`，剧情选择 `{index}`，选字 `{picks:{格号:字}}`，排序 `{order:[id]}`，连线 `{pairs:[[左id,右id]]}`，分类 `{placement:{条id:箱id}, bin}`。外壳转成提交并锁住，`phase` 变 `judging`
- `step {n, total}`：做到第几步（放了几个字、连了几对）。外壳不写字，只用来给读屏和进度
- `settle {seq}`：这一次对或错演完了。答对的带 `image`（成品图临时路径）和 `at {x,y,w,h}`；剧情选择带 `said`
- `feel {name}`
- `busy {on}`：手正按着，外壳别让故事滚

方法：`demo()` 示范一次（外壳在进场后和玩家 5 秒没动时调）；`skip()` 跳到演完的样子。

## 逐项判（总负责 12-23 定：和原型一样）
答案还是只在服务器。手机把作答发过去，服务器回哪一项错了，手机照原型演。`receipt`：
| 字段 | 意思 |
|---|---|
| `seq` | 涨了才演一次 |
| `ok` | 这一次判对没有 |
| `all` | 整道题过了没有。`ok && !all` = 这一步对了，接着做，`phase` 回到 `play`，不出反馈、不出「继续」 |
| `wrong` | 错在哪，id 数组；`null` = 服务器没说 |

| 题 | 什么时候发 `answer` | `wrong` 里是什么 | 照原型怎么演 |
|---|---|---|---|
| 连线 | 每推上去一对就发 `{pairs}`：已经咬住的几对，加上这一对放在最后 | 这一对的左 id | 对：咬死，不能再拿。错：只弹开这一条 |
| 分类，两类 | 一笔划完、手开始拉就发 `{placement}` | 从上往下第一条分错的 | 从上往下裂开，到那一条拽住、弹回；它上面的不用重划 |
| 分类，三四类 | 每划走一类发 `{placement, bin}`：`placement` 是到现在为止定下的，`bin` 是这一类的箱 id。最后一类全部分好，不带 `bin` 也行 | 同上，也可能是漏在外面的那条 | 同上；对了就进下一类 |
| 排序 | 捋第一下就发 `{order}` | 每处断开的接缝，写下面那条的 id，可能好几个 | 捋到那道接缝就裂开，捋完再说错 |
| 选字 | 每个缺口都摸过，发 `{picks}` | 错的格号，字符串 | 照原型：灯牌只灭错的那几格，另三种整块坏一下 |

- 连线和分类先看 `data.step`。`true` 才能一步一步交；`false`（服务器没开）就全做好再交，`wrong` 是 `null`，按整体对错演。两条路都要能走，先做 `true` 那条。
- 回执到之前不许看出对错。原型里碰上以后本来就有 0.14～0.44 秒的停顿，正好用来等；网络慢就把停顿拉长，姿势不变。手比网络快时：捋到、拉到还没判的地方，工具慢下来等，不越过去。
- 等一对的结果时，别的条还能拿起来；又推上去一条，就排队，等前一对的回执到了再发。一次只发一个。
- 每判错一次算错一次（扣一颗心、`first` 就不成立），和原型的计数一样。

自测和 `demo.js` 用假判题器 `chengyinhub-xcx/tests/playrun/m5/fake-judge.js`：`judge(kit, detail, key)` 回新的 `kit`，字段和服务器说好的一样，别自己另写一份。

## 宠物
每种题的句子和站位放在自己目录的 `pet.js`：`{ ok:[], ok2:[], bad:[], wait:{ok,bad}, spot(area, box) → {right, bottom, by} }`，照搬原型 `kinds/<题>/pet.js`。句子里要叫名字就写 `{pet}`，不许写死「阿蓬」。外壳去调 `<run-pet>` 的 `good` / `bad` / `gone`。

## 断网和重复提交
交了以后 `judging`，不再收手（连线例外，见上）。`fail` 涨 → 回到能动，作答还在，再交的 `detail` 和上一次逐字节一样。同一次作答只发一次 `kitaction`。关掉再打开、换题，才清空作答。
