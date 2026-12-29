// Run again after staging Pages metadata so offline clients receive the final index.
import {readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'

const cached=readdirSync('dist',{recursive:true,withFileTypes:true})
  .filter(e=>e.isFile() && e.name!=='sw.js' && e.name!=='version.json')
  .map(e=>[e.parentPath.replaceAll('\\','/').replace(/^dist\/?/,''),e.name].filter(Boolean).join('/')).sort()
const hash=createHash('sha256')
for(const file of cached)hash.update(file).update(readFileSync('dist/'+file))
writeFileSync('dist/sw.js',readFileSync('scripts/sw.js','utf8').replace('__PRECACHE__',JSON.stringify(cached))
  .replace('__REVISION__',hash.digest('hex').slice(0,16)))
