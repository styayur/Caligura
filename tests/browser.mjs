import {chromium} from 'playwright'
import {createServer} from 'node:http'
import {readFileSync, mkdirSync, existsSync} from 'node:fs'
import {extname} from 'node:path'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {inspect, version} from '../src/core.mjs'
import {specimen} from '../scripts/specimen.mjs'

const remote=process.env.CALIGURA_SITE
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm'}
const server=createServer((req,res)=>{
  const url=req.url.split('?')[0]
  if(!/^\/[a-z0-9./_-]*$/i.test(url)||url.includes('..'))return res.writeHead(400).end()
  const file='dist'+(url==='/'?'/index.html':url)
  try { const body=readFileSync(file);res.setHeader('Content-Type',types[extname(file)]||'application/octet-stream');res.end(body) }
  catch {res.writeHead(404).end()}
})
if(!remote){server.listen(0,'127.0.0.1');await once(server,'listening')}
const base=remote||'http://127.0.0.1:'+server.address().port+'/'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
try{
  const page=await browser.newPage({viewport:{width:1280,height:850}})
  const violations=[]
  page.on('request',r=>{if(!r.url().startsWith(base)&&!r.url().startsWith('blob:')||r.method()!=='GET') violations.push(r.url())})
  page.on('pageerror',e=>violations.push(e.message))
  page.on('console',e=>{if(e.type()==='error')console.error(e.text().slice(0,300))})
  page.setDefaultTimeout(75000)
  await page.goto(base)
  const ready=async()=>{
    await page.waitForFunction(()=>!document.querySelector('#save').disabled||document.querySelector('#status').textContent.match(/无法|未导出|超时/))
    assert.equal(await page.isEnabled('#save'),true,await page.textContent('#status'))
    await page.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())))
  }
  await ready()
  const report=async()=>JSON.parse(await page.textContent('#report'))
  assert.equal((await report()).version,version)
  mkdirSync('.work',{recursive:true})
  await page.screenshot({path:'.work/'+(remote?'production':'local')+'.png'})
  await page.click('#structure')
  assert.ok(await page.locator('#boxes rect').count()>0)
  await page.selectOption('#paragraph',{index:0})
  await page.screenshot({path:'.work/structure.png'})
  await page.click('#compose')
  await ready()
  const selected=(await report()).paragraphs[0]
  assert.notDeepEqual(selected.sourceEnds,selected.ends)
  await page.selectOption('#mode','strict')
  await ready()
  await page.click('#diff')
  assert.equal(await page.textContent('#label'),'差异热力图')
  await page.click('#diff')
  await page.selectOption('#mode','adaptive')
  await ready()
  assert.equal((await report()).mode,'adaptive')
  await page.selectOption('#mode','strict')
  await ready()
  await page.click('#more')
  await page.locator('article div').first().evaluate(p=>{p.scrollTop=100})
  await page.waitForFunction(()=>document.querySelectorAll('article div')[1].scrollTop===100)
  const input=specimen(2)
  await page.setInputFiles('#file',{name:'bamboo.pdf',mimeType:'application/pdf',buffer:Buffer.from(input)})
  await ready()
  assert.equal((await report()).pages,2)
  await page.click('#next')
  await ready()
  assert.equal(await page.textContent('#pages'),'2 / 2')
  const download=page.waitForEvent('download')
  await page.click('#save')
  const path=await (await download).path()
  const output=inspect(readFileSync(path))
  assert.deepEqual(output.pages.map(p=>p.value),inspect(input).pages.map(p=>p.value))
  await page.setInputFiles('#custom','assets/SourceSerif4-Regular.otf')
  await ready()
  assert.ok((await report()).missing.length)
  page.once('dialog',dialog=>dialog.accept())
  await page.setInputFiles('#pack','tests/fixtures/codh-v1.json')
  await ready()
  assert.equal((await report()).crops,4)
  await page.selectOption('#face','headings')
  await ready()
  assert.ok((await report()).typography.assigned.serif>0)
  await page.selectOption('#face','serif')
  await ready()
  const printed='evidence/0.7.0/print/manual.pdf'
  await page.setInputFiles('#file',[printed,'dist/example.pdf'])
  await ready()
  const manual=await report()
  assert.equal(manual.changed,2302)
  assert.equal(manual.fidelity[0].overflow,0)
  assert.equal(manual.fidelity[0].collisions,0)
  const manualDownload=page.waitForEvent('download')
  await page.click('#save')
  const revised=inspect(readFileSync(await (await manualDownload).path()))
  assert.equal(revised.pages[0].value,inspect(readFileSync(printed)).pages[0].value)
  await page.selectOption('#queue','1')
  await ready()
  assert.equal((await report()).pages,1)
  await page.setViewportSize({width:390,height:820})
  assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth))
  await page.click('#info')
  await page.click('#offline')
  await page.waitForFunction(()=>document.querySelector('#offlineStatus').textContent.includes('就绪')||document.querySelector('#offlineStatus').textContent.includes('失败'))
  assert.match(await page.textContent('#offlineStatus'),/就绪/)
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller)
  await page.context().setOffline(true)
  await page.reload()
  await ready()
  assert.equal((await report()).version,version)
  if(!remote && existsSync('dist/source-info.json')){
    const receipt=JSON.parse(readFileSync('dist/source-info.json','utf8'))
    const link=page.locator('a[href="./source-info.html"]')
    assert.equal(await link.evaluate(node=>getComputedStyle(node).position),'fixed')
    await link.click()
    assert.equal(await page.locator('code').innerText(),receipt.commit)
  }
  await page.context().setOffline(false)
  assert.deepEqual(violations,[])
  console.log(JSON.stringify({site:remote||'loopback',version,browser:browser.version(),pages:output.pages.length,export:'verified',
    manual:{changed:manual.changed,text:'equal',fidelity:manual.fidelity},offline:'verified',externalRequests:violations.length}))
}finally{await browser.close();server.close()}
