#!/usr/bin/env python3
"""Rebuild the prototype's per-route map data (vmap json + mini-program manifest) for an official route.
usage: gen.py <topicId> <live-topic.json> <outdir>
- stops: the route's real stops (production GCJ-02 coords -> WGS-84, which OSM uses)
- route: real walking route between consecutive stops (FOSSGIS OSRM foot profile)
- map data: OSM roads / buildings / water / waterways / green inside the layout box (Overpass)
- encoding: the prototype's vmap v1 format (1e-5 degree ints, delta-coded, origin o)
- layout: the prototype's vmCustomLayout (z17 Web-Mercator px, 520 px margin)"""
import json, math, sys, time, urllib.request, urllib.parse

Z = 17
MARGIN = 520
Q = 100000.0


def gcj_to_wgs(lng, lat):
    a, ee = 6378245.0, 0.00669342162296594323

    def tl(x, y):
        r = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * math.sqrt(abs(x))
        r += (20.0 * math.sin(6.0 * x * math.pi) + 20.0 * math.sin(2.0 * x * math.pi)) * 2.0 / 3.0
        r += (20.0 * math.sin(y * math.pi) + 40.0 * math.sin(y / 3.0 * math.pi)) * 2.0 / 3.0
        r += (160.0 * math.sin(y / 12.0 * math.pi) + 320 * math.sin(y * math.pi / 30.0)) * 2.0 / 3.0
        return r

    def tg(x, y):
        r = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * math.sqrt(abs(x))
        r += (20.0 * math.sin(6.0 * x * math.pi) + 20.0 * math.sin(2.0 * x * math.pi)) * 2.0 / 3.0
        r += (20.0 * math.sin(x * math.pi) + 40.0 * math.sin(x / 3.0 * math.pi)) * 2.0 / 3.0
        r += (150.0 * math.sin(x / 12.0 * math.pi) + 300.0 * math.sin(x / 30.0 * math.pi)) * 2.0 / 3.0
        return r

    dlat, dlng = tl(lng - 105.0, lat - 35.0), tg(lng - 105.0, lat - 35.0)
    radlat = lat / 180.0 * math.pi
    magic = 1 - ee * math.sin(radlat) ** 2
    sq = math.sqrt(magic)
    dlat = (dlat * 180.0) / ((a * (1 - ee)) / (magic * sq) * math.pi)
    dlng = (dlng * 180.0) / (a / sq * math.cos(radlat) * math.pi)
    return lng - dlng, lat - dlat


def px(lng, lat):
    n = 256 * 2 ** Z
    s = math.sin(lat * math.pi / 180)
    return (lng + 180) / 360 * n, (0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)) * n


def ll(x, y):
    n = 256 * 2 ** Z
    X, Y = x / n, y / n
    return X * 360 - 180, math.atan(math.sinh(math.pi * (1 - 2 * Y))) * 180 / math.pi


def get(url, data=None, tries=4):
    import subprocess
    for k in range(tries):
        cmd = ['curl', '-s', '--http1.1', '-m', '180', '-A', 'map-bake/1.0', url]
        if data is not None:
            cmd[1:1] = ['--data-binary', '@-']
        r = subprocess.run(cmd, input=data, capture_output=True)
        try:
            return json.loads(r.stdout.decode())
        except Exception:
            if k == tries - 1:
                raise RuntimeError('fetch failed %s %s' % (url[:60], r.stderr[:80]))
            time.sleep(5 * (k + 1))


def walk(stops):
    out = []
    for i in range(len(stops) - 1):
        a, b = stops[i], stops[i + 1]
        url = 'https://routing.openstreetmap.de/routed-foot/route/v1/foot/%f,%f;%f,%f?overview=full&geometries=geojson' % (a[0], a[1], b[0], b[1])
        seg = None
        for k in range(4):
            try:
                r = get(url, tries=1)
                seg = r['routes'][0]['geometry']['coordinates']
                break
            except Exception as e:
                sys.stderr.write('route retry %d %s\n' % (k, str(e)[:60])); time.sleep(3 + 3 * k)
        if not seg:
            seg = [a, b]
        out.extend(seg if not out else seg[1:])
        time.sleep(1.5)
    return out


def enc(coords, o):
    a, x0, y0 = [], 0, 0
    for lng, lat in coords:
        x, y = int(round(lng * Q)) - o[0], int(round(lat * Q)) - o[1]
        a += [x - x0, y - y0]
        x0, y0 = x, y
    return a


ROAD = {'motorway': 0, 'trunk': 0, 'primary': 0, 'motorway_link': 0, 'trunk_link': 0, 'primary_link': 0,
        'secondary': 1, 'tertiary': 1, 'secondary_link': 1, 'tertiary_link': 1,
        'residential': 2, 'unclassified': 2, 'living_street': 2, 'road': 2,
        'service': 3, 'pedestrian': 3,
        'footway': 4, 'path': 4, 'steps': 4, 'cycleway': 4, 'track': 4}
WL = {'river': 0, 'canal': 1, 'stream': 2, 'drain': 3, 'ditch': 3}


def main():
    tid, livef, out = sys.argv[1], sys.argv[2], sys.argv[3]
    x = json.load(open(livef))['data']
    st = []
    for c in sorted(x['chaptersList'], key=lambda c: c.get('sortId') or 0):
        for n in sorted(c.get('nodes') or [], key=lambda n: n.get('sortId') or 0):
            if n.get('longitude') and n.get('latitude'):
                st.append(gcj_to_wgs(float(n['longitude']), float(n['latitude'])))
    route = walk(st)
    P = [px(*p) for p in route]
    xs, ys = [p[0] for p in P], [p[1] for p in P]
    x0, y0 = min(xs) - MARGIN, min(ys) - MARGIN
    W, H = max(xs) - x0 + MARGIN, max(ys) - y0 + MARGIN
    w_, n_ = ll(x0, y0); e_, s_ = ll(x0 + W, y0 + H)
    bbox = [round(w_, 6), round(s_, 6), round(e_, 6), round(n_, 6)]
    o = [int(round(bbox[0] * Q)), int(round(bbox[1] * Q))]
    qry = '[out:json][timeout:120];(way["highway"](%f,%f,%f,%f);way["building"](%f,%f,%f,%f);way["natural"="water"](%f,%f,%f,%f);way["waterway"](%f,%f,%f,%f);way["leisure"~"park|garden"](%f,%f,%f,%f);way["landuse"~"grass|forest|park|recreation_ground"](%f,%f,%f,%f);way["natural"="wood"](%f,%f,%f,%f););out geom;' % tuple([bbox[1], bbox[0], bbox[3], bbox[2]] * 7)
    osm = get('https://overpass-api.de/api/interpreter', urllib.parse.urlencode({'data': qry}).encode())
    names, roads, b, water, wl, green = [], [], [], [], [], []
    for el in osm.get('elements', []):
        g = el.get('geometry')
        if not g or len(g) < 2:
            continue
        co = [(p['lon'], p['lat']) for p in g]
        t = el.get('tags', {})
        if 'highway' in t and t['highway'] in ROAD:
            nm = t.get('name')
            ni = -1
            if nm and ROAD[t['highway']] < 4:
                if nm not in names:
                    names.append(nm)
                ni = names.index(nm)
            roads.append([ROAD[t['highway']], ni, enc(co, o)])
        elif 'building' in t:
            h = t.get('height') or ''
            try:
                hv = int(float(str(h).replace('m', '').strip()))
            except Exception:
                lv = t.get('building:levels')
                try:
                    hv = int(float(lv) * 3.2)
                except Exception:
                    hv = 0
            if co[0] == co[-1]:
                co = co[:-1]
            b.append([hv, enc(co, o)])
        elif t.get('natural') == 'water':
            water.append(enc(co[:-1] if co[0] == co[-1] else co, o))
        elif 'waterway' in t and t['waterway'] in WL:
            wl.append([WL[t['waterway']], enc(co, o)])
        elif t.get('leisure') in ('park', 'garden') or t.get('landuse') in ('grass', 'forest', 'park', 'recreation_ground') or t.get('natural') == 'wood':
            green.append(enc(co[:-1] if co[0] == co[-1] else co, o))
    vm = {'v': 1, 'attr': '© OpenStreetMap 贡献者', 'q': Q, 'o': o, 'bbox': bbox, 'px': {'z': Z, 'x0': round(x0, 2), 'y0': round(y0, 2)},
          'route': [[round(a, 6), round(c, 6)] for a, c in route], 'stops': [[round(a, 6), round(c, 6)] for a, c in st],
          'names': names, 'roads': roads, 'b': b, 'water': water, 'wl': wl, 'green': green}
    raw = [(p[0] - x0, p[1] - y0) for p in P]
    cum = [0.0]
    for i in range(1, len(raw)):
        cum.append(cum[-1] + math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]))
    stops_px = []
    for s in st:
        sx, sy = px(*s)
        sx, sy = sx - x0, sy - y0
        k = min(range(len(raw)), key=lambda i: (raw[i][0] - sx) ** 2 + (raw[i][1] - sy) ** 2)
        stops_px.append([round(raw[k][0], 1), round(raw[k][1], 1), k])
    mpp = 156543.03 * math.cos(st[0][1] * math.pi / 180) / 2 ** Z
    man = {'W': round(W), 'H': round(H), 'pr': 2, 'z': Z, 'x0': round(x0, 2), 'y0': round(y0, 2), 'km': round(cum[-1] * mpp / 1000, 2), 'bounds': bbox,
           'path': [[round(a, 1), round(c, 1)] for a, c in raw], 'stops': stops_px,
           'img': {'dark': '%s-dark.jpg' % tid, 'light': '%s-light.jpg' % tid}}
    json.dump(vm, open('%s/%s.vmap.json' % (out, tid), 'w'), ensure_ascii=False, separators=(',', ':'))
    json.dump(man, open('%s/%s.json' % (out, tid), 'w'), ensure_ascii=False, separators=(',', ':'))
    print(tid, 'stops', len(st), 'route pts', len(route), 'W/H', man['W'], man['H'], 'km', man['km'], 'roads', len(roads), 'bld', len(b), 'water', len(water), 'green', len(green))


if __name__ == '__main__':
    main()
