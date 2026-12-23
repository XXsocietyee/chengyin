/* 颜色替身：四套主题 × 五种配色，从原型页面里量出来的。底座的 skins/ 到了以后只换这一个文件。
   一行依次是：字、底、按钮底、强调；骰子平常 / 过了 / 没过 的 暗面、亮面、数字、棱。 */
'use strict';
const K = ['ink', 'bg', 'popc', 'acc', 'd1', 'd2', 'dn', 'de', 'dy1', 'dy2', 'dyn', 'dye', 'dx1', 'dx2', 'dxn', 'dxe'];
const T = {
  stardust: {
    default: '#F2F2F0 #0A0A0A #2A2A2A #E9E2D0 #e6e9ef #d5d9e1 #ffffff #8d95a6 #e6e9ef #d5d9e1 #12883b #7acc9a #e6e9ef #d5d9e1 #e0251b #f48986',
    red: '#FFF4F5 #2A0E12 #482E32 #FFB8AC #b3322b #bf534d #ffeadf #ffb9a4 #f3f1ed #e0e0e0 #12883b #80cf99 #f3f1ed #e0e0e0 #e0251b #fa8d85',
    yellow: '#FFFBEF #2A2208 #484028 #F2D58A #e2ad35 #e7ba55 #2b1d05 #fff0bf #f3f1ed #e0e0e0 #12883b #80cf99 #f3f1ed #e0e0e0 #e0251b #fa8d85',
    blue: '#F2F4EF #0E1914 #2D3732 #DCE8D2 #1f6a5a #438274 #e6fff6 #9fe3cf #f3f1ed #e0e0e0 #12883b #80cf99 #f3f1ed #e0e0e0 #e0251b #fa8d85',
    white: '#111318 #F5F6F8 #D5D6D9 #111318 #1b1c21 #3f4045 #ffffff #8a8f9c #1b1c21 #3f4045 #22b455 #1f703e #1b1c21 #3f4045 #ff3b30 #982d29'
  },
  paper: {
    default: '#EEE6D2 #1C1A18 #302C28 #D9A93F #17130f #3c3935 #e4b850 #b98f35 #17130f #3c3935 #22b455 #1d6c36 #17130f #3c3935 #ff3b30 #972921',
    red: '#2A2420 #F2EAD8 #F7F1E4 #B02C24 #b23a2a #be5a4c #fff1dc #ffc7ae #f3f1ed #e0e0e0 #12883b #80cf99 #f3f1ed #e0e0e0 #e0251b #fa8d85',
    yellow: '#2E2416 #E4D0A6 #EDDDBA #8A2B1C #f6ebcf #e2dbc7 #5a2c16 #a9824f #f6ebcf #e2dbc7 #12883b #81cd8c #f6ebcf #e2dbc7 #e0251b #fb8a78',
    blue: '#1E140A #D2B286 #C2A27A #8E2A1E #27405f #4a5f79 #f3e7cd #a9bcd2 #27405f #4a5f79 #22b455 #24805a #27405f #4a5f79 #ff3b30 #9e3d45',
    white: '#1F1C18 #F4F0E6 #FAF7F1 #B0302A #26231f #494643 #f4ecdb #a59a86 #26231f #494643 #22b455 #24733d #26231f #494643 #ff3b30 #9d3028'
  },
  survival: {
    default: '#E4E7E9 #0E1012 #2C2E30 #FF8A3D #373c43 #575b61 #ffd54a #98a1ab #373c43 #575b61 #22b455 #2b7e4d #373c43 #575b61 #ff3b30 #a53b39',
    red: '#F3E3E0 #1C0A0A #3A2828 #7FE6C4 #9a4a28 #aa674a #ffe6c9 #e9a37b #f3f1ed #e0e0e0 #12883b #80cf99 #f3f1ed #e0e0e0 #e0251b #fa8d85',
    yellow: '#FFF2DC #2A1D0C #483B29 #8FD3FF #c98f45 #d2a163 #23170a #ffe0ad #f3f1ed #e0e0e0 #12883b #80cf99 #f3f1ed #e0e0e0 #e0251b #fa8d85',
    blue: '#EAF0E6 #111A14 #2F3831 #FFB35C #27475f #4a6479 #eef8ff #9cc3dc #27475f #4a6479 #22b455 #24835a #27475f #4a6479 #ff3b30 #9e4045',
    white: '#14202B #E3E9EE #C6CDD3 #D4561E #a3a9ac #b2b7b9 #14181a #e8ecee #f3f1ed #e0e0e0 #12883b #80cf99 #f3f1ed #e0e0e0 #e0251b #fa8d85'
  },
  cyber: {
    default: '#ECEBE4 #0B0B0F #2B2A2D #F3E600 #12151d #383a41 #ff7bcb #5fe3ff #12151d #383a41 #22b455 #1b6c3c #12151d #383a41 #ff3b30 #942a27',
    red: '#FFF1EC #2A2442 #3F3860 #FF9E7A #331628 #543b4a #ff9dba #ff5f8f #331628 #543b4a #22b455 #2a6d41 #331628 #543b4a #ff3b30 #a32a2c',
    yellow: '#FFEBDD #2A1712 #462C24 #FFB347 #35200f #554435 #ffbe57 #ff8a3c #35200f #554435 #22b455 #2b7136 #35200f #554435 #ff3b30 #a42f21',
    blue: '#EEF2F6 #1C2128 #2E353E #9FD0FF #16263c #3b495b #86d8ff #4aa8e0 #16263c #3b495b #22b455 #1d744a #16263c #3b495b #ff3b30 #963235',
    white: '#FFFFFF #1A2230 #2C384B #FF3B4E #f4f5f8 #e1e3e9 #e6256b #ff8fb8 #f4f5f8 #e1e3e9 #12883b #81d19e #f4f5f8 #e1e3e9 #e0251b #fa8f8a'
  }
};
function skin(look, pal) {
  const f = T[look] || T.stardust, v = (f[pal] || f.default).split(' '), o = {};
  K.forEach((k, i) => { o[k] = v[i]; });
  return o;
}
module.exports = { skin, T };
