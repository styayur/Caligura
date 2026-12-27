import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {paper} from '../scripts/complex.mjs'
import {convert,heatmap,inspect} from '../src/core.mjs'
import {risks} from '../src/fidelity.mjs'
import {specimen} from '../scripts/specimen.mjs'
const font=readFileSync('assets/MaShanZheng-Regular.ttf')
for(const rotation of [0,90,180,270]) {
  test('columns, footnotes, formula, rules, image and annotations at '+rotation+' degrees',()=>{
    const b=paper(rotation)
    const {pdf,report}=convert(b,{font})
    const stat=report.fidelity[0]
    assert.equal(stat.images,1)
    assert.equal(stat.links,1)
    assert.equal(stat.annotations,1)
    assert.equal(stat.formulas,1)
    assert.equal(report.protected,7)
    assert.equal(stat.nonTextChanged,0)
    assert.equal(stat.nonTextSamples,1440000)
    assert.ok(stat.maxShift<=0.05)
    const page=inspect(pdf).pages[0]
    assert.ok(page.tables.length>=1)
    assert.equal(page.links[0].uri,'https://example.org/')
    assert.equal(page.annotations[0].text,'Margin note')
    assert.ok(page.glyphs.some(g=>g.matrix[1]!==0))
    assert.match(page.value,/E = mc2/)
  })
}
test('three distinct layouts and a localized difference image',()=>{
  const source=specimen()
  const jobs=['strict','adaptive','recompose'].map(mode=>convert(source,{font,mode}))
  const [a,b,c]=jobs.map(j=>j.report.fidelity[0].maxShift)
  assert.ok(a<=0.05 && b>a && c>b)
  assert.notDeepEqual(heatmap(source,source),heatmap(source,jobs[1].pdf))
})
test('overflow and overlapping ink boxes are reported separately',()=>{
  const state=risks([{box:[-1,2,4,8]},{box:[2,3,5,8]},{box:[6,0,8,2]}],[0,0,10,10])
  assert.deepEqual(state,{overflow:1,collisions:1})
})
