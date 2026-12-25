#!/usr/bin/env python3
"""核 result.json：条数齐、编号不重不漏、每条「有」的「文件:行」真的存在、没做.json 对得上。
用法：python3 check.py [提交，默认 432e849fb] [--partial]；环境变量 REPO 指代码库"""
import collections, json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
args = [a for a in sys.argv[1:] if a != '--partial']
partial = '--partial' in sys.argv
BASE = args[0] if args else '432e849fb'
# 代码所在的库：默认就是本仓库；浅的单支克隆里没有 dice/base-11 时用 REPO= 指过去
REPO = os.environ.get('REPO', HERE)
if subprocess.run(['git', '-C', REPO, 'cat-file', '-e', BASE + '^{commit}'], capture_output=True).returncode:
    sys.exit(f'{REPO} 里没有提交 {BASE}：先 git fetch origin dice/base-11，或 REPO=<有它的检出> python3 check.py')
KINDS = {'有', '没做', '差', '改了', '不做', '拿不准', '别组'}
load = lambda n: json.load(open(os.path.join(HERE, n), encoding='utf-8'))

todo, result, missing = load('todo.json'), load('result.json'), load('没做.json')
want = [x['id'] for x in todo]
got = [x['id'] for x in result]
errors = [f'清单里 {i} 重复' for i, n in collections.Counter(want).items() if n > 1]
errors += [f'{i} 重复' for i, n in collections.Counter(got).items() if n > 1]
errors += [f'{i} 不在清单里' for i in sorted(set(got) - set(want))]
if not partial:
    errors += [f'{i} 缺' for i in want if i not in set(got)]

cache = {}
def count(path):
    if path not in cache:
        p = subprocess.run(['git', '-C', REPO, 'show', f'{BASE}:chengyinhub-xcx/{path}'],
                           capture_output=True)
        cache[path] = None if p.returncode else p.stdout.count(b'\n') + (not p.stdout.endswith(b'\n'))
    return cache[path]

for r in result:
    if r['v'] not in KINDS:
        errors.append(f"{r['id']} 种类不认识：{r['v']}")
    why = r.get('why') or ''
    if r['v'] != '有' and not why:
        errors.append(f"{r['id']} 没写 why")
    if len(why) > 60:
        errors.append(f"{r['id']} why 超过 60 字（{len(why)}）")
    if r['v'] != '有':
        continue
    refs = re.findall(r'((?:pages|components|utils|subpackage\w*)/[\w./-]+):(\d+)', r.get('at') or '')
    if not refs:
        errors.append(f"{r['id']} 有，但没有「文件:行」：{r.get('at')!r}")
    for path, line in refs:
        n = count(path)
        if n is None:
            errors.append(f"{r['id']} 文件不存在：{path}")
        elif not 1 <= int(line) <= n:
            errors.append(f"{r['id']} 行不存在：{path}:{line}（共 {n} 行）")

# 没做.json：没做/差/拿不准 每条恰好出现一次，种类一致
need = {r['id']: r['v'] for r in result if r['v'] in ('没做', '差', '拿不准')}
seen = collections.Counter()
for row in missing:
    for i in row['ids']:
        seen[i] += 1
        if need.get(i) != row['v']:
            errors.append(f"没做.json {i} 种类对不上：{row['v']} / {need.get(i)}")
    if row['see'] not in ('会', '不会'):
        errors.append(f"没做.json {row['ids']} see 只能是 会/不会")
    for k in ('kb', 'hours'):
        if row[k] is not None and not isinstance(row[k], (int, float)):
            errors.append(f"没做.json {row['ids']} {k} 不是数字")
errors += [f'没做.json {i} 出现 {n} 次' for i, n in seen.items() if n > 1]
errors += [f'没做.json 缺 {i}' for i in need if i not in seen]

print(f'清单 {len(want)} 条，结果 {len(got)} 条', dict(collections.Counter(r['v'] for r in result)))
for e in errors:
    print(' ✗', e)
print('通过' if not errors else f'{len(errors)} 处不过')
sys.exit(1 if errors else 0)
