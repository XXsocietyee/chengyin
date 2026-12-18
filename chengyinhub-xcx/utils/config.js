// 全局配置文件
const API_BASE_URL = 'https://www.chengyinhub.com/prod-api';
const TEST_API_BASE_URL = 'https://8120-agqyfqxs5vwolymtoibzq3fhde.instabox.tech';
const TRUSTED_ASSET_HOSTS = ['www.chengyinhub.com', 'chengyin-oss.oss-cn-shanghai.aliyuncs.com', 'xianghuioss.oss-cn-shanghai.aliyuncs.com'];

function normalizeApiBaseUrl(value) {
  var url = String(value || '').trim().replace(/\/+$/, '');
  if (!/^https:\/\/[^/?#]+(?:[/?#]|$)/i.test(url)) return '';
  return url;
}

function resolveRuntimeConfig(envVersion, externalConfig) {
  envVersion = String(envVersion || '').toLowerCase();
  if (envVersion === 'release') {
    // L10-084:只返回有人读的字段(envVersion 供 B3 请求头标记构建类型)。
    return {
      envVersion: 'release',
      apiBaseUrl: API_BASE_URL,
      assetBaseUrl: API_BASE_URL + '/profile/',
    };
  }

  var environment = envVersion === 'trial' ? 'staging' : 'develop';
  var apiEnvironments = (externalConfig && externalConfig.apiEnvironments) || {};
  var configuredUrl = normalizeApiBaseUrl(apiEnvironments[environment]);
  // B07(Questify 2026):非 release 构建默认连 TEST 后端,不改配置就连不到生产。
  // 连生产只能在 ext.json 里显式写 apiEnvironments.useProduction: true。
  var apiBaseUrl = configuredUrl
    || (apiEnvironments.useProduction === true ? API_BASE_URL : TEST_API_BASE_URL);
  return {
    envVersion: envVersion === 'trial' || envVersion === 'develop' ? envVersion : 'unknown',
    apiBaseUrl: apiBaseUrl,
    assetBaseUrl: apiBaseUrl + '/profile/',
  };
}

function resolveFromWx(wxApi) {
  var envVersion = 'unknown';
  var externalConfig = {};
  try { envVersion = wxApi.getAccountInfoSync().miniProgram.envVersion; } catch (e) {}
  try { externalConfig = wxApi.getExtConfigSync() || {}; } catch (e) {}
  return resolveRuntimeConfig(envVersion, externalConfig);
}

function trustedHttpsUrl(value) {
  var match = String(value || '').match(/^https:\/\/([^/?#]+)(?:[/?#]|$)/i);
  return !!match && TRUSTED_ASSET_HOSTS.indexOf(match[1].toLowerCase()) >= 0;
}

const config = {
  apiBaseUrl: API_BASE_URL,
  // 静态资源基础URL
  baseImgUrl: API_BASE_URL + '/profile/',
  trustedAssetHosts: TRUSTED_ASSET_HOSTS.slice(),
  isTrustedAssetUrl: trustedHttpsUrl,
  resolveRuntimeConfig: resolveRuntimeConfig,
  resolveFromWx: resolveFromWx,
  // 第九轮 m1 第 8 项:首次进漫游的大气层转场视频(m3 制作)。空 = 不播。上传与填写步骤见 docs/发版checklist.md「漫游大气层转场视频」。
  roamAtmosVideoUrl: '',
  // 第十一轮 g4(j3 F19):故事手写体(龙藏体 Long Cang,SIL OFL 1.1)放自己的 OSS,不走 fonts.gstatic.com。空 = 系统字体。上传与 CORS 见 docs/发版checklist.md「故事手写体」。
  storyFontUrl: 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/static/fonts/longcang-v21.ttf',
};

module.exports = config;
