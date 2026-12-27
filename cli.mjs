#!/usr/bin/env node
import {readFileSync, statSync, writeFileSync} from 'node:fs'
import {Worker, isMainThread, workerData, parentPort} from 'node:worker_threads'

if (isMainThread) {
  const args = process.argv.slice(2)
  if (!args.length || args.includes('--help')) {
    console.log('caligura INPUT.pdf OUTPUT.pdf [FONT.ttf|FONT.otf] [--mode strict|adaptive|recompose]')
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
  const index=workerData.indexOf('--mode')
  const mode=index<0?'strict':workerData.splice(index,2)[1]
  if(!mode)throw Error('Missing mode')
  const [input, output, font = new URL('./assets/MaShanZheng-Regular.ttf',import.meta.url)] = workerData
  if (!output || !/\.pdf$/i.test(output) || workerData.length>3) throw Error('Expected input.pdf output.pdf [font.ttf|otf]')
  function read(file,mb) {
    if (statSync(file).size > mb*1024**2) throw Error('Input too large')
    return readFileSync(file)
  }
  const {convert} = await import('./src/core.mjs')
  const {pdf,report} = convert(read(input,48),{font:read(font,24),mode})
  writeFileSync(output,pdf,{flag:'wx'})
  parentPort.postMessage(report)
}
