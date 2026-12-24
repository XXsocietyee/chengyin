"""量字和它身后真实像素的对比：a 有字，b 同一刻把字变透明；差得多的像素就是笔画，拿 a 的字色和 b 的底色算。"""
import sys,json,numpy as np
from PIL import Image
def L(c):
    c=np.asarray(c,float)/255; c=np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4); return c@np.array([.2126,.7152,.0722])
def main(a,b,meta):
    A=np.asarray(Image.open(a).convert('RGB'),float);B=np.asarray(Image.open(b).convert('RGB'),float);o=[]
    for m in json.load(open(meta)):
        x,y,w,h=[int(round(v)) for v in m['r']];x0=max(0,x);y0=max(0,y)
        p=A[y0:y+h,x0:x+w];q=B[y0:y+h,x0:x+w]
        if not p.size: continue
        d=np.abs(p-q).max(2)
        if d.max()<6: o.append({**m,'c':None}); continue
        k=d>=d.max()*.8;f=np.median(p[k],0);la=L(f);lb=L(q[k]);c=(np.maximum(la,lb)+.05)/(np.minimum(la,lb)+.05)
        o.append({**m,'c':round(float(np.percentile(c,5)),2),'mid':round(float(np.median(c)),2),'ink':[int(v) for v in f],'bg':[int(v) for v in np.median(q[k],0)],'n':int(k.sum())})
    return o
if __name__=='__main__':
    for r in main(*sys.argv[1:4]): print(json.dumps(r,ensure_ascii=False))
