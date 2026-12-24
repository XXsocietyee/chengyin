# 总表：sheet.py <图目录> <输出> <列数> <一格宽> 名字…
import sys,os
from PIL import Image
d,out,n,w=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]); names=sys.argv[5:]
ims=[Image.open(f'{d}/{x}.png').convert('RGB') for x in names]; h=max(round(i.height*w/i.width) for i in ims)
o=Image.new('RGB',(n*w+(n-1)*8,-(-len(ims)//n)*(h+8)-8),(24,24,24))
for k,i in enumerate(ims): o.paste(i.resize((w,round(i.height*w/i.width)),Image.LANCZOS),(k%n*(w+8),k//n*(h+8)))
o.save(out,quality=86)
