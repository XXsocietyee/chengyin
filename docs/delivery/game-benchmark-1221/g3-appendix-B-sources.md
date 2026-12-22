# Research B: real-world, city-exploration and location-game products (design study for a WeChat mini-program city-orienteering story game)

How this was researched: by web search only. WebFetch could not reach geocaching.com, questoapp.com or secretcitytrails.com (blocked from the research environment), so every claim comes from search-result summaries of the cited pages. Claims tagged **[uncertain]** are thin, old, conflicting, or come only from the vendor. Prices are as listed at the time of search and vary by region.

---

## 1. Geocaching (Groundspeak / Geocaching HQ)

- **Core loop:** take a listed coordinate, navigate there, find a physical container, sign the log, and log the find online. Owners hide caches and volunteer reviewers publish them.
- **Spacing rule:** containers and physical stages of different caches must be at least 0.1 mi (528 ft / 161 m) apart. HQ may restrict further where an area becomes saturated ([guidelines](https://www.geocaching.com/play/guidelines?expand=1)). Proximity conflicts are a common reason a cache is not published ([Michigan regional wiki](https://gcwiki.atlassian.net/wiki/spaces/GEO/pages/528073/Michigan)).
- **Review pipeline:** volunteer reviewers check each listing against the global guidelines plus a Regional Geocaching Policies wiki before it goes live ([guidelines](https://geocaching.com/play/guidelines); [NS reviewer advice](https://sites.google.com/nsgeocaching.com/main/home/geocaching-101/reviewer-advice-on-proximity)). An HQ community team oversees "volunteer reviewers, moderators and translators" ([HQ podcast](https://www.geocaching.com/blog/page/502)). No current headcount was found.
- **Safety and legal design:**
  - Banned or sensitive places include railroad right-of-way, schools, government buildings, military installations, hospitals and airports.
  - Containers must not look like bombs.
  - Private property needs stated permission ([guidelines](https://www.geocaching.com/about/guidelines.aspx?expand=1)).
  - Burying is generally forbidden on NPS land ([NPS](https://www.nps.gov/subjects/policy/upload/GPS_recreation_guidance.pdf)).
  - Regional wikis add local rules, such as distance from railway tracks ([BC](https://gcwiki.atlassian.net/wiki/spaces/GEO/pages/530952/British+Columbia)).
- **Monetization:** Premium at $39.99/yr or $6.99/mo for new subscribers since June 2023 ([blog](https://www.geocaching.com/blog/?p=115116)). HQ calls Premium "the most important revenue source". Shop, GeoTours, trackables and commercial Adventure Lab projects are much smaller ([podcast transcript](https://www.geocaching.com/blog/?p=115752)).
- **Retention:** find counts, streaks, souvenirs, and community events, including more than 16,000 CITO trash clean-up events ([search summary](https://www.geocaching.com/play/premium)) **[uncertain figure]**.
- **Scaling:** pure user-generated content (UGC) plus a volunteer review layer plus regional policy. This is how the content reached global scale without paid writers.

### Adventure Lab (Geocaching's no-container product)
- **Format:** a set of up to 5 "Locations" for qualifying Premium members, and 10 or more for paid partners ([Adventure Lab page](https://www.geocaching.com/sites/adventure-lab/en/?utm_id=LinkTree); [features](https://adventure.geocaching.com/features)). Locations can be linear or any order, depending on the Adventure ([examples](https://labs.geocaching.com/goto/DurhamDawdle)).
- **Arrival check:** a geofence must be entered to unlock each question. The answer is a code found or deciphered on site "to prove that the player was there". Questions are multiple choice or free text.
- **Geofence size:** one builder guide gives 20 m minimum to 500 m maximum ([builder slides](https://docs.google.com/presentation/d/1o3llkIjjavD6wcQgmUiQTCyO9QULlktgI1dAfsXCOhQ/htmlpresent)) **[uncertain: community doc, not official]**.
- **Accuracy:** HQ notes that phone GPS is at best about 3–5 m, and worse near tall buildings or cliffs ([coordinates guide](https://adventure.geocaching.com/get-coordinates-1)).
- **Review:** the builder guide says there is no pre-review. Adventures must follow guidelines and can be removed afterwards ([builder slides](https://docs.google.com/presentation/d/1o3llkIjjavD6wcQgmUiQTCyO9QULlktgI1dAfsXCOhQ/htmlpresent)) **[uncertain]**.
- **Creation quota:** you need 2 Lab Locations found and "no current credit or active Adventure". In practice this is a one-active-Adventure throttle that limits spam.
- **Institutional use:** the Smithsonian runs Adventure Lab tours ([si.edu](https://www.si.edu/visit/adventurelab)).

**What to steal**
- Use **geofence plus on-site knowledge answer** as a two-factor arrival check. The geofence gets you near, and a plaque inscription, door number or mural color proves you are there.
- Default radius around 30 m, configurable 20–500 m per point, with a larger radius in urban canyons.
- A **minimum spacing rule between checkpoints** (for example 100–160 m) so one plaza doesn't become ten points.
- A **restricted-place blocklist** (schools, rail, military, hospitals, airports, expressways, water's edge) checked at authoring time.
- A **one-active-draft quota** for UGC authors until they have played N trails.

---

## 2. Questo (outdoor escape games)

- **Core loop:** pick a city and a quest. The app routes you between landmarks, and at each stop you solve a puzzle or story beat. A quest runs about 1.5–3 h and can be paused and resumed ([Eventbrite listing](https://www.eventbrite.com/e/ghosts-of-glasgow-outdoor-escape-game-tickets-892661964967); [App Store](https://apps.apple.com/us/app/questo-outdoor-escape-games/id1216630504)).
- **Location use:** GPS navigation to each stop. The puzzle answer is observation-based, read from the real environment. No published radius was found **[uncertain]**.
- **Team play:** Co-op mode shares one phone. Versus mode splits teams that race each other. There are 2-player passes ([App Store](https://apps.apple.com/app/questo/id1216630504)).
- **Monetization:**
  - Per-quest unlock "from €7.99, no subscription" ([questoapp.com](https://questoapp.com/)).
  - Time passes, such as a 3-day unlimited pass for $12.99 and a yearly pass for $34.99 ([App Store](https://apps.apple.com/au/app/id1216630504)).
  - Resale on Eventbrite and OTAs.
- **Content pipeline:**
  - The vendor claims more than 30,000 creators building on its platform for "passive income" ([questoapp.com](https://questoapp.com/)) **[vendor claim]**.
  - Public paid quests must be tested with real players and pass publication review before the creator signs revenue-share terms. Private quests take a lighter path. There is no guaranteed income ([create-quests](https://questoapp.com/create-quests)).
  - In-house editors help creators ([blog 2022](https://www.questoapp.com/blog/make-money-by-becoming-a-questo-creator)).
  - Escape-room operators are pitched to "take your escape room into the streets" ([blog](https://questoapp.com/blog/earn-more-with-your-escape-room)).
- **Retention:** passes encourage playing several quests per trip. Content is a one-shot purchase per story.

**What to steal**
- A **two-track publication flow**: private or group quests ship fast, public paid quests need a playtest plus editor review.
- Recruit **local escape-room and 剧本杀 studios** as authors, since they already write puzzles.
- Offer co-op and versus modes on the same content.
- **Pause and resume** state saved server-side.

---

## 3. Secret City Trails

- **Core loop:** a self-guided "discovery walk" through a neighborhood. Location-based riddles lead from stop to stop, and the trail ends with an online map of the creator's recommended local spots ([Copenhagen listing](https://lokalee.app/tours/copenhagens-norrebro-fifty-shades-of-red-and-green-city-game)).
- **Team play:** teams of 1–5 ([TUI listing](https://www.tui.co.uk/things-to-do/london/self-guided-discovery-walk-in-london-s-hampstead-neighborhood-249623/)).
- **Pricing:** per team is the norm, for example €15/team for Barceloneta ([Time Out](https://www.timeout.com/barcelona/things-to-do/secret-city-trails-green-healthy-hidden-gems-of-barceloneta)). OTA resellers show per-traveler prices of $31–35 ([Travelocity](https://www.travelocity.com/es/things-to-do/null.a50647021.detalles-actividades)) **[conflicting]**.
- **Distribution:** Musement, TUI, easyJet and tourism boards such as Jersey ([jersey.com](https://www.jersey.com/things-to-do/activities/listings/secret-city-trails/)).
- **Content pipeline:**
  - A marketplace of city games made by locals. Creators are paid according to how often their games are played.
  - Co-founded by two former Nike colleagues who launched about 2016 ([Travel Massive interview](https://www.travelmassive.com/posts/secret-city-trails-is-changing-how-we-discover-cities-128413360)) **[about 5 years old]**.
  - Trails are themed by neighborhood, such as "statues, sailors and soldiers" or "hidden gems". One local writes one neighborhood.
- **Retention:** low per user, because it is a tourist product. Scale comes from breadth across many neighborhoods and many OTA channels.

**What to steal**
- **Per-team pricing** with one payer and up to 5 phones.
- **Neighborhood-sized trails of about 2 h** written by local creators who are paid per play.
- An **end-of-trail "local recommendations" map**, which doubles as a merchant partnership surface.
- Push supply into existing OTAs; on WeChat that means 美团/大众点评/携程 listings.

---

## 4. Actionbound

- **What it is:** an authoring tool for "Bounds", mobile scavenger hunts and rallies made of elements.
- **Element types:** information, quiz, mission (photo, video or audio upload), tournament, survey, **Find spot** (GPS), and **Scan code** (QR) ([features](https://en.actionbound.com/features)).
- **Location use:**
  - Find spot navigates by compass arrow, which works offline and in airplane mode, or by map, which needs network unless cached.
  - Maps are OSM tiles hosted in Germany ([help: find spot](https://en.actionbound.com/help/article/find-spot)).
  - The default radius is about 20–25 m and creators cannot change it. Staff say city GPS can be off by up to 30 m. Smaller radii are arranged individually through sales ([forum](https://forum.actionbound.com/t/radius-of-find-spot/434); [forum](https://forum.actionbound.com/t/make-radius-smaller/6489)).
  - The forum recommends QR codes or descriptive questions where GPS precision matters.
- **Privacy:** no position tracking except during Find spot ([forum](https://forum.actionbound.com/t/radius-of-find-spot/434)).
- **Education and licensing:**
  - EDU licenses are priced by number of players, from 50 players at about €83 to 500 at about €349, with a 5,000-player location-bound flat at €500.
  - Teacher license about €50, university lecturer about €126.
  - Add-ons such as the multilingual and styling modules are priced separately ([license page](https://en.actionbound.com/license/edu/1); [features](https://en.actionbound.com/features)) **[prices conflict between mirror pages]**.
- **Scaling:** B2B2C. Schools, museums and tourism boards author their own Bounds, and Actionbound sells seats and players.

**What to steal**
- Treat the trail as a **list of typed elements**: info, quiz, photo mission, find spot, scan code. That is the same "capability key" model as our existing game engine. Add new trail elements as config, not new code paths.
- A **QR/code fallback element for every GPS element**, which covers indoors, malls and metro stations.
- **Organizer pricing by number of participants** for schools, companies and 文旅 bureaus.
- Allow team photo or video missions as an organizer-reviewed proof.

---

## 5. VoiceMap (GPS-triggered audio walks)

- **Core loop:** buy a tour, download it, start walking. Audio plays automatically as you enter each location's trigger circle.
- **Location use:**
  - The default trigger radius is **21 m**, with a minimum of **15 m**. Smaller radii risk missed playback from "GPS bounce". Enlarge the radius in narrow alleys and among tall buildings.
  - Testers check that each clip finishes before the next trigger, given walking time.
  - Editors move markers, for example 10 m forward, to fix early or late triggers ([choosing locations](https://docs.voicemap.me/tour-publishers/choosing-locations/); [testing](https://docs.voicemap.me/tour-publishers/testing/)).
  - "Manual locations" play on tap, and indoor tours don't use GPS ([manual locations](https://docs.voicemap.me/tour-publishers/manual-locations/)).
- **Offline:** the app works offline. The web player does not work offline and has no GPS autoplay ([listener access](https://docs.voicemap.me/tour-publishers/how-listeners-access-to-your-tour/)).
- **Audio vs screen:** audio-first and eyes-up. The screen is mainly a map.
- **Content pipeline:**
  - Open publisher platform with a Mapmaker editor plus an assigned editor who coaches the script and route ([role of your editor](https://docs.voicemap.me/tour-publishers/the-role-of-your-editor/)).
  - Tours must stay published for 36 months ([publishing agreement](https://docs.voicemap.me/tour-publishers/publishing-agreement/)).
  - Publishers keep their IP.
- **Revenue for publishers:**
  - Royalties per sale, highest on web sales.
  - Publishers can buy voucher credit and keep 100% of their own voucher sales.
  - Affiliate income ([agreement](https://docs.voicemap.me/tour-publishers/publishing-agreement/); [affiliate](https://docs.voicemap.me/tour-publishers/voicemaps-affiliate-program/)).
  - The exact royalty split was not confirmed **[uncertain]**.
  - VoiceMap says tours earn steadily over years ([blog](https://blog.voicemap.me/2025/11/how-voicemap-tours-deliver-consistent-revenues-over-time/)).

**What to steal**
- Default trigger **radius 20–25 m, floor 15 m**, with a per-point override.
- **Clip length budgeted to the walking time** between points, checked during playtest.
- A mandatory **on-site playtest step** before publish.
- An assigned editor for new authors.
- A **"manual play" fallback** for any point.
- A **pre-download pack** for poor-signal areas. Mini-program package limits mean audio should come from CDN and be cached locally.

---

## 6. Detour (Andrew Mason), acquired by Bose and shut down in 2018

- **Product:** cinematic, highly produced location-aware audio walks. Narrators were storytellers, journalists and filmmakers rather than tour guides. It launched with seven San Francisco tours at about $5 each ([TechCrunch 2014](https://techcrunch.com/2014/07/30/detour); [Fox Business](https://www.foxbusiness.com/features/ousted-groupon-founder-andrew-mason-heads-down-different-road-with-audio-touring-app-detour)).
- **Location:** GPS plus iBeacons ([search summary of Detour coverage](https://www.phonearena.com/news/Detour-takes-you-on-cinematic-sightseeing-walks-through-San-Francisco-and-other-historical-cities_id83999)) **[uncertain attribution]**.
- **Social signature:** synchronized group listening.
  - Playback rates adjust so friends' streams stay aligned.
  - If one person pauses, everyone pauses.
  - Group mode became free, so only one person paid ([Detour Medium](https://medium.com/detour-dot-com/were-live-in-nyc-la-and-chicago-plus-a-big-new-feature-97084ab1a469); [Engineering at Detour](https://medium.com/detour-dot-com/engineering-at-detour-c3e42aceaad5)).
- **Pivot:** Detour Platform for museums, such as SFMOMA ([PR Newswire](https://www.prnewswire.com/news-releases/detour-launches-platform-for-museums-and-other-content-creators-partners-with-sfmoma-300261645.html)).
- **Ending:** in April 2018 Bose bought the software and content for its AR audio platform. The team moved to Descript, and the app shut down after 31 May 2018 ([TechCrunch](https://techcrunch.com/2018/04/24/bose-acquires-andrew-masons-walking-tour-startup-detour); [Mason's post](https://medium.com/detour-dot-com/detour-the-next-chapter-6f1aa2d97a14); [Afar](https://www.afar.com/magazine/our-favorite-walking-tour-app-is-totally-free-through-may-31)).
- **Why it failed:**
  - The app "was never able to gain a sizable following" ([TechCrunch](https://techcrunch.com/2018/04/24/bose-acquires-andrew-masons-walking-tour-startup-detour)).
  - Skift noted the promise and the challenge of geolocated content ([Skift](https://skift.com/2015/11/23/detour-app-shows-the-promise-challenge-of-geo-location-t)).
  - Inference **[my analysis, not sourced]**: hand-produced, film-grade tours have high per-city fixed cost and low repeat use. A tourist buys one tour per city, which does not support a venture-scale business. Scaling to more cities needed a creator platform, which came late, and founder focus moved to Descript.

**What to steal / avoid**
- Steal **group sync**: one shared session, a shared pause, one payer per team.
- Avoid **studio-produced content as the only supply**. Keep premium "flagship" trails for a few cities, but scale with templated UGC and local-author trails.
- Design for repeat play (seasonal events, leaderboards, new chapters) instead of one-shot tourism.

---

## 7. Strava (segments, leaderboards, privacy)

- **Core loop:** record an activity. Segments, which are user-created stretches of road or trail, auto-match, so each effort ranks on a leaderboard (KOM/QOM). Local Legends crowns the person with the **most efforts in a rolling 90 days**. Only "Everyone"-visible activities count, and subscribers see the full histogram ([Local Legends help](https://support.strava.com/hc/en-us/articles/360043099552-Local-Legends); [DCRainmaker](https://dcrainmaker.com/2020/06/strava-legends-feature.html)).
- **Why Local Legends matters:** it rewards consistency rather than raw speed, so non-elite players can win.
- **Cheating and integrity:**
  - Moderation relies on the community. Athletes flag activities for vehicle assistance or erratic or sparse GPS (gaps of 10 s or more), and flagged activities are removed from leaderboards but stay on the profile ([report cheating](https://support.strava.com/hc/en-us/articles/206522304-How-to-Report-Cheating-on-Strava-)).
  - Strava also auto-flags suspicious activities ([road.cc](https://road.cc/content/news/strava-automatically-flag-suspicious-activities-301759)).
- **Safety:** a segment can be flagged **hazardous**, for example a blind corner or construction. Its leaderboard is then hidden, and no KOMs are awarded unless a waiver is accepted ([hazardous segments](https://support.strava.com/hc/en-us/articles/216918217-Flagging-a-Segment-as-Hazardous)).
- **Privacy incident:**
  - In January 2018 the Global Heatmap revealed US forward bases in Afghanistan, patrol routes in Syria, and bases in Niger and Djibouti.
  - Privacy zones, up to about 1 km radius, were opt-in and not on by default ([TechCrunch](https://techcrunch.com/2018/01/29/us-military-reviewing-tech-use-after-strava-privacy-snafu); [The Register](https://www.theregister.com/2018/01/29/strava_heatmap_military_base_locations/); [Wareable](https://www.wareable.com/sport/strava-heat-maps-military-bases-5682)).
  - The US military then reviewed its device policy.

**What to steal**
- Run leaderboards **per trail and per checkpoint pair**, ranked by completion time, plus a **"Local Legend"-style most-completions-in-90-days** board.
- Anti-cheat signals: impossible speed between checkpoints, which points to a vehicle; GPS gaps; mock-location; and identical fixes. Remove flagged runs from boards and keep them visible to the user.
- **Never award speed rankings on hazardous legs.** Allow admins or players to flag a leg as hazardous so that its timing is turned off.
- **Privacy by default:**
  - Don't publish raw tracks or heatmaps.
  - Strip start and end points near home.
  - Store only checkpoint-hit events, not continuous tracks.
  - This also fits WeChat's privacy-interface review.

---

## 8. Munzee

- **Core loop:** players deploy QR codes, physical stickers or tags, or virtual pins. Other players capture them by scanning or virtual check-in, and both deployer and capturer earn points ([Wikipedia](https://en.wikipedia.org/wiki/Munzee)).
- **Location check:**
  - **Code scan plus GPS**: the device must be within 300 ft (about 91 m) of a physical Munzee for the capture to count.
  - Virtual types use their own capture radii, such as 300 ft or 1,000 ft.
  - Standard Munzees can't be deployed within 50 ft of another ([Wikipedia](https://en.wikipedia.org/wiki/Munzee); [Munzee help](https://munzee.zendesk.com/hc/en-us/articles/211252526-How-to-Edit-and-Move-a-Munzee)) **[community sources; values vary by type]**.
- **Monetization:**
  - Premium at $2.99/mo or $29.99/yr ([App Store](https://apps.apple.com/us/app/-/id1367282248)).
  - A store for physical and virtual items.
  - Premium-gated levels in clan competitions. Clan Wars was retired in favor of co-op "Gauntlet Games" ([Munzee blog](https://munzeeblog.com/category/announcements/updates-announcements/)).
- **Retention:** collection, many special types, monthly clan goals, and owner points when others capture your deploys.

**What to steal**
- **QR plus GPS as two-factor capture.** On WeChat, use a mini-program code (小程序码) at the venue that deep-links with a checkpoint token, then verify the GPS radius on the server.
- **Reward the creator** whenever someone completes their trail or checkpoint.
- **Co-op monthly team goals** rather than purely competitive clan wars, since Munzee itself moved that way.

---

## 9. Chinese market

### 9a. Citywalk trend (小红书 / OTAs)
- In 2023, Xiaohongshu citywalk searches were reported up more than 30× year on year ([Bilibili research piece](https://www.bilibili.com/read/cv25914446)) **[secondary]**.
- By June 2023 there were about 360k notes and 400M views ([digitaling](https://www.digitaling.com/articles/945251.html)).
- Ctrip, Qunar and Mafengwo citywalk searches or orders rose 1–5× from June 2023 ([CBNData](https://www.cbndata.com/information/279603)).
- Citywalk was a headline trend in Xiaohongshu's 2023 travel report ([Xinhua](https://www.xinhuanet.com/tech/20240112/62dc5159f3524891a241c7cc418d3354/c.html)).
- Commentators frame it as a shift from "特种兵" checklist tourism to slow, experience-led walking ([CBNData](https://www.cbndata.com/information/279603)). A skeptic's view is that it is just "压马路" renamed ([Jiemian](https://www.jiemian.com/article/9804677.html)).
- No specific 美团/大众点评 citywalk-route data was found **[gap]**. Xinbang has a report on citywalk local-merchant value ([PDF](https://matrixcdn.newrank.cn/matrix/pdf/新榜矩阵通：CityWalk本地生活商业价值洞察报告.pdf)).
- **Implication:** routes spread as Xiaohongshu notes. A trail's share card and its end-of-route "打卡" photo spots matter as much as the gameplay.

### 9b. 实景解谜 / city story games
- **Shanghai Bund (Huangpu district):**
  - A WeChat mini-program puzzle walk runs from the Bund One Art Museum to 外滩源, with AR puzzles on historic buildings.
  - The story is adapted from local suspense author 蔡骏's novel.
  - It suits solo players, teams and families, and adds photo spots and hidden-museum info ([Shine](https://www.shine.cn/news/metro/2312109249/)).
  - This is a **government/district-commissioned IP trail**.
- **Shanghai 张园 night game:** about 3–5 h, pausable, crossing shops and restaurants. Sold via the Xiaohongshu account 科道乐 ([China Daily](https://global.chinadaily.com.cn/a/202607/28/WS6a689034a310986e2b467c38.html)).
- **Platform apps:**
  - 十遛 (Shanghai): treasure hunt, story and puzzle, user-created city scripts, check-in points ([App Store](https://apps.apple.com/sg/app/%E5%8D%81%E9%81%9B-%E5%9F%8E%E5%B8%82%E6%8E%A2%E7%B4%A2%E5%AF%BB%E5%AE%9D%E8%97%8F%E5%AE%9D%E4%B8%8E%E5%AE%9E%E6%99%AF%E5%89%A7%E6%83%85%E8%A7%A3%E5%AF%86/id6478588193)).
  - MapGame (Foshan): escape room plus treasure hunt plus RPG on city streets ([App Store](https://apps.apple.com/id/app/mapgame/id6740665605)).
- **Industry context:** location-based entertainment moved onto real streets because indoor venues have high capex and are homogeneous ([Huxiu 2021](https://m.huxiu.com/article/439964.html)).
- Nanjing-specific 实景解谜 products were not found **[gap]**.

### 9c. 城市定向赛 (organized city orienteering events)
- **Nanjing 8th City Orienteering:**
  - ¥99/person including insurance, capped at 3,000 entrants.
  - Non-transferable, non-refundable ([ifeng](https://i.ifeng.com/c/8wn7aPjlf6g)).
  - Hosted by the 玄武区 government ([bendibao](https://m.bendibao.com/show851373.html)).
- **Participation rules:**
  - Health exclusions such as heart disease and hypertension.
  - Minors need a guardian's waiver.
  - Uniform bibs, no swapping team members.
- **Event mini-program:** shows checkpoint addresses, tasks and scores.
- **Check-in methods:**
  - Some events bind a punch card or wristband to the account in a 北斗乐跑 mini-program and swipe to start timing ([ifeng](https://i.ifeng.com/c/8xDLPzwd7Fv)).
  - Others still use passport stamps.
- **Takeaway:** events are **government or sports-bureau-led mass participation**, with mandatory insurance, waivers and health declarations.

### 9d. 景区电子导览 / audio guide
- **驴迹导游:**
  - Sells audio guides through OTAs for about a **50% revenue share**. Another analysis says the OTA keeps 47–48% and calls 驴迹's bargaining power weak.
  - Sells custom content to scenic-area operators and governments: ¥8.7M in 2019 across 568 scenic areas.
  - Claimed 11,238 scenic areas covered in 2019 ([Jiemian](https://www.jiemian.com/article/4212677.html); [36Kr "店中店" critique](https://www.36kr.com/p/1724987523073)).
  - Lesson: heavy dependence on OTA channels caps margin.
- **三毛游:**
  - Claims patented "微定位" for auto-triggered narration ("走到哪讲到哪").
  - Photo recognition of museum exhibits.
  - AI guide.
  - VIP membership "one card for the world" ([App Store](https://apps.apple.com/app/id1658976259)) **[vendor claims]**.
- **AR 文旅:**
  - AR navigation and "metaverse" mini-programs at 贵阳天河潭 and 黄龙.
  - 大唐不夜城 leans on street performance and themed dining (长安十二时辰) rather than AR puzzles ([Xinhua](https://www.news.cn/travel/20251009/e8c7092b80594a24b3fc8c7ea1619fde/c.html)).
  - Known problems: positioning drift and laggy interaction, and cost for small sites ([Aliyun article](https://developer.aliyun.com/article/1731899)).
  - No 唐宫-specific AR mini-program was found **[gap]**.

### 9e. WeChat platform constraints on location
- `wx.getLocation`, `onLocationChange` and `startLocationUpdateBackground` are privacy interfaces. Each must be applied for with a screen recording of the use case, declared in `requiredPrivateInfos` and the privacy agreement, and background use needs `requiredBackgroundModes: ["location"]` ([WeChat dev community](https://developers.weixin.qq.com/community/develop/doc/00024aad6d02c089314e3512356c00); [CSDN](https://blog.csdn.net/qq_60208156/article/details/134143429)).
- Developers report that Android kills backgrounded mini-programs after a while, and that they are destroyed after about 30 minutes ([community Q&A](https://developers.weixin.qq.com/community/personal/oCJUsw5-Ui1iJ0t25DiICj5m6V9Q/question)) **[anecdotal]**.
- **Design consequence:** don't rely on continuous background tracking. Use **foreground, on-demand check-in**: the user taps "I've arrived", `getLocation` runs (high accuracy), and the server verifies.

---

## 10. Cross-product synthesis: what to steal for a WeChat mini-program city-orienteering story game

| Concern | Evidence | Recommendation |
|---|---|---|
| Arrival verification | Adventure Lab geofence plus on-site code; Munzee QR plus 300 ft; Actionbound find-spot about 25 m and QR fallback; VoiceMap 21 m default, 15 m floor | **Layered check.** (1) Foreground `wx.getLocation` (type gcj02, isHighAccuracy) is verified on the server, never trusted from the client, with a default radius of about 30 m, configurable 15–500 m, and the reported `accuracy` added as slack up to a cap. (2) A per-point **knowledge answer** (an inscription or number seen on site) or a **venue 小程序码 token**. (3) A manual fallback for indoor or metro points (QR only). |
| Accuracy | Phone GPS about 3–5 m at best; city canyons up to 30 m | Allow authors to enlarge the radius per point. Reject fixes whose reported accuracy is more than 100 m. |
| Anti-cheat | Strava speed and GPS-gap flags plus community reports | Server checks impossible speed between consecutive checkpoints. Flagged runs come off leaderboards but stay on the user's history. Add a report button. |
| Safety | Geocaching restricted places; Strava hazardous segments; 定向赛 waivers and insurance | Authoring blocklist (schools, rail, military, hospitals, highways, water's edge, private property). No timed racing on legs flagged hazardous. Night-trail warnings. Mass events need waiver, guardian consent and insurance through the organizer. |
| Privacy | Strava heatmap incident; WeChat privacy interfaces | Store **checkpoint events only**, with no continuous track and no public heatmap. Use foreground location only. |
| Session length | Questo 1.5–3 h; 张园 3–5 h; Secret City Trails about 2 h | Offer 45–90 min "lite" chapters and 2–3 h full trails. Support server-side pause and resume. |
| Audio vs screen | VoiceMap and Detour audio-first; 三毛游 auto narration | Optional narration audio per point, sized to the walking time, cached in advance. Puzzles on screen. Use an eyes-up prompt when crossing roads. |
| Social | Detour group sync; Questo co-op/versus; Secret City Trails per team, 1–5 players | **One team session, one payer, up to 5 members joining via share card.** Shared progress, shared hints, versus mode on the same trail. |
| Content scaling | Geocaching volunteers plus regional policy; Questo playtest plus editor; Secret City Trails local writers paid per play; Actionbound typed elements; VoiceMap editor plus 36-month commitment | **Typed-element templates** reuse the existing game capability keys: info, quiz, photo mission, find point, scan code. Local authors (剧本杀/密室 studios, Xiaohongshu citywalk creators) are paid per completion. Use a two-track publish: private or group fast, public paid after on-site playtest plus reviewer pass. Run proximity and blocklist checks automatically at authoring time. |
| Monetization | Questo per-quest and passes; Secret City Trails per team; Geocaching subscription; 驴迹 OTA 50% share; Actionbound per-participant B2B; 定向赛 ¥99 with insurance | Mix of per-team trail unlock, a time-limited city pass for trips, B2B packages for 文旅 bureaus, companies and schools (priced per participant), and merchant sponsorship of end-of-trail recommendation maps. Avoid heavy OTA dependence (the 驴迹 lesson). |
| Retention | Strava Local Legends; Munzee owner points and co-op goals; Geocaching souvenirs; Detour's failure from one-shot use | Seasonal chapters, city "passport" souvenirs, a most-completions-in-90-days board, author royalties, co-op monthly goals. Don't depend on one-off cinematic tours. |
