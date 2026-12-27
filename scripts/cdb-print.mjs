// Convert real browser and LibreOffice output in the CLI, then use two independent parsers.
import {chromium} from 'playwright'
import {mkdirSync,readFileSync,writeFileSync,mkdtempSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {version} from '../src/core.mjs'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const output='evidence/'+version+'/print'
mkdirSync(output,{recursive:true})
mkdirSync('.work',{recursive:true})
const work=mkdtempSync('.work/printed-')
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
const notes={version,chromium:browser.version(),cases:[]}
try{
  const page=await browser.newPage()
  for(const [name,font] of [['manual','KleeOne-Regular.ttf'],['cff-print','SourceSerif4-Regular.otf']]){
    const data=readFileSync('assets/'+font).toString('base64')
    const format=font.slice(-3)
    await page.setContent('<!doctype html><meta charset="utf-8"><style>@font-face{font-family:book;src:url(data:font/'+format+';base64,'+data+')}body{font:12pt/1.45 book;white-space:pre-wrap;font-variant-ligatures:none}</style>')
    await page.evaluate(text=>{document.body.textContent=text;return document.fonts.ready.then(()=>{})},readFileSync('docs/CDB.md','utf8'))
    await page.pdf({path:join(output,name+'.pdf'),format:'A4',margin:{top:'22mm',bottom:'23mm',left:'22mm',right:'22mm'},tagged:false})
  }
}finally{await browser.close()}

function trial(name,source,font){
  const dest=join(work,name+'.pdf')
  const args=['cli.mjs',source,dest,...(font?['assets/'+font]:[]),'--optical']
  const cli=spawnSync(process.execPath,args,{encoding:'utf8',timeout:100000})
  if(cli.status!==0){
    const reason=JSON.parse(cli.stderr.trim().split('\n').at(-1)).error
    assert.ok(name==='cff-print'&&/type 3 fonts/i.test(reason),reason)
    notes.cases.push({name,reason,status:'unsupported'})
    return
  }
  const report=JSON.parse(cli.stdout)
  const readers=spawnSync(process.env.CALIGURA_PYTHON||'python',['-I','scripts/cdb-readers.py',source,dest],{encoding:'utf8',timeout:30000})
  assert.equal(readers.status,0,readers.stderr)
  const result=JSON.parse(readers.stdout)
  assert.ok(result.pypdf.exact && result.pdfium.nonWhitespace)
  if(!['xlsx','ods'].includes(name))assert.ok(result.pdfium.exact)
  assert.ok(report.fidelity.every(p=>!p.overflow&&p.maxShift<=0.05&&!p.nonTextChanged))
  const status=report.review||!result.pdfium.exact?'review':'pass'
  notes.cases.push({name,status,report,...result})
  if(name==='manual'){
    assert.equal(status,'pass')
    writeFileSync(join(output,'converted.pdf'),readFileSync(dest))
  }
}
trial('manual',join(output,'manual.pdf'),'SourceSerif4-Regular.otf')
trial('cff-print',join(output,'cff-print.pdf'))
if(process.argv.includes('--office')){
  for(const [format,name] of Object.entries({docx:'paper',odt:'paper',pptx:'deck',odp:'deck',xlsx:'data',ods:'data'}))
    trial(format,join('.work/printfiles',format,name+'.pdf'))
}
writeFileSync(join(output,'readers.json'),JSON.stringify(notes,null,2)+'\n')
for(const {name,status,reason,report} of notes.cases)console.log(name,status,reason??report.changed)
