# run-pet 怎么接

```json
{ "usingComponents": { "run-pet": "/pages/playrun/components/run-pet/index" } }
```
```xml
<run-pet id="pet" show="{{petOn}}" mode="corner" pet="{{run.pet}}" look="{{look}}" pal="{{pal}}" reduced="{{reduced}}" data="{{petAt}}" bind:act="onPet" bind:feel="onFeel" />
```
父节点要铺满屏幕，并且是定位元素。同屏不要再放 `run-ground`。

| 要接的 | 接法 |
|---|---|
| 宠物是谁 | `run.pet`，一局开始定下；换了会重新建 |
| 上次是不是收起来 | `data="{{ {tucked: true} }}"`。组件现在不发「收起来了」的事件 |
| `act` | `detail.type`：`pet.tap` 点了它（开宠物模式）、`pet.hint` 点了提示（出提示）、`pet.say.tap` 点了气泡 |
| `feel` | `detail.name` 目前只有 `tap` |
| 页面在滚 | 滚动时调 `act('walk', 420)` |
| 点了页面别处 | 调 `act('idle')`，它就不睡了 |
| 快到站 | `say()` 用 `pets.js` 的 `createLines(pet)('near')` / `('here')` / `('walk')`，配 `act('sniff', 3200)` / `act('cheer', 1900)` / `act('talk', 1900)` |
| 做题 | `mode="quiz"`，服务器判完调 `good()` / `bad()`，题关掉调 `gone()` |
| 图 | `_local.js` 的 `resolve`：`assetBaseUrl + 'playrun/pet/<宠物>/<动作>@small.webp'`；试别处设 `globalData.playrunPetBase` |
