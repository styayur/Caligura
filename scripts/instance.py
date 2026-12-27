"""Create a new static instance of a trusted, licensed TrueType variable font."""
import argparse
import hashlib
import io
import json
import math
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('source',type=Path)
parser.add_argument('destination',type=Path)
parser.add_argument('axes',help='JSON object mapping axis tags to coordinates')
parser.add_argument('--rights-confirmed',action='store_true',required=True)
args=parser.parse_args()
limit=24*1024**2
if args.source.stat().st_size>limit or args.destination.suffix.lower()!='.ttf':
    parser.error('Expected a trusted font up to 24 MiB and a new .ttf path')
data=args.source.read_bytes()
font=TTFont(io.BytesIO(data))
if 'gvar' not in font or 'glyf' not in font or 'fvar' not in font or font['OS/2'].fsType not in (0,8):
    parser.error('Expected embeddable TrueType variations')
axes={a.axisTag:a for a in font['fvar'].axes}
chosen=json.loads(args.axes)
if not isinstance(chosen,dict) or not chosen or set(chosen)-set(axes):
    parser.error('Choose axes from '+', '.join(axes))
coords={tag:chosen.get(tag,a.defaultValue) for tag,a in axes.items()}
for tag,v in coords.items():
    axis=axes[tag]
    if type(v) not in (float,int) or not math.isfinite(v) or not axis.minValue<=v<=axis.maxValue:
        parser.error('Invalid axis coordinate '+tag)
result=instantiateVariableFont(font,coords,inplace=False)
identifier=hashlib.sha256(data+json.dumps(coords,sort_keys=True).encode()).hexdigest()[:12]
family='Caligura Study '+identifier
# Keep copyright, attribution and licence records. Avoid inheriting reserved family names.
names=result['name']
for n in (1,2,3,4,6,16,17,21,22,25):
    names.removeNames(nameID=n)
for n,s in [(1,family),(2,'Regular'),(3,family),(4,family),(6,family.replace(' ',''))]:
    names.setName(s,n,3,1,0x409)
buffer=io.BytesIO()
result.save(buffer)
out=buffer.getvalue()
if len(out)>limit or 'fvar' in TTFont(io.BytesIO(out)):
    parser.error('Static instance validation failed')
with args.destination.open('xb') as handle:
    handle.write(out)
print(json.dumps(dict(family=family,coordinates=coords,source=hashlib.sha256(data).hexdigest(),
                      output=hashlib.sha256(out).hexdigest())))
