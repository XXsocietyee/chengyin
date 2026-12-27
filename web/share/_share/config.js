/*
 * 分享页唯一的配置文件。发布前由业主填写；空值的按钮不显示。
 * - apiBase：相对路径，与现有站点的 /prod-api 同源。
 * - appStoreUrl：App Store 地址（https://apps.apple.com/...），空 = 不显示「获取城瘾 App」。
 * - miniProgramCodeUrl：小程序码图片的同源路径（如 /_share/mini-code.png），空 = 不显示。
 * - appLinkBase：App 自己的 chein://mp/ 入口（App Config/Info.plist CFBundleURLSchemes 的 chein）。
 * - imageHosts：允许加载封面的 https 主机，与 App 已用的两处一致（PlayStationImage.secured / QUESTIFY_IMAGE_ORIGINS）。
 */
(function (root) {
  'use strict';
  root.CHEIN_SHARE_CONFIG = Object.freeze({
    apiBase: '/prod-api/',
    appStoreUrl: '',
    miniProgramCodeUrl: '',
    appLinkBase: 'chein://mp/',
    imageHosts: Object.freeze(['chengyin-oss.oss-cn-shanghai.aliyuncs.com', 'www.chengyinhub.com']),
    requestTimeoutMs: 10000
  });
})(typeof self !== 'undefined' ? self : this);
