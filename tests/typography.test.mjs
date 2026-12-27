import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {convert,templates,inspect} from '../src/core.mjs'
import {asian} from '../scripts/cjk.mjs'
import {specimen} from '../scripts/specimen.mjs'

const [font,japanese,korean,serif]=['MaShanZheng-Regular.ttf','KleeOne-Regular.ttf','NanumPenScript-Regular.ttf','SourceSerif4-Regular.otf'].map(n=>readFileSync('assets/'+n))
for(const vertical of [true,false]){
  test('CJK mixed directions, Unicode and font selection '+vertical,()=>{
    const bytes=asian(vertical)
    const {report,pdf}=convert(bytes,{font,fonts:{japanese,korean,serif},rules:templates.mixed,optical:true})
    assert.equal(report.typography.assigned.japanese,3)
    assert.equal(report.typography.assigned.korean,5)
    assert.equal(report.missing.length,0)
    assert.equal(report.fidelity[0].collisions,0)
    assert.equal(inspect(pdf).pages[0].value,inspect(bytes).pages[0].value)
    assert.equal(report.protected,vertical?3:0)
  })
}
test('region and source selectors are ordered, bounded and deterministic',()=>{
  const source=specimen()
  const settings={font,fonts:{serif},optical:true,rules:[
    {box:[0,120,300,190],script:'latin',page:1,use:['serif']},
    {source:'Times-Roman',use:['default','serif']}
  ]}
  const a=convert(source,settings)
  const b=convert(source,settings)
  assert.deepEqual(a.report,b.report)
  assert.ok(a.report.typography.assigned.serif>0)
  assert.ok(a.report.typography.assigned.default>0)
  assert.ok(a.report.typography.ruleMatches[0]>0)
  assert.throws(()=>convert(source,{font,rules:[{use:['unavailable']}]}))
})
