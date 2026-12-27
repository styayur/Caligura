import test from 'node:test'
import assert from 'node:assert/strict'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {batch,run,preflight,inspect,loadPack,trace} from 'caligura/v1'
import {specimen} from '../scripts/specimen.mjs'
const pack=JSON.parse(readFileSync('tests/fixtures/codh-v1.json'))
test('batch policy and source data are bound to recoverable output receipts',async t=>{
  const input=mkdtempSync(join(tmpdir(),'historical-'))
  t.after(()=>rmSync(input,{recursive:true,force:true}))
  const output=join(input,'copies'),bytes=specimen()
  writeFileSync(join(input,'a.pdf'),bytes)
  const options={pack,confirmed:true,policy:{tradition:'Japanese'}}
  const first=await batch(input,output,options)
  assert.equal(first.jobs[0].state,'done')
  assert.equal((await batch(input,output,options)).jobs[0].state,'resumed')
  assert.equal((await batch(input,output,{...options,policy:{period:'unknown'}})).failed,1)
  const journal=readFileSync(join(output,'caligura.jsonl'),'utf8').trim().split('\n').map(l=>JSON.parse(l))
  const r=JSON.parse(readFileSync(join(output,journal.find(e=>e.state==='done').report)))
  assert.equal(r.placements.length,2)
  const source=inspect(bytes)
  for(const p of r.placements){
    assert.equal(source.pages[p.page-1].glyphs[p.sourceGlyph].code,'水'.codePointAt(0))
    assert.equal(p.id,r.sources[0].id)
  }
  const key=await loadPack(pack,{confirmed:true})
  assert.ok(preflight(source,key,{region:'unrecorded'}).excluded.includes('水'))
})
test('licensed alpha contours keep attribution without emitting active markup',async()=>{
  const key=await loadPack(pack,{confirmed:true})
  const id=pack.glyphs.find(g=>g.character==='水').variant.id
  const result=trace(key,'水',id),svg=new TextDecoder().decode(result.bytes)
  assert.match(svg,/CC-BY-SA-4.0/)
  assert.match(svg,/fill-rule="evenodd"/)
  assert.ok(result.report.loops>0)
  assert.throws(()=>trace(key,'火',id))
})
test('cancellation stops a live worker and rejects pre-cancelled conversions',async()=>{
  const controller=new AbortController(),bytes=specimen(5)
  const request=run({bytes},{signal:controller.signal})
  controller.abort()
  await assert.rejects(request,{name:'AbortError'})
  await assert.rejects(run({bytes},{signal:controller.signal}),{name:'AbortError'})
})
