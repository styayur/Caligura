import m from 'mupdf'
import {run,version,inspect} from 'caligura/v1'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

// An original classroom exercise with merged table headings and a worked example.
function lesson(){
  const d=new m.PDFDocument()
  const F=d.addSimpleFont(new m.Font('Times-Roman'))
  const C=d.addSimpleFont(new m.Font('Courier'))
  for(let i=0;i<2;i++){
    const ops=['0.15 0.3 0.18 rg']
    const line=(x,y,t,size=12,key='F')=>ops.push('BT /'+key+' '+size+' Tf '+x+' '+y+' Td ('+t+') Tj ET')
    line(42,750,'EARTH SCIENCE     /     WORKBOOK      3',10)
    line(42,686,i?'Checking your answer':'Reading a rain gauge',26)
    line(42,639,i?'The sum is independent of the order of the readings.':'Add the rainfall recorded at each station. Which station was wetter?')
    ops.push('0.25 0.4 0.26 RG 0.55 w 42 378 500 192 re S')
    for(const y of [538,506,474,442,410])ops.push('42 '+y+' m 542 '+y+' l S')
    for(const x of [167,292,417])ops.push(x+' 378 m '+x+(x===292?' 538':' 570')+' l S')
    line(55,549,'Station')
    line(181,549,'Precipitation in mm')
    line(431,549,'Total')
    const rows=[['Site','Morning','Evening','Daily'],['North','11','18',i?'29':'?'],
      ['East','16','10',i?'26':'?'],['South','13','19',i?'32':'?'],['West','21','14',i?'35':'?']]
    rows.forEach((r,n)=>r.forEach((v,c)=>line(55+125*c,517-32*n,v)))
    line(42,333,i?'West = 21 + 14 = 35':'Total = Morning + Evening',14)
    line(42,273,'total_mm = am_mm + pm_mm',11,'C')
    line(42,215,i?'The west station recorded 35 mm.':'Check the unit before you compare the four totals.')
    line(42,55,'Field measurements     /     Lesson 3',9)
    line(514,55,String(i+1),9)
    d.insertPage(-1,d.addPage([0,0,590,790],0,{Font:{F,C}},ops.join('\n')))
  }
  const bytes=d.saveToBuffer('compress').asUint8Array().slice()
  d.destroy()
  return bytes
}
const dir='evidence/'+version+'/lesson'
mkdirSync(dir,{recursive:true})
const bytes=lesson(),font=readFileSync('assets/SourceSerif4-Regular.otf')
writeFileSync(dir+'/workbook.pdf',bytes)
const runs=[]
for(const mode of ['strict','adaptive','recompose']){
  const start=performance.now()
  const job=await run({bytes,options:{font,mode,optical:true}})
  const {report:r}=job
  assert.deepEqual(inspect(bytes).pages.map(p=>p.value),inspect(job.bytes).pages.map(p=>p.value))
  const accepted=r.pages===2&&!r.missing.length&&r.protected>0&&r.fidelity.every(p=>
    p.tables>=1&&p.formulas>=1&&!p.nonTextChanged&&!p.overflow&&p.collisions<=5)
  console.log(mode,accepted,r.fidelity.map(p=>[p.tables,p.formulas,p.collisions,p.overflow,p.maxShift]))
  runs.push({accepted,elapsedMs:performance.now()-start,report:r})
  writeFileSync(dir+'/results.json',JSON.stringify(runs,null,2)+'\n')
  if(!accepted)process.exitCode=1
}
