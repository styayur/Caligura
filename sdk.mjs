import {spawnSync} from 'node:child_process'
import {Worker,isMainThread,workerData,parentPort} from 'node:worker_threads'
import {readFileSync,lstatSync,realpathSync,mkdirSync,linkSync,unlinkSync,writeFileSync,appendFileSync,
  readdirSync,existsSync} from 'node:fs'
import {basename,dirname,join,extname,resolve} from 'node:path'
import {createHash,randomUUID} from 'node:crypto'
import {version,inspect,scene,validateScene,trace,convert,redraw,loadPack,templates,preflight} from './src/core.mjs'
import {check,bounds} from './src/safety.mjs'
import {native,fixed,capabilities,rectify,semanticScene} from './scripts/adapters.mjs'

export * from './src/core.mjs'
export {native,fixed,capabilities}
export const apiVersion=1
const asset=name=>readFileSync(new URL('./assets/'+name,import.meta.url))
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const modes=['strict','adaptive','recompose']

export function discover(){
  const py=spawnSync(process.env.CALIGURA_PYTHON||'python',['-I','-c',
    'import importlib.util as u,json,sys;print(json.dumps(dict(version=list(sys.version_info[:3]),modules=[x for x in ["cv2","tesserocr","winrt"] if u.find_spec(x)])))'],
    {timeout:5000,windowsHide:true,encoding:'utf8',maxBuffer:8192})
  const python=py.status===0?JSON.parse(py.stdout):null
  const office=!!process.env.CALIGURA_OFFICE&&existsSync(process.env.CALIGURA_OFFICE)
  const formats={pdf:{actions:['scene','inspect','convert','redraw','rectify'],geometry:'verified on conversion',browser:true}}
  for(const [fmt,kind] of Object.entries(capabilities)){
    formats[fmt]={actions:['scene','native','print'],preservation:kind==='literal'?'text':'structure',
      layout:kind==='office'?'office-rendered':'flow',nativeAvailable:!!python,
      printAvailable:!!python&&(kind!=='office'||office),browser:false}
  }
  for(const fmt of ['png','jpg','jpeg','tif','tiff'])formats[fmt]={actions:['redraw','rectify'],reviewRequired:true,browser:false}
  return {version,apiVersion,formats,modes,engines:['auto','object','replay'],bounds,
    dependencies:{python,officePathPresent:office,tessdataConfigured:!!process.env.CALIGURA_TESSDATA}}
}

async function perform({bytes,action='convert',format='pdf',options={}}) {
  const {mode='strict',template,optical=false,pack,confirmed,policy,review,family,office}=options
  check(modes.includes(mode),'Unknown mode')
  const inputSha256=hash(bytes)
  if(action==='scene')return {report:{version,apiVersion,inputSha256,scene:format==='pdf'?scene(bytes):validateScene(semanticScene(bytes,format))}}
  if(action==='inspect') {
    const ir=inspect(bytes)
    return {report:{version,apiVersion,inputSha256,pages:ir.pages.length,characters:ir.pages.reduce((s,p)=>s+p.glyphs.length,0)}}
  }
  const usesFont=action==='convert'?(!pack||options.fallback==='digital'):
    action==='redraw'||(action==='print'&&capabilities[format]!=='office')
  const font=usesFont?(options.font??asset('MaShanZheng-Regular.ttf')):undefined
  if(action==='native'||action==='print')check(typeof family==='string'&&family.trim(),'Expected a font family')
  check(!(template&&options.rules),'Choose a template or a rules file')
  check(!pack || options.fallback==='digital' || !(options.font||options.rules||template),
    'Using a second font with a pack requires digital fallback')
  const config={mode,font,reflow:options.reflow,engine:options.engine,optical,policy,fallback:options.fallback}
  if(template || options.rules){
    if(template)check(Object.hasOwn(templates,template),'Unknown template')
    config.rules=options.rules??templates[template]
    config.fonts=options.fonts??{japanese:asset('KleeOne-Regular.ttf'),korean:asset('NanumPenScript-Regular.ttf'),serif:asset('SourceSerif4-Regular.otf')}
  }
  let coverage,job
  if(action==='convert'){
    check(format==='pdf','Expected digital PDF')
    if(pack){
      config.pack=await loadPack(pack,{confirmed})
      coverage=preflight(inspect(bytes),config.pack,policy)
    }
    job=convert(bytes,config)
  }else if(action==='trace'){
    check(bytes.length<=32*1024**2,'Glyph pack size limit')
    const key=await loadPack(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)),{confirmed})
    job=trace(key,options.character,options.occurrence)
  }else if(action==='rectify'){
    job=rectify(bytes,format,options)
  }else if(action==='redraw'){
    check(review?.type===format,'Review type mismatch')
    job=await redraw(bytes,review,font)
  }else if(action==='native'){
    job=native(bytes,format,family)
  }else if(action==='print'){
    job=fixed(bytes,format,{font,family,office})
  }else throw Error('Unknown operation')
  const output=job.pdf??new Uint8Array(job.bytes)
  const settings=action==='convert'?{mode,reflow:options.reflow,engine:options.engine,optical,template, rules:config.rules,policy,
    fonts:config.fonts && Object.fromEntries(Object.entries(config.fonts).map(([k,v])=>[k,hash(v)])),
    packSha256:pack?hash(JSON.stringify(pack)):undefined}:undefined
  return {bytes:output,extension:job.extension??'pdf',report:{...job.report,version,apiVersion,action,format,
    inputSha256,outputSha256:hash(output),fontSha256:font?hash(font):undefined,settings,coverage}}
}

if(!isMainThread && workerData?.caliguraSdk===1){
  try{
    const result=await perform(workerData.request)
    parentPort.postMessage(result,result.bytes?[result.bytes.buffer]:[])
  }catch(e){parentPort.postMessage({error:e.message||'Conversion failed'})}
}

export function run(request,{timeoutMs=90000,signal}={}) {
  if(signal?.aborted)return Promise.reject(signal.reason)
  check(request?.bytes instanceof Uint8Array && request.bytes.length<=bounds.bytes,'Document size limit')
  check(Number.isInteger(timeoutMs)&&timeoutMs>=1&&timeoutMs<=90000,'Timeout outside 1–90000 ms')
  return new Promise((accept,reject)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:{caliguraSdk:1,request},
      execArgv:[],resourceLimits:{maxOldGenerationSizeMb:512}})
    const timer=setTimeout(()=>{reject(Error('Conversion timeout'));w.terminate()},timeoutMs)
    const abort=()=>{reject(signal.reason);w.terminate()}
    signal?.addEventListener('abort',abort,{once:true})
    w.once('error',reject)
    w.once('message',result=>{
      if(result.error)reject(Error(result.error))
      else accept(result)
      w.terminate()
    })
    w.once('exit',code=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);reject(Error('Worker exited '+code))})
  })
}

export function readInput(path){
  const stat=lstatSync(path)
  check(stat.isFile() && stat.size<=bounds.bytes,'Expected a bounded regular file')
  return readFileSync(path)
}
export function publish(path,bytes){
  const tmp=join(dirname(path),'.caligura-'+randomUUID()+'.tmp')
  writeFileSync(tmp,bytes,{flag:'wx',mode:0o600})
  try{linkSync(tmp,path)}finally{unlinkSync(tmp)}
}

export async function batch(input,output,options={},{signal}={}) {
  check(Object.keys(options).every(k=>['mode','template','optical','engine','pack','confirmed','policy'].includes(k)),'Unsupported queue option')
  check(modes.includes(options.mode??'strict') && (!options.template||Object.hasOwn(templates,options.template)),'Invalid job settings')
  if(options.pack)check(options.confirmed===true,'Review pack rights before batch conversion')
  const source=realpathSync(input)
  mkdirSync(output,{recursive:true})
  const target=realpathSync(output)
  check(source!==target,'Separate input and output directories are required')
  const files=readdirSync(source,{withFileTypes:true}).filter(e=>e.isFile()&&/\.pdf$/i.test(e.name)).map(e=>e.name).sort()
  check(files.length>0&&files.length<=1000,'Expected 1–1000 PDF files')
  const journal=join(target,'caligura.jsonl')
  const config={apiVersion,version,mode:options.mode??'strict',optical:options.optical??false,template:options.template??null,
    engine:options.engine??'auto',pack:options.pack?hash(JSON.stringify(options.pack)):null,policy:options.policy}
  const history=new Map()
  if(lstatSync(journal,{throwIfNoEntry:false})){
    const raw=readInput(journal).toString('utf8')
    for(const line of raw.split('\n')){
      if(!line)continue
      let entry
      try{entry=JSON.parse(line)}catch{continue}
      if(['prepared','done'].includes(entry.state))history.set(entry.id,entry)
    }
    if(raw && !raw.endsWith('\n'))appendFileSync(journal,'\n')
  }
  const log=entry=>appendFileSync(journal,JSON.stringify(entry)+'\n',{mode:0o600})
  const jobs=[]
  for(const name of files){
      signal?.throwIfAborted()
      const filename=name.slice(0,-4)+'.caligura.pdf'
      const dst=join(target,filename)
      try{
        const bytes=readInput(join(source,name))
        const id=hash(JSON.stringify([name,hash(bytes),config]))
        const existing=history.get(id)
        if(existsSync(dst)){
          check(existing?.outputSha256 && hash(readInput(dst))===existing.outputSha256,'Output exists without matching receipt')
          check(existing.report===existing.reportSha256+'.json' && /^[a-f0-9]{64}$/.test(existing.reportSha256) &&
            hash(readInput(join(target,existing.report)))===existing.reportSha256,'Batch report missing or modified')
          jobs.push({name,id,state:'resumed'})
          continue
        }
        log({name,id,state:'started',config})
        const result=await run({bytes,options},{signal})
        signal?.throwIfAborted()
        const json=JSON.stringify(result.report)+'\n', reportSha256=hash(json)
        const record={id,name,filename,config,outputSha256:result.report.outputSha256,reportSha256,report:reportSha256+'.json'}
        const receipt=join(target,record.report)
        if(!existsSync(receipt))publish(receipt,json)
        else check(hash(readInput(receipt))===reportSha256,'Existing batch report was modified')
        log({...record,state:'prepared'})
        publish(dst,result.bytes)
        log({...record,state:'done'})
        jobs.push({name,id,state:'done'})
      } catch(error){
        signal?.throwIfAborted()
        const item={name,state:'failed',reason:error.message}
        log(item)
        jobs.push(item)
      }
  }
  return {version,jobs,failed:jobs.filter(j=>j.state==='failed').length}
}

export function inWorkspace(root,name){
  check(typeof name==='string'&&name.length<=150 && name===basename(name) && !/[\\/:*?"<>|\x00-\x1f]/.test(name) &&
    !/^(con|prn|aux|nul|com[0-9]|lpt[0-9])\./i.test(name)&&/^[^.].*\.pdf$/i.test(name),'Expected a PDF name in the workspace')
  const dest=resolve(root,name)
  check(dirname(dest)===root,'Invalid workspace path')
  return dest
}
