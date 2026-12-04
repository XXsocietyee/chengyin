import re,os,sys,tempfile

# cy-page-title 双重缩进门禁:容器已有横向 padding 时,标题必须传 flush,否则被推成双倍缩进。
#
# ⚠️ 注释必须先剥掉再扫(2026-08-01):原实现用朴素子串找 'cy-page-title',
#    wxml 注释里只要提到这个组件名(如「顶部用 cy-page-title 渲染大标题」),就会被
#    当成真标签,再去截 tag、发现里面没有 flush ⇒ 报一个根本不存在的双重缩进。
#    批4 踩过,当时是改注释措辞绕开的,脚本本体没动 —— 绕开写法只要有人写回自然措辞就复发。
#    正解与死链门禁 wxml-handler-lint.js 的 maskWxmlComments 一致:把注释内容抹成等长空格、
#    保留换行 ⇒ 下游所有 index/rfind 偏移与行号都不漂,只是注释内容"看不见"了。
#    同时这也修好了另一半:被注释掉的 <view class="..."> 原先会被算进祖先栈,凭空造出
#    一个带 padding 的祖先。
CMT=re.compile(r'<!--.*?-->',re.S)
def mask_comments(t):
    return CMT.sub(lambda m:re.sub(r'[^\n]',' ',m.group(0)),t)

padre=re.compile(r'\.([a-zA-Z0-9_-]+)\s*\{([^}]*)\}',re.S)
hre=re.compile(r'(padding(?:-left|-inline|-inline-start)?)\s*:\s*([^;]+)')
def collect(paths, zero=None):
    pad={}
    for p in paths:
        if not os.path.exists(p): continue
        t=open(p,encoding='utf-8').read()
        for m in padre.finditer(t):
            cls,body=m.group(1),m.group(2)
            for hm in hre.finditer(body):
                prop,v=hm.group(1),hm.group(2).strip()
                parts=v.split()
                if prop=='padding':
                    horiz = parts[1] if len(parts)>=2 else parts[0]
                else: horiz=parts[0]
                if horiz not in ('0','0rpx','0px'):
                    pad.setdefault(cls,set()).add(f"{prop}:{horiz}")
                elif zero is not None and prop=='padding':
                    zero.add(cls)
    return pad

# 2026-12-04 修 CI:#18(46f5dd36)给 scene-sheet 外壳 .ss 加了左右悬浮边距,但 page 档用 .ss--page{padding:0}
# 覆写回 0,而 cy-page-title 只在 variant==='page' 分支里渲染 ⇒ 标题自带 --cy-page-x 恰好与 .ss__body 对齐,
# 传 flush 反而会贴边。原门禁不认 BEM 修饰类覆写,误报。这里只认两种「确定生效」的覆写:
#   ① 同一元素字面带 X--M,且 .X--M 把横向 padding 写成 0;
#   ② 同一元素带 X--{{V}},且标题所在分支(祖先 block/view 或标题自身 wx:if)写死 V === 'M',.X--M 同上。
# 条件对不上、修饰类不清零、或只是别的分支清零,一律照旧判红(见 selftest 新增用例)。
def neutralized(cls, tokens, conds, zero):
    for tok in tokens:
        if tok==cls+'--' or not tok.startswith(cls+'--'): continue
        mod=tok[len(cls)+2:]
        if '{{' not in mod:
            if tok in zero: return True
            continue
        dm=re.fullmatch(r'\{\{\s*([A-Za-z_$][\w$.]*)\s*\}\}',mod)
        if not dm: continue
        var=re.escape(dm.group(1))
        for c in conds:
            for vm in re.finditer(r'(?<![\w$.])'+var+r"\s*===?\s*'([\w-]+)'",c):
                if f"{cls}--{vm.group(1)}" in zero: return True
    return False
GLOBAL=['app.wxss','style/common.wxss','common.wxss']

def scan(root='.'):
    hits=[]
    for dp,_,fs in os.walk(root):
        if 'node_modules' in dp or '.git' in dp: continue
        for f in fs:
            if not f.endswith('.wxml'): continue
            p=os.path.join(dp,f)
            # 全程用抹过注释的文本做结构判断(找标签、截 tag、数祖先 view)
            t=mask_comments(open(p,encoding='utf-8').read())
            if 'cy-page-title' not in t: continue
            i=t.index('cy-page-title')
            tag=t[t.rfind('<',0,i):t.index('>',i)+1]
            if 'flush' in tag: continue
            own=os.path.join(dp,f[:-5]+'.wxss')
            zero=set()
            pad=collect([own]+[os.path.join(root,g) for g in GLOBAL], zero)   # ★ 只认本页 wxss + 全局
            head=t[:i]; stack=[]
            for m in re.finditer(r'<(/?)(view|block)\b([^>]*)>',head):
                if m.group(1):
                    while stack:
                        if stack.pop()[0]==m.group(2): break
                elif not m.group(3).rstrip().endswith('/'):
                    c=re.search(r'class="([^"]*)"',m.group(3))
                    w=re.search(r'wx:(?:if|elif)="([^"]*)"',m.group(3))
                    stack.append((m.group(2), c.group(1) if c else '', w.group(1) if w else ''))
            own_if=re.search(r'wx:(?:if|elif)="([^"]*)"',tag)
            conds=[w for _,_,w in stack if w]+([own_if.group(1)] if own_if else [])
            anc=[]
            for kind,cls_attr,_ in stack:
                if kind!='view': continue
                tokens=re.findall(r'[^\s{}]*\{\{[^}]*\}\}[^\s{}]*|[^\s]+',cls_attr)
                for c in tokens:
                    if c in pad and not neutralized(c,tokens,conds,zero): anc.append((c,pad[c]))
            if anc: hits.append((p,anc))
    return hits

# ---------- 自证:证明它「能判红,也能判绿」 ----------
# 只有能变红的门禁才有价值;只会绿的门禁比没有门禁更危险(会让人以为已经被看过了)。
def selftest():
    cases=[
        # (用例名, 期望命中数, wxml, wxss)
        ('真双重缩进(容器有 padding + 没传 flush)⇒ 必须红',1,
         '<view class="wrap">\n  <cy-page-title title="x" />\n</view>\n',
         '.wrap { padding: 0 32rpx; }\n'),
        ('传了 flush ⇒ 绿',0,
         '<view class="wrap">\n  <cy-page-title title="x" flush="{{true}}" />\n</view>\n',
         '.wrap { padding: 0 32rpx; }\n'),
        ('容器没有横向 padding ⇒ 绿(不该红的别红)',0,
         '<view class="wrap">\n  <cy-page-title title="x" />\n</view>\n',
         '.wrap { padding: 0; }\n'),
        # ↓ 本次修复针对的误报
        ('注释里提到组件名、真标签已传 flush ⇒ 绿(注释不算数)',0,
         '<view class="wrap">\n  <!-- 顶部用 cy-page-title 渲染大标题 -->\n'
         '  <cy-page-title title="x" flush="{{true}}" />\n</view>\n',
         '.wrap { padding: 0 32rpx; }\n'),
        ('整个标签被注释掉、真标签已传 flush ⇒ 绿',0,
         '<view class="wrap">\n  <!-- <cy-page-title title="旧" /> -->\n'
         '  <cy-page-title title="x" flush="{{true}}" />\n</view>\n',
         '.wrap { padding: 0 32rpx; }\n'),
        ('被注释掉的祖先 view 不算祖先 ⇒ 绿',0,
         '<!-- <view class="wrap"> -->\n<cy-page-title title="x" />\n',
         '.wrap { padding: 0 32rpx; }\n'),
        ('注释挡在前面,后面真的漏传 flush ⇒ 仍要红(别把误报修成漏报)',1,
         '<view class="wrap">\n  <!-- 这里本来该用 cy-page-title -->\n'
         '  <cy-page-title title="x" />\n</view>\n',
         '.wrap { padding: 0 32rpx; }\n'),
        # ↓ 2026-12-04 修 scene-sheet 误报:BEM 修饰类在标题所在分支里把横向 padding 清零
        ('修饰类随分支条件清零(ss--{{variant}} + variant===page + .ss--page{padding:0})⇒ 绿',0,
         '<view class="ss ss--{{variant}}">\n  <block wx:if="{{variant === \'page\'}}">\n'
         '    <cy-page-title title="x" />\n  </block>\n</view>\n',
         '.ss { padding: 0 24rpx 24rpx; }\n.ss--page { padding: 0; }\n'),
        ('分支条件对不上清零的修饰类 ⇒ 仍要红',1,
         '<view class="ss ss--{{variant}}">\n  <block wx:if="{{variant === \'half\'}}">\n'
         '    <cy-page-title title="x" />\n  </block>\n</view>\n',
         '.ss { padding: 0 24rpx 24rpx; }\n.ss--page { padding: 0; }\n'),
        ('有动态修饰类但标题不在任何分支条件里 ⇒ 仍要红',1,
         '<view class="ss ss--{{variant}}">\n  <cy-page-title title="x" />\n</view>\n',
         '.ss { padding: 0 24rpx 24rpx; }\n.ss--page { padding: 0; }\n'),
        ('修饰类没清零横向 padding ⇒ 仍要红',1,
         '<view class="ss ss--{{variant}}">\n  <block wx:if="{{variant === \'page\'}}">\n'
         '    <cy-page-title title="x" />\n  </block>\n</view>\n',
         '.ss { padding: 0 24rpx 24rpx; }\n.ss--page { padding: 0 16rpx; }\n'),
        ('条件分支已关闭(</block>)后标题不再受它约束 ⇒ 仍要红',1,
         '<view class="ss ss--{{variant}}">\n  <block wx:if="{{variant === \'page\'}}"></block>\n'
         '  <cy-page-title title="y" />\n</view>\n',
         '.ss { padding: 0 24rpx; }\n.ss--page { padding: 0; }\n'),
        ('字面修饰类同元素清零 ⇒ 绿',0,
         '<view class="a a--flat">\n  <cy-page-title title="x" />\n</view>\n',
         '.a { padding: 0 8rpx; }\n.a--flat { padding: 0; }\n'),
    ]
    fail=0
    with tempfile.TemporaryDirectory() as d:
        for name,want,wxml,wxss in cases:
            sub=os.path.join(d,'p'); os.makedirs(sub,exist_ok=True)
            open(os.path.join(sub,'a.wxml'),'w',encoding='utf-8').write(wxml)
            open(os.path.join(sub,'a.wxss'),'w',encoding='utf-8').write(wxss)
            got=len(scan(d))
            if got!=want:
                print(f"[selftest] ✗ {name}:期望 {want} 命中,实得 {got}"); fail=1
            else:
                print(f"[selftest] ✓ {name}")
    if fail==0: print('[selftest] ✓ cy-page-title 双重缩进门禁自证通过(能判红也能判绿、注释不算数)')
    return fail

if __name__=='__main__':
    if '--selftest' in sys.argv:
        sys.exit(selftest())
    hits=scan('.')
    for p,a in sorted(hits):
        print(f"{p}\n    {'; '.join(c+' → '+','.join(v) for c,v in a)}")
    print(f"\n共 {len(hits)} 页(已排除跨页同名类污染)")
