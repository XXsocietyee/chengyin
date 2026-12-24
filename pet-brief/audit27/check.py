#!/usr/bin/env python3
"""核 result.json：条数齐、编号不重不漏、每条「有」的「文件:行」真的存在。
用法：python3 check.py [第10包提交] [第11包提交] ；--partial 只查已交的条。"""
import json, os, re, subprocess, sys, collections

HERE = os.path.dirname(os.path.abspath(__file__))
args = [a for a in sys.argv[1:] if a != '--partial']
partial = '--partial' in sys.argv
BASE = args[0] if args else 'bff630844'
P11 = args[1] if len(args) > 1 else 'f32950fce'
KINDS = {'有', '没做', '差', '改了', '不做', '拿不准', '别组'}

ledger = json.load(open(os.path.join(HERE, 'ledger.json'), encoding='utf-8'))
result = json.load(open(os.path.join(HERE, 'result.json'), encoding='utf-8'))
want = [x['id'] for x in ledger]
got = [x['id'] for x in result]
errors = []
for i, n in collections.Counter(got).items():
    if n > 1:
        errors.append(f'{i} 重复')
errors += [f'{i} 不在清单里' for i in set(got) - set(want)]
if not partial:
    errors += [f'{i} 缺' for i in want if i not in set(got)]

cache = {}
def lines(rev, path):
    key = (rev, path)
    if key not in cache:
        p = subprocess.run(['git', '-C', HERE, 'show', f'{rev}:chengyinhub-xcx/{path}'],
                           capture_output=True)
        cache[key] = None if p.returncode else p.stdout.count(b'\n') + (not p.stdout.endswith(b'\n'))
    return cache[key]

for r in result:
    if r['v'] not in KINDS:
        errors.append(f"{r['id']} 种类不认识：{r['v']}")
    if not r.get('why') and r['v'] != '有':
        errors.append(f"{r['id']} 没写 why")
    if r['v'] != '有':
        continue
    at = r.get('at') or ''
    refs = re.findall(r'(11包 )?((?:pages|core|components|utils|subpackage\w+)[\w./-]*):(\d+)', at)
    if not refs:
        errors.append(f"{r['id']} 有，但没有「文件:行」：{at!r}")
    for p11, path, line in refs:
        n = lines(P11 if p11 else BASE, path)
        if n is None:
            errors.append(f"{r['id']} 文件不存在：{p11}{path}")
        elif not 1 <= int(line) <= n:
            errors.append(f"{r['id']} 行不存在：{p11}{path}:{line}（共 {n} 行）")

print(f'清单 {len(want)} 条，结果 {len(got)} 条', dict(collections.Counter(r['v'] for r in result)))
for e in errors:
    print(' ✗', e)
print('通过' if not errors else f'{len(errors)} 处不过')
sys.exit(1 if errors else 0)
