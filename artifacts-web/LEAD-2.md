# 范围收小（盖过任务书和前一张便条）
- 只做 PN-032 到 PN-039。要哪些数我已经给 base 列了，你不用再写「给base缺的数.md」，组件就吃这些字段：title、score、scoreMax、stopsDone、stopsAll、km、sec、firstRight、graded、dice[{v,ok,lucky,need}]（没掷的不放）、ending、who、hints、eggs、hpFull、hpName、photos、badges[{name,image,stop}]、badgesAll、badgeKind。给 null 的那一格不画，不填假数。评语四句用 `proto-sheets/build.js` 现成的，按 90%、70%、40% 分档。
- 图只要一张拼好的：四套外观，网页和小程序并排。不写长报告。
- 只跑结算、护照相关的测试和包大小。做完就收尾，标题「可以并：结算单 [skip ci]」。
