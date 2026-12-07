#!/usr/bin/env python3
"""Build web/index.html: inline the five city-roam themes from the mini-program snapshot
(docs/handoff/official-20-topics-snapshot.json in XXsocietyee/chengyin) into web/src/play.html.

usage: python3 -I tools/build_games.py <snapshot.json>
"""
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
WEB = ROOT / 'web'

# The five "★ 轻松城市漫游" themes. cms_topic.look_json lives only in the production DB,
# so each theme's look is set here to cover the four look styles (星尘 / 纸本 / 末世 / 夜城).
THEMES = [
    ('9914601', '上海', {'style': 'STARDUST', 'palette': 'default', 'font': 'hand', 'tone': 'WARM'}),
    ('9913301', '天津', {'style': 'PAPER', 'palette': 'yellow', 'font': 'song', 'paper': 'kraft'}),
    ('9913601', '上海', {'style': 'PAPER', 'palette': 'blue', 'font': 'hand', 'paper': 'xuan'}),
    ('9914001', '杭州', {'style': 'SURVIVAL', 'palette': 'blue', 'font': 'kai', 'climate': 'rain',
                       'times': ['noon', 'dusk', 'night']}),
    ('9914301', '上海', {'style': 'CYBER', 'palette': 'default', 'font': 'hei', 'neon': 'yellow_cyan'}),
]
QUIZ_AUDIO = {
    'shanghai-sijige-9913641.mp3': 'assets/audio/quiz-sijige.mp3',
    'shanghai-fanhua-9914347.mp3': 'assets/audio/quiz-fanhua.mp3',
}


def adv_of(node):
    a = node.get('adv')
    if isinstance(a, str):
        a = json.loads(a or '{}')
    return a or {}


def kit_of(adv):
    if (adv.get('qa') or {}).get('enabled'):
        q = adv['qa']
        audio = q.get('audioUrl') or ''
        audio = QUIZ_AUDIO.get(audio.rsplit('/', 1)[-1], '') if audio else ''
        return {'type': 'qa', 'title': q.get('title', ''), 'lead': q.get('lead', ''), 'audio': audio,
                'options': [{'t': o['label'], 'ok': bool(o.get('correct')), 'fb': o.get('fb', '')}
                            for o in q.get('options', [])]}
    if (adv.get('photoCheck') or {}).get('enabled'):
        p = adv['photoCheck']
        return {'type': 'photo', 'title': p.get('title', ''), 'cardTitle': p.get('cardTitle', ''),
                'note': p.get('shotNote', ''), 'req': p.get('requirement', ''), 'style': p.get('cardStyle', '')}
    if (adv.get('branch') or {}).get('enabled'):
        b = adv['branch']
        return {'type': 'branch', 'start': b.get('startStepId'),
                'steps': {s['id']: {'title': s.get('title', ''), 'body': s.get('body', ''), 'end': bool(s.get('terminal')),
                                    'label': s.get('outcomeLabel', ''),
                                    'opts': [{'t': o['label'], 'next': o.get('nextStepId')} for o in s.get('options', [])]}
                          for s in b.get('steps', [])}}
    return None


def blocks_of(chapter):
    out = []
    for b in chapter.get('blocks', []):
        t = b.get('type')
        if t in ('text', 'cap'):
            item = {'k': 'text', 'text': b.get('content', '')}
            if b.get('who'):
                item['who'] = b['who']
            if b.get('optional'):
                item['k'] = 'optional'
            out.append(item)
        elif t == 'image':
            out.append({'k': 'image', 'alt': b.get('altText', '')})
        elif t == 'node':
            item = {'k': 'node', 'id': str(b['nodeId'])}
            if b.get('locationRequired') is False:
                item['free'] = True
            out.append(item)
    return out


def build(snapshot):
    topics = {t['id']: t for t in json.loads(pathlib.Path(snapshot).read_text())}
    games = []
    for tid, city, look in THEMES:
        t = topics[tid]
        nodes = {}
        for n in t['nodes']:
            adv = adv_of(n)
            kit = kit_of(adv)
            if not kit:
                continue
            m = re.match(r'\s*(\d+)\s*·\s*(.*)', n['name'])
            rules = adv.get('outcomeRules') or {}
            nodes[str(n['id'])] = {
                'num': int(m.group(1)) if m else 0, 'name': m.group(2) if m else n['name'],
                'addr': n.get('address', ''), 'desc': n.get('description', ''), 'kit': kit,
                'story': n.get('storyText') or '', 'chapter': str(n.get('chapterId', '')),
                'hints': [{'lv': h.get('level'), 'type': h.get('type'), 'text': h.get('payload', '')}
                          for h in adv.get('hintLadder') or []],
                'pass': (rules.get('pass') or {}).get('reply', ''), 'fail': (rules.get('fail') or {}).get('reply', ''),
                'cool': adv.get('mistakeCooldownSec') or 0,
            }
        chapters = []
        for c in sorted(t['chapters'], key=lambda c: c['sortId']):
            img = WEB / 'assets' / 'chapters' / (c['id'] + '.jpg')
            chapters.append({'id': c['id'], 'name': c['name'], 'desc': c.get('description', ''),
                             'end': c['name'].startswith('结局'),
                             'img': ('assets/chapters/' + c['id'] + '.jpg') if img.exists() else '',
                             'blocks': blocks_of(c)})
        games.append({'id': tid, 'name': t['name'], 'subtitle': t.get('subtitle', ''), 'desc': t.get('description', ''),
                      'city': city, 'addr': t.get('addressName', ''), 'mins': round((t.get('totalTime') or 0) / 60),
                      'km': t.get('totalMileage') or '', 'look': look,
                      'card': 'assets/covers/%s-card.jpg' % tid, 'cover': 'assets/covers/%s.jpg' % tid,
                      'bgm': 'assets/audio/bgm-%s.mp3' % tid, 'chapters': chapters, 'nodes': nodes})
    return games


RPX = re.compile(r'(?<![\w.-])(-?\d+(?:\.\d+)?)rpx\b')


def rpx(css):
    """wxss rpx → calc(N * var(--rpx)); --rpx = phone width / 750, set by the page."""
    return RPX.sub(lambda m: 'calc(%s * var(--rpx))' % m.group(1), css)


def inline(src, marker, value):
    assert src.count(marker) == 1, 'template must contain %s once' % marker
    return src.replace(marker, value)


def main():
    games = build(sys.argv[1])
    data = json.dumps(games, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    illus = (WEB / 'src' / 'illus.json').read_text().replace('</', '<\\/')
    src = (WEB / 'src' / 'play.html').read_text()
    src = inline(src, '/*__ILLUS_CSS__*/', (WEB / 'src' / 'illus.wxss').read_text())
    # convert rpx only inside <style>, never inside data or script
    head, rest = src.split('</style>', 1)
    src = rpx(head) + '</style>' + rest
    src = inline(src, '/*__GAMES__*/null', data)
    src = inline(src, '/*__ILLUS__*/null', illus)
    (WEB / 'index.html').write_text(src)
    print('wrote', WEB / 'index.html', len(data), 'bytes of data;',
          ', '.join('%s %d章 %d站' % (g['name'], len(g['chapters']), len(g['nodes'])) for g in games))


if __name__ == '__main__':
    main()
