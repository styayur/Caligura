import {native,fixed,capabilities} from './adapters.mjs'
import {inspect,version} from '../src/core.mjs'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
const path='evidence/'+version
mkdirSync(path,{recursive:true})
mkdirSync('.work',{recursive:true})
const run=spawnSync(process.env.CALIGURA_PYTHON||'python',['-I','scripts/books.py'])
if(run.status)throw Error('Book generator failed')
const inputs={
  docx:'paper',odt:'paper',pptx:'deck',odp:'deck',xlsx:'data',ods:'data',
  html:'<html><body><p>Spring census</p></body></html>',
  svg:'<svg width="400" height="100" xmlns="http://www.w3.org/2000/svg"><text x="20" y="40">Spring census</text></svg>',
  epub:'book',md:'# Spring census',txt:'Spring census'
}
const rows=[]
for(const [format,value] of Object.entries(inputs)){
  const started=performance.now()
  const office=capabilities[format]==='office'
  const family=office?'Liberation Serif':'Source Serif 4'
  const row={format,family,accepted:false}
  try{
    const bytes=format==='epub'?readFileSync('.work/field.epub'):office&&format!=='svg'?
      readFileSync('.work/office/'+value+'.'+format):Buffer.from(value)
    const file=native(bytes,format,family)
    Object.assign(row,{native:file.extension,changes:file.report.mappingCount})
    const printed=fixed(bytes,format,{family,office:process.env.CALIGURA_OFFICE,font:readFileSync('assets/SourceSerif4-Regular.otf')})
    if(office&&format!=='svg'){
      const dir='.work/printfiles/'+format
      mkdirSync(dir,{recursive:true})
      writeFileSync(dir+'/'+value+'.pdf',printed.bytes)
    }
    const result=inspect(printed.bytes)
    const text=result.pages.map(p=>p.value).join(' ')
    Object.assign(row,{pages:result.pages.length,extracted:text,
      targetFound:printed.report.targetFound??(printed.report.layout.changed>0),
      accepted:text.includes('Spring census')&&(!['ods','xlsx'].includes(format)||text.includes('92'))})
    if(!row.targetFound)row.accepted=false
  }catch(error){row.error=error.message}
  row.elapsedMs=performance.now()-started
  console.log(format,row.accepted,row.error??row.extracted)
  rows.push(row)
  writeFileSync(path+'/formats.json',JSON.stringify(rows,null,2)+'\n')
}
if(rows.some(row=>!row.accepted))process.exitCode=1
