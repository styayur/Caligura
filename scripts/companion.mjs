import {createServer} from 'node:http'
import {readFile,realpath} from 'node:fs/promises'
import {extname,join,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
const media={'.html':'text/html; charset=utf-8','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css',
  '.wasm':'application/wasm','.json':'application/json','.svg':'image/svg+xml','.pdf':'application/pdf',
  '.png':'image/png','.webmanifest':'application/manifest+json','.txt':'text/plain','.md':'text/plain; charset=utf-8'}

export async function serve(port=4173){
  const root=await realpath(fileURLToPath(new URL('../dist/',import.meta.url)))
  const app=createServer(async(req,res)=>{
    const local='127.0.0.1:'+app.address().port
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('X-Frame-Options','DENY')
    if(req.headers.host!==local || req.headers.origin && req.headers.origin!=='http://'+local)return res.writeHead(403).end()
    if(req.method!=='GET'&&req.method!=='HEAD')return res.writeHead(405).end()
    let name=req.url.split('?')[0]
    if(name==='/')name='/index.html'
    if(!/^\/[a-zA-Z0-9._/-]+$/.test(name)||name.includes('..'))return res.writeHead(400).end()
    try {
      const path=await realpath(join(root,name))
      if(!path.startsWith(root+sep))return res.writeHead(403).end()
      const bytes=await readFile(path)
      res.writeHead(200,{'Content-Type':media[extname(path)]||'application/octet-stream','Cache-Control':'no-cache'})
      res.end(bytes)
    }catch{res.writeHead(404).end()}
  })
  return new Promise((resolve,reject)=>{
    app.once('error',reject)
    app.listen(port,'127.0.0.1',()=>resolve(app))
  })
}
