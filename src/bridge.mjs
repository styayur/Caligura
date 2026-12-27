import m from 'mupdf'
import {check} from './safety.mjs'

const valid = new WeakMap()
const indexes=new WeakMap()
const hash = /^[a-f0-9]{64}$/
const urlOK = s => {
  const url=new URL(s)
  return /^https?:$/.test(url.protocol) && !url.username && !url.password
}
export async function digest(bytes) {
  const data=await crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(data),v=>v.toString(16).padStart(2,'0')).join('')
}

function decode(uri) {
  check(typeof uri==='string' && uri.length<23e6 && /^data:image\/(png|jpeg);base64,/.test(uri),'Expected an embedded raster crop')
  const content=atob(uri.split(',')[1])
  return Uint8Array.from(content,c=>c.charCodeAt(0))
}

export async function loadPack(pack,{confirmed=false}={}) {
  check(confirmed===true,'Review source, rights and readings before import')
  check(pack.schema_version===1 && typeof pack.name==='string' && pack.name.trim() &&
    /^[a-z][a-z0-9-]{1,47}$/.test(pack.id) && typeof pack.version==='string' && pack.source &&
    pack.glyphs?.length>0 && pack.glyphs.length<=256 && JSON.stringify(pack).length<=32*1024**2,'Invalid v1 pack')
  const entries=[], ids=new Set()
  let total=0
  for(const item of pack.glyphs) {
    const {source:s,metadata:meta,variant:v,asset:a,provenance:p,character:c}=item
    const custom=p?.type==='custom'
    check(typeof c==='string' && [...c].length===1 && c.trim() && item.identity?.text===c &&
      typeof v.id==='string' && v.id && !ids.has(v.id),'Ambiguous character or occurrence')
    ids.add(v.id)
    check(custom?v.type==='custom':p.type==='original' && v.type==='historical' && !v.font_glyph_id &&
      !s.rights?.font_license && !meta.font_id && (!s.source_role||s.source_role==='historical-original'),'Unsupported provenance')
    check(s.dataset===pack.name && s.work && s.license && s.attribution && hash.test(s.source_checksum) &&
      urlOK(s.source_uri) && urlOK(s.license_url) && s.rights?.derivatives_allowed===true &&
      s.rights?.redistribution_allowed===true && !/\bND\b/i.test(s.license),'Insufficient rights or provenance')
    if(/^CC-BY/i.test(s.license)){
      check(s.rights.attribution_required===true && (!/-SA-/i.test(s.license) || s.rights.share_alike_required===true),
        'Missing credit or share-alike obligation')
      const license=new URL(s.license_url)
      check(license.hostname==='creativecommons.org' && license.pathname.replace(/\/$/,'')==='/licenses/'+
        s.license.slice(3).toLowerCase().replace(/-(\d\.\d)$/,'/$1'),'Licence URL mismatch')
    }
    check(meta.page!=null && meta.source_bbox?.length===4 && meta.source_bbox.every((n,i)=>Number.isInteger(n)&&n>=(i<2?0:1)),
      'Missing source page coordinates')
    check(!/pending|unreviewed|provisional|reject/i.test(JSON.stringify([meta.glyph_review,meta.review_status])),'Pending transcription')
    check(a.type==='raster' && hash.test(a.checksum),'Missing image receipt')
    check(p.confidence==null||Number.isFinite(p.confidence)&&p.confidence>=0&&p.confidence<=1,'Invalid confidence')
    const bytes=decode(a.url)
    total+=bytes.length
    check(total<=24*1024**2 && bytes.length<=16*1024**2 && await digest(bytes)===a.checksum,'Asset digest or size mismatch')
    const png=bytes[0]===137 && bytes[1]===80 && bytes[2]===78 && bytes[3]===71
    check(png || (bytes[0]===255 && bytes[1]===216),'Unsupported image')
    if(png)check(!new TextDecoder('latin1').decode(bytes.subarray(0,4096)).includes('acTL'),'Animated crop')
    const image=new m.Image(bytes)
    check(image.getWidth()===a.width && image.getHeight()===a.height && a.width*a.height<=4000000,'Crop size mismatch')
    image.destroy()
    entries.push({bytes,aspect:a.width/a.height,record:structuredClone({
      character:c,id:v.id,source:s,assetSha256:a.checksum,page:meta.page,box:meta.source_bbox,
      transcription:meta.mapping_policy??null,upstreamUnicode:meta.upstream_unicode??null,
      derivativeLicense:meta.derivative_license??s.license,
      type:custom?'custom':'historical-source',confidence:p.confidence??null,
      reading:meta.review_status??'unverified',historyUnverified:meta.history_unverified??true,
      changes:'Scaled image placed at original text position',processing:a.processing??null
    })})
  }
  const key=Object.freeze({id:pack.id,version:pack.version,count:entries.length})
  valid.set(key,entries)
  return key
}

export function candidates(pack,policy={}) {
  const entries=valid.get(pack)
  check(entries,'Import a validated glyph pack first')
  check(policy&&typeof policy==='object'&&Object.keys(policy).every(k=>['period','region','style','tradition','locale','commercial','manual'].includes(k)),'Unknown glyph policy')
  const key=JSON.stringify(policy)
  const index=indexes.get(pack)??new Map()
  if(index.has(key))return index.get(key)
  const selected=new Map()
  for(const item of entries) {
    const {character:c,id,source:s}=item.record
    if(policy.period&&s.period!==policy.period||policy.region&&s.region!==policy.region||
       policy.tradition && s.writing_tradition!==policy.tradition ||
       policy.locale && s.locale!==policy.locale || policy.style && s.style!==policy.style ||
       policy.commercial && s.rights.commercial_use!==true ||
       policy.manual?.[c] && policy.manual[c]!==id) continue
    const code=c.codePointAt(0)
    if(!selected.has(code))selected.set(code,[])
    selected.get(code).push(item)
  }
  for(const [c,id] of Object.entries(policy.manual??{}))
    check(selected.get(c.codePointAt(0))?.some(g=>g.record.id===id && g.record.character===c),'Manual occurrence does not match')
  if(index.size<16&&key.length<8192){
    index.set(key,selected)
    indexes.set(pack,index)
  }
  return selected
}

export function preflight(ir,pack,policy) {
  const choices=candidates(pack,policy), missing=new Set()
  let total=0,covered=0
  for(const page of ir.pages)for(const {code} of page.glyphs){
    const c=String.fromCodePoint(code)
    if(!c.trim())continue
    total++
    if(choices.has(code))covered++
    else missing.add(c)
  }
  const available=new Set(valid.get(pack).map(item=>item.record.character))
  const excluded=[...missing].filter(c=>available.has(c))
  return {covered,total,excluded,absent:[...missing].filter(c=>!available.has(c)),missing:[...missing],coverage:covered/Math.max(1,total)}
}

// Explicit, read-only loopback calls. Only the character selected for lookup is sent.
export async function calligraV1(character,{port=8000,tradition}={}) {
  check(Number.isInteger(port)&&port>0&&port<=65535 && [...character].length===1,'Invalid loopback request')
  const base='http://127.0.0.1:'+port
  const query=new URLSearchParams({character,mode:'strict',provenance_type:'original',limit:'20'})
  if(tradition)query.set('writing_tradition',tradition)
  async function read(path,limit) {
    const response=await fetch(base+path,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(10000)})
    check(response.ok,'Calligra HTTP '+response.status)
    const chunks=[]
    let length=0
    for await(const bytes of response.body){
      length+=bytes.length
      check(length<=limit,'Response too large')
      chunks.push(bytes)
    }
    return new Uint8Array(await new Blob(chunks).arrayBuffer())
  }
  const json=async path=>JSON.parse(new TextDecoder().decode(await read(path,2e6)))
  const search=await json('/api/v1/glyphs?'+query)
  const variants=await json('/api/v1/variants?character='+encodeURIComponent(character))
  return {variants,items:search.items,async read(id) {
    check(search.items.some(g=>g.id===id),'Select a search result first')
    const g=await json('/api/v1/glyphs/'+encodeURIComponent(id))
    check(g.id===id && g.character===character,'Occurrence changed')
    const path=g.asset.url
    check(/^\/assets\/[\p{L}\p{N}_.+\/-]+$/u.test(path)&&!path.includes('..'),'Unsafe asset path')
    const bytes=await read(path,16*1024**2)
    check(await digest(bytes)===g.asset.checksum,'Calligra checksum mismatch')
    let encoded=''
    for(let i=0;i<bytes.length;i+=8192)encoded+=String.fromCharCode(...bytes.subarray(i,i+8192))
    g.asset.url='data:image/'+(bytes[0]===137?'png':'jpeg')+';base64,'+btoa(encoded)
    return {schema_version:1,id:'calligra-v1',version:'1',source:g.source.source_uri,name:g.source.dataset,glyphs:[g]}
  }}
}
