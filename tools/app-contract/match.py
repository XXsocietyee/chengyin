import re,os,json,sys,collections
routes=json.load(open('routes.json'))
def norm(p):
  p=re.sub(r'\\\([^)]*\)','{}',p); p=re.sub(r'\{[^}/]*\}','{}',p)
  p='/'+p.strip().lstrip('/'); p=p.split('?')[0]
  return p
R=collections.defaultdict(list)
for m,p,loc in routes: R[norm(p).rstrip('/')].append((m,loc))
def rx(p): return re.compile('^'+re.escape(p).replace(r'\{\}','[^/]+')+'$')
Rrx=[(k,rx(k)) for k in R]
app=collections.defaultdict(set)
for dp,dn,fn in os.walk(sys.argv[1]):
  for f in fn:
    if not f.endswith('.swift'): continue
    s=open(os.path.join(dp,f),encoding='utf-8',errors='ignore').read()
    for mm in re.finditer(r'"(/?api/(?:[^"\\]|\\\([^)]*\))*)"',s):
      app[norm(mm.group(1))].add(f)
res=[]
for p,files in sorted(app.items()):
  q=p.rstrip('/')
  if p.endswith('/') or q.endswith('{}') and False: pass
  st='MISSING'; hit=[]
  if q in R: st='OK'; hit=R[q]
  else:
    prx=rx(q)
    for k,r in Rrx:
      if r.match(q) or prx.match(k): st='OK'; hit=R[k]; break
    else:
      if p.endswith('/') or q.count('/')<=2:
        if any(k.startswith(q+'/') or k.startswith(q) for k in R): st='PREFIX'
  only_fixture=all(re.search('Fixture|Synthetic|Audit|Mock|Preview|Contract',f) for f in files)
  res.append(dict(path=p,status=st,methods=sorted({m for m,_ in hit}),backend=[l for _,l in hit][:2],app_files=sorted(files)[:4],nfiles=len(files),only_fixture_files=only_fixture))
json.dump(res,open('match.json','w'),indent=1)
c=collections.Counter(r['status'] for r in res);print(c)
