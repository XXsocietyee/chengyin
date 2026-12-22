import re,sys,os,json
root=sys.argv[1]
out=[]
ann=re.compile(r'@(Request|Get|Post|Put|Delete|Patch)Mapping\s*(\((.*?)\))?\s*$',re.S)
for dp,dn,fn in os.walk(root):
  if '/test/' in dp or 'node_modules' in dp: continue
  for f in fn:
    if not f.endswith('Controller.java'): continue
    p=os.path.join(dp,f); s=open(p,encoding='utf-8',errors='ignore').read()
    # class-level
    m=re.search(r'((?:@\w+(?:\([^)]*\))?\s*)+)public\s+(?:abstract\s+)?class',s)
    base=['']
    if m:
      cm=re.search(r'@RequestMapping\s*\(([^)]*)\)',m.group(1))
      if cm: base=re.findall(r'"([^"]*)"',cm.group(1)) or ['']
    body=s[m.end():] if m else s
    for mm in re.finditer(r'@(Request|Get|Post|Put|Delete|Patch)Mapping\s*(?:\(([^)]*)\))?',body):
      kind=mm.group(1); args=mm.group(2) or ''
      paths=re.findall(r'"([^"]*)"',args) or ['']
      meth=kind.upper() if kind!='Request' else ('|'.join(re.findall(r'RequestMethod\.(\w+)',args)) or 'ANY')
      line=s[:m.end()+mm.start()].count('\n')+1 if m else 0
      for b in base:
        for q in paths:
          if q.startswith('RequestMethod'): continue
          full=('/'+b.strip('/')+'/'+q.strip('/')).rstrip('/') or '/'
          full=re.sub('/+','/',full)
          out.append((meth,full,os.path.relpath(p,root)+':'+str(line)))
json.dump(out,open('routes.json','w'),indent=0)
print(len(out))
