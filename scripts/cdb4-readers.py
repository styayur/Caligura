"""Independently reopen the PDF pairs from cdb4.mjs. Keep all whitespace differences."""
import json
import sys
from pathlib import Path
import pypdfium2 as pdfium
import pypdf

def read(path):
    with pdfium.PdfDocument(path) as doc:
        text=[p.get_textpage().get_text_bounded() for p in doc]
        sizes=[p.get_size() for p in doc]
        first=doc[0].render(scale=.75)
        rendered=(first.width,first.height)
        first.close()
    other=[p.extract_text() for p in pypdf.PdfReader(path).pages]
    return dict(pdfium=text,pypdf=other,sizes=sizes,rendered=rendered)

def joined(values):
    return [''.join(s.split()) for s in values]

for version in sys.argv[1:]:
    output=Path('out/metamorphosis')
    data=json.loads((output/('cdb4-'+version+'.json')).read_text())
    corpus=Path('.work/cdb4')/version
    rows=[]
    for job in data['rows']:
        if 'glyphOrder' not in job:
            continue
        row=dict(id=job['id'],group=job['group'])
        try:
            a,b=[read(corpus/(row['id']+suffix)) for suffix in ('.in.pdf','.out.pdf')]
            row['sizes']=a['sizes']==b['sizes']
            row['firstRenderSize']=a['rendered']==b['rendered']
            for k in ('pdfium','pypdf'):
                row[k]=dict(exact=a[k]==b[k],nonWhitespace=joined(a[k])==joined(b[k]))
        except Exception as e:
            row['error']=str(e)
        rows.append(row)
    (output/('reader-'+version+'.json')).write_text(json.dumps(rows,indent=2))
    for engine in ('pdfium','pypdf'):
        print(version,engine,len(rows),'exact',sum(r.get(engine,{}).get('exact',False) for r in rows),
              'nonWhitespace mismatch',[r['id'] for r in rows if not r.get(engine,{}).get('nonWhitespace')])
