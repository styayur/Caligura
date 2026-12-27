import {writeFileSync,mkdirSync,readFileSync} from 'node:fs'
import {localOcr} from './scan-cli.mjs'
import {scanFixture,words} from './scan-fixture.mjs'
import {recognize,redraw,version} from '../src/core.mjs'

const path='evidence/'+version+'/scans'
mkdirSync(path,{recursive:true})
const font=readFileSync('assets/MaShanZheng-Regular.ttf')
const real=process.argv.includes('--windows')
function edits(x,y){
  const d=Array.from({length:x.length+1},(_,i)=>i)
  for(const c of y){
    let prev=d[0]++
    for(let i=1;i<d.length;i++){
      const old=d[i]
      d[i]=Math.min(old+1,d[i-1]+1,prev+Number(x[i-1]!==c))
      prev=old
    }
  }
  return d.at(-1)
}
const rows=[]
for(const format of ['png','jpeg','tiff','pdf']){
  const source=scanFixture(format)
  writeFileSync(path+'/spring.'+format,source)
  const start=performance.now()
  const draft=await recognize(source,format,real?png=>localOcr(png):words)
  const page=draft.pages[0]
  const ocr=page.words.map(w=>w.text).join(' ')
  const truth='Spring rain'
  const cer=real?edits(truth,ocr)/truth.length:null
  writeFileSync(path+'/draft-'+format+'.json',JSON.stringify(draft,null,2))
  // Only the synthetic benchmark can replace draft boxes with known ground truth.
  page.words=words()
  for(const word of page.words){
    word.reviewed=true
    word.box=word.box.map((v,i)=>Math.round(v*(i%2?page.height/200:page.width/640)))
  }
  const {report}=await redraw(source,draft,font)
  const accepted=!report.outsideChanged&&report.words===2&&(!real||cer<=0.1)
  rows.push({format,cer,engine:real?'Windows.Media.Ocr en-US':'box fixture only',truth,ocr:real?ocr:null,accepted,...report,elapsedMs:performance.now()-start})
  console.log(format,cer,accepted,report.outsidePixels)
}
writeFileSync(path+'/v2.json',JSON.stringify(rows,null,2)+'\n')
if(rows.some(r=>!r.accepted))process.exitCode=1
