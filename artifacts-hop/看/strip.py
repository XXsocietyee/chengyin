import sys,glob
from PIL import Image,ImageDraw
out=sys.argv[1]; W=int(sys.argv[2]); rows=[]
for g in sys.argv[3:]:
    fs=sorted(glob.glob(g)); ims=[Image.open(f).convert('RGB') for f in fs]
    if not ims: continue
    h=round(ims[0].height*W/ims[0].width); r=Image.new('RGB',((W+4)*len(ims),h+16),'#222'); d=ImageDraw.Draw(r)
    for i,(im,f) in enumerate(zip(ims,fs)): r.paste(im.resize((W,h),Image.LANCZOS),(i*(W+4),16)); d.text((i*(W+4)+4,2),f[-8:-4]+' ms',fill='white')
    rows.append(r)
o=Image.new('RGB',(max(r.width for r in rows),sum(r.height+6 for r in rows)),'#222'); y=0
for r in rows: o.paste(r,(0,y)); y+=r.height+6
o.save(out,quality=88)
