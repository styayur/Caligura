#!/usr/bin/env node
import {extname} from 'node:path'
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import {discover,run,version,batch,readInput,publish,capabilities} from './sdk.mjs'
import {check} from './src/safety.mjs'

const usage=`Caligura ${version}
caligura [convert] INPUT.pdf NEW.pdf [FONT.ttf|FONT.otf]
caligura capabilities
caligura trace PACK.json NEW.svg CHARACTER OCCURRENCE --rights-confirmed
caligura inspect INPUT.pdf
caligura scene INPUT.pdf --report NEW.json
caligura batch INPUT_DIR OUTPUT_DIR [--pack FILE --rights-confirmed --policy FILTERS.json]
caligura native INPUT OUTPUT FAMILY
caligura print INPUT NEW.pdf FAMILY [FONT]
caligura rectify SCAN NEW.png [--page 1] [--corners FOUR_POINTS.json]
caligura ocr SCAN DRAFT.json [language|tess:eng+chi_sim]
caligura redraw SCAN REVIEW.json NEW.pdf [FONT]
caligura serve [PORT]
caligura-mcp WORKSPACE
PDF options: --mode strict|adaptive|recompose --template mixed|headings --optical
Single PDF: --engine auto|object|replay --reflow REGIONS.json --rules RULES.json --pack PACK.json --rights-confirmed
Output: --report NEW.json (all operations also print JSON)`

function read(path,mb){
  const bytes=readInput(path)
  check(bytes.length<=mb*1024**2,'File too large')
  return bytes
}
function take(args,key,flag=false){
  const n=args.indexOf(key)
  if(n<0)return undefined
  const values=args.splice(n,flag?1:2)
  if(flag)return true
  check(values[1]&&!values[1].startsWith('--'),'Missing value for '+key)
  return values[1]
}

async function execute(args){
  if(args[0]==='capabilities')return discover()
  const commands=['trace','rectify','scene','inspect','serve','batch','convert','native','print','ocr','redraw']
  const action=commands.includes(args[0])?args.shift():'convert'
  if(action==='serve'){
    const {serve}=await import('./scripts/companion.mjs')
    const app=await serve(Number(args[0]??4173))
    return {version,local:'http://127.0.0.1:'+app.address().port+'/'}
  }
  if(action==='ocr'){
    const w=new Worker(new URL(import.meta.url),{workerData:[action,...args]})
    return new Promise((accept,reject)=>{
      const timer=setTimeout(()=>{w.terminate();reject(Error('OCR timeout'))},90000)
      w.once('error',reject)
      w.once('message',accept)
      w.once('exit',()=>{clearTimeout(timer);reject(Error('OCR process ended'))})
    })
  }
  const options={}
  if(['convert','batch'].includes(action)){
    options.mode=take(args,'--mode')??'strict'
    options.template=take(args,'--template')
    options.optical=take(args,'--optical',true)??false
  }
  if(action==='convert'||action==='batch'){
    options.engine=take(args,'--engine')
    const pack=take(args,'--pack')
    if(pack){
      options.confirmed=take(args,'--rights-confirmed',true)
      options.pack=JSON.parse(read(pack,32))
    }
    const policy=take(args,'--policy')
    if(policy){
      check(pack,'Glyph policy requires a pack')
      options.policy=JSON.parse(read(policy,1))
    }
    if(action==='batch'){
      check(args.length===2,'Expected two directories')
      return batch(args[0],args[1],options)
    }
    const regions=take(args,'--reflow'),rules=take(args,'--rules')
    if(regions)options.reflow=JSON.parse(read(regions,1))
    if(rules){
      check(!options.template,'Choose a template or a rules file')
      options.rules=JSON.parse(read(rules,1))
    }
  }
  if(action==='rectify'){
    options.page=Number(take(args,'--page')??1)
    const corners=take(args,'--corners')
    if(corners)options.corners=JSON.parse(read(corners,1))
  }
  const input=args.shift()
  check(input,'Missing input')
  const format=extname(input).slice(1).toLowerCase()
  if(action==='redraw')options.review=JSON.parse(read(args.shift(),8))
  const output=['scene','inspect'].includes(action)?null:args.shift()
  if(action==='trace'){
    options.confirmed=take(args,'--rights-confirmed',true)
    options.character=args.shift()
    options.occurrence=args.shift()
  }
  if(action==='native'||action==='print'){
    options.family=args.shift()
    check(options.family && Object.hasOwn(capabilities,format),'Unknown format or missing family')
    if(action==='print'){
      if(capabilities[format]==='office')options.office=process.env.CALIGURA_OFFICE
      else check(args.length===1,'Flow PDF requires a font file')
    }
  }
  if(args.length && (action==='convert'||action==='redraw'||action==='print'&&capabilities[format]!=='office')){
    options.font=read(args.shift(),24)
  }
  check(!args.length && (output||['scene','inspect'].includes(action)),'Unexpected arguments or missing output')
  const job=await run({bytes:readInput(input),action,format,options})
  if(output){
    check(extname(output).toLowerCase()==='.'+job.extension,'Output extension must be .'+job.extension)
    publish(output,job.bytes)
  }
  return job.report
}

if(!isMainThread){
  const {scanCli}=await import('./scripts/scan-cli.mjs')
  parentPort.postMessage(await scanCli(workerData,read))
}else{
  const args=process.argv.slice(2)
  if(!args.length||args.includes('--help'))console.log(usage)
  else if(args[0]==='--version')console.log(version)
  else try{
    const report=take(args,'--report')
    if(report)check(/\.json$/i.test(report),'Expected a new JSON report')
    const result=await execute(args)
    const json=JSON.stringify(result)
    console.log(json)
    if(result.failed)process.exitCode=1
    if(report)publish(report,json+'\n')
  }catch(error){
    console.error(JSON.stringify({error:error.message}))
    process.exitCode=1
  }
}
