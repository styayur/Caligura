import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtempSync,writeFileSync,readFileSync,rmSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {specimen} from '../scripts/specimen.mjs'
import {serve} from '../scripts/companion.mjs'
import {run,inspect,version,apiVersion} from 'caligura/v1'

function sandbox(t){
  const folder=mkdtempSync(join(tmpdir(),'caligura-'))
  t.after(()=>rmSync(folder,{recursive:true,force:true}))
  writeFileSync(join(folder,'a.pdf'),specimen())
  return folder
}
const call=(...args)=>spawnSync(process.execPath,args,{encoding:'utf8',timeout:30000})
test('standalone SDK worker, digest and timeout',async()=>{
  const buffer=specimen()
  const job=await run({bytes:buffer,options:{optical:true}})
  assert.equal(apiVersion,1)
  assert.equal(job.report.version,version)
  assert.equal(job.report.outputSha256.length,64)
  assert.equal(job.report.settings.optical,true)
  assert.equal(job.report.fontSha256.length,64)
  assert.equal(inspect(buffer).pages[0].value,inspect(job.bytes).pages[0].value)
  await assert.rejects(run({bytes:buffer},{timeoutMs:1}),/timeout/)
})
test('CLI batch resumes successful jobs, isolates failures and never overwrites',t=>{
  const root=sandbox(t), output=join(root,'dest')
  writeFileSync(join(root,'broken.pdf'),'invalid')
  const first=call('cli.mjs','batch',root,output)
  assert.equal(first.status,1,first.stderr)
  const initial=JSON.parse(first.stdout)
  assert.deepEqual(initial.jobs.map(j=>j.state),['done','failed'])
  const journal=join(output,'caligura.jsonl')
  const records=readFileSync(journal,'utf8').trim().split('\n').map(x=>JSON.parse(x))
  const done=records.find(j=>j.state==='done')
  const receipt=join(output,done.report)
  const stored=readFileSync(receipt)
  assert.equal(JSON.parse(stored).outputSha256,done.outputSha256)
  writeFileSync(journal,records.filter(j=>j.state!=='done').map(j=>JSON.stringify(j)).join('\n')+'\n{"')
  const redo=call('cli.mjs','batch',root,output)
  assert.equal(JSON.parse(redo.stdout).jobs[0].state,'resumed')
  writeFileSync(receipt,'edited')
  assert.equal(JSON.parse(call('cli.mjs','batch',root,output).stdout).failed,2)
  writeFileSync(receipt,stored)
  const path=join(output,'a.caligura.pdf')
  writeFileSync(path,'changed')
  const protectedJob=call('cli.mjs','batch',root,output)
  assert.equal(JSON.parse(protectedJob.stdout).failed,2)
  assert.equal(readFileSync(path,'utf8'),'changed')
})
test('MCP stdio initialize, list, inspect, convert and path confinement',t=>{
  const root=sandbox(t)
  const request=(id,method,params={})=>({id,method,params,jsonrpc:'2.0'})
  const invoke=(id,name,args)=>request(id,'tools/call',{name,arguments:args})
  const messages=[request(1,'initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'tests',version:'1'}}),
    request(undefined,'notifications/initialized'),request(2,'tools/list'),invoke(3,'inspect_pdf',{input:'a.pdf'}),
    invoke(4,'convert_pdf',{input:'a.pdf',output:'b.pdf'}),invoke(5,'convert_pdf',{input:'a.pdf',output:'../outside.pdf'}),
    invoke(6,'capabilities',{}),invoke(7,'scene_pdf',{input:'a.pdf'})]
  const r=spawnSync(process.execPath,['mcp.mjs',root],{input:messages.map(v=>JSON.stringify(v)).join('\n')+'\n',encoding:'utf8',timeout:30000})
  assert.equal(r.status,0,r.stderr)
  const replies=r.stdout.trim().split('\n').map(s=>JSON.parse(s).result)
  assert.equal(replies.length,7)
  assert.equal(replies[0].serverInfo.version,version)
  assert.deepEqual(replies[1].tools.map(t=>t.name),['capabilities','scene_pdf','inspect_pdf','convert_pdf'])
  assert.equal(replies[5].structuredContent.formats.docx.preservation,'structure')
  assert.equal(replies[6].structuredContent.scene.schema,2)
  assert.equal(replies[2].structuredContent.pages,1)
  assert.equal(replies[3].structuredContent.changed,289)
  assert.ok(existsSync(join(root,'b.pdf')))
  assert.equal(replies[4].isError,true)
})
test('companion binds loopback and refuses POST and cross-origin requests',async t=>{
  const app=await serve(0)
  t.after(()=>app.close())
  const base='http://127.0.0.1:'+app.address().port
  assert.equal((await fetch(base+'/version.json').then(r=>r.json())).version,version)
  assert.equal((await fetch(base,{method:'POST'})).status,405)
  assert.equal((await fetch(base,{headers:{Origin:'https://example.org'}})).status,403)
  assert.equal((await fetch(base+'/.git/config')).status,404)
})
