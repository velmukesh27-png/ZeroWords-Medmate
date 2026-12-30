"""ClaimSense, devanxh, CC BY 4.0. Render a fixed unseen synthetic English sample locally."""
import json, random, collections
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageFilter
root=Path('.workflows')
import sys
holdout='--fresh' in sys.argv
other='--mixed' in sys.argv
out=root/'mixed' if other else root/('fresh' if holdout else 'bills')
out.mkdir(exist_ok=True)
def load(split):
    return [x for s in (root/(split+'.jsonl')).read_text(encoding='utf8').splitlines() if s.strip() and (x:=json.loads(s)).get('document_type')=='pharmacy_bill' and x['language']=='en']
data=load('test_original')+load('test_hard')+random.Random(8621).sample(load('train'),100)
if holdout or other:
    seen={x['document'] for x in data}
    pool={x['document']:x for x in load('train') if x['document'] not in seen}
    data=random.Random(224).sample(list(pool.values()),104)
if other:
    seen.update(x['document'] for x in data)
    data=random.Random(785).sample([v for k,v in pool.items() if k not in seen],104)
assert len(data)==104
font=ImageFont.truetype('consola.ttf',25)
for n,x in enumerate(data):
    if other: font=ImageFont.truetype(['tahoma.ttf','segoeui.ttf','georgia.ttf','calibrib.ttf'][(n//2)%4],25)
    lines=x['document'].expandtabs().splitlines()
    w=int(max(font.getlength(t) for t in lines))+80
    image=Image.new('L',(w,len(lines)*35+74),255)
    draw=ImageDraw.Draw(image)
    for i,t in enumerate(lines):draw.text((40,35+35*i),t,font=font,fill=18)
    if n%2:
        image=image.resize((int(w*.75),int(image.height*.75))).rotate(1.35,resample=Image.Resampling.BICUBIC,expand=True,fillcolor=255).filter(ImageFilter.GaussianBlur(.65))
    image.save(out/f'{n}.jpg',quality=65 if n%2 else 94)
(out/'labels.json').write_text(json.dumps(data))
print(len(data),collections.Counter(i['category'] for x in data for i in x['label']['line_items']))
