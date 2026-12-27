"""Offline experiments. Run with the separate optional dependencies in docs/ocr-experiments.md."""
import hashlib, json, time, sys
from pathlib import Path
import numpy as np
import cv2 as cv
import kiwisolver as kiwi
from scipy.optimize import minimize
import uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.pens.boundsPen import BoundsPen
from PIL import ImageFont,ImageDraw,Image
from rectify import rectify

out=Path('out/metamorphosis')
out.mkdir(parents=True,exist_ok=True)
models=Path('.work/ocr')
results={}
def contour(font,c):
    data=TTFont(font)
    glyphs=data.getGlyphSet()
    pen=BoundsPen(glyphs)
    glyphs[data.getBestCmap()[ord(c)]].draw(pen)
    box=np.array(pen.bounds)/data['head'].unitsPerEm
    im=Image.new('L',(128,128))
    ImageDraw.Draw(im).text((10,4),c,255,font=ImageFont.truetype(str(font),96))
    mask=(np.asarray(im)>100).astype('uint8')
    sdf=cv.distanceTransform(mask,cv.DIST_L2,5)-cv.distanceTransform(1-mask,cv.DIST_L2,5)
    return box,sdf
def shape(font,text):
    buf=hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    hb.shape(hb.Font(hb.Face(font.read_bytes())),buf)
    return [g.cluster for g in buf.glyph_infos]
a=Path('assets/MaShanZheng-Regular.ttf')
b=Path('assets/KleeOne-Regular.ttf')
results['shaping']={w:shape(Path('assets/SourceSerif4-Regular.otf'),w) for w in ('office','a\u0301','fi','ffi')}
results['ink']={}
start=time.perf_counter()
for c in '山水竹林':
    x,s=contour(a,c)
    y,t=contour(b,c)
    results['ink'][c]=dict(boundsL1=float(np.abs(x-y).sum()),sdfMAE=float(np.abs(s-t).mean()))
results['inkSeconds']=time.perf_counter()-start
# Identical preferred positions, ink-separation inequalities and end points.
goal=np.array([0.,9,17,23,31,40])
width=np.array([8,6,9,8,6])
solver=kiwi.Solver()
v=[kiwi.Variable(str(i)) for i in range(len(goal))]
for i in range(len(width)):
    solver.addConstraint(v[i+1]-v[i]>=float(width[i]))
for i,x in enumerate(goal):
    solver.addConstraint((v[i]==float(x))|('required' if i in (0,len(v)-1) else 'weak'))
solver.updateVariables()
loss=lambda x:np.sum((x-goal)**2)
qp=minimize(loss,goal,constraints=[dict(type='ineq',fun=lambda x:np.diff(x)-width),
    dict(type='eq',fun=lambda x:(x[0],x[-1]-goal[-1]))])
assert qp.success
results['spacing']={}
for k,x in [('original',goal),('cassowary',np.array([n.value() for n in v])),('quadratic',qp.x)]:
    results['spacing'][k]=dict(origins=x.round(4).tolist(),squaredShift=round(float(loss(x)),5),
        violations=int(np.count_nonzero(np.diff(x)-width<-.0001)))
# Background interpolation on a known non-uniform synthetic paper field.
rng=np.random.default_rng(1415)
paper=np.clip(np.tile(np.linspace(210,248,384),(160,1))+rng.normal(0,2,(160,384)),0,255).astype(np.uint8)
mask=cv.putText(np.zeros_like(paper),'Field notes',(30,104),cv.FONT_HERSHEY_SIMPLEX,1.6,255,3)
damaged=paper.copy()
damaged[mask>0]=25
results['paper']={}
for name,repaired in [('median',np.full_like(paper,np.median(paper))),('telea',cv.inpaint(damaged,mask,3,cv.INPAINT_TELEA)),('navierStokes',cv.inpaint(damaged,mask,3,cv.INPAINT_NS))]:
    results['paper'][name]=float(np.abs(repaired.astype(float)-paper)[mask>0].mean())
img=Image.new('RGB',(640,220),'white')
p=ImageDraw.Draw(img)
for i,word in enumerate(['Spring rain','竹林小记','After the rain']):
    p.text((18,5+65*i),word,'black',font=ImageFont.truetype(str(a if i==1 else b),44))
image=np.asarray(img)
rotated=cv.warpAffine(image,cv.getRotationMatrix2D((320,110),-3,1),(640,220),borderValue=(255,255,255))
fixed,receipt=rectify(rotated)
results['deskew']=receipt
assert abs(3-receipt['angle'])<.35
_,receipt=rectify(image,[[10,5],[633,0],[637,214],[5,218]])
assert np.allclose(np.array(receipt['sourceToCopy'])@np.array(receipt['copyToSource']),np.eye(3))
results['perspective']=receipt
if '--ocr' in sys.argv:
    import onnxruntime as ort
    import yaml,tesserocr
    from PIL import Image
    import pypdfium2 as pdfium
    inventory={f.name:hashlib.sha256(f.read_bytes()).hexdigest() for f in models.iterdir() if f.suffix in ('.onnx','.yml','.traineddata')}
    results['models']=inventory
    opts=ort.SessionOptions()
    opts.log_severity_level=3
    opts.intra_op_num_threads=2
    session=ort.InferenceSession(str(models/'inference.onnx'),opts,providers=['CPUExecutionProvider'])
    labels=['']+yaml.safe_load((models/'inference.yml').read_text(encoding='utf8'))['PostProcess']['character_dict']+[' ']
    def paddle(line):
        w=round(48*line.shape[1]/line.shape[0])
        x=cv.resize(line,(w,48)).astype(np.float32)/127.5-1
        scores=session.run(None,{session.get_inputs()[0].name:x.transpose(2,0,1)[None]})[0][0]
        assert len(labels)==scores.shape[-1]
        codes=scores.argmax(1)
        return ''.join(labels[k] for j,k in enumerate(codes) if k and (not j or k!=codes[j-1])).strip()
    def cer(truth,text):
        row=list(range(len(text)+1))
        for c in truth:
            prev=row
            row=[prev[0]+1]
            for i,ch in enumerate(text):
                row.append(min(row[-1]+1,prev[i+1]+1,prev[i]+(c!=ch)))
        return row[-1]/len(truth)
    results['lines']=[]
    results['archive']=[]
    with tesserocr.PyTessBaseAPI(path=str(models),lang='eng+chi_sim',psm=tesserocr.PSM.SINGLE_LINE) as tess:
        for i,truth in enumerate(['Spring rain','竹林小记','After the rain']):
            line=image[65*i:65*i+65,:350].copy()
            tess.SetImage(Image.fromarray(line))
            for engine,read in [('Tesseract',lambda:tess.GetUTF8Text().strip()),('PP-OCRv5',lambda:paddle(line))]:
                start=time.perf_counter()
                value=read()
                results['lines'].append(dict(engine=engine,truth=truth,observed=value,cer=cer(truth,value),seconds=time.perf_counter()-start))
        tess.SetPageSegMode(tesserocr.PSM.AUTO)
        for doc in json.loads(Path('scripts/usgs.json').read_text()):
            file=Path('.work/usgs')/(doc['id']+'.pdf')
            assert hashlib.sha256(file.read_bytes()).hexdigest()==doc['sha256']
            with pdfium.PdfDocument(file) as source:
                start=time.perf_counter()
                page=source[0]
                img=page.render(scale=min(2,1800/max(page.get_size()))).to_pil().convert('RGB')
                corrected,r=rectify(np.asarray(img))
                tess.SetImage(Image.fromarray(corrected))
                text=tess.GetUTF8Text()
                results['archive'].append(dict(id=doc['id'],page=1,angle=r['angle'],draftCharacters=len(text.strip()),
                    reviewed=False,cer=None,seconds=time.perf_counter()-start))
(out/'experiments.json').write_text(json.dumps(results,indent=2),encoding='utf8')
print(json.dumps({k:v for k,v in results.items() if k in ['spacing','lines','paper','shaping']}))
