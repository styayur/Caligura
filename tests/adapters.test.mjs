import test from 'node:test'
import assert from 'node:assert/strict'
import {native,fixed} from '../scripts/adapters.mjs'
import {inspect} from '../src/core.mjs'
import {readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'

const family='Source Serif 4'
const font=readFileSync('assets/SourceSerif4-Regular.otf')
const asBytes=text=>new TextEncoder().encode(text)
for(const [type,data] of Object.entries({html:'<html><body><p>Spring census</p></body></html>',
    md:'# Spring census',txt:'Spring census'})){
  test('flow and native text '+type,()=>{
    const bytes=asBytes(data)
    const styled=native(bytes,type,family)
    assert.ok(styled.bytes.toString().includes(family))
    const printed=fixed(bytes,type,{family,font})
    assert.match(inspect(printed.bytes).pages[0].value,/Spring census/)
    assert.equal(printed.report.pageGeometryVerified,false)
  })
}

test('static SVG maps text and preserves paths',()=>{
  const result=native(asBytes('<svg><path d="M1 1L9 9"/><text>春</text></svg>'),'svg',family)
  assert.match(result.bytes.toString(),/M1 1L9 9/)
  assert.match(result.bytes.toString(),/font-family="Source Serif 4"/)
})

test('refuse active XML, external links, entities and invalid archives',()=>{
  for(const data of ['<body><p><![CDATA[Text]]></p></body>', '<body><p><img src="icon.png"/></p></body>',
    '<body><p><a ping="https://example.org">X</a></p></body>']){
    assert.throws(()=>native(asBytes(data),'html',family))
  }
  for(const data of ['<!DOCTYPE a [<!ENTITY x "a">]><svg><text>&x;</text></svg>',
     '<svg><image href="https://example.org/image"/><text>X</text></svg>',
     '<svg onload="a"><text>X</text></svg>','<svg><script>x</script><text>X</text></svg>']){
    assert.throws(()=>native(asBytes(data),'svg',family))
  }
  for(const fixture of ['../outside.xml','word/vbaProject.bin','word/embeddings/obj.bin','oversize.xml']){
    const sample=spawnSync(process.env.CALIGURA_PYTHON||'python',['-I','-c',
      "import sys,zipfile,io; b=io.BytesIO(); z=zipfile.ZipFile(b,'w',compression=8); z.writestr('word/document.xml','<a/>'); z.writestr(sys.argv[1],b'a'*100000); z.close(); sys.stdout.buffer.write(b.getvalue())",fixture])
    assert.equal(sample.status,0)
    assert.throws(()=>native(sample.stdout,'docx',family),/Unsafe|expansion|Embedded/)
  }
})
