# 并排和两张局部：python deliver.py <目录> <带影子的exr> <输出目录>
import sys,cv2,numpy as np; from grade import develop; from comp import over; from PIL import Image,ImageDraw,ImageFont
S,a,O,FT=sys.argv[1:5]; o=develop(S,a,amp=.005); u=lambda i:np.clip(i*255,0,255).round().astype('u1'); sv=lambda n,i:Image.fromarray(i).save(f'{O}/{n}',quality=93,subsampling=0)
m=u(over(S,o,2.)); now=cv2.imread(S+'/old/now.png')[...,:3][...,::-1]; c=np.full((1734+64,780*2+24,3),24,'u1'); c[:1734,:780]=now; c[:1734,804:]=m
im=Image.fromarray(c); d=ImageDraw.Draw(im); f=ImageFont.truetype(FT,28); d.text((20,1748),'现在',font=f,fill=(220,220,220)); d.text((824,1748),'新的（骰子待换）',font=f,fill=(220,220,220)); sv('并排.jpg',np.array(im))
p=u(over(S,o,1220/390)); sv('局部-近.jpg',p[1812:2712,160:1060]); sv('局部-远.jpg',p[380:1280,320:1220]); Image.fromarray(np.hstack([p[1812:2712,160:1060],p[380:1280,320:1220]])).save(S+'/v.jpg',quality=93)
