import {spawnSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {extname,join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import m from 'mupdf'
import {check,openPDF,bounds} from '../src/safety.mjs'
import {convert,inspect} from '../src/core.mjs'

export const capabilities=Object.freeze({
  docx:'office',pptx:'office',xlsx:'office',odt:'office',odp:'office',ods:'office',
  epub:'flow',html:'flow',svg:'office',md:'literal',txt:'literal'
})

export function native(bytes,format,family) {
  check(Object.hasOwn(capabilities,format)&&bytes.length<=bounds.bytes,'Unsupported or oversized document')
  const adapter=fileURLToPath(new URL('formats.py',import.meta.url))
  const r=spawnSync(process.env.CALIGURA_PYTHON||'python',['-I',adapter,format,family],{
    input:bytes,timeout:20000,maxBuffer:bounds.bytes,windowsHide:true})
  check(r.status===0,r.error?.message||r.stderr?.toString().trim()||'Python adapter failed')
  return {bytes:r.stdout,extension:capabilities[format]==='literal'?'html':format,
    report:{...JSON.parse(r.stderr.toString()),preservation:'structure',pageGeometryVerified:false}}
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

export function adapterCli([command,input,output,family,fontPath,...extra],read){
  check(input && output && family && !extra.length,'Expected native|print input output family [font-file]')
  const format=extname(input).slice(1).toLowerCase()
  check(Object.hasOwn(capabilities,format),'Unsupported document extension')
  const isOffice=capabilities[format]==='office'
  const source=read(input,48)
  let file
  if(command==='native'){
    check(!fontPath,'Native output accepts a font family, not a file')
    file=native(source,format,family)
  }else{
    if(!isOffice)check(fontPath,'Flow PDF needs an embeddable font file')
    else check(!fontPath,'Office uses installed family names')
    file=fixed(source,format,{family,font:fontPath?read(fontPath,24):null,office:process.env.CALIGURA_OFFICE})
  }
  check(extname(output).toLowerCase()==='.'+file.extension,'Expected new .'+file.extension+' output')
  writeFileSync(output,file.bytes,{flag:'wx'})
  return file.report
}
