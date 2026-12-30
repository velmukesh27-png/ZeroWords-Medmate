"""Generate compact numerical OCR features. Run with Pillow on Windows."""
from PIL import Image, ImageFont, ImageDraw
import json
templates=[]
for font in ['arial','consola','cour','calibri','times','verdana']:
    for size in [18,25]:
        f=ImageFont.truetype(font+'.ttf',size)
        for n in range(10):
            a=Image.new('L',(50,50))
            ImageDraw.Draw(a).text((3,2),str(n),font=f,fill=255)
            b=a.point(lambda v:255 if v>=105 else 0)
            b=b.crop(b.getbbox())
            w,h=b.size
            templates.append([n,round(w/h,3),''.join('1' if b.getpixel((int((x+.5)*w/12),int((y+.5)*h/16))) else '0' for y in range(16) for x in range(12))])
open('src/digit-features.json','w').write(json.dumps(templates))
