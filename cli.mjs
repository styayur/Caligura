#!/usr/bin/env node
import {readFileSync, statSync, writeFileSync} from 'node:fs'
import {Worker, isMainThread, workerData, parentPort} from 'node:worker_threads'

if (isMainThread) {
  const args = process.argv.slice(2)
  if (!args.length || args.includes('--help')) {
    console.log('caligura INPUT.pdf OUTPUT.pdf [FONT.ttf|FONT.otf] [--mode strict|adaptive|recompose] [--pack data.json --rights-confirmed]')
    console.log('caligura ocr INPUT DRAFT.json [language]\ncaligura redraw INPUT REVIEW.json NEW.pdf [FONT]')
    console.log('caligura native INPUT OUTPUT FAMILY\ncaligura print INPUT OUTPUT.pdf FAMILY [FONT]')
    console.log('PDF options: --optical --template mixed|headings --rules file.json')
  } else {
    const worker = new Worker(new URL(import.meta.url), {workerData:args, resourceLimits:{maxOldGenerationSizeMb:512}})
    const timeout = setTimeout(() => {
      worker.terminate()
      console.error('Conversion timed out')
      process.exitCode = 1
    }, 90000)
    worker.on('message', report => console.log(JSON.stringify(report)))
    worker.on('error', error => {console.error(error.message); process.exitCode = 1})
    worker.on('exit', code => {clearTimeout(timeout); if(code) process.exitCode = 1})
  }
} else {
  function read(file,mb) {
    if (statSync(file).size > mb*1024**2) throw Error('Input too large')
    return readFileSync(file)
  }
  if(['native','print'].includes(workerData[0])){
    const {adapterCli}=await import('./scripts/adapters.mjs')
    parentPort.postMessage(adapterCli(workerData,read))
  }else if(['ocr','redraw'].includes(workerData[0])){
    const {scanCli}=await import('./scripts/scan-cli.mjs')
    parentPort.postMessage(await scanCli(workerData,read))
  }else{
  const index=workerData.indexOf('--mode')
  const mode=index<0?'strict':workerData.splice(index,2)[1]
  if(!mode)throw Error('Missing mode')
  const {convert,loadPack,preflight,inspect,templates}=await import('./src/core.mjs')
  const optical=workerData.includes('--optical')
  if(optical)workerData.splice(workerData.indexOf('--optical'),1)
  const style={}
  if(workerData.includes('--template')||workerData.includes('--rules')){
    if(workerData.includes('--template')){
      const name=workerData.splice(workerData.indexOf('--template'),2)[1]
      if(!Object.hasOwn(templates,name))throw Error('Unknown template')
      style.rules=templates[name]
    }else{
      style.rules=JSON.parse(read(workerData.splice(workerData.indexOf('--rules'),2)[1],1))
    }
    const asset=name=>read(new URL('./assets/'+name,import.meta.url),24)
    style.fonts={japanese:asset('KleeOne-Regular.ttf'),korean:asset('NanumPenScript-Regular.ttf'),serif:asset('SourceSerif4-Regular.otf')}
  }
  let pack
  if(workerData.includes('--pack')){
    const file=workerData.splice(workerData.indexOf('--pack'),2)[1]
    if(!file || !workerData.includes('--rights-confirmed'))throw Error('Check the pack rights and readings before using --rights-confirmed')
    workerData.splice(workerData.indexOf('--rights-confirmed'),1)
    pack=await loadPack(JSON.parse(read(file,32)),{confirmed:true})
  }
  const [input, output, font = new URL('./assets/MaShanZheng-Regular.ttf',import.meta.url)] = workerData
  if (!output || !/\.pdf$/i.test(output) || workerData.length>3) throw Error('Expected input.pdf output.pdf [font.ttf|otf]')
  const bytes=read(input,48)
  const coverage=pack?preflight(inspect(bytes),pack):undefined
  const {pdf,report} = convert(bytes,{font:read(font,24),mode,pack,optical,...style})
  if(coverage)report.coverage=coverage
  writeFileSync(output,pdf,{flag:'wx'})
  parentPort.postMessage(report)
  }
}
