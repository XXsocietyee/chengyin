import sys
from PIL import Image
out,*f=sys.argv[1:]; q=int(__import__('os').environ.get('Q','88')); ims=[Image.open(x).convert('RGB') for x in f]; h=max(i.height for i in ims); w=sum(i.width for i in ims)+8*(len(ims)-1); s=Image.new('RGB',(w,h),'#888'); x=0
for i in ims: s.paste(i,(x,0)); x+=i.width+8
s.save(out,quality=q)
