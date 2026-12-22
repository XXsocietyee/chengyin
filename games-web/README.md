# games-web · 成品 HTML 游戏托管

[English below](#english)

## 这是什么

业主做好的三款 HTML 游戏(城市大富翁、城市迷雾、城市定向)原样放到一个 https 地址上,小程序用 `<web-view>` 打开。

- 游戏本身一个字节都不改,也不在小程序里重做。来源是 chein-app 仓库 `origin/proto/integrated-1218` 分支的 `proto/games/`。
- 游戏文件约 26 MB,不进本仓库;`build.js` 每次从 chein-app 拷出来,逐个核对 `manifest.sha256`,有一个字节不同就拒绝构建。
- `play.html` 是一层很薄的外壳:按 `?g=monopoly|mist|world` 从固定名单里选一款,放进同源 iframe。游戏只有在被框住时(`window !== top`)才切到手机版式,所以必须有这一层。
- 小程序页面是 `subpackageGames/web/index?g=<游戏>`,地址 = `utils/config.js` 里的 `gamesWebBase` + `/play.html?g=<游戏>`。地址里不带登录信息、会员号、手机号或定位。
- `gamesWebBase` 出厂是空的,也就是**关着**。空或不是 https 时页面只显示空态和返回。
- 没有在任何现有页面加入口。放在哪里让玩家找到,由业主决定。

## 构建

```bash
git -C <chein-app 目录> fetch origin proto/integrated-1218
node games-web/build.js --chein-app <chein-app 目录>
```

结果在 `games-web/dist/`(不进仓库):`play.html` 和 `games/` 目录。要上传的就是整个 `dist/` 的内容。

游戏有意更新后:先运行 `node games-web/build.js --chein-app <目录> --print-manifest`,人工看过差异,再用它的输出覆盖 `manifest.sha256` 并提交。

## 已知问题:城市定向依赖 cdnjs

`world/index.html` 的 `<head>` 里直接从 `https://cdnjs.cloudflare.com` 加载 three.js,而且会卡住页面直到加载完。国内可能很慢或失败。

默认构建不处理它,保持逐字节相同。如果业主决定改,可以加一个开关:

```bash
npm pack three@0.128.0 && tar xzf three-0.128.0.tgz package/build/three.min.js
node games-web/build.js --chein-app <目录> --local-three package/build/three.min.js
```

它会核对这个文件的 sha256(`9274bbce…1ce2`),只把那一个地址换成同目录的 `vendor/three.min.js`,并且必须恰好替换一处,否则失败。开了它,托管的 `world/index.html` 就和原件不再完全相同。

## 先在开发者工具里试(不需要任何账号操作)

1. 构建出 `dist/`。
2. 在本机用 https 托管 `dist/`,比如:
   ```bash
   openssl req -x509 -newkey rsa:2048 -nodes -keyout /tmp/k.pem -out /tmp/c.pem -days 7 -subj /CN=localhost
   npx http-server@14.1.1 games-web/dist -S -C /tmp/c.pem -K /tmp/k.pem -p 8443
   ```
3. 微信开发者工具 → 详情 → 本地设置,勾选「不校验合法域名、web-view(业务域名)、TLS 版本以及 HTTPS 证书」。
4. 临时把 `gamesWebBase` 改成 `'https://localhost:8443'`(**不要提交**)。
5. 添加编译模式:启动页面 `subpackageGames/web/index`,启动参数 `g=monopoly`(或 `mist`、`world`)。
6. 试完把 `gamesWebBase` 改回 `''`。

开发者工具不等于真机。个人主体的小程序不能用 web-view,开发者工具也可能拒绝。

## 上线:两条路选一条

### A. 微信云开发静态网站托管

1. 开发者工具里点「云开发」,用本小程序开通一个按量付费环境。
2. 云开发控制台 → 静态网站托管 → 开通。
3. 把 `dist/` 里的全部内容上传到根目录(或某个子目录)。
4. 用托管给出的默认 https 域名,打开 `<域名>/play.html?g=monopoly` 确认能玩。
5. 把 `gamesWebBase` 设成 `<域名>`(上传到子目录就带上子目录),提交、上传小程序、送审。

云开发静态托管的域名不用配置业务域名。流量和存储按量计费,26 MB 的游戏每次完整加载都会产生流量。

### B. 公司自己的 https 域名

1. 小程序后台 → 开发管理 → 开发设置 → 业务域名 → 添加,下载校验文件。
2. 把校验文件放到域名**根目录**。
3. 用浏览器打开 `https://<域名>/<校验文件名>`,**必须看到文件里的那串文字**。
   注意:`www.chengyinhub.com` 对不存在的路径也返回网页首页和 200 状态码,所以「能打开」不代表文件在;要看到的是校验文件的内容,不是首页。
4. 回后台完成添加业务域名。域名需要 https 和 ICP 备案。
5. 把 `dist/` 的内容上传到这个域名下的某个目录,打开 `<地址>/play.html?g=monopoly` 确认能玩。
6. 把 `gamesWebBase` 设成那个目录的地址,提交、上传小程序、送审。

游戏里如果再嵌其他网站的 iframe,那些域名也要加进业务域名。

## 限制(来自微信官方文档)

- 个人主体的小程序不能用 web-view。
- web-view 铺满整页、盖在其他组件上,也不理 `navigationStyle: custom`,所以退出靠原生导航栏的返回。
- 网页发给小程序的消息只在返回、销毁、分享、复制链接时才送到,所以没有实时震动或定位桥。
- 一个页面只能有一个 web-view。

---

## English

### What this is

The owner's three finished HTML games (城市大富翁 Monopoly, 城市迷雾 Mist, 城市定向 World) are hosted unchanged on an https address and opened in the mini-program with `<web-view>`.

- The games are not changed by a single byte and are not rebuilt natively. Source: `proto/games/` on branch `origin/proto/integrated-1218` of chein-app.
- The games (about 26 MB) are not committed here. `build.js` copies them from chein-app and checks every file against `manifest.sha256`; any mismatch stops the build.
- `play.html` is a thin host page: it picks one game from a fixed list by `?g=monopoly|mist|world` and puts it in a same-origin iframe. The games only switch to their phone layout when framed (`window !== top`), so this layer is needed.
- The mini-program page is `subpackageGames/web/index?g=<game>`. Its address is `gamesWebBase` from `utils/config.js` + `/play.html?g=<game>`. No login data, member id, phone or location goes into the address.
- `gamesWebBase` ships empty, which means **off**. Empty or non-https shows the empty state with a way back.
- No entry point was added to any existing page. Where players find it is the owner's decision.

### Build

```bash
git -C <chein-app dir> fetch origin proto/integrated-1218
node games-web/build.js --chein-app <chein-app dir>
```

Output goes to `games-web/dist/` (git-ignored): `play.html` and `games/`. Upload the whole content of `dist/`.

After a deliberate game update: run `node games-web/build.js --chein-app <dir> --print-manifest`, review the difference, then replace `manifest.sha256` with that output and commit it.

### Known issue: World depends on cdnjs

`world/index.html` loads three.js from `https://cdnjs.cloudflare.com` in its `<head>`, and the page waits for it. In mainland China this can be slow or fail.

The default build leaves it alone (byte-identical). If the owner decides to change it, there is an off-by-default option:

```bash
npm pack three@0.128.0 && tar xzf three-0.128.0.tgz package/build/three.min.js
node games-web/build.js --chein-app <dir> --local-three package/build/three.min.js
```

It checks that file's sha256 (`9274bbce…1ce2`), replaces only that one address with `vendor/three.min.js` next to it, and fails unless exactly one match is replaced. With it, the hosted `world/index.html` is no longer identical to the original.

### Try it in WeChat DevTools first (no account steps needed)

1. Build `dist/`.
2. Serve `dist/` over https on your machine (see the `openssl` + `http-server` commands above).
3. WeChat DevTools → Details → Local settings → tick "Do not verify valid domain names, web-view (business domains), TLS versions and HTTPS certificates".
4. Temporarily set `gamesWebBase` to `'https://localhost:8443'` (**do not commit**).
5. Add a compile mode: start page `subpackageGames/web/index`, query `g=monopoly` (or `mist`, `world`).
6. Set `gamesWebBase` back to `''` afterwards.

DevTools is not a real phone. Personal-account mini-programs cannot use web-view, and DevTools may refuse too.

### Going live: pick one route

**A. WeChat CloudBase static hosting**

1. In DevTools click "Cloud Development" and open a pay-as-you-go environment for this mini-program.
2. CloudBase console → Static website hosting → enable.
3. Upload everything inside `dist/` to the root (or a sub-folder).
4. Open `<default https domain>/play.html?g=monopoly` and check that it plays.
5. Set `gamesWebBase` to that domain (plus the sub-folder if used), commit, upload the mini-program, submit for review.

The CloudBase static hosting domain needs no business-domain setup. Traffic and storage are billed by use; each full load of the 26 MB games costs traffic.

**B. The company's own https domain**

1. Mini-program admin → Development → Development settings → Business domain → Add, and download the verification file.
2. Put the verification file at the domain **root**.
3. Open `https://<domain>/<file name>` in a browser. You **must see the text inside the file**.
   Note: `www.chengyinhub.com` answers unknown paths with its web app's index page and status 200, so a missing file still "opens". You need to see the file's text, not the home page.
4. Finish adding the business domain in the admin. The domain needs https and an ICP filing.
5. Upload the content of `dist/` to a folder on that domain and open `<address>/play.html?g=monopoly` to check it plays.
6. Set `gamesWebBase` to that folder's address, commit, upload the mini-program, submit for review.

If a game frames another site in an iframe, that domain must be added as a business domain too.

### Limits (from the official WeChat docs)

- Personal-account mini-programs cannot use web-view.
- web-view fills the page, sits above other components and ignores `navigationStyle: custom`; the native navigation bar's back button is the exit.
- Messages from the page reach the mini-program only on back, destroy, share or copy-link, so there is no live haptics or location bridge.
- Only one web-view per page.
