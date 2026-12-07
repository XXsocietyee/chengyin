#!/usr/bin/env python3
"""Build the two "living world" prototypes: web/mp.html (WeChat mini-program) and web/app.html (iOS app).
Same five themes, same world-as-game design; the platform layer differs.

usage: python3 -I tools/build_world.py <snapshot.json>
"""
import os, importlib.util
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / 'web' / 'src' / 'world'
spec = importlib.util.spec_from_file_location('build_games', ROOT / 'tools' / 'build_games.py')
bg = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bg)

PLATFORMS = {
    'mp': ('城印小程序', '<b>微信小程序</b>同一套世界与玩法。导航交给地图 App，到达提醒用订阅消息，分享卡发朋友圈。'),
    'app': ('城印 App', '<b>iOS App</b>同一套世界，更深一层：锁屏实时活动、手表转弯轻敲、3D 地图、同主题实时玩家、AR 箭头。'),
}
JS = ['data.js', 'palettes.js', 'core.js', 'flatmap.js', 'glass.js', 'world.js', 'weather.js', 'city.js', 'paper.js', 'prism.js', 'character.js', 'pet3d.js', 'map.js', 'map3d.js', 'vmap.js', 'gates.js', 'stop.js', 'games.js', 'platform.js', 'panel.js', 'fx.js', 'xmas.js', 'intro.js', 'finale.js', 'spring.js', 'ink.js', 'dither.js', 'walk.js', 'music.js', 'stats.js', 'items3d.js', 'home.js', 'hints.js', 'stamps.js', 'dice3d.js', 'moregames.js', 'gameskin.js', 'popskin.js', 'stopgames.js', 'island.js', 'xmasgame.js']


def webp(path):
    out = path.with_suffix('.webp')
    if not out.exists() or out.stat().st_mtime < path.stat().st_mtime:
        from PIL import Image
        Image.open(path).save(out, 'WEBP', quality=72, method=6)
    return out.read_bytes()


def main():
    games = bg.build(sys.argv[1])
    data = json.dumps(games, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    css = (ROOT / 'web' / 'src' / 'vendor' / 'sweetalert2.min.css').read_text() + '\n' + (SRC / 'world.css').read_text() + '\n' + (SRC / 'palettes.css').read_text() + '\n' + (SRC / 'v4.css').read_text() + '\n' + (SRC / 'games.css').read_text() + '\n' + (SRC / 'paperlook.css').read_text() + '\n' + (SRC / 'dice3d.css').read_text() + '\n' + (SRC / 'moregames.css').read_text() + '\n' + (SRC / 'city.css').read_text() + '\n' + (SRC / 'gameskin.css').read_text() + '\n' + (SRC / 'popskin.css').read_text() + '\n' + (SRC / 'island.css').read_text() + '\n' + (SRC / 'vmap.css').read_text() + '\n' + (SRC / 'home.css').read_text() + '\n' + (SRC / 'xmasgame.css').read_text() + '\n' + (SRC / 'stopgames.css').read_text()
    xd = ROOT / 'web' / 'src' / 'data' / 'xmas'
    xm = {'trees': None, 'story': None, 'index': None, 'paths': None}
    for k, f in (('trees', pathlib.Path(os.environ['XMAS_TREES']) if os.environ.get('XMAS_TREES') else xd / 'trees.json'), ('story', xd / 'story.json'), ('index', ROOT / 'web' / 'assets' / 'vmap' / 'xmas-index.json'), ('paths', xd / 'paths.json')):
        if f.exists(): xm[k] = json.loads(f.read_text())
    if xm['trees']:   # owner 12-07: hidden cities stay in trees.json for later but nothing of them reaches the page
        xm['trees']['cities'] = [c for c in xm['trees']['cities'] if not c.get('hidden')]
        keep = {r['id'] for c in xm['trees']['cities'] for r in c['routes']}
        if xm['paths']: xm['paths'] = {k: v for k, v in xm['paths'].items() if k in keep}
        if xm['index']: xm['index'] = {k: v for k, v in xm['index'].items() if k in {c['id'] for c in xm['trees']['cities']}}
    xmas = json.dumps(xm, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    js = (ROOT / 'web' / 'src' / 'vendor' / 'confetti.browser.min.js').read_text() + '\n' + '\n'.join((SRC / f).read_text() for f in JS).replace('/*__GAMES__*/null', data).replace('/*__XMAS__*/null', xmas)
    mj = ROOT / 'web' / 'src' / 'data' / 'routes.json'
    if mj.exists():
        import base64
        maps = json.loads(mj.read_text())
        for m in maps.values():
            for k, rel in m['img'].items():
                webp(ROOT / 'web' / rel); m['img'][k] = rel.replace('.jpg', '.webp')
        js = js.replace('/*__MAPS__*/{}', json.dumps(maps, ensure_ascii=False, separators=(',', ':')))
    shell = (SRC / 'shell.html').read_text()
    for key, (title, caption) in PLATFORMS.items():
        out = (shell.replace('/*__TITLE__*/', title).replace('/*__CSS__*/', css)
               .replace('/*__CAPTION__*/', caption).replace('/*__PLATFORM__*/', key).replace('/*__JS__*/', js))
        (ROOT / 'web' / (key + '.html')).write_text(out)
        print('wrote', ROOT / 'web' / (key + '.html'), len(out), 'bytes')


if __name__ == '__main__':
    main()
