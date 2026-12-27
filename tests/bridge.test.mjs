import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import m from 'mupdf'
import {loadPack,inspect,preflight,convert,calligraV1} from '../src/core.mjs'
import {specimen} from '../scripts/specimen.mjs'
const fixture=()=>JSON.parse(readFileSync('tests/fixtures/codh-v1.json'))
const confirmed={confirmed:true}
test('CODH crop only, exact text, traceable rights and selection',async()=>{
  const file=fixture(),pack=await loadPack(file,confirmed)
  const b=specimen(),before=inspect(b)
  const id=file.glyphs.find(g=>g.character==='水').variant.id
  assert.equal(preflight(before,pack,{tradition:'Chinese'}).covered,0)
  assert.equal(preflight(before,pack,{tradition:'Japanese',manual:{水:id}}).covered,2)
  assert.throws(()=>preflight(before,pack,{manual:{水:'no-such-id'}}))
  const {pdf,report}=convert(b,{pack})
  const page=inspect(pdf).pages[0]
  assert.equal(report.crops,2)
  assert.equal(report.sources[0].id,id)
  assert.ok(report.sources[0].alphaRange[0]>0)
  assert.match(report.sources[0].changes,/alpha levels/)
  assert.equal(report.sources[0].assetSha256,file.glyphs.find(g=>g.variant.id===id).asset.checksum)
  assert.equal(report.sources[0].confidence,null)
  assert.equal(report.sources[0].type,'historical-source')
  assert.equal(page.value,before.pages[0].value)
  assert.equal(page.images.length,2)
  assert.match(new m.PDFDocument(pdf).getMetaData('info:Subject'),/CC-BY-SA-4.0/)
})
test('user-provided images stay custom and a digital fallback is distinguished',async()=>{
  const f=fixture()
  for(const g of f.glyphs){g.variant.type=g.provenance.type='custom'}
  const pack=await loadPack(f,confirmed)
  const {report}=convert(specimen(),{font:readFileSync('assets/MaShanZheng-Regular.ttf'),pack,fallback:'digital'})
  assert.equal(report.crops,2)
  assert.equal(report.sources[0].type,'custom')
  assert.ok(report.changed>report.crops)
})
test('invalid permissions, checksum, pending reading, false sourcing and mismatched identity fail',async()=>{
  await assert.rejects(loadPack(fixture()))
  for(const mutate of [g=>g.source.rights.redistribution_allowed=false,g=>g.asset.checksum='0'.repeat(64),
    g=>g.metadata.review_status='pending',g=>g.provenance.type='font',g=>g.identity.text='X']){
    const f=fixture()
    mutate(f.glyphs[0])
    await assert.rejects(loadPack(f,confirmed))
  }
  await assert.rejects(calligraV1('AB'))
})
