import {test} from 'node:test'
import assert from 'node:assert/strict'
import {scene,graphemes,validateScene,run} from 'caligura/v1'
import {paper} from '../scripts/complex.mjs'
import {specimen} from '../scripts/specimen.mjs'

test('observed glyph identity survives JSON, inferred roles remain separate',async()=>{
  const ir=JSON.parse(JSON.stringify(scene(paper())))
  const p=validateScene(ir).pages[0]
  assert.equal(p.lines[0].role,'header')
  assert.equal(p.lines[1].role,'heading')
  assert.equal(p.lines[8].role,'formula')
  assert.equal(p.lines[9].role,'table')
  assert.equal(p.lines[13].role,'footnote')
  assert.equal(p.lines[14].role,'footer')
  assert.equal(p.lines[0].clusters[0].glyphs[0],0)
  assert.equal(p.paint.filter(s=>s.type==='glyph').length,p.glyphs.length)
  assert.equal(p.paintedImages.length,1)
  p.lines[0].clusters[0].glyphs=[20000]
  assert.throws(()=>validateScene(ir),/mapping/)
  const {report}=await run({action:'scene',bytes:specimen(2)})
  assert.equal(report.scene.pages[1].glyphs[0].id,'p2.g0')
})
test('cross-format structure never fabricates page geometry',async()=>{
  const job=await run({action:'scene',format:'html',bytes:Buffer.from('<body><table><tr><td>水</td></tr></table></body>')})
  const ir=validateScene(job.report.scene)
  assert.equal(ir.geometry,null)
  assert.deepEqual(ir.parts[0].nodes.map(n=>n.kind),['table','row','cell','characters'])
  assert.equal(ir.parts[0].nodes.at(-1).value,'水')
  ir.parts[0].nodes[0].parent=1
  assert.throws(()=>validateScene(ir),/semantic node/)
})
test('combining marks, ideographic selectors, flags and emoji stay atomic',()=>{
  assert.deepEqual(graphemes('Á水\u{E0100}🇯🇵👩‍💻'),['Á','水\u{E0100}','🇯🇵','👩‍💻'])
})
