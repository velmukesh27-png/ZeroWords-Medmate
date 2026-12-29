"""Build staff reference snapshot. Quarantine incomplete, conflicting and malformed data."""
import ast,csv,hashlib,io,json,re,zipfile,gzip
from collections import Counter,defaultdict
from pathlib import Path
root=Path(".workflows")
archive=root/"indian-products.zip"
assert hashlib.sha256(archive.read_bytes()).hexdigest()=="b0b43141e44452aadedff8c98787929227a424ca22c2de1b6798fd573ccd526a"
seen=set()
groups=defaultdict(dict)
audit=Counter()
def clean(x):
    s=" ".join(x.split())
    if not s or s.lower() in ('na','n/a','none','not available','nan','unknown','-','null','other') or len(s)>200 or '<' in s or '>' in s:raise ValueError()
    return s
with zipfile.ZipFile(archive) as z:
    for a in csv.DictReader(io.TextIOWrapper(z.open('indian_pharmaceutical_products_clean.csv'),encoding="utf8")):
        if a['is_discontinued']!='False':
            audit['discontinued_or_unknown']+=1
            continue
        try:
            id=int(a['product_id'])
            if id<=0 or id in seen:raise ValueError()
            seen.add(id)
            brand,maker,form=map(clean,(a['brand_name'],a['manufacturer'],a['dosage_form']))
            raw=ast.literal_eval(a['active_ingredients'])
            if not isinstance(raw,list) or not 1<=len(raw)==int(a['num_active_ingredients'])<=24:raise ValueError()
            parts=[(clean(i['name']),clean(i['strength'])) for i in raw]
            if parts[0]!=(clean(a['primary_ingredient']),clean(a['primary_strength'])):raise ValueError()
            if any(not re.search('[a-zA-Z]',n) or not re.search('[a-zA-Z%µμ]',s) or not re.search('[1-9]',s) for n,s in parts):raise ValueError()
            if len({n.lower() for n,s in parts})!=len(parts):raise ValueError()
        except (KeyError,AttributeError,TypeError,SyntaxError,ValueError):
            audit['incomplete_or_inconsistent']+=1
            continue
        group=groups[(brand.lower(),maker.lower(),form.lower())]
        key=tuple(sorted((n.lower(),s.lower()) for n,s in parts))
        if key in group:audit['duplicate_presentations']+=1
        else:group[key]=[brand,maker,form," + ".join(n+" "+s for n,s in parts),id]
rows=[]
for k,g in groups.items():
    if len(g)>1:audit['conflicting_formulations']+=len(g)
    else:rows.extend(g.values())
rows.sort(key=lambda x:(x[0].lower(),x[1].lower()))
audit['searchable']=len(rows)
assert sum(audit.values())==253973
assert all(any(x[0]==n for x in rows) for n in ['Dolo 650 Tablet','PAN 20 Tablet','Pan-D Capsule PR'])
for n in ['Meftal 250mg Tablet DT','Meftal 250 Tablet']:
    print(n,any(x[0]==n for x in rows))
payload=json.dumps(rows,ensure_ascii=False,separators=(',',':')).encode()
compressed=gzip.compress(payload,compresslevel=6,mtime=0)
(root/'products.json.gz').write_bytes(compressed)
print(audit,len(compressed),hashlib.sha256(compressed).hexdigest())
(root/'india-summary.json').write_text(json.dumps(audit,indent=2))
