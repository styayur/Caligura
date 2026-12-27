import {calligraV1,convert,inspect,loadPack} from '../src/core.mjs'
import {specimen} from './specimen.mjs'
import assert from 'node:assert/strict'
const api=await calligraV1('水',{port:Number(process.argv[2]||8000),tradition:'Japanese'})
const chosen=api.items.find(g=>g.variant.id==='codh:v2:200006663_00002_2:C0006:881:474')
assert.ok(chosen,'Expected the documented CODH sample')
const chunk=await api.read(chosen.id)
const pack=await loadPack(chunk,{confirmed:true})
const source=specimen()
const {pdf,report}=convert(source,{pack})
assert.equal(report.crops,2)
assert.equal(inspect(source).pages[0].value,inspect(pdf).pages[0].value)
console.log(JSON.stringify({routes:['/api/v1/glyphs','/api/v1/variants','/api/v1/glyphs/{id}','/assets/'],
  occurrence:chosen.variant.id,sha256:chosen.asset.checksum,license:chosen.source.license,
  crops:report.crops,text:'equal',reference:'4476bc1abf283c0f65a2494f8936622cff0730f4'}))
