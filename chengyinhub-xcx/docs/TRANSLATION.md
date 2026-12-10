# 小程序中英双语 · TRANSLATION.md

Shared rules for every Chinese/English string in the mini-program. The runtime is `utils/i18n.js` + `utils/i18n.wxs`; the contract is `docs/cloud-1209/mp-i18n-contract.md` (branch `cloud/1209-briefs`).

> The contract asks for the same rules as the iOS app's TRANSLATION.md. That file is in the iOS repo, which this session could not reach. The glossary below copies the official-content glossary in `scripts/i18n/TRANSLATOR_BRIEF.md` (the one #250 used). The lead should diff it against the iOS file and correct this one if they differ.

## Language selection
1. 设置 → 语言 / Language: 跟随微信 / 中文 / English, stored in `cy.lang` (`''` = follow WeChat).
2. Otherwise `wx.getAppBaseInfo().language`: starts with `zh` → zh, anything else → en. If it can't be read → zh.
3. Requests: when the language is en, `utils/transport/request-client.js` adds `Accept-Language: en` and `lang=en` to the URL. The backend ignores Accept-Language from the mini-program (Referer servicewechat.com) and only honours `lang=en`. No `lang` → Chinese, byte-for-byte as before.

## Where dictionaries live
| Page lives in | Chinese | English |
|---|---|---|
| a subpackage | `<package>/…/i18n/<ns>.js` → `{ zh, en }` | same file |
| the main package (tab pages, `components/`) | `i18n/<ns>.js` → `{ zh }` only | `pages/shezhi/i18n/main-en.js` → `{ <ns>: {…} }`. English users fetch it once with `require.async`, so Chinese users don't pay for it in the main package. |

`tests/unit/i18n-dictionary-parity.test.js` fails if any zh key lacks an en key.

## Using it
```js
const i18n = require('../../utils/i18n.js')
i18n.register('shezhi', require('./i18n/shezhi.js'))   // subpackage page; main-package pages register i18n/<ns>.js
Page({
  onLoad() { i18n.attach(this, 'shezhi') },              // this.data.L = flat dictionary, this.data.lang = 'zh'|'en'
  fail() { toast(i18n.t('shezhi', 'loadFail')) }         // dynamic text
})
```
Components use `behaviors: [i18n.behavior('common')]`.
```xml
<wxs module="i" src="/utils/i18n.wxs" />
<text>{{L.title}}</text>
<text>{{i.f(L.hello, 'name', user.name)}}</text>
<text>{{i.p(L, 'stops', n, lang)}}</text>
```
- Keys are flat camelCase (`loadFail`), or dotted inside one namespace (`tab.home`). In WXML, dotted keys are written `L['tab.home']`.
- Plurals: zh has `key`, en has `key.one` / `key.other`, both with a `{count}` placeholder.
- Placeholders are `{name}`. Never build a sentence by gluing fragments; word order differs between the languages.
- A key missing in en falls back to zh, and a key missing everywhere shows the key itself. Neither should ship; the parity test catches the first.
- Server content (topic, chapter, badge, route text) is not in the dictionaries. It arrives in English from the backend (#250) when `lang=en`.
- Merchant / co-op pages (`pages/merchant`, `pages/coop`, merchant-only screens) stay Chinese.

## Formatting (`utils/i18n.js`)
| Helper | zh | en |
|---|---|---|
| `fmtDate(ts)` | `12月10日`; other year: `2025年12月10日` | `Dec 10`; other year: `Dec 10, 2025` |
| `fmtDistance(m)` | `850米`, `1.3公里`, `2公里` | `850 m`, `1.3 km`, `2 km` |
| `fmtCount(n, unit)` | `3人` (unit word from `common` `unit.<key>`) | `1 person`, `3 people` (`unit.<key>.one/other`) |
| `fmtMoney(cents)` | `¥29.9` | `¥29.9`: always ¥ (CNY), same rounding as `utils/money-format.js` |

## Glossary (same as the official-content glossary)
主题 topic · 章节 chapter · 站 stop · 漫游 roam · 自由探索 free exploration · 城市定向 city orienteering · 迷雾 City Fog · 城市大富翁 City Monopoly · 俱乐部 club · 声望 reputation · 背包 backpack · 同伴 companion · 徽章 badge · 打卡 check in · 结局 ending · 提示 hint · 线索 clue · 图鉴 collection (log).

UI terms used in the app shell: 首页 Home · 漫游 Roam · 发布 Create · 俱乐部 Clubs · 我的 Me · 设置 Settings · 收藏 Saved · 主理人 club owner · 商家 merchant · 报名 sign up · 组队 team · 足迹 footprints · 城瘾 Chein.

## Style
- UI strings are short, sentence case, and plain ("Couldn't load. Try again." not "Loading failed, please retry later!").
- Buttons are verbs ("Save", "Log out", "Delete account").
- Use curly apostrophes (’) in English copy.
- Keep numbers, prices, dates and times exact. Place names are pinyin, or the established English name (the Bund).
