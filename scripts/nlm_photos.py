"""Read the NLM archive tail, check paths and CRCs, create staff thumbnails."""
from pathlib import Path
import io, zipfile, csv, json, cv2, numpy as np
class Tail(io.BytesIO):
 def __init__(self,b,length):
  super().__init__(b)
  self.off=length-len(b)
 def seek(self,x,w=0):return super().seek(x-self.off if w==0 else x,w)+self.off
 def tell(self):return super().tell()+self.off

dest=Path(".workflows/nlm")
dest.mkdir(exist_ok=True)
cv2.setNumThreads(1)
blob=Path(".workflows/rximage.part").read_bytes()
if len(blob)!=7344200543-7081499359:
    raise ValueError("Expected NLM rximage.zip byte range 7081499359-7344200542")
with zipfile.ZipFile(Tail(blob,7344200543)) as z:
    rows=list(csv.DictReader(io.StringIO(z.read("table.csv").decode())))
    assert len(rows)==4392
    rows=sorted((r for r in rows if r["name"].strip()),key=lambda r:r["name"].lower())
    assert len(rows)==4332
    index=[]
    for i,r in enumerate(rows):
        if not i%64:
            sheet=np.full((8*240,8*300,3),255,np.uint8)
        path=r["RXNAV 300"]
        assert path=="image/images/gallery/300/"+r["rxnavImageFileName"]
        assert r["rxnavImageFileName"].startswith(r["ndc11"]+"_")
        im=cv2.imdecode(np.frombuffer(z.read(path),np.uint8),cv2.IMREAD_COLOR)
        if im is None: raise ValueError(path)
        h,w=im.shape[:2]
        scale=min(300/w,240/h)
        a,b=round(w*scale),round(h*scale)
        x=i%8*300+(300-a)//2
        y=i%64//8*240+(240-b)//2
        sheet[y:y+b,x:x+a]=cv2.resize(im,(a,b),interpolation=cv2.INTER_AREA)
        index.append([r["name"],r["ndc11"],r["rxcui"],r["rxnavImageFileName"]])
        if i%64==63 or i==len(rows)-1:
            if not cv2.imwrite(str(dest/f"{i//64}.webp"),sheet,[cv2.IMWRITE_WEBP_QUALITY,87]):
                raise IOError(i)
    (dest/"index.json").write_text(json.dumps(index),encoding="utf8")
    print(len(index),len(set(x[1] for x in index)),len(set(x[3] for x in index)))
