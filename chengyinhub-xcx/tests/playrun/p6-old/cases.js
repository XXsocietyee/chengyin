'use strict'
// 同一批合成输入。各自从生产 JS 读取默认状态与文案。
const date = '周六 14:00', name = '周末测试活动'
const ticket = { id: 8, name: '单人票', _id: '8', _nameText: '单人票', _priceText: '¥28', _dateText: date, _available: true, price: 28, stock: 10, quantity: 1 }
const activity = { id: 6, name, title: name, formattedDateTime: date, description: '报名后请在票夹查看入场凭证', registrationList: [], ticketList: [ticket] }
const bill = { pageState: 'ready', paymentReady: true, activityInfo: activity, ticketList: [ticket], selectedTicket: ticket, totalAmount: 28, ticketCount: 1, count: 1 }
const user = { realName: '测试员', phone: '***', nickname: '测试员', name: '测试员', gender: 1 }
const club = { id: 19, name: '周末步行社', metaLine: '12 位成员', joinPolicyText: '自由加入', memberCount: 12, introduction: '每周一次的步行活动' }
const nodes = ['申请已提交', '资料审核', '完成'].map((title, i) => ({ title, status: ['done', 'doing', 'todo'][i], time: i < 2 ? date : '' }))
const apply = { bootstrapState: 'ready', mode: 'intro' }
const event = { ...activity, _timeText: date, _statusText: '报名中', participants: 4, _pct: 40, _gapLabel: '剩余', _gapText: '6 人' }
const badges = ['启程', '探索', '同行', '发现', '相遇', '归来'].map((name, i) =>
  ({ name, pinId: i + 1, _idx: i, monogram: name[0], locked: i > 2, cond: '完成一次活动' }))
const trees = { inline: true, trees: [...nodes, ...nodes.slice(0, 2)].map((n, id) => ({ id, got: !id })), title: '圣诞树', total: 5, doneCount: 1, pick: -1 }
const story = {
  kitReady: true, bootHold: false, order: 'read', reducedMotion: true, chapterFull: true, chapter: { id: 1, name: '测试章节' }, mode: 1, lookClass: 'look--stardust',
  chrome: { backMid: 44, contentTop: 72, sheetTop: 72 }, loading: false, paraLimit: 12,
  chapterParas: [{ i: 0, in: true, kind: 'text', text: '这是测试章节。' }, { i: 1, in: true, kind: 'voice', who: '向导', text: '准备好了吗？' }],
  carol: true, lookOn: true, nextNode: { nodeId: 5, name: '测试站' },
  carolBag: { cap: 6, used: 0, bag: [], found: [], shCamera: true }
}
module.exports = {
  consumer: [
    ['home', 'pages/index/index', { scrollH: 814, userInfo: user, city: '上海', splashOn: false, heroVisible: true, heroH: 700, recoCards: [event] }],
    ['events', 'pages/activity/list/index', { loading: false, events: [event] }],
    ['activity', 'pages/activity/detail/index', { id: 6 }, {
      'cy-scene-play-activity-detail': { state: 'ready', info: activity, titleText: name, dateText: date, statusText: '报名中', hostName: club.name, tickets: [ticket] }
    }],
    ['signup', 'pages/activity/baoming/baoming', bill],
    ['checkout', 'pages/activity/baoming/baoming', { ...bill, selectedAddress: user, addressList: [user], participantState: 'ready', hostShareChecked: true, quoteReady: true }],
    ['tickets', 'subpackageMember/signup/index', { walletState: 'ready', ticketList: [{ wGo: '开始游戏', wKey: 'a', wTitle: name, wSub: date, wColor: '#345557', name, id: 6 }], currentSwiperTicket: 0 }],
    ['membership', 'subpackageMember/market/membership/index', { state: 'ready', view: { active: true, enabled: true, count: 3, days: 12, untilText: '2027-01-12', price: '¥12', buyLabel: '续费' } }],
    ['me', 'pages/member/index/index', { profileMounts: [{ id: 1 }] }, { 'cy-profile': { userInfo: user, nickname: user.nickname, loading: false, loaded: true } }],
    ['profile', 'pages/gerenziliao/gerenziliao', { loaded: true, loading: false, userInfo: user, nickname: user.nickname }]
  ],
  club: [
    ['merchant', 'pages/merchant/index/index', { merchantName: '测试店铺', merchantAccess: { canReadFinance: true, canWriteProfile: true }, businessStatus: 0 }],
    ['apply', 'pages/club/apply/index', apply],
    ['apply-form', 'pages/club/apply/index', { ...apply, mode: 'form', step: 1, stepIn: true, stepTitle: '基本资料' }],
    ['edit', 'pages/club/edit/index', { routeReady: true, clubId: club.id }, {
      'cy-scene-club-edit': { ...club, loadState: 'ready', clubName: club.name, isOwner: true }
    }],
    ...['vertical', 'horizontal'].map(mode => ['timeline-' + mode, 'pages/club/components/cy/timeline/index', { nodes, mode }]),
    ['detail', 'pages/club/detail/index', { club, detailLoaded: true, clubId: club.id, activeTab: 'posts', loading: false, posts: [], postsLoaded: true }],
    ['manage', 'pages/club/detail/index', { club: { ...club, isOwner: true }, detailLoaded: true, activeTab: 'manage',
      leadTimelineNodes: nodes, leadTimelineSummary: '资料审核', leadTimelineOpen: true, ownerStage: 'review', ownerStageHint: '等待审核结果', ownerPrimaryLabel: '审核中' }],
    ['checkin', 'pages/club/checkin-detail/index', { state: 'ready', detail: { phoneText: '***', statusTimeText: date, sessionTimeText: date, orderTimeText: date, operatorName: '测试员', storeName: '测试店铺', displayName: user.nickname, topicName: name, ticketText: ticket.name, statusText: '已核销', paidAmountText: '28.00', verifyTimeText: date } }],
    ['attendance', 'pages/activity/components/event-attendance/index', { organizer: true, snapshot: { receiving: true, dutyWindow: date, checkinWindow: date, dutyLabel: '现场', config: { meetingName: '测试集合点', role: '值班员' } } }]
  ],
  explore: [
    ['roam', 'pages/roam/index', { screen: 'intro' }],
    ['badges', 'subpackageP3/pages/badge-wall/index/index', { badges, badgeGroups: [{ title: '活动', key: 'a', items: badges }], unlockedCount: 3, ringOn: true, loading: false }],
    ['daily', 'pages/playkit/components/playkit-dailysign/index', { show: true, printed: true, dateLabel: date, serialLabel: '0001', address: club.name, lineList: ['测试签到'], revealed: true }],
    ...[4000, 6000].map(steps => ['walk-' + steps, 'pages/playkit/components/playkit-walk/index',
      { full: true, show: true, goalLocked: true, steps, goal: 6000, reducedMotion: true }]),
    ['notice', 'pages/agreement/index', {}],
    ['notice-footer', 'pages/agreement/index', {}],
    ...['sheet', 'sheet-footer'].map(key => [key, 'pages/deregister/index', {}, {
      'cy-scene-settings-deregister': { status: 'ELIGIBLE', verificationMethod: 'SMS', showNoticeSheet: true },
      'cy-scene-sheet': { _render: true, _in: true, panelTopPx: 44 }
    }]),
    ['consent', 'pages/deregister/index', {}, { 'cy-scene-settings-deregister': { status: 'ELIGIBLE', verificationMethod: 'SMS' } }]
  ],
  carol: [
    ...['items', 'clues', 'game'].map((tab, tabIndex) => ['bag-' + tab, 'pages/play/index',
      { ...story, themeBackpackOpen: true, themeBackpackTab: tab }, {
        'cy-carol-trees': trees,
        'proto-bag': { sheetOn: true, tabIndex },
        'proto-sheet': { _on: true, _ready: true, _kind: 'stardust', _pal: 'default' }
      }]),
    ...['scan', 'receipt'].map(key => [key, 'pages/playkit/components/playkit-scan/index', {
      show: true, kind: '文字', title: '测试站', carol: true, reducedMotion: true,
      scanned: key === 'receipt', reply: key === 'receipt' ? '扫码成功' : ''
    }]),
    ['dialogue', 'pages/play/index', story],
    ...['self', 'other', 'gold', 'ticket'].map(key => {
      const msgShow = key === 'self' || key === 'other'
      return [key, 'pages/playkit/components/xmas-finale/index', {
        stage: 'pages', inOn: true, navTop: 24, info: { route: '测试场次', date }
      }, { 'cy-carol-end': { pg: msgShow ? 'message' : key, to: key, msgShow, gold: true, landed: true } }]
    }),
    ['trees', 'pages/playkit/components/carol-trees/index', trees],
    ['arrive', 'pages/play/index', { ...story, sheet: { show: true, node: { nodeId: 5, placeNum: 1, name: '测试站', metaLine: '第一站' } } }],
  ]
}
// 再拍资源到齐的状态。图取 master 包内文件，两个版本用相同字节，离线状态也保留。
for (const part of ['consumer', 'club']) {
  for (const [key, route, data, children] of module.exports[part].slice()) {
    if (!['apply', 'detail', 'me', 'profile'].includes(key)) continue
    const imgOn = { hero: true, cover: true }
    const props = key === 'me' ? { 'cy-profile': { ...children['cy-profile'], imgOn } } : children
    module.exports[part].push([key + '-loaded', route, { ...data, imgOn }, props])
  }
}
