"""python3 pad.py <site/pet 目录>：把六张 480×508 的动作图原样垫成 560 一格，只用来验补丁里宽格子那条路的位置。不是新图。"""
import sys
from PIL import Image
for k in 'talk walk walkr walks sniff cheer'.split():
    p=f'{sys.argv[1]}/{k}.webp'; im=Image.open(p).convert('RGBA'); assert im.width==3840,p; r=im.height//508; o=Image.new('RGBA',(4480,560*r))
    for i in range(8*r): x,y=i%8,i//8; o.paste(im.crop((x*480,y*508,x*480+480,y*508+508)),(x*560+40,y*560+26))
    o.save(p,lossless=True,exact=True,method=0)
