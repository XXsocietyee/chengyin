from PIL import Image,ImageChops,ImageStat
im=Image.new('RGB',(12*165,360))
for i,l in enumerate(['star','cyber','paper','surv']):
    try:
        p=[Image.open(f'ld-{l}/{k}.png').convert('RGB') for k in 'abc']
        d=lambda x,y:round(sum(ImageStat.Stat(ImageChops.difference(x,y)).mean)/3,2)
        print(l,'a-b',d(p[0],p[1]),'a-c',d(p[0],p[2]))
        for j,x in enumerate(p): im.paste(x.resize((163,354)),((i*3+j)*165,0))
    except Exception as e: print(l,e)
im.save('ld.jpg',quality=90)
