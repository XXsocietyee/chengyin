# Universal links for www.chengyinhub.com (iOS app)

`apple-app-site-association` in this folder is the file iOS fetches to decide which `https://www.chengyinhub.com/...` links open the Chein app instead of Safari. Nothing here is deployed automatically. Ops copies the file to the server by hand (steps below).

## App ID: verify before deploying

`appIDs` is `9VHY8N755R.com.chengyinhub.chengyinApp`:

- `9VHY8N755R` is `DEVELOPMENT_TEAM` in `Config/Release.xcconfig` of the app repo (XXsocietyee/chein-app, branch parity/g11-integrated).
- `com.chengyinhub.chengyinApp` is `PRODUCT_BUNDLE_IDENTIFIER` in the same file.

The App ID prefix is usually the Team ID, but older App IDs can have a different prefix. Before deploying, the owner checks it under Apple Developer → Certificates, Identifiers & Profiles → Identifiers → `com.chengyinhub.chengyinApp` → "App ID Prefix". If the prefix differs, replace `9VHY8N755R` in the file. The same App ID needs the **Associated Domains** capability turned on, and the provisioning profile must be regenerated.

## Paths

The paths are the ones the app's link router accepts (`Core/NativeEntryRouting.swift`, `Core/NativeNavigationCompletion.swift`, `Core/PublicCatalogHost.swift`, and `docs/universal-links/cb33-associated-domains-plan.md` in the app repo). Any other path stays in Safari. `/prod-api/*` is excluded explicitly, because the mini-program and the app call the backend through that reverse proxy on the same host.

| Path | Opens |
| --- | --- |
| `/door` | invite / referral door (`scene`, `inviter`, `id`) |
| `/badge` | badge page |
| `/team/join`, `/pages/team/join/index` | team invitation (`code`) |
| `/pages/index/index` | home (scene / referral query) |
| `/merchant/team?invite=…` | merchant operator invitation |
| `/merchant/public-home/<id>`, `/merchant/public-home/member/<id>` | merchant public home |
| `/pages/activity/detail/index`, `/pages/club/detail/index`, `/pages/topic/index/index`, `/pages/templatedetail/templatedetail`, `/pages/square/detail/index`, `/subpackageRoam/poi-detail/index`, `/subpackageRoam/session/index` | content pages, same paths and query as the mini-program share links |
| `/catalog`, `/catalog/list`, `/catalog/filters`, `/catalog/info` | public theme catalog |

The file has both `components` (iOS 13+) and the older `paths` list. They describe the same set.

If someone opens one of these links without the app installed, Safari loads `https://www.chengyinhub.com/<path>`. The website has no page there today. A simple fallback page or a redirect to the App Store / mini-program code on those paths is a separate website task.

## Deploy (ops, by hand)

The `www.chengyinhub.com` site lives on the production web server (Baota). `ci/deploy-ui.sh` deploys only `houtai.chengyinhub.com`. It never touches `www`, and it keeps `.well-known` anyway, so this file is not overwritten by deploys.

1. Copy the file, with no extension, to the site root:

   ```
   /www/wwwroot/www.chengyinhub.com/.well-known/apple-app-site-association
   ```

   Do not delete or replace anything else in `.well-known/`. The ACME certificate renewal uses `.well-known/acme-challenge/`.
2. Make nginx serve it as JSON, with no redirect. Add this to the `www.chengyinhub.com` server block (Baota → site → config file), above any rewrite rules:

   ```nginx
   location = /.well-known/apple-app-site-association {
       default_type application/json;
       add_header Cache-Control "max-age=3600";
       try_files $uri =404;
   }
   ```

   Then reload nginx (`nginx -t && nginx -s reload`).
3. Check from outside the server:

   ```
   curl -sI https://www.chengyinhub.com/.well-known/apple-app-site-association
   ```

   The answer must be `HTTP/2 200` with `content-type: application/json`, and no `301`/`302`. Apple's CDN fetches the file, so it must be reachable from the public internet over HTTPS with a valid certificate.
4. Apple caches the file through its CDN. To see what Apple has, request `https://app-site-association.cdn-apple.com/a/v1/www.chengyinhub.com`. It can take up to a day after a change.
5. App side (separate change in chein-app): set `QUESTIFY_ASSOCIATED_DOMAINS = YES` for Release, which turns on `Config/QuestifyAssociatedDomains.entitlements` (`applinks:www.chengyinhub.com`). Point the native link gate at `https://www.chengyinhub.com` as described in `docs/universal-links/cb33-associated-domains-plan.md`.

Rollback: delete the file from `.well-known/`. iOS then stops opening the app for these links once the cache expires.
