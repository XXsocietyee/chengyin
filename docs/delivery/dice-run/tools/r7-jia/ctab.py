import sys,glob,os,collections; sys.path.insert(0,'kit'); from ink import main
N={'星尘':'stardust','纸本':'paper','末世':'survival','城市':'cyber'}; P=[('default','默认'),('red','红'),('yellow','黄'),('blue','蓝'),('white','白')]
R=collections.defaultdict(lambda:99)
for d in sys.argv[1:]:
    for f in glob.glob(d+'/*.json'):
        n=f[:-5]
        if not os.path.exists(n+'-b.png'): continue
        b=os.path.basename(n).replace('ball-','').split('-')
        for r in main(n+'-a.png',n+'-b.png',f):
            if r['c'] is not None: R[b[0],b[1],r['k']]=min(R[b[0],b[1],r['k']],r['c'])
K=['大字','点数','点数名','按钮','纸条','气泡','标题','时间','返回','上排空']
print('| 主题 | 配色 | '+' | '.join(K)+' |\n|'+'---|'*(len(K)+2))
for z,l in N.items():
    for p,pz in P: print(f'| {z} | {pz} | '+' | '.join('%.1f'%R[l,p,k] if R[l,p,k]<99 else '—' for k in K)+' |')
