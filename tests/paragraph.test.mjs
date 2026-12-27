import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {convert,inspect} from '../src/core.mjs'
import {specimen} from '../scripts/specimen.mjs'
import {breaks} from '../src/paragraph.mjs'

const font=readFileSync('assets/MaShanZheng-Regular.ttf')
test('recompose actually moves Han glyphs between approved baselines',()=>{
  const input=specimen()
  const page=inspect(input).pages[0]
  const first=page.lines.findIndex(l=>l.chars[0].value==='雨')
  const lines=[first,first+1,first+2]
  const box=[40,245,357,355]
  const reflow=[{page:1,lines,box}]
  const {report,pdf}=convert(input,{font,mode:'recompose',reflow})
  const after=inspect(pdf).pages[0]
  assert.notDeepEqual(report.paragraphs[0].sourceEnds,report.paragraphs[0].ends)
  assert.notEqual(page.value,after.value)
  assert.equal(page.value.replaceAll('\n',''),after.value.replaceAll('\n',''))
  assert.equal(report.fidelity[0].nonTextChanged,0)
  assert.throws(()=>convert(input,{font,reflow}),/Recompose/)
  assert.throws(()=>convert(input,{font,mode:'recompose',reflow:[{page:1,lines,box:page.box}]}),/protected/)
})
test('paragraph optimizer observes closing punctuation and rejects impossible widths',()=>{
  const text=Array.from('雨后，溪水流。')
  assert.notEqual(breaks(text,text.map(()=>10),50,2).ends[0],2)
  assert.equal(breaks(text,text.map(()=>10),10,2),undefined)
})
