分支：fix/feat-reds　提交：0b8ba3794（完整号见 DONE.tsv）　PR：#755
结论：**改完再合**。内容没问题，只差收一处冲突：那个测试文件 feat 已经修好了，用 feat 的就行。

合并：和 `feat/dice-run` d04a53b98 **有一处冲突**：`chengyinhub-admin/src/test/java/com/chengyinhub/business/service/support/MerchantGameTemplateSeedContractTest.java`。
- 为什么：#740 已经把同一处修进 feat 了，两边改的是同一件事，查的也一样（路径要在客户端的表里、原文件要在仓库里），只是写法不同。
- 怎么收：整个文件用 feat 的。这一支剩三个文件：动作清单脚本、它的测试、Skyline 登记表。下面都是这样收了以后跑的。

跑过：
| 测试 | feat 自己 | 合了以后 |
|---|---|---|
| `action-ledger.test.js` 和同类几份，113 条（清单在两边各自重新生成过） | 1 条红：「guarded 商家音频资源前缀不算路由」 | 0 条红 |
| `r17-l20-skyline-divergence-register.test.js` | 1 条红：「每一处 Skyline 分支都在登记表里」 | 0 条红 |
| `MerchantGameTemplateSeedContractTest`（Java） | 6 条全过 | feat 那份、这一支那份，各 6 条全过 |
| 有关的旧单测 793 个文件、`tests/playrun` | — | 没有多出来的红 |

大小：没动产品代码，`pages/play` 不变。没开掷骰的主题：没动产品代码，不受影响。

### 有没有把测试改松
没有。逐条看过：
- **动作清单**：删掉的是脚本里一条专门放行「拼包内音频路径」的例外。音频搬去 OSS 以后用不到了。删了以后更严：谁再拼 `'/pages/play' + path` 都会报。测试里「拼路径要报」「动态导航要报」「不认识的路由要报」都还在，也确实先改坏一份源码再查。
- **节奏音频**：以前查包里有没有文件；现在查客户端的表里有没有这一条、原文件在不在仓库。文件不在包里了，这样查是对的。
- **Skyline 登记表**：只改表，没改测试。补了 `playrun/core/assets.js` 两处，`route-fly` 两行改成搬家以后的位置，和代码对得上。

没有别的发现。没跑：真机、OSS 上的音频能不能下（不连线上）。
