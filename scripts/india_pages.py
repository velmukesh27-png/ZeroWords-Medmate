"""Local evaluation only. Do not publish pages or OCR text."""
from rx_ctc import torch, nn, cv2, np, json, decode, Reader, crop, out
import duckdb, re, hashlib, itertools
from pathlib import Path

root=Path(".workflows")
archive=root/"india100.parquet"
assert hashlib.sha256(archive.read_bytes()).hexdigest()=="fdc7ea90e6cccf8d71e844fbbbaaa2076141c201bca325d028d85e47a5ba9d12"
pages=duckdb.sql("select image.bytes,medicines from read_parquet('.workflows/india100.parquet')").fetchall()
assert len(pages)==100
work=root/"india-local"
work.mkdir(exist_ok=True)
if __name__=="__main__":
    state=torch.load(out/"reader.pt",map_location="cpu",weights_only=True)
    chars=state["chars"]
    model=Reader(len(chars))
    model.load_state_dict(state["weights"])
    model.eval()
    outputs=[]
    for n,(blob,_) in enumerate(pages):
        image=cv2.imdecode(np.frombuffer(blob,np.uint8),0)
        h,w=image.shape
        assert cv2.imwrite(str(work/f"{n}.png"),image)
        image=cv2.resize(image,(1200,int(1200*h/w)))
        mask=cv2.adaptiveThreshold(image,255,cv2.ADAPTIVE_THRESH_GAUSSIAN_C,cv2.THRESH_BINARY_INV,43,15)
        mask=cv2.subtract(mask,cv2.morphologyEx(mask,cv2.MORPH_OPEN,np.ones((1,160),np.uint8)))
        groups=cv2.dilate(mask,np.ones((5,14),np.uint8))
        boxes=cv2.connectedComponentsWithStats(groups)[2][1:]
        inputs=[]
        for x,y,w,h,_ in sorted(boxes,key=lambda b:(b[1]//24,b[0])):
            if w<30 or h<12 or h>150 or w>640 or w<h*.65: continue
            try:inputs.append(crop(255-mask[y:y+h,x:x+w]))
            except ValueError:continue
        result=[]
        with torch.no_grad():
            for i in range(0,len(inputs),64):
                result.extend(decode(model(torch.from_numpy(np.stack(inputs[i:i+64]))),chars))
        outputs.append(result)
    (work/"reader.json").write_text(json.dumps(outputs))
    print("Processed",len(outputs),"pages",sum(map(len,outputs)),"candidate regions")
