"""恢复球空心：ball-*.png 减去没有球场的 -c.png，差得最多的是那圈线；拿线色和背后真实像素算对比（中位数）"""
import sys,glob,os,numpy as np; sys.path.insert(0,os.path.dirname(__file__)); from ink import L,main; from PIL import Image
for f in sorted(glob.glob(sys.argv[1]+'/*-c.png')):
    n=f[:-6]; A=np.asarray(Image.open(n+'-a.png').convert('RGB'),float);B=np.asarray(Image.open(f).convert('RGB'),float); s=A.shape[1]/float(os.environ.get('W',390))
    # 没被撞过的那颗：整屏球场区里，只看中性色（不要红、黄的填色），取差最大的两成
    y0,y1=int(230*s),int(560*s); a=A[y0:y1];b=B[y0:y1]; d=np.abs(a-b).max(2); sat=a.max(2)-a.min(2); bs=b.max(2)-b.min(2); k=(d>25)
    col=(np.abs(a-np.array([255,69,58])).max(2)<60)|(np.abs(a-np.array([255,184,0])).max(2)<60); k&=~col
    la,lb=L(a[k]),L(b[k]); c=(np.maximum(la,lb)+.05)/(np.minimum(la,lb)+.05); q=np.sort(c)[::-1]
    top=[r for r in main(n+'-a.png',n+'-b.png',n+'.json') if r['k']=='上排空']; t=min([r['c'] or 0 for r in top]+[99])
    print(os.path.basename(n), '空心线条 %.2f'%np.median(c[c>=np.percentile(c,60)]), '上排最低 %.2f'%t, '' if np.percentile(c,75)>=3 and t>=3 else '✗')
