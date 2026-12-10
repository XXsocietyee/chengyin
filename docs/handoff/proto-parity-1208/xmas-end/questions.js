// 「待定问题」屏:要业主拍板才能写代码的问题。每条同时是一项审阅(右栏可选 通过 / 要改 / 有疑问 + 批注)。
// 每条写清默认做法,让业主只需回 是 / 否。没有问题时整屏删掉(连同 index.html 里的 <script src="questions.js">)。
(function () {
  var Q = [
    ['小红书话题', '默认话题 #城瘾圣诞颂歌 。可以吗?'],
    ['开奖时间', '默认 2027 年 1 月 1 日开奖,客服私信通知中奖者。可以吗?'],
    ['奖品', '抽奖页默认不写具体奖品(由客服在私信里说明)。要在页面上写出奖品吗?'],
    ['入口', '默认只有走完圣诞颂歌的玩家在收尾页看到「参加圣诞抽奖」;其他路线不出现。可以吗?']
  ];
  var html = '<view class="dwq"><view class="dwq__h">待定问题</view><view class="dwq__s">这几条要你拍板后才写代码。右栏每一条都能选「通过 / 要改 / 有疑问」并写批注,点「保存」后我这边能直接读到。</view>' +
    Q.map(function (q, i) { return '<view class="dwq__i" data-mk="' + (i + 1) + '"><view class="dwq__n">' + (i + 1) + '</view><view><view class="dwq__t">' + q[0] + '</view><view class="dwq__b">' + q[1] + '</view></view></view>'; }).join('') + '</view>';
  var notes = '<ol class="notes">' + Q.map(function (q, i) { return '<li data-n="' + (i + 1) + '"><b>' + q[0] + '</b>:' + q[1] + '</li>'; }).join('') + '</ol>';
  document.getElementById('screens').insertAdjacentHTML('afterbegin', '<section class="scr cyp theme-light" data-id="q" data-title="待定问题" data-group="说明" data-src="">' + html + notes + '</section>');
})();
