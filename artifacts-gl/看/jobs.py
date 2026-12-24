# 把 live.js 出的数里最长的几次占用列出来。用法：python3 jobs.py 出数.json [几条] [每条多少字]
import json,sys
d=json.load(open(sys.argv[1])); n=int(sys.argv[2]) if len(sys.argv)>2 else 12; w=int(sys.argv[3]) if len(sys.argv)>3 else 330
print(d['look'],d['M'])

for k in ('按下到落地','落地到能按'): print(k,d[k])
for j in d['jobs'][:n]: print(j['at'],'整段',j['all'],'脚本',j['app'],j['top'][:w])
