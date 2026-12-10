# Map bake (official routes)

Rebuilds the prototype-style route map for an official route: real OpenStreetMap streets, buildings, water and parks, the real walking route between the production stops, rendered with the prototype `vmStyle` (dark / light).

1. `python3 gen.py <topicId> <info-to-user.json> <outdir>` converts the stops from GCJ-02 to WGS-84, fetches a foot route (routing.openstreetmap.de) and the OSM features (Overpass). It writes `<id>.vmap.json` and the mini-program manifest `<id>.json` (z17, 520 px margin, the same as `vmCustomLayout`).
2. Serve `bake.html` next to the prototype's `assets/vmap/maplibre-gl.js` and copy `<id>.vmap.json` to `mgout/`. Then `python3 bake.py <id> <manifest> <outdir>` writes `<id>-dark.jpg` and `<id>-light.jpg`. A route whose 2× image would exceed 4096 px is baked at 1× (`pr: 1`).
3. Upload `<id>.json`, `<id>-dark.jpg` and `<id>-light.jpg` to `oss://chengyin-oss/upload/xfer-20261207/maps/`. The mini-program reads them from `OSS_MAPS` in `pages/play/utils/play-fly.js`. Without a `flat` image, the radar and the navigation sheet use the dark or light image.

Map data © OpenStreetMap contributors (ODbL).
