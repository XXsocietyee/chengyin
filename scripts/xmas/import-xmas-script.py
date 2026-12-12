#!/usr/bin/env python3
"""Import the owner's read-aloud script (圣诞颂歌_朗读稿 final.docx) into assets/xfer-20261207/xmas/data/story.json.

usage: python3 -I scripts/xmas/import-xmas-script.py <script.docx>

Owner decisions 2026-12-12:
  - the script is the story: every paragraph is imported in order, religious words kept as written;
  - not imported: grey recording codes (〔C1-00〕 …), the 〔注〕 label (the note itself is read), footnote marks [n],
    the 「拍照点」 stage directions, the A-01/L-01 labels and the header/length lines;
  - photo stops = every passage with a Christmas tree: the four 「拍照点」 markers plus the owner's blue tree paragraphs;
  - the small text repairs listed in FIXES (a sentence left twice from the old translation, one unfinished sentence,
    doubled characters, missing punctuation; the nephew stays unnamed as before).
Fields the script does not carry (title, chapter blurbs, the choice buttons, rewards) are kept from the current story.json.
"""
import json
import os
import re
import sys
import zipfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
STORY = os.path.join(ROOT, 'assets', 'xfer-20261207', 'xmas', 'data', 'story.json')

FIXES = [
    # 第一节末：旧译句和改写句并排，留改写句
    ('而且，因为刚才情绪激动了一阵子，或是因为白天工作得疲乏了，或是因为瞥见了阴间世界，听到了那鬼的枯燥乏味的谈话，以及时间已经很晚了，使他非常需要休息，因此就衣服也不脱，一直走到床边，倒在床上，立刻睡着了。', ''),
    # 第二节开头：同上
    ('万斯一惊，半坐半躺地撑起身子，于是万斯惊跳起来，成了一个半躺半靠的姿势，', '万斯一惊，半坐半躺地撑起身子，'),
    ('阴郁的的一声', '阴郁的一声'),
    ('打量着它它那侏儒', '打量着它那侏儒'),
    # 费昔威舞会：半截的句子
    ('而他已成为已然是一个崭新的人，', '而他是一个崭新的人，决心要把前面那位比下去。'),
    ('唧、唧、唧，。小芳！快！一起在圣诞树下拍一张照片！这么一说 大家', '唧、唧、唧！小芳！快！一起在圣诞树下拍一张照片！”这么一说，大家'),
    ('驮着一颗巨大的圣诞树。', '驮着一棵巨大圣诞树的驴子。'),
    ('放上一颗圣诞树', '放上一棵圣诞树'),
    ('“为什么我不能坐下来”说完鬼魂坐了下来', '“为什么我不能坐下来？”说完，鬼魂坐了下来。'),
    ('“你怎么才能相信我”鬼说', '“你怎么才能相信我？”鬼说。'),
    # 人名规则(外甥不叫名字),与线上一致
    ('“那他更应该害臊了，弗雷德！”', '“那他更应该害臊了！”'),
    ('“我相信他是很有钱的，弗雷德，”', '“我相信他是很有钱的，”'),
]
END_FIXES = [('“这世界不可能有鬼！”万斯说', '。'), ('满腹狐疑地看着他', '。')]

# The photo moments in story order. anchor = start of the paragraph the stop follows; alt = what is read instead when
# the route has no tree for this moment ('' = nothing); rank = which moments get a tree first on a short route
# (the last moment always gets the route's last tree); img = an illustration shown before `before` (default: anchor).
PD = 'Public domain'
MOMENTS = [
    dict(ch=0, badge='街角的枞树', anchor='现在，去第一棵圣诞树吧', alt='', rank=0,
         img=dict(file='img/rk-116.jpg', author='Arthur Rackham (1867–1939)', license=PD + ' (published 1915)', src='https://commons.wikimedia.org/wiki/File:A_Christmas_Carol-Rackham-116.jpg', alt='插画：Arthur Rackham，1915')),
    dict(ch=1, badge='阿里巴巴的书', anchor='那幽灵碰碰他的胳膊，指指他小时候', rank=4,
         alt='那幽灵碰碰他的胳膊，指指他小时候正在专心读书的那个形象。忽然有一个穿外国服装的人，看起来活灵活现、清清楚楚的，正站在窗户外面，腰带里插着一把斧头，一手抓住笼头，牵着一匹驮着木柴的驴子。',
         img=dict(file='img/rk-074.jpg', author='Arthur Rackham (1867–1939)', license=PD + ' (published 1915)', src='https://commons.wikimedia.org/wiki/File:A_Christmas_Carol-Rackham-074.jpg', alt='插画：Arthur Rackham，1915', before='门厅里一个可怕的声音喊道')),
    dict(ch=1, badge='费昔威的货栈', anchor='老费昔威异常灵活地从他那张高写字台上跳了下来', rank=6,
         alt='老费昔威异常灵活地从他那张高写字台上跳了下来，嘴里叫道，“唏哩—呵！把东西搬开，孩子们，让我们这儿多空出些地方！唏哩—呵，迪克！唧、唧、唧，万斯！”',
         img=dict(file='img/leech-fezziwig.jpg', author='John Leech (1817–1864)', license='CC0 / ' + PD + ' (published 1843)', src="https://commons.wikimedia.org/wiki/File:Mr_Fezziwig%27s_Ball_-_A_Christmas_Carol_(1843),_frontispiece_-_BL.jpg", alt='插画：John Leech，1843', before='你简直不会相信这两个家伙')),
    dict(ch=1, badge='费昔威的圣诞树', anchor='老费昔威站在圣诞树最中间', rank=2,
         alt='把东西全搬开！有老费昔威在旁边看着，他们还有什么东西不高兴搬开，或是搬不开的！一眨眼工夫就都做好了。每一件可以移动的东西都搬开了，仿佛要把它们永远摒弃不用似的；地板打扫过了并洒上了水，灯芯都剪好了，木柴都堆在炉火上了；于是这仓库就变成一个你巴不得在冬天夜里看见的挺舒服、暖和、干燥而光明的舞会大厅了。'),
    dict(ch=2, badge='圣诞早晨的橱窗', anchor='就在这条街上，有一家玩具铺子的橱窗里', rank=1, alt=None, cut='你也找一棵这样的树吧，站到它跟前，拍下来。'),
    dict(ch=2, badge='灯塔里的圣诞树', anchor='可是，即使在这样一个地方，两个看守这灯塔的人', rank=5,
         alt='可是，即使在这样一个地方，两个看守这灯塔的人也生了一炉火，因此从那厚石墙的窗眼里，有一道明亮的光线射出来，照在这可怕的海上。他们坐在一张粗糙的桌子边，伸出了他们长满老茧的手，彼此紧握着，举起罐头里的掺水烧酒，互相祝贺圣诞快乐；而且其中的一个——年纪大些的那一个，脸上布满了种种饱经风霜的创伤，正像一条旧船的船头雕像似的——唱起一支雄壮的歌曲，这歌声就像是刮起了一阵大风。',
         img=dict(file='img/rk-051.jpg', author='Arthur Rackham (1867–1939)', license=PD + ' (published 1915)', src='https://commons.wikimedia.org/wiki/File:A_Christmas_Carol-Rackham-051.jpg', alt='插画：Arthur Rackham，1915')),
    dict(ch=2, badge='外甥家的客厅', anchor='“其实，我想他是损失了一顿很好的饭', rank=3, alt=None,
         img=dict(file='img/iln-1848-tree.jpg', author='J. L. Williams, The Illustrated London News (1848)', license=PD + ' (published 1848)', src='https://commons.wikimedia.org/wiki/File:The_Christmas_Tree_at_Windsor_Castle,_by_J._L._Williams_-_ILN_1848_(cropped).jpg', alt='插画：《伦敦新闻画报》，1848', before='外甥家的客厅里，也有一棵圣诞树')),
    dict(ch=3, badge='最后一棵树', anchor='他举起手来作一次最后的祷告', rank=99, alt=None,
         img=dict(file='img/leech-last-spirit.jpg', author='John Leech (1817–1864)', license=PD + ' (published 1843)', src='https://commons.wikimedia.org/wiki/File:The_Last_of_the_Spirits-John_Leech,_1843.jpg', alt='插画：John Leech，1843', before='这是一片墓地。那个他终于要知道名字的可怜人')),
]


def paragraphs(docx):
    xml = zipfile.ZipFile(docx).read('word/document.xml').decode('utf-8')
    styles = {}
    try:
        sx = zipfile.ZipFile(docx).read('word/styles.xml').decode('utf-8')
        for sid, name in re.findall(r'<w:style [^>]*w:styleId="([^"]+)"[^>]*>.*?<w:name w:val="([^"]+)"', sx, re.S):
            styles[sid] = name
    except KeyError:
        pass
    out = []
    for p in re.findall(r'<w:p[ >].*?</w:p>', xml, re.S):
        st = re.search(r'<w:pStyle w:val="([^"]+)"', p)
        style = styles.get(st.group(1), st.group(1)) if st else ''
        text = ''.join(re.findall(r'<w:t(?: [^>]*)?>(.*?)</w:t>', p, re.S))
        text = text.replace('&lt;', '<').replace('&gt;', '>').replace('&quot;', '"').replace('&apos;', "'").replace('&amp;', '&')
        out.append((style.lower(), text))
    return out


def clean(t):
    t = re.sub(r'\[\d+\]', '', t).strip()
    for a, b in FIXES:
        t = t.replace(a, b)
    for a, b in END_FIXES:
        if t.endswith(a):
            t += b
    return t


CODE = re.compile(r'^〔[^〕]*〔?[A-Z][0-9A-Z/ -]*〕')


def main(docx):
    old = json.load(open(STORY, encoding='utf-8'))
    secs, cur = [], None
    for style, raw in paragraphs(docx):
        t = raw.strip()
        if style.startswith(('heading', 'title')):
            cur = {'name': t, 'items': []}
            secs.append(cur)
            continue
        if cur is None or not t:
            continue
        if CODE.match(t) or re.match(r'^〔注〔', t):
            rest = re.sub(r'^〔[^〕]*〕\s*', '', t)
            cur['items'].append(('code', rest))
            continue
        if '拍照点' in t and t.startswith('——'):
            continue
        m = re.match(r'^(.*?)——\s*拍照点.*$', t)
        if m:
            t = m.group(1).strip()
        if re.fullmatch(r'[AL]-\d+', t):
            continue
        t = re.sub(r'^〔注〕\s*', '', t)
        cur['items'].append(('text', clean(t)))
    by = {s['name']: s for s in secs}
    texts = lambda s: [x for k, x in s['items'] if k == 'text' and x]
    story = dict(old)
    story['note'] = ("Owner's read-aloud script (圣诞颂歌_朗读稿 final.docx), imported by scripts/xmas/import-xmas-script.py on 2026-12-12: "
                     "text as written (religious words kept), codes / footnote marks / stage directions dropped, small repairs in FIXES. "
                     "One storyteller (旁白). Photo stops = every Christmas-tree passage (the four 拍照点 + the owner's blue tree paragraphs).")
    story['intro'] = dict(old['intro'], lines=[['旁白', x] for x in texts(by['序'])])
    chapters = []
    for ci, oc in enumerate(old['chapters']):
        s = by[oc['name']]
        segs, seg = [], []
        for k, x in s['items']:
            if k == 'code':
                segs.append(seg)
                seg = []
            elif x:
                seg.append(['旁白', x])
        segs.append(seg)
        segs = [g for g in segs if g]
        mom = []
        for m in (m for m in MOMENTS if m['ch'] == ci):
            alt = m['alt']
            body = next(x for g in segs for _, x in g if x.startswith(m['anchor']))
            if alt is None:
                alt = body.replace(m['cut'], '').strip() if m.get('cut') else body
            mm = {'anchor': m['anchor'], 'lines': [], 'badge': m['badge'], 'rank': m['rank']}
            if m['ch'] != 3 or alt != body:
                mm['alt'] = alt
            if m.get('img'):
                mm['img'] = dict(m['img'])
                mm['img'].setdefault('before', m['anchor'])
                if not any(x.startswith(mm['img']['before']) for g in segs for _, x in g):
                    raise SystemExit('image anchor not found: ' + mm['img']['before'])
            mom.append(mm)
        chapters.append(dict(oc, open_lines=segs[0], beat_lines=segs[1:], tree_moments=mom))
    story['chapters'] = chapters
    story['choice'] = dict(old['choice'], lines=[['旁白', x] for x in texts(by['最后的选择'])])
    story['ending'] = dict(old['ending'], lines=[['旁白', x] for x in texts(by[old['ending']['name']])])
    story['ending2'] = dict(old['ending2'], lines=[['旁白', x] for x in texts(by[old['ending2']['name']])])
    al = [x for x in texts(by['到站和离站的短句']) if not re.match(r'^约 [\d,]+ 字', x)]
    story['arrive'], story['leave'] = al[:5], al[5:]
    assert len(story['leave']) == 3, al
    json.dump(story, open(STORY, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    n = sum(len(c['open_lines']) + sum(len(b) for b in c['beat_lines']) for c in chapters)
    print('wrote story.json:', n, 'chapter paragraphs,', sum(len(c['tree_moments']) for c in chapters), 'photo moments')


if __name__ == '__main__':
    main(sys.argv[1])
