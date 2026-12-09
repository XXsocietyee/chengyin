// 分享卡改版:业主 2026-12-09「这朵花太丑了,做得更有格调」。三个方向都用《迟到情书》自己的照片,底下是真小程序的阅读页截图。
(function () {
  var A = 'assets/share/';
  function notes(list) { return '<ol class="notes">' + list.map(function (t) { return '<li data-n="' + t[0] + '">' + t[1] + '</li>'; }).join('') + '</ol>'; }
  function qr(dark) { // 占位小程序码(真码由后端 getwxacode 生成)
    var c = '', fg = dark ? '#F4EFE4' : '#1B1A17';
    for (var y = 0; y < 9; y++) for (var x = 0; x < 9; x++) if (((x * 7 + y * 3 + x * y) % 5) < 2 || (x < 3 && y < 3) || (x > 5 && y < 3) || (x < 3 && y > 5)) c += '<rect x="' + x + '" y="' + y + '" width="1" height="1"/>';
    return '<svg class="qr" viewBox="0 0 9 9" fill="' + fg + '">' + c + '</svg>';
  }
  function sheet(card, mk) {
    return '<view class="sh-bg" style="background-image:url(' + A + 'read.jpg)"></view><view class="sh-mask"></view>' +
      '<view class="sh"><view class="sh__grab"></view>' + card +
      '<view class="sh__p">不剧透的分享卡：朋友扫码直接从第一站开始</view>' +
      '<view class="sh__go" data-toast="已存到相册"' + (mk ? UI.mk(mk) : '') + '>保存图片</view></view>';
  }

  // A 航空邮简
  var cardA = '<view class="ca"' + UI.mk(1) + '><view class="ca__in">' +
    '<view class="ca__ph" style="background-image:url(' + A + '9913313.jpg)"></view>' +
    '<view class="ca__stamp"' + UI.mk(2) + '><view class="ca__st" style="background-image:url(' + A + '9913611.jpg)"></view><view class="ca__pm"><b>天津</b><i>2026·12·09</i></view></view>' +
    '<view class="ca__t">迟到情书</view><view class="ca__l">解放北路 · 我点亮了 0 / 11 处</view>' +
    '<view class="ca__ft"><view class="ca__addr"><i>寄给</i><b>下一个拆信的人</b></view>' + qr(false) + '</view></view></view>';

  // B 黑白电影海报
  var cardB = '<view class="cb"' + UI.mk(1) + '><view class="cb__ph" style="background-image:url(' + A + '9913312-bw.jpg)"></view><view class="cb__fade"></view>' +
    '<view class="cb__k">天津 · 解放北路</view><view class="cb__t"' + UI.mk(2) + '>迟到<br>情书</view>' +
    '<view class="cb__row"><view><b>11</b><i>站</i></view><view><b>0.66</b><i>公里</i></view><view><b>75</b><i>分钟</i></view>' + qr(true) + '</view></view>';

  // C 一枚大邮票
  var cardC = '<view class="cc"' + UI.mk(1) + '><view class="cc__in"><view class="cc__ph" style="background-image:url(' + A + '9913311.jpg)"><view class="cc__wave"></view></view>' +
    '<view class="cc__val">11<i>站</i></view><view class="cc__seal"' + UI.mk(2) + '>迟到<br>情书</view>' +
    '<view class="cc__ft"><view><b>迟到情书</b><i>天津 · 我点亮了 0 处</i></view>' + qr(false) + '</view></view></view>';

  var SCREENS = [
    ['before', '改前 · 分享卡', '分享卡', 'cyp theme-light', '<view class="shot" style="background-image:url(' + A + 'before.jpg)"></view>', 'pages/playkit/components/proto-sheets/index.wxml', ''],
    ['a', 'A · 航空邮简', '分享卡', 'cyp theme-light', sheet(cardA, 3), 'pages/playkit/components/proto-sheets/index.wxml', notes([
      [1, '整张卡做成一封航空邮简:米色信纸 + 红蓝斜纹边,封面换成路线里解放北路的老洋行照片(不再用玫瑰)。纸本外观的信件气质,和「迟到情书」故事同一个世界。'],
      [2, '右上角贴一张邮票(路线里的邮票照片)+ 圆形邮戳,邮戳写城市和今天日期。'],
      [3, '「保存图片」存下来的就是这张邮简本身(画布按同一版式画),码在右下角。']])],
    ['b', 'B · 黑白电影海报', '分享卡', 'cyp theme-light', sheet(cardB, 3), 'pages/playkit/components/proto-sheets/index.wxml', notes([
      [1, '整卡满版黑白照(解放北路老银行楼,提高对比),下半渐入墨黑,像一张老电影海报。'],
      [2, '大号竖排两行标题「迟到 / 情书」,上方小字城市和街名;底部一行 站 / 公里 / 分钟 粗体数字 + 白色小程序码。'],
      [3, '「保存图片」存下来的就是这张海报。']])],
    ['c', 'C · 一枚大邮票', '分享卡', 'cyp theme-light', sheet(cardC, 3), 'pages/playkit/components/proto-sheets/index.wxml', notes([
      [1, '整卡是一枚齿孔边大邮票:路线里信纸与羽毛笔的照片,盖一道波浪邮戳线。'],
      [2, '左上角面值写「11 站」,右侧朱红竖排印章「迟到情书」;底部白条留标题、城市和码。'],
      [3, '「保存图片」存下来的就是这枚邮票。']])]
  ];
  document.getElementById('screens').insertAdjacentHTML('beforeend', SCREENS.map(function (s) {
    return '<section class="scr ' + s[3] + '" data-id="' + s[0] + '" data-title="' + s[1] + '" data-group="' + s[2] + '" data-src="' + s[5] + '">' + s[4] + s[6] + '</section>';
  }).join(''));
})();
