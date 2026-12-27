import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {convert,version} from '../src/core.mjs'
import {specimen} from './specimen.mjs'
import {paper} from './complex.mjs'

const font=readFileSync('assets/MaShanZheng-Regular.ttf')
const output='out/metamorphosis'
mkdirSync(output,{recursive:true})
const rows=[]
for(const [name,bytes] of [['bilingual',specimen()],['paper',paper()],['rotated',paper(90)],['booklet',specimen(10)]]){
  for(const engine of ['object','replay']){
    const trials=[]
    for(let i=0;i<4;i++){
      const start=performance.now()
      const {pdf,report}=convert(bytes,{font,engine})
      const elapsed=performance.now()-start
      if(i)trials.push(elapsed)
      if(i===3){
        rows.push({name,engine,medianMs:trials.sort((a,b)=>a-b)[1],bytes:pdf.length,
          retainedStreamBytes:report.objects?.untouchedBytes??null,shift:Math.max(...report.fidelity.map(p=>p.maxShift)),
          collisions:report.fidelity.reduce((n,p)=>n+p.collisions,0),nonTextChanges:report.fidelity.reduce((n,p)=>n+p.nonTextChanged,0)})
      }
    }
  }
}
console.table(rows)
writeFileSync(output+'/engines.json',JSON.stringify({version,rows,node:process.version},null,2))
