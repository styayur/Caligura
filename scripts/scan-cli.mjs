import {spawnSync} from 'node:child_process'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {extname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {recognize,redraw} from '../src/scan.mjs'

export function localOcr(png,lang='en-US') {
  if(!/^[a-z]{2,3}(-[a-zA-Z]{2,4}){0,2}$/.test(lang))throw Error('Invalid language')
  const directory=mkdtempSync(join(tmpdir(),'caligura-'))
  try{
    const path=join(directory,'page.png')
    writeFileSync(path,png,{flag:'wx'})
    const ocr=spawnSync(process.env.CALIGURA_PYTHON||'python',['-I',fileURLToPath(new URL('windows_ocr.py',import.meta.url)),path,lang],
      {encoding:'utf8',timeout:40000,maxBuffer:2e6,windowsHide:true})
    if(ocr.status!==0)throw Error('Local OCR unavailable. Check Windows language and Python requirements. '+(ocr.stderr||ocr.error?.message||'').slice(-250))
    return JSON.parse(ocr.stdout)
  }finally{rmSync(directory,{recursive:true,force:true})}
}

export async function scanCli([command,input,sidecar,output,font,...extra],read){
  if(!sidecar || extra.length || !/\.json$/i.test(sidecar))throw Error('Expected a scan and a JSON review path')
  const bytes=read(input,48),type=extname(input).slice(1).toLowerCase()
  if(command==='ocr'){
    if(font)throw Error('Expected ocr INPUT DRAFT.json [language]')
    const review=await recognize(bytes,type,png=>localOcr(png,output))
    writeFileSync(sidecar,JSON.stringify(review,null,2),{flag:'wx'})
    return {pages:review.pages.length,reviewRequired:true}
  }
  if(!/\.pdf$/i.test(output))throw Error('Expected redraw INPUT REVIEW.json NEW.pdf [FONT]')
  const reviewed=JSON.parse(read(sidecar,8))
  if(reviewed.type!==type)throw Error('Review format mismatch')
  const job=await redraw(bytes,reviewed,read(font||new URL('../assets/MaShanZheng-Regular.ttf',import.meta.url),24))
  writeFileSync(output,job.pdf,{flag:'wx'})
  return job.report
}
