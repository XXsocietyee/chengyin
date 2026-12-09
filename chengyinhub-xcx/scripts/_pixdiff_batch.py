#!/usr/bin/env python3
# 原型对齐 harness(2026-12-08,dev-only,不进包):原型参考图 proto/<theme>-<state>.jpg 与 DevTools 截图
# <mp>/<theme>-<state>.png 按名字配对,逐对跑 _pixdiff.py,写 markdown 表 + 热力图。
#
# 用法(在 chengyinhub-xcx/ 下):
#   python3 scripts/_pixdiff_batch.py --proto ../docs/handoff/proto-parity-1208/shots/proto --mp /tmp/mp --out /tmp/mp/diff
#     [--target 5] [--tol 32] [--ignore-top 0] [--ignore-bottom 0] [--names yimao-intro,chidao-gate]
#   · 配对键 = 去掉扩展名的文件名(子目录 games/ looks/ 也照样配:proto 里有同名图才比)。
#   · 原型参考图已裁成 390×844 手机屏:直接整张比(--proto-box 0,0,W,H),不走 _pixdiff 的旧 Orca 自动裁切。
#   · 输出:<out>/README.md(表:名字 | diff% | 过/不过 | 热力图)+ <out>/<name>.heat.png + <out>/summary.json。
#   · 退出码:全部 ≤ target 为 0;有超标或缺图为 1(缺图单列,不当成 0%)。
import argparse
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
EXTS = ('.png', '.jpg', '.jpeg')


def index(root):
    out = {}
    for dp, _, files in os.walk(root):
        for f in files:
            stem, ext = os.path.splitext(f)
            if ext.lower() not in EXTS or stem.endswith('.heat'):
                continue
            rel = os.path.relpath(os.path.join(dp, stem), root).replace(os.sep, '/')
            out.setdefault(rel, os.path.join(dp, f))
    return out


def pairs(proto, mp, names=None):
    """返回 (配上的 [(name, proto_path, mp_path)], 只有原型的 [name], 只有小程序的 [name]),按名字排序"""
    p, m = index(proto), index(mp)
    keys = sorted(set(p) | set(m))
    if names:
        keys = [k for k in keys if k in names]
    both = [(k, p[k], m[k]) for k in keys if k in p and k in m]
    return both, [k for k in keys if k in p and k not in m], [k for k in keys if k in m and k not in p]


def run_one(name, pp, mp, out, a):
    from PIL import Image
    w, h = Image.open(pp).size
    heat = os.path.join(out, name + '.heat.png')
    os.makedirs(os.path.dirname(heat), exist_ok=True)
    cmd = [sys.executable, os.path.join(HERE, '_pixdiff.py'), pp, mp, '--proto-box', '0,0,%d,%d' % (w, h),
           '--tol', str(a.tol), '--out', heat, '--ignore-top', str(a.ignore_top), '--ignore-bottom', str(a.ignore_bottom)]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        return {'name': name, 'error': (r.stderr or r.stdout).strip()[-300:]}
    d = json.loads(r.stdout.strip().splitlines()[-1])
    return {'name': name, 'diff': d['diff'], 'proto': pp, 'mp': mp, 'heat': heat}


def table(rows, missing_mp, missing_proto, target, out):
    lines = ['# 原型 vs DevTools 像素差', '', '目标 ≤ %s%%(_pixdiff.py:3×3 模糊 + 开运算去孤点,RGB 最大通道差 > tol 记为不同)。' % target, '',
             '| 状态 | diff % | 结果 | 热力图(原型 / 小程序 / 差异) |', '|---|---:|---|---|']
    for r in rows:
        if 'error' in r:
            lines.append('| %s | — | 出错:%s | |' % (r['name'], r['error'].replace('|', '/').replace('\n', ' ')))
            continue
        ok = r['diff'] <= target
        lines.append('| %s | %.2f | %s | [heat](%s) |' % (r['name'], r['diff'], '过' if ok else '**不过**', os.path.relpath(r['heat'], out)))
    if missing_mp:
        lines += ['', '缺小程序截图(没拍到 / 名字不对):' + ', '.join(missing_mp)]
    if missing_proto:
        lines += ['', '没有原型参考图(不比):' + ', '.join(missing_proto)]
    return '\n'.join(lines) + '\n'


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('--proto', required=True)
    ap.add_argument('--mp', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--target', type=float, default=5.0)
    ap.add_argument('--tol', type=int, default=32)
    ap.add_argument('--ignore-top', type=int, default=0)
    ap.add_argument('--ignore-bottom', type=int, default=0)
    ap.add_argument('--names')
    a = ap.parse_args(argv)
    names = set(x for x in (a.names or '').split(',') if x) or None
    both, missing_mp, missing_proto = pairs(a.proto, a.mp, names)
    os.makedirs(a.out, exist_ok=True)
    rows = [run_one(n, pp, mp, a.out, a) for n, pp, mp in both]
    with open(os.path.join(a.out, 'README.md'), 'w', encoding='utf-8') as f:
        f.write(table(rows, missing_mp, missing_proto, a.target, a.out))
    with open(os.path.join(a.out, 'summary.json'), 'w', encoding='utf-8') as f:
        json.dump({'target': a.target, 'rows': rows, 'missingMp': missing_mp, 'missingProto': missing_proto}, f, ensure_ascii=False, indent=1)
    bad = [r for r in rows if 'error' in r or r['diff'] > a.target]
    print('%d compared, %d over %.1f%%, %d missing mp shots -> %s' % (len(rows), len(bad), a.target, len(missing_mp), os.path.join(a.out, 'README.md')))
    return 1 if bad or missing_mp else 0


if __name__ == '__main__':
    sys.exit(main())
