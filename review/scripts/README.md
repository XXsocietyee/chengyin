# 复验脚本

只读要验的仓库，不改它。`QROOT` 指那份代码的目录（`git worktree add` 一份就行）。

```
QROOT=../qi node normal.js                 八种题正常走法
QROOT=../qi node hurry.js                  答错后马上改了再交，全量约 8～15 分钟（四个进程）
QROOT=../qi node hurry.js paper order ok   只跑一套主题、一种题、一种网
QROOT=../qi node recheck.js 画布,支线       段名见文件里的 S；QLOOK=paper 只跑一套主题
QROOT=../pi node pet.js                    宠物模式
QROOT=../bf node fonts.js                  手写字体地址
```

- `qshell.js` 是底座：假时间、假画布、假服务器（判题用合同的 `rules.js`），外壳和题组件是真的。
- 批量跑时画得粗一点、一帧 40 毫秒，手和判定不变；`QDPR=1 QFRAME=16` 换回细的。
- 假画布只看走不走得通，不能用来看画得像不像。

## dice/ 里的（骰子组）
都用 `QROOT` 指要验的那份。`duel-*`、`cam`、`edge`、`say-long` 要有 `run-duel/test/shell.js`（#729 以后都有）；`page-back*`、`act-back` 要合上 `dice/back-guard`。

```
node dice/duel-first.js     照总控的挂法打开较量，看会不会一开就报错（KIT 可另指假环境）
node dice/duel-win.js       连续两次输赢、中途打断、进出十次；可带段名：连续两次,打断,十次
node dice/duel-stale.js     退出重进、旧回执、交不上
node dice/page-back.js      真故事页：开局、分点按返回
node dice/page-back2.js 路上|恢复球
node dice/act-back.js       往回走时补发的那一掷，总控收不收
node dice/cam.js            快停时镜头往哪走      node dice/edge.js   停稳后离屏边多远
node dice/wrap.js           断行乱试两万句        node dice/wrap-time.js、wrap-600.js、say-long.js  断行要多久
SITEDIR=<proto/run/site> node dice/web-roll.js    网页原型 1～20 各掷一次，约两分钟
```
