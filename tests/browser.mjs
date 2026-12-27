import {chromium} from 'playwright'
import {createServer} from 'node:http'
import {readFileSync, mkdirSync} from 'node:fs'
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
  page.setDefaultTimeout(30000)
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
  await page.setViewportSize({width:390,height:820})
  assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth))
  assert.deepEqual(violations,[])
  console.log(JSON.stringify({site:remote||'loopback',version,browser:browser.version(),pages:output.pages.length,export:'verified',externalRequests:violations.length}))
}finally{await browser.close();server.close()}
