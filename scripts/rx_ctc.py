"""RxHandBD V3 crop-only character model. No external calls."""
from pathlib import Path
import csv, json, itertools, time, sys
import numpy as np
import cv2
import torch
from torch import nn

torch.manual_seed(872)
torch.set_num_threads(4)
cv2.setNumThreads(1)
rng = np.random.default_rng(872)
base = Path(".workflows/rxhand")
out = Path(".workflows/ctc")
out.mkdir(exist_ok=True, parents=True)


def crop(path):
    im = 255 - (path if isinstance(path, np.ndarray) else cv2.imread(str(path), 0))
    _, ids, stats, _ = cv2.connectedComponentsWithStats((im > 72).astype("uint8"))
    keep = stats[:, 4] >= max(4, (im > 72).sum()*.003)
    keep[0] = False
    x,y,w,h = cv2.boundingRect(keep[ids].astype("uint8"))
    if w*h == 0:
        raise ValueError("Empty crop")
    resized = cv2.resize(im[y:y+h,x:x+w], (116,26), interpolation=cv2.INTER_AREA)
    return np.pad(resized, ((3,3),(6,6)))


def block(a,b,stride):
    return nn.Sequential(nn.Conv2d(a,b,3,stride,1,bias=False), nn.BatchNorm2d(b), nn.SiLU())


class Reader(nn.Module):
    def __init__(self,n):
        super().__init__()
        self.conv=nn.Sequential(block(1,16,2),block(16,32,2),block(32,48,(2,1)),
                                block(48,64,1),block(64,96,(2,1)),block(96,96,(2,1)))
        self.context=nn.GRU(96,64,batch_first=True,bidirectional=True)
        self.output=nn.Sequential(nn.Dropout(.15),nn.Linear(128,n))

    def forward(self,x):
        z=self.conv(x[:,None].float()/255).squeeze(2).transpose(1,2)
        return self.output(self.context(z)[0])


def decode(pred,chars):
    return ["".join(chars[k] for k,_ in itertools.groupby(row) if k) for row in pred.argmax(2).tolist()]


def train(epochs):
    rows=json.loads((base/"rows.json").read_text())
    data=[(f,s.strip().lower()) for f,s,g in rows if g=="Train"]
    assert len(data)==4463
    chars=[""]+sorted(set("".join(s for f,s in data)))
    imgs=np.stack([crop(base/f) for f,s in data])
    target=nn.utils.rnn.pad_sequence([torch.tensor([chars.index(c) for c in s]) for f,s in data],batch_first=True)
    lengths=(target!=0).sum(1)
    model=Reader(len(chars))
    opt=torch.optim.AdamW(model.parameters(),lr=.003)
    schedule=torch.optim.lr_scheduler.CosineAnnealingLR(opt,epochs,eta_min=.0003)
    start=time.time()
    for epoch in range(epochs):
        model.train()
        losses=[]
        for idx in np.array_split(rng.permutation(len(data)),60):
            batch=imgs[idx].copy()
            for a in batch:
                shift,slant,dy,dx=rng.uniform(-1,1,4)
                a[:]=cv2.warpAffine(a,np.float32([[1,slant*.19,dx*3-3*slant],[shift*.035,1,dy*1.8-shift*2.2]]),(128,32))
            logits=model(torch.from_numpy(batch))
            loss=nn.functional.ctc_loss(logits.log_softmax(2).transpose(0,1),target[idx],
                torch.full((len(idx),),logits.size(1)),lengths[idx])
            opt.zero_grad()
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(),5)
            opt.step()
            losses.append(loss.item())
        schedule.step()
        model.eval()
        with torch.no_grad():
            sample=decode(model(torch.from_numpy(imgs[:64])),chars)
        print(epoch+1,round(time.time()-start,1),round(np.mean(losses),3),
              sum(s==p for (_,s),p in zip(data,sample)),sample[:3],flush=True)
        torch.save(dict(weights=model.state_dict(),chars=chars,epoch=epoch+1),out/"temp.pt")
        (out/"temp.pt").replace(out/"reader.pt")


if __name__=="__main__":
    train(int(sys.argv[1]))
