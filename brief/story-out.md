# story-out：答完收回故事；顺带把 fix-phone1 并进 story-fin
先读 规矩.md、story-手机共同.md、story-fin.md。从 origin/dice/story-fin 的最新头切 dice/story-out，先把 origin/dice/fix-phone1 的最新头并进来。已知冲突：q-kit/entry.js、q-shell/index.js、q-shell/index.wxml、run-pet/index.js、story/quiz.js、m5-0/src.gen.js、m5-10/kit.test.js。前四个和 quiz.js 照 story-fin.md 里定好的写法；run-pet 用 fix-phone1 的；src.gen.js 用 gen.js 重新生成。story-fin 后面再推了新的一笔，也并进来。
能动：playrun/story/quiz.js、playrun/story/host.js、playrun/components/q-shell、q-dot、pages/play/utils/flow-walk.js 和它们的测试；pages/play/index.wxml 只动第 239 行那一层和故事页里和 quiz 有关的几处。不动 index.js 的点站和定位（story-in 在改）、不动 play-order.js（story-open 在改）。

## 第 17 条：选择题答对以后，字叠在故事上
手机上（圆形句号，柜台上少了哪一件，选怀表）：圆胀满全屏变黑、写出「怀表」，都对。黑底一撤，后面的故事正文整页露着，没有收起：「怀表」压在正文上，「对，表不见了」压在章名上，右上那颗白圆也压在上面，一直到点「继续」。网页是：回复那一屏后面是干净的底，故事看不见；点「继续」才收回去，那时故事才露出来。
查到的：故事正文靠 quiz.veil 收起，_quizWatch 里 q.ink 或过了 600 毫秒才设；这一站是从老卡进来的，量不到自己那几段正文（_quizOwn 给空）。后来 _quizLay 又把整章重铺一遍（openChapterFull）。查出哪一步让 quiz.veil 丢了或者没设，或者设了没生效（在 Skyline 里 opacity 写在内联 style 上、同时又有 transition）。
要的：从题盖上去到玩家点「继续」，故事正文一直看不见，不管从哪个入口进来的，量不量得到自己那几段都一样。七种题都查，四套外观都查。
那颗白圆：网页里答对以后右上就有它，要留，但它后面不许有故事的字。
真机的 7 种题都会走这一段，每种一条测试：答对以后到点「继续」以前，每 50 毫秒故事那层都是 0。

## 第 19 条：做完回到故事，下一站只露一条边
手机上：做完第一站回到故事，下一站那一行只露出上边一条，下面四分之一全黑，不知道点哪里。
查到的：_quizPin 说「这一站归这里管」，_flowAfterDone 就不再往下带；_quizHome 把做完那一行放到离顶 276/844，下一站正好在屏底。
要的：题收回去、那一行落稳以后，正文自己平滑往下带，直到下一站那一行整行露出来，离屏底和宠物、气泡都不压。带多少按量出来的位置算，不写死。做完那一行还看得见就尽量留在屏上；两样放不下，先保证下一站。玩家手指碰到了就停，不抢。减弱动态直接到位。没有下一站（章末、要先掷骰、有支线题）时，露全的是接下来该点的那一样。
测：短正文、长正文、章末、有骰子、有支线、320 宽，各一条。

## 第 20 条：只核对，不改
圆形句号，三个、四个、五个、六个选项，390×867 和 320×693，网页和小程序并排各拍一张开场：每个圆的字全不全、有没有出屏。网页本来出屏的写明出多少。最底下那半颗是松手的地方，不是选项，照网页留着。
