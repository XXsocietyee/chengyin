# wrong-next：答错那几支并成一支，补剩下的
从 origin/dice/q-all（83a943f5e）切 dice/q-wrong，依次并：
#836 dice/fix-a 85b4b1972、#832 dice/fix-b 94a929839、#837 dice/fix-c 97d6ecee2、#834 dice/ring-2 fab852142、#841 dice/words-a-mp f08159d2e。
三支 fix 都改了 q-shell/index.js 里「减弱动态宠物什么时候站出来」，还各带一份 cmp-run/cmp.js、page/demo.js、cmp-sorting/lib.js、m5-0/gen.js、stage.js：并成一份，一种题一条规则写在一处，不留三份差不多的。m5-0/src.gen.js 重新生成。
并好先推一次，再补：
1. 气泡没有淡入淡出、不跟宠物滑（fix-a.md「没过的两处」第 1）。照网页 0.2 秒进、0.2 秒出、跟宠物一起滑。在 run-pet，做题的都会碰到；配测试；掷骰、故事里的气泡别变坏。
2. 只剩一颗心，纸本和末世恢复球出来时那排心晚 82 到 99 毫秒才没（fix-a.md 第 2）。照网页。
3. 排序放行以后手按着仍一帧跳 37 到 63 像素，网页 8.4（fix-b.md 的表）。改到最多 16，配测试；工具到底不许比现在晚 100 毫秒以上，晚了写出来。
4. 分类类名，纸本五个字、四条词条会碰到划线的湿痕，390 宽也碰。定了：碰到的时候字按离线的距离缩，缩到刚好不碰，最小 15，用 words-a-mp 里 320 那条现成的规则，不另写一套。小程序和网页都改，不碰的一个像素都不许变。网页从 dice/words-a-web 101086243 切 dice/words-a-web2，proto/run/site 用 build.py 生成，开草稿 PR 到 dice/web-kit，代替 #835。
5. fix-c.md 说服务器晚 600 毫秒那 6 条要后端在判题回话里带整份局面。你不改后端，只把要什么写进 PR 正文。
重拍：七种题各四套，答错 0、100、300、600、1000 毫秒，加减弱动态、只剩一颗心，左网页右小程序，390×844。放 tests/playrun/cmp-run/gate/，同名覆盖。逐张打开看，红边、碎心、字三样都清楚才算过；写一张总表 cmp-run/总表.md，过、没过、差多少，别把没过的写成过。
测试：m5-*、cmp-*、feel、guard、pet、fit-320、fit-320b、v-1、setdata-dead-field-lint、ci/xcx-check.sh，红的和 dice/q-all 比。
推 dice/q-wrong，开草稿 PR 到 dice/q-all，正文写并了哪五支。不要往 dice/q-all 上推，#827 正要合。
