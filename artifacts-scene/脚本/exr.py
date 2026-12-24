import bpy,numpy as np
def rd(p):
    im=bpy.data.images.load(__import__('os').path.abspath(p),check_existing=False);im.colorspace_settings.name='Non-Color';a=np.empty(im.size[0]*im.size[1]*im.channels,'f4');im.pixels.foreach_get(a);return a.reshape(im.size[1],im.size[0],-1)[::-1,:,:3].copy()
