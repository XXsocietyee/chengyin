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
