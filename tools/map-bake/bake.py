#!/usr/bin/env python3
"""bake.py <topicId> <manifest.json> <outdir>: render <id>-dark.jpg and <id>-light.jpg through the Orca tab
(prototype vmStyle via bake.html on 127.0.0.1:8792), reading the canvas back in chunks."""
import base64, json, os, subprocess, sys, time

PAGE = os.environ.get('ORCA_PAGE', '2e254d3b-d019-4723-8fd4-073d8b52cdc1')


def orca(*a):
    r = subprocess.run(['orca', *a, '--page', PAGE, '--json'], capture_output=True, text=True, timeout=120)
    return json.loads(r.stdout or '{}')


def ev(expr):
    d = orca('eval', '--expression', expr)
    res = d.get('result')
    return res.get('result') if isinstance(res, dict) else res


def main():
    tid, manf, out = sys.argv[1], sys.argv[2], sys.argv[3]
    man = json.load(open(manf))
    orca('goto', '--url', 'http://127.0.0.1:8792/bake.html?v=%d' % time.time())
    for _ in range(40):
        if ev("typeof window.bake") == 'function':
            break
        time.sleep(0.5)
    for kind in ('dark', 'light'):
        ev("window.__out=null;window.__err=null;bake(%s,%s,%s).then(u=>window.__out=u).catch(e=>window.__err=String(e));1" % (json.dumps(tid), json.dumps(kind), json.dumps(man)))
        n = 0
        for _ in range(240):
            n = int(ev("window.__err ? -1 : (window.__out ? window.__out.length : 0)") or 0)
            if n:
                break
            time.sleep(0.5)
        if not n or n < 0:
            print(tid, kind, 'FAILED', ev("window.__err")); continue
        parts, step = [], 400000
        for i in range(0, n, step):
            parts.append(ev("window.__out.slice(%d,%d)" % (i, i + step)))
        url = ''.join(parts)
        open(os.path.join(out, '%s-%s.jpg' % (tid, kind)), 'wb').write(base64.b64decode(url.split(',', 1)[1]))
        print(tid, kind, 'ok', len(url))


if __name__ == '__main__':
    main()
