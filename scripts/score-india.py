"""Presence metrics, not clinical accuracy. Never export any source text."""
from pathlib import Path
import duckdb,json,re
root=Path('.workflows')
work=root/'india-local'
med=duckdb.sql("select medicines from read_parquet('.workflows/india100.parquet')").fetchall()
def norm(t):
    return ' '.join(re.findall('[a-z0-9]+',t.lower()))
truth=[{norm(s) for s in (m or '').split(',') if norm(s)} for m, in med]
def words(t):
    return {s.split()[0] for s in t if len(s.split()[0])>=4 and s.split()[0].isalpha()}
report={"labelled_pages":sum(map(bool,truth))}
for name in ('reader','tesseract','layout','extracted','originalFiltered'):
    if not (work/(name+'.json')).exists():continue
    pred=json.loads((work/(name+'.json')).read_text(encoding="utf8"))
    assert len(truth)==len(pred)==100
    stats=[]
    for labels,lines in zip(truth,pred):
        s=' '+norm(' '.join(lines))+' '
        hits={l for l in labels if ' '+l+' ' in s}
        first=words(labels)
        matched=first.intersection(s.split())
        stems={re.sub(r" (tab|syr|cap|syp|inj|gel|pwd|mdi|susp|oint|drops|neb)$","",v) for v in labels}
        stems={v for v in stems if len(v)>=3}
        by_line=[' '+norm(line)+' ' for line in lines]
        stats.append([sum(any(' '+l+' ' in line for line in by_line) for l in labels),sum(any(' '+l+' ' in line for line in by_line) for l in stems),len(stems),sum(" "+l+" " in s for l in stems),len(labels),len(hits),len(first),len(matched),int(bool(hits)),int(bool(labels) and hits==labels),int(bool(matched))])
    report[name]=dict(zip(('line_full','line_stem','stems','stem_hits','labels','label_hits','first_tokens','first_hits','pages_any','pages_all','pages_first'),map(sum,zip(*stats))))
print(report)
(root/'india-metrics.json').write_text(json.dumps(report,indent=2))
