import re,json,sys,os,glob,collections
root=sys.argv[1]
files=sorted(glob.glob(root+'/sql/**/*.sql',recursive=True), key=lambda f:(('applied' not in f), re.sub(r'.*?(2026\d{4}).*',r'\1',f), f))
state={}; src={}
pat=re.compile(r"advanced_config_json\s*=\s*'((?:[^'\\]|\\.|'')*)'[^;]*?WHERE id\s*=\s*(\d+)",re.S)
for f in files:
    t=open(f,encoding='utf8',errors='ignore').read()
    if not re.search(r'99(1[345]|2[01])\d{3}',t): continue
    for m in pat.finditer(t):
        tid=int(m.group(2))
        if not (9913000<=tid<9916000 or 9920000<=tid<9922000): continue
        s=m.group(1).replace("''","'").replace('\\"','"').replace('\\\\','\\')
        try: j=json.loads(s)
        except Exception as e:
            try: j=json.loads(m.group(1).replace("''","'"))
            except: continue
        state[tid]=j; src[tid]=os.path.relpath(f,root)
KITS=None
out=collections.defaultdict(list)
for tid,j in sorted(state.items()):
    keys=[k for k,v in j.items() if isinstance(v,dict) and k not in('outcomeRules','cost','meta','look','media','story','gate')]
    kind=[]
    for k in keys:
        v=j[k]
        if v.get('enabled') is False: continue
        d=k
        if k=='qa': d='qa:'+str(v.get('mode'))+('*all' if v.get('options') and all(o.get('correct') for o in v['options']) else '')
        kind.append(d)
    hl=j.get('hintLadder') or []
    hc=[ (h.get('type'),(h.get('cost') or {}).get('points')) for h in hl]
    out[tid//100].append((tid,kind,len(hl),[c for _,c in hc],j.get('mistakeCooldownSec'),src[tid]))
json.dump({str(k):v for k,v in out.items()},open('inv.json','w'),ensure_ascii=False)
for t,rows in sorted(out.items()):
    print(t, len(rows), ' | '.join(','.join(r[1]) for r in rows))
