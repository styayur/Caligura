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
if (createHash('sha256').update(font).digest('hex')!=='6d2546bb189c732a8ca29af9e22457b152387d158aa459e4ac2ce1e51788b7fb') throw Error('Font digest mismatch')
writeFileSync('dist/example.pdf',specimen())
writeFileSync('dist/index.html',readFileSync('web/index.html','utf8').replaceAll('@VERSION@',version))
writeFileSync('dist/version.json',JSON.stringify({version,commit:process.env.GITHUB_SHA||null}))
