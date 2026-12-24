"""python 交付.py <现在.png> <新.png 390 宽两倍> <新-手机.png 1220 宽> <出图目录>"""
import sys; from PIL import Image
a, b, c, O = sys.argv[1:]; a, b, c = [Image.open(p).convert('RGB') for p in (a, b, c)]
o = Image.new('RGB', (a.width * 2 + 24, a.height), (128, 128, 128)); o.paste(a, (0, 0)); o.paste(b, (a.width + 24, 0)); o.save(O + '/并排.jpg', quality=92, subsampling=0)
print(c.size); c.crop((160, 1790, 1060, 2690)).save(O + '/局部-近.jpg', quality=93, subsampling=0); c.crop((320, 470, 1220, 1370)).save(O + '/局部-远.jpg', quality=93, subsampling=0)
