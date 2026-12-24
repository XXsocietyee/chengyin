# 复验脚本

只读要验的仓库，不改它。`QROOT` 指那份代码的目录（`git worktree add` 一份就行）。

```
QROOT=../qi node normal.js                 八种题正常走法
QROOT=../qi node hurry.js                  答错后马上改了再交，全量约 8～15 分钟（四个进程）
QROOT=../qi node hurry.js paper order ok   只跑一套主题、一种题、一种网
QROOT=../qi node recheck.js 画布,支线       段名见文件里的 S；QLOOK=paper 只跑一套主题
QROOT=../pi node pet.js                    宠物模式
QROOT=../bf node fonts.js                  手写字体地址
QROOT=../qi node lock.js                   第一次答错放着 12 秒，外壳放没放开，再答对
QROOT=../qi node hold.js                   答错以后外壳有没有停在「在等」，含减弱动态
QROOT=../qi node back.js 外壳              做一半回故事再进来；「总控」看外壳是不是被当场拆掉；NOGL=1 没有 WebGL
QROOT=../all node accuse.js                指认（要合进 dice/accuse）
QROOT=../all node keys.js 键盘,排图        键盘来字、排序带图（要合进 dice/v-3）
QROOT=../all QWH='[[320,568,253,0]]' node keys.js 几何   键盘弹起时匾盖住多少题面，一次只量一种屏
QROOT=../qi node tap.js 320x568            浏览器里量能点的地方多大、有没有被盖住
QROOT=../all node again.js                 次数用完点「重新来过」：题组件重没重开、旧进度带没带回来
QROOT=../all node sortback.js              分类整份交错了、结果没回来就退出再进
QROOT=../all node limit.js choice,image    限时，真故事页：不答、一亮就按、卡点交对、卡点交错
QROOT=../all node retrycut.js choice       「重新来过」那一下断网，真故事页；末尾加 old 看旧面板
QROOT=../all node petwait.js paper         宠物不来、不回话、被打断，外壳等不等
QROOT=../all node --expose-gc swap.js      连点不同的题、来回开关：画布、定时器、内存
XCX=../all/chengyinhub-xcx node hands-more.js   两根假手指：来电、切后台、左边滑进来、返回；ONLY=order HOW=来电 只跑一样
node away.js ../kf/chengyinhub-xcx           11 条循环：藏起来停不停、回来动不动
node blank.js <放着 feat 和 sh 的目录>        图取不到时各页剩什么，左原来右现在
```

- `qshell.js` 是底座：假时间、假画布、假服务器（判题用合同的 `rules.js`），外壳和题组件是真的。
- 批量跑时画得粗一点、一帧 40 毫秒，手和判定不变；`QDPR=1 QFRAME=16` 换回细的。
- 假画布只看走不走得通，不能用来看画得像不像。
