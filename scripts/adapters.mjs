import {spawnSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import m from 'mupdf'
import {check,openPDF,bounds} from '../src/safety.mjs'
import {scanDocument} from '../src/scan.mjs'
import {convert,inspect} from '../src/core.mjs'

export const capabilities=Object.freeze({
  docx:'office',pptx:'office',xlsx:'office',odt:'office',odp:'office',ods:'office',
  epub:'flow',html:'flow',svg:'office',md:'literal',txt:'literal'
})

export function rectify(bytes,format,{corners,page=1}={}){
  const source=scanDocument(bytes,format)
  try{
    check(Number.isInteger(page)&&page>=1&&page<=source.countPages(),'Invalid scan page')
    const p=source.loadPage(page-1)
    const [, ,w,h]=p.getBounds()
    check(w*h<=bounds.pixels&&Math.max(w,h)<=10000,'Scan pixel budget')
    const pix=p.toPixmap(m.Matrix.identity,m.ColorSpace.DeviceRGB,false,false)
    const input=pix.asPNG().slice()
    pix.destroy()
    p.destroy()
    const arg=JSON.stringify(corners??null)
    check(arg.length<512,'Invalid corner selection')
    const adapter=fileURLToPath(new URL('rectify.py',import.meta.url))
    const r=spawnSync(process.env.CALIGURA_PYTHON||'python',['-I',adapter,arg],{
      input,timeout:30000,maxBuffer:bounds.bytes,windowsHide:true})
    check(r.status===0,r.error?.message||r.stderr?.toString().trim().slice(-300)||'Install numpy and opencv-python-headless')
    return {extension:'png',bytes:r.stdout,report:{page,...JSON.parse(r.stderr.toString())}}
  }finally{source.destroy()}
}

export function native(bytes,format,family) {
  return adapt(bytes,format,family,false)
}
export function semanticScene(bytes,format){
  return JSON.parse(adapt(bytes,format,'',true).bytes.toString('utf8'))
}
function adapt(bytes,format,family,inspectOnly) {
  check(Object.hasOwn(capabilities,format)&&bytes.length<=bounds.bytes,'Unsupported or oversized document')
  const adapter=fileURLToPath(new URL('formats.py',import.meta.url))
  const r=spawnSync(process.env.CALIGURA_PYTHON||'python',['-I',adapter,format,family,...(inspectOnly?['scene']:[])],{
    input:bytes,timeout:20000,maxBuffer:bounds.bytes,windowsHide:true})
  check(r.status===0,r.error?.message||r.stderr?.toString().trim()||'Python adapter failed')
  return {bytes:r.stdout,extension:capabilities[format]==='literal'?'html':format,
    report:{...JSON.parse(r.stderr.toString()),preservation:capabilities[format]==='literal'?'text':'structure',pageGeometryVerified:false}}
}

function renderOffice(bytes,format,path) {
  check(path,'Set CALIGURA_OFFICE to the installed soffice executable')
  const directory=mkdtempSync(join(tmpdir(),'caligura-print-'))
  try {
    const input=join(directory,'source.'+format)
    writeFileSync(input,bytes,{flag:'wx'})
    const profile=pathToFileURL(join(directory,'profile')).href
    const job=spawnSync(path,['-env:UserInstallation='+profile,'--headless','--norestore','--nodefault',
      '--convert-to','pdf','--outdir',directory,input],{windowsHide:true,timeout:58000,maxBuffer:2e6})
    const output=join(directory,'source.pdf')
    check(job.status===0 && statSync(output).size<=bounds.bytes,'Local Office export failed')
    const pdf=readFileSync(output)
    const doc=openPDF(pdf)
    doc.destroy()
    return pdf
  }finally {rmSync(directory,{recursive:true,force:true})}
}

function flow(bytes,format,font) {
  const doc=m.Document.openDocument(bytes,format==='epub'?'application/epub+zip':'text/html')
  doc.layout(595,842,12)
  check(doc.countPages()>0 && doc.countPages()<=bounds.pages,'Flow page limit')
  const data=new m.Buffer(), writer=new m.DocumentWriter(data,'pdf','compress')
  for(let i=0;i<doc.countPages();i++){
    const page=doc.loadPage(i),device=writer.beginPage(page.getBounds())
    page.runPageContents(device,m.Matrix.identity)
    writer.endPage()
    device.destroy()
    page.destroy()
  }
  writer.close()
  const content=data.asUint8Array().slice()
  writer.destroy();data.destroy();doc.destroy()
  return convert(content,{font})
}

export function fixed(bytes,format,{family,font,office}){
  const file=native(bytes,format,family)
  if(capabilities[format]!=='office'){
    const job=flow(file.bytes,file.extension,font)
    return {bytes:job.pdf,extension:'pdf',report:{...file.report,layout:job.report,preservation:'flow'}}
  }
  const pdf=renderOffice(file.bytes,format,office)
  const pages=inspect(pdf).pages
  const fonts=Array.from(new Set(pages.flatMap(p=>p.lines.flatMap(l=>l.chars.map(c=>c.font)))))
  const normalized=name=>name.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
  const targetFound=fonts.some(name=>normalized(name).includes(normalized(family)))
  return {bytes:pdf,extension:'pdf',report:{...file.report,preservation:'office-rendered',pages:pages.length,fonts,
    targetFound,review:!targetFound}}
}
