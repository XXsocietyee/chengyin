const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const config = require('../../utils/config.js')

const PROD = 'https://www.chengyinhub.com/prod-api'
const TEST_HOST = 'https://8120-agqyfqxs5vwolymtoibzq3fhde.instabox.tech'

test('release 固定使用生产；develop/trial/unknown 未配置时默认 TEST（B07）', () => {
  assert.deepEqual(config.resolveRuntimeConfig('release'), {
    envVersion: 'release',
    apiBaseUrl: PROD,
    assetBaseUrl: PROD + '/profile/',
  })
  // ext.json 的开关与测试地址都不影响 release
  assert.equal(config.resolveRuntimeConfig('release', {
    apiEnvironments: { staging: 'https://staging.example.test/api', useProduction: false },
  }).apiBaseUrl, PROD)

  for (const envVersion of ['develop', 'trial', 'unknown', undefined]) {
    const runtime = config.resolveRuntimeConfig(envVersion)
    assert.equal(runtime.apiBaseUrl, TEST_HOST, String(envVersion))
    assert.equal(runtime.assetBaseUrl, TEST_HOST + '/profile/')
    assert.notEqual(runtime.apiBaseUrl, PROD)
  }
})

test('非 release 连生产只能显式 useProduction: true', () => {
  for (const envVersion of ['develop', 'trial']) {
    assert.equal(config.resolveRuntimeConfig(envVersion, { apiEnvironments: { useProduction: true } }).apiBaseUrl, PROD)
    for (const loose of ['true', 1, 'yes', null]) {
      assert.equal(config.resolveRuntimeConfig(envVersion, { apiEnvironments: { useProduction: loose } }).apiBaseUrl,
        TEST_HOST, 'useProduction=' + JSON.stringify(loose))
    }
  }
})

test('非 release 优先用显式 HTTPS 测试地址；明文地址拒绝并回落 TEST', () => {
  assert.equal(config.resolveRuntimeConfig('develop', {
    apiEnvironments: { develop: 'https://dev.example.test/api' },
  }).apiBaseUrl, 'https://dev.example.test/api')
  assert.equal(config.resolveRuntimeConfig('trial', {
    apiEnvironments: { staging: 'https://staging.example.test/api/' },
  }).apiBaseUrl, 'https://staging.example.test/api')
  assert.equal(config.resolveRuntimeConfig('trial', {
    apiEnvironments: { staging: 'http://staging.example.test/api' },
  }).apiBaseUrl, TEST_HOST)
})

test('resolveFromWx 按微信 envVersion 选择地址；读不到 envVersion 也不连生产', () => {
  const wxOf = (envVersion, ext) => ({
    getAccountInfoSync: () => ({ miniProgram: { envVersion } }),
    getExtConfigSync: () => ext || {},
  })
  assert.equal(config.resolveFromWx(wxOf('release')).apiBaseUrl, PROD)
  assert.equal(config.resolveFromWx(wxOf('develop')).apiBaseUrl, TEST_HOST)
  assert.equal(config.resolveFromWx(wxOf('trial')).apiBaseUrl, TEST_HOST)
  assert.equal(config.resolveFromWx({
    getAccountInfoSync: () => { throw new Error('unsupported') },
    getExtConfigSync: () => { throw new Error('unsupported') },
  }).apiBaseUrl, TEST_HOST)
})

test('app 启动必须按微信 envVersion 解析运行环境，登录不得在未配置时发相对地址', () => {
  const appJs = fs.readFileSync(path.join(__dirname, '../../app.js'), 'utf8')
  assert.match(appJs, /runtimeConfig:\s*runtimeConfig/)
  assert.match(appJs, /siteBaseUrl:\s*runtimeConfig\.apiBaseUrl/)
  assert.match(appJs, /if \(!that\.globalData\.siteBaseUrl\)\s*\{\s*reject\(new Error\('runtime api environment is not configured'\)\)/)
})
