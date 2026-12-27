import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import m from 'mupdf'
import {convert,inspect} from '../src/core.mjs'
import {textObjects} from '../src/operators.mjs'
import {paper} from '../scripts/complex.mjs'

const font=readFileSync('assets/MaShanZheng-Regular.ttf')
const engine='object'
function fixture(content){
  const d=new m.PDFDocument()
  const F=d.addSimpleFont(new m.Font('Helvetica'))
  d.insertPage(-1,d.addPage([0,0,300,300],0,{Font:{F,Caligura0:F}},content))
  d.setMetaData('info:Title','Notebook')
  return d
}
test('marked content, source resources, escaped literals and non-target operators survive local rewrite',()=>{
  const prefix='% BT (trap) ET\nq 0.31 0.22 0.50 rg 10 10 80 20 re f Q\n/P <</MCID 0>> BDC\nBT /F 14 Tf 20 200 Td '
  const suffix=' ET\nEMC\n% tail'
  const d=fixture(prefix+'[(A\\(B\\)) 0 <2043>] TJ'+suffix)
  const root=d.getTrailer().get('Root')
  root.put('MarkInfo',{Marked:true})
  root.put('StructTreeRoot',d.addObject({Type:'StructTreeRoot',K:[]}))
  const source=d.saveToBuffer('compress').asUint8Array().slice()
  const {report,pdf}=convert(source,{font,engine})
  assert.equal(report.engine,engine)
  assert.equal(report.objects.shows,1)
  const out=new m.PDFDocument(pdf),p=out.loadPage(0).getObject()
  const stream=p.get('Contents').readStream().asString()
  assert.ok(stream.startsWith(prefix)&&stream.endsWith(suffix))
  assert.equal(out.getMetaData('info:Title'),'Notebook')
  assert.equal(p.get('Resources','Font','Caligura0').asIndirect(),p.get('Resources','Font','F').asIndirect())
  assert.ok(p.get('Resources','Font','Caligura1','ToUnicode').isStream())
  assert.ok(out.getTrailer().get('Root','StructTreeRoot').isDictionary())
  assert.equal(inspect(pdf).pages[0].value,'A(B) C')
})
test('object profile retains a whole formula and rejects unparsed content',()=>{
  const {pdf,report}=convert(paper(),{font,engine})
  assert.equal(report.protected,7)
  const p=new m.PDFDocument(pdf).loadPage(0).getObject()
  assert.match(p.get('Contents').readStream().asString(),/\(E = mc2\) Tj/)
  const fixture2=fixture('BT /F 12 Tf 1 Tc 20 200 Td (ABC) Tj ET')
  assert.throws(()=>convert(fixture2.saveToBuffer('').asUint8Array().slice(),{font,engine}),/Stateful/)
  assert.throws(()=>textObjects(new TextEncoder().encode('BI /W 1 ID x EI'),p),/Stateful/)
  assert.throws(()=>textObjects(new TextEncoder().encode('(oops'),p),/Unclosed/)
})
