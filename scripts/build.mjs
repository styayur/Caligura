import {cpSync, copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {version} from '../src/core.mjs'
import {specimen} from './specimen.mjs'

if (version !== JSON.parse(readFileSync('package.json')).version) throw Error('Release version mismatch')
mkdirSync('dist/vendor',{recursive:true})
mkdirSync('dist/src',{recursive:true})
cpSync('web','dist',{recursive:true})
cpSync('assets','dist/assets',{recursive:true})
for (const file of ['mupdf.js','mupdf-wasm.js','mupdf-wasm.wasm']) {
  copyFileSync('node_modules/mupdf/dist/'+file,'dist/vendor/'+file)
}
copyFileSync('node_modules/mupdf/LICENSE','dist/vendor/AGPL.txt')
for (const file of ['LICENSE','NOTICE.md']) copyFileSync(file,'dist/'+file)
for (const file of readdirSync('src')) {
  writeFileSync('dist/src/'+file,readFileSync('src/'+file,'utf8').replaceAll("'mupdf'","'../vendor/mupdf.js'"))
}
const font=readFileSync('assets/MaShanZheng-Regular.ttf')
for (const [name,sha] of Object.entries({
  'KleeOne-Regular.ttf':'74cb0a6523cc22b221ceaa7b78b56cea66512ec14b4145fd0102ffe27c30d084',
  'NanumPenScript-Regular.ttf':'6f0d1ab29c7894010dc88831fb7a0a51edb79136e450344183de5b1a8b52bd43',
  'SourceSerif4-Regular.otf':'edf160d0d584deee8a3bb2c3371b2a7624ca63580fbe02c57c1f4c91e84d8787'
}))if(createHash('sha256').update(readFileSync('assets/'+name)).digest('hex')!==sha)throw Error('Unexpected asset '+name)
if (createHash('sha256').update(font).digest('hex')!=='6d2546bb189c732a8ca29af9e22457b152387d158aa459e4ac2ce1e51788b7fb') throw Error('Font digest mismatch')
writeFileSync('dist/example.pdf',specimen())
writeFileSync('dist/index.html',readFileSync('web/index.html','utf8').replaceAll('@VERSION@',version))
writeFileSync('dist/version.json',JSON.stringify({version,commit:process.env.GITHUB_SHA||null}))
const cached=readdirSync('dist',{recursive:true,withFileTypes:true})
  .filter(e=>e.isFile() && e.name!=='sw.js' && e.name!=='version.json')
  .map(e=>[e.parentPath.replaceAll('\\','/').replace(/^dist\/?/,''),e.name].filter(Boolean).join('/')).sort()
const hash=createHash('sha256')
for(const file of cached)hash.update(file).update(readFileSync('dist/'+file))
writeFileSync('dist/sw.js',readFileSync('scripts/sw.js','utf8').replace('__PRECACHE__',JSON.stringify(cached))
  .replace('__REVISION__',hash.digest('hex').slice(0,16)))
