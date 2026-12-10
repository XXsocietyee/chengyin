/* subpackageRoam 字典(ns: roamNearby):nearby 地图页(含 team-recovery-panel)。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('roamNearby', {
  zh: {
    near: '附近', nearZero: '附近 · 0 个节点', hdTeams: ' · {count} 支队伍', hdPlaces: ' · {count} 处地点', hdShops: ' · {count} 家商家',
    layerAllPlaces: '全部地点', layerAllShops: '全部商家', layerTopic: '主题', layerActivity: '活动', thisWeek: '本周', allDistances: '全部距离',
    free: '自由探索', orient: '城市定向', hotEvent: '热门活动', freeLetter: '探', orientLetter: '定', eventLetter: '活', teamLetter: '队', topicTeam: '主题队伍',
    applyTitle: '申请加入这支队伍', applyPh: '想跟队长说一句（可选）：同场打算、几个人…', applySubmit: '提交申请', confirmFail: '操作确认没有打开，请重试', thisPlayer: '这位玩家',
    rejectTitle: '拒绝这条申请？', rejectContent: '拒绝后对方不能再申请加入这支队伍。此操作不可撤销。', rejectOk: '拒绝申请', truncated: '只显示离你最近的 {count} 处',
    ratio: '{j}/{m} 人', topicName: '主题《{name}》', missing: '还差 {count} 人', viewTeam: '查看队伍', visited: '到过', rowType: '类型', rowAddress: '地址', rowWhere: '位置',
    startChallenge: '开始挑战', goHere: '去这里', navigate: '导航', viewDetail: '查看详情', stepPhoto: '到场拍照', stepQuiz: '观察答题', stepBadge: '收藏勋章',
    ratings: ' · {count} 条评价', challengeDone: '已完成挑战', swapOne: '投一张换一张', player: '玩家', locating: '正在确认你的位置…',
    notThere: '还没到：离这里约 {d}，走到附近再开始', kmUnit: '{n} 公里', mUnit: '{n} 米', needLocation: '需要定位才能确认你到了这里', uploading: '正在上传', uploadFail: '照片没有传上去，再拍一次试试',
    xhsCopied: '已复制「{name}」，去小红书搜索看看笔记', linkCopied: '原文链接已复制，可在浏览器打开', rateFirst: '先点星星打个分', writeFirst: '写一句游玩感受', reviewFail: '评价没有发出去，请重试', reviewPosted: '评价已发布'
  },
  en: Object.assign({
    isEn: true,
    near: 'Nearby', nearZero: 'Nearby · 0 spots', 'hdTeams.one': ' · 1 team', 'hdTeams.other': ' · {count} teams', 'hdPlaces.one': ' · 1 place', 'hdPlaces.other': ' · {count} places', 'hdShops.one': ' · 1 shop', 'hdShops.other': ' · {count} shops',
    layerAllPlaces: 'All places', layerAllShops: 'All shops', layerTopic: 'Topics', layerActivity: 'Events', thisWeek: 'This week', allDistances: 'Any distance',
    free: 'Free exploration', orient: 'City orienteering', hotEvent: 'Popular event', freeLetter: 'E', orientLetter: 'O', eventLetter: 'A', teamLetter: 'T', topicTeam: 'Topic team',
    applyTitle: 'Apply to join this team', applyPh: 'Say something to the leader (optional): plans, how many of you…', applySubmit: 'Send', confirmFail: 'Couldn\'t open the confirmation — please retry', thisPlayer: 'this player',
    rejectTitle: 'Decline this request?', rejectContent: 'They won\'t be able to apply to this team again. This can\'t be undone.', rejectOk: 'Decline', truncated: 'Showing the {count} closest only',
    ratio: '{j}/{m}', topicName: 'Topic: {name}', 'missing.one': '1 more needed', 'missing.other': '{count} more needed', viewTeam: 'View team', visited: 'Been here', rowType: 'Type', rowAddress: 'Address', rowWhere: 'Location',
    startChallenge: 'Start challenge', goHere: 'Go here', navigate: 'Directions', viewDetail: 'View details', stepPhoto: 'Photo on site', stepQuiz: 'Look & answer', stepBadge: 'Collect badge',
    'ratings.one': ' · 1 review', 'ratings.other': ' · {count} reviews', challengeDone: 'Challenge done', swapOne: 'Drop one, get one', player: 'Player', locating: 'Checking your location…',
    notThere: 'Not there yet — about {d} away. Get closer, then start', kmUnit: '{n} km', mUnit: '{n} m', needLocation: 'Location needed to confirm you\'re here', uploading: 'Uploading', uploadFail: 'Photo didn\'t upload — try another shot',
    xhsCopied: 'Copied "{name}" — search it on RedNote', linkCopied: 'Link copied — open it in a browser', rateFirst: 'Tap the stars to rate first', writeFirst: 'Write a line about your visit', reviewFail: 'Review didn\'t post — please retry', reviewPosted: 'Review posted',
    back: 'Back', mapA11y: 'Map of nearby teams', allNodes: 'All spots', all: 'All', onlyTeams: 'Topic teams only', teams: 'Topic teams', placePlay: 'Place play', colon: ': ', expandOpts: ', show options', shops: 'Shops',
    map: 'Map', list: 'List', noNodes: 'Nothing nearby yet', denied: 'This content can\'t be viewed', loadErr: 'Couldn\'t load what\'s nearby', retry: 'Retry', rangeColon: 'Range: ', mapStyle: 'Map style', myTeams: 'My teams', close: 'Close',
    reportLabel: 'Report this team', report: 'Report team', applicantsHd: 'Join requests', decline: 'Decline', approve: 'Approve', noApplicants: 'No requests yet', collapseOpts: 'Hide options', collapseCard: 'Close card', flip: 'Flip for details',
    collapse: 'Collapse', openInMap: 'Open in map:', sources: 'Sources', expand: 'Expand', copySource: 'Copy source link', completed: 'Done', challenge: 'Place challenge', xhsLabel: 'See notes on RedNote', xhs: 'RedNote', xhsCopy: 'Copy the place name to search',
    online: 'What people say online', copyOrigColon: 'Copy original link: ', copyOrig: 'Copy original link', reviews: 'Player reviews', stars: 'stars', noReviews: 'No reviews yet. Finish the challenge and write the first one.',
    reviewPh: 'Tell us about the challenge and this place', writeReview: 'Write a review', postReview: 'Post review', posting: 'Posting…', swipeUp: 'Swipe up for more', shootArrival: 'Take a photo of yourself arriving', range: 'Range'
  }, require('./roamTeamPanel').en)
});
