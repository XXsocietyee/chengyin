分支：dice/m2-t　提交：b1b2d4c93bc70757b9bbaa43211117865cc9fa90　PR：#625
结论：可以合

跑过：GitHub 检查 51411888682 → 红，红的 6 行和 #629 一模一样，全是底座的考题比引擎新（见 dice__m2-p.md）；TemplateAdoptSecretBackfillTest（它改的）没有红
没跑：Java 没在云端跑

### 1. [一般] 连线题右边有「多出来的」，从模板库采用后还是存不进去
- 位置：chengyinhub-system/…/service/impl/TemplatePublishServiceImpl.java 的 `derivedPairs`，最后一行拿 `displayOrder(source.right)` 比
- 触发：公共模板的连线题填了 `extra`；别人采用它，没走「服务器抄原题」那条路，编辑器按画面先后自动补了一份 `pairs`，再保存
- 看到：下发时右边是 `right` 加 `extra` 一起打乱（AdvancedGamePublicProjection.matchRightOrder），这里只拿 `right` 比，条数就不一样，认不出是编辑器补的。于是不换回原题答案，也不把多出来的分回去；右边比左边多，保存被「连线题两侧的条目数必须相同」拦下
- 应该：改成和 `matchRightOrder(source)` 比
- 把握：读代码追到的
- 不拦：这个分支以前就这样，它没有弄得更坏

### 记后补
- 采用以后加了一条、删了一条，画面先后就和原来不同，会当成作者自己排的。作者如果没重排，答案还是打乱过的那份。可以在编辑页提示一句「先后就是答案」。

### 核过、没问题的
- 只看新建的采用稿，已有草稿不动；作者挪过的以作者为准；改字不影响判断
- 换回原题答案前仍查来源是不是公开可见，不能借编号读别人的私有答案
