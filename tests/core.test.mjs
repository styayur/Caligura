import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import m from 'mupdf'
import {specimen} from '../scripts/specimen.mjs'
import {convert,inspect,preview} from '../src/core.mjs'

const font=readFileSync('assets/MaShanZheng-Regular.ttf')
test('two-page bilingual text, font, origins and page size survive PDF round trip',()=>{
  const source=specimen(2), backup=source.slice()
  const {pdf,report}=convert(source,{font})
  assert.deepEqual(source,backup)
  const a=inspect(source), b=inspect(pdf)
  assert.equal(b.pages.length,2)
  assert.equal(report.missing.length,0)
  assert.equal(report.changed,578)
  for (const [i,page] of a.pages.entries()){
    const out=b.pages[i]
    assert.equal(out.value,page.value)
    assert.match(out.value,/竹林小记/)
    assert.deepEqual(out.box,page.box)
    for (const [j,line] of page.lines.entries()){
      for (const [k,char] of line.chars.entries()){
        const after=out.lines[j].chars[k]
        assert.ok(Math.hypot(...after.origin.map((v,d)=>v-char.origin[d]))<0.002)
      }
    }
    assert.notEqual(out.lines[0].chars[0].font,page.lines[0].chars[0].font)
  }
  assert.notDeepEqual(preview(source),preview(pdf))
})
test('OTF retains missing characters, including exact spaces',()=>{
  const input=specimen()
  const {pdf,report}=convert(input,{font:readFileSync('assets/SourceSerif4-Regular.otf')})
  assert.equal(inspect(pdf).pages[0].value,inspect(input).pages[0].value)
  assert.ok(report.missing.includes(31481))
  assert.ok(report.kept && report.changed)
})
test('damaged, active and over-limit inputs fail closed',()=>{
  assert.throws(()=>convert(new Uint8Array([1]),{font}))
  assert.throws(()=>convert(specimen(),{font:font.subarray(0,256)}))
  const doc=new m.PDFDocument(specimen())
  doc.getTrailer().get('Root').put('OpenAction',{S:'JavaScript',JS:doc.newString('void 0')})
  assert.throws(()=>inspect(doc.saveToBuffer('').asUint8Array()),/Active content|Unsafe action/)
  assert.throws(()=>inspect(specimen(501)),/Page limit/)
  assert.throws(()=>convert(specimen(),{font,mode:'unknown'}))
})
test('CLI creates a distinct file and refuses any overwrite',t=>{
  const dir=mkdtempSync(join(tmpdir(),'caligura-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const input=join(dir,'input.pdf'),output=join(dir,'output.pdf')
  const bytes=specimen()
  writeFileSync(input,bytes)
  const call=target=>spawnSync(process.execPath,['cli.mjs',input,target],{encoding:'utf8'})
  const run=call(output)
  assert.equal(run.status,0,run.stderr)
  assert.equal(JSON.parse(run.stdout).pages,1)
  assert.equal(inspect(readFileSync(output)).pages[0].value,inspect(bytes).pages[0].value)
  assert.notEqual(call(input).status,0)
  assert.deepEqual(new Uint8Array(readFileSync(input)),bytes)
})
