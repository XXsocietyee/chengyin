# M7-b 回声、支线、下一章 · `components/story-echo/`、`components/story-side/` · 分支 `dice/m7-b`
原型：`echo.js` 的 INK、`settle`、`answer`、`way`、`carry`，`run.js` 的 `side()`，`echo.css`。
**先做 `story-echo/ink.js`（接口见共同约定），20 分钟内先推一版能用的**，结局和纪念卡两个代理在等它。原型的笔是 WebGL，这里用二维画布重做：星尘是发光粉笔、纸本是墨、末世是撕下来的纸片上的字、城市是霓虹管，样子对着 `../proto/shots/07-fin.jpg`。手写字体名由参数传入，取不到就用系统字体，不许空白。
story-echo（做完的站）：
1. 一个小记号挂在行首外面，后面是玩家的答案，再后面「已完成」。选图题是一张小图。剧情选择是玩家写过的那几句手写字，每句后面接它的 `after`。
2. `data = { station, kind: 'image'|'text'|'said', img, answer, said: [said] }`。答案由页面传入，组件不推断、不倒推正确答案。没有答案只留记号和「已完成」。
3. 手写字画一次就存成静态图，不留常驻画布；换主题重画一次。
story-side：
4. 支线：几段正文加一行字的入口，底下那道线是活的。`data = { title, lines, gift, state: 'idle'|'opening'|'done', said }`。点了发一次 `act {type:'open-question', payload:{where:'side'}}`，**自己不画任何选项**：主线和支线用同一个剧情选择画面（questions 组的 `q-story`）。连点只发一次；`opening` 时不能再点；失败由页面把 state 改回 `idle`。
5. 支线做完：入口那一行换成回声，后面接 `gift`。
6. 一章的尽头：`data.way = { kind: 'next'|'end'|'fin', k, title }`。下一章的名字从底下升上来，滑到底停稳就发 `act {type:'next'}`，也能直接点；一次到底只发一次。`next` 之后这行字怎么走到下一章标题的位置，把起止位置算法写成纯函数 `carry(from, to, p)`，接线写进 HOOK.md。
7. 句子之间不设关卡；故事往下滑就一直往下讲。
测试：断行（标点不在行首、最后一行不剩一个字）、最长 40 字一句、纯英文、一个字；一次到底只发一次；连点只发一次；四主题写到 0、0.5、1、没写完四个样子的截图。
