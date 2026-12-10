// 圣诞颂歌 · 走完之后的收尾页 + 圣诞抽奖弹窗(业主 12-10)
//   v1 → v2(业主:"分享的内容应该是一个弹窗,显示他拍的全部照片";"2027 字体设计很丑")
//   抽奖不再是单独一屏:收尾页上弹出一张卡,里面是这一晚拍的全部照片 + 抽奖码 + 三步,截这张卡发小红书。
//   2027 给三种写法(A / B / C),业主挑一种。
(function () {
  var U = UI;
  function notes(list) { return '<ol class="notes">' + list.map(function (t) { return '<li data-n="' + t[0] + '">' + t[1] + '</li>'; }).join('') + '</ol>'; }

  var YEARS = {
    a: '<view class="xy xy--a"><text class="xy-k">MERRY CHRISTMAS · HAPPY NEW YEAR</text><text class="xy-n">2027</text></view>',
    b: '<view class="xy xy--b"><text class="xy-n">2027</text><i class="xy-st s1"></i><i class="xy-st s2"></i><i class="xy-st s3"></i><i class="xy-st s4"></i></view>',
    c: '<view class="xy xy--c"><view class="xy-ring"><text class="xy-n">2027</text></view><text class="xy-k">新年快乐</text></view>'
  };

  function finale(year, mk) {
    return '<view class="xe xe--dark">' +
      '<view class="xe-top"><view class="xe-back" data-toast="返回">‹</view></view>' +
      '<image class="xe-logo" src="assets/xm/logo-light.png"></image>' +
      '<view' + (mk ? U.mk(1) : '') + '>' + YEARS[year] + '</view>' +
      '<image class="xe-div" src="assets/xm/divider-1.png"></image>' +
      '<view class="xe-h">圣诞快乐，新年快乐！</view>' +
      '<view class="xe-p">这一晚，你们走过 7 棵圣诞树，拍下 9 张。<br>愿你和家人平安喜乐，把这一路的灯光带回家。</view>' +
      '<view class="xe-sig">城瘾 · 圣诞颂歌</view>' +
      '<image class="xe-div" src="assets/xm/divider-2.png"></image>' +
      '<view class="xe-acts">' +
        '<view class="xe-btn xe-btn--gold" data-go="xm-pop"' + (mk ? U.mk(2) : '') + '>参加圣诞抽奖</view>' +
        '<view class="xe-row" data-toast="打开我的圣诞卡"><text>我的圣诞卡</text><text class="xe-v">3 ›</text></view>' +
        '<view class="xe-row" data-toast="打开上海图鉴"><text>上海图鉴</text><text class="xe-v">7 / 12 ›</text></view>' +
        '<view class="xe-btn2" data-toast="再走一条">再走一条</view>' +
      '</view>' +
    '</view>';
  }

  var photos = '';
  for (var i = 1; i <= 9; i++) photos += '<image class="xp-ph" src="assets/xm/p' + i + '.jpg"></image>';

  var pop = finale('a', false) +
    '<view class="xp-mask" data-go="xm-finale"></view>' +
    '<view class="xp"' + U.mk(1) + '>' +
      '<view class="xp-x" data-go="xm-finale">✕</view>' +
      '<view class="xp-card"' + U.mk(2) + '>' +
        '<view class="xp-hd"><image class="xp-logo" src="assets/xm/logo-dark.png"></image><text class="xp-t">圣诞抽奖</text><text class="xp-codev"' + U.mk(4) + '>XM27-8K4Q</text></view>' +
        '<view class="xp-grid"' + U.mk(3) + '>' + photos + '</view>' +
        '<view class="xp-meta"><text>上海 · 圣诞颂歌 · 2026.12.24</text><text>7 棵树 · 9 张</text></view>' +
      '</view>' +
      '<view class="xp-steps"' + U.mk(5) + '><text>保存图片</text><i>›</i><text>发小红书 #城瘾圣诞颂歌</text><i>›</i><text>私信客服抽奖码</text></view>' +
      '<view class="xe-btn xe-btn--blk" data-toast="已保存到相册"' + U.mk(6) + '>保存这张图</view>' +
    '</view>';

  var SCREENS = [
    ['xm-finale', '圣诞颂歌 · 走完了', '圣诞颂歌收尾', 'cyp theme-dark', finale('a', true), 'pages/play/components/xmas-finale/index.wxml(done 面板)', notes([
      [1, '2027 用写法 A(业主选定):细衬线大字,宽字距,香槟金单色;上面一行小号英文大写。'],
      [2, '「参加圣诞抽奖」:在这一页上弹出照片卡(下一屏),不跳新页面。']])],
    ['xm-pop', '圣诞抽奖 · 照片卡弹窗', '圣诞颂歌收尾', 'cyp theme-dark', pop, '(新:收尾页上的弹窗,不加新路由)', notes([
      [1, '点「参加圣诞抽奖」从底部弹起(收尾页压暗留在后面),点空白处或 ✕ 收起。整张弹窗一屏放下,不滚动。'],
      [2, '白色照片卡就是要分享出去的那张图:鹿角字标 + 「圣诞抽奖」。'],
      [3, '这一晚拍的全部照片拼成一个固定大小的正方形:9 张以内 3 列,10–16 张 4 列,17–25 张 5 列,更多取最近 25 张;卡片高度不变,弹窗不滚动。'],
      [4, '抽奖码放在卡片标题行右边,保存的图里一定带上,客服凭码核对。'],
      [5, '三步压成一行,放在卡片外面(不进分享图):保存图片 › 发小红书带话题 › 私信客服抽奖码。纯文字,不放外链。'],
      [6, '「保存这张图」把白色照片卡存进相册。']])]
  ];
  document.getElementById('screens').insertAdjacentHTML('beforeend', SCREENS.map(function (s) {
    return '<section class="scr ' + s[3] + '" data-id="' + s[0] + '" data-title="' + s[1] + '" data-group="' + s[2] + '" data-src="' + s[5] + '">' + s[4] + s[6] + '</section>';
  }).join(''));
  window.ACT = Object.assign(window.ACT || {}, {});
})();
