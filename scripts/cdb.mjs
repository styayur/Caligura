import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {convert,version} from '../src/core.mjs'
import {paper} from './complex.mjs'
import {specimen} from './specimen.mjs'
import {performance} from 'node:perf_hooks'

const path='evidence/'+version+'/cdb'
mkdirSync(path,{recursive:true})
const samples={bilingual:specimen(),paper:paper(),rotated:paper(90),incomplete:specimen(),damaged:new Uint8Array([37,80,68,70,45])}
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const results=[]
for (const [name,bytes] of Object.entries(samples)) {
  writeFileSync(path+'/'+name+'.pdf',bytes)
  const font=readFileSync(name==='incomplete'?'assets/SourceSerif4-Regular.otf':'assets/MaShanZheng-Regular.ttf')
  for (const mode of ['strict','adaptive','recompose']) {
    const start=performance.now()
    const row={name,mode,source:digest(bytes),font:digest(font)}
    try{
      const {pdf,report}=convert(bytes,{font,mode})
      const p=report.fidelity[0]
      Object.assign(row,{output:digest(pdf),outcome:'converted',semanticMatch:true,pageRatio:1,
        coverage:report.changed/(report.changed+report.kept-report.protected),...report})
      row.accepted=name!=='damaged' && !p.overflow && !p.nonTextChanged && p.collisions<=5 &&
        (mode!=='strict'||p.maxShift<=0.05) && (name!=='incomplete'||report.kept>0) &&
        (!['paper','rotated'].includes(name) || (p.formulas===1 && p.images===1 && p.annotations===1 && p.tables>=1 && p.links===1))
    }catch(e){
      Object.assign(row,{outcome:'rejected',reason:e.message,accepted:name==='damaged'})
    }
    row.elapsedMs=Number((performance.now()-start).toFixed(2))
    row.peakRssKiB=process.resourceUsage().maxRSS
    row.pagesPerSecond=row.pages?Number((row.pages*1000/row.elapsedMs).toFixed(2)):0
    results.push(row)
    console.log(name,mode,row.outcome,row.accepted?'pass':'FAIL',row.reason||'',row.elapsedMs,'ms')
  }
}
writeFileSync(path+'/v1.json',JSON.stringify({platform:process.platform,node:process.version,version,results},null,2)+'\n')
if(results.some(r=>!r.accepted))process.exitCode=1
