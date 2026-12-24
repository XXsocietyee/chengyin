// 总控要接的那几处（HOOK.md「案件册并进线索」）里画面上的两处。出图和测试都用这一份，照抄时和这里一样
const TAG = '<clue-book wx:if="{{clueBook}}" book="{{clueBook}}" look-class="{{lookOn ? lookClass : \'\'}}" />';
const once = (s, a, b) => { if (s.split(a).length !== 2) throw new Error('theme-backpack.wxml 变了，找不到：' + a); return s.replace(a, () => b); };
/** theme-backpack.wxml → 接好以后的样子 */
const bagWxml = (s) => once(once(s, 'wx:if="{{!themeBag.counts.clues}}"', 'wx:if="{{!themeBag.counts.clues && !clueBook}}"'), '</block></view></view></view>\n<view slot="tasks"', '</block></view></view>' + TAG + '</view>\n<view slot="tasks"');
module.exports = { TAG, bagWxml };
