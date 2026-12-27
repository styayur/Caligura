import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {scanFixture,words} from '../scripts/scan-fixture.mjs'
import {recognize,redraw} from '../src/scan.mjs'
import {inspect} from '../src/core.mjs'

const font=readFileSync('assets/MaShanZheng-Regular.ttf')
for(const type of ['png','jpeg','pdf','tiff']){
  test('reviewed scan retains image and exposes searchable words: '+type,async()=>{
    const bytes=scanFixture(type)
    const draft=await recognize(bytes,type,words)
    const page=draft.pages[0]
    assert.ok(page.words.every(w=>w.lowConfidence && !w.reviewed))
    await assert.rejects(redraw(bytes,draft,font),/Review every/)
    const sx=page.width/640,sy=page.height/200
    page.words.forEach(w=>{
      w.reviewed=true
      w.box=w.box.map((v,i)=>Math.round(v*(i%2?sy:sx)))
    })
    const {pdf,report}=await redraw(bytes,draft,font)
    const rebuilt=inspect(pdf).pages[0]
    assert.equal(rebuilt.value.replace(/\s/g,''),'Springrain')
    assert.equal(report.lowConfidence,2)
    assert.ok(rebuilt.images.length)
    await assert.rejects(redraw(bytes.slice(0,-1),draft,font),/different source/)
  })
}
test('local ink repair respects reviewed masks and validates every exterior pixel',async()=>{
  const source=scanFixture()
  const draft=await recognize(source,'png',words)
  draft.render='texture'
  draft.pages[0].words.forEach(w=>w.reviewed=true)
  const {report}=await redraw(source,draft,font)
  assert.ok(report.repairedInkPixels>0)
  assert.equal(report.outsideChanged,0)
})
test('searchable-only review keeps every source pixel',async()=>{
  const source=scanFixture()
  const draft=await recognize(source,'png',words)
  draft.render='searchable'
  draft.pages[0].words.forEach(w=>w.reviewed=true)
  const {report}=await redraw(source,draft,font)
  assert.equal(report.outsidePixels,640*200)
  assert.equal(report.outsideChanged,0)
})
test('region hints distinguish a ruled area from a dense figure',async()=>{
  const doc=await recognize(scanFixture(),'png',words)
  const kinds=doc.pages[0].regions.map(r=>r.kind)
  assert.ok(kinds.includes('possible-table') && kinds.includes('possible-illustration'))
})
