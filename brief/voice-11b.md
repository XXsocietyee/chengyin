# 声音和念头并到第 11 包最新头
先守 brief/规矩.md。用写全的 refspec 取 `dice/base-11`、`dice/voice-11`、`dice/questions-brief`。从 `dice/base-11` 建 `dice/voice-11b`，把 `dice/voice-11` 并进来。
冲突照这几条定：
- 后端、`contract/`：以 base-11 为准；voice-11 独有、base-11 没有的才留，逐处写明。不改接口、不改数据库。
- 故事页（`pages/play/**`）：以 base-11 的写法为准，把 voice-11 的声音、念头、上报接回去。垫高 `story-tail.js` 全用 base-11 的，声音和念头那几个字段照它的规矩登记。
- 背包「线索」页的念头：base-11 里 pet 那支（pet-11-wire）已经做了人物、代价。`pages/playrun/story/voice.js` 里往 `page._bagView` 放念头的那一份删掉，只留 pet 的。念头的 `c.tag`（「想通了」和加值）留着。只放玩家读到过的念头，在 `loadClueBook` 里先筛，没读到的一个字都不能露。
- 没开掷骰的主题：一处不变，一个请求都不多发。
做完跑：voice-11 自己的测试（`tests/playrun/story-voice/`）、pet 那支背包线索的测试、`tests/playrun` 整个目录，和 base-11 原样比，只列新红，新红要收干净。后端只要有改动就写清「没编译」，不自己跑 Java。
重拍 `docs/dice-audit/voice-11/` 那八张（四套，声音停住、背包线索），放 `docs/dice-audit/voice-11b/`，逐张看过：不切字、不叠、同一条念头不出两遍。
不开 PR。推到 `dice/voice-11b`，最后一个提交第一行写 STATUS，说明里写合并时每处冲突怎么定的。
