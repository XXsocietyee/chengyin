// 背包「线索」页接 clue-book 的那一处。已经接在 pages/play/theme-backpack.wxml 里，这里只认它在不在，给出图和测试用
const TAG = '<clue-book wx:if="{{clueBook}}" book="{{clueBook}}" look-class="{{lookOn ? lookClass : \'\'}}" />';
const bagWxml = (s) => { if (s.split(TAG).length !== 2 || !s.includes('!themeBag.counts.clues && !clueBook')) throw new Error('theme-backpack.wxml 里没接 clue-book'); return s; };
module.exports = { TAG, bagWxml };
