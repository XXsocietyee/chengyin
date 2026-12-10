/* subpackageRoam 字典(ns: roamStamp):citystamp 页 + scene-roam-stamp-album。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('roamStamp', {
  zh: {
    thisStop: '这一站', sticker: '城市贴纸', todaySign: '今日城市签', drop: '投进信箱', dragHint: '把它拖进信箱，或点下面', release: '松手，投进去', shootFirst: '先拍一张', swapping: '换 TA 那张…', dropped: '投进去了',
    uploadFail: '图没传上去，回去重试一次', saveFail: '没存上，回去重试一次', swapFail: '换的时候断了，回去重试一次', pullDown: '按住小票，往下拉', scratchHint: '刮开 TA 留给你的那句', scratch: '刮开', revealedHint: '收下就走 · 你留的那句已经在等下一个人',
    tearFirst: '先把小票撕下来', noImage: '这张没有图可存', saved: '已存进相册', albumTitle: '需要相册权限', albumContent: '在设置里允许保存到相册后再存一次。', goSettings: '去设置', cancel: '取消', albumFail: '存进相册失败，请重试', dlFail: '票图没下下来，请重试', scratchFirst: '先刮开 TA 留的那句',
    alMine: '我的', alReceivedTab: '收到的', alKindCancel: '盖销票', alKindFree: '自由拍'
  },
  en: {
    isEn: true,
    thisStop: 'This stop', sticker: 'City sticker', todaySign: 'Today\'s city stamp', drop: 'Drop in mailbox', dragHint: 'Drag it into the mailbox, or tap below', release: 'Let go to drop it in', shootFirst: 'Take a photo first', swapping: 'Swapping for theirs…', dropped: 'Dropped in',
    uploadFail: 'Photo didn\'t upload — go back and retry', saveFail: 'Didn\'t save — go back and retry', swapFail: 'Swap got cut off — go back and retry', pullDown: 'Hold the ticket and pull down', scratchHint: 'Scratch to see the line they left you', scratch: 'Scratch', revealedHint: 'Keep it and go · your line is waiting for the next person',
    tearFirst: 'Tear off the ticket first', noImage: 'No image to save', saved: 'Saved to album', albumTitle: 'Album access needed', albumContent: 'Allow saving to album in Settings, then save again.', goSettings: 'Settings', cancel: 'Cancel', albumFail: 'Couldn\'t save to album — please retry', dlFail: 'Ticket image didn\'t download — please retry', scratchFirst: 'Scratch off their line first',
    alMine: 'Mine', alReceivedTab: 'Received', alKindCancel: 'Postmarked', alKindFree: 'Free shot',
    back: 'Back', leaveNote: 'Leave a line for the next person here', retake: 'Retake', takeOne: 'Take a photo', notePh: 'e.g. The soy milk shop on the corner opens at 7 — don\'t come early', noteLabel: 'Leave a line for the next person',
    noTicket: 'No ticket to swap yet', noTicketSub: 'Your line is in. Wait for the next person to swap.', depart: 'From', serial: 'No.', leftBy: 'Left by', someone: 'Someone at this stop', leftAt: 'Left at', forYou: 'A line for you',
    photoOnly: '(No words — just a photo)', saveAlbum: 'Save to album', keepGo: 'Keep it, let\'s go',
    alViewReceived: 'View this received stamp', alNotYet: 'Not yet', alReceivedErr: 'Couldn\'t open received stamps', alErr: 'Couldn\'t open the stamp album', retry: 'Retry', alEmpty: 'No stamps yet', alCamera: 'Open stamp camera', alNoReceived: 'No received stamps yet',
    alMini: 'Each stamp you swap for lands here.', alLoadingNext: 'Loading next page', alRetryNextLabel: 'Retry loading next page', alRetryNext: 'Page didn\'t load · tap to retry', alMoreLabel: 'Load more city stamps', alMore: 'Load next page', alAllReceived: 'That\'s all your received stamps',
    alReceived: 'Received stamp', alPreview: 'View full image', alSource: 'Source', alSourceV: 'Swapped for one of yours · sender anonymous', alKind: 'Type', alTime: 'Taken'
  }
});
