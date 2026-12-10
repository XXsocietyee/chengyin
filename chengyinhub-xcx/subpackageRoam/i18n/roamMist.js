/* subpackageRoam 字典(ns: roamMist):City Fog(迷雾 Mist v2)引擎 utils/mist-v2 与漫游页接线 utils/mist-v2-glue 的读数 / 提示 / 结算文案。JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('roamMist', {
  zh: {
    kn_cat: '店猫', kn_plate: '门牌', kn_leaf: '梧桐叶', kn_cover: '井盖', kn_post: '邮筒', kn_window: '老窗', kn_bike: '单车', kn_sign: '路牌',
    kl_cat_0: '趴在收银台上，看了你一眼，又睡了。', kl_cat_1: '它认得常来的人。你还不算。', kl_plate_0: '蓝底白字，边角的漆掉了一块。', kl_plate_1: '这个号码在这条街上住了几十年。', kl_leaf_0: '巴掌大，叶柄还是绿的。', kl_leaf_1: '这条街的树是一九二几年种下的。',
    kl_cover_0: '花纹被鞋底磨得发亮。', kl_cover_1: '上面的字是繁体的。', kl_post_0: '投信口还开着，下午四点取信。', kl_post_1: '很久没人往里投东西了。', kl_window_0: '木框，铁插销，窗台上一盆葱。', kl_window_1: '傍晚这扇窗会亮灯。', kl_bike_0: '靠在墙上，车铃是坏的。', kl_bike_1: '车筐里有一袋没拿走的橘子。',
    tier0: '初见', tier1: '熟客', tier2: '点亮', tier3: '通透', notYet: '未到',
    rt_name: '有条路，名字里藏着一个省。把它从头走到尾。', rh_name: '就在你脚下这一片。地图上找找「湖」字。', rt_loop: '绕着藏书最多的那栋楼走一整圈。', rh_loop: '圈要闭合：绕回到你走过的路上，圈住的雾会一下子散开。', rt_dead: '找一条没有出口的弄堂，走到底。', rh_dead: '地图上细细的虚线，往往走不通。',
    lbStamp: '邮票', lbLetter: '雾里的信', lbLamp: '一盏灯', lbSign: '路牌', signLine: '从头走到尾了。这条路现在是你认得的路。', plateName: '{st} {n} 号', findName: '{st}的{kind}',
    riddleN: '第{tag}个谜', correct: '答对了。', crossOff: '信上划掉一条。', startTitle: '信上三个谜，随便先解哪个。', startSub: '雾不会跑。', provLine: '{prov}。一个省。就这么简单。',
    thisArea: '这一片', tierLit: '这片算是点亮了。夜里再来，会不一样。', tierStamp: '盖了一枚片区邮票', tierPct: '走过了 {pct}% 的街', loopTitle: '圈住了一块', loopFinds: '里面有 {count} 样东西露出来了', loopClear: '里面的雾散了',
    loopSolved: '一整圈。书都在里面。', deadSolved: '走到底了。回头吧，没别的路。', pickTitle: '捡到东西了。', pickSub: '不急着看。停下来再说。', emptyTitle: '口袋是空的。', emptySub: '朝有光的地方走。',
    aroundHere: '这一带', doorstep: '家门口', listSep: '、', sStreets: '把{names}从头走到了尾', sLoops: '绕了 {count} 个圈', sCats: '碰到 {count} 只猫，都没理你', sFromTo: '从{from}走到{to}。', clauseSep: '，', stop: '。', sNothing: '没走完哪条街，也没绕成圈。', sEmpty: '口袋是空的，但雾散了一条。也算数。', sEnd: '这些路，你以后会认得。',
    riddlesLeft: '还有 {count} 个谜', riddlesDone: '三个谜都解开了', homeLine: '走过的街 · {done} 条走完 · 圈住 {loops} 块',
    solvedN: '解开了 {count} 个谜', noneSolved: '信上的谜还没解开，留到明天', walkedSuffix: ' · 走完了', signPocket: '路牌进了口袋', solved: '解开了', areaDone: '这个片区完成了', walked: '走完', intoBook: ' · 收进图鉴', quote: '「{line}」', nextOne: '下一样', keepAll: '都收好', deadAlley: '走到底的弄堂'
  },
  en: {
    isEn: true,
    kn_cat: 'shop cat', kn_plate: 'door plate', kn_leaf: 'plane leaf', kn_cover: 'manhole cover', kn_post: 'postbox', kn_window: 'old window', kn_bike: 'bicycle', kn_sign: 'street sign',
    kl_cat_0: 'Lying on the counter. It looked at you, then went back to sleep.', kl_cat_1: 'It knows the regulars. You\'re not one yet.', kl_plate_0: 'White on blue, a chip of paint missing at the corner.', kl_plate_1: 'This number has lived on this street for decades.', kl_leaf_0: 'Palm-sized, the stem still green.', kl_leaf_1: 'The trees on this street were planted in the 1920s.',
    kl_cover_0: 'The pattern is worn shiny by shoes.', kl_cover_1: 'The characters on it are traditional.', kl_post_0: 'The slot is still open. Collection at 4 pm.', kl_post_1: 'Nobody has posted anything here in a long time.', kl_window_0: 'Wooden frame, iron latch, a pot of scallions on the sill.', kl_window_1: 'This window lights up in the evening.', kl_bike_0: 'Leaning on the wall. The bell is broken.', kl_bike_1: 'A bag of oranges left in the basket.',
    tier0: 'First look', tier1: 'Regular', tier2: 'Lit up', tier3: 'Clear', notYet: 'Not yet',
    rt_name: 'A road here has a province hidden in its name. Walk it end to end.', rh_name: 'It\'s right around you. Look for the character for "lake" on the map.', rt_loop: 'Walk a full loop around the building with the most books.', rh_loop: 'Close the loop: come back onto your own path and the fog inside clears at once.', rt_dead: 'Find a lane with no way out and walk to the end.', rh_dead: 'Thin dashed lines on the map often go nowhere.',
    lbStamp: 'Stamp', lbLetter: 'Letter in the fog', lbLamp: 'A lamp', lbSign: 'Street sign', signLine: 'End to end. You know this street now.', plateName: 'No. {n}, {st}', findName: '{kind} on {st}',
    riddleN: 'Riddle {tag}', correct: 'Got it.', crossOff: 'One crossed off the letter.', startTitle: 'Three riddles in the letter. Start with any.', startSub: 'The fog isn\'t going anywhere.', provLine: '{prov}. A province. Simple as that.',
    thisArea: 'This area', tierLit: 'This area is lit up. Come back at night — it\'s different.', tierStamp: 'Got an area stamp', tierPct: 'Walked {pct}% of the streets', loopTitle: 'Loop closed', 'loopFinds.one': '1 thing turned up inside', 'loopFinds.other': '{count} things turned up inside', loopClear: 'The fog inside cleared',
    loopSolved: 'A full loop. The books are all inside.', deadSolved: 'Dead end. Turn back — there\'s no other way.', pickTitle: 'Found something.', pickSub: 'No rush. Look when you stop.', emptyTitle: 'Your pocket is empty.', emptySub: 'Head toward the light.',
    aroundHere: 'around here', doorstep: 'your doorstep', listSep: ', ', sStreets: 'Walked {names} end to end', 'sLoops.one': 'Closed 1 loop', 'sLoops.other': 'Closed {count} loops', 'sCats.one': 'Met 1 cat — it ignored you', 'sCats.other': 'Met {count} cats — none of them cared', sFromTo: 'From {from} to {to}. ', clauseSep: '. ', stop: '. ', sNothing: 'No street finished, no loop closed. ', sEmpty: 'Your pocket is empty, but a street came out of the fog. That counts. ', sEnd: 'You\'ll know these streets now.',
    'riddlesLeft.one': '1 riddle left', 'riddlesLeft.other': '{count} riddles left', riddlesDone: 'All three riddles solved', homeLine: 'Streets walked · {done} finished · {loops} loops closed',
    'solvedN.one': 'Solved 1 riddle', 'solvedN.other': 'Solved {count} riddles', noneSolved: 'The riddles are still open — save them for tomorrow', walkedSuffix: ' · walked', signPocket: 'The street sign is in your pocket', solved: 'Solved', areaDone: 'This area is done', walked: 'Done', intoBook: ' · added to your collection', quote: '"{line}"', nextOne: 'Next', keepAll: 'Keep all', deadAlley: 'the dead-end lane'
  }
});
