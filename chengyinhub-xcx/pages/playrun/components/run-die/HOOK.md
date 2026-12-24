# run-die 怎么接

**总控不用挂它。** 整场掷骰放 `run-duel`，它直接用这里的 `engine/scene.js`、`engine/die.js`；怎么用见同目录 `API.md`。

单独要一颗能拎能甩的骰子时：

```xml
<run-die show="{{on}}" look="{{look}}" pal="{{pal}}" reduced="{{reduced}}" run="{{run}}" data="{{ {at:'mid'} }}" bind:act bind:done bind:feel />
```

- `data.at`：`start | mid | end`；`data.rival:false` 不放对手那颗。
- `act`：`start {}` 或 `roll {at}` 问服务器，`refresh {}` 是 35 秒没等到。把新的一局状态放回 `run`。
- `done {n, face}`：停好了，`face` 是最后真朝着人的那一面。每一掷只报一次。
- `feel`：`grab shake bounce slam crit`。

重建（换主题、配色、减弱动态、显卡丢了）时：正在滚的接着等，已经有结果、还没报过 `done` 的摆好补报一次；重新进页面、早就掷完的不报。没松手就被打断的放回手里，不发请求。
一屏只有一块掷骰画布，所以不要和 `run-duel` 同时显示。
